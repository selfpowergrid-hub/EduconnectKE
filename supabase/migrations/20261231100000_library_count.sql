-- The Library, part 6: counting the stock.
--
-- Plan: docs/library-module-plan.md. Someone goes along the shelves, and at the end the app and the
-- shelves agree again.
--
--   library_counts        one count, such as "Textbooks, July 2026". Open until someone confirms it
--   library_count_lines   the titles in it, with how many there are when that was counted by hand
--   library_count_copies  the books that were seen, by their numbers
--
-- Two ways to count a title, also side by side: scan or tick the number of every book, or type how
-- many there are. Books are given out and come back while the counting goes on, for days if need be.
-- That is why the app keeps what it knew at the moment of counting:
--
--   a book that is seen and given out after that was there
--   a book that comes back after the counting began need not be looked for
--   an amount is compared with what was on the shelf when it was typed
--
-- Nothing in the stock changes until the count is confirmed. Then, in one go: books that nobody saw
-- leave the stock as "missing", books that had left it and are there come back as "found", and books
-- that are on the shelf although someone has them are taken back. Titles that nobody counted stay as
-- they are, and so do those that whoever confirms leaves out. All of it can be undone, as long as
-- nothing else has happened to those books.
--
-- Who may do it: "Work in it" starts a count and counts. "Full control" confirms it, opens it again,
-- and removes one in which something was counted.
--
-- Safe to run again. Run it after 20261227100000, 20261228100000, 20261229100000 and 20261230100000.
-- When one of the others is run again, this one need not be.

-- =====================================================================
-- 1. The tables
-- =====================================================================

-- A book that was not there in a count. The others: 20261226150000_library.sql.
ALTER TABLE public.library_copies DROP CONSTRAINT IF EXISTS library_copies_state_check;
ALTER TABLE public.library_copies ADD CONSTRAINT library_copies_state_check CHECK (state IN ('in', 'out', 'lost', 'gone', 'missing'));

CREATE TABLE IF NOT EXISTS public.library_counts (
  id          UUID PRIMARY KEY,                       -- made in the browser, so that nothing starts twice
  school_id   UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  name        TEXT NOT NULL CHECK (name <> ''),
  started_at  TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  started_by  UUID,
  finished_at TIMESTAMPTZ,                            -- none: it is still open
  finished_by UUID,
  finish_id   UUID,                                   -- library_moves.batch_id and library_loans.ended_batch of what it changed
  note        TEXT,                                   -- what whoever confirmed it wants to say
  -- What came of it, for the list of counts and for the audit log.
  titles      INT,                                    -- that were counted
  expected    INT,
  counted     INT,
  missing     INT,
  found       INT,
  back        INT,
  extra       INT,
  CONSTRAINT library_counts_finished CHECK ((finished_at IS NULL) = (finish_id IS NULL))
);
CREATE INDEX IF NOT EXISTS library_counts_school ON public.library_counts (school_id, started_at);

CREATE TABLE IF NOT EXISTS public.library_count_lines (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id   UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  count_id    UUID NOT NULL REFERENCES library_counts(id) ON DELETE CASCADE,
  title_id    UUID NOT NULL REFERENCES library_titles(id) ON DELETE CASCADE,
  quantity    INT CHECK (quantity >= 0),              -- how many there are, all together, as someone typed it
  quantity_at TIMESTAMPTZ,
  quantity_by UUID,
  shelf       INT,                                    -- how many should have been on the shelf at that moment
  note        TEXT,
  -- How it stood when the count was confirmed. counted is empty when nobody counted this title.
  expected    INT,
  counted     INT,
  missing     INT,
  found       INT,
  back        INT,
  extra       INT,                                    -- more than there should be, and nobody knows which
  is_left     BOOLEAN NOT NULL DEFAULT false,         -- the stock was not changed for this title
  UNIQUE (count_id, title_id),
  CONSTRAINT library_count_lines_quantity CHECK ((quantity IS NULL) = (quantity_at IS NULL) AND (quantity IS NULL) = (shelf IS NULL))
);
CREATE INDEX IF NOT EXISTS library_count_lines_title ON public.library_count_lines (title_id);

CREATE TABLE IF NOT EXISTS public.library_count_copies (
  count_id  UUID NOT NULL REFERENCES library_counts(id) ON DELETE CASCADE,
  copy_id   UUID NOT NULL REFERENCES library_copies(id) ON DELETE CASCADE,
  school_id UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  title_id  UUID NOT NULL REFERENCES library_titles(id) ON DELETE CASCADE,
  was       TEXT NOT NULL,                            -- library_copies.state when it was seen
  seen_at   TIMESTAMPTZ NOT NULL,
  seen_by   UUID,
  PRIMARY KEY (count_id, copy_id)
);
CREATE INDEX IF NOT EXISTS library_count_copies_copy ON public.library_count_copies (copy_id);

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['library_counts', 'library_count_lines', 'library_count_copies'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_read', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (school_id IN (SELECT public.my_schools(''library.see'')))', t || '_read', t);
  END LOOP;
END;
$$;

-- In the audit log: a count that was confirmed, opened again or removed.
DROP TRIGGER IF EXISTS library_counts_audit ON public.library_counts;
CREATE TRIGGER library_counts_audit AFTER DELETE ON public.library_counts
  FOR EACH ROW EXECUTE FUNCTION public.library_audit_row();
