-- The Library: titles, every copy of them, and what came in and went out.
--
--   library_titles         a book: its name, subject, classes, author, price
--   library_copies         every single copy, with its own number (accession number)
--   library_receipts       what was received, from whom: one row for each delivery
--   library_receipt_lines  the titles of a delivery, how many and at what price
--   library_moves          every time a copy came in or went out for good. The stock of a day
--                          is the sum of these: nobody types it
--   library_settings       how the copies are numbered
--
-- The tables can only be read. Everything is changed by the functions below, which look who
-- asks, and keep the copies and their moves together. Each takes an id that the app makes
-- before it asks: when an answer gets lost and someone presses again, nothing is done twice.
--
-- Lending comes later, in a migration of its own. A copy can be "out" already here, so that
-- nothing in this file has to change for it.
--
-- The department is off for every school, until an administrator switches it on in Settings,
-- Departments. Only schools that ticked Library when they registered have it at once.
--
-- Safe to run again. Run it after 20261226140000. When 20261225130000 is run again, this one
-- need not be, unless everything was taken back with supabase/undo in between.

-- =====================================================================
-- 1. The department: who may do what
-- =====================================================================

-- The first time only: a school that switched it off later keeps it off.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM access_levels WHERE department = 'library') THEN RETURN; END IF;
  UPDATE school_registrations SET departments = array_append(departments, 'library')
  WHERE to_jsonb(activated_modules) ? 'Library' AND NOT 'library' = ANY (departments);
END;
$$;

INSERT INTO public.access_levels (department, level, abilities) VALUES
  -- see: titles, copies and reports. edit: titles, and books that come in. setup: books that
  -- leave for good, a delivery that was typed wrong, and how copies are numbered
  ('library', 'none', '{}'),
  ('library', 'view', '{library.see}'),
  ('library', 'work', '{library.see,library.edit}'),
  ('library', 'full', '{library.see,library.edit,library.setup}')
ON CONFLICT (department, level) DO UPDATE SET abilities = EXCLUDED.abilities;

DELETE FROM public.role_levels WHERE school_id IS NULL AND (department = 'library' OR role = 'librarian');
INSERT INTO public.role_levels (role, department, level) VALUES
  ('librarian', 'people', 'none'), ('librarian', 'academics', 'none'), ('librarian', 'finance', 'none'), ('librarian', 'library', 'full'),
  ('secretary', 'library', 'none'), ('exams_officer', 'library', 'none'), ('teacher', 'library', 'none'),
  ('bursar', 'library', 'none'), ('accountant', 'library', 'none'), ('auditor', 'library', 'view');

-- =====================================================================
-- 2. The tables
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.library_settings (
  school_id     UUID PRIMARY KEY REFERENCES school_registrations(id) ON DELETE CASCADE,
  number_prefix TEXT NOT NULL DEFAULT '',            -- 'LIB-' gives LIB-00001
  next_number   BIGINT NOT NULL DEFAULT 1 CHECK (next_number BETWEEN 1 AND 999999999)
);

CREATE TABLE IF NOT EXISTS public.library_titles (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id      UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  kind           TEXT NOT NULL CHECK (kind IN ('textbook', 'set_book', 'guide', 'library', 'reference')),
  name           TEXT NOT NULL CHECK (name <> ''),
  subject        TEXT,                                -- as in subjects.name; for other books their section, such as Fiction
  level_ids      TEXT[] NOT NULL DEFAULT '{}',        -- 'f3'; none: for everyone
  author         TEXT,
  publisher      TEXT,
  edition        TEXT,
  published_year INT CHECK (published_year BETWEEN 1400 AND 2200),
  isbn           TEXT CHECK (isbn ~ '^(\d{9}[\dX]|\d{13})$'),
  call_number    TEXT,                                -- its place in the classification, such as 823 NGU
  shelf          TEXT,
  price          NUMERIC(10, 2) CHECK (price >= 0),   -- what a new one costs
  notes          TEXT,
  is_active      BOOLEAN NOT NULL DEFAULT true,       -- false: no longer used, but its books and its past stay
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by     UUID
);
CREATE UNIQUE INDEX IF NOT EXISTS library_titles_isbn ON public.library_titles (school_id, isbn) WHERE isbn IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS library_titles_same ON public.library_titles
  (school_id, kind, lower(name), lower(COALESCE(author, '')), lower(COALESCE(edition, '')), level_ids);

