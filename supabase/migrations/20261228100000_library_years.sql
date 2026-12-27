-- The Library, part 3: the textbook report of a year.
--
-- Plan: docs/library-module-plan.md. For every class and subject: how many learners take it, how
-- many books there are, how many were given out, came back and were lost. While a year is open
-- all of it is counted from the books that were given, so nobody types a figure.
--
--   library_years       a year that is kept as it is: closed here, or brought in from Excel
--   library_year_lines  its figures: one row for each class, and one for each of its subjects
--   library_remarks     what someone wrote beside a subject, below a class or below a year. Apart
--                       from the figures, so that it can be written while the year is open too
--
-- After a year is closed no textbook can be given on a day in it, and what its report counted
-- cannot be undone, until someone opens it again. Books that are still out can come back at any
-- time: they are in the report of the next year, as books from an earlier one. Other books of the
-- library are in no yearly report, so they are lent as before.
--
-- Who may do it: "Work in it" writes remarks while the year is open. "Full control" closes a year,
-- opens it again, brings in earlier years, and chooses the order of the subjects.
--
-- Safe to run again. Run it after 20261227100000. When one of the first two parts is run again,
-- this one need not be.

-- =====================================================================
-- 1. The tables
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.library_years (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  year      INT NOT NULL CHECK (year BETWEEN 2000 AND 2200),
  origin    TEXT NOT NULL CHECK (origin IN ('closed', 'file')),
  file_name TEXT,                                     -- where the figures were read from
  made_at   TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  made_by   UUID,
  batch_id  UUID NOT NULL,                            -- what was sent in one go
  -- The year in short, for the list of years and for the audit log.
  classes   INT NOT NULL,
  learners  INT NOT NULL,
  issued    INT NOT NULL,
  returned  INT NOT NULL,
  lost      INT NOT NULL,
  earlier   JSONB NOT NULL DEFAULT '[]',              -- books of earlier years that were still out: library_count_earlier()
  UNIQUE (school_id, year)
);

CREATE TABLE IF NOT EXISTS public.library_year_lines (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  year_id   UUID NOT NULL REFERENCES library_years(id) ON DELETE CASCADE,
  position  INT NOT NULL,                             -- the order in the file
  level_id  TEXT NOT NULL,                            -- text, because Form 1 and Form 2 are in no list any more
  stream    TEXT NOT NULL,                            -- '' when the class has none
  kind      TEXT NOT NULL CHECK (kind IN ('roll', 'textbook', 'set_book')), -- roll: the class itself
  subject   TEXT NOT NULL,
  learners  INT CHECK (learners >= 0),                -- in the class, or those who take the subject. None: not known
  received  INT CHECK (received >= 0),                -- books of the form, the same in each of its streams
  ministry  INT CHECK (ministry >= 0),                -- how many of those are from the Ministry
  -- A book for two forms is in "received" of both. Here it is in one of them only, so that the
  -- total of the school has it once. None: as in "received".
  once          INT CHECK (once >= 0),
  once_ministry INT CHECK (once_ministry >= 0),
  issued    INT CHECK (issued >= 0),
  returned  INT CHECK (returned >= 0),                -- with those that are worn out, or were lost and found
  lost      INT CHECK (lost >= 0),
  worn_out  INT CHECK (worn_out >= 0),
  found     INT CHECK (found >= 0),
  again     INT CHECK (again >= 0),                   -- given to a second learner in the same year
  shared    INT CHECK (shared >= 0),                  -- learners who read in the book of another
  UNIQUE (year_id, level_id, stream, kind, subject)
);
CREATE INDEX IF NOT EXISTS library_year_lines_school ON public.library_year_lines (school_id);

CREATE TABLE IF NOT EXISTS public.library_remarks (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  year      INT NOT NULL CHECK (year BETWEEN 2000 AND 2200),
  -- Which line it is about, as in library_year_lines. Kind 'roll': the class. All empty: the year.
  level_id  TEXT NOT NULL DEFAULT '',
  stream    TEXT NOT NULL DEFAULT '',
  kind      TEXT NOT NULL DEFAULT '' CHECK (kind IN ('', 'roll', 'textbook', 'set_book')),
  subject   TEXT NOT NULL DEFAULT '',
  text      TEXT NOT NULL CHECK (text <> ''),
  set_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  set_by    UUID
);
CREATE UNIQUE INDEX IF NOT EXISTS library_remarks_line ON public.library_remarks (school_id, year, level_id, stream, kind, lower(subject));

-- The order of the subjects in the reports. None: the usual one, which the app knows.
ALTER TABLE public.library_settings ADD COLUMN IF NOT EXISTS subject_order TEXT[];

-- Who may read them. Nobody has a rule to change them.
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['library_years', 'library_year_lines', 'library_remarks'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_read', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (school_id IN (SELECT public.my_schools(''library.see'')))', t || '_read', t);
  END LOOP;
END;
$$;

-- In the audit log: a year that was closed, opened again, brought in or taken out.
DROP TRIGGER IF EXISTS library_years_audit ON public.library_years;
CREATE TRIGGER library_years_audit AFTER INSERT OR DELETE ON public.library_years
  FOR EACH ROW EXECUTE FUNCTION public.library_audit_row();

-- =====================================================================
-- 2. A closed year stays as it is
-- =====================================================================

-- Closing a year waits for whoever is giving books or taking them back, and they wait for it.
-- Otherwise a book could be given that is in no report.
CREATE OR REPLACE FUNCTION public.library_year_key(p_school_id UUID)
RETURNS BIGINT LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT hashtextextended('library_years ' || p_school_id::text, 0) $$;

