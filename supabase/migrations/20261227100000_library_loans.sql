-- The Library, part 2: class textbooks. Books are given to the learners of a class and taken
-- back, and the school knows who has which book.
--
-- Plan: docs/library-module-plan.md. The rules of part 1 stay: people only read these tables,
-- and everything that changes goes through the functions below, which check it first.
--
--   learner_subjects   who takes a subject that not everyone takes, for each year
--   library_loans      a book that a learner has, or had. It knows the class of that day,
--                      because a learner is in another class a year later. It can also be one
--                      that is with a member of staff (part 5)
--   library_sharers    a learner who has no book of their own and reads in that of another
--
-- Who may do it: "Can record" in the Library. Giving out, taking back, and saying that a
-- learner lost a book. Taking books out that nobody has stays with "Everything".
--
-- The Library has no access to the register of learners. It gets their name, admission number
-- and class from these functions, and nothing else.
--
-- A learner who still has books cannot be taken off the register while the Library is on, nor can a
-- member of staff be taken off the list.
--
-- Safe to run again. Run it after 20261226150000, and again each time that one is run again.

-- =====================================================================
-- 1. The tables
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.learner_subjects (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  year       INT NOT NULL CHECK (year BETWEEN 2000 AND 2200),
  takes      BOOLEAN NOT NULL,                        -- no row at all: nobody has said it yet
  set_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  set_by     UUID,
  batch_id   UUID,                                    -- known because a book was given: it goes when that is undone
  UNIQUE (student_id, subject_id, year)
);
CREATE INDEX IF NOT EXISTS learner_subjects_subject ON public.learner_subjects (subject_id, year);
CREATE INDEX IF NOT EXISTS learner_subjects_school ON public.learner_subjects (school_id, year);

