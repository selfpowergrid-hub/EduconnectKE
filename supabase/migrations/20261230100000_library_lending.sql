-- The Library, part 5: library books. They are lent at the desk, one at a time, with a day to bring
-- them back, to learners and to staff.
--
-- Plan: docs/library-module-plan.md. A book that is lent is a row of library_loans, as a textbook
-- is. What the row needs for it is in part 2: staff_id, is_staff, due_on and renewals.
--
-- Which books have a day:
--   a learner   every book but textbooks and set books, which stay for the year. When nobody
--               chooses the day, it follows from the settings of the school
--   staff       only when someone chooses one, or when the settings have a time for staff. A
--               teacher keeps the teacher's guide for as long as it is needed
--
-- A learner has one book of a title. Staff can have more, such as some for a lesson. What staff have
-- is not in the textbook report, also when it is a textbook, and a closed year does not hold it up.
--
-- There are no fines. A book that is late is in the lists until it is back or lost.
--
-- Who may do it: "Work in it" lends, takes back and moves the day. "Full control" also chooses the
-- settings, and may lend a learner more books than they allow.
--
-- Of the staff the Library gets the name and the work, and nothing else.
--
-- Safe to run again. Run it after 20261229100000. When one of the first four parts is run again,
-- this one need not be.

-- =====================================================================
-- 1. What a school chooses
-- =====================================================================

ALTER TABLE public.library_settings ADD COLUMN IF NOT EXISTS loan_days INT NOT NULL DEFAULT 14; -- how long a learner keeps a library book
ALTER TABLE public.library_settings ADD COLUMN IF NOT EXISTS loan_limit INT;                     -- how many at once. None: as many as they want
ALTER TABLE public.library_settings ADD COLUMN IF NOT EXISTS staff_days INT;                     -- the same for staff. None: no day
ALTER TABLE public.library_settings DROP CONSTRAINT IF EXISTS library_settings_lending;
ALTER TABLE public.library_settings ADD CONSTRAINT library_settings_lending CHECK (loan_days BETWEEN 1 AND 366 AND loan_limit BETWEEN 1 AND 50 AND staff_days BETWEEN 1 AND 366);

DROP TRIGGER IF EXISTS library_settings_audit_lending ON public.library_settings;
CREATE TRIGGER library_settings_audit_lending AFTER UPDATE ON public.library_settings
  FOR EACH ROW WHEN ((OLD.loan_days, OLD.loan_limit, OLD.staff_days) IS DISTINCT FROM (NEW.loan_days, NEW.loan_limit, NEW.staff_days)) EXECUTE FUNCTION public.library_audit_row();

