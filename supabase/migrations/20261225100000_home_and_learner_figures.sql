-- Figures for Home, the overviews and the learner page.
--
-- Supabase sends at most 1,000 rows for one request. A school of 600 learners
-- has more marks, registers and invoices than that, so a total added up in the
-- browser would quietly leave some of them out. These functions add up inside
-- the database and send back the totals only.
--
--   get_registers()      one day's registers, class by class
--   get_mark_lists()     which mark lists of a term have marks, and which do not
--   get_class_means()    the means of a year, by class, subject, term and exam
--   get_fee_position()   billed, paid and still owed, and what came in today
--
-- No table changes and no access rule changes. Each function checks who asks, as
-- the access rules on students and marks do:
--   - whoever may see every class gets everything;
--   - a teacher gets the classes and subjects given to them, and a class teacher
--     also the means of their class;
--   - only finance staff and the auditor get fees;
--   - nobody gets anything about another school, and visitors who are not
--     signed in cannot call them at all.
--
-- The first three ask my_schools() and my_classes(), which
-- 20261225130000_roles_and_departments.sql makes. Until that one has been run
-- they give an error. The app that is live now does not use any of it.
--
-- Safe to run again.

-- =====================================================================
-- 1. Registers of one day
-- =====================================================================
-- A class here is a grade and a stream, because that is how registers are
-- taken. "learners" minus present, late and absent = not marked.

CREATE OR REPLACE FUNCTION public.get_registers(p_school_id UUID, p_date DATE)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_all     BOOLEAN := EXISTS (SELECT 1 FROM public.my_schools('academics.see') s WHERE s = p_school_id);
  v_staff   UUID    := public.current_teacher_staff_id();
  v_classes JSONB;