CREATE OR REPLACE FUNCTION public.library_keep_year()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_loan   library_loans := CASE WHEN TG_OP = 'INSERT' THEN NEW ELSE OLD END;
  v_year   INT := EXTRACT(YEAR FROM v_loan.given_on); -- the column "year" is not filled in yet here
  v_closed TIMESTAMPTZ;
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW.ended_on IS NULL) = (OLD.ended_on IS NULL) THEN RETURN NEW; END IF;
  -- When a whole school is removed, its years go too.
  IF TG_OP = 'DELETE' AND NOT EXISTS (SELECT 1 FROM school_registrations WHERE id = OLD.school_id) THEN RETURN OLD; END IF;
  IF v_loan.is_staff OR NOT EXISTS (SELECT 1 FROM library_titles WHERE id = v_loan.title_id AND kind IN ('textbook', 'set_book')) THEN RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END; END IF;
  PERFORM pg_advisory_xact_lock_shared(library_year_key(v_loan.school_id));

  -- It comes back. The time is that of now, after the waiting: it says on which side of the
  -- closing this was.
  IF TG_OP = 'UPDATE' AND NEW.ended_on IS NOT NULL THEN NEW.ended_at := clock_timestamp(); RETURN NEW; END IF;

  SELECT made_at INTO v_closed FROM library_years WHERE school_id = v_loan.school_id AND year = v_year AND origin = 'closed';
  IF v_closed IS NOT NULL AND (TG_OP <> 'UPDATE' OR OLD.ended_at <= v_closed) THEN
    RAISE EXCEPTION '%', CASE WHEN TG_OP = 'INSERT' THEN format('%s is closed, so no textbook can be given on a day in it. Choose a later day, or open %s again on the page Textbook report', v_year, v_year)
      ELSE format('%s is closed, and this book is in its report as it was. Open %s again first, on the page Textbook report', v_year, v_year) END USING HINT = 'closed';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS library_keep_year ON public.library_loans;
CREATE TRIGGER library_keep_year BEFORE INSERT OR UPDATE OR DELETE ON public.library_loans
  FOR EACH ROW EXECUTE FUNCTION public.library_keep_year();

-- =====================================================================
-- 3. Counting a year. Nobody can call these from outside
-- =====================================================================

-- PP1 before Grade 1 before Form 1.
CREATE OR REPLACE FUNCTION public.library_level_place(p_level TEXT)
RETURNS INT LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT CASE WHEN p_level ~ '^(pp|g|f)\d{1,2}$' THEN CASE left(p_level, 1) WHEN 'p' THEN 0 WHEN 'g' THEN 10 ELSE 30 END + substring(p_level FROM '\d+$')::int ELSE 99 END $$;

-- Who takes the subjects that not everyone takes: what was said in "Who takes what", and where
-- nobody has said it, their marks of that year. In this year also what they took last year. It is
-- how get_library_class() proposes them when books are given.
CREATE OR REPLACE FUNCTION public.library_takers(p_school_id UUID, p_year INT)
RETURNS TABLE (student_id UUID, subject_id UUID, takes BOOLEAN)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH choices AS MATERIALIZED (SELECT u.id, u.level_category AS level_id, lower(library_text(u.name)) AS key FROM subjects u WHERE u.school_id = p_school_id AND library_is_choice(u.type)),
  said AS MATERIALIZED (SELECT l.student_id, l.subject_id, l.year, l.takes FROM learner_subjects l WHERE l.school_id = p_school_id AND l.year IN (p_year, p_year - 1)),
  marked AS MATERIALIZED (
    SELECT DISTINCT k.student_id, k.subject_id, k.year FROM students s JOIN marks k ON k.student_id = s.id JOIN choices c ON c.id = k.subject_id WHERE s.school_id = p_school_id AND k.year IN (p_year, p_year - 1)
  ),
  likely AS (
    SELECT m.student_id, m.subject_id FROM marked m WHERE m.year = p_year
    UNION
    SELECT b.student_id, c.id FROM (
      SELECT m.student_id, m.subject_id FROM marked m WHERE m.year = p_year - 1
      UNION SELECT a.student_id, a.subject_id FROM said a WHERE a.year = p_year - 1 AND a.takes
      EXCEPT SELECT a.student_id, a.subject_id FROM said a WHERE a.year = p_year - 1 AND NOT a.takes
    ) b
    JOIN choices w ON w.id = b.subject_id JOIN students s ON s.id = b.student_id JOIN choices c ON c.level_id = s.level_id AND c.key = w.key
    WHERE p_year >= EXTRACT(YEAR FROM library_today())
  )
  SELECT a.student_id, a.subject_id, a.takes FROM said a WHERE a.year = p_year
  UNION ALL
  SELECT k.student_id, k.subject_id, true FROM likely k WHERE NOT EXISTS (SELECT 1 FROM said a WHERE a.year = p_year AND a.student_id = k.student_id AND a.subject_id = k.subject_id)
$$;