CREATE TABLE IF NOT EXISTS public.library_receipts (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id   UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  receipt_no  TEXT NOT NULL,                          -- 'BR-2026-0001'
  received_on DATE NOT NULL,
  source      TEXT NOT NULL CHECK (source IN ('ministry', 'bought', 'given', 'unknown')),
  is_opening  BOOLEAN NOT NULL DEFAULT false,         -- it was in the school before the app was
  from_whom   TEXT,
  reference   TEXT,                                   -- of the delivery note or invoice
  note        TEXT,
  is_void     BOOLEAN NOT NULL DEFAULT false,
  void_reason TEXT,
  voided_at   TIMESTAMPTZ,
  voided_by   UUID,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by  UUID,
  UNIQUE (school_id, receipt_no)
);

CREATE TABLE IF NOT EXISTS public.library_receipt_lines (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id    UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  receipt_id   UUID NOT NULL REFERENCES library_receipts(id) ON DELETE CASCADE,
  title_id     UUID NOT NULL REFERENCES library_titles(id),
  position     INT NOT NULL,
  quantity     INT NOT NULL CHECK (quantity > 0),
  price        NUMERIC(10, 2) CHECK (price >= 0),     -- of one, as it was paid
  condition    TEXT NOT NULL,
  first_number TEXT NOT NULL,
  last_number  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS library_receipt_lines_receipt ON public.library_receipt_lines (receipt_id);
CREATE INDEX IF NOT EXISTS library_receipt_lines_title ON public.library_receipt_lines (title_id);

CREATE TABLE IF NOT EXISTS public.library_copies (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  title_id   UUID NOT NULL REFERENCES library_titles(id),
  receipt_id UUID NOT NULL REFERENCES library_receipts(id) ON DELETE CASCADE,
  number     TEXT NOT NULL CHECK (number <> ''),
  is_marked  BOOLEAN NOT NULL DEFAULT false,          -- the number is written in the book
  condition  TEXT NOT NULL DEFAULT 'good' CHECK (condition IN ('new', 'good', 'worn')),
  -- in: on the shelf. out: someone has it. lost, gone, missing: no longer in the stock. missing: not
  -- there in a stock count (20261231100000)
  state      TEXT NOT NULL DEFAULT 'in' CHECK (state IN ('in', 'out', 'lost', 'gone', 'missing'))
);
CREATE UNIQUE INDEX IF NOT EXISTS library_copies_number ON public.library_copies (school_id, upper(number));
CREATE INDEX IF NOT EXISTS library_copies_title ON public.library_copies (title_id, state);
CREATE INDEX IF NOT EXISTS library_copies_receipt ON public.library_copies (receipt_id);

CREATE TABLE IF NOT EXISTS public.library_moves (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  title_id   UUID NOT NULL REFERENCES library_titles(id),
  copy_id    UUID NOT NULL REFERENCES library_copies(id) ON DELETE CASCADE,
  batch_id   UUID NOT NULL,                           -- what was done in one go
  day        DATE NOT NULL,
  kind       TEXT NOT NULL,
  change     SMALLINT NOT NULL,
  reason     TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  created_by UUID,
  CONSTRAINT library_moves_kind CHECK (
    (change = 1 AND kind IN ('received', 'found', 'corrected'))
    OR (change = -1 AND kind IN ('lost', 'worn_out', 'sent_away', 'missing')))
);
CREATE INDEX IF NOT EXISTS library_moves_title ON public.library_moves (title_id, day);
CREATE INDEX IF NOT EXISTS library_moves_school ON public.library_moves (school_id, day);
CREATE INDEX IF NOT EXISTS library_moves_copy ON public.library_moves (copy_id);
CREATE INDEX IF NOT EXISTS library_moves_batch ON public.library_moves (batch_id);

-- Who may read them. Nobody has a rule to change them.
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['library_settings', 'library_titles', 'library_receipts', 'library_receipt_lines', 'library_copies', 'library_moves'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_read', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (school_id IN (SELECT public.my_schools(''library.see'')))', t || '_read', t);
  END LOOP;
END;
$$;

-- In the audit log: titles that are changed or removed, deliveries, and the settings. What
-- happened to a copy is in library_moves already.
CREATE OR REPLACE FUNCTION public.library_audit_row()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_old JSONB := CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END;
  v_new JSONB := CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END;
  v_row JSONB := COALESCE(v_new, v_old);
BEGIN
  -- When a whole school is removed, there is no log left for this.
  IF v_old IS NOT DISTINCT FROM v_new OR NOT EXISTS (SELECT 1 FROM school_registrations WHERE id = (v_row ->> 'school_id')::uuid) THEN RETURN NULL; END IF;
  INSERT INTO fee_audit_logs (school_id, actor_id, action, entity, entity_id, before, after)
  VALUES ((v_row ->> 'school_id')::uuid, auth.uid(), lower(TG_OP), TG_TABLE_NAME, COALESCE(v_row ->> 'id', v_row ->> 'school_id')::uuid, v_old, v_new);
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS library_titles_audit ON public.library_titles;
CREATE TRIGGER library_titles_audit AFTER UPDATE OR DELETE ON public.library_titles
  FOR EACH ROW EXECUTE FUNCTION public.library_audit_row();
DROP TRIGGER IF EXISTS library_receipts_audit ON public.library_receipts;
CREATE TRIGGER library_receipts_audit AFTER INSERT OR UPDATE ON public.library_receipts
  FOR EACH ROW EXECUTE FUNCTION public.library_audit_row();
-- Only what someone chose: the next number goes up by itself with every delivery.
DROP TRIGGER IF EXISTS library_settings_audit ON public.library_settings;
CREATE TRIGGER library_settings_audit AFTER UPDATE ON public.library_settings
  FOR EACH ROW WHEN (OLD.number_prefix IS DISTINCT FROM NEW.number_prefix) EXECUTE FUNCTION public.library_audit_row();

-- =====================================================================
-- 3. What the functions share. Nobody can call these from outside
-- =====================================================================

-- Today in Kenya. The clock of the server is three hours behind.
CREATE OR REPLACE FUNCTION public.library_today()
RETURNS DATE LANGUAGE sql STABLE SET search_path = public
AS $$ SELECT (now() AT TIME ZONE 'Africa/Nairobi')::date $$;

CREATE OR REPLACE FUNCTION public.library_check(p_school_id UUID, p_ability TEXT)
RETURNS VOID
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_school_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.my_schools(p_ability) s WHERE s = p_school_id) THEN
    RAISE EXCEPTION 'You may not do this in the Library of this school' USING ERRCODE = '42501';
  END IF;