CREATE TABLE IF NOT EXISTS public.library_loans (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id   UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  title_id    UUID NOT NULL REFERENCES library_titles(id),
  copy_id     UUID NOT NULL REFERENCES library_copies(id),
  student_id  UUID REFERENCES students(id) ON DELETE SET NULL,
  staff_id    UUID REFERENCES staff(id) ON DELETE SET NULL,
  is_staff    BOOLEAN NOT NULL DEFAULT false,         -- with someone of the staff, also when they are no longer on the list
  -- As they were on that day. The past stays readable when the learner is no longer on the register.
  reader_name TEXT NOT NULL,
  reader_no   TEXT,
  level_id    TEXT,
  stream      TEXT,
  given_on    DATE NOT NULL,
  year        INT NOT NULL GENERATED ALWAYS AS (EXTRACT(YEAR FROM given_on)::int) STORED,
  given_batch UUID NOT NULL,                          -- what was given in one go
  given_at    TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  given_by    UUID,
  ended_on    DATE,                                   -- none: they still have it
  ended_how   TEXT CHECK (ended_how IN ('returned', 'lost', 'worn_out')),
  ended_batch UUID,
  ended_at    TIMESTAMPTZ,
  ended_by    UUID,
  found_on    DATE,                                   -- it was lost, and is there again
  due_on      DATE,                                   -- the day to bring it back. None: a textbook, or staff who keep it
  renewals    INT NOT NULL DEFAULT 0,                 -- how often that day was moved to a later one
  CONSTRAINT library_loans_end CHECK ((ended_on IS NULL) = (ended_how IS NULL) AND ended_on >= given_on)
);
-- For a database where the table was made before staff and the day were in it.
ALTER TABLE public.library_loans ADD COLUMN IF NOT EXISTS staff_id UUID REFERENCES staff(id) ON DELETE SET NULL;
ALTER TABLE public.library_loans ADD COLUMN IF NOT EXISTS is_staff BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.library_loans ADD COLUMN IF NOT EXISTS due_on DATE;
ALTER TABLE public.library_loans ADD COLUMN IF NOT EXISTS renewals INT NOT NULL DEFAULT 0;
ALTER TABLE public.library_loans DROP CONSTRAINT IF EXISTS library_loans_reader;
ALTER TABLE public.library_loans ADD CONSTRAINT library_loans_reader CHECK (CASE WHEN is_staff THEN student_id IS NULL ELSE staff_id IS NULL END);
ALTER TABLE public.library_loans DROP CONSTRAINT IF EXISTS library_loans_due;
ALTER TABLE public.library_loans ADD CONSTRAINT library_loans_due CHECK (due_on >= given_on);
CREATE UNIQUE INDEX IF NOT EXISTS library_loans_copy_open ON public.library_loans (copy_id) WHERE ended_on IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS library_loans_reader_open ON public.library_loans (student_id, title_id) WHERE ended_on IS NULL;
CREATE INDEX IF NOT EXISTS library_loans_copy ON public.library_loans (copy_id);
CREATE INDEX IF NOT EXISTS library_loans_student ON public.library_loans (student_id);
CREATE INDEX IF NOT EXISTS library_loans_staff ON public.library_loans (staff_id) WHERE staff_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS library_loans_due_on ON public.library_loans (school_id, due_on) WHERE ended_on IS NULL AND due_on IS NOT NULL;
CREATE INDEX IF NOT EXISTS library_loans_title ON public.library_loans (title_id, given_on);
CREATE INDEX IF NOT EXISTS library_loans_school ON public.library_loans (school_id, given_on);
CREATE INDEX IF NOT EXISTS library_loans_given ON public.library_loans (given_batch);
CREATE INDEX IF NOT EXISTS library_loans_ended ON public.library_loans (ended_batch) WHERE ended_batch IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.library_sharers (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  loan_id    UUID NOT NULL REFERENCES library_loans(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  since      DATE NOT NULL,
  until      DATE,                                    -- none: as long as the other has the book
  batch_id   UUID NOT NULL,
  set_by     UUID
);
CREATE INDEX IF NOT EXISTS library_sharers_loan ON public.library_sharers (loan_id);
CREATE INDEX IF NOT EXISTS library_sharers_student ON public.library_sharers (student_id);
CREATE INDEX IF NOT EXISTS library_sharers_batch ON public.library_sharers (batch_id);

-- Who may read them. Nobody has a rule to change them.
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['learner_subjects', 'library_loans', 'library_sharers'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_read', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (school_id IN (SELECT public.my_schools(%s)))',
      t || '_read', t, CASE WHEN t = 'learner_subjects' THEN '''library.see'', ''academics.see''' ELSE '''library.see''' END);
  END LOOP;
END;
$$;

-- In the audit log: a book that was never given after all, and one that was not taken back after
-- all. Giving and taking back are in library_loans itself, with who did it.
CREATE OR REPLACE FUNCTION public.library_audit_loan()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  -- Which book it is, in words: an id says nothing to the reader of the log.
  v_book JSONB := (SELECT jsonb_build_object('title', t.name, 'number', c.number) FROM library_copies c JOIN library_titles t ON t.id = c.title_id WHERE c.id = OLD.copy_id);
BEGIN
  -- When a whole school is removed, there is no log left for this.
  IF v_book IS NULL OR NOT EXISTS (SELECT 1 FROM school_registrations WHERE id = OLD.school_id) THEN RETURN NULL; END IF;
  INSERT INTO fee_audit_logs (school_id, actor_id, action, entity, entity_id, before, after)
  VALUES (OLD.school_id, auth.uid(), lower(TG_OP), TG_TABLE_NAME, OLD.id, to_jsonb(OLD) || v_book, CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(NEW) || v_book END);
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS library_loans_audit ON public.library_loans;
CREATE TRIGGER library_loans_audit AFTER DELETE ON public.library_loans
  FOR EACH ROW EXECUTE FUNCTION public.library_audit_loan();
DROP TRIGGER IF EXISTS library_loans_audit_end ON public.library_loans;
CREATE TRIGGER library_loans_audit_end AFTER UPDATE ON public.library_loans
  FOR EACH ROW WHEN (OLD.ended_how IS NOT NULL AND OLD.ended_how IS DISTINCT FROM NEW.ended_how) EXECUTE FUNCTION public.library_audit_loan();

-- A learner who leaves gives the books back first, and so does someone of the staff.
CREATE OR REPLACE FUNCTION public.library_keep_reader()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_many INT;
BEGIN
  -- Not when the whole school is removed, or no longer uses the Library. to_jsonb, so that this
  -- still works after supabase/undo has taken the departments away.
  IF EXISTS (SELECT 1 FROM school_registrations r WHERE r.id = OLD.school_id AND to_jsonb(r) -> 'departments' ? 'library') THEN
    SELECT count(*) INTO v_many FROM library_loans WHERE (student_id = OLD.id OR staff_id = OLD.id) AND ended_on IS NULL;
    IF v_many > 0 THEN
      RAISE EXCEPTION '% still has % of the Library. Take % back first, or say that % lost',
        CASE TG_TABLE_NAME WHEN 'staff' THEN library_staff_name(to_jsonb(OLD) ->> 'full_name') ELSE library_reader_name(to_jsonb(OLD) ->> 'first_name', to_jsonb(OLD) ->> 'last_name') END,
        CASE WHEN v_many = 1 THEN 'a book' ELSE v_many || ' books' END, CASE WHEN v_many = 1 THEN 'it' ELSE 'them' END, CASE WHEN v_many = 1 THEN 'it is' ELSE 'they are' END
        USING HINT = 'library';
    END IF;
  END IF;
  RETURN OLD;
END;
$$;
DROP TRIGGER IF EXISTS library_keep_reader ON public.students;
CREATE TRIGGER library_keep_reader BEFORE DELETE ON public.students
  FOR EACH ROW EXECUTE FUNCTION public.library_keep_reader();
DROP TRIGGER IF EXISTS library_keep_reader ON public.staff;
CREATE TRIGGER library_keep_reader BEFORE DELETE ON public.staff
  FOR EACH ROW EXECUTE FUNCTION public.library_keep_reader();

-- =====================================================================
-- 2. What the functions share. Nobody can call these from outside
-- =====================================================================

CREATE OR REPLACE FUNCTION public.library_reader_name(p_first TEXT, p_last TEXT)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT COALESCE(library_text(concat_ws(' ', p_first, p_last)), 'A learner without a name') $$;

CREATE OR REPLACE FUNCTION public.library_staff_name(p_name TEXT)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT COALESCE(library_text(p_name), 'Someone without a name') $$;

-- 'f3', 'East' gives Form 3 East.
CREATE OR REPLACE FUNCTION public.library_class_name(p_level TEXT, p_stream TEXT)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = public
AS $$
  SELECT NULLIF(concat_ws(' ', CASE WHEN p_level ~ '^pp\d+$' THEN upper(p_level) WHEN p_level ~ '^g\d+$' THEN 'Grade ' || substr(p_level, 2) WHEN p_level ~ '^f\d+$' THEN 'Form ' || substr(p_level, 2) ELSE p_level END, library_text(p_stream)), '')
$$;

-- "Faith Wanjiru, 1023, Form 3 East". Staff: only the name
CREATE OR REPLACE FUNCTION public.library_reader_line(p_name TEXT, p_no TEXT, p_level TEXT, p_stream TEXT)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT concat_ws(', ', p_name, library_text(p_no), library_class_name(p_level, p_stream)) $$;

-- The day someone typed for something that has happened.
CREATE OR REPLACE FUNCTION public.library_day(p_day DATE)
RETURNS VOID LANGUAGE plpgsql STABLE SET search_path = public
AS $$
BEGIN
  IF p_day IS NULL OR p_day > library_today() THEN RAISE EXCEPTION 'Choose a day that is not still to come'; END IF;
  IF p_day < DATE '2000-01-01' THEN RAISE EXCEPTION 'That day is too long ago'; END IF;
END;
$$;

-- Everything that happens to the books of a title happens one after the other. The titles are
-- always taken in the same order, so that two people never wait for each other.
CREATE OR REPLACE FUNCTION public.library_lock_titles(p_school_id UUID, p_title_ids UUID[])
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  PERFORM 1 FROM library_titles WHERE id = ANY (p_title_ids) AND school_id = p_school_id ORDER BY id FOR UPDATE;
END;
$$;

-- The subjects that not everyone in the class takes.
CREATE OR REPLACE FUNCTION public.library_is_choice(p_type TEXT)
RETURNS BOOLEAN LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT COALESCE(p_type, '') IN ('Optional', 'Elective') $$;

-- =====================================================================
-- 3. Changing something
-- =====================================================================

-- Who takes a subject that not everyone takes.
--   p_rows  [{ student_id, subject_id, takes }]. takes null: nobody knows it after all
CREATE OR REPLACE FUNCTION public.save_library_takers(p_school_id UUID, p_year INT, p_rows JSONB)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_many INT;
BEGIN
  PERFORM library_check(p_school_id, 'library.edit');
  IF p_year IS NULL OR p_year NOT BETWEEN 2000 AND 2200 THEN RAISE EXCEPTION 'Choose the year'; END IF;
  IF jsonb_typeof(p_rows) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Nothing was chosen'; END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_to_recordset(p_rows) AS r(student_id UUID, subject_id UUID, takes BOOLEAN)
    LEFT JOIN students s ON s.id = r.student_id AND s.school_id = p_school_id
    LEFT JOIN subjects u ON u.id = r.subject_id AND u.school_id = p_school_id AND u.level_category = s.level_id
    WHERE s.id IS NULL OR u.id IS NULL
  ) THEN RAISE EXCEPTION 'A learner or a subject of this class has changed in the meantime. Open the class again'; END IF;

  DELETE FROM learner_subjects l USING jsonb_to_recordset(p_rows) AS r(student_id UUID, subject_id UUID, takes BOOLEAN)
  WHERE l.student_id = r.student_id AND l.subject_id = r.subject_id AND l.year = p_year AND r.takes IS NULL;
  INSERT INTO learner_subjects AS l (school_id, student_id, subject_id, year, takes, set_by)
  SELECT DISTINCT ON (r.student_id, r.subject_id) p_school_id, r.student_id, r.subject_id, p_year, r.takes, auth.uid()
  FROM jsonb_to_recordset(p_rows) AS r(student_id UUID, subject_id UUID, takes BOOLEAN)
  WHERE r.takes IS NOT NULL ORDER BY r.student_id, r.subject_id
  ON CONFLICT (student_id, subject_id, year) DO UPDATE SET takes = EXCLUDED.takes, set_at = now(), set_by = EXCLUDED.set_by, batch_id = NULL
    WHERE l.takes <> EXCLUDED.takes OR l.batch_id IS NOT NULL;
  GET DIAGNOSTICS v_many = ROW_COUNT;
  RETURN v_many;
END;
$$;

-- Books go to learners. All of it, or nothing.
--   p_lines      [{ student_id, title_id, number }]: which learner gets which book
--   p_shares     [{ student_id, title_id, with_id }]: who has none, and reads with whom
--   p_is_marked  the numbers are written in these books now
CREATE OR REPLACE FUNCTION public.give_library_books(p_school_id UUID, p_id UUID, p_day DATE, p_lines JSONB, p_shares JSONB, p_is_marked BOOLEAN)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_lines  JSONB := CASE WHEN jsonb_typeof(p_lines) = 'array' THEN p_lines ELSE '[]' END;
  v_shares JSONB := CASE WHEN jsonb_typeof(p_shares) = 'array' THEN p_shares ELSE '[]' END;
  v_given  INT;
  v_shared INT;
  x        RECORD;