DROP TRIGGER IF EXISTS library_counts_audit_finish ON public.library_counts;
CREATE TRIGGER library_counts_audit_finish AFTER UPDATE ON public.library_counts
  FOR EACH ROW WHEN (OLD.finish_id IS DISTINCT FROM NEW.finish_id) EXECUTE FUNCTION public.library_audit_row();

-- =====================================================================
-- 2. What the functions share. Nobody can call these from outside
-- =====================================================================

-- Every book of the titles in an open count, and what the count says about it now:
--   here     it was seen, and there is nothing to do
--   back     it was seen, and someone has it
--   found    it was seen, and had left the stock
--   missing  it should be on the shelf, and was not seen
--   fresh    the same, but it came in or came back after the counting, so it need not be seen
--   out      someone has it, and it was not seen
--   left     it is not in the stock, and was not seen
-- is_typed: the title is counted by the amount that someone typed. That no longer counts once more
-- books than that were seen by their numbers.   p_title_ids: only these titles. None: all
CREATE OR REPLACE FUNCTION public.library_count_books(p_count_id UUID, p_title_ids UUID[])
RETURNS TABLE (title_id UUID, copy_id UUID, number TEXT, is_marked BOOLEAN, condition TEXT, receipt_id UUID, state TEXT, was TEXT, is_typed BOOLEAN, status TEXT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH lines AS (
    SELECT l.title_id, l.quantity IS NOT NULL AND l.quantity >= COALESCE(s.many, 0) AS is_typed, l.quantity_at, n.started_at
    FROM library_count_lines l JOIN library_counts n ON n.id = l.count_id
    LEFT JOIN (SELECT k.title_id, count(*) AS many FROM library_count_copies k WHERE k.count_id = p_count_id AND (p_title_ids IS NULL OR k.title_id = ANY (p_title_ids)) GROUP BY k.title_id) s ON s.title_id = l.title_id
    WHERE l.count_id = p_count_id AND (p_title_ids IS NULL OR l.title_id = ANY (p_title_ids))
  )
  SELECT c.title_id, c.id, c.number, c.is_marked, c.condition, c.receipt_id, c.state, k.was, l.is_typed, CASE
    WHEN k.copy_id IS NOT NULL THEN CASE
      WHEN k.was = 'out' AND c.state = 'out' AND EXISTS (SELECT 1 FROM library_loans o WHERE o.copy_id = c.id AND o.ended_on IS NULL AND o.given_at < k.seen_at) THEN 'back'
      WHEN k.was IN ('lost', 'gone', 'missing') AND c.state IN ('lost', 'gone', 'missing') AND NOT EXISTS (SELECT 1 FROM library_moves m WHERE m.copy_id = c.id AND m.created_at > k.seen_at) THEN 'found'
      ELSE 'here' END
    WHEN c.state = 'in' THEN CASE
      WHEN EXISTS (SELECT 1 FROM library_moves m WHERE m.copy_id = c.id AND m.change = 1 AND m.created_at > CASE WHEN l.is_typed THEN l.quantity_at ELSE l.started_at END)
        OR EXISTS (SELECT 1 FROM library_loans o WHERE o.copy_id = c.id AND o.ended_at > CASE WHEN l.is_typed THEN l.quantity_at ELSE l.started_at END) THEN 'fresh'
      ELSE 'missing' END
    WHEN c.state = 'out' THEN 'out'
    ELSE 'left' END
  FROM lines l JOIN library_copies c ON c.title_id = l.title_id
  LEFT JOIN library_count_copies k ON k.count_id = p_count_id AND k.copy_id = c.id
$$;

-- The titles of an open count, with their figures as they are now.
--   expected  how many should be on the shelf.   counted  how many are. None: not counted yet
--   missing   should be there and are not.       extra    are there, and nobody knows which they are
--   found, back   as above. They are in "counted", and not in "expected"
CREATE OR REPLACE FUNCTION public.library_count_rows(p_count_id UUID, p_title_ids UUID[])
RETURNS TABLE (title_id UUID, seen INT, is_typed BOOLEAN, expected INT, counted INT, missing INT, found INT, back INT, extra INT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT x.title_id, x.seen, x.is_typed, x.expected, x.counted,
         CASE WHEN x.is_typed THEN greatest(0, x.expected - (x.counted - x.found - x.back)) WHEN x.seen > 0 THEN x.unseen ELSE 0 END,
         x.found, x.back,
         CASE WHEN x.is_typed THEN greatest(0, x.counted - x.found - x.back - x.expected) ELSE 0 END
  FROM (
    SELECT l.title_id, COALESCE(b.seen, 0) AS seen, COALESCE(b.is_typed, l.quantity IS NOT NULL) AS is_typed, COALESCE(b.unseen, 0) AS unseen, COALESCE(b.found, 0) AS found, COALESCE(b.back, 0) AS back,
           -- What was put right in the meantime is on the shelf now, and in the amount that was typed.
           CASE WHEN COALESCE(b.is_typed, l.quantity IS NOT NULL) THEN l.shelf + COALESCE(b.settled, 0) ELSE COALESCE(b.here + b.unseen, 0) END AS expected,
           CASE WHEN COALESCE(b.is_typed, l.quantity IS NOT NULL) THEN l.quantity WHEN b.seen > 0 THEN b.seen END AS counted
    FROM library_count_lines l
    LEFT JOIN (
      SELECT c.title_id, bool_or(c.is_typed) AS is_typed, count(c.was)::int AS seen, count(*) FILTER (WHERE c.status = 'here')::int AS here, count(*) FILTER (WHERE c.status = 'here' AND c.was <> 'in')::int AS settled,
             count(*) FILTER (WHERE c.status = 'missing')::int AS unseen, count(*) FILTER (WHERE c.status = 'found')::int AS found, count(*) FILTER (WHERE c.status = 'back')::int AS back
      FROM library_count_books(p_count_id, p_title_ids) c GROUP BY c.title_id
    ) b ON b.title_id = l.title_id
    WHERE l.count_id = p_count_id AND (p_title_ids IS NULL OR l.title_id = ANY (p_title_ids))
  ) x
$$;

-- The count that someone wants to do something with. p_is_open: it has to be open, or has to be
-- confirmed. Everything that counts holds it, so that confirming waits for them, and they for it.
CREATE OR REPLACE FUNCTION public.library_take_count(p_school_id UUID, p_count_id UUID, p_is_open BOOLEAN, p_alone BOOLEAN)
RETURNS library_counts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count library_counts;
BEGIN
  IF p_alone THEN SELECT * INTO v_count FROM library_counts WHERE id = p_count_id AND school_id = p_school_id FOR UPDATE;
  ELSE SELECT * INTO v_count FROM library_counts WHERE id = p_count_id AND school_id = p_school_id FOR SHARE; END IF;
  IF v_count.id IS NULL THEN RAISE EXCEPTION 'This count is no longer here' USING HINT = 'closed'; END IF;
  IF p_is_open <> (v_count.finished_at IS NULL) THEN
    RAISE EXCEPTION '%', CASE WHEN p_is_open THEN format('%s has finished this count already', library_name(p_school_id, v_count.finished_by)) ELSE 'This count is open already' END USING HINT = 'closed';
  END IF;
  RETURN v_count;
END;
$$;

-- A title is in one open count at a time. Otherwise its missing books would leave the stock twice.
CREATE OR REPLACE FUNCTION public.library_check_counts(p_school_id UUID, p_count_id UUID, p_title_ids UUID[])
RETURNS VOID
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  x RECORD;
BEGIN
  SELECT t.name AS title, n.name INTO x FROM library_count_lines l JOIN library_counts n ON n.id = l.count_id JOIN library_titles t ON t.id = l.title_id
  WHERE l.title_id = ANY (p_title_ids) AND n.school_id = p_school_id AND n.finished_at IS NULL AND n.id <> p_count_id ORDER BY t.name LIMIT 1;
  IF FOUND THEN RAISE EXCEPTION '"%" is being counted already, in "%"', x.title, x.name USING HINT = 'changed'; END IF;
END;
$$;

-- =====================================================================
-- 3. Counting
-- =====================================================================

-- A new count. Titles that never had a book are left out.
CREATE OR REPLACE FUNCTION public.start_library_count(p_school_id UUID, p_id UUID, p_name TEXT, p_title_ids UUID[])
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name TEXT := library_text(p_name);
  v_ids  UUID[];
BEGIN
  PERFORM library_check(p_school_id, 'library.edit');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  IF v_name IS NULL THEN RAISE EXCEPTION 'Give the count a name'; END IF;
  IF length(v_name) > 80 THEN RAISE EXCEPTION 'The name is too long'; END IF;
  PERFORM library_lock_titles(p_school_id, p_title_ids); -- so that two counts do not take the same title
  IF EXISTS (SELECT 1 FROM library_counts WHERE id = p_id AND school_id = p_school_id) THEN RETURN p_id; END IF;
  v_ids := ARRAY(SELECT t.id FROM library_titles t WHERE t.id = ANY (p_title_ids) AND t.school_id = p_school_id AND EXISTS (SELECT 1 FROM library_copies c WHERE c.title_id = t.id));
  IF v_ids = '{}' THEN RAISE EXCEPTION 'Choose at least one title that has books'; END IF;
  PERFORM library_check_counts(p_school_id, p_id, v_ids);
  INSERT INTO library_counts (id, school_id, name, started_by) VALUES (p_id, p_school_id, v_name, auth.uid());
  INSERT INTO library_count_lines (school_id, count_id, title_id) SELECT p_school_id, p_id, u FROM unnest(v_ids) u;
  RETURN p_id;
END;
$$;

-- Books that were seen, or were not seen after all.
--   p_rows  [{ number, here, age }]. age: how many seconds ago. A phone without a connection sends
--           them later, and by then someone may have been given the book
-- It gives { wrong: [number], special: [...] }: the numbers that are not in this count, and what is
-- special about the others (library_count_special).
CREATE OR REPLACE FUNCTION public.count_library_books(p_school_id UUID, p_count_id UUID, p_rows JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count library_counts;
  v_now   TIMESTAMPTZ := clock_timestamp();
  v_ids   UUID[];
BEGIN
  PERFORM library_check(p_school_id, 'library.edit');
  IF jsonb_typeof(p_rows) IS DISTINCT FROM 'array' OR jsonb_array_length(p_rows) = 0 THEN RAISE EXCEPTION 'Choose at least one book'; END IF;
  IF jsonb_array_length(p_rows) > 5000 THEN RAISE EXCEPTION 'That is too many books at once'; END IF;
  v_count := library_take_count(p_school_id, p_count_id, true, false);

  DELETE FROM library_count_copies k USING library_copies c, jsonb_to_recordset(p_rows) AS r(number TEXT, here BOOLEAN)
  WHERE k.count_id = p_count_id AND c.id = k.copy_id AND c.school_id = p_school_id AND upper(c.number) = upper(library_text(r.number)) AND r.here IS FALSE;
  -- In the order of the books, so that two people who send the same ones never wait for each other.
  INSERT INTO library_count_copies (count_id, copy_id, school_id, title_id, was, seen_at, seen_by)
  SELECT p_count_id, x.id, p_school_id, x.title_id, CASE WHEN x.state = 'out' AND NOT EXISTS (SELECT 1 FROM library_loans o WHERE o.copy_id = x.id AND o.ended_on IS NULL AND o.given_at < x.seen_at) THEN 'in' ELSE x.state END, x.seen_at, auth.uid()
  FROM (
    SELECT DISTINCT ON (c.id) c.id, c.title_id, c.state, greatest(v_count.started_at, v_now - make_interval(secs => greatest(0, least(COALESCE(r.age, 0), 604800)))) AS seen_at
    FROM jsonb_to_recordset(p_rows) AS r(number TEXT, here BOOLEAN, age NUMERIC)
    JOIN library_copies c ON c.school_id = p_school_id AND upper(c.number) = upper(library_text(r.number)) JOIN library_count_lines l ON l.count_id = p_count_id AND l.title_id = c.title_id
    WHERE r.here IS NOT FALSE ORDER BY c.id, r.age DESC NULLS LAST
  ) x ORDER BY x.id
  ON CONFLICT (count_id, copy_id) DO NOTHING;

  v_ids := ARRAY(SELECT c.id FROM jsonb_to_recordset(p_rows) AS r(number TEXT, here BOOLEAN) JOIN library_copies c ON c.school_id = p_school_id AND upper(c.number) = upper(library_text(r.number)) WHERE r.here IS NOT FALSE);
  RETURN jsonb_build_object(
    'wrong', (SELECT COALESCE(jsonb_agg(r.number), '[]') FROM jsonb_to_recordset(p_rows) AS r(number TEXT, here BOOLEAN)
              WHERE r.here IS NOT FALSE AND NOT EXISTS (SELECT 1 FROM library_copies c JOIN library_count_copies k ON k.count_id = p_count_id AND k.copy_id = c.id WHERE c.school_id = p_school_id AND upper(c.number) = upper(library_text(r.number)))),
    'special', library_count_special(p_count_id, v_ids));
END;
$$;

-- The books of an open count that are there although someone has them, or although they had left the
-- stock: [{ number, title_id, status, name, adm_no, level_id, stream, is_staff, given_on, kind, day }].
-- kind and day: how and when it left.   p_copy_ids: only these books. None: all
CREATE OR REPLACE FUNCTION public.library_count_special(p_count_id UUID, p_copy_ids UUID[])
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object('number', b.number, 'title_id', b.title_id, 'status', b.status, 'name', o.reader_name, 'adm_no', o.reader_no, 'level_id', o.level_id, 'stream', o.stream, 'is_staff', COALESCE(o.is_staff, false),
           'given_on', o.given_on, 'kind', m.kind, 'day', m.day) ORDER BY b.title_id, length(b.number), b.number), '[]')
  FROM library_count_books(p_count_id, CASE WHEN p_copy_ids IS NOT NULL THEN ARRAY(SELECT DISTINCT c.title_id FROM library_copies c WHERE c.id = ANY (p_copy_ids)) END) b
  LEFT JOIN library_loans o ON b.status = 'back' AND o.copy_id = b.copy_id AND o.ended_on IS NULL
  LEFT JOIN LATERAL (SELECT x.kind, x.day FROM library_moves x WHERE b.status = 'found' AND x.copy_id = b.copy_id AND x.change = -1 ORDER BY x.created_at DESC LIMIT 1) m ON true
  WHERE b.status IN ('back', 'found') AND (p_copy_ids IS NULL OR b.copy_id = ANY (p_copy_ids))
$$;

-- How many books of a title there are, all together, counted by hand. None: not counted by hand.
--   p_was  what stood there on the page. Somebody else may have typed something in the meantime
CREATE OR REPLACE FUNCTION public.count_library_title(p_school_id UUID, p_count_id UUID, p_title_id UUID, p_quantity INT, p_was INT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_line library_count_lines;
  v_seen INT;
BEGIN
  PERFORM library_check(p_school_id, 'library.edit');
  PERFORM library_take_count(p_school_id, p_count_id, true, false);
  PERFORM library_lock_titles(p_school_id, ARRAY[p_title_id]); -- nothing comes or goes at this moment
  SELECT * INTO v_line FROM library_count_lines WHERE count_id = p_count_id AND title_id = p_title_id FOR UPDATE;
  IF v_line.id IS NULL THEN RAISE EXCEPTION 'This title is not in this count' USING HINT = 'changed'; END IF;
  IF p_quantity < 0 OR p_quantity > 100000 THEN RAISE EXCEPTION 'Type how many books there are'; END IF;

  IF v_line.quantity IS DISTINCT FROM p_quantity THEN
    IF v_line.quantity IS DISTINCT FROM p_was THEN
      RAISE EXCEPTION '%', CASE WHEN v_line.quantity IS NULL THEN 'Someone has taken the amount of this title out again'
        ELSE format('%s has typed %s for this title', library_name(p_school_id, v_line.quantity_by), v_line.quantity) END USING HINT = 'changed';
    END IF;
    IF p_quantity IS NOT NULL THEN
      -- From now on the title is counted as it stands at this moment. Books that were seen and are with
      -- someone now are not on the shelf, and those that were put right in the meantime are.
      DELETE FROM library_count_copies k USING library_copies c WHERE k.count_id = p_count_id AND k.title_id = p_title_id AND c.id = k.copy_id AND k.was = 'in' AND c.state <> 'in';
      UPDATE library_count_copies k SET was = 'in' FROM library_copies c WHERE k.count_id = p_count_id AND k.title_id = p_title_id AND c.id = k.copy_id AND k.was <> 'in' AND c.state = 'in';
      SELECT count(*) INTO v_seen FROM library_count_copies WHERE count_id = p_count_id AND title_id = p_title_id;
      IF p_quantity < v_seen THEN RAISE EXCEPTION '% of this title % seen by the number already, so there cannot be only %', CASE WHEN v_seen = 1 THEN '1 book' ELSE v_seen || ' books' END, CASE WHEN v_seen = 1 THEN 'was' ELSE 'were' END, p_quantity; END IF;
    END IF;
    UPDATE library_count_lines SET quantity = p_quantity, quantity_at = CASE WHEN p_quantity IS NOT NULL THEN clock_timestamp() END, quantity_by = CASE WHEN p_quantity IS NOT NULL THEN auth.uid() END,
      shelf = CASE WHEN p_quantity IS NOT NULL THEN (SELECT count(*) FROM library_copies WHERE title_id = p_title_id AND state = 'in') END
    WHERE id = v_line.id;
  END IF;
  RETURN (SELECT to_jsonb(r) || jsonb_build_object('quantity', p_quantity) FROM library_count_rows(p_count_id, ARRAY[p_title_id]) r);
END;
$$;

-- What someone wants to say about a title, such as "3 are at the bookbinder".
CREATE OR REPLACE FUNCTION public.note_library_count(p_school_id UUID, p_count_id UUID, p_title_id UUID, p_note TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM library_check(p_school_id, 'library.edit');
  PERFORM library_take_count(p_school_id, p_count_id, true, false);
  IF length(library_text(p_note)) > 300 THEN RAISE EXCEPTION 'The remark is too long'; END IF;
  UPDATE library_count_lines SET note = library_text(p_note) WHERE count_id = p_count_id AND title_id = p_title_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'This title is not in this count' USING HINT = 'changed'; END IF;
END;
$$;

-- =====================================================================
-- 4. The end of a count
-- =====================================================================

-- The stock becomes what was counted.
--   p_leave  titles for which it stays as it is
--   p_sees   { missing, found, back }: what stands on the page. Somebody may have counted on
CREATE OR REPLACE FUNCTION public.finish_library_count(p_school_id UUID, p_count_id UUID, p_id UUID, p_leave UUID[], p_note TEXT, p_sees JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count library_counts;
  v_sum   RECORD;
  v_rows  JSONB;
  v_why   TEXT;
  x       RECORD;
BEGIN
  PERFORM library_check(p_school_id, 'library.setup');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  -- Whoever gives books takes the titles first, and never the count. So this cannot be a circle.
  SELECT * INTO v_count FROM library_counts WHERE id = p_count_id AND school_id = p_school_id FOR UPDATE;
  IF v_count.finish_id = p_id THEN RETURN jsonb_build_object('missing', v_count.missing, 'found', v_count.found, 'back', v_count.back); END IF;
  v_count := library_take_count(p_school_id, p_count_id, true, true);
  PERFORM library_lock_titles(p_school_id, ARRAY(SELECT title_id FROM library_count_lines WHERE count_id = p_count_id));
  IF length(library_text(p_note)) > 1000 THEN RAISE EXCEPTION 'The remark is too long'; END IF;

  UPDATE library_count_lines l SET expected = r.expected, counted = r.counted, missing = r.missing, found = r.found, back = r.back, extra = r.extra,
    is_left = r.counted IS NOT NULL AND r.missing + r.found + r.back > 0 AND l.title_id = ANY (COALESCE(p_leave, '{}'))
  FROM library_count_rows(p_count_id, NULL) r WHERE l.count_id = p_count_id AND l.title_id = r.title_id;
  SELECT count(l.counted) AS titles, COALESCE(sum(l.missing) FILTER (WHERE NOT l.is_left), 0) AS missing, COALESCE(sum(l.found) FILTER (WHERE NOT l.is_left), 0) AS found, COALESCE(sum(l.back) FILTER (WHERE NOT l.is_left), 0) AS back INTO v_sum
  FROM library_count_lines l WHERE l.count_id = p_count_id;
  IF v_sum.titles = 0 THEN RAISE EXCEPTION 'Nothing was counted yet'; END IF;
  IF (v_sum.missing, v_sum.found, v_sum.back) IS DISTINCT FROM ((p_sees ->> 'missing')::bigint, (p_sees ->> 'found')::bigint, (p_sees ->> 'back')::bigint) THEN
    RAISE EXCEPTION 'Something has changed in the meantime. Look at the differences once more' USING HINT = 'changed';
  END IF;
  v_why := 'Stock count: ' || v_count.name;

  -- On the shelf, and with someone: it came back, and nobody wrote it down.
  SELECT jsonb_agg(jsonb_build_object('loan_id', o.id, 'how', 'returned')) INTO v_rows
  FROM library_count_books(p_count_id, NULL) b JOIN library_count_lines l ON l.count_id = p_count_id AND l.title_id = b.title_id AND NOT l.is_left JOIN library_loans o ON o.copy_id = b.copy_id AND o.ended_on IS NULL
  WHERE b.status = 'back';
  IF v_rows IS NOT NULL THEN PERFORM take_back_library_books(p_school_id, p_id, library_today(), v_rows); END IF;
  -- It had left the stock, and is there.
  FOR x IN SELECT b.title_id, array_agg(b.copy_id) AS ids FROM library_count_books(p_count_id, NULL) b JOIN library_count_lines l ON l.count_id = p_count_id AND l.title_id = b.title_id AND NOT l.is_left WHERE b.status = 'found' GROUP BY b.title_id LOOP
    PERFORM put_back_library_books(p_id, x.title_id, x.ids, 'found', library_today(), v_why);
  END LOOP;
  -- It should be there, and is not. When only the amount is known, nobody can tell which ones are
  -- missing: those without a number in them go first, as in take_out_library_books(). When some were
  -- looked for by their numbers, those with a number that nobody saw go first.
  WITH gone AS (
    UPDATE library_copies c SET state = 'missing' FROM (
      SELECT b.copy_id, l.missing, row_number() OVER (PARTITION BY b.title_id ORDER BY b.is_marked = (r.seen = 0), array_position(ARRAY['worn', 'good', 'new'], b.condition), e.received_on, length(b.number), b.number) AS place
      FROM library_count_books(p_count_id, NULL) b JOIN library_count_lines l ON l.count_id = p_count_id AND l.title_id = b.title_id AND NOT l.is_left AND l.missing > 0 JOIN library_receipts e ON e.id = b.receipt_id
      JOIN (SELECT n.title_id, count(k.copy_id) AS seen FROM library_count_lines n LEFT JOIN library_count_copies k ON k.count_id = n.count_id AND k.title_id = n.title_id WHERE n.count_id = p_count_id GROUP BY n.title_id) r ON r.title_id = b.title_id
      WHERE b.status = 'missing'
    ) g WHERE c.id = g.copy_id AND g.place <= g.missing RETURNING c.id, c.title_id
  )
  INSERT INTO library_moves (school_id, title_id, copy_id, batch_id, day, kind, change, reason, created_by)
  SELECT p_school_id, g.title_id, g.id, p_id, library_today(), 'missing', -1, v_why, auth.uid() FROM gone g;
  -- After the amount was typed so many were given out that fewer are left than are missing.
  UPDATE library_count_lines l SET missing = LEAST(l.missing, (SELECT count(*) FROM library_moves m WHERE m.batch_id = p_id AND m.title_id = l.title_id AND m.kind = 'missing'))
  WHERE l.count_id = p_count_id AND NOT l.is_left AND l.missing > 0;

  UPDATE library_counts n SET finished_at = clock_timestamp(), finished_by = auth.uid(), finish_id = p_id, note = library_text(p_note), titles = s.titles, expected = s.expected, counted = s.counted, missing = s.missing, found = s.found, back = s.back, extra = s.extra
  FROM (SELECT count(*) AS titles, sum(l.expected) AS expected, sum(l.counted) AS counted, COALESCE(sum(l.missing) FILTER (WHERE NOT l.is_left), 0) AS missing, COALESCE(sum(l.found) FILTER (WHERE NOT l.is_left), 0) AS found, COALESCE(sum(l.back) FILTER (WHERE NOT l.is_left), 0) AS back, sum(l.extra) AS extra
        FROM library_count_lines l WHERE l.count_id = p_count_id AND l.counted IS NOT NULL) s
  WHERE n.id = p_count_id;
  RETURN (SELECT jsonb_build_object('missing', n.missing, 'found', n.found, 'back', n.back) FROM library_counts n WHERE n.id = p_count_id);
END;
$$;

-- It was confirmed too early: the stock is as it was before, and the counting goes on.
CREATE OR REPLACE FUNCTION public.reopen_library_count(p_school_id UUID, p_count_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count library_counts;
  v_ids   UUID[] := ARRAY(SELECT title_id FROM library_count_lines WHERE count_id = p_count_id);
  v_loans UUID[];
  v_text  TEXT;
BEGIN
  PERFORM library_check(p_school_id, 'library.setup');
  v_count := library_take_count(p_school_id, p_count_id, false, true);
  PERFORM library_lock_titles(p_school_id, v_ids);
  PERFORM library_check_counts(p_school_id, p_count_id, v_ids);

  SELECT c.number INTO v_text FROM library_moves m JOIN library_copies c ON c.id = m.copy_id
  WHERE m.batch_id = v_count.finish_id AND (c.state <> CASE m.kind WHEN 'missing' THEN 'missing' ELSE 'in' END
    OR EXISTS (SELECT 1 FROM library_moves n WHERE n.copy_id = c.id AND n.created_at > m.created_at) OR EXISTS (SELECT 1 FROM library_loans o WHERE o.copy_id = c.id AND o.given_at > m.created_at))
  ORDER BY length(c.number), c.number LIMIT 1;
  IF v_text IS NOT NULL THEN RAISE EXCEPTION 'Something has happened to book % since then, so the count stays as it is. Put a single book right on the page of its title', v_text; END IF;

  v_loans := ARRAY(SELECT id FROM library_loans WHERE ended_batch = v_count.finish_id);
  IF v_loans <> '{}' THEN PERFORM reopen_library_loans(p_school_id, v_loans); END IF;
  -- A learner who had lost it: that it was found is no longer so.
  UPDATE library_loans o SET found_on = NULL FROM library_moves m
  WHERE m.batch_id = v_count.finish_id AND m.kind = 'found' AND o.copy_id = m.copy_id AND o.found_on = m.day AND o.given_at = (SELECT max(n.given_at) FROM library_loans n WHERE n.copy_id = o.copy_id);
  UPDATE library_copies c SET state = CASE WHEN m.kind = 'found' THEN (SELECT k.was FROM library_count_copies k WHERE k.count_id = p_count_id AND k.copy_id = c.id) ELSE 'in' END FROM library_moves m WHERE m.batch_id = v_count.finish_id AND m.copy_id = c.id;
  DELETE FROM library_moves WHERE batch_id = v_count.finish_id;
  UPDATE library_count_lines SET expected = NULL, counted = NULL, missing = NULL, found = NULL, back = NULL, extra = NULL, is_left = false WHERE count_id = p_count_id;
  UPDATE library_counts SET finished_at = NULL, finished_by = NULL, finish_id = NULL, note = NULL, titles = NULL, expected = NULL, counted = NULL, missing = NULL, found = NULL, back = NULL, extra = NULL WHERE id = p_count_id;
END;
$$;

-- An open count that nobody needs. What was counted in it is lost, so that takes full control.
CREATE OR REPLACE FUNCTION public.remove_library_count(p_school_id UUID, p_count_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM library_check(p_school_id, 'library.edit');
  PERFORM library_take_count(p_school_id, p_count_id, true, true);
  IF EXISTS (SELECT 1 FROM library_count_copies WHERE count_id = p_count_id) OR EXISTS (SELECT 1 FROM library_count_lines WHERE count_id = p_count_id AND quantity IS NOT NULL) THEN
    PERFORM library_check(p_school_id, 'library.setup');
  END IF;
  DELETE FROM library_counts WHERE id = p_count_id;
END;
$$;

-- =====================================================================
-- 5. Looking at it
-- =====================================================================

-- Every count, the latest first.
--   titles    how many are in it.   done  how many of those were counted
--   to_count  titles that should have books on the shelf, and nobody has counted
--   title_ids  while it is open: no other count can have those titles
CREATE OR REPLACE FUNCTION public.get_library_counts(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM library_check(p_school_id, 'library.see');
  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object('id', n.id, 'name', n.name, 'started_at', n.started_at, 'started_by', library_name(p_school_id, n.started_by), 'finished_at', n.finished_at, 'finished_by', library_name(p_school_id, n.finished_by),
             'title_ids', CASE WHEN n.finished_at IS NULL THEN (SELECT jsonb_agg(l.title_id) FROM library_count_lines l WHERE l.count_id = n.id) END,
             'titles', s.titles, 'done', s.done, 'to_count', s.to_count, 'expected', s.expected, 'counted', COALESCE(n.counted, s.counted), 'missing', COALESCE(n.missing, s.missing), 'found', COALESCE(n.found, s.found), 'back', COALESCE(n.back, s.back), 'extra', COALESCE(n.extra, s.extra))
           ORDER BY n.finished_at DESC NULLS FIRST, n.started_at DESC)
    FROM library_counts n, LATERAL (
      SELECT count(*) AS titles, count(l.counted) AS done, count(*) FILTER (WHERE l.counted IS NULL AND l.expected > 0) AS to_count, COALESCE(sum(l.expected), 0) AS expected, COALESCE(sum(l.counted), 0) AS counted, COALESCE(sum(l.missing), 0) AS missing, COALESCE(sum(l.found), 0) AS found, COALESCE(sum(l.back), 0) AS back, COALESCE(sum(l.extra), 0) AS extra
      FROM (
        SELECT r.expected, r.counted, r.missing, r.found, r.back, r.extra FROM library_count_rows(n.id, NULL) r WHERE n.finished_at IS NULL
        UNION ALL
        SELECT k.expected, k.counted, k.missing, k.found, k.back, k.extra FROM library_count_lines k WHERE k.count_id = n.id AND n.finished_at IS NOT NULL
      ) l
    ) s
    WHERE n.school_id = p_school_id
  ), '[]');
END;
$$;

-- One count, with everything in it. None: it is no longer there.
--   people   who counted
--   lines    [{ title_id, quantity, typed_by, note, seen, is_typed, expected, counted, missing, found, back, extra, is_left }]
--   books    only while it is open: [{ title_id, numbers, states }]. states has one letter for each
--            number. Seen: H here, B back, F found. Not seen: m missing, f fresh, o out, l left
--   special  while it is open: library_count_special(). After that: every book it changed, with the
--            status missing, found or back, and now: where the book is today
CREATE OR REPLACE FUNCTION public.get_library_count(p_school_id UUID, p_count_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count library_counts;
BEGIN
  PERFORM library_check(p_school_id, 'library.see');
  SELECT * INTO v_count FROM library_counts WHERE id = p_count_id AND school_id = p_school_id;
  IF v_count.id IS NULL THEN RETURN NULL; END IF;
  RETURN jsonb_build_object(
    'id', v_count.id, 'name', v_count.name, 'started_at', v_count.started_at, 'started_by', library_name(p_school_id, v_count.started_by),
    'finished_at', v_count.finished_at, 'finished_by', library_name(p_school_id, v_count.finished_by), 'note', v_count.note,
    'people', (
      SELECT COALESCE(jsonb_agg(p.name ORDER BY p.many DESC, p.name), '[]') FROM (
        SELECT library_name(p_school_id, w.who) AS name, sum(w.many) AS many FROM (
          SELECT seen_by AS who, count(*) AS many FROM library_count_copies WHERE count_id = p_count_id GROUP BY 1
          UNION ALL SELECT quantity_by, sum(quantity) FROM library_count_lines WHERE count_id = p_count_id AND quantity IS NOT NULL GROUP BY 1
        ) w WHERE w.who IS NOT NULL GROUP BY 1
      ) p),
    'lines', CASE WHEN v_count.finished_at IS NULL THEN (
      SELECT jsonb_agg(to_jsonb(r) || jsonb_build_object('quantity', l.quantity, 'typed_by', library_name(p_school_id, l.quantity_by), 'note', l.note, 'is_left', false) ORDER BY r.title_id)
      FROM library_count_rows(p_count_id, NULL) r JOIN library_count_lines l ON l.count_id = p_count_id AND l.title_id = r.title_id
    ) ELSE (
      SELECT jsonb_agg(jsonb_build_object('title_id', l.title_id, 'quantity', l.quantity, 'typed_by', library_name(p_school_id, l.quantity_by), 'note', l.note, 'is_left', l.is_left, 'seen', COALESCE(s.many, 0),
               'expected', l.expected, 'counted', l.counted, 'missing', l.missing, 'found', l.found, 'back', l.back, 'extra', l.extra) ORDER BY l.title_id)
      FROM library_count_lines l LEFT JOIN (SELECT title_id, count(*) AS many FROM library_count_copies WHERE count_id = p_count_id GROUP BY title_id) s ON s.title_id = l.title_id WHERE l.count_id = p_count_id
    ) END,
    'books', CASE WHEN v_count.finished_at IS NULL THEN (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('title_id', b.title_id, 'numbers', b.numbers, 'states', b.states) ORDER BY b.title_id), '[]') FROM (
        SELECT x.title_id, array_agg(x.number ORDER BY length(x.number), x.number) AS numbers,
               string_agg(CASE x.status WHEN 'here' THEN 'H' WHEN 'back' THEN 'B' WHEN 'found' THEN 'F' WHEN 'missing' THEN 'm' WHEN 'fresh' THEN 'f' WHEN 'out' THEN 'o' ELSE 'l' END, '' ORDER BY length(x.number), x.number) AS states
        FROM library_count_books(p_count_id, NULL) x GROUP BY x.title_id
      ) b
    ) END,
    'special', CASE WHEN v_count.finished_at IS NULL THEN library_count_special(p_count_id, NULL) ELSE (
      SELECT COALESCE(jsonb_agg(to_jsonb(y) ORDER BY y.title_id, length(y.number), y.number), '[]') FROM (
        SELECT m.title_id, c.number, m.kind AS status, c.state AS now, NULL AS name, NULL AS adm_no, NULL AS level_id, NULL AS stream, false AS is_staff, NULL::date AS given_on FROM library_moves m JOIN library_copies c ON c.id = m.copy_id WHERE m.batch_id = v_count.finish_id
        UNION ALL
        SELECT o.title_id, c.number, 'back', c.state, o.reader_name, o.reader_no, o.level_id, o.stream, o.is_staff, o.given_on FROM library_loans o JOIN library_copies c ON c.id = o.copy_id WHERE o.ended_batch = v_count.finish_id
      ) y
    ) END
  );
END;
$$;

-- When a title was counted, the latest first, for its page.
CREATE OR REPLACE FUNCTION public.get_library_counted(p_title_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_school UUID := (SELECT school_id FROM library_titles WHERE id = p_title_id);
BEGIN
  PERFORM library_check(v_school, 'library.see');
  RETURN (
    SELECT COALESCE(jsonb_agg(jsonb_build_object('id', n.id, 'name', n.name, 'at', n.finished_at, 'day', (n.finished_at AT TIME ZONE 'Africa/Nairobi')::date, 'who', library_name(v_school, n.finished_by), 'expected', l.expected, 'counted', l.counted) ORDER BY n.finished_at DESC), '[]')
    FROM library_count_lines l JOIN library_counts n ON n.id = l.count_id WHERE l.title_id = p_title_id AND n.finished_at IS NOT NULL AND l.counted IS NOT NULL
  );
END;
$$;

-- =====================================================================
-- 6. Who may call what
-- =====================================================================

DO $$
DECLARE
  f RECORD;
BEGIN
  FOR f IN SELECT p.oid::regprocedure AS name, p.proname FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname LIKE '%library%' LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.name);
    -- The names that begin with library_ are parts of the others.
    IF f.proname NOT LIKE 'library\_%' THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f.name); END IF;
  END LOOP;
END;
$$;

NOTIFY pgrst, 'reload schema';