END;
$$;

-- What someone typed, without spaces around it or too many in it. Nothing typed: null.
CREATE OR REPLACE FUNCTION public.library_text(p_text TEXT)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT NULLIF(btrim(regexp_replace(p_text, '\s+', ' ', 'g')), '') $$;

-- The name behind a sign-in.
CREATE OR REPLACE FUNCTION public.library_name(p_school_id UUID, p_user_id UUID)
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE WHEN p_user_id IS NULL THEN NULL
              ELSE COALESCE((SELECT full_name FROM staff WHERE auth_user_id = p_user_id AND school_id = p_school_id LIMIT 1),
                            (SELECT 'The administrator' FROM school_registrations WHERE id = p_school_id AND user_id = p_user_id),
                            'Someone who has left') END
$$;

-- ('BIO/3/098', 3) gives BIO/3/098, BIO/3/099 and BIO/3/100.
CREATE OR REPLACE FUNCTION public.library_numbers(p_first TEXT, p_many INT)
RETURNS TABLE (i INT, number TEXT)
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  v_digits TEXT := substring(p_first FROM '\d{1,12}$');
  v_before TEXT := left(p_first, length(p_first) - length(COALESCE(v_digits, '')));
BEGIN
  IF v_digits IS NULL THEN
    IF p_many > 1 THEN RAISE EXCEPTION 'The number "%" has to end with a digit, so that the next books can count on from it', p_first; END IF;
    RETURN QUERY SELECT 1, p_first;
    RETURN;
  END IF;
  RETURN QUERY
    SELECT n, v_before || lpad(value::text, greatest(length(v_digits), length(value::text)), '0')
    FROM generate_series(1, p_many) AS n CROSS JOIN LATERAL (SELECT v_digits::bigint + n - 1 AS value) v;
END;
$$;

-- Adds a title, or changes it. p_values has every box of it.
CREATE OR REPLACE FUNCTION public.library_put_title(p_school_id UUID, p_id UUID, p_values JSONB)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name   TEXT := library_text(p_values ->> 'name');
  v_isbn   TEXT := NULLIF(upper(regexp_replace(COALESCE(p_values ->> 'isbn', ''), '[\s-]', '', 'g')), '');
  v_levels TEXT[] := ARRAY(SELECT DISTINCT l FROM jsonb_array_elements_text(COALESCE(p_values -> 'level_ids', '[]')) AS l ORDER BY l);
  v_same   TEXT;