BEGIN
  PERFORM library_check(p_school_id, 'library.edit');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  PERFORM library_lock_titles(p_school_id, ARRAY(SELECT (l ->> 'title_id')::uuid FROM jsonb_array_elements(v_lines || v_shares) l));

  -- Sent twice, because the first answer never came: it is done already.
  SELECT count(*) INTO v_given FROM library_loans WHERE given_batch = p_id AND school_id = p_school_id;
  SELECT count(*) INTO v_shared FROM library_sharers WHERE batch_id = p_id AND school_id = p_school_id;
  IF v_given + v_shared > 0 THEN RETURN jsonb_build_object('given', v_given, 'shared', v_shared); END IF;

  PERFORM library_day(p_day);
  IF jsonb_array_length(v_lines) + jsonb_array_length(v_shares) = 0 THEN RAISE EXCEPTION 'Choose at least one book'; END IF;
  IF jsonb_array_length(v_lines) > 3000 THEN RAISE EXCEPTION 'This is more than 3,000 books. Give them in parts'; END IF;

  -- The learners and the titles.
  IF EXISTS (SELECT 1 FROM jsonb_to_recordset(v_lines || v_shares) AS l(student_id UUID, title_id UUID, with_id UUID)
             WHERE NOT EXISTS (SELECT 1 FROM students s WHERE s.id = l.student_id AND s.school_id = p_school_id)) THEN
    RAISE EXCEPTION 'One of the learners is no longer on the register. Open the class again';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_to_recordset(v_lines || v_shares) AS l(title_id UUID) WHERE NOT EXISTS (SELECT 1 FROM library_titles t WHERE t.id = l.title_id AND t.school_id = p_school_id)) THEN
    RAISE EXCEPTION 'One of the titles was not found';
  END IF;

  -- A learner has one book of a title.
  SELECT library_reader_name(s.first_name, s.last_name) AS name, t.name AS title, c.number INTO x
  FROM jsonb_to_recordset(v_lines) AS l(student_id UUID, title_id UUID)
  JOIN library_loans o ON o.student_id = l.student_id AND o.title_id = l.title_id AND o.ended_on IS NULL
  JOIN library_copies c ON c.id = o.copy_id JOIN library_titles t ON t.id = o.title_id JOIN students s ON s.id = l.student_id LIMIT 1;
  IF x.name IS NOT NULL THEN RAISE EXCEPTION '% has "%" already: number %', x.name, x.title, x.number USING HINT = 'changed'; END IF;
  SELECT library_reader_name(s.first_name, s.last_name) AS name, t.name AS title INTO x
  FROM (SELECT l.student_id, l.title_id FROM jsonb_to_recordset(v_lines) AS l(student_id UUID, title_id UUID) GROUP BY 1, 2 HAVING count(*) > 1) d
  JOIN students s ON s.id = d.student_id JOIN library_titles t ON t.id = d.title_id LIMIT 1;
  IF x.name IS NOT NULL THEN RAISE EXCEPTION '% would get "%" twice', x.name, x.title; END IF;

  -- The books.
  SELECT min(l.number) AS number INTO x FROM jsonb_to_recordset(v_lines) AS l(number TEXT) GROUP BY upper(btrim(l.number)) HAVING count(*) > 1 LIMIT 1;
  IF x.number IS NOT NULL THEN RAISE EXCEPTION 'Number % is there twice. A book can go to one learner only', x.number; END IF;
  SELECT l.number, t.name AS title, c.id, c.state, c.title_id = l.title_id AS is_same, k.name AS other,
         (SELECT library_reader_line(o.reader_name, o.reader_no, o.level_id, o.stream) FROM library_loans o WHERE o.copy_id = c.id AND o.ended_on IS NULL) AS reader INTO x
  FROM jsonb_to_recordset(v_lines) AS l(title_id UUID, number TEXT)
  JOIN library_titles t ON t.id = l.title_id
  LEFT JOIN library_copies c ON c.school_id = p_school_id AND upper(c.number) = upper(btrim(l.number))
  LEFT JOIN library_titles k ON k.id = c.title_id
  WHERE c.id IS NULL OR c.title_id <> l.title_id OR c.state <> 'in' ORDER BY length(l.number), l.number LIMIT 1;
  IF x.title IS NOT NULL THEN
    RAISE EXCEPTION '%', CASE
      WHEN library_text(x.number) IS NULL THEN format('Every learner who gets "%s" needs the number of a book', x.title)
      WHEN x.id IS NULL THEN format('There is no book with the number %s', x.number)
      WHEN NOT x.is_same THEN format('Number %s is on a copy of "%s", not of "%s"', x.number, x.other, x.title)
      WHEN x.reader IS NOT NULL THEN format('Book %s is with %s', x.number, x.reader)
      ELSE format('Book %s is not in the stock any more', x.number) END USING HINT = CASE WHEN x.is_same THEN 'changed' ELSE '' END;
  END IF;
  -- What was in the school before the app may have been given before it was recorded.
  SELECT c.number INTO x FROM jsonb_to_recordset(v_lines) AS l(number TEXT)
  JOIN library_copies c ON c.school_id = p_school_id AND upper(c.number) = upper(btrim(l.number)) JOIN library_receipts r ON r.id = c.receipt_id
  WHERE EXISTS (SELECT 1 FROM library_moves m WHERE m.copy_id = c.id AND m.day > p_day AND NOT (m.kind = 'received' AND r.is_opening))
     OR EXISTS (SELECT 1 FROM library_loans o WHERE o.copy_id = c.id AND o.ended_on > p_day)
  ORDER BY length(c.number), c.number LIMIT 1;
  IF x.number IS NOT NULL THEN RAISE EXCEPTION 'Book % was not on the shelf on that day. Choose a later one', x.number; END IF;

  INSERT INTO library_loans (school_id, title_id, copy_id, student_id, reader_name, reader_no, level_id, stream, given_on, given_batch, given_by)
  SELECT p_school_id, c.title_id, c.id, s.id, library_reader_name(s.first_name, s.last_name), library_text(s.adm_no), s.level_id, m.name, p_day, p_id, auth.uid()
  FROM jsonb_to_recordset(v_lines) AS l(student_id UUID, number TEXT)
  JOIN students s ON s.id = l.student_id LEFT JOIN streams m ON m.id = s.stream_id
  JOIN library_copies c ON c.school_id = p_school_id AND upper(c.number) = upper(btrim(l.number));
  GET DIAGNOSTICS v_given = ROW_COUNT;
  UPDATE library_copies c SET state = 'out', is_marked = c.is_marked OR COALESCE(p_is_marked, false) FROM library_loans o WHERE o.given_batch = p_id AND c.id = o.copy_id;

  -- Someone with a book of their own no longer shares, and nobody shares with two.
  UPDATE library_sharers h SET until = greatest(h.since, p_day)
  FROM library_loans o, jsonb_to_recordset(v_lines || v_shares) AS l(student_id UUID, title_id UUID)
  WHERE o.id = h.loan_id AND o.ended_on IS NULL AND h.until IS NULL AND h.student_id = l.student_id AND o.title_id = l.title_id;
  SELECT library_reader_name(s.first_name, s.last_name) AS name, library_reader_name(w.first_name, w.last_name) AS other, t.name AS title,
         EXISTS (SELECT 1 FROM library_loans o WHERE o.student_id = l.student_id AND o.title_id = l.title_id AND o.ended_on IS NULL) AS has_own INTO x
  FROM jsonb_to_recordset(v_shares) AS l(student_id UUID, title_id UUID, with_id UUID)
  JOIN students s ON s.id = l.student_id JOIN library_titles t ON t.id = l.title_id LEFT JOIN students w ON w.id = l.with_id AND w.school_id = p_school_id
  WHERE EXISTS (SELECT 1 FROM library_loans o WHERE o.student_id = l.student_id AND o.title_id = l.title_id AND o.ended_on IS NULL)
     OR NOT EXISTS (SELECT 1 FROM library_loans o WHERE o.student_id = l.with_id AND o.title_id = l.title_id AND o.ended_on IS NULL AND o.given_on <= p_day) LIMIT 1;
  IF x.name IS NOT NULL THEN
    RAISE EXCEPTION '%', CASE WHEN x.has_own THEN format('%s has a book of "%s" already and need not share', x.name, x.title)
                              ELSE format('%s cannot share "%s" with %s, who has no copy of it', x.name, x.title, COALESCE(x.other, 'someone')) END USING HINT = 'changed';
  END IF;
  INSERT INTO library_sharers (school_id, loan_id, student_id, since, batch_id, set_by)
  SELECT DISTINCT ON (l.student_id, l.title_id) p_school_id, o.id, l.student_id, p_day, p_id, auth.uid()
  FROM jsonb_to_recordset(v_shares) AS l(student_id UUID, title_id UUID, with_id UUID)
  JOIN library_loans o ON o.student_id = l.with_id AND o.title_id = l.title_id AND o.ended_on IS NULL ORDER BY l.student_id, l.title_id;
  GET DIAGNOSTICS v_shared = ROW_COUNT;

  -- Whoever gets the book of a subject that not everyone takes, takes it. What someone said stays.
  INSERT INTO learner_subjects (school_id, student_id, subject_id, year, takes, set_by, batch_id)
  SELECT DISTINCT p_school_id, s.id, u.id, EXTRACT(YEAR FROM p_day)::int, true, auth.uid(), p_id
  FROM jsonb_to_recordset(v_lines || v_shares) AS l(student_id UUID, title_id UUID)
  JOIN students s ON s.id = l.student_id JOIN library_titles t ON t.id = l.title_id
  JOIN subjects u ON u.school_id = p_school_id AND u.level_category = s.level_id AND lower(btrim(u.name)) = lower(btrim(t.subject)) AND library_is_choice(u.type)
  WHERE t.kind IN ('textbook', 'set_book')
  ON CONFLICT (student_id, subject_id, year) DO NOTHING;
  RETURN jsonb_build_object('given', v_given, 'shared', v_shared);