-- The figures of a year, counted from the books themselves: as in library_year_lines.
--
--   roll      in this year, the learners who are in the class today. The register only knows the
--             class of today, so in an earlier year it is who had a book in that class, or marks
--             in that form. p_rolls corrects it: [{ level_id, stream, learners }]
--   learners  who takes the subject: the whole class, or for a choice those of library_takers()
--   received  every book that was in the stock at some time in the year: what there was when it
--             began, and what came or was found again
--   issued    each time a book was given. It is always returned + lost + still out
CREATE OR REPLACE FUNCTION public.library_count_year(p_school_id UUID, p_year INT, p_rolls JSONB DEFAULT '[]')
RETURNS TABLE (level_id TEXT, stream TEXT, kind TEXT, subject TEXT, learners INT, received INT, ministry INT, once INT, once_ministry INT,
               issued INT, returned INT, lost INT, worn_out INT, found INT, again INT, shared INT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH now_is AS MATERIALIZED (SELECT p_year >= EXTRACT(YEAR FROM library_today()) AS this_year, make_date(p_year, 1, 1) AS first_day, make_date(p_year, 12, 31) AS last_day),
  -- The titles and the subjects of the school, with the name of the subject to compare them by.
  titles AS MATERIALIZED (
    SELECT t.id, t.kind, t.level_ids, library_text(t.subject) AS subject, lower(COALESCE(library_text(t.subject), '')) AS key FROM library_titles t WHERE t.school_id = p_school_id AND t.kind IN ('textbook', 'set_book')
  ),
  lessons AS MATERIALIZED (
    SELECT u.id, u.level_category AS level_id, library_text(u.name) AS subject, lower(library_text(u.name)) AS key, library_is_choice(u.type) AS is_choice FROM subjects u WHERE u.school_id = p_school_id AND library_text(u.name) IS NOT NULL
  ),
  loans AS MATERIALIZED (
    SELECT o.id, o.title_id, o.student_id, COALESCE(o.student_id::text, concat_ws(' ', o.reader_name, o.reader_no)) AS who, COALESCE(o.level_id, '') AS level_id, COALESCE(btrim(o.stream), '') AS stream, t.kind, t.key, t.subject,
           CASE WHEN o.ended_on IS NULL THEN 'out' WHEN o.ended_how <> 'returned' AND o.found_on IS NOT NULL THEN 'found' ELSE o.ended_how END AS how,
           row_number() OVER (PARTITION BY o.copy_id ORDER BY o.given_at) > 1 AS is_again
    FROM library_loans o JOIN titles t ON t.id = o.title_id WHERE o.school_id = p_school_id AND o.year = p_year AND NOT o.is_staff
  ),
  sharers AS MATERIALIZED (
    SELECT DISTINCT o.level_id, o.stream, o.kind, o.key, o.title_id, h.student_id FROM library_sharers h JOIN loans o ON o.id = h.loan_id
    WHERE NOT EXISTS (SELECT 1 FROM loans n WHERE n.student_id = h.student_id AND n.title_id = o.title_id)
  ),
  register AS MATERIALIZED (
    SELECT s.id, s.level_id, COALESCE(btrim(m.name), '') AS stream FROM students s LEFT JOIN streams m ON m.id = s.stream_id WHERE s.school_id = p_school_id
  ),
  -- The stream in which they had their books, for an earlier year.
  homes AS MATERIALIZED (SELECT DISTINCT ON (l.student_id) l.student_id, l.stream FROM loans l WHERE l.student_id IS NOT NULL ORDER BY l.student_id, l.id),
  -- The classes with their learners.
  classes AS MATERIALIZED (
    SELECT c.level_id, c.stream, COALESCE(max(r.learners), sum(c.many)) AS learners FROM (
      SELECT g.level_id, g.stream, count(*) AS many FROM register g WHERE (SELECT this_year FROM now_is) AND g.level_id <> '' GROUP BY 1, 2
      UNION ALL
      SELECT w.level_id, w.stream, CASE WHEN (SELECT this_year FROM now_is) THEN 0 ELSE count(DISTINCT w.who) END
      FROM (
        SELECT l.level_id, l.stream, l.who FROM loans l UNION SELECT h.level_id, h.stream, h.student_id::text FROM sharers h
        UNION SELECT u.level_id, COALESCE(h.stream, g.stream), g.id::text FROM register g JOIN marks k ON k.student_id = g.id AND k.year = p_year JOIN lessons u ON u.id = k.subject_id LEFT JOIN homes h ON h.student_id = g.id
        WHERE NOT (SELECT this_year FROM now_is) AND u.level_id <> ''
      ) w GROUP BY 1, 2
    ) c
    LEFT JOIN jsonb_to_recordset(p_rolls) AS r(level_id TEXT, stream TEXT, learners INT) ON r.level_id = c.level_id AND COALESCE(btrim(r.stream), '') = c.stream
    GROUP BY 1, 2
  ),
  levels AS MATERIALIZED (SELECT DISTINCT c.level_id, library_level_place(c.level_id) AS place FROM classes c),
  taught AS MATERIALIZED (
    SELECT u.level_id, u.key, min(u.subject) AS subject, bool_and(u.is_choice) AS is_choice FROM lessons u GROUP BY 1, 2
  ),
  -- As the school writes them, also for a form that is no longer in its list.
  names AS MATERIALIZED (SELECT t.key, min(t.subject) AS subject FROM taught t GROUP BY 1),
  takers AS MATERIALIZED (
    SELECT u.level_id, CASE WHEN n.this_year THEN g.stream ELSE COALESCE(h.stream, g.stream) END AS stream, u.key, count(DISTINCT x.student_id) FILTER (WHERE x.takes) AS many
    FROM now_is n CROSS JOIN library_takers(p_school_id, p_year) x JOIN lessons u ON u.id = x.subject_id AND u.is_choice JOIN register g ON g.id = x.student_id LEFT JOIN homes h ON h.student_id = x.student_id
    WHERE NOT n.this_year OR g.level_id = u.level_id
    GROUP BY 1, 2, 3
  ),
  -- The books that were there at some time in the year.
  copies AS MATERIALIZED (
    SELECT m.title_id, m.copy_id, min(r.source) AS source
    FROM now_is n CROSS JOIN library_moves m JOIN library_copies c ON c.id = m.copy_id JOIN library_receipts r ON r.id = c.receipt_id
    CROSS JOIN LATERAL (SELECT m.day < n.first_day OR (r.is_opening AND m.kind = 'received') AS is_before) b -- what was here before the app was always here
    WHERE m.school_id = p_school_id AND (m.day <= n.last_day OR b.is_before)
    GROUP BY 1, 2 HAVING COALESCE(sum(m.change) FILTER (WHERE b.is_before), 0) > 0 OR bool_or(NOT b.is_before AND m.change = 1)
  ),
  shelves AS MATERIALIZED (
    SELECT x.level_id, x.kind, x.key, min(x.subject) AS subject, sum(x.many) AS received, sum(x.ministry) AS ministry, COALESCE(sum(x.many) FILTER (WHERE x.nth = 1), 0) AS once, COALESCE(sum(x.ministry) FILTER (WHERE x.nth = 1), 0) AS once_ministry
    FROM (
      SELECT v.level_id, t.kind, t.key, t.subject, b.many, b.ministry, row_number() OVER (PARTITION BY t.id ORDER BY v.place, v.level_id) AS nth
      FROM (SELECT k.title_id, count(*) AS many, count(*) FILTER (WHERE k.source = 'ministry') AS ministry FROM copies k GROUP BY 1) b
      JOIN titles t ON t.id = b.title_id JOIN levels v ON v.level_id = ANY (t.level_ids) OR (t.level_ids = '{}' AND v.level_id <> '')
    ) x GROUP BY 1, 2, 3
  ),
  counted AS MATERIALIZED (
    SELECT l.level_id, l.stream, l.kind, l.key, min(l.subject) AS subject, count(*) AS issued, count(*) FILTER (WHERE l.how IN ('returned', 'worn_out', 'found')) AS returned, count(*) FILTER (WHERE l.how = 'lost') AS lost,
           count(*) FILTER (WHERE l.how = 'worn_out') AS worn_out, count(*) FILTER (WHERE l.how = 'found') AS found, count(*) FILTER (WHERE l.is_again) AS again
    FROM loans l GROUP BY 1, 2, 3, 4
  ),
  sharing AS (SELECT h.level_id, h.stream, h.kind, h.key, count(*) AS many FROM sharers h GROUP BY 1, 2, 3, 4),
  keys AS (
    SELECT c.level_id, c.stream, 'textbook' AS kind, t.key FROM classes c JOIN taught t ON t.level_id = c.level_id
    UNION SELECT c.level_id, c.stream, s.kind, s.key FROM classes c JOIN shelves s ON s.level_id = c.level_id
    UNION SELECT l.level_id, l.stream, l.kind, l.key FROM counted l
  )
  SELECT c.level_id, c.stream, 'roll', '', c.learners::int, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL FROM classes c
  UNION ALL
  SELECT k.level_id, k.stream, k.kind, COALESCE(t.subject, a.subject, s.subject, l.subject, ''),
         (CASE WHEN t.is_choice THEN x.many WHEN t.key IS NOT NULL THEN c.learners END)::int,
         COALESCE(s.received, 0)::int, COALESCE(s.ministry, 0)::int, COALESCE(s.once, 0)::int, COALESCE(s.once_ministry, 0)::int,
         COALESCE(l.issued, 0)::int, COALESCE(l.returned, 0)::int, COALESCE(l.lost, 0)::int, COALESCE(l.worn_out, 0)::int, COALESCE(l.found, 0)::int, COALESCE(l.again, 0)::int, COALESCE(h.many, 0)::int
  FROM keys k JOIN classes c ON c.level_id = k.level_id AND c.stream = k.stream
  LEFT JOIN taught t ON t.level_id = k.level_id AND t.key = k.key
  LEFT JOIN names a ON a.key = k.key
  LEFT JOIN takers x ON x.level_id = k.level_id AND x.stream = k.stream AND x.key = k.key
  LEFT JOIN shelves s ON s.level_id = k.level_id AND s.kind = k.kind AND s.key = k.key
  LEFT JOIN counted l ON l.level_id = k.level_id AND l.stream = k.stream AND l.kind = k.kind AND l.key = k.key
  LEFT JOIN sharing h ON h.level_id = k.level_id AND h.stream = k.stream AND h.kind = k.kind AND h.key = k.key
$$;

-- Books of earlier years that were still out when this year began, and what became of them:
-- [{ year, level_id, stream, books, returned, lost }], with the class of that time.
CREATE OR REPLACE FUNCTION public.library_count_earlier(p_school_id UUID, p_year INT)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  -- When the year before was closed, its report says what was still out at that moment.
  WITH before AS (SELECT (SELECT made_at FROM library_years WHERE school_id = p_school_id AND year = p_year - 1 AND origin = 'closed') AS closed_at)
  SELECT COALESCE(jsonb_agg(to_jsonb(x) ORDER BY x.year DESC, library_level_place(x.level_id), x.level_id, x.stream), '[]') FROM (
    SELECT o.year, COALESCE(o.level_id, '') AS level_id, COALESCE(btrim(o.stream), '') AS stream, count(*) AS books,
           count(*) FILTER (WHERE o.ended_how IS NOT NULL AND (o.ended_how <> 'lost' OR o.found_on IS NOT NULL)) AS returned, count(*) FILTER (WHERE o.ended_how = 'lost' AND o.found_on IS NULL) AS lost
    FROM before b CROSS JOIN library_loans o JOIN library_titles t ON t.id = o.title_id
    WHERE o.school_id = p_school_id AND o.year < p_year AND NOT o.is_staff AND t.kind IN ('textbook', 'set_book')
      AND (o.ended_on IS NULL OR CASE WHEN b.closed_at IS NULL THEN o.ended_on >= make_date(p_year, 1, 1) ELSE o.ended_at > b.closed_at END)
    GROUP BY 1, 2, 3
  ) x
$$;

-- =====================================================================
-- 4. Changing something
-- =====================================================================

-- The year is over: its report is kept as it is now.
--   p_rolls  the learners of a class, where the app has them wrong: [{ level_id, stream, learners }]
CREATE OR REPLACE FUNCTION public.close_library_year(p_school_id UUID, p_id UUID, p_year INT, p_rolls JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rolls JSONB := CASE WHEN jsonb_typeof(p_rolls) = 'array' THEN p_rolls ELSE '[]' END;
  v_kept  library_years;
BEGIN
  PERFORM library_check(p_school_id, 'library.setup');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  PERFORM pg_advisory_xact_lock(library_year_key(p_school_id));
  SELECT * INTO v_kept FROM library_years WHERE school_id = p_school_id AND year = p_year;
  IF v_kept.id IS NOT NULL THEN
    IF v_kept.batch_id = p_id THEN RETURN to_jsonb(v_kept); END IF; -- sent twice, because the first answer never came
    RAISE EXCEPTION '%', CASE WHEN v_kept.origin = 'closed' THEN format('%s is closed already', p_year) ELSE format('%s was brought in from Excel, so there is nothing to close', p_year) END USING HINT = 'changed';
  END IF;
  IF p_year IS NULL OR p_year > EXTRACT(YEAR FROM library_today()) THEN RAISE EXCEPTION 'That year has not begun'; END IF;
  IF NOT EXISTS (SELECT 1 FROM library_loans o JOIN library_titles t ON t.id = o.title_id WHERE o.school_id = p_school_id AND o.year = p_year AND NOT o.is_staff AND t.kind IN ('textbook', 'set_book')) THEN
    RAISE EXCEPTION 'No textbooks were given out in %, so there is nothing to close', p_year;
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_to_recordset(v_rolls) AS r(level_id TEXT, learners INT) WHERE r.level_id IS NULL OR r.learners IS NULL OR r.learners NOT BETWEEN 0 AND 10000) THEN
    RAISE EXCEPTION 'The learners of a class are a number from 0 to 10,000';
  END IF;

  INSERT INTO library_years (school_id, year, origin, made_by, batch_id, classes, learners, issued, returned, lost, earlier)
  SELECT p_school_id, p_year, 'closed', auth.uid(), p_id, count(*) FILTER (WHERE c.kind = 'roll'), COALESCE(sum(c.learners) FILTER (WHERE c.kind = 'roll'), 0),
         COALESCE(sum(c.issued), 0), COALESCE(sum(c.returned), 0), COALESCE(sum(c.lost), 0), library_count_earlier(p_school_id, p_year)
  FROM library_count_year(p_school_id, p_year, v_rolls) c
  RETURNING * INTO v_kept;
  INSERT INTO library_year_lines (school_id, year_id, position, level_id, stream, kind, subject, learners, received, ministry, once, once_ministry, issued, returned, lost, worn_out, found, again, shared)
  SELECT p_school_id, v_kept.id, row_number() OVER (ORDER BY library_level_place(c.level_id), c.level_id, c.stream, c.kind <> 'roll', c.subject, c.kind), c.*
  FROM library_count_year(p_school_id, p_year, v_rolls) c;
  RETURN to_jsonb(v_kept);
END;
$$;

-- Open a year again, or take out one that was brought in. p_id: of library_years. The remarks of a
-- year that was brought in came with it, and go with it.
CREATE OR REPLACE FUNCTION public.open_library_year(p_school_id UUID, p_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_kept library_years;
BEGIN
  PERFORM library_check(p_school_id, 'library.setup');
  PERFORM pg_advisory_xact_lock(library_year_key(p_school_id));
  DELETE FROM library_years WHERE id = p_id AND school_id = p_school_id RETURNING * INTO v_kept;
  IF v_kept.origin = 'file' THEN DELETE FROM library_remarks WHERE school_id = p_school_id AND year = v_kept.year; END IF;
END;
$$;

-- Earlier years from the Excel file of the school, as they are written there. All of it, or nothing.
--   p_years     [{ year, replace, notes, lines: [{ level_id, stream, kind, subject, learners, received, ministry,
--               issued, returned, lost, remark }] }]. kind 'roll': the class, with its learners and
--               the note below it. replace: it may have been brought in before
--   p_subjects  the subjects in the order of the file. Kept when nobody has chosen an order yet
CREATE OR REPLACE FUNCTION public.bring_in_library_years(p_school_id UUID, p_id UUID, p_file_name TEXT, p_years JSONB, p_subjects TEXT[])
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_many INT;
  v_kept library_years;
  v_id   UUID;
  y      RECORD;
  x      RECORD;
BEGIN
  PERFORM library_check(p_school_id, 'library.setup');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  PERFORM pg_advisory_xact_lock(library_year_key(p_school_id));
  SELECT count(*) INTO v_many FROM library_years WHERE school_id = p_school_id AND batch_id = p_id;
  IF v_many > 0 THEN RETURN v_many; END IF;
  IF jsonb_typeof(p_years) IS DISTINCT FROM 'array' OR jsonb_array_length(p_years) NOT BETWEEN 1 AND 40 THEN RAISE EXCEPTION 'Choose at least one year'; END IF;

  FOR y IN SELECT * FROM jsonb_to_recordset(p_years) AS r(year INT, replace BOOLEAN, notes TEXT, lines JSONB) LOOP
    IF y.year IS NULL OR y.year NOT BETWEEN 2000 AND EXTRACT(YEAR FROM library_today()) THEN RAISE EXCEPTION '% is not a year that can be brought in', COALESCE(y.year::text, 'That'); END IF;
    IF jsonb_typeof(y.lines) IS DISTINCT FROM 'array' OR jsonb_array_length(y.lines) NOT BETWEEN 1 AND 5000 THEN RAISE EXCEPTION 'There are no classes in %', y.year; END IF;
    SELECT * INTO v_kept FROM library_years WHERE school_id = p_school_id AND year = y.year;
    IF v_kept.batch_id = p_id THEN RAISE EXCEPTION '% is in the file twice', y.year; END IF;
    IF v_kept.origin = 'closed' THEN RAISE EXCEPTION '% was closed in the app. Open it again first', y.year USING HINT = 'changed'; END IF;
    IF v_kept.id IS NOT NULL AND NOT COALESCE(y.replace, false) THEN RAISE EXCEPTION '% was brought in already', y.year USING HINT = 'changed'; END IF;

    SELECT l.level_id, l.stream, l.subject INTO x FROM jsonb_to_recordset(y.lines) AS l(level_id TEXT, stream TEXT, kind TEXT, subject TEXT, learners INT, received INT, ministry INT, issued INT, returned INT, lost INT)
    WHERE COALESCE(l.level_id, '') !~ '^(pp|g|f)\d{1,2}$' OR length(l.stream) > 40 OR length(l.subject) > 120 OR COALESCE(l.kind, '') NOT IN ('roll', 'textbook', 'set_book') OR (l.kind = 'roll') <> (library_text(l.subject) IS NULL)
       OR LEAST(l.learners, l.received, l.ministry, l.issued, l.returned, l.lost) < 0 OR GREATEST(l.learners, l.received, l.ministry, l.issued, l.returned, l.lost) > 1000000 LIMIT 1;
    IF FOUND THEN RAISE EXCEPTION 'A line of % cannot be read: %', y.year, COALESCE(NULLIF(concat_ws(', ', library_class_name(x.level_id, x.stream), library_text(x.subject)), ''), 'it has no class'); END IF;
    SELECT l.level_id, library_text(l.stream) AS stream, min(library_text(l.subject)) AS subject INTO x FROM jsonb_to_recordset(y.lines) AS l(level_id TEXT, stream TEXT, kind TEXT, subject TEXT)
    GROUP BY l.level_id, library_text(l.stream), l.kind, lower(library_text(l.subject)) HAVING count(*) > 1 LIMIT 1;
    IF FOUND THEN RAISE EXCEPTION '% is there twice in %', concat_ws(', ', library_class_name(x.level_id, x.stream), x.subject), y.year; END IF;

    DELETE FROM library_years WHERE id = v_kept.id;
    DELETE FROM library_remarks WHERE school_id = p_school_id AND year = y.year;
    INSERT INTO library_years (school_id, year, origin, file_name, made_by, batch_id, classes, learners, issued, returned, lost)
    SELECT p_school_id, y.year, 'file', left(library_text(p_file_name), 200), auth.uid(), p_id, count(DISTINCT (l.level_id, COALESCE(library_text(l.stream), ''))), COALESCE(sum(l.learners) FILTER (WHERE l.kind = 'roll'), 0),
           COALESCE(sum(l.issued), 0), COALESCE(sum(l.returned), 0), COALESCE(sum(l.lost), 0)
    FROM jsonb_to_recordset(y.lines) AS l(level_id TEXT, stream TEXT, kind TEXT, learners INT, issued INT, returned INT, lost INT)
    RETURNING id INTO v_id;
    INSERT INTO library_year_lines (school_id, year_id, position, level_id, stream, kind, subject, learners, received, ministry, issued, returned, lost)
    SELECT p_school_id, v_id, e.nth, e.line ->> 'level_id', COALESCE(library_text(e.line ->> 'stream'), ''), e.line ->> 'kind', COALESCE(library_text(e.line ->> 'subject'), ''),
           (e.line ->> 'learners')::int, (e.line ->> 'received')::int, (e.line ->> 'ministry')::int, (e.line ->> 'issued')::int, (e.line ->> 'returned')::int, (e.line ->> 'lost')::int
    FROM jsonb_array_elements(y.lines) WITH ORDINALITY AS e(line, nth);
    INSERT INTO library_remarks (school_id, year, level_id, stream, kind, subject, text, set_by)
    SELECT p_school_id, y.year, l.level_id, COALESCE(library_text(l.stream), ''), l.kind, COALESCE(library_text(l.subject), ''), left(btrim(l.remark), 1000), auth.uid()
    FROM jsonb_to_recordset(y.lines) AS l(level_id TEXT, stream TEXT, kind TEXT, subject TEXT, remark TEXT) WHERE library_text(l.remark) IS NOT NULL;
    IF library_text(y.notes) IS NOT NULL THEN INSERT INTO library_remarks (school_id, year, text, set_by) VALUES (p_school_id, y.year, left(btrim(y.notes), 5000), auth.uid()); END IF;
  END LOOP;

  IF cardinality(p_subjects) > 0 THEN
    INSERT INTO library_settings AS s (school_id, subject_order) VALUES (p_school_id, p_subjects)
    ON CONFLICT (school_id) DO UPDATE SET subject_order = EXCLUDED.subject_order WHERE s.subject_order IS NULL;
  END IF;
  RETURN jsonb_array_length(p_years);
END;
$$;

-- What someone writes beside a line, below a class (kind 'roll') or below the year (no class).
-- Nothing typed: the remark goes.
CREATE OR REPLACE FUNCTION public.save_library_remark(p_school_id UUID, p_year INT, p_level_id TEXT, p_stream TEXT, p_kind TEXT, p_subject TEXT, p_text TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_text    TEXT := NULLIF(btrim(p_text, E' \t\r\n'), '');
  v_level   TEXT := COALESCE(library_text(p_level_id), '');
  v_stream  TEXT := COALESCE(library_text(p_stream), '');
  v_kind    TEXT := COALESCE(p_kind, '');
  v_subject TEXT := COALESCE(library_text(p_subject), '');
  v_kept    BOOLEAN := EXISTS (SELECT 1 FROM library_years WHERE school_id = p_school_id AND year = p_year);
  v_old     TEXT;
BEGIN
  -- The report of a year that is kept has perhaps been handed in.
  PERFORM library_check(p_school_id, CASE WHEN v_kept THEN 'library.setup' ELSE 'library.edit' END);
  IF p_year IS NULL OR p_year NOT BETWEEN 2000 AND 2200 THEN RAISE EXCEPTION 'Choose the year'; END IF;
  IF v_kind NOT IN ('', 'roll', 'textbook', 'set_book') OR (v_kind = '') <> (v_level || v_stream = '') OR (v_kind IN ('', 'roll') AND v_subject <> '') THEN RAISE EXCEPTION 'This line of the report was not found'; END IF;
  IF length(v_text) > (CASE WHEN v_kind = '' THEN 5000 ELSE 1000 END) THEN RAISE EXCEPTION 'This is too long. At most % letters fit', CASE WHEN v_kind = '' THEN '5,000' ELSE '1,000' END; END IF;

  DELETE FROM library_remarks WHERE school_id = p_school_id AND year = p_year AND level_id = v_level AND stream = v_stream AND kind = v_kind AND lower(subject) = lower(v_subject) RETURNING text INTO v_old;
  IF v_text IS NOT NULL THEN
    INSERT INTO library_remarks (school_id, year, level_id, stream, kind, subject, text, set_by) VALUES (p_school_id, p_year, v_level, v_stream, v_kind, v_subject, v_text, auth.uid())
    ON CONFLICT (school_id, year, level_id, stream, kind, lower(subject)) DO UPDATE SET text = EXCLUDED.text, set_at = now(), set_by = EXCLUDED.set_by; -- someone else at the same moment
  END IF;
  IF v_kept AND v_old IS DISTINCT FROM v_text THEN
    INSERT INTO fee_audit_logs (school_id, actor_id, action, entity, entity_id, before, after)
    SELECT p_school_id, auth.uid(), 'update', 'library_remarks', (SELECT id FROM library_years WHERE school_id = p_school_id AND year = p_year), about || jsonb_build_object('text', v_old), about || jsonb_build_object('text', v_text)
    FROM (SELECT jsonb_build_object('year', p_year, 'class', library_class_name(NULLIF(v_level, ''), v_stream), 'subject', NULLIF(v_subject, '')) AS about) a;
  END IF;
END;
$$;

-- In which order the subjects stand in the reports. None: the usual one.
CREATE OR REPLACE FUNCTION public.save_library_order(p_school_id UUID, p_subjects TEXT[])
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM library_check(p_school_id, 'library.setup');
  IF cardinality(p_subjects) > 200 THEN RAISE EXCEPTION 'These are too many subjects'; END IF;
  INSERT INTO library_settings (school_id, subject_order) VALUES (p_school_id, NULLIF(p_subjects, '{}'))
  ON CONFLICT (school_id) DO UPDATE SET subject_order = EXCLUDED.subject_order;
END;
$$;

-- =====================================================================
-- 5. Looking at it
-- =====================================================================

-- The report of a year.
--   state    'open': counted now. 'closed' or 'file': kept, with id, at, by and file
--   lines    as in library_year_lines. kind 'roll': the class itself
--   earlier  library_count_earlier()
--   since    after closing: what became of the books that were still out, and lost ones that are there again
--   own      how many books the app itself gave that year, when the report was brought in
--   remarks  [{ level_id, stream, kind, subject, text }]
--   years    every year that there is, with its books: [{ year, state, id, at, issued, returned, lost }]
--   order    the order of the subjects, or none
CREATE OR REPLACE FUNCTION public.get_library_year(p_school_id UUID, p_year INT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  k       library_years;
  v_lines JSONB;
BEGIN
  PERFORM library_check(p_school_id, 'library.see');
  IF p_year IS NULL OR p_year NOT BETWEEN 2000 AND 2200 THEN RAISE EXCEPTION 'Choose the year'; END IF;
  SELECT * INTO k FROM library_years WHERE school_id = p_school_id AND year = p_year;
  IF k.id IS NULL THEN
    SELECT jsonb_agg(to_jsonb(c)) INTO v_lines FROM library_count_year(p_school_id, p_year) c;
  ELSE
    SELECT jsonb_agg(to_jsonb(l) - '{id,school_id,year_id,position}'::text[] ORDER BY l.position) INTO v_lines FROM library_year_lines l WHERE l.year_id = k.id;
  END IF;
  RETURN jsonb_build_object(
    'year', p_year, 'state', CASE k.origin WHEN 'closed' THEN 'closed' WHEN 'file' THEN 'file' ELSE 'open' END, 'id', k.id, 'at', k.made_at, 'by', library_name(p_school_id, k.made_by), 'file', k.file_name,
    'lines', COALESCE(v_lines, '[]'),
    'earlier', CASE k.origin WHEN 'closed' THEN k.earlier WHEN 'file' THEN '[]' ELSE library_count_earlier(p_school_id, p_year) END,
    'since', CASE WHEN k.origin = 'closed' THEN (
      SELECT jsonb_build_object('out', count(*) FILTER (WHERE o.ended_on IS NULL), 'returned', count(*) FILTER (WHERE o.ended_at > k.made_at AND (o.ended_how <> 'lost' OR o.found_on IS NOT NULL)), 'lost', count(*) FILTER (WHERE o.ended_at > k.made_at AND o.ended_how = 'lost' AND o.found_on IS NULL),
        'found', greatest(0, k.lost - count(*) FILTER (WHERE o.ended_at <= k.made_at AND o.ended_how = 'lost' AND o.found_on IS NULL)))
      FROM library_loans o JOIN library_titles t ON t.id = o.title_id WHERE o.school_id = p_school_id AND o.year = p_year AND NOT o.is_staff AND t.kind IN ('textbook', 'set_book')) END,
    'own', CASE WHEN k.origin = 'file' THEN (SELECT count(*) FROM library_loans o JOIN library_titles t ON t.id = o.title_id WHERE o.school_id = p_school_id AND o.year = p_year AND NOT o.is_staff AND t.kind IN ('textbook', 'set_book')) END,
    'remarks', COALESCE((SELECT jsonb_agg(jsonb_build_object('level_id', r.level_id, 'stream', r.stream, 'kind', r.kind, 'subject', r.subject, 'text', r.text)) FROM library_remarks r WHERE r.school_id = p_school_id AND r.year = p_year), '[]'),
    'years', (
      SELECT jsonb_agg(jsonb_build_object('year', y.year, 'state', COALESCE(h.origin, 'open'), 'id', h.id, 'at', h.made_at, 'issued', COALESCE(h.issued, y.issued), 'returned', COALESCE(h.returned, y.returned), 'lost', COALESCE(h.lost, y.lost)) ORDER BY y.year DESC)
      FROM (
        SELECT u.year, sum(u.issued) AS issued, sum(u.returned) AS returned, sum(u.lost) AS lost FROM (
          SELECT o.year, 1 AS issued, (o.ended_on IS NOT NULL AND (o.ended_how <> 'lost' OR o.found_on IS NOT NULL))::int AS returned, (COALESCE(o.ended_how, '') = 'lost' AND o.found_on IS NULL)::int AS lost
          FROM library_loans o JOIN library_titles t ON t.id = o.title_id WHERE o.school_id = p_school_id AND NOT o.is_staff AND t.kind IN ('textbook', 'set_book')
          UNION ALL SELECT year, 0, 0, 0 FROM library_years WHERE school_id = p_school_id
          UNION ALL SELECT EXTRACT(YEAR FROM library_today())::int, 0, 0, 0
        ) u GROUP BY u.year
      ) y LEFT JOIN library_years h ON h.school_id = p_school_id AND h.year = y.year),
    'order', (SELECT to_jsonb(subject_order) FROM library_settings WHERE school_id = p_school_id)
  );
END;
$$;

-- Every year in short, to put them next to each other: [{ year, state, lines }], the latest first.
-- lines: for each form and subject, all streams together. kind 'roll': the form itself, where
-- classes is how many streams it had. unknown: lines where nobody filled in what came back.
CREATE OR REPLACE FUNCTION public.get_library_years(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM library_check(p_school_id, 'library.see');
  RETURN (
    WITH kept AS (SELECT id, year, origin FROM library_years WHERE school_id = p_school_id),
    open AS (
      SELECT DISTINCT o.year FROM library_loans o JOIN library_titles t ON t.id = o.title_id WHERE o.school_id = p_school_id AND NOT o.is_staff AND t.kind IN ('textbook', 'set_book') AND o.year NOT IN (SELECT year FROM kept)
    ),
    lines AS (
      SELECT k.year, k.origin AS state, l.level_id, l.kind, l.subject, l.learners, l.received, l.once, l.issued, l.returned, l.lost FROM kept k JOIN library_year_lines l ON l.year_id = k.id
      UNION ALL
      SELECT o.year, 'open', c.level_id, c.kind, c.subject, c.learners, c.received, c.once, c.issued, c.returned, c.lost FROM open o CROSS JOIN LATERAL library_count_year(p_school_id, o.year) c
    ),
    sums AS (
      SELECT year, state, level_id, kind, min(subject) AS subject, sum(learners) AS learners, max(received) AS received, max(COALESCE(once, received)) AS once, sum(issued) AS issued, sum(returned) AS returned, sum(lost) AS lost,
             count(*) FILTER (WHERE kind = 'roll') AS classes, count(*) FILTER (WHERE issued > 0 AND returned IS NULL AND lost IS NULL) AS unknown
      FROM lines GROUP BY year, state, level_id, kind, lower(subject)
    )
    SELECT COALESCE(jsonb_agg(jsonb_build_object('year', y.year, 'state', y.state, 'lines', y.lines) ORDER BY y.year DESC), '[]')
    FROM (SELECT s.year, s.state, jsonb_agg(to_jsonb(s) - '{year,state}'::text[] ORDER BY library_level_place(s.level_id), s.subject, s.kind) AS lines FROM sums s GROUP BY s.year, s.state) y
  );
END;
$$;

-- How many learners take each subject now: [{ level_id, kind, subject, learners, unknown, open, taught }].
--   unknown  classes where nobody is known to take it or not to take it
--   open     for a choice: learners of whom no choice is known at all, so they are not counted
--   taught   the subject is in the list of the form. If not, the title may have another name for it
-- The books are in get_library_titles().
CREATE OR REPLACE FUNCTION public.get_library_needs(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM library_check(p_school_id, 'library.see');
  RETURN (
    WITH known AS MATERIALIZED (SELECT DISTINCT t.student_id FROM library_takers(p_school_id, EXTRACT(YEAR FROM library_today())::int) t),
    forms AS MATERIALIZED (
      SELECT s.level_id, count(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM known k WHERE k.student_id = s.id)) AS open FROM students s WHERE s.school_id = p_school_id GROUP BY 1
    ),
    choices AS MATERIALIZED (SELECT u.level_category AS level_id, lower(library_text(u.name)) AS key, bool_and(library_is_choice(u.type)) AS is_choice FROM subjects u WHERE u.school_id = p_school_id GROUP BY 1, 2)
    SELECT COALESCE(jsonb_agg(to_jsonb(n) ORDER BY library_level_place(n.level_id), n.subject, n.kind), '[]') FROM (
      SELECT c.level_id, c.kind, c.subject, COALESCE(sum(c.learners), 0) AS learners, count(*) FILTER (WHERE c.learners IS NULL) AS unknown, CASE WHEN bool_or(h.is_choice) THEN max(f.open) ELSE 0 END AS open, bool_or(h.key IS NOT NULL) AS taught
      FROM library_count_year(p_school_id, EXTRACT(YEAR FROM library_today())::int) c
      JOIN forms f ON f.level_id = c.level_id LEFT JOIN choices h ON h.level_id = c.level_id AND h.key = lower(c.subject)
      WHERE c.kind <> 'roll' GROUP BY 1, 2, 3
    ) n
  );
END;
$$;

-- Years that are over and have not been closed, for Home: the latest first.
CREATE OR REPLACE FUNCTION public.get_library_open_years(p_school_id UUID)
RETURNS INT[]
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM library_check(p_school_id, 'library.see');
  RETURN ARRAY(
    SELECT DISTINCT o.year FROM library_loans o JOIN library_titles t ON t.id = o.title_id
    WHERE o.school_id = p_school_id AND NOT o.is_staff AND t.kind IN ('textbook', 'set_book') AND o.year < EXTRACT(YEAR FROM library_today())
      AND NOT EXISTS (SELECT 1 FROM library_years y WHERE y.school_id = p_school_id AND y.year = o.year) ORDER BY 1 DESC);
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