BEGIN
  IF v_name IS NULL THEN RAISE EXCEPTION 'A title needs a name'; END IF;
  IF COALESCE(p_values ->> 'kind', '') NOT IN ('textbook', 'set_book', 'guide', 'library', 'reference') THEN RAISE EXCEPTION 'Choose what kind of book "%" is', v_name; END IF;
  IF v_isbn IS NOT NULL AND v_isbn !~ '^(\d{9}[\dX]|\d{13})$' THEN RAISE EXCEPTION 'The ISBN of "%" has 10 or 13 digits', v_name; END IF;
  IF EXISTS (SELECT 1 FROM unnest(v_levels) AS l WHERE l !~ '^(pp|g|f)\d{1,2}$') THEN RAISE EXCEPTION 'One of the classes of "%" does not exist', v_name; END IF;
  IF EXISTS (SELECT 1 FROM library_titles WHERE id = p_id AND school_id <> p_school_id) THEN RAISE EXCEPTION 'This title was not found' USING ERRCODE = '42501'; END IF;

  SELECT t.name INTO v_same FROM library_titles t WHERE t.school_id = p_school_id AND t.id <> p_id AND t.isbn = v_isbn;
  IF v_same IS NOT NULL THEN RAISE EXCEPTION 'The ISBN % is on "%" already', v_isbn, v_same; END IF;

  INSERT INTO library_titles AS t (id, school_id, kind, name, subject, level_ids, author, publisher, edition, published_year, isbn, call_number, shelf, price, notes, is_active, created_by)
  VALUES (
    p_id, p_school_id, p_values ->> 'kind', v_name, library_text(p_values ->> 'subject'), v_levels, library_text(p_values ->> 'author'), library_text(p_values ->> 'publisher'),
    library_text(p_values ->> 'edition'), (p_values ->> 'published_year')::int, v_isbn, library_text(p_values ->> 'call_number'), library_text(p_values ->> 'shelf'),
    round((p_values ->> 'price')::numeric, 2), NULLIF(btrim(p_values ->> 'notes'), ''), COALESCE((p_values ->> 'is_active')::boolean, true), auth.uid()
  )
  ON CONFLICT (id) DO UPDATE SET
    kind = EXCLUDED.kind, name = EXCLUDED.name, subject = EXCLUDED.subject, level_ids = EXCLUDED.level_ids, author = EXCLUDED.author, publisher = EXCLUDED.publisher,
    edition = EXCLUDED.edition, published_year = EXCLUDED.published_year, isbn = EXCLUDED.isbn, call_number = EXCLUDED.call_number, shelf = EXCLUDED.shelf,
    price = EXCLUDED.price, notes = EXCLUDED.notes, is_active = COALESCE((p_values ->> 'is_active')::boolean, t.is_active);
  RETURN p_id;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'There is a title "%" with the same kind, classes, author and edition already', v_name;
END;
$$;

-- What a delivery gave: { id, receipt_no, quantity, lines: [{ title_id, quantity, first, last }] }.
CREATE OR REPLACE FUNCTION public.library_receipt_answer(p_id UUID)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object('id', r.id, 'receipt_no', r.receipt_no, 'quantity', (SELECT sum(quantity) FROM library_receipt_lines WHERE receipt_id = r.id),
    'lines', (SELECT jsonb_agg(jsonb_build_object('title_id', title_id, 'quantity', quantity, 'first', first_number, 'last', last_number) ORDER BY position) FROM library_receipt_lines WHERE receipt_id = r.id))
  FROM library_receipts r WHERE r.id = p_id
$$;