END;
$$;

-- Books come back, or the learner says that one is lost.
--   p_lines  [{ loan_id, how }]: 'returned', 'lost' or 'worn_out' (it came back, but nobody can
--            use it any more). The last two leave the stock
CREATE OR REPLACE FUNCTION public.take_back_library_books(p_school_id UUID, p_id UUID, p_day DATE, p_lines JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_many INT;
  x      RECORD;
BEGIN
  PERFORM library_check(p_school_id, 'library.edit');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  IF jsonb_typeof(p_lines) IS DISTINCT FROM 'array' OR jsonb_array_length(p_lines) = 0 THEN RAISE EXCEPTION 'Choose at least one book'; END IF;
  PERFORM library_lock_titles(p_school_id, ARRAY(SELECT o.title_id FROM library_loans o JOIN jsonb_to_recordset(p_lines) AS l(loan_id UUID) ON l.loan_id = o.id));
  SELECT count(*) INTO v_many FROM library_loans WHERE ended_batch = p_id AND school_id = p_school_id;

  IF v_many = 0 THEN
    PERFORM library_day(p_day);
    IF EXISTS (SELECT 1 FROM jsonb_to_recordset(p_lines) AS l(how TEXT) WHERE COALESCE(l.how, '') NOT IN ('returned', 'lost', 'worn_out')) THEN RAISE EXCEPTION 'Choose what happened to the books'; END IF;
    IF (SELECT count(DISTINCT l.loan_id) < count(*) FROM jsonb_to_recordset(p_lines) AS l(loan_id UUID)) THEN RAISE EXCEPTION 'One of the books is there twice'; END IF;
    SELECT o.id, o.ended_on, o.given_on, o.reader_name, c.number INTO x
    FROM jsonb_to_recordset(p_lines) AS l(loan_id UUID)
    LEFT JOIN library_loans o ON o.id = l.loan_id AND o.school_id = p_school_id LEFT JOIN library_copies c ON c.id = o.copy_id
    WHERE o.id IS NULL OR o.ended_on IS NOT NULL OR o.given_on > p_day ORDER BY length(c.number), c.number LIMIT 1;
    IF FOUND THEN
      RAISE EXCEPTION '%', CASE WHEN x.id IS NULL THEN 'One of the books is no longer with this learner. Open the class again'
        WHEN x.ended_on IS NOT NULL THEN format('Book %s of %s was taken back already', x.number, x.reader_name)
        ELSE format('%s got book %s on %s, after that day. Choose a later one', x.reader_name, x.number, to_char(x.given_on, 'FMDD FMMonth YYYY')) END
        USING HINT = CASE WHEN x.id IS NULL OR x.ended_on IS NOT NULL THEN 'changed' ELSE '' END;
    END IF;

    UPDATE library_loans o SET ended_on = p_day, ended_how = l.how, ended_batch = p_id, ended_at = clock_timestamp(), ended_by = auth.uid()
    FROM jsonb_to_recordset(p_lines) AS l(loan_id UUID, how TEXT) WHERE o.id = l.loan_id;
    UPDATE library_copies c SET state = CASE o.ended_how WHEN 'returned' THEN 'in' WHEN 'lost' THEN 'lost' ELSE 'gone' END FROM library_loans o WHERE o.ended_batch = p_id AND c.id = o.copy_id;
    INSERT INTO library_moves (school_id, title_id, copy_id, batch_id, day, kind, change, reason, created_by)
    SELECT p_school_id, o.title_id, o.copy_id, p_id, p_day, o.ended_how, -1, 'With ' || library_reader_line(o.reader_name, o.reader_no, o.level_id, o.stream), auth.uid()
    FROM library_loans o WHERE o.ended_batch = p_id AND o.ended_how <> 'returned';
  END IF;
  RETURN (SELECT jsonb_build_object('returned', count(*) FILTER (WHERE ended_how = 'returned'), 'lost', count(*) FILTER (WHERE ended_how = 'lost'), 'worn_out', count(*) FILTER (WHERE ended_how = 'worn_out'))
          FROM library_loans WHERE ended_batch = p_id);
END;
$$;

-- It was not taken back after all: the reader has the book again, as before.
CREATE OR REPLACE FUNCTION public.reopen_library_loans(p_school_id UUID, p_loan_ids UUID[])
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_many INT;
  x      RECORD;
BEGIN
  PERFORM library_check(p_school_id, 'library.edit');
  PERFORM library_lock_titles(p_school_id, ARRAY(SELECT title_id FROM library_loans WHERE id = ANY (p_loan_ids)));
  SELECT count(*) INTO v_many FROM library_loans WHERE id = ANY (p_loan_ids) AND school_id = p_school_id;
  IF v_many = 0 OR v_many < (SELECT count(DISTINCT u) FROM unnest(p_loan_ids) u) THEN RAISE EXCEPTION 'One of the books was not found'; END IF;

  SELECT o.reader_name, COALESCE(o.student_id, o.staff_id) AS reader_id, o.is_staff, c.number, c.state, t.name AS title,
         EXISTS (SELECT 1 FROM library_loans n WHERE n.student_id = o.student_id AND n.title_id = o.title_id AND n.ended_on IS NULL) AS has_other,
         (SELECT library_reader_line(n.reader_name, n.reader_no, n.level_id, n.stream) FROM library_loans n WHERE n.copy_id = o.copy_id AND n.ended_on IS NULL) AS reader INTO x
  FROM library_loans o JOIN library_copies c ON c.id = o.copy_id JOIN library_titles t ON t.id = o.title_id
  WHERE o.id = ANY (p_loan_ids) AND o.ended_on IS NOT NULL AND (
    COALESCE(o.student_id, o.staff_id) IS NULL OR o.found_on IS NOT NULL OR c.state <> CASE o.ended_how WHEN 'returned' THEN 'in' WHEN 'lost' THEN 'lost' ELSE 'gone' END
    OR EXISTS (SELECT 1 FROM library_loans n WHERE n.id <> o.id AND ((n.student_id = o.student_id AND n.title_id = o.title_id AND n.ended_on IS NULL) OR (n.copy_id = o.copy_id AND n.given_at > o.given_at)))
    OR EXISTS (SELECT 1 FROM library_moves m WHERE m.copy_id = o.copy_id AND m.created_at > o.ended_at AND m.batch_id <> o.ended_batch))
  LIMIT 1;
  IF FOUND THEN
    RAISE EXCEPTION '%', CASE WHEN x.reader_id IS NULL THEN format('%s is no longer on the %s', x.reader_name, CASE WHEN x.is_staff THEN 'list of staff' ELSE 'register' END)
      WHEN x.has_other THEN format('%s has another copy of "%s" now', x.reader_name, x.title)
      WHEN x.reader IS NOT NULL THEN format('Book %s is with %s now', x.number, x.reader)
      ELSE format('Something has happened to book %s since then, so this cannot be undone', x.number) END;
  END IF;

  -- A book that had left the stock never left it. That someone said so stays in the audit log.
  DELETE FROM library_moves m USING library_loans o
  WHERE o.id = ANY (p_loan_ids) AND m.batch_id = o.ended_batch AND m.copy_id = o.copy_id AND m.kind = o.ended_how;
  UPDATE library_copies c SET state = 'out' FROM library_loans o WHERE o.id = ANY (p_loan_ids) AND o.ended_on IS NOT NULL AND c.id = o.copy_id;
  UPDATE library_loans SET ended_on = NULL, ended_how = NULL, ended_batch = NULL, ended_at = NULL, ended_by = NULL WHERE id = ANY (p_loan_ids) AND ended_on IS NOT NULL;
  RETURN v_many;
END;
$$;

-- It was never given: the wrong learner, or the wrong class. The books are on the shelf again.
--   p_loan_ids  these, or none, and p_batch_id: all that was given in one go, with who shares
CREATE OR REPLACE FUNCTION public.cancel_library_loans(p_school_id UUID, p_loan_ids UUID[], p_batch_id UUID)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ids   UUID[];
  v_batch UUID[];
  v_many  INT;
  x       RECORD;
BEGIN
  PERFORM library_check(p_school_id, 'library.edit');
  v_ids := ARRAY(SELECT id FROM library_loans WHERE school_id = p_school_id AND (id = ANY (p_loan_ids) OR given_batch = p_batch_id));
  v_batch := p_batch_id || ARRAY(SELECT DISTINCT given_batch FROM library_loans WHERE id = ANY (v_ids));
  PERFORM library_lock_titles(p_school_id, ARRAY(SELECT title_id FROM library_loans WHERE id = ANY (v_ids)));
  SELECT o.reader_name, c.number INTO x FROM library_loans o JOIN library_copies c ON c.id = o.copy_id
  WHERE o.id = ANY (v_ids) AND o.ended_on IS NOT NULL ORDER BY length(c.number), c.number LIMIT 1;
  IF FOUND THEN RAISE EXCEPTION 'Book % of % was taken back already', x.number, x.reader_name USING HINT = 'changed'; END IF;
  UPDATE library_copies c SET state = 'in' FROM library_loans o WHERE o.id = ANY (v_ids) AND c.id = o.copy_id;
  DELETE FROM library_loans WHERE id = ANY (v_ids);
  GET DIAGNOSTICS v_many = ROW_COUNT;
  DELETE FROM library_sharers WHERE batch_id = p_batch_id AND school_id = p_school_id;
  -- Nor does the book say any longer that they take the subject.
  DELETE FROM learner_subjects l USING subjects u
  WHERE l.school_id = p_school_id AND l.batch_id = ANY (v_batch) AND u.id = l.subject_id
    AND NOT EXISTS (
      SELECT 1 FROM library_loans o JOIN library_titles t ON t.id = o.title_id
      WHERE o.student_id = l.student_id AND o.year = l.year AND lower(btrim(t.subject)) = lower(btrim(u.name)))
    AND NOT EXISTS (
      SELECT 1 FROM library_sharers h JOIN library_loans o ON o.id = h.loan_id JOIN library_titles t ON t.id = o.title_id
      WHERE h.student_id = l.student_id AND EXTRACT(YEAR FROM h.since) = l.year AND lower(btrim(t.subject)) = lower(btrim(u.name)));
  RETURN v_many;
END;
$$;

-- They no longer share.
CREATE OR REPLACE FUNCTION public.stop_library_shares(p_school_id UUID, p_ids UUID[], p_day DATE)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_many INT;
BEGIN
  PERFORM library_check(p_school_id, 'library.edit');
  PERFORM library_day(p_day);
  UPDATE library_sharers SET until = greatest(since, p_day) WHERE id = ANY (p_ids) AND school_id = p_school_id AND until IS NULL;
  GET DIAGNOSTICS v_many = ROW_COUNT;
  RETURN v_many;
END;
$$;

-- =====================================================================
-- 4. Part 1, now that books can be with someone
-- =====================================================================

-- A delivery that was typed wrong. Its books go, as if they had never come, and it stays in the
-- list with the reason. Not when something else has happened to one of them.
CREATE OR REPLACE FUNCTION public.void_library_receipt(p_id UUID, p_reason TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_receipt library_receipts;
  v_number  TEXT;
BEGIN
  SELECT * INTO v_receipt FROM library_receipts WHERE id = p_id FOR UPDATE;
  PERFORM library_check(v_receipt.school_id, 'library.setup');
  IF v_receipt.is_void THEN RAISE EXCEPTION '% is void already', v_receipt.receipt_no; END IF;
  IF library_text(p_reason) IS NULL THEN RAISE EXCEPTION 'Say why'; END IF;
  PERFORM library_lock_titles(v_receipt.school_id, ARRAY(SELECT title_id FROM library_receipt_lines WHERE receipt_id = p_id));
  PERFORM 1 FROM library_copies WHERE receipt_id = p_id ORDER BY id FOR UPDATE;
  SELECT c.number INTO v_number FROM library_copies c
  WHERE c.receipt_id = p_id AND (c.state <> 'in' OR EXISTS (SELECT 1 FROM library_moves m WHERE m.copy_id = c.id AND m.kind <> 'received') OR EXISTS (SELECT 1 FROM library_loans o WHERE o.copy_id = c.id))
  ORDER BY length(c.number), c.number LIMIT 1;
  IF v_number IS NOT NULL THEN RAISE EXCEPTION 'Something has happened to book % since it came, so this delivery cannot be taken back. Take out the books that are not there', v_number; END IF;
  DELETE FROM library_copies WHERE receipt_id = p_id;
  UPDATE library_receipts SET is_void = true, void_reason = library_text(p_reason), voided_at = now(), voided_by = auth.uid() WHERE id = p_id;
END;
$$;

-- Books leave the stock for good.
--   p_kind      'worn_out', 'lost' or 'sent_away', such as to another school
--   p_copy_ids  which ones; or none, and p_quantity: any that are on the shelf. Those without a
--               number in them go first, because nobody can tell which they are
CREATE OR REPLACE FUNCTION public.take_out_library_books(p_id UUID, p_title_id UUID, p_copy_ids UUID[], p_quantity INT, p_kind TEXT, p_day DATE, p_reason TEXT)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_title library_titles;
  v_ids   UUID[];
  v_many  INT;
  v_late  TEXT;
BEGIN
  SELECT * INTO v_title FROM library_titles WHERE id = p_title_id FOR UPDATE; -- one at a time
  PERFORM library_check(v_title.school_id, 'library.setup');
  SELECT count(*) INTO v_many FROM library_moves WHERE batch_id = p_id AND title_id = p_title_id;
  IF v_many > 0 THEN RETURN v_many; END IF;
  IF COALESCE(p_kind, '') NOT IN ('worn_out', 'lost', 'sent_away') THEN RAISE EXCEPTION 'Choose what happened to the books'; END IF;
  IF p_day IS NULL OR p_day > library_today() THEN RAISE EXCEPTION 'Choose a day that is not still to come'; END IF;
  IF library_text(p_reason) IS NULL THEN RAISE EXCEPTION 'Say why'; END IF;

  v_many := COALESCE(cardinality(p_copy_ids), p_quantity, 0);
  IF v_many < 1 THEN RAISE EXCEPTION 'Choose how many books'; END IF;
  v_ids := ARRAY(
    SELECT c.id FROM library_copies c JOIN library_receipts r ON r.id = c.receipt_id
    WHERE c.title_id = p_title_id AND c.state = 'in' AND (p_copy_ids IS NULL OR c.id = ANY (p_copy_ids))
    ORDER BY c.is_marked, array_position(ARRAY['worn', 'good', 'new'], c.condition), r.received_on, length(c.number), c.number
    LIMIT v_many
  );
  IF cardinality(v_ids) < v_many THEN
    RAISE EXCEPTION '%', CASE WHEN p_copy_ids IS NOT NULL THEN 'Some of these books are not on the shelf any more. Open the title again'
                              ELSE format('There are only %s on the shelf', cardinality(v_ids)) END;
  END IF;
  SELECT c.number INTO v_late FROM library_copies c WHERE c.id = ANY (v_ids) AND EXISTS (SELECT 1 FROM library_moves m WHERE m.copy_id = c.id AND m.day > p_day) LIMIT 1;
  IF v_late IS NOT NULL THEN RAISE EXCEPTION 'Book % came in after that day. Choose a later one', v_late; END IF;
  SELECT c.number INTO v_late FROM library_copies c WHERE c.id = ANY (v_ids) AND EXISTS (SELECT 1 FROM library_loans o WHERE o.copy_id = c.id AND o.ended_on > p_day) LIMIT 1;
  IF v_late IS NOT NULL THEN RAISE EXCEPTION 'Book % was with someone on that day. Choose a later one', v_late; END IF;

  UPDATE library_copies SET state = CASE WHEN p_kind = 'lost' THEN 'lost' ELSE 'gone' END WHERE id = ANY (v_ids);
  INSERT INTO library_moves (school_id, title_id, copy_id, batch_id, day, kind, change, reason, created_by)
  SELECT v_title.school_id, p_title_id, u, p_id, p_day, p_kind, -1, library_text(p_reason), auth.uid() FROM unnest(v_ids) u;
  RETURN v_many;
END;
$$;

-- Books come back into the stock.  p_kind: 'found', or 'corrected' when they had never left
CREATE OR REPLACE FUNCTION public.put_back_library_books(p_id UUID, p_title_id UUID, p_copy_ids UUID[], p_kind TEXT, p_day DATE, p_reason TEXT)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_title library_titles;
  v_many  INT;
  v_late  TEXT;
BEGIN
  SELECT * INTO v_title FROM library_titles WHERE id = p_title_id FOR UPDATE;
  PERFORM library_check(v_title.school_id, 'library.setup');
  SELECT count(*) INTO v_many FROM library_moves WHERE batch_id = p_id AND title_id = p_title_id;
  IF v_many > 0 THEN RETURN v_many; END IF;
  IF COALESCE(p_kind, '') NOT IN ('found', 'corrected') THEN RAISE EXCEPTION 'Choose why the books are back'; END IF;
  IF p_day IS NULL OR p_day > library_today() THEN RAISE EXCEPTION 'Choose a day that is not still to come'; END IF;
  SELECT count(DISTINCT u) INTO v_many FROM unnest(p_copy_ids) u;
  IF v_many < 1 THEN RAISE EXCEPTION 'Choose the books that are back'; END IF;
  IF (SELECT count(*) FROM library_copies WHERE title_id = p_title_id AND state IN ('lost', 'gone', 'missing') AND id = ANY (p_copy_ids)) < v_many THEN
    RAISE EXCEPTION 'Some of these books are in the stock already. Open the title again';
  END IF;
  SELECT c.number INTO v_late FROM library_copies c WHERE c.id = ANY (p_copy_ids) AND EXISTS (SELECT 1 FROM library_moves m WHERE m.copy_id = c.id AND m.day > p_day) LIMIT 1;
  IF v_late IS NOT NULL THEN RAISE EXCEPTION 'Book % left after that day. Choose a later one', v_late; END IF;

  UPDATE library_copies SET state = 'in' WHERE id = ANY (p_copy_ids);
  INSERT INTO library_moves (school_id, title_id, copy_id, batch_id, day, kind, change, reason, created_by)
  SELECT DISTINCT v_title.school_id, p_title_id, u, p_id, p_day, p_kind, 1, library_text(p_reason), auth.uid() FROM unnest(p_copy_ids) u;
  -- The learner who had lost it: the book is there again, or had been given back all the time.
  UPDATE library_loans o SET found_on = CASE WHEN p_kind = 'found' THEN p_day END, ended_how = CASE WHEN p_kind = 'found' THEN o.ended_how ELSE 'returned' END
  WHERE o.copy_id = ANY (p_copy_ids) AND o.ended_how IN ('lost', 'worn_out') AND o.found_on IS NULL
    AND o.given_at = (SELECT max(n.given_at) FROM library_loans n WHERE n.copy_id = o.copy_id);
  RETURN v_many;
END;
$$;

-- What happened to the books of a title, the latest first. What was done in one go is one line.
CREATE OR REPLACE FUNCTION public.get_library_history(p_title_id UUID)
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
  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object('id', h.batch_id || h.kind || COALESCE(h.reason, ''), 'day', h.day, 'at', h.at, 'kind', h.kind, 'quantity', h.many, 'change', h.change, 'numbers', h.numbers,
             'reason', h.reason, 'who', library_name(v_school, h.created_by), 'receipt_id', r.id, 'receipt_no', r.receipt_no, 'source', r.source, 'is_opening', r.is_opening, 'from_whom', r.from_whom)
           ORDER BY h.day DESC, h.at DESC)
    FROM (
      SELECT m.batch_id, m.kind, m.day, m.reason, m.created_by, max(m.at) AS at, count(*) AS many, sum(m.change) AS change,
             CASE WHEN count(*) <= 12 THEN to_jsonb(array_agg(c.number ORDER BY length(c.number), c.number)) END AS numbers
      FROM (
        SELECT copy_id, batch_id, kind, day, reason, created_by, created_at AS at, change FROM library_moves WHERE title_id = p_title_id
        UNION ALL
        -- Given to a class or to staff, and taken back. Books that were lost or worn out then are in library_moves.
        SELECT copy_id, given_batch, 'given', given_on, CASE WHEN is_staff THEN 'Staff' ELSE library_class_name(level_id, stream) END, given_by, given_at, 0 FROM library_loans WHERE title_id = p_title_id
        UNION ALL
        SELECT copy_id, ended_batch, 'returned', ended_on, CASE WHEN is_staff THEN 'Staff' ELSE library_class_name(level_id, stream) END, ended_by, ended_at, 0 FROM library_loans WHERE title_id = p_title_id AND ended_how = 'returned'
      ) m JOIN library_copies c ON c.id = m.copy_id
      GROUP BY m.batch_id, m.kind, m.day, m.reason, m.created_by
    ) h
    LEFT JOIN library_receipts r ON r.id = h.batch_id AND h.kind = 'received'
  ), '[]');
