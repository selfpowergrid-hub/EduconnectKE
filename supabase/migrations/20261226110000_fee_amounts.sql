-- One calculation of what a learner is billed, for the whole database.
--
-- Until now the database worked it out by itself in two places, and in another way
-- than the app (src/lib/feeSums.js). It did not know a fee category that was given
-- for some terms of a year, a balance from before, or money paid ahead. So parents
-- could see another balance than the school, and an invoice could be made for
-- another amount.
--
--   fee_amounts()              new: what each learner is billed, by term and votehead.
--                              Only for the functions below. Nobody can call it
--   generate_invoices()        uses it. A balance from before is on the invoice, as a
--                              line of its own, once. For a large school it stops in time,
--                              and says that there is more to do
--   get_student_fee_summary()  uses it (the parent portal). It also counts charges
--                              that were added to an invoice, and money paid ahead
--   cancel_fee_invoice()       money that was paid on the invoice moves to the other
--                              invoices of the learner, or waits for the next one. With
--                              a discount on it, the invoice cannot be cancelled
--   add_invoice_item()         money that was waiting is used for the new charge, and
--                              the invoice is no longer marked as paid when it is not
--   get_fee_position()         Home: money paid ahead lowers what is still owed
--   get_fee_overview()         new: the figures of the Finance overview
--
-- One column is added: student_opening_balances.term, the term of the invoice that a
-- balance from before is on. It is empty until then.
--
-- At the end, money that is tied to invoices that were cancelled before is moved in the
-- same way. Payments and receipts stay as they are.
--
-- Who may do what stays the same. Safe to run again. Run it after 20261225130000. The
-- app that is live now also works with it.

ALTER TABLE student_opening_balances ADD COLUMN IF NOT EXISTS term INT CHECK (term IN (1, 2, 3));

-- To find the charges that were added by hand among all the lines of a school.
CREATE INDEX IF NOT EXISTS fee_invoice_items_custom_idx ON fee_invoice_items (school_id, invoice_id) WHERE votehead_id IS NULL;

-- =====================================================================
-- 1. What each learner is billed
-- =====================================================================
-- The same as feeBalances() in src/lib/feeSums.js: change one, change both.
--   - The published fees of the class, for the voteheads that are in use and meant for
--     them (boarders, day scholars). An amount for their category goes before the one
--     for everybody.
--   - Their category, for each term: the one given for that term of the year, else the
--     one on the register, else "Boarder" for a boarder.
--   - Own amounts of the learner replace those of the class.
--   - A balance from before is in the term of the invoice it is on, else in the working
--     term. With mode "replace" it is all that they are billed.
-- "opening" is the part of a balance from before. Rows without an amount are left out.