-- Books come in: one copy, with a number of its own, for each of them.
--   p_receipt  { received_on, source, is_opening, from_whom, reference, note, is_marked }
--   p_lines    [{ title_id, quantity, price, condition, first_number }]. Without a first number
--              the app gives the numbers
CREATE OR REPLACE FUNCTION public.library_put_receipt(p_school_id UUID, p_id UUID, p_receipt JSONB, p_lines JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_day      DATE := (p_receipt ->> 'received_on')::date;
  v_settings library_settings;
  v_line     RECORD;
  v_title    library_titles;
  v_first    TEXT;
  v_numbers  TEXT[];
  v_last     BIGINT;
  v_missing  INT;
  v_clash    RECORD;
BEGIN
  IF v_day IS NULL THEN RAISE EXCEPTION 'Choose the day on which the books came'; END IF;
  IF v_day > library_today() THEN RAISE EXCEPTION 'The day on which the books came is still to come'; END IF;
  IF v_day < DATE '1950-01-01' THEN RAISE EXCEPTION 'The day on which the books came is too long ago'; END IF;
  IF jsonb_typeof(p_lines) IS DISTINCT FROM 'array' OR jsonb_array_length(p_lines) = 0 THEN RAISE EXCEPTION 'Choose at least one title'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_lines) l WHERE COALESCE((l ->> 'quantity')::int, 0) < 1) THEN RAISE EXCEPTION 'Every title needs a number of books'; END IF;
  IF (SELECT sum((l ->> 'quantity')::int) FROM jsonb_array_elements(p_lines) l) > 5000 THEN RAISE EXCEPTION 'This is more than 5,000 books. Record them in parts'; END IF;

  -- One delivery of a school at a time, so that no number is given twice.
  INSERT INTO library_settings (school_id) VALUES (p_school_id) ON CONFLICT DO NOTHING;
  SELECT * INTO v_settings FROM library_settings WHERE school_id = p_school_id FOR UPDATE;
  IF EXISTS (SELECT 1 FROM library_receipts WHERE id = p_id AND school_id = p_school_id) THEN RETURN library_receipt_answer(p_id); END IF;

  INSERT INTO library_receipts (id, school_id, receipt_no, received_on, source, is_opening, from_whom, reference, note, created_by)
  VALUES (
    p_id, p_school_id, format('BR-%s-%s', to_char(v_day, 'YYYY'), lpad(next_fee_doc_no(p_school_id, 'BR', extract(year FROM v_day)::int)::text, 4, '0')), v_day,
    COALESCE(p_receipt ->> 'source', 'unknown'), COALESCE((p_receipt ->> 'is_opening')::boolean, false), library_text(p_receipt ->> 'from_whom'),
    library_text(p_receipt ->> 'reference'), NULLIF(btrim(p_receipt ->> 'note'), ''), auth.uid()
  );

  FOR v_line IN
    SELECT n, (l ->> 'title_id')::uuid AS title_id, (l ->> 'quantity')::int AS quantity, round((l ->> 'price')::numeric, 2) AS price,
           COALESCE(l ->> 'condition', 'good') AS condition, library_text(l ->> 'first_number') AS first_number
    FROM jsonb_array_elements(p_lines) WITH ORDINALITY AS x(l, n) ORDER BY n
  LOOP
    SELECT * INTO v_title FROM library_titles WHERE id = v_line.title_id AND school_id = p_school_id FOR SHARE;
    IF v_title.id IS NULL THEN RAISE EXCEPTION 'One of the titles was not found'; END IF;

    IF v_line.first_number IS NOT NULL THEN
      v_numbers := ARRAY(SELECT x.number FROM library_numbers(v_line.first_number, v_line.quantity) x ORDER BY x.i);
      SELECT c.number, t.name INTO v_clash FROM library_copies c JOIN library_titles t ON t.id = c.title_id
      WHERE c.school_id = p_school_id AND upper(c.number) = ANY (ARRAY(SELECT upper(u) FROM unnest(v_numbers) u)) ORDER BY length(c.number), c.number LIMIT 1;
      IF v_clash.number IS NOT NULL THEN
        RAISE EXCEPTION 'Number % is on a copy of "%" already. Every book in the school needs its own number: put something in front of it, such as BIO-%', v_clash.number, v_clash.name, v_clash.number;
      END IF;
    ELSE
      -- The next free numbers. One that was typed for another book is passed over.
      v_numbers := '{}';
      v_last := v_settings.next_number - 1;
      WHILE cardinality(v_numbers) < v_line.quantity LOOP
        v_missing := v_line.quantity - cardinality(v_numbers);
        v_numbers := v_numbers || ARRAY(
          SELECT f.number FROM generate_series(v_last + 1, v_last + v_missing) AS g
          CROSS JOIN LATERAL (SELECT v_settings.number_prefix || lpad(g::text, greatest(5, length(g::text)), '0') AS number) f
          WHERE NOT EXISTS (SELECT 1 FROM library_copies c WHERE c.school_id = p_school_id AND upper(c.number) = upper(f.number)) ORDER BY g
        );
        v_last := v_last + v_missing;
      END LOOP;
      v_settings.next_number := v_last + 1;
    END IF;

    INSERT INTO library_receipt_lines (school_id, receipt_id, title_id, position, quantity, price, condition, first_number, last_number)
    VALUES (p_school_id, p_id, v_title.id, v_line.n, v_line.quantity, v_line.price, v_line.condition, v_numbers[1], v_numbers[v_line.quantity]);
    WITH new_copies AS (
      INSERT INTO library_copies (school_id, title_id, receipt_id, number, is_marked, condition)
      SELECT p_school_id, v_title.id, p_id, u.number, COALESCE((p_receipt ->> 'is_marked')::boolean, false), v_line.condition FROM unnest(v_numbers) AS u(number)
      RETURNING id
    )
    INSERT INTO library_moves (school_id, title_id, copy_id, batch_id, day, kind, change, created_by)
    SELECT p_school_id, v_title.id, id, p_id, v_day, 'received', 1, auth.uid() FROM new_copies;
    IF v_title.price IS NULL AND v_line.price > 0 THEN UPDATE library_titles SET price = v_line.price WHERE id = v_title.id; END IF;
  END LOOP;

  UPDATE library_settings SET next_number = v_settings.next_number WHERE school_id = p_school_id AND next_number <> v_settings.next_number;
  RETURN library_receipt_answer(p_id);