END;
$$;

-- The stock of every title over some days: what there was, what came, what left, what there is.
-- What was in the school before the app counts as "there was". ministry, bought, given and
-- unknown: where the books came from that are there at the end. out: how many of those were with
-- someone at the end of the last day.
CREATE OR REPLACE FUNCTION public.get_library_stock(p_school_id UUID, p_from DATE, p_to DATE)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM library_check(p_school_id, 'library.see');
  RETURN COALESCE((
    SELECT jsonb_agg(to_jsonb(s) || jsonb_build_object('out', COALESCE(o.many, 0)))
    FROM (
      SELECT m.title_id,
        COALESCE(sum(m.change) FILTER (WHERE m.is_before), 0) AS opening,
        count(*) FILTER (WHERE NOT m.is_before AND m.kind = 'received') AS received,
        count(*) FILTER (WHERE NOT m.is_before AND m.kind IN ('found', 'corrected')) AS back,
        count(*) FILTER (WHERE NOT m.is_before AND m.kind = 'lost') AS lost,
        count(*) FILTER (WHERE NOT m.is_before AND m.kind = 'worn_out') AS worn_out,
        count(*) FILTER (WHERE NOT m.is_before AND m.kind = 'sent_away') AS sent_away,
        count(*) FILTER (WHERE NOT m.is_before AND m.kind = 'missing') AS missing,
        sum(m.change) AS closing,
        COALESCE(sum(m.change) FILTER (WHERE m.source = 'ministry'), 0) AS ministry, COALESCE(sum(m.change) FILTER (WHERE m.source = 'bought'), 0) AS bought,
        COALESCE(sum(m.change) FILTER (WHERE m.source = 'given'), 0) AS given, COALESCE(sum(m.change) FILTER (WHERE m.source = 'unknown'), 0) AS unknown
      FROM (
        SELECT x.title_id, x.kind, x.change, r.source, x.day < p_from OR (r.is_opening AND x.kind = 'received') AS is_before
        FROM library_moves x JOIN library_copies c ON c.id = x.copy_id JOIN library_receipts r ON r.id = c.receipt_id
        WHERE x.school_id = p_school_id AND x.day <= p_to
      ) m
      GROUP BY m.title_id
    ) s
    LEFT JOIN (
      SELECT title_id, count(*) AS many FROM library_loans WHERE school_id = p_school_id AND given_on <= p_to AND (ended_on IS NULL OR ended_on > p_to) GROUP BY title_id
    ) o ON o.title_id = s.title_id
  ), '[]');
