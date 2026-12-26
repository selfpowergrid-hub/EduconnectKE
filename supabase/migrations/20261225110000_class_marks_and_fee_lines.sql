-- The two longest lists of the app, each in one answer.
--
-- Supabase sends at most 1,000 rows for one request, and does not say when it
-- leaves some out. The app now gets the rest by itself (src/lib/everyRow.js).
-- For most lists that is enough. For two it takes too long, because the access
-- rules are worked out again for each row:
--
--   get_class_marks()   the marks of the learners in one class
--   get_fee_lines()     what was billed, paid and waived on the invoices of a
--                       year, already added up by votehead
--
-- These check once who asks, and then send everything.
--
-- No table changes and no access rule changes. Everybody gets what the access
-- rules give them, and no more:
--   - whoever may see every class gets everything;
--   - a teacher gets the marks of the subjects and classes given to them, and a
--     class teacher all the marks of their class;
--   - only finance staff and the auditor get fees;
--   - nobody gets anything about another school, and visitors who are not
--     signed in cannot call them at all.
--
-- Safe to run again. The app that is live now does not use any of it. The new app
-- also works without them, but its results and fee pages then take much longer to
-- open.
--
-- Run 20261225100000 first: it makes the index on marks that get_class_marks()
-- needs to be quick. And run 20261225130000 after it: that makes my_schools() and
-- my_classes(), which get_class_marks() asks.

-- =====================================================================
-- 1. The marks of one class
-- =====================================================================
-- "The class" is the learners who are in it today, with the marks they got in
-- any class before. Leave the year out to get every year (the trend on report
-- cards). The same rows as in the marks table, without id and created_at.

CREATE OR REPLACE FUNCTION public.get_class_marks(p_school_id UUID, p_level_id TEXT, p_year INT DEFAULT NULL)
RETURNS JSON
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_all   BOOLEAN := EXISTS (SELECT 1 FROM public.my_schools('academics.see') s WHERE s = p_school_id);
  v_marks JSON;
BEGIN
  IF NOT v_all AND NOT EXISTS (SELECT 1 FROM public.my_schools('academics.own') s WHERE s = p_school_id) THEN
    RAISE EXCEPTION 'Not authorized to read the marks of this school';
  END IF;

  -- Without a subject: they are the class teacher.
  WITH own AS MATERIALIZED (
    SELECT c.stream_id, c.subject_id FROM public.my_classes() c WHERE c.school_id = p_school_id AND c.level_id = p_level_id
  )
  SELECT json_agg(json_build_object(
           'student_id', m.student_id, 'exam_id', m.exam_id, 'subject_id', m.subject_id,
           'score', m.score, 'status', m.status,
           'term', m.term, 'year', m.year, 'level_id', m.level_id
         ) ORDER BY m.student_id, m.exam_id, m.subject_id)
  INTO v_marks
  FROM students s
  JOIN marks m ON m.student_id = s.id
  WHERE s.school_id = p_school_id AND s.level_id = p_level_id
    AND (p_year IS NULL OR m.year::int = p_year)
    AND (v_all OR EXISTS (
          SELECT 1 FROM own o
          WHERE (o.subject_id IS NULL OR o.subject_id = m.subject_id)
            AND (o.stream_id IS NULL OR o.stream_id = s.stream_id)
        ));

  RETURN COALESCE(v_marks, '[]'::json);
END;
$$;

REVOKE ALL ON FUNCTION public.get_class_marks(UUID, TEXT, INT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_class_marks(UUID, TEXT, INT) TO authenticated;

-- =====================================================================
-- 2. Billed, paid and waived, by votehead
-- =====================================================================
-- One row for each invoice of the year, cancelled ones too (see "status"), of
-- the whole school or of one learner. "billed", "cash" and "concessions" each
-- hold amounts by votehead, such as {"<votehead id>": 4500, "custom": 300}.
-- "custom" is a line without a votehead. Payments, discounts and bursaries that
-- were voided do not count.
-- feeLines() in src/lib/feeBalance.js adds up the same in the browser when the
-- database does not have this function: change one, change both.

CREATE OR REPLACE FUNCTION public.get_fee_lines(p_school_id UUID, p_year INT, p_student_id UUID DEFAULT NULL)
RETURNS JSON
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_lines JSON;
BEGIN
  IF NOT public.is_school_admin(p_school_id) AND NOT public.is_finance_reader(p_school_id) THEN
    RAISE EXCEPTION 'Not authorized to read the fees of this school';
  END IF;

  WITH invoice AS MATERIALIZED (
    SELECT i.id, i.student_id, i.term, i.status
    FROM fee_invoices i
    WHERE i.school_id = p_school_id AND i.year = p_year
      AND (p_student_id IS NULL OR i.student_id = p_student_id)
  ),
  -- All the lines under each other, to add them up in one go. Adding up three
  -- lists and then joining them can take longer than a request may last (8
  -- seconds), because Postgres does not know how long such lists are.
  line AS (
    SELECT i.*, 'billed' AS kind, t.votehead_id, t.amount
    FROM invoice i
    JOIN fee_invoice_items t ON t.invoice_id = i.id AND t.school_id = p_school_id
    UNION ALL
    SELECT i.*, CASE WHEN a.payment_id IS NOT NULL THEN 'cash' ELSE 'concession' END, t.votehead_id, a.amount
    FROM invoice i
    JOIN fee_payment_allocations a ON a.invoice_id = i.id AND a.school_id = p_school_id
    LEFT JOIN fee_invoice_items  t ON t.id = a.invoice_item_id
    LEFT JOIN fee_payments       p ON p.id = a.payment_id
    LEFT JOIN fee_adjustments    d ON d.id = a.adjustment_id
    LEFT JOIN fee_bursary_awards b ON b.id = a.bursary_id
    WHERE COALESCE(p.status, d.status, b.status) = 'active'
    UNION ALL
    SELECT i.*, 'none', NULL, 0 FROM invoice i -- an invoice without any line is in the list too
  ),
  added AS (
    SELECT l.id, l.student_id, l.term, l.status, l.kind,
           COALESCE(l.votehead_id::text, 'custom') AS votehead, sum(l.amount) AS amount
    FROM line l
    GROUP BY l.id, l.student_id, l.term, l.status, l.kind, l.votehead_id
  ),
  invoice_lines AS (
    SELECT a.id, a.student_id, a.term, a.status,
           json_object_agg(a.votehead, a.amount) FILTER (WHERE a.kind = 'billed')     AS billed,
           json_object_agg(a.votehead, a.amount) FILTER (WHERE a.kind = 'cash')       AS cash,
           json_object_agg(a.votehead, a.amount) FILTER (WHERE a.kind = 'concession') AS concessions
    FROM added a
    GROUP BY a.id, a.student_id, a.term, a.status
  )
  SELECT json_agg(json_build_object(
           'invoice_id', i.id, 'student_id', i.student_id, 'term', i.term, 'status', i.status,
           'billed',      COALESCE(i.billed,      '{}'::json),
           'cash',        COALESCE(i.cash,        '{}'::json),
           'concessions', COALESCE(i.concessions, '{}'::json)
         ) ORDER BY i.student_id, i.term, i.id)
  INTO v_lines
  FROM invoice_lines i;

  RETURN COALESCE(v_lines, '[]'::json);
END;
$$;

REVOKE ALL ON FUNCTION public.get_fee_lines(UUID, INT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_fee_lines(UUID, INT, UUID) TO authenticated;

-- PostgREST learns about new functions by itself; this only makes it sooner.
NOTIFY pgrst, 'reload schema';