END;
$$;

-- =====================================================================
-- 4. Changing something
-- =====================================================================

CREATE OR REPLACE FUNCTION public.save_library_title(p_school_id UUID, p_id UUID, p_values JSONB)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM library_check(p_school_id, 'library.edit');
  RETURN library_put_title(p_school_id, p_id, p_values);
END;
$$;

-- Only a title that never had a book, such as one that was typed twice.
CREATE OR REPLACE FUNCTION public.remove_library_title(p_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_title library_titles;
BEGIN
  SELECT * INTO v_title FROM library_titles WHERE id = p_id FOR UPDATE;
  PERFORM library_check(v_title.school_id, 'library.edit');
  IF EXISTS (SELECT 1 FROM library_receipt_lines WHERE title_id = p_id) THEN
    RAISE EXCEPTION 'Books of "%" were received, so it stays. You can stop using it', v_title.name;
  END IF;
  DELETE FROM library_titles WHERE id = p_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.receive_library_books(p_school_id UUID, p_id UUID, p_receipt JSONB, p_lines JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM library_check(p_school_id, 'library.edit');
  RETURN library_put_receipt(p_school_id, p_id, p_receipt, p_lines);
END;
$$;

-- A list from Excel: the titles that are new, and the books of each. All of it, or nothing.
--   p_rows  [{ id, is_new, name, kind, …, quantity, unit_price, condition, first_number }]
CREATE OR REPLACE FUNCTION public.import_library_titles(p_school_id UUID, p_id UUID, p_receipt JSONB, p_rows JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row   JSONB;
  v_lines JSONB;
BEGIN
  PERFORM library_check(p_school_id, 'library.edit');
  FOR v_row IN SELECT r FROM jsonb_array_elements(p_rows) r LOOP
    IF (v_row ->> 'is_new')::boolean AND NOT EXISTS (SELECT 1 FROM library_titles WHERE id = (v_row ->> 'id')::uuid) THEN
      PERFORM library_put_title(p_school_id, (v_row ->> 'id')::uuid, v_row);
    END IF;
  END LOOP;
  SELECT jsonb_agg(jsonb_build_object('title_id', r ->> 'id', 'quantity', r -> 'quantity', 'price', r -> 'unit_price', 'condition', r ->> 'condition', 'first_number', r ->> 'first_number') ORDER BY n)
  INTO v_lines FROM jsonb_array_elements(p_rows) WITH ORDINALITY AS x(r, n) WHERE (r ->> 'quantity')::int > 0;
  RETURN CASE WHEN v_lines IS NULL THEN jsonb_build_object('quantity', 0) ELSE library_put_receipt(p_school_id, p_id, p_receipt, v_lines) END;
END;
$$;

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
  PERFORM 1 FROM library_copies WHERE receipt_id = p_id ORDER BY id FOR UPDATE;
  SELECT c.number INTO v_number FROM library_copies c
  WHERE c.receipt_id = p_id AND (c.state <> 'in' OR EXISTS (SELECT 1 FROM library_moves m WHERE m.copy_id = c.id AND m.kind <> 'received'))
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
  RETURN v_many;
END;
$$;

-- Whether the numbers are written in the books, and how the books are.
--   p_copy_ids  none: all that are in the stock.   p_is_marked, p_condition: null leaves it
CREATE OR REPLACE FUNCTION public.change_library_copies(p_title_id UUID, p_copy_ids UUID[], p_is_marked BOOLEAN, p_condition TEXT)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_many INT;
BEGIN
  PERFORM library_check((SELECT school_id FROM library_titles WHERE id = p_title_id), 'library.edit');
  UPDATE library_copies SET is_marked = COALESCE(p_is_marked, is_marked), condition = COALESCE(p_condition, condition)
  WHERE title_id = p_title_id AND state IN ('in', 'out') AND (p_copy_ids IS NULL OR id = ANY (p_copy_ids));
  GET DIAGNOSTICS v_many = ROW_COUNT;
  RETURN v_many;
END;
$$;

-- The number that is written in the book is another one.
CREATE OR REPLACE FUNCTION public.renumber_library_copy(p_copy_id UUID, p_number TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_copy   library_copies;
  v_number TEXT := library_text(p_number);
  v_other  TEXT;
BEGIN
  SELECT * INTO v_copy FROM library_copies WHERE id = p_copy_id FOR UPDATE;
  PERFORM library_check(v_copy.school_id, 'library.edit');
  IF v_number IS NULL THEN RAISE EXCEPTION 'Type the number'; END IF;
  SELECT t.name INTO v_other FROM library_copies c JOIN library_titles t ON t.id = c.title_id WHERE c.school_id = v_copy.school_id AND upper(c.number) = upper(v_number) AND c.id <> p_copy_id;
  IF v_other IS NOT NULL THEN RAISE EXCEPTION 'Number % is on a copy of "%" already', v_number, v_other; END IF;
  UPDATE library_copies SET number = v_number, is_marked = true WHERE id = p_copy_id;
  RETURN v_number;
END;
$$;

CREATE OR REPLACE FUNCTION public.save_library_settings(p_school_id UUID, p_number_prefix TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prefix TEXT := upper(btrim(COALESCE(p_number_prefix, '')));
BEGIN
  PERFORM library_check(p_school_id, 'library.setup');
  IF v_prefix !~ '^([A-Z][A-Z0-9./-]{0,11})?$' THEN RAISE EXCEPTION 'What stands before the number begins with a letter and has at most 12 letters, digits and dashes'; END IF;
  INSERT INTO library_settings (school_id, number_prefix) VALUES (p_school_id, v_prefix)
  ON CONFLICT (school_id) DO UPDATE SET number_prefix = EXCLUDED.number_prefix;
END;
$$;

-- =====================================================================
-- 5. Looking at it. Each gives one answer, because the lists are long
-- =====================================================================

-- Every title, with its books: in stock (on the shelf or with someone), on the shelf, with
-- someone, and those without a number in them.
CREATE OR REPLACE FUNCTION public.get_library_titles(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM library_check(p_school_id, 'library.see');
  RETURN COALESCE((
    SELECT jsonb_agg(to_jsonb(t) - 'school_id' - 'created_by' || jsonb_build_object(
      'stock', COALESCE(c.stock, 0), 'shelf_count', COALESCE(c.shelf, 0), 'out', COALESCE(c.stock - c.shelf, 0), 'unmarked', COALESCE(c.unmarked, 0), 'left', COALESCE(c.gone, 0)) ORDER BY lower(t.name), t.id)
    FROM library_titles t
    LEFT JOIN (
      SELECT title_id, count(*) FILTER (WHERE state IN ('in', 'out')) AS stock, count(*) FILTER (WHERE state = 'in') AS shelf,
             count(*) FILTER (WHERE state IN ('in', 'out') AND NOT is_marked) AS unmarked, count(*) FILTER (WHERE state IN ('lost', 'gone', 'missing')) AS gone
      FROM library_copies WHERE school_id = p_school_id GROUP BY title_id
    ) c ON c.title_id = t.id
    WHERE t.school_id = p_school_id
  ), '[]');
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
    SELECT jsonb_agg(jsonb_build_object('id', h.batch_id || h.kind, 'day', h.day, 'at', h.at, 'kind', h.kind, 'quantity', h.many, 'change', h.change, 'numbers', h.numbers,
             'reason', h.reason, 'who', library_name(v_school, h.created_by), 'receipt_id', r.id, 'receipt_no', r.receipt_no, 'source', r.source, 'is_opening', r.is_opening, 'from_whom', r.from_whom)
           ORDER BY h.day DESC, h.at DESC)
    FROM (
      SELECT m.batch_id, m.kind, m.day, m.reason, m.created_by, max(m.created_at) AS at, count(*) AS many, sum(m.change) AS change,
             CASE WHEN count(*) <= 12 THEN to_jsonb(array_agg(c.number ORDER BY length(c.number), c.number)) END AS numbers
      FROM library_moves m JOIN library_copies c ON c.id = m.copy_id
      WHERE m.title_id = p_title_id GROUP BY m.batch_id, m.kind, m.day, m.reason, m.created_by
    ) h
    LEFT JOIN library_receipts r ON r.id = h.batch_id AND h.kind = 'received'
  ), '[]');
END;
$$;

-- Every delivery, the latest first, with its titles.
CREATE OR REPLACE FUNCTION public.get_library_receipts(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM library_check(p_school_id, 'library.see');
  RETURN COALESCE((
    SELECT jsonb_agg(to_jsonb(r) - 'school_id' - 'created_by' - 'voided_by' || jsonb_build_object(
      'who', library_name(p_school_id, r.created_by), 'voided_by_name', library_name(p_school_id, r.voided_by),
      'lines', (SELECT jsonb_agg(jsonb_build_object('id', l.id, 'title_id', l.title_id, 'quantity', l.quantity, 'price', l.price, 'condition', l.condition, 'first', l.first_number, 'last', l.last_number) ORDER BY l.position)
                FROM library_receipt_lines l WHERE l.receipt_id = r.id)) ORDER BY r.received_on DESC, r.created_at DESC)
    FROM library_receipts r WHERE r.school_id = p_school_id
  ), '[]');
END;
$$;

-- The stock of every title over some days: what there was, what came, what left, what there is.
-- What was in the school before the app counts as "there was". ministry, bought, given and
-- unknown: where the books came from that are there at the end.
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
    SELECT jsonb_agg(to_jsonb(s))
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
  ), '[]');
END;
$$;

-- The accession register: every copy that came in those days. A list of lists, to keep it short:
-- [number, title, day, receipt, price, condition, state, day it left, how it left].
CREATE OR REPLACE FUNCTION public.get_library_register(p_school_id UUID, p_from DATE, p_to DATE)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM library_check(p_school_id, 'library.see');
  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_array(c.number, c.title_id, r.received_on, r.id, l.price, c.condition, c.state, o.day, o.kind) ORDER BY r.received_on, r.created_at, l.position, length(c.number), c.number)
    FROM library_copies c
    JOIN library_receipts r ON r.id = c.receipt_id
    JOIN library_receipt_lines l ON l.receipt_id = c.receipt_id AND l.title_id = c.title_id
      AND l.position = (SELECT min(k.position) FROM library_receipt_lines k WHERE k.receipt_id = c.receipt_id AND k.title_id = c.title_id)
    LEFT JOIN LATERAL (
      SELECT m.day, m.kind FROM library_moves m WHERE c.state IN ('lost', 'gone', 'missing') AND m.copy_id = c.id AND m.change = -1 ORDER BY m.day DESC, m.created_at DESC LIMIT 1
    ) o ON true
    WHERE c.school_id = p_school_id AND r.received_on BETWEEN p_from AND p_to
  ), '[]');