END;
$$;

-- =====================================================================
-- 5. Looking at it
-- =====================================================================

-- Every class, with the books that its learners have. readers: learners with at least one book.
-- old: textbooks that were given in an earlier year. late: library books that should be back by now.
-- without: learners who have no textbook.
CREATE OR REPLACE FUNCTION public.get_library_classes(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM library_check(p_school_id, 'library.see');
  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object('level_id', c.level_id, 'stream_id', c.stream_id, 'stream', m.name, 'learners', c.learners, 'readers', c.readers, 'books', c.books, 'old', c.old, 'late', c.late, 'without', c.learners - c.supplied))
    FROM (
      SELECT s.level_id, s.stream_id, count(*) AS learners, count(o.student_id) AS readers, COALESCE(sum(o.many), 0) AS books, COALESCE(sum(o.old), 0) AS old, COALESCE(sum(o.late), 0) AS late, count(*) FILTER (WHERE o.texts > 0) AS supplied
      FROM students s
      LEFT JOIN (
        SELECT l.student_id, count(*) AS many, count(*) FILTER (WHERE l.due_on IS NULL AND l.year < EXTRACT(YEAR FROM library_today())) AS old, count(*) FILTER (WHERE l.due_on < library_today()) AS late,
               count(*) FILTER (WHERE t.kind IN ('textbook', 'set_book')) AS texts
        FROM library_loans l JOIN library_titles t ON t.id = l.title_id WHERE l.school_id = p_school_id AND l.ended_on IS NULL AND l.student_id IS NOT NULL GROUP BY 1
      ) o ON o.student_id = s.id
      WHERE s.school_id = p_school_id GROUP BY s.level_id, s.stream_id
    ) c LEFT JOIN streams m ON m.id = c.stream_id
  ), '[]');