CREATE OR REPLACE FUNCTION public.save_library_lending(p_school_id UUID, p_loan_days INT, p_loan_limit INT, p_staff_days INT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM library_check(p_school_id, 'library.setup');
  IF p_loan_days IS NULL OR p_loan_days NOT BETWEEN 1 AND 366 OR p_staff_days NOT BETWEEN 1 AND 366 THEN RAISE EXCEPTION 'The days are a number from 1 to 366'; END IF;
  IF p_loan_limit NOT BETWEEN 1 AND 50 THEN RAISE EXCEPTION 'The most books are a number from 1 to 50'; END IF;
  INSERT INTO library_settings (school_id, loan_days, loan_limit, staff_days) VALUES (p_school_id, p_loan_days, p_loan_limit, p_staff_days)
  ON CONFLICT (school_id) DO UPDATE SET loan_days = EXCLUDED.loan_days, loan_limit = EXCLUDED.loan_limit, staff_days = EXCLUDED.staff_days;
END;
$$;

-- =====================================================================
-- 2. What the functions share. Nobody can call these from outside
-- =====================================================================

-- However a learner gets a book: a textbook has no day, and every other book has one.
CREATE OR REPLACE FUNCTION public.library_loan_due()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.is_staff THEN RETURN NEW; END IF;
  IF EXISTS (SELECT 1 FROM library_titles WHERE id = NEW.title_id AND kind IN ('textbook', 'set_book')) THEN NEW.due_on := NULL;
  ELSE NEW.due_on := COALESCE(NEW.due_on, NEW.given_on + COALESCE((SELECT loan_days FROM library_settings WHERE school_id = NEW.school_id), 14)); END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS library_loan_due ON public.library_loans;
CREATE TRIGGER library_loan_due BEFORE INSERT ON public.library_loans
  FOR EACH ROW EXECUTE FUNCTION public.library_loan_due();

-- Books that were lent at the desk: those with a day, and those of staff.
--   p_show   'late': the day to bring them back is before p_day
--            'lent': every one with a day that is not back.   'staff': every one that staff have
--            'day': those that were lent or came back on p_day
--   p_calls  with whom to call, for learners who are late
-- The name and the class are those of now.
CREATE OR REPLACE FUNCTION public.library_desk_rows(p_school_id UUID, p_show TEXT, p_day DATE, p_calls BOOLEAN)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', o.id, 'is_staff', o.is_staff, 'student_id', o.student_id, 'staff_id', o.staff_id, 'adm_no', COALESCE(s.adm_no, o.reader_no), 'job', library_text(f.role),
      'name', CASE WHEN s.id IS NOT NULL THEN library_reader_name(s.first_name, s.last_name) WHEN f.id IS NOT NULL THEN library_staff_name(f.full_name) ELSE o.reader_name END,
      'level_id', CASE WHEN s.id IS NULL THEN o.level_id ELSE s.level_id END, 'stream_id', s.stream_id, 'stream', CASE WHEN s.id IS NULL THEN o.stream ELSE m.name END,
      'title_id', o.title_id, 'title', t.name, 'subject', t.subject, 'kind', t.kind, 'number', c.number, 'price', t.price,
      'given_on', o.given_on, 'given_at', o.given_at, 'due_on', o.due_on, 'renewals', o.renewals, 'ended_on', o.ended_on, 'ended_how', o.ended_how, 'ended_at', o.ended_at,
      'contact', CASE WHEN p_calls AND o.ended_on IS NULL AND o.due_on < library_today() THEN library_contact(o.student_id) END)
    ORDER BY CASE WHEN p_show = 'day' THEN COALESCE(o.ended_at, o.given_at) END DESC, o.due_on, lower(o.reader_name), t.name, o.id), '[]')
  FROM library_loans o JOIN library_titles t ON t.id = o.title_id JOIN library_copies c ON c.id = o.copy_id
  LEFT JOIN students s ON s.id = o.student_id LEFT JOIN streams m ON m.id = s.stream_id LEFT JOIN staff f ON f.id = o.staff_id
  WHERE o.school_id = p_school_id AND CASE p_show
    WHEN 'late' THEN o.ended_on IS NULL AND o.due_on < p_day
    WHEN 'lent' THEN o.ended_on IS NULL AND o.due_on IS NOT NULL
    WHEN 'staff' THEN o.ended_on IS NULL AND o.is_staff
    WHEN 'day' THEN (o.due_on IS NOT NULL OR o.is_staff) AND (o.given_on = p_day OR o.ended_on = p_day) END
$$;

-- =====================================================================
-- 3. Changing something
-- =====================================================================

-- What happens at the desk in one go: books come back, and someone gets others. All of it, or
-- nothing. A book that comes back can go out again at once.
--   p_back      [{ loan_id, how }], as in take_back_library_books()
--   p_student_id or p_staff_id: who gets the books
--   p_lend      [{ number, due_on }]. due_on left out: as the settings say. For staff it can be
--               null: no day. For a textbook of a learner it does not count
--   p_is_over   also when the learner then has more books than the settings allow
-- It gives { back, lent: [{ id, title, number, due_on }] }.
CREATE OR REPLACE FUNCTION public.save_library_desk(p_school_id UUID, p_id UUID, p_day DATE, p_back JSONB, p_student_id UUID, p_staff_id UUID, p_lend JSONB, p_is_over BOOLEAN)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_back   JSONB := CASE WHEN jsonb_typeof(p_back) = 'array' THEN p_back ELSE '[]' END;
  v_lend   JSONB := CASE WHEN jsonb_typeof(p_lend) = 'array' THEN p_lend ELSE '[]' END;
  v_many   INT;
  v_texts  JSONB;
  v_reader RECORD;
  v_rules  RECORD;
  v_due    DATE;
  x        RECORD;