END;
$$;

-- The figures for Home and the overview.
CREATE OR REPLACE FUNCTION public.get_library_figures(p_school_id UUID, p_today DATE)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_year DATE := date_trunc('year', p_today)::date;
BEGIN
  PERFORM library_check(p_school_id, 'library.see');
  RETURN (
    SELECT jsonb_build_object('stock', c.stock, 'shelf', c.shelf, 'unmarked', c.unmarked, 'titles', t.titles, 'unpriced', t.unpriced, 'received', m.received, 'left', m.gone, 'latest', (
      SELECT COALESCE(jsonb_agg(to_jsonb(n)), '[]') FROM (
        SELECT r.id, r.created_at AS at, r.source, r.is_opening, (SELECT sum(l.quantity) FROM library_receipt_lines l WHERE l.receipt_id = r.id) AS quantity,
               (SELECT count(DISTINCT l.title_id) FROM library_receipt_lines l WHERE l.receipt_id = r.id) AS titles,
               (SELECT k.name FROM library_receipt_lines l JOIN library_titles k ON k.id = l.title_id WHERE l.receipt_id = r.id ORDER BY l.position LIMIT 1) AS title
        FROM library_receipts r WHERE r.school_id = p_school_id AND NOT r.is_void ORDER BY r.created_at DESC LIMIT 3
      ) n))
    FROM (SELECT count(*) FILTER (WHERE state IN ('in', 'out')) AS stock, count(*) FILTER (WHERE state = 'in') AS shelf, count(*) FILTER (WHERE state IN ('in', 'out') AND NOT is_marked) AS unmarked
          FROM library_copies WHERE school_id = p_school_id) c,
         (SELECT count(*) AS titles, count(*) FILTER (WHERE price IS NULL) AS unpriced FROM library_titles WHERE school_id = p_school_id AND is_active) t,
         (SELECT count(*) FILTER (WHERE x.kind = 'received' AND NOT r.is_opening) AS received, count(*) FILTER (WHERE x.change = -1) - count(*) FILTER (WHERE x.kind IN ('found', 'corrected')) AS gone
          FROM library_moves x JOIN library_copies k ON k.id = x.copy_id JOIN library_receipts r ON r.id = k.receipt_id WHERE x.school_id = p_school_id AND x.day BETWEEN v_year AND p_today) m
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