END;
$$;

-- A class, with everything that is needed to give it books and to take them back.
--   learners  { id, name, adm_no, stream }
--   loans     the books that they have: { id, student_id, title_id, number, given_on, due_on, batch_id }
--   shares    who reads with whom: { id, student_id, title_id, loan_id, number, with_id, with_name }
--   subjects  { id, name, is_choice }: is_choice: not everyone takes it
--   takes     what was said for this year: { student_id, subject_id, takes }
--   likely    not said, but they have marks in it this year, or took it last year: { student_id, subject_id }
--   shelf     { title_id: [numbers on the shelf] }, for the titles of this class
CREATE OR REPLACE FUNCTION public.get_library_class(p_school_id UUID, p_level_id TEXT, p_stream_id UUID, p_year INT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ids UUID[];
BEGIN
  PERFORM library_check(p_school_id, 'library.see');
  v_ids := ARRAY(SELECT id FROM students WHERE school_id = p_school_id AND level_id = p_level_id AND (p_stream_id IS NULL OR stream_id = p_stream_id));
  RETURN jsonb_build_object(
    'learners', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('id', s.id, 'name', library_reader_name(s.first_name, s.last_name), 'adm_no', s.adm_no, 'stream', m.name) ORDER BY lower(library_reader_name(s.first_name, s.last_name)), s.id)
      FROM students s LEFT JOIN streams m ON m.id = s.stream_id WHERE s.id = ANY (v_ids)), '[]'),
    'loans', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('id', o.id, 'student_id', o.student_id, 'title_id', o.title_id, 'number', c.number, 'given_on', o.given_on, 'due_on', o.due_on, 'batch_id', o.given_batch) ORDER BY o.given_on, length(c.number), c.number)
      FROM library_loans o JOIN library_copies c ON c.id = o.copy_id WHERE o.student_id = ANY (v_ids) AND o.ended_on IS NULL), '[]'),
    'shares', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('id', h.id, 'student_id', h.student_id, 'title_id', o.title_id, 'loan_id', o.id, 'number', c.number, 'with_id', o.student_id, 'with_name', o.reader_name))
      FROM library_sharers h JOIN library_loans o ON o.id = h.loan_id JOIN library_copies c ON c.id = o.copy_id
      WHERE (h.student_id = ANY (v_ids) OR o.student_id = ANY (v_ids)) AND h.until IS NULL AND o.ended_on IS NULL), '[]'),
    'subjects', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('id', u.id, 'name', u.name, 'is_choice', library_is_choice(u.type)) ORDER BY library_is_choice(u.type), u.name)
      FROM subjects u WHERE u.school_id = p_school_id AND u.level_category = p_level_id), '[]'),
    'takes', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('student_id', l.student_id, 'subject_id', l.subject_id, 'takes', l.takes))
      FROM learner_subjects l JOIN subjects u ON u.id = l.subject_id WHERE l.student_id = ANY (v_ids) AND l.year = p_year AND u.level_category = p_level_id), '[]'),
    'likely', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('student_id', g.student_id, 'subject_id', g.subject_id)) FROM (
        SELECT k.student_id, k.subject_id FROM marks k JOIN subjects u ON u.id = k.subject_id
        WHERE k.student_id = ANY (v_ids) AND k.year = p_year AND u.level_category = p_level_id AND library_is_choice(u.type)
        UNION
        -- Last year, in a subject of the same name that was a choice then too.
        SELECT b.student_id, u.id FROM (
          SELECT k.student_id, k.subject_id FROM marks k WHERE k.student_id = ANY (v_ids) AND k.year = p_year - 1
          UNION SELECT l.student_id, l.subject_id FROM learner_subjects l WHERE l.student_id = ANY (v_ids) AND l.year = p_year - 1 AND l.takes
          EXCEPT SELECT l.student_id, l.subject_id FROM learner_subjects l WHERE l.student_id = ANY (v_ids) AND l.year = p_year - 1 AND NOT l.takes
        ) b
        JOIN subjects w ON w.id = b.subject_id AND library_is_choice(w.type)
        JOIN subjects u ON u.school_id = p_school_id AND u.level_category = p_level_id AND library_is_choice(u.type) AND lower(btrim(u.name)) = lower(btrim(w.name))
        EXCEPT SELECT l.student_id, l.subject_id FROM learner_subjects l WHERE l.student_id = ANY (v_ids) AND l.year = p_year
      ) g), '[]'),
    'shelf', COALESCE((
      SELECT jsonb_object_agg(f.title_id, f.numbers) FROM (
        SELECT c.title_id, jsonb_agg(c.number ORDER BY length(c.number), c.number) AS numbers
        FROM library_copies c JOIN library_titles t ON t.id = c.title_id
        WHERE c.school_id = p_school_id AND c.state = 'in' AND t.kind IN ('textbook', 'set_book') AND (p_level_id = ANY (t.level_ids) OR t.level_ids = '{}')
        GROUP BY c.title_id
      ) f), '{}')
  );