CREATE OR REPLACE FUNCTION public.fee_amounts(p_school_id UUID, p_year INT, p_student_id UUID DEFAULT NULL)
RETURNS TABLE (student_id UUID, term INT, votehead_id UUID, fee NUMERIC, opening NUMERIC)
LANGUAGE sql
STABLE
ROWS 10000 -- about what a school has. Without it Postgres plans for a short list
SECURITY DEFINER
SET search_path = public
AS $$
  WITH boarders AS (
    SELECT c.id FROM fee_categories c
    WHERE c.school_id = p_school_id AND c.kind = 'boarder' ORDER BY c.created_at, c.id LIMIT 1
  ),
  learner AS MATERIALIZED (
    SELECT s.id, s.level_id, s.fee_category_id,
           COALESCE(s.boarding_status, CASE WHEN s.dorm_id IS NOT NULL THEN 'boarder' END, 'day') = 'boarder' AS is_boarder
    FROM students s
    WHERE s.school_id = p_school_id AND (p_student_id IS NULL OR s.id = p_student_id)
  ),
  given AS MATERIALIZED (
    SELECT DISTINCT ON (g.student_id, t.term) g.student_id, t.term, g.category_id
    FROM student_fee_categories g
    CROSS JOIN LATERAL (VALUES (1, g.t1), (2, g.t2), (3, g.t3)) AS t (term, counts)
    WHERE g.school_id = p_school_id AND g.year = p_year AND t.counts
      AND (p_student_id IS NULL OR g.student_id = p_student_id)
    ORDER BY g.student_id, t.term, g.created_at, g.id
  ),
  balance AS MATERIALIZED (
    SELECT o.student_id, o.votehead_id, o.amount, o.mode,
           COALESCE(o.term, (SELECT f.current_term FROM fee_settings f WHERE f.school_id = p_school_id), 1) AS term
    FROM student_opening_balances o
    WHERE o.school_id = p_school_id AND o.year = p_year
      AND (p_student_id IS NULL OR o.student_id = p_student_id)
  ),
  own AS MATERIALIZED (
    SELECT c.student_id, c.votehead_id, c.t1, c.t2, c.t3
    FROM student_votehead_charges c
    WHERE c.school_id = p_school_id AND c.year = p_year
      AND (p_student_id IS NULL OR c.student_id = p_student_id)
  ),
  price AS MATERIALIZED (
    SELECT p.fee_level, p.category_id, p.votehead_id, v.applies_to, t.term, t.amount
    FROM fee_structures p
    JOIN voteheads v ON v.id = p.votehead_id AND v.is_active
    CROSS JOIN LATERAL (VALUES (1, p.t1), (2, p.t2), (3, p.t3)) AS t (term, amount)
    WHERE p.school_id = p_school_id AND p.year = p_year AND p.status = 'published'
  ),
  of_class AS (
    SELECT DISTINCT ON (l.id, p.term, p.votehead_id) l.id AS student_id, p.term, p.votehead_id, p.amount
    FROM learner l
    JOIN price p ON p.fee_level = l.level_id
    LEFT JOIN given g ON g.student_id = l.id AND g.term = p.term
    WHERE (p.category_id IS NULL
           OR p.category_id = COALESCE(g.category_id, l.fee_category_id, CASE WHEN l.is_boarder THEN (SELECT b.id FROM boarders b) END))
      AND (COALESCE(p.applies_to, 'all') = 'all'
           OR (p.applies_to = 'boarders' AND l.is_boarder)
           OR (p.applies_to = 'day' AND NOT l.is_boarder))
    ORDER BY l.id, p.term, p.votehead_id, (p.category_id IS NOT NULL) DESC
  ),
  billed AS (
    SELECT c.student_id, c.term, c.votehead_id, c.amount AS fee, 0::numeric AS opening
    FROM of_class c
    WHERE NOT EXISTS (SELECT 1 FROM own o WHERE o.student_id = c.student_id AND o.votehead_id = c.votehead_id)
      AND NOT EXISTS (SELECT 1 FROM balance b WHERE b.student_id = c.student_id AND b.mode = 'replace')
    UNION ALL
    SELECT o.student_id, t.term, o.votehead_id, t.amount, 0
    FROM own o
    JOIN learner l   ON l.id = o.student_id
    JOIN voteheads v ON v.id = o.votehead_id AND v.is_active
    CROSS JOIN LATERAL (VALUES (1, o.t1), (2, o.t2), (3, o.t3)) AS t (term, amount)
    WHERE NOT EXISTS (SELECT 1 FROM balance b WHERE b.student_id = o.student_id AND b.mode = 'replace')
    UNION ALL
    SELECT b.student_id, b.term, b.votehead_id, 0, b.amount
    FROM balance b
    JOIN learner l   ON l.id = b.student_id
    JOIN voteheads v ON v.id = b.votehead_id AND v.is_active
  )
  SELECT b.student_id, b.term, b.votehead_id, sum(b.fee), sum(b.opening)
  FROM billed b
  GROUP BY b.student_id, b.term, b.votehead_id
  HAVING sum(b.fee) <> 0 OR sum(b.opening) <> 0;
$$;