BEGIN
  IF NOT v_all AND NOT EXISTS (SELECT 1 FROM public.my_schools('academics.own') s WHERE s = p_school_id) THEN
    RAISE EXCEPTION 'Not authorized to read the registers of this school';
  END IF;

  WITH own AS MATERIALIZED (
    SELECT DISTINCT c.level_id, c.stream_id FROM public.my_classes() c WHERE c.school_id = p_school_id
  ),
  counted AS (
    SELECT s.level_id, s.stream_id,
           count(*)                                         AS learners,
           count(*) FILTER (WHERE a.status = 'present')     AS present,
           count(*) FILTER (WHERE a.status = 'late')        AS late,
           count(*) FILTER (WHERE a.status = 'absent')      AS absent,
           min(a.created_at)                                AS taken_at
    FROM students s
    LEFT JOIN attendance_records a ON a.student_id = s.id AND a.att_date = p_date
    WHERE s.school_id = p_school_id
    GROUP BY s.level_id, s.stream_id
  ),
  -- The class teacher of the stream; if there is none, of the whole grade.
  led AS (
    SELECT c.*, (
      SELECT ct.staff_id FROM class_teachers ct
      WHERE ct.school_id = p_school_id AND ct.level_id = c.level_id
        AND (ct.stream_id = c.stream_id OR ct.stream_id IS NULL)
      ORDER BY (ct.stream_id IS NULL)
      LIMIT 1
    ) AS teacher_id
    FROM counted c
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'level_id',  l.level_id,
           'stream_id', l.stream_id,
           'stream',    st.name,
           'learners',  l.learners,
           'present',   l.present,
           'late',      l.late,
           'absent',    l.absent,
           'taken_at',  l.taken_at,
           'teacher',   t.full_name,
           'mine',      COALESCE(l.teacher_id = v_staff, false)
         ) ORDER BY l.level_id, st.name), '[]'::jsonb)
  INTO v_classes
  FROM led l
  LEFT JOIN streams st ON st.id = l.stream_id
  LEFT JOIN staff   t  ON t.id  = l.teacher_id
  WHERE v_all
     OR EXISTS (SELECT 1 FROM own o WHERE o.level_id = l.level_id AND (o.stream_id IS NULL OR o.stream_id = l.stream_id));

  RETURN jsonb_build_object(
    'date',    p_date,
    -- The last day before this one on which any class took a register. Lets the
    -- app tell "nobody has started today" from "this school keeps no registers".
    'last',    (SELECT max(a.att_date) FROM attendance_records a
                WHERE a.school_id = p_school_id AND a.att_date < p_date),
    'classes', v_classes
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_registers(UUID, DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_registers(UUID, DATE) TO authenticated;

-- =====================================================================
-- 2. Mark lists of one term
-- =====================================================================
-- A mark list is one subject of one exam for one class (grade and stream).
-- Only exams that have begun count, that is, exams with at least one mark this
-- year: the app does not know on which day an exam is written.
--
-- If the school has given out teaching for a grade, only what was given out
-- counts. If it has not, every subject of the grade does. An optional subject
-- counts only for a class that has marks in it this year: the app does not know
-- which classes take it.
--
-- A list either has marks or has none. The function does not say "half done",
-- because it cannot know which learners take an optional subject either.

CREATE OR REPLACE FUNCTION public.get_mark_lists(p_school_id UUID, p_year INT, p_term TEXT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
SET work_mem = '16MB'  -- the sorts of a large school stay in memory
AS $$
DECLARE
  v_all    BOOLEAN := EXISTS (SELECT 1 FROM public.my_schools('academics.see') s WHERE s = p_school_id);
  v_staff  UUID    := public.current_teacher_staff_id();
  v_result JSONB;
BEGIN
  IF NOT v_all AND NOT EXISTS (SELECT 1 FROM public.my_schools('academics.own') s WHERE s = p_school_id) THEN
    RAISE EXCEPTION 'Not authorized to read the mark lists of this school';
  END IF;

  WITH given AS (
    SELECT ta.level_id, ta.subject_id, ta.stream_id, ta.teacher_staff_id
    FROM teacher_assignments ta
    WHERE ta.school_id = p_school_id
  ),
  -- Every list with marks in it, in any term of the year. For a teacher only
  -- their own subjects: all teachers open Home at the same time in the morning.
  filled AS (
    SELECT e.id AS exam_id, m.subject_id, s.stream_id,
           count(*) AS marks,
           -- The time of the mark, or null where the marks table has no
           -- created_at column: the name is then found one level further out.
           max(CASE WHEN e.term = p_term THEN (
             SELECT (SELECT created_at FROM (SELECT m.*) AS mark)
             FROM (SELECT NULL::timestamptz AS created_at) AS no_time
           )::timestamptz END) AS entered_at
    FROM exams e
    JOIN marks m    ON m.exam_id = e.id AND m.term = e.term AND m.level_id = e.level_id AND m.year::int = p_year
    JOIN students s ON s.id = m.student_id AND s.school_id = p_school_id AND s.level_id = e.level_id
    WHERE e.school_id = p_school_id
      AND (m.score IS NOT NULL OR m.status IS NOT NULL)
      AND (v_all OR m.subject_id IN (SELECT g.subject_id FROM given g WHERE g.teacher_staff_id = v_staff))
    GROUP BY e.id, m.subject_id, s.stream_id
  ),
  -- An exam has begun when anybody has entered a mark in it.
  begun AS (
    SELECT e.id, e.name, e.level_id, e.display_order
    FROM exams e
    WHERE e.school_id = p_school_id AND e.term = p_term
      AND EXISTS (
        SELECT 1
        FROM marks m
        JOIN students s ON s.id = m.student_id AND s.school_id = p_school_id AND s.level_id = e.level_id
        WHERE m.exam_id = e.id AND m.term = e.term AND m.level_id = e.level_id AND m.year::int = p_year
          AND (m.score IS NOT NULL OR m.status IS NOT NULL)
      )
  ),
  class AS (
    SELECT DISTINCT s.level_id, s.stream_id FROM students s WHERE s.school_id = p_school_id
  ),
  list AS (
    SELECT b.id AS exam_id, b.name AS exam, b.level_id, b.display_order,
           sub.id AS subject_id, sub.name AS subject, c.stream_id, st.name AS stream,
           COALESCE(f.marks, 0) AS marks, f.entered_at
    FROM begun b
    JOIN subjects sub ON sub.school_id = p_school_id AND sub.level_category = b.level_id
    JOIN class c      ON c.level_id = b.level_id
    LEFT JOIN streams st ON st.id = c.stream_id
    LEFT JOIN filled f   ON f.exam_id = b.id AND f.subject_id = sub.id AND f.stream_id IS NOT DISTINCT FROM c.stream_id
    WHERE (
        EXISTS (
          SELECT 1 FROM given g
          WHERE g.level_id = b.level_id AND g.subject_id = sub.id
            AND (g.stream_id IS NULL OR g.stream_id = c.stream_id)
            AND (v_all OR g.teacher_staff_id = v_staff)
        )
        OR (v_all AND NOT EXISTS (SELECT 1 FROM given g WHERE g.level_id = b.level_id))
      )
      AND (
        COALESCE(to_jsonb(sub) ->> 'type', '') NOT IN ('Optional', 'Elective')
        OR EXISTS (SELECT 1 FROM filled o WHERE o.subject_id = sub.id AND o.stream_id IS NOT DISTINCT FROM c.stream_id)
      )
  )
  SELECT jsonb_build_object(
    'exams', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
               'id', x.exam_id, 'name', x.exam, 'level_id', x.level_id,
               'lists', x.lists, 'with_marks', x.with_marks
             ) ORDER BY x.level_id, x.display_order, x.exam)
      FROM (
        SELECT exam_id, exam, level_id, display_order,
               count(*) AS lists, count(*) FILTER (WHERE marks > 0) AS with_marks
        FROM list GROUP BY exam_id, exam, level_id, display_order
      ) x
    ), '[]'::jsonb),
    'missing', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
               'exam_id', x.exam_id, 'exam', x.exam, 'level_id', x.level_id,
               'subject_id', x.subject_id, 'subject', x.subject,
               'stream_id', x.stream_id, 'stream', x.stream, 'teacher', x.teacher
             ) ORDER BY x.level_id, x.display_order, x.exam, x.subject, x.stream)
      FROM (
        SELECT l.*, (
          SELECT string_agg(DISTINCT t.full_name, ', ')
          FROM given g JOIN staff t ON t.id = g.teacher_staff_id
          WHERE g.level_id = l.level_id AND g.subject_id = l.subject_id
            AND (g.stream_id IS NULL OR g.stream_id = l.stream_id)
        ) AS teacher
        FROM list l
        WHERE l.marks = 0
        ORDER BY l.level_id, l.display_order, l.exam, l.subject, l.stream
        LIMIT 300
      ) x
    ), '[]'::jsonb),
    'recent', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
               'exam_id', x.exam_id, 'exam', x.exam, 'level_id', x.level_id,
               'subject_id', x.subject_id, 'subject', x.subject,
               'stream_id', x.stream_id, 'stream', x.stream, 'marks', x.marks, 'at', x.entered_at
             ) ORDER BY x.entered_at DESC, x.level_id, x.subject, x.stream, x.display_order, x.exam)
      FROM (
        SELECT * FROM list
        WHERE marks > 0 AND entered_at IS NOT NULL
        ORDER BY entered_at DESC, level_id, subject, stream, display_order, exam
        LIMIT 10
      ) x
    ), '[]'::jsonb)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_mark_lists(UUID, INT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_mark_lists(UUID, INT, TEXT) TO authenticated;

-- =====================================================================
-- 3. Means of one year
-- =====================================================================
-- The same calculation as on the Analysis page (src/lib/results.js):
--   - a subject's score for a term is the sum, over the exams of the term, of
--     mark / marks out of x weight; an exam without a mark adds nothing;
--   - a learner's mean is the mean of the subjects that count under the
--     school's counting rules (aggregation_policies, src/lib/aggregation.js);
--   - a class mean is the mean of the learners' means. Learners below the
--     minimum number of subjects are left out;
--   - a subject mean is the mean of everyone who has a score in it.
-- Each row is for a whole term (exam_id null) or for one exam on its own.
--
-- Whoever may see every class gets the classes, and with p_level_id also the
-- subjects of that class. A teacher gets only the subjects and streams given to
-- them, and for a class that is theirs as class teacher the class and all its
-- subjects. Those are the means of the whole grade, the same as everyone sees.

CREATE OR REPLACE FUNCTION public.get_class_means(p_school_id UUID, p_year INT, p_level_id TEXT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
SET work_mem = '16MB'      -- the sorts of a large school stay in memory
-- When Postgres expects few marks, it compares every mark with every subject,
-- which takes much longer. Without that way of joining it takes this for a huge
-- question, and would spend time on compiling it first (jit).
SET enable_nestloop = off
SET jit = off
AS $$
DECLARE
  v_all    BOOLEAN := EXISTS (SELECT 1 FROM public.my_schools('academics.see') s WHERE s = p_school_id);
  v_result JSONB;
BEGIN
  IF NOT v_all AND NOT EXISTS (SELECT 1 FROM public.my_schools('academics.own') s WHERE s = p_school_id) THEN
    RAISE EXCEPTION 'Not authorized to read the results of this school';
  END IF;

  -- A school of 1,500 learners has 150,000 marks a year, and each of them goes
  -- through several sorts. So what is the same for every mark of an exam is
  -- worked out once, and long texts and ids become numbers: a "part" is one exam
  -- (1, 2, 3 ...) or a whole term of a class (-1, -2, -3 ...).
  WITH given AS MATERIALIZED (
    SELECT c.level_id, c.subject_id, c.stream_id
    FROM public.my_classes() c WHERE c.school_id = p_school_id AND c.subject_id IS NOT NULL
  ),
  led AS MATERIALIZED (
    SELECT DISTINCT c.level_id FROM public.my_classes() c WHERE c.school_id = p_school_id AND c.subject_id IS NULL
  ),
  exam AS MATERIALIZED (
    SELECT e.id, e.level_id, e.term,
           row_number() OVER (ORDER BY e.display_order, e.id)::int AS part,
           -dense_rank() OVER (ORDER BY e.level_id, e.term)::int   AS whole,
           COALESCE(NULLIF(e.total_marks, 0), 100) AS out_of,
           -- The weight may be stored as a number or as text such as "30%".
           COALESCE(NULLIF(regexp_replace(e.weight::text, '[^0-9.]', '', 'g'), ''), '0')::float8 / 100 AS share
    FROM exams e
    WHERE e.school_id = p_school_id
      AND (p_level_id IS NULL OR e.level_id = p_level_id)
      AND (v_all OR e.level_id IN (SELECT g.level_id FROM given g) OR e.level_id IN (SELECT l.level_id FROM led l))
  ),
  part AS (
    SELECT part, level_id, term, id AS exam_id FROM exam
    UNION ALL
    SELECT whole, level_id, term, NULL FROM exam GROUP BY whole, level_id, term
  ),
  subject AS MATERIALIZED (
    SELECT sub.id, sub.level_category AS level_id, COALESCE(NULLIF(sub.subject_group, 0), 1) AS grp,
           row_number() OVER (ORDER BY sub.id)::int AS no
    FROM subjects sub
    WHERE sub.school_id = p_school_id
      AND (v_all OR sub.level_category IN (SELECT l.level_id FROM led l)
           OR EXISTS (SELECT 1 FROM given g WHERE g.level_id = sub.level_category AND g.subject_id = sub.id))
  ),
  learner AS MATERIALIZED (
    SELECT s.id, s.level_id, s.stream_id, row_number() OVER ()::int AS no
    FROM students s WHERE s.school_id = p_school_id
  ),
  scored AS MATERIALIZED (
    SELECT s.no AS learner, e.part, e.whole, sub.no AS subject, sub.grp, e.share,
           m.score::float8 / e.out_of * 100 AS percent
    FROM marks m
    JOIN exam e      ON e.id = m.exam_id AND e.term = m.term AND e.level_id = m.level_id
    JOIN learner s   ON s.id = m.student_id AND s.level_id = e.level_id
    JOIN subject sub ON sub.id = m.subject_id AND sub.level_id = e.level_id
    WHERE m.exam_id = ANY (ARRAY(SELECT x.id FROM exam x)) AND m.year::int = p_year
      AND m.score IS NOT NULL
      AND (v_all OR e.level_id IN (SELECT l.level_id FROM led l) OR EXISTS (
            SELECT 1 FROM given g
            WHERE g.level_id = e.level_id AND g.subject_id = sub.id
              AND (g.stream_id IS NULL OR g.stream_id = s.stream_id)
          ))
  ),
  score AS MATERIALIZED (
    SELECT learner, part, subject, grp, percent AS score FROM scored
    UNION ALL
    SELECT learner, whole, subject, grp, sum(percent * share ORDER BY part)
    FROM scored GROUP BY learner, whole, subject, grp
  ),
  subject_means AS (
    SELECT part, subject, count(*) AS learners, avg(score) AS mean
    FROM score GROUP BY part, subject
  ),
  -- Counting rules, one row per grade that has them.
  policy AS (
    SELECT p.level_category AS level_id,
           COALESCE(p.min_subjects, 0) AS min_subjects,
           (p.count_all IS NOT DISTINCT FROM false
            AND jsonb_typeof(p.rules) = 'array' AND jsonb_array_length(p.rules) > 0) AS has_rules,
           COALESCE((
             SELECT COALESCE(substring(r.rule ->> 'take' FROM '^\d+')::int, 0)
             FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p.rules) = 'array' THEN p.rules ELSE '[]'::jsonb END)
                  WITH ORDINALITY AS r(rule, n)
             WHERE r.rule ->> 'remaining' = 'true'
             ORDER BY r.n LIMIT 1
           ), 0) AS take_rest
    FROM aggregation_policies p
    WHERE p.school_id = p_school_id
  ),
  -- How many subjects count from each subject group ("all" = no limit).
  group_rule AS (
    SELECT p.level_category AS level_id, (r.rule ->> 'group')::int AS grp,
           sum(CASE WHEN r.rule ->> 'take' = 'all' THEN 1000
                    ELSE COALESCE(substring(r.rule ->> 'take' FROM '^\d+')::int, 0) END) AS take
    FROM aggregation_policies p
    CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(p.rules) = 'array' THEN p.rules ELSE '[]'::jsonb END) AS r(rule)
    WHERE p.school_id = p_school_id
      AND r.rule ->> 'remaining' IS DISTINCT FROM 'true'
      AND r.rule ->> 'group' ~ '^\d+$'
    GROUP BY p.level_category, (r.rule ->> 'group')::int
  ),
  in_group AS (
    SELECT x.learner, x.part, x.subject, x.score,
           COALESCE(p.min_subjects, 0) AS min_subjects, COALESCE(p.take_rest, 0) AS take_rest,
           (NOT COALESCE(p.has_rules, false)
            OR row_number() OVER (PARTITION BY x.learner, x.part, x.grp ORDER BY x.score DESC, x.subject)
               <= COALESCE(g.take, 0)) AS counts
    FROM score x
    JOIN part t            ON t.part = x.part
    LEFT JOIN policy p     ON p.level_id = t.level_id
    LEFT JOIN group_rule g ON g.level_id = t.level_id AND g.grp = x.grp
    WHERE v_all OR t.level_id IN (SELECT l.level_id FROM led l)
  ),
  chosen AS (
    SELECT i.learner, i.part, i.score, i.min_subjects,
           i.counts OR row_number() OVER (PARTITION BY i.learner, i.part, i.counts ORDER BY i.score DESC, i.subject)
                       <= i.take_rest AS counted
    FROM in_group i
  ),
  learner_mean AS (
    SELECT learner, part, COALESCE(avg(score) FILTER (WHERE counted), 0) AS mean
    FROM chosen
    GROUP BY learner, part, min_subjects
    HAVING min_subjects <= 0 OR count(*) >= min_subjects
  )
  SELECT jsonb_build_object(
    'classes', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('level_id', t.level_id, 'term', t.term, 'exam_id', t.exam_id, 'learners', c.learners, 'mean', c.mean)
             ORDER BY t.level_id, t.term, t.exam_id)
      FROM (SELECT part, count(*) AS learners, avg(mean) AS mean FROM learner_mean GROUP BY part) c
      JOIN part t ON t.part = c.part
    ), '[]'::jsonb),
    'subjects', CASE WHEN p_level_id IS NULL AND v_all THEN '[]'::jsonb ELSE COALESCE((
      SELECT jsonb_agg(jsonb_build_object('level_id', t.level_id, 'subject_id', sub.id, 'term', t.term, 'exam_id', t.exam_id, 'learners', s.learners, 'mean', s.mean)
             ORDER BY t.level_id, t.term, t.exam_id, sub.id)
      FROM subject_means s
      JOIN part t      ON t.part = s.part
      JOIN subject sub ON sub.no = s.subject
    ), '[]'::jsonb) END
  ) INTO v_result;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_class_means(UUID, INT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_class_means(UUID, INT, TEXT) TO authenticated;

-- =====================================================================
-- 4. Fees: where the school stands
-- =====================================================================
-- Counts invoices that were not cancelled, and what settled them: payments,
-- discounts and bursaries that were not voided. Leave year and term out to get
-- the ones chosen in Finance settings, or else today's.

CREATE OR REPLACE FUNCTION public.get_fee_position(
  p_school_id UUID,
  p_today     DATE,
  p_year      INT DEFAULT NULL,
  p_term      INT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_year   INT;
  v_term   INT;
  v_result JSONB;
BEGIN
  IF NOT public.is_school_admin(p_school_id) AND NOT public.is_finance_reader(p_school_id) THEN
    RAISE EXCEPTION 'Not authorized to read the fees of this school';
  END IF;

  SELECT working_year, current_term INTO v_year, v_term FROM fee_settings WHERE school_id = p_school_id;
  v_year := COALESCE(p_year, v_year, extract(year FROM p_today)::int);
  v_term := COALESCE(p_term, v_term, CASE WHEN extract(month FROM p_today) <= 4 THEN 1
                                          WHEN extract(month FROM p_today) <= 8 THEN 2 ELSE 3 END);

  WITH bill AS (
    SELECT i.id, i.student_id, i.term, i.total
    FROM fee_invoices i
    WHERE i.school_id = p_school_id AND i.year = v_year AND i.status <> 'cancelled'
  ),
  paid AS (
    SELECT a.invoice_id, sum(a.amount) AS amount
    FROM bill b
    JOIN fee_payment_allocations a ON a.invoice_id = b.id
    LEFT JOIN fee_payments       p ON p.id = a.payment_id
    LEFT JOIN fee_adjustments    d ON d.id = a.adjustment_id
    LEFT JOIN fee_bursary_awards w ON w.id = a.bursary_id
    WHERE COALESCE(p.status, d.status, w.status) = 'active'
    GROUP BY a.invoice_id
  ),
  owing AS (
    SELECT b.student_id,
           sum(b.total - COALESCE(p.amount, 0))                                    AS owed,
           COALESCE(sum(b.total - COALESCE(p.amount, 0)) FILTER (WHERE b.term < v_term), 0) AS owed_before
    FROM bill b LEFT JOIN paid p ON p.invoice_id = b.id
    GROUP BY b.student_id
  ),
  came_in AS (
    SELECT count(*) AS receipts, COALESCE(sum(f.amount), 0) AS amount
    FROM fee_payments f
    WHERE f.school_id = p_school_id AND f.status = 'active'
      AND f.paid_at >= (p_today::timestamp AT TIME ZONE 'Africa/Nairobi')
      AND f.paid_at <  ((p_today + 1)::timestamp AT TIME ZONE 'Africa/Nairobi')
  )
  SELECT jsonb_build_object(
    'year', v_year,
    'term', v_term,
    -- false for a school that works from fee balances and has never invoiced
    'invoices_used', EXISTS (SELECT 1 FROM fee_invoices i WHERE i.school_id = p_school_id AND i.status <> 'cancelled'),
    'term_invoices', (SELECT count(*) FROM bill b WHERE b.term = v_term),
    'term_billed',   (SELECT COALESCE(sum(b.total), 0) FROM bill b WHERE b.term = v_term),
    'term_settled',  (SELECT COALESCE(sum(p.amount), 0) FROM bill b JOIN paid p ON p.invoice_id = b.id WHERE b.term = v_term),
    'owed',          (SELECT COALESCE(sum(o.owed), 0) FROM owing o),
    'owing',         (SELECT count(*) FROM owing o WHERE o.owed > 0.005),
    'owed_before',   (SELECT COALESCE(sum(o.owed_before), 0) FROM owing o),
    'owing_before',  (SELECT count(*) FROM owing o WHERE o.owed_before > 0.005),
    'today_receipts', (SELECT c.receipts FROM came_in c),
    'today_amount',   (SELECT c.amount FROM came_in c)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_fee_position(UUID, DATE, INT, INT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_fee_position(UUID, DATE, INT, INT) TO authenticated;

-- =====================================================================
-- 5. One learner's marks
-- =====================================================================
-- The learner page asks for the marks of one learner. Without this the
-- database would look through every mark of every school to find them.

CREATE INDEX IF NOT EXISTS marks_student_idx ON marks (student_id);