END;
$$;

-- The books that a learner or someone of the staff has, and those they had.
CREATE OR REPLACE FUNCTION public.library_reader_loans(p_school_id UUID, p_reader_id UUID)
RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object('id', o.id, 'title_id', o.title_id, 'title', t.name, 'kind', t.kind, 'copy_id', o.copy_id, 'number', c.number, 'given_on', o.given_on, 'due_on', o.due_on, 'renewals', o.renewals,
      'level_id', o.level_id, 'stream', o.stream, 'given_by', library_name(p_school_id, o.given_by), 'ended_on', o.ended_on, 'ended_how', o.ended_how, 'ended_by', library_name(p_school_id, o.ended_by), 'found_on', o.found_on,
      'sharers', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', h.id, 'student_id', h.student_id, 'name', library_reader_name(w.first_name, w.last_name))), '[]')
                  FROM library_sharers h JOIN students w ON w.id = h.student_id WHERE h.loan_id = o.id AND h.until IS NULL AND o.ended_on IS NULL))
    ORDER BY o.ended_on IS NOT NULL, COALESCE(o.ended_on, o.given_on) DESC, t.name), '[]')
  FROM library_loans o JOIN library_titles t ON t.id = o.title_id JOIN library_copies c ON c.id = o.copy_id
  WHERE o.school_id = p_school_id AND (o.student_id = p_reader_id OR o.staff_id = p_reader_id)
$$;

-- One learner: the books they have, those they read with someone, and those they had.
CREATE OR REPLACE FUNCTION public.get_library_reader(p_school_id UUID, p_student_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM library_check(p_school_id, 'library.see');
  RETURN (
    SELECT jsonb_build_object('id', s.id, 'name', library_reader_name(s.first_name, s.last_name), 'adm_no', s.adm_no, 'level_id', s.level_id, 'stream', m.name, 'stream_id', s.stream_id,
      'loans', library_reader_loans(p_school_id, s.id),
      'shares', COALESCE((
        SELECT jsonb_agg(jsonb_build_object('id', h.id, 'title_id', o.title_id, 'title', t.name, 'number', c.number, 'with_id', o.student_id, 'with_name', o.reader_name, 'since', h.since) ORDER BY t.name)
        FROM library_sharers h JOIN library_loans o ON o.id = h.loan_id JOIN library_titles t ON t.id = o.title_id JOIN library_copies c ON c.id = o.copy_id
        WHERE h.student_id = s.id AND h.until IS NULL AND o.ended_on IS NULL), '[]'))
    FROM students s LEFT JOIN streams m ON m.id = s.stream_id WHERE s.id = p_student_id AND s.school_id = p_school_id
  );
END;
$$;

-- Who has, and had, one book. The latest first.
CREATE OR REPLACE FUNCTION public.get_library_copy(p_copy_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_school UUID := (SELECT school_id FROM library_copies WHERE id = p_copy_id);
BEGIN
  PERFORM library_check(v_school, 'library.see');
  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object('id', o.id, 'student_id', o.student_id, 'staff_id', o.staff_id, 'is_staff', o.is_staff, 'name', o.reader_name, 'adm_no', o.reader_no, 'level_id', o.level_id, 'stream', o.stream,
      'given_on', o.given_on, 'due_on', o.due_on, 'given_at', o.given_at, 'ended_on', o.ended_on, 'ended_how', o.ended_how, 'found_on', o.found_on) ORDER BY o.given_at DESC)
    FROM library_loans o WHERE o.copy_id = p_copy_id
  ), '[]');
END;
$$;

-- Who has the books of a title now.
-- { copy_id: { student_id, staff_id, is_staff, name, adm_no, level_id, stream, given_on, due_on } }
CREATE OR REPLACE FUNCTION public.get_library_readers(p_title_id UUID)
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
  RETURN COALESCE((
    SELECT jsonb_object_agg(o.copy_id, jsonb_build_object('student_id', o.student_id, 'staff_id', o.staff_id, 'is_staff', o.is_staff, 'name', o.reader_name, 'adm_no', o.reader_no, 'level_id', o.level_id, 'stream', o.stream, 'given_on', o.given_on, 'due_on', o.due_on))
    FROM library_loans o WHERE o.title_id = p_title_id AND o.ended_on IS NULL
  ), '{}');
END;
$$;

-- A book by its number, a learner by name or admission number, or someone of the staff by name:
-- { books, learners, staff }. Zeros in front may be left out, and so may what stands before the
-- number. Of the staff it gives the name and the work, and nothing else.
CREATE OR REPLACE FUNCTION public.find_in_library(p_school_id UUID, p_text TEXT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_text TEXT := library_text(p_text);
  v_ids  UUID[];
BEGIN
  PERFORM library_check(p_school_id, 'library.see');
  IF v_text IS NULL THEN RETURN '{"books": [], "learners": [], "staff": []}'; END IF;
  v_ids := ARRAY(SELECT id FROM library_copies WHERE school_id = p_school_id AND upper(number) = upper(v_text));
  IF v_ids = '{}' AND v_text ~ '^\d{1,12}$' THEN
    v_ids := ARRAY(SELECT id FROM library_copies WHERE school_id = p_school_id AND number ~ ('(^|[^0-9])0*' || ltrim(v_text, '0') || '$') ORDER BY state = 'out' DESC, length(number), number LIMIT 8);
  END IF;
  RETURN jsonb_build_object(
    'books', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('copy_id', c.id, 'number', c.number, 'state', c.state, 'title_id', c.title_id, 'title', t.name, 'kind', t.kind, 'loan_id', o.id, 'given_on', o.given_on, 'due_on', o.due_on,
        'student_id', o.student_id, 'staff_id', o.staff_id, 'is_staff', COALESCE(o.is_staff, false), 'name', o.reader_name, 'adm_no', o.reader_no, 'level_id', s.level_id, 'stream_id', s.stream_id, 'stream', m.name) ORDER BY c.state = 'out' DESC, length(c.number), c.number)
      FROM library_copies c JOIN library_titles t ON t.id = c.title_id
      LEFT JOIN library_loans o ON o.copy_id = c.id AND o.ended_on IS NULL LEFT JOIN students s ON s.id = o.student_id LEFT JOIN streams m ON m.id = s.stream_id
      WHERE c.id = ANY (v_ids)), '[]'),
    'learners', COALESCE((
      SELECT jsonb_agg(to_jsonb(r)) FROM (
        SELECT s.id, library_reader_name(s.first_name, s.last_name) AS name, s.adm_no, s.level_id, s.stream_id, m.name AS stream,
               (SELECT count(*) FROM library_loans o WHERE o.student_id = s.id AND o.ended_on IS NULL) AS books
        FROM students s LEFT JOIN streams m ON m.id = s.stream_id
        -- Every word has to be there, in any order.
        WHERE s.school_id = p_school_id AND (lower(s.adm_no) = lower(v_text) OR (length(v_text) > 1 AND (
          SELECT bool_and(strpos(lower(concat_ws(' ', s.first_name, s.last_name, s.adm_no)), w) > 0) FROM regexp_split_to_table(lower(v_text), ' ') w)))
        ORDER BY lower(s.adm_no) = lower(v_text) DESC, 2 LIMIT 12
      ) r), '[]'),
    'staff', COALESCE((
      SELECT jsonb_agg(to_jsonb(r)) FROM (
        SELECT f.id, library_staff_name(f.full_name) AS name, library_text(f.role) AS job, (SELECT count(*) FROM library_loans o WHERE o.staff_id = f.id AND o.ended_on IS NULL) AS books
        FROM staff f WHERE f.school_id = p_school_id AND length(v_text) > 1 AND (SELECT bool_and(strpos(lower(f.full_name), w) > 0) FROM regexp_split_to_table(lower(v_text), ' ') w)
        ORDER BY 2 LIMIT 12
      ) r), '[]')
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