-- It does not ask who calls it, so only the functions of the database may.
REVOKE ALL ON FUNCTION public.fee_amounts(UUID, INT, UUID) FROM PUBLIC, anon, authenticated, service_role;

-- =====================================================================
-- 2. Making invoices
-- =====================================================================
-- Supabase stops a request after 8 seconds, and then nothing of it is saved. A large
-- school takes longer than that. So after 4 seconds this stops by itself, keeps what is
-- made, and answers "more": the app asks again until there is no more. Who has an invoice
-- is left out, so nobody gets two.

CREATE OR REPLACE FUNCTION public.generate_invoices(
  p_school_id  UUID,
  p_year       INT,
  p_term       INT,
  p_fee_level  TEXT DEFAULT NULL,
  p_level_id   TEXT DEFAULT NULL,
  p_stream_id  UUID DEFAULT NULL,
  p_student_id UUID DEFAULT NULL,
  p_due_date   DATE DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_student           RECORD;
  v_invoice_id        UUID;
  v_invoice_no        TEXT;
  v_created           INT := 0;
  v_skipped_existing  INT := 0;
  v_skipped_no_items  INT := 0;
  v_amount_total      NUMERIC(14,2) := 0;
  v_credit_applied    NUMERIC(14,2) := 0;
  v_more              BOOLEAN := false;
BEGIN
  IF p_term NOT IN (1, 2, 3) THEN
    RAISE EXCEPTION 'Term must be 1, 2 or 3';
  END IF;

  IF NOT public.is_school_admin(p_school_id)
     AND NOT public.is_finance_staff(p_school_id) THEN
    RAISE EXCEPTION 'Not authorized to generate invoices for this school';
  END IF;

  FOR v_student IN
    WITH line AS MATERIALIZED (
      SELECT a.student_id, v.id AS votehead_id, v.priority, v.display_order, part.place, part.amount,
             CASE part.place WHEN 1 THEN v.description || ' (balance from before)' ELSE v.description END AS description
      FROM public.fee_amounts(p_school_id, p_year, p_student_id) a
      JOIN voteheads v ON v.id = a.votehead_id
      CROSS JOIN LATERAL (VALUES (1, a.opening), (2, a.fee)) AS part (place, amount)
      WHERE a.term = p_term AND part.amount > 0
    ),
    bill AS MATERIALIZED (
      SELECT l.student_id, sum(round(l.amount, 2)) AS total, bool_or(l.place = 1) AS has_opening,
             jsonb_agg(jsonb_build_object('votehead_id', l.votehead_id, 'description', l.description, 'amount', round(l.amount, 2))
                       ORDER BY l.priority, l.display_order, l.votehead_id, l.place) AS lines
      FROM line l GROUP BY l.student_id
    )
    SELECT s.id, s.level_id, b.total, b.has_opening, b.lines,
           EXISTS (SELECT 1 FROM fee_invoices i
                   WHERE i.student_id = s.id AND i.year = p_year AND i.term = p_term AND i.status <> 'cancelled') AS has_invoice,
           (EXISTS (SELECT 1 FROM fee_payments p
                    WHERE p.student_id = s.id AND p.status = 'active'
                      AND p.amount > (SELECT COALESCE(sum(a.amount), 0) FROM fee_payment_allocations a WHERE a.payment_id = p.id))
            OR EXISTS (SELECT 1 FROM fee_bursary_awards w
                       WHERE w.student_id = s.id AND w.status = 'active'
                         AND w.amount > (SELECT COALESCE(sum(a.amount), 0) FROM fee_payment_allocations a WHERE a.bursary_id = w.id))) AS has_money
    FROM students s
    LEFT JOIN bill b ON b.student_id = s.id
    WHERE s.school_id = p_school_id
      AND (p_student_id IS NULL OR s.id = p_student_id)
      AND (p_level_id  IS NULL OR s.level_id = p_level_id)
      AND (p_stream_id IS NULL OR s.stream_id = p_stream_id)
      AND (p_fee_level IS NULL OR public.fee_level_for_grade(s.level_id) = p_fee_level)
    ORDER BY s.adm_no
  LOOP
    IF v_created > 0 AND clock_timestamp() > statement_timestamp() + interval '4 seconds' THEN
      v_more := true;
      EXIT;
    END IF;
    IF v_student.has_invoice THEN
      v_skipped_existing := v_skipped_existing + 1;
      CONTINUE;
    END IF;
    IF COALESCE(v_student.total, 0) <= 0 THEN
      v_skipped_no_items := v_skipped_no_items + 1;
      CONTINUE;
    END IF;

    v_invoice_no := format('INV-%s-T%s-%s', p_year, p_term, lpad(public.next_fee_doc_no(p_school_id, 'INV', p_year)::text, 6, '0'));

    INSERT INTO fee_invoices (school_id, student_id, invoice_no, year, term,
                              fee_level, due_date, status, total, created_by)
    VALUES (p_school_id, v_student.id, v_invoice_no, p_year, p_term,
            v_student.level_id, p_due_date, 'issued', v_student.total, auth.uid())
    RETURNING id INTO v_invoice_id;

    -- clock_timestamp(): the lines are shown in the order in which they were made.
    INSERT INTO fee_invoice_items (school_id, invoice_id, votehead_id, description, amount, created_at)
    SELECT p_school_id, v_invoice_id, (l.line->>'votehead_id')::uuid, l.line->>'description', (l.line->>'amount')::numeric, clock_timestamp()
    FROM jsonb_array_elements(v_student.lines) WITH ORDINALITY AS l (line, place)
    ORDER BY l.place;

    -- From now on it stays in this term, whatever the working term is. Otherwise it would
    -- be on the invoice of the next term again.
    IF v_student.has_opening THEN
      UPDATE student_opening_balances SET term = p_term
      WHERE student_id = v_student.id AND year = p_year AND term IS NULL;
    END IF;

    -- Most learners have no money waiting, and to look at all their invoices takes time.
    IF v_student.has_money THEN
      v_credit_applied := v_credit_applied + public.allocate_student_payments(v_student.id);
    END IF;
    v_created := v_created + 1;
    v_amount_total := v_amount_total + v_student.total;
  END LOOP;

  RETURN jsonb_build_object(
    'created',              v_created,
    'skipped_existing',     v_skipped_existing,
    'skipped_no_structure', v_skipped_no_items,
    'total_billed',         v_amount_total,
    'credit_applied',       v_credit_applied,
    'more',                 v_more
  );
END;
$$;

REVOKE ALL ON FUNCTION public.generate_invoices(UUID, INT, INT, TEXT, TEXT, UUID, UUID, DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.generate_invoices(UUID, INT, INT, TEXT, TEXT, UUID, UUID, DATE) TO authenticated;

-- =====================================================================
-- 3. Cancelling an invoice
-- =====================================================================
-- A payment is money the learner has given: it stays, with its receipt, and only its tie
-- to this invoice goes. A discount was given on this invoice, so it cannot move.

CREATE OR REPLACE FUNCTION public.cancel_fee_invoice(p_invoice_id UUID, p_reason TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_invoice   RECORD;
  v_discount  NUMERIC(14,2);
  v_moved     NUMERIC(14,2);
BEGIN
  IF p_reason IS NULL OR length(trim(p_reason)) < 3 THEN
    RAISE EXCEPTION 'A cancellation reason is required';
  END IF;

  SELECT i.id, i.school_id, i.student_id, i.year, i.term, i.status INTO v_invoice
  FROM fee_invoices i WHERE i.id = p_invoice_id FOR UPDATE;
  IF v_invoice.id IS NULL THEN RAISE EXCEPTION 'Invoice not found'; END IF;

  IF NOT public.is_school_admin(v_invoice.school_id)
     AND NOT public.is_finance_staff(v_invoice.school_id) THEN
    RAISE EXCEPTION 'Not authorized to cancel invoices for this school';
  END IF;
  IF v_invoice.status = 'cancelled' THEN
    RAISE EXCEPTION 'Invoice is already cancelled';
  END IF;

  SELECT sum(d.amount) INTO v_discount FROM fee_adjustments d WHERE d.invoice_id = p_invoice_id AND d.status = 'active';
  IF v_discount > 0 THEN
    RAISE EXCEPTION 'KES % is taken off on this invoice. Void that discount first, then cancel the invoice.', to_char(v_discount, 'FM999,999,999,990.00');
  END IF;

  WITH freed AS (
    DELETE FROM fee_payment_allocations a
    WHERE a.invoice_id = p_invoice_id
      AND (EXISTS (SELECT 1 FROM fee_payments p WHERE p.id = a.payment_id AND p.status = 'active')
           OR EXISTS (SELECT 1 FROM fee_bursary_awards b WHERE b.id = a.bursary_id AND b.status = 'active'))
    RETURNING a.amount
  )
  SELECT COALESCE(sum(f.amount), 0) INTO v_moved FROM freed f;

  UPDATE fee_invoices
  SET status = 'cancelled',
      cancel_reason = trim(p_reason),
      cancelled_at = now(),
      cancelled_by = auth.uid()
  WHERE id = p_invoice_id;

  -- A balance from before goes on the next invoice.
  UPDATE student_opening_balances SET term = NULL
  WHERE student_id = v_invoice.student_id AND year = v_invoice.year AND term = v_invoice.term;

  PERFORM public.allocate_student_payments(v_invoice.student_id);

  RETURN jsonb_build_object('ok', true, 'moved', v_moved);
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_fee_invoice(UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_fee_invoice(UUID, TEXT) TO authenticated;

-- =====================================================================
-- 4. Adding a charge to an invoice
-- =====================================================================

CREATE OR REPLACE FUNCTION public.add_invoice_item(
  p_invoice_id  UUID,
  p_description TEXT,
  p_amount      NUMERIC
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_invoice RECORD;
BEGIN
  IF p_description IS NULL OR length(trim(p_description)) = 0 THEN
    RAISE EXCEPTION 'A description is required';
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Amount must be greater than zero';
  END IF;

  SELECT i.id, i.school_id, i.student_id, i.status INTO v_invoice
  FROM fee_invoices i WHERE i.id = p_invoice_id FOR UPDATE;
  IF v_invoice.id IS NULL THEN RAISE EXCEPTION 'Invoice not found'; END IF;

  IF NOT public.is_school_admin(v_invoice.school_id)
     AND NOT public.is_finance_staff(v_invoice.school_id) THEN
    RAISE EXCEPTION 'Not authorized to modify invoices for this school';
  END IF;

  IF v_invoice.status = 'cancelled' THEN
    RAISE EXCEPTION 'Cannot add charges to a cancelled invoice';
  END IF;

  INSERT INTO fee_invoice_items (school_id, invoice_id, votehead_id, description, amount, is_custom)
  VALUES (v_invoice.school_id, p_invoice_id, NULL, trim(p_description), round(p_amount::numeric, 2), true);

  UPDATE fee_invoices
  SET total = total + round(p_amount::numeric, 2)
  WHERE id = p_invoice_id;

  PERFORM public.allocate_student_payments(v_invoice.student_id);

  RETURN jsonb_build_object('ok', true);
END;
$$;

REVOKE ALL ON FUNCTION public.add_invoice_item(UUID, TEXT, NUMERIC) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_invoice_item(UUID, TEXT, NUMERIC) TO authenticated;

-- =====================================================================
-- 5. The fees of one learner, for the parent portal
-- =====================================================================
-- New in the answer: "extra", what was added to invoices by hand (it is in "billed" and
-- the terms too), "extra_items", and "credit", what was paid ahead before this year.

CREATE OR REPLACE FUNCTION public.get_student_fee_summary(p_student_id UUID, p_year INT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_school_id   UUID;
  v_level_id    TEXT;
  v_is_boarder  BOOLEAN;
  v_t1          NUMERIC;
  v_t2          NUMERIC;
  v_t3          NUMERIC;
  v_extra       NUMERIC;
  v_extra_items JSONB;
  v_credit      NUMERIC;
  v_paid        NUMERIC;
  v_adjustments NUMERIC;
  v_bursaries   NUMERIC;
  v_payments    JSONB;
  v_concessions JSONB;
BEGIN
  SELECT school_id, level_id, (boarding_status = 'boarder')
    INTO v_school_id, v_level_id, v_is_boarder
  FROM students WHERE id = p_student_id;
  IF v_school_id IS NULL THEN RETURN NULL; END IF;

  IF auth.uid() IS NOT NULL
     AND NOT public.is_school_admin(v_school_id)
     AND NOT public.is_finance_reader(v_school_id) THEN
    RAISE EXCEPTION 'Not authorized to view fees for this student';
  END IF;

  WITH added AS MATERIALIZED (
    SELECT i.term, t.description, t.amount, t.created_at
    FROM fee_invoices i
    JOIN fee_invoice_items t ON t.invoice_id = i.id AND t.votehead_id IS NULL
    WHERE i.student_id = p_student_id AND i.year = p_year AND i.status <> 'cancelled'
  ),
  billed AS (
    SELECT a.term, a.fee + a.opening AS amount FROM public.fee_amounts(v_school_id, p_year, p_student_id) a
    UNION ALL
    SELECT e.term, e.amount FROM added e
  )
  SELECT COALESCE(sum(b.amount) FILTER (WHERE b.term = 1), 0),
         COALESCE(sum(b.amount) FILTER (WHERE b.term = 2), 0),
         COALESCE(sum(b.amount) FILTER (WHERE b.term = 3), 0),
         (SELECT COALESCE(sum(e.amount), 0) FROM added e),
         (SELECT COALESCE(jsonb_agg(jsonb_build_object('term', e.term, 'label', e.description, 'amount', e.amount, 'date', e.created_at)
                                    ORDER BY e.created_at DESC), '[]'::jsonb) FROM added e)
  INTO v_t1, v_t2, v_t3, v_extra, v_extra_items
  FROM billed b;

  SELECT COALESCE(SUM(amount), 0) INTO v_credit
  FROM student_opening_credits
  WHERE student_id = p_student_id AND year = p_year;

  SELECT COALESCE(SUM(amount), 0) INTO v_paid
  FROM fee_payments
  WHERE student_id = p_student_id AND year = p_year AND status <> 'voided';

  SELECT COALESCE(SUM(amount), 0) INTO v_adjustments
  FROM fee_adjustments
  WHERE student_id = p_student_id AND year = p_year AND status = 'active';

  SELECT COALESCE(SUM(amount), 0) INTO v_bursaries
  FROM fee_bursary_awards
  WHERE student_id = p_student_id AND year = p_year AND status = 'active';

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', p.id, 'amount', p.amount, 'term', p.term,
        'method', p.method, 'reference', p.reference, 'paid_at', p.paid_at,
        'receipt_no', r.receipt_no
      ) ORDER BY p.paid_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_payments
  FROM fee_payments p
  LEFT JOIN fee_receipts r ON r.payment_id = p.id AND NOT r.is_void
  WHERE p.student_id = p_student_id AND p.year = p_year AND p.status <> 'voided';

  SELECT COALESCE(jsonb_agg(line ORDER BY at DESC), '[]'::jsonb) INTO v_concessions
  FROM (
    SELECT ad.created_at AS at,
           jsonb_build_object(
             'kind', ad.kind, 'label', initcap(ad.kind) || ' — ' || ad.reason,
             'amount', ad.amount, 'date', ad.created_at
           ) AS line
    FROM fee_adjustments ad
    WHERE ad.student_id = p_student_id AND ad.year = p_year AND ad.status = 'active'
    UNION ALL
    SELECT b.created_at AS at,
           jsonb_build_object(
             'kind', 'bursary', 'label', 'Bursary — ' || sp.name
                     || COALESCE(' (' || b.reference || ')', ''),
             'amount', b.amount, 'date', b.created_at
           ) AS line
    FROM fee_bursary_awards b
    JOIN fee_sponsors sp ON sp.id = b.sponsor_id
    WHERE b.student_id = p_student_id AND b.year = p_year AND b.status = 'active'
  ) c;

  RETURN jsonb_build_object(
    'year',        p_year,
    'fee_level',   v_level_id,
    'is_boarder',  v_is_boarder,
    'billed',      v_t1 + v_t2 + v_t3,
    'billed_t1',   v_t1,
    'billed_t2',   v_t2,
    'billed_t3',   v_t3,
    'extra',       v_extra,
    'extra_items', v_extra_items,
    'credit',      v_credit,
    'paid',        v_paid,
    'concessions', v_adjustments + v_bursaries,
    'concession_items', v_concessions,
    'balance',     v_t1 + v_t2 + v_t3 - v_paid - v_adjustments - v_bursaries - v_credit,
    'payments',    v_payments
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_student_fee_summary(UUID, INT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_student_fee_summary(UUID, INT) TO authenticated, service_role;

-- =====================================================================
-- 6. Where the school stands: Home, and the Finance overview
-- =====================================================================
-- Both go by the invoices that were not cancelled, and by what settled them. Money that a
-- learner had paid ahead before this year is not tied to an invoice. It is taken off here,
-- the oldest term first.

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
  open AS (
    SELECT b.student_id,
           sum(b.total - COALESCE(p.amount, 0))                                    AS owed,
           COALESCE(sum(b.total - COALESCE(p.amount, 0)) FILTER (WHERE b.term < v_term), 0) AS owed_before
    FROM bill b LEFT JOIN paid p ON p.invoice_id = b.id
    GROUP BY b.student_id
  ),
  ahead AS (
    SELECT c.student_id, sum(c.amount) AS amount
    FROM student_opening_credits c
    WHERE c.school_id = p_school_id AND c.year = v_year GROUP BY c.student_id
  ),
  owing AS (
    SELECT greatest(o.owed - COALESCE(h.amount, 0), 0)        AS owed,
           greatest(o.owed_before - COALESCE(h.amount, 0), 0) AS owed_before
    FROM open o LEFT JOIN ahead h ON h.student_id = o.student_id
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

-- "received" is every payment for the year. "taken_off" is what discounts and bursaries
-- settled. "terms" and "classes" hold only those with an invoice; a learner counts in the
-- class where they are now.
CREATE OR REPLACE FUNCTION public.get_fee_overview(p_school_id UUID, p_year INT)
RETURNS JSON
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_result JSON;
BEGIN
  IF NOT public.is_school_admin(p_school_id) AND NOT public.is_finance_reader(p_school_id) THEN
    RAISE EXCEPTION 'Not authorized to read the fees of this school';
  END IF;

  WITH bill AS MATERIALIZED (
    SELECT i.id, i.student_id, i.term, i.total
    FROM fee_invoices i
    WHERE i.school_id = p_school_id AND i.year = p_year AND i.status <> 'cancelled'
  ),
  paid AS MATERIALIZED (
    SELECT a.invoice_id, sum(a.amount) AS amount, COALESCE(sum(a.amount) FILTER (WHERE a.payment_id IS NULL), 0) AS taken_off
    FROM bill b
    JOIN fee_payment_allocations a ON a.invoice_id = b.id
    LEFT JOIN fee_payments       p ON p.id = a.payment_id
    LEFT JOIN fee_adjustments    d ON d.id = a.adjustment_id
    LEFT JOIN fee_bursary_awards w ON w.id = a.bursary_id
    WHERE COALESCE(p.status, d.status, w.status) = 'active'
    GROUP BY a.invoice_id
  ),
  ahead AS (
    SELECT c.student_id, sum(c.amount) AS amount
    FROM student_opening_credits c
    WHERE c.school_id = p_school_id AND c.year = p_year GROUP BY c.student_id
  ),
  owing AS MATERIALIZED (
    SELECT s.level_id, sum(b.total) AS billed,
           greatest(sum(b.total - COALESCE(p.amount, 0)) - COALESCE(max(h.amount), 0), 0) AS owed
    FROM bill b
    JOIN students s   ON s.id = b.student_id
    LEFT JOIN paid p  ON p.invoice_id = b.id
    LEFT JOIN ahead h ON h.student_id = b.student_id
    GROUP BY b.student_id, s.level_id
  )
  SELECT json_build_object(
    'year', p_year,
    'invoices',  (SELECT count(*) FROM bill),
    'billed',    (SELECT COALESCE(sum(b.total), 0) FROM bill b),
    'settled',   (SELECT COALESCE(sum(p.amount), 0) FROM paid p),
    'taken_off', (SELECT COALESCE(sum(p.taken_off), 0) FROM paid p),
    'received',  (SELECT COALESCE(sum(f.amount), 0) FROM fee_payments f WHERE f.school_id = p_school_id AND f.year = p_year AND f.status = 'active'),
    'receipts',  (SELECT count(*) FROM fee_payments f WHERE f.school_id = p_school_id AND f.year = p_year AND f.status = 'active'),
    'owed',      (SELECT COALESCE(sum(o.owed), 0) FROM owing o),
    'owing',     (SELECT count(*) FROM owing o WHERE o.owed > 0.005),
    'terms', COALESCE((
      SELECT json_agg(json_build_object('term', t.term, 'invoices', t.invoices, 'billed', t.billed, 'settled', t.settled) ORDER BY t.term)
      FROM (SELECT b.term, count(*) AS invoices, sum(b.total) AS billed, COALESCE(sum(p.amount), 0) AS settled
            FROM bill b LEFT JOIN paid p ON p.invoice_id = b.id GROUP BY b.term) t
    ), '[]'::json),
    'classes', COALESCE((
      SELECT json_agg(json_build_object('level_id', c.level_id, 'learners', c.learners, 'owing', c.owing, 'billed', c.billed, 'owed', c.owed) ORDER BY c.owed DESC, c.level_id)
      FROM (SELECT o.level_id, count(*) AS learners, count(*) FILTER (WHERE o.owed > 0.005) AS owing, sum(o.billed) AS billed, sum(o.owed) AS owed
            FROM owing o GROUP BY o.level_id) c
    ), '[]'::json)
  ) INTO v_result;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_fee_overview(UUID, INT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_fee_overview(UUID, INT) TO authenticated;

-- =====================================================================
-- 7. Money that is tied to invoices that were cancelled before
-- =====================================================================
-- It moves to the open invoices of the learner, the oldest first, or waits for the next
-- one. Learners with a charge added by hand are looked at again too: money may be waiting
-- for it, and the invoice may be marked as paid when it is not. The audit log has each
-- change. Discounts on cancelled invoices stay as they are.

DO $$
DECLARE
  v_learner UUID;
BEGIN
  FOR v_learner IN
    WITH freed AS (
      DELETE FROM fee_payment_allocations a
      USING fee_invoices i
      WHERE i.id = a.invoice_id AND i.status = 'cancelled'
        AND (EXISTS (SELECT 1 FROM fee_payments p WHERE p.id = a.payment_id AND p.status = 'active')
             OR EXISTS (SELECT 1 FROM fee_bursary_awards b WHERE b.id = a.bursary_id AND b.status = 'active'))
      RETURNING i.student_id
    )
    SELECT f.student_id FROM freed f
    UNION
    SELECT i.student_id FROM fee_invoice_items t JOIN fee_invoices i ON i.id = t.invoice_id
    WHERE t.votehead_id IS NULL AND i.status <> 'cancelled'
  LOOP
    PERFORM public.allocate_student_payments(v_learner);
  END LOOP;
END;
$$;