BEGIN
  PERFORM library_check(p_school_id, 'library.edit');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  -- One desk at a time for one reader, so that two do not lend them the last book that they may
  -- have. Then the titles, in the same order as everywhere.
  PERFORM pg_advisory_xact_lock(hashtextextended('library_reader ' || COALESCE(p_student_id, p_staff_id, p_id)::text, 0));
  PERFORM library_lock_titles(p_school_id,
    ARRAY(SELECT o.title_id FROM library_loans o JOIN jsonb_to_recordset(v_back) AS l(loan_id UUID) ON l.loan_id = o.id)
    || ARRAY(SELECT c.title_id FROM library_copies c WHERE c.school_id = p_school_id AND upper(c.number) IN (SELECT upper(btrim(l.number)) FROM jsonb_to_recordset(v_lend) AS l(number TEXT))));

  -- Sent twice, because the first answer never came: it is done already.
  SELECT count(*) INTO v_many FROM library_loans WHERE school_id = p_school_id AND (given_batch = p_id OR ended_batch = p_id);
  IF v_many = 0 THEN
    IF jsonb_array_length(v_back) + jsonb_array_length(v_lend) = 0 THEN RAISE EXCEPTION 'Choose at least one book'; END IF;
    IF jsonb_array_length(v_back) > 200 OR jsonb_array_length(v_lend) > 200 THEN RAISE EXCEPTION 'This is more than 200 books. Do it in parts'; END IF;
    PERFORM library_day(p_day);
    IF jsonb_array_length(v_back) > 0 THEN PERFORM take_back_library_books(p_school_id, p_id, p_day, v_back); END IF;

    IF jsonb_array_length(v_lend) > 0 THEN
      IF (p_student_id IS NULL) = (p_staff_id IS NULL) THEN RAISE EXCEPTION 'Choose who gets the books'; END IF;
      IF p_staff_id IS NULL THEN
        SELECT library_reader_name(s.first_name, s.last_name) AS name, library_text(s.adm_no) AS no, s.level_id, m.name AS stream INTO v_reader
        FROM students s LEFT JOIN streams m ON m.id = s.stream_id WHERE s.id = p_student_id AND s.school_id = p_school_id;
        IF NOT FOUND THEN RAISE EXCEPTION 'This learner is no longer on the register'; END IF;
      ELSE
        SELECT library_staff_name(f.full_name) AS name, NULL::text AS no, NULL::text AS level_id, NULL::text AS stream INTO v_reader FROM staff f WHERE f.id = p_staff_id AND f.school_id = p_school_id;
        IF NOT FOUND THEN RAISE EXCEPTION 'This person is no longer on the list of staff'; END IF;
      END IF;
      -- A school that has never chosen anything has no row.
      SELECT COALESCE(g.loan_days, 14) AS loan_days, g.loan_limit, g.staff_days INTO v_rules FROM (SELECT 1) one LEFT JOIN library_settings g ON g.school_id = p_school_id;

      SELECT min(l.number) AS number INTO x FROM jsonb_to_recordset(v_lend) AS l(number TEXT) GROUP BY upper(btrim(l.number)) HAVING count(*) > 1 LIMIT 1;
      IF x.number IS NOT NULL THEN RAISE EXCEPTION 'Number % is there twice', x.number; END IF;

      -- Textbooks of a learner go the way of textbooks: then it is known that they take the subject,
      -- and that they no longer share. They go first, because that function knows its own id again.
      IF p_staff_id IS NULL THEN
        SELECT jsonb_agg(jsonb_build_object('student_id', p_student_id, 'title_id', c.title_id, 'number', c.number)) INTO v_texts
        FROM jsonb_to_recordset(v_lend) AS l(number TEXT) JOIN library_copies c ON c.school_id = p_school_id AND upper(c.number) = upper(btrim(l.number))
        JOIN library_titles t ON t.id = c.title_id AND t.kind IN ('textbook', 'set_book');
        IF v_texts IS NOT NULL THEN PERFORM give_library_books(p_school_id, p_id, p_day, v_texts, '[]', true); END IF;
      END IF;

      v_many := 0;
      FOR x IN
        SELECT l.line, library_text(l.line ->> 'number') AS number, c.id, c.number AS own_number, c.state, c.title_id, t.name AS title,
               (SELECT library_reader_line(o.reader_name, o.reader_no, o.level_id, o.stream) FROM library_loans o WHERE o.copy_id = c.id AND o.ended_on IS NULL) AS reader,
               (SELECT n.number FROM library_loans o JOIN library_copies n ON n.id = o.copy_id WHERE o.student_id = p_student_id AND o.title_id = c.title_id AND o.ended_on IS NULL) AS has_number,
               EXISTS (SELECT 1 FROM library_moves m WHERE m.copy_id = c.id AND m.day > p_day AND NOT (m.kind = 'received' AND r.is_opening))
                 OR EXISTS (SELECT 1 FROM library_loans o WHERE o.copy_id = c.id AND o.ended_on > p_day) AS is_early
        FROM jsonb_array_elements(v_lend) WITH ORDINALITY AS l(line, place)
        LEFT JOIN library_copies c ON c.school_id = p_school_id AND upper(c.number) = upper(btrim(l.line ->> 'number'))
        LEFT JOIN library_titles t ON t.id = c.title_id LEFT JOIN library_receipts r ON r.id = c.receipt_id
        WHERE p_staff_id IS NOT NULL OR COALESCE(t.kind, '') NOT IN ('textbook', 'set_book') ORDER BY l.place
      LOOP
        IF x.id IS NULL OR x.state <> 'in' OR x.has_number IS NOT NULL THEN
          RAISE EXCEPTION '%', CASE WHEN x.number IS NULL THEN 'Type the number of the book'
            WHEN x.id IS NULL THEN format('There is no book with the number %s', x.number)
            WHEN x.reader IS NOT NULL THEN format('Book %s is with %s', x.own_number, x.reader)
            WHEN x.state <> 'in' THEN format('Book %s is not in the stock any more', x.own_number)
            ELSE format('%s has "%s" already: number %s', v_reader.name, x.title, x.has_number) END USING HINT = CASE WHEN x.id IS NULL THEN '' ELSE 'changed' END;
        END IF;
        IF x.is_early THEN RAISE EXCEPTION 'Book % was not on the shelf on that day. Choose a later one', x.own_number; END IF;
        v_due := CASE WHEN x.line ->> 'due_on' IS NOT NULL THEN (x.line ->> 'due_on')::date WHEN p_staff_id IS NULL THEN p_day + v_rules.loan_days WHEN x.line ? 'due_on' THEN NULL ELSE p_day + v_rules.staff_days END;
        IF v_due < p_day THEN RAISE EXCEPTION 'The day to bring back "%" is before the day it is lent', x.title; END IF;
        IF v_due > p_day + 731 THEN RAISE EXCEPTION 'The day to bring back "%" is more than two years away', x.title; END IF;
        -- One of the same title further on in the list is seen here too, because the loan is there now.
        IF p_student_id IS NOT NULL AND EXISTS (SELECT 1 FROM library_loans o WHERE o.student_id = p_student_id AND o.title_id = x.title_id AND o.ended_on IS NULL) THEN
          RAISE EXCEPTION '% would get "%" twice', v_reader.name, x.title;
        END IF;
        INSERT INTO library_loans (school_id, title_id, copy_id, student_id, staff_id, is_staff, reader_name, reader_no, level_id, stream, given_on, due_on, given_batch, given_by)
        VALUES (p_school_id, x.title_id, x.id, p_student_id, p_staff_id, p_staff_id IS NOT NULL, v_reader.name, v_reader.no, v_reader.level_id, v_reader.stream, p_day, v_due, p_id, auth.uid());
        UPDATE library_copies SET state = 'out', is_marked = true WHERE id = x.id; -- someone read the number in it
        v_many := v_many + 1;
      END LOOP;

      IF v_many > 0 AND p_student_id IS NOT NULL AND v_rules.loan_limit IS NOT NULL THEN
        SELECT count(*) INTO v_many FROM library_loans WHERE student_id = p_student_id AND ended_on IS NULL AND due_on IS NOT NULL;
        IF v_many > v_rules.loan_limit THEN
          IF NOT COALESCE(p_is_over, false) THEN
            RAISE EXCEPTION '% would have % library books, and a learner may have %. Take one back first', v_reader.name, v_many, v_rules.loan_limit USING HINT = 'limit';
          END IF;
          PERFORM library_check(p_school_id, 'library.setup');
        END IF;
      END IF;
    END IF;
  END IF;
  RETURN jsonb_build_object(
    'back', (SELECT count(*) FROM library_loans WHERE school_id = p_school_id AND ended_batch = p_id),
    'lent', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', o.id, 'title', t.name, 'number', c.number, 'due_on', o.due_on) ORDER BY o.given_at, o.id)
                      FROM library_loans o JOIN library_titles t ON t.id = o.title_id JOIN library_copies c ON c.id = o.copy_id WHERE o.school_id = p_school_id AND o.given_batch = p_id), '[]'));
END;
$$;

-- None of what was done at the desk in one go: the books that were lent are on the shelf, and those
-- that came back are with their readers again.
CREATE OR REPLACE FUNCTION public.undo_library_desk(p_school_id UUID, p_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_back UUID[];
BEGIN
  PERFORM library_check(p_school_id, 'library.edit');
  PERFORM library_lock_titles(p_school_id, ARRAY(SELECT title_id FROM library_loans WHERE school_id = p_school_id AND (given_batch = p_id OR ended_batch = p_id)));
  v_back := ARRAY(SELECT id FROM library_loans WHERE school_id = p_school_id AND ended_batch = p_id);
  -- What was lent first: one of these books may have come back a moment before.
  PERFORM cancel_library_loans(p_school_id, NULL, p_id);
  IF cardinality(v_back) > 0 THEN PERFORM reopen_library_loans(p_school_id, v_back); END IF;
END;
$$;

-- Another day to bring books back.
--   p_due_on  for staff also none: they keep it
-- It gives how many were changed. A later day counts as one renewal, and an earlier one takes the
-- last one back.
CREATE OR REPLACE FUNCTION public.renew_library_loans(p_school_id UUID, p_loan_ids UUID[], p_due_on DATE)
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
  IF COALESCE(cardinality(p_loan_ids), 0) = 0 THEN RAISE EXCEPTION 'Choose at least one book'; END IF;
  PERFORM library_lock_titles(p_school_id, ARRAY(SELECT title_id FROM library_loans WHERE id = ANY (p_loan_ids)));
  SELECT o.id, o.reader_name, o.given_on, o.ended_on, o.is_staff, c.number, t.name AS title INTO x
  FROM unnest(p_loan_ids) u LEFT JOIN library_loans o ON o.id = u AND o.school_id = p_school_id LEFT JOIN library_titles t ON t.id = o.title_id LEFT JOIN library_copies c ON c.id = o.copy_id
  WHERE o.id IS NULL OR o.ended_on IS NOT NULL OR p_due_on < o.given_on OR (NOT o.is_staff AND (p_due_on IS NULL OR t.kind IN ('textbook', 'set_book'))) LIMIT 1;
  IF FOUND THEN
    RAISE EXCEPTION '%', CASE WHEN x.id IS NULL THEN 'One of the books is no longer lent. Open the page again'
      WHEN x.ended_on IS NOT NULL THEN format('Book %s of %s was taken back already', x.number, x.reader_name)
      WHEN p_due_on < x.given_on THEN format('%s got book %s on %s, after that day. Choose a later one', x.reader_name, x.number, to_char(x.given_on, 'FMDD FMMonth YYYY'))
      WHEN p_due_on IS NULL THEN 'Choose the day to bring it back'
      ELSE format('"%s" is a textbook. %s keeps it for the year', x.title, x.reader_name) END USING HINT = CASE WHEN x.id IS NULL OR x.ended_on IS NOT NULL THEN 'changed' ELSE '' END;
  END IF;
  IF p_due_on > library_today() + 731 THEN RAISE EXCEPTION 'That day is more than two years away'; END IF;
  UPDATE library_loans SET due_on = p_due_on, renewals = CASE WHEN due_on IS NULL OR p_due_on IS NULL THEN renewals WHEN p_due_on > due_on THEN renewals + 1 ELSE greatest(0, renewals - 1) END
  WHERE id = ANY (p_loan_ids) AND due_on IS DISTINCT FROM p_due_on;
  GET DIAGNOSTICS v_many = ROW_COUNT;
  RETURN v_many;
END;
$$;

-- =====================================================================
-- 4. Looking at it
-- =====================================================================

-- For the desk: { late, today, lent, loan_days, loan_limit, staff_days }. late and today are lines of
-- library_desk_rows(), lent is how many books with a day are out.
CREATE OR REPLACE FUNCTION public.get_library_desk(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM library_check(p_school_id, 'library.edit');
  RETURN (
    SELECT jsonb_build_object('loan_days', COALESCE(g.loan_days, 14), 'loan_limit', g.loan_limit, 'staff_days', g.staff_days,
      'late', library_desk_rows(p_school_id, 'late', library_today(), true), 'today', library_desk_rows(p_school_id, 'day', library_today(), false),
      'lent', (SELECT count(*) FROM library_loans WHERE school_id = p_school_id AND ended_on IS NULL AND due_on IS NOT NULL))
    FROM (SELECT 1) one LEFT JOIN library_settings g ON g.school_id = p_school_id
  );
END;
$$;

-- For the reports. p_show: 'late', 'lent' or 'staff', as in library_desk_rows().
CREATE OR REPLACE FUNCTION public.get_library_lent(p_school_id UUID, p_show TEXT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM library_check(p_school_id, 'library.see');
  IF COALESCE(p_show, '') NOT IN ('late', 'lent', 'staff') THEN RAISE EXCEPTION 'Choose which books'; END IF;
  RETURN library_desk_rows(p_school_id, p_show, library_today(), EXISTS (SELECT 1 FROM my_schools('library.edit') s WHERE s = p_school_id));
END;
$$;

-- One of the staff: the books they have, and those they had. lost: library_loss_rows().
CREATE OR REPLACE FUNCTION public.get_library_staff(p_school_id UUID, p_staff_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM library_check(p_school_id, 'library.see');
  RETURN (
    SELECT jsonb_build_object('id', f.id, 'name', library_staff_name(f.full_name), 'job', library_text(f.role), 'is_staff', true, 'loans', library_reader_loans(p_school_id, f.id), 'shares', '[]'::jsonb,
      'lost', COALESCE((SELECT jsonb_agg(r.line ORDER BY r.line ->> 'ended_on' DESC, r.line ->> 'title') FROM library_loss_rows(p_school_id, ARRAY[f.id], NULL) r), '[]'))
    FROM staff f WHERE f.id = p_staff_id AND f.school_id = p_school_id
  );
END;
$$;

-- What was read in some days: library books and reference books that were lent.
--   titles    [{ title_id, times, learners, staff }]: how often, to how many learners, and how often to staff
--   classes   [{ level_id, stream, learners, readers, times }]: the class of the day a book was lent.
--             learners: how many it has today, or null when there is no such class any more
--   readers   [{ student_id, name, adm_no, level_id, stream, times }]: the hundred who borrowed most
--   staff     { times, readers }
--   back, back_late   how many of them came back, and how many of those after their day
CREATE OR REPLACE FUNCTION public.get_library_reading(p_school_id UUID, p_from DATE, p_to DATE)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM library_check(p_school_id, 'library.see');
  RETURN (
    WITH lent AS MATERIALIZED (
      SELECT o.title_id, o.student_id, o.is_staff, COALESCE(o.level_id, '') AS level_id, COALESCE(btrim(o.stream), '') AS stream, o.due_on, o.ended_on, o.ended_how,
             COALESCE(o.student_id::text, o.staff_id::text, concat_ws(' ', o.reader_name, o.reader_no)) AS who
      FROM library_loans o JOIN library_titles t ON t.id = o.title_id WHERE o.school_id = p_school_id AND o.given_on BETWEEN p_from AND p_to AND t.kind IN ('library', 'reference')
    ),
    register AS MATERIALIZED (
      SELECT s.level_id, COALESCE(btrim(m.name), '') AS stream, count(*) AS learners FROM students s LEFT JOIN streams m ON m.id = s.stream_id WHERE s.school_id = p_school_id AND COALESCE(s.level_id, '') <> '' GROUP BY 1, 2
    ),
    classes AS (SELECT l.level_id, l.stream, count(*) AS times, count(DISTINCT l.who) AS readers FROM lent l WHERE NOT l.is_staff GROUP BY 1, 2)
    SELECT jsonb_build_object(
      'titles', COALESCE((SELECT jsonb_agg(to_jsonb(x)) FROM (
        SELECT l.title_id, count(*) AS times, count(DISTINCT l.who) FILTER (WHERE NOT l.is_staff) AS learners, count(*) FILTER (WHERE l.is_staff) AS staff FROM lent l GROUP BY 1) x), '[]'),
      'classes', COALESCE((SELECT jsonb_agg(jsonb_build_object('level_id', COALESCE(g.level_id, c.level_id), 'stream', NULLIF(COALESCE(g.stream, c.stream), ''), 'learners', g.learners, 'readers', COALESCE(c.readers, 0), 'times', COALESCE(c.times, 0))
          ORDER BY library_level_place(COALESCE(g.level_id, c.level_id)), COALESCE(g.level_id, c.level_id), COALESCE(g.stream, c.stream))
        FROM register g FULL JOIN classes c ON c.level_id = g.level_id AND c.stream = g.stream), '[]'),
      'readers', COALESCE((SELECT jsonb_agg(to_jsonb(x)) FROM (
        SELECT s.id AS student_id, library_reader_name(s.first_name, s.last_name) AS name, s.adm_no, s.level_id, m.name AS stream, n.times
        FROM (SELECT l.student_id, count(*) AS times FROM lent l WHERE l.student_id IS NOT NULL GROUP BY 1) n JOIN students s ON s.id = n.student_id LEFT JOIN streams m ON m.id = s.stream_id
        ORDER BY n.times DESC, lower(library_reader_name(s.first_name, s.last_name)), s.id LIMIT 100) x), '[]'),
      'staff', (SELECT jsonb_build_object('times', count(*), 'readers', count(DISTINCT l.who)) FROM lent l WHERE l.is_staff),
      'back', (SELECT count(*) FROM lent l WHERE l.ended_how IN ('returned', 'worn_out')), 'back_late', (SELECT count(*) FROM lent l WHERE l.ended_how IN ('returned', 'worn_out') AND l.ended_on > l.due_on))
  );
END;
$$;

-- =====================================================================
-- 5. Who may call what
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
