-- Transport, step 5: what the school bus costs for a term, and who was charged it.
--
-- Two tables:
--   transport_fares         the price of a stop for a term: one way, and both ways
--   transport_fare_charges  who was charged for a term, and who does not pay
--
-- Transport says who rides and what a stop costs. Finance charges: the fare is a line on the invoice of
-- that term, as the fee of a sport is, and goes through the same functions (sport_invoice_line() and
-- its neighbours in 20270107100000_sports_kit.sql). Prices may be set from either side.
--
-- Run it after 20270115100000. It can be run again.

-- =====================================================================
-- 1. The tables
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.transport_fares (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  stop_id   UUID NOT NULL REFERENCES transport_stops(id) ON DELETE CASCADE,
  year      INT NOT NULL CHECK (year BETWEEN 2000 AND 2100), -- the year and term of the invoices
  term      INT NOT NULL CHECK (term BETWEEN 1 AND 3),
  one_way   NUMERIC(10, 2) CHECK (one_way > 0),        -- the morning or the afternoon alone
  both_ways NUMERIC(10, 2) CHECK (both_ways > 0),
  set_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  set_by    UUID,
  UNIQUE (stop_id, year, term),
  CHECK (one_way IS NOT NULL OR both_ways IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS transport_fares_school ON public.transport_fares (school_id, year, term);

CREATE TABLE IF NOT EXISTS public.transport_fare_charges (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  year       INT NOT NULL CHECK (year BETWEEN 2000 AND 2100),
  term       INT NOT NULL CHECK (term BETWEEN 1 AND 3),
  outcome    TEXT NOT NULL CHECK (outcome IN ('charged', 'excused')),
  what       TEXT,                                     -- 'Lake road, both ways', as it was then
  fare       NUMERIC(10, 2),                           -- the price of that, as it was then
  amount     NUMERIC(10, 2) CHECK (amount > 0),        -- what was charged: less for half a term
  reason     TEXT CHECK (length(reason) <= 200),       -- why another amount, or why they do not pay
  seen_what  TEXT NOT NULL DEFAULT '',                 -- how they rode when Finance last looked. '': not at all
  invoice_id UUID REFERENCES fee_invoices(id) ON DELETE SET NULL,
  item_id    UUID REFERENCES fee_invoice_items(id) ON DELETE SET NULL,
  day        DATE NOT NULL,
  set_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  set_by     UUID,
  batch_id   UUID NOT NULL,
  UNIQUE (student_id, year, term),                     -- nobody pays the same term twice
  CHECK ((outcome = 'charged') = (amount IS NOT NULL)),
  CHECK (outcome = 'charged' OR reason IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS transport_fare_charges_school ON public.transport_fare_charges (school_id, year, term);
CREATE INDEX IF NOT EXISTS transport_fare_charges_batch ON public.transport_fare_charges (batch_id);
CREATE INDEX IF NOT EXISTS transport_fare_charges_invoice ON public.transport_fare_charges (invoice_id) WHERE invoice_id IS NOT NULL;

-- Who may read them straight. Nobody has a rule to change them.
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['transport_fares', 'transport_fare_charges'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_read', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (school_id IN (SELECT public.my_schools(%s)))',
      t || '_read', t, CASE t WHEN 'transport_fares' THEN '''transport.see'', ''finance.see''' ELSE '''finance.see''' END);
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', t || '_audit', t);
    EXECUTE format('CREATE TRIGGER %I AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.transport_audit_row()', t || '_audit', t);
  END LOOP;
END;
$$;

-- A line for the log: as in 20270115100000, with the stop of a price and the invoice of a fare.
CREATE OR REPLACE FUNCTION public.transport_named(p_table TEXT, p_row JSONB)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE WHEN p_row IS NULL THEN NULL ELSE (p_row - ARRAY['bus_id', 'route_id', 'on_stop_id', 'off_stop_id'] - CASE p_table WHEN 'transport_parent_codes' THEN ARRAY['code', 'used_at', 'wrong', 'wrong_since']
        WHEN 'transport_fares' THEN ARRAY['stop_id', 'set_at', 'set_by'] WHEN 'transport_fare_charges' THEN ARRAY['invoice_id', 'item_id', 'batch_id', 'seen_what', 'set_at', 'set_by'] ELSE '{}' END)
    || CASE WHEN p_row ? 'bus_id' THEN jsonb_build_object('bus', (SELECT name FROM transport_buses WHERE id = (p_row ->> 'bus_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'route_id' THEN jsonb_build_object('route', (SELECT name FROM transport_routes WHERE id = (p_row ->> 'route_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'on_stop_id' THEN jsonb_build_object('on_stop', (SELECT name FROM transport_stops WHERE id = (p_row ->> 'on_stop_id')::uuid),
                                                             'off_stop', (SELECT name FROM transport_stops WHERE id = (p_row ->> 'off_stop_id')::uuid)) ELSE '{}' END
    || CASE p_table WHEN 'transport_crew' THEN jsonb_build_object('person', (SELECT full_name FROM staff WHERE id = (p_row ->> 'staff_id')::uuid))
         WHEN 'transport_fares' THEN (SELECT jsonb_build_object('stop', t.name, 'route', r.name) FROM transport_stops t JOIN transport_routes r ON r.id = t.route_id WHERE t.id = (p_row ->> 'stop_id')::uuid)
         WHEN 'transport_fare_charges' THEN jsonb_build_object('invoice_no', (SELECT invoice_no FROM fee_invoices WHERE id = (p_row ->> 'invoice_id')::uuid)) ELSE '{}' END END
$$;

-- =====================================================================
-- 2. What the functions share. Nobody can call these from outside
-- =====================================================================

-- Whether a fare can go on an invoice in this app.
CREATE OR REPLACE FUNCTION public.transport_can_charge(p_school_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM school_registrations WHERE id = p_school_id AND departments @> ARRAY['transport', 'finance']) $$;

-- Stops unless they may work with the fares in Finance.
CREATE OR REPLACE FUNCTION public.transport_check_money(p_school_id UUID, p_ability TEXT)
RETURNS VOID LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF p_school_id IS NULL OR NOT transport_has(p_school_id, p_ability) THEN RAISE EXCEPTION 'You may not do this in Finance of this school' USING ERRCODE = '42501'; END IF;
  IF NOT transport_can_charge(p_school_id) THEN RAISE EXCEPTION 'This school does not use Transport in the app' USING ERRCODE = '42501'; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.transport_check_term(p_year INT, p_term INT)
RETURNS VOID LANGUAGE plpgsql IMMUTABLE SET search_path = public
AS $$
BEGIN
  IF p_year IS NULL OR p_year NOT BETWEEN 2000 AND 2100 OR p_term IS NULL OR p_term NOT BETWEEN 1 AND 3 THEN RAISE EXCEPTION 'Choose the term'; END IF;
END;
$$;

-- Whether words are about getting to school: 'Transport', 'Bus fare', 'School bus'. Not 'Business'.
CREATE OR REPLACE FUNCTION public.transport_is_fare(p_text TEXT)
RETURNS BOOLEAN LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT COALESCE(p_text ~* '\m(transport|transportation|bus|buses|fare|fares|shuttle)\M', false) $$;

-- Everyone with a seat on a bus now, and everyone who was charged for this term or let off.
--   what     how they ride: 'Lake road, both ways'. Null: no stop is written down, or no seat any more
--   fare     what that costs in this term. Null: it has no price. Two stops: the dearer one of the two
--   why_not  why there is no fare: 'no_stop' or 'no_price'
--   twice    what their invoice has for transport already, apart from this fare
--   paid     what was paid of it, or taken off by a discount or a bursary
--   changed  charged, and since then they ride another way at another price, or do not ride any more
CREATE OR REPLACE FUNCTION public.transport_fare_rows(p_school_id UUID, p_year INT, p_term INT)
RETURNS TABLE (student_id UUID, bus_id UUID, is_riding BOOLEAN, what TEXT, fare NUMERIC, why_not TEXT, invoice_id UUID, invoice_no TEXT, twice JSONB,
  outcome TEXT, amount NUMERIC, was_what TEXT, was_fare NUMERIC, reason TEXT, day DATE, set_by UUID, paid NUMERIC, changed TEXT)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  WITH riding AS (
    SELECT w.student_id, w.bus_id, w.come_by = 'bus' AS comes, w.go_by = 'bus' AS goes, a.name AS on_name, z.name AS off_name, f.one_way AS on_one, f.both_ways AS on_both, g.one_way AS off_one, g.both_ways AS off_both
    FROM transport_ways w JOIN students s ON s.id = w.student_id AND COALESCE(s.status, 'Active') = 'Active'
    LEFT JOIN transport_stops a ON a.id = w.on_stop_id LEFT JOIN transport_stops z ON z.id = w.off_stop_id
    LEFT JOIN transport_fares f ON f.stop_id = w.on_stop_id AND f.year = p_year AND f.term = p_term
    LEFT JOIN transport_fares g ON g.stop_id = w.off_stop_id AND g.year = p_year AND g.term = p_term
    WHERE w.school_id = p_school_id AND w.to_day IS NULL AND w.bus_id IS NOT NULL
  ), priced AS (
    SELECT r.student_id, r.bus_id,
      CASE WHEN COALESCE(r.comes, false) AND COALESCE(r.goes, false) THEN CASE WHEN r.on_name = r.off_name THEN r.on_name ELSE r.on_name || ' and ' || r.off_name END || ', both ways'
           WHEN r.comes THEN r.on_name || ', mornings only' ELSE r.off_name || ', afternoons only' END AS what,
      CASE WHEN COALESCE(r.comes, false) AND COALESCE(r.goes, false) THEN CASE WHEN r.on_both IS NOT NULL AND r.off_both IS NOT NULL THEN greatest(r.on_both, r.off_both) END
           WHEN r.comes THEN r.on_one ELSE r.off_one END AS fare
    FROM riding r
  ), charged AS (
    SELECT * FROM transport_fare_charges c WHERE c.school_id = p_school_id AND c.year = p_year AND c.term = p_term
  )
  SELECT COALESCE(p.student_id, c.student_id), p.bus_id, p.student_id IS NOT NULL, p.what, p.fare,
    CASE WHEN p.student_id IS NULL THEN NULL WHEN p.what IS NULL THEN 'no_stop' WHEN p.fare IS NULL THEN 'no_price' END,
    i.id, i.invoice_no,
    (SELECT jsonb_build_object('what', min(COALESCE(v.description, t.description)), 'amount', sum(t.amount)) FROM fee_invoice_items t LEFT JOIN voteheads v ON v.id = t.votehead_id
      WHERE t.invoice_id = i.id AND t.amount > 0 AND t.id IS DISTINCT FROM c.item_id AND (transport_is_fare(t.description) OR transport_is_fare(v.description)) HAVING count(*) > 0),
    c.outcome, c.amount, c.what, c.fare, c.reason, c.day, c.set_by,
    (SELECT COALESCE(sum(a.amount), 0) FROM fee_payment_allocations a LEFT JOIN fee_payments x ON x.id = a.payment_id LEFT JOIN fee_adjustments d ON d.id = a.adjustment_id LEFT JOIN fee_bursary_awards b ON b.id = a.bursary_id
      WHERE a.invoice_item_id = c.item_id AND COALESCE(x.status, d.status, b.status) = 'active'),
    CASE WHEN c.outcome IS DISTINCT FROM 'charged' THEN NULL
         WHEN p.student_id IS NULL THEN CASE WHEN c.seen_what <> '' THEN 'gone' END
         WHEN p.what <> c.seen_what AND p.fare IS DISTINCT FROM c.fare THEN 'moved' END
  FROM priced p FULL JOIN charged c ON c.student_id = p.student_id
  LEFT JOIN fee_invoices i ON i.id = sport_invoice(p_school_id, COALESCE(p.student_id, c.student_id), p_year, p_term)
$$;

-- An invoice was cancelled, and with it the fare on it. The new invoice does not have it, so it is to be
-- charged again.
CREATE OR REPLACE FUNCTION public.transport_invoice_gone()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  DELETE FROM transport_fare_charges WHERE invoice_id = NEW.id AND outcome = 'charged';
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS transport_invoice_gone ON public.fee_invoices;
CREATE TRIGGER transport_invoice_gone AFTER UPDATE ON public.fee_invoices
  FOR EACH ROW WHEN (OLD.status <> 'cancelled' AND NEW.status = 'cancelled') EXECUTE FUNCTION public.transport_invoice_gone();

-- =====================================================================
-- 3. The prices
-- =====================================================================

-- { year, term, now: { year, term }, can_charge, routes, before, learners, structure }. p_year, p_term:
-- none is the term of the invoices now.
--   routes     driven now: [{ id, name, stops: [{ id, name, one_way, both_ways, one, both }] }]. one, both: how many ride so
--   before     the last term before this one that has prices: { year, term, prices: { stop_id: { one_way, both_ways } } }
--   learners   as transport_fare_rows(), with names. Null: they may see the prices alone. Why another amount,
--              or why someone does not pay, is for Finance only
--   structure  what the fee structure has for transport in this term: ['Transport']. It would be paid twice
CREATE OR REPLACE FUNCTION public.get_transport_fares(p_school_id UUID, p_year INT DEFAULT NULL, p_term INT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_money  BOOLEAN := transport_has(p_school_id, 'finance.see') AND transport_can_charge(p_school_id);
  v_now    RECORD;
  v_year   INT;
  v_term   INT;
  v_before RECORD;
BEGIN
  IF NOT v_money THEN PERFORM transport_check(p_school_id, 'transport.see'); END IF;
  SELECT * INTO v_now FROM sport_fee_term(p_school_id);
  v_year := COALESCE(p_year, v_now.year);
  v_term := COALESCE(p_term, v_now.term);
  PERFORM transport_check_term(v_year, v_term);
  SELECT f.year, f.term INTO v_before FROM transport_fares f JOIN transport_stops t ON t.id = f.stop_id AND t.is_active
  WHERE f.school_id = p_school_id AND f.year * 3 + f.term < v_year * 3 + v_term ORDER BY f.year DESC, f.term DESC LIMIT 1;
  RETURN jsonb_build_object('year', v_year, 'term', v_term, 'now', jsonb_build_object('year', v_now.year, 'term', v_now.term), 'can_charge', transport_can_charge(p_school_id),
    'routes', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'stops', (
          SELECT COALESCE(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'one_way', f.one_way, 'both_ways', f.both_ways, 'one', n.one, 'both', n.both) ORDER BY t.place), '[]')
          FROM transport_stops t LEFT JOIN transport_fares f ON f.stop_id = t.id AND f.year = v_year AND f.term = v_term
          CROSS JOIN LATERAL (
            SELECT count(*) FILTER (WHERE (w.come_by = 'bus') IS DISTINCT FROM (w.go_by = 'bus')) AS one, count(*) FILTER (WHERE w.come_by = 'bus' AND w.go_by = 'bus') AS both
            FROM transport_ways w WHERE w.school_id = p_school_id AND w.to_day IS NULL AND t.id IN (w.on_stop_id, w.off_stop_id)) n
          WHERE t.route_id = r.id AND t.is_active)) ORDER BY lower(r.name)), '[]')
      FROM transport_routes r WHERE r.school_id = p_school_id AND r.is_active),
    'before', CASE WHEN v_before.year IS NOT NULL THEN jsonb_build_object('year', v_before.year, 'term', v_before.term, 'prices', (
      SELECT jsonb_object_agg(f.stop_id, jsonb_build_object('one_way', f.one_way, 'both_ways', f.both_ways)) FROM transport_fares f WHERE f.school_id = p_school_id AND f.year = v_before.year AND f.term = v_before.term)) END,
    'learners', CASE WHEN v_money OR (transport_has(p_school_id, 'transport.setup') AND transport_can_charge(p_school_id)) THEN (
      SELECT COALESCE(jsonb_agg((to_jsonb(x) - ARRAY['invoice_id', 'set_by', 'reason', 'twice'])
          || jsonb_build_object('id', s.id, 'name', transport_name(s.first_name, s.last_name), 'adm_no', s.adm_no, 'level_id', s.level_id, 'stream', t.name, 'bus', b.name)
          || CASE WHEN v_money THEN jsonb_build_object('reason', x.reason, 'twice', x.twice, 'by', (SELECT w.full_name FROM staff w WHERE w.auth_user_id = x.set_by AND w.school_id = p_school_id LIMIT 1)) ELSE '{}' END
        ORDER BY lower(transport_name(s.first_name, s.last_name)), s.adm_no), '[]')
      FROM transport_fare_rows(p_school_id, v_year, v_term) x JOIN students s ON s.id = x.student_id AND s.school_id = p_school_id LEFT JOIN streams t ON t.id = s.stream_id LEFT JOIN transport_buses b ON b.id = x.bus_id) END,
    'structure', CASE WHEN v_money THEN (
      SELECT COALESCE(jsonb_agg(DISTINCT v.description), '[]') FROM voteheads v WHERE v.school_id = p_school_id AND v.is_active AND transport_is_fare(v.description) AND (
        EXISTS (SELECT 1 FROM fee_structures f WHERE f.votehead_id = v.id AND f.year = v_year AND f.status = 'published' AND CASE v_term WHEN 1 THEN f.t1 WHEN 2 THEN f.t2 ELSE f.t3 END > 0)
        OR EXISTS (SELECT 1 FROM student_votehead_charges c WHERE c.votehead_id = v.id AND c.year = v_year AND CASE v_term WHEN 1 THEN c.t1 WHEN 2 THEN c.t2 ELSE c.t3 END > 0))) ELSE '[]' END);
END;
$$;

-- The prices of these stops for a term. p_rows: [{ stop_id, one_way, both_ways }]. Neither: the stop has
-- no price. What was charged already stays as it is.
CREATE OR REPLACE FUNCTION public.save_transport_fares(p_school_id UUID, p_year INT, p_term INT, p_rows JSONB)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_n INT;
BEGIN
  IF NOT (transport_has(p_school_id, 'finance.edit') AND transport_can_charge(p_school_id)) THEN PERFORM transport_check(p_school_id, 'transport.setup'); END IF;
  PERFORM transport_check_term(p_year, p_term);
  IF jsonb_typeof(p_rows) IS DISTINCT FROM 'array' OR jsonb_array_length(p_rows) = 0 THEN RAISE EXCEPTION 'There is nothing to save'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_to_recordset(p_rows) AS x(stop_id UUID) LEFT JOIN transport_stops t ON t.id = x.stop_id AND t.school_id = p_school_id AND t.is_active WHERE t.id IS NULL) THEN
    RAISE EXCEPTION 'One of the stops is not there any more. Open the page again' USING HINT = 'changed';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_to_recordset(p_rows) AS x(one_way NUMERIC, both_ways NUMERIC) WHERE NOT round(x.one_way, 2) BETWEEN 0.01 AND 1000000 OR NOT round(x.both_ways, 2) BETWEEN 0.01 AND 1000000) THEN RAISE EXCEPTION 'Look at the amounts again'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('transport_fares ' || p_school_id)); -- never while someone charges them
  DELETE FROM transport_fares f USING jsonb_to_recordset(p_rows) AS x(stop_id UUID, one_way NUMERIC, both_ways NUMERIC)
  WHERE f.stop_id = x.stop_id AND f.year = p_year AND f.term = p_term AND x.one_way IS NULL AND x.both_ways IS NULL;
  INSERT INTO transport_fares AS f (school_id, stop_id, year, term, one_way, both_ways, set_by)
  SELECT DISTINCT ON (x.stop_id) p_school_id, x.stop_id, p_year, p_term, round(x.one_way, 2), round(x.both_ways, 2), auth.uid()
  FROM jsonb_to_recordset(p_rows) AS x(stop_id UUID, one_way NUMERIC, both_ways NUMERIC) WHERE x.one_way IS NOT NULL OR x.both_ways IS NOT NULL
  ON CONFLICT (stop_id, year, term) DO UPDATE SET one_way = EXCLUDED.one_way, both_ways = EXCLUDED.both_ways, set_at = now(), set_by = EXCLUDED.set_by
  WHERE (f.one_way, f.both_ways) IS DISTINCT FROM (EXCLUDED.one_way, EXCLUDED.both_ways);
  SELECT count(*) INTO v_n FROM transport_fares WHERE school_id = p_school_id AND year = p_year AND term = p_term;
  RETURN v_n;
END;
$$;

-- =====================================================================
-- 4. Finance charges
-- =====================================================================

-- The fare goes on the invoice of that term of each of these learners. All of them, or none.
-- p_lines: [{ student_id, amount, fare, was, twice, reason }]
--   amount  what they are charged. Another amount than the fare needs a reason, such as half a term
--   fare    the fare that was on the screen, and was: what they were charged already, or null. When either was
--           changed in the meantime, nothing is charged
--   twice   true: they pay it although their invoice has something for transport already
-- Who was charged already gets the new amount in its place. The same amount: Finance looked at how
-- they ride now, and leaves it.
CREATE OR REPLACE FUNCTION public.charge_transport_fares(p_school_id UUID, p_id UUID, p_year INT, p_term INT, p_lines JSONB)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_many INT;
  v_item UUID;
  v_say  TEXT;
  x      RECORD;
BEGIN
  PERFORM transport_check_money(p_school_id, 'finance.edit');
  PERFORM transport_check_term(p_year, p_term);
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('transport_fares ' || p_school_id)); -- one at a time in a school
  SELECT count(*) INTO v_many FROM transport_fare_charges WHERE batch_id = p_id AND school_id = p_school_id;
  IF v_many > 0 THEN RETURN v_many; END IF;
  IF jsonb_typeof(p_lines) IS DISTINCT FROM 'array' OR jsonb_array_length(p_lines) = 0 THEN RAISE EXCEPTION 'Choose at least one learner'; END IF;
  IF jsonb_array_length(p_lines) > 300 THEN RAISE EXCEPTION 'That is more than 300 learners. Charge them in parts'; END IF;
  IF (SELECT count(DISTINCT l.student_id) < count(*) FROM jsonb_to_recordset(p_lines) AS l(student_id UUID)) THEN RAISE EXCEPTION 'A learner is there twice. Open the page again'; END IF;
  PERFORM 1 FROM fee_invoices i WHERE i.school_id = p_school_id AND i.student_id IN (SELECT l.student_id FROM jsonb_to_recordset(p_lines) AS l(student_id UUID)) AND i.year = p_year AND i.term = p_term AND i.status <> 'cancelled' ORDER BY i.id FOR UPDATE;
  FOR x IN
    SELECT l.student_id AS id, round(l.amount, 2) AS amount, l.fare AS seen_fare, l.was, COALESCE(l.twice, false) AS may_twice, transport_text(l.reason) AS why, s.id AS found, transport_name(s.first_name, s.last_name) AS name,
      COALESCE(r.is_riding, false) AS is_riding, r.what, r.fare, r.outcome, r.amount AS charged, r.twice, r.was_what, r.was_fare, sport_invoice(p_school_id, s.id, p_year, p_term) AS invoice_id, c.invoice_id AS old_invoice, c.item_id AS old_item
    FROM jsonb_to_recordset(p_lines) AS l(student_id UUID, amount NUMERIC, fare NUMERIC, was NUMERIC, twice BOOLEAN, reason TEXT)
    LEFT JOIN students s ON s.id = l.student_id AND s.school_id = p_school_id
    LEFT JOIN transport_fare_rows(p_school_id, p_year, p_term) r ON r.student_id = s.id
    LEFT JOIN transport_fare_charges c ON c.student_id = s.id AND c.year = p_year AND c.term = p_term
    ORDER BY s.id NULLS FIRST
  LOOP
    v_say := CASE WHEN x.found IS NULL THEN 'One of the learners was not found. Open the page again' WHEN x.outcome = 'excused' THEN format('%s does not pay the fare', x.name)
      WHEN x.charged IS DISTINCT FROM x.was THEN format('%s was charged, or taken off, in the meantime', x.name)
      WHEN x.fare IS DISTINCT FROM x.seen_fare THEN format('The fare of %s was changed in the meantime. Look at it again', x.name)
      WHEN x.invoice_id IS NULL THEN format('%s has no invoice for Term %s of %s. Make it first', x.name, p_term, p_year) END;
    IF v_say IS NOT NULL THEN RAISE EXCEPTION '%', v_say USING HINT = 'changed'; END IF;
    IF x.amount IS NULL OR x.amount NOT BETWEEN 0.01 AND 1000000 THEN RAISE EXCEPTION 'Look at the amount of % again', x.name; END IF;
    IF x.amount IS DISTINCT FROM x.fare AND x.amount IS DISTINCT FROM x.charged AND x.why IS NULL THEN RAISE EXCEPTION 'Say why % pays another amount', x.name; END IF;
    IF length(x.why) > 200 THEN RAISE EXCEPTION 'Keep it to 200 letters'; END IF;
    IF x.twice IS NOT NULL AND x.charged IS NULL AND NOT x.may_twice THEN
      RAISE EXCEPTION '% pays % for “%” on this invoice already', x.name, 'KES ' || to_char((x.twice ->> 'amount')::numeric, 'FM999,999,990'), x.twice ->> 'what' USING HINT = 'changed';
    END IF;
    IF x.charged = x.amount THEN
      UPDATE transport_fare_charges SET seen_what = COALESCE(x.what, ''), what = COALESCE(x.what, what), fare = CASE WHEN x.is_riding THEN x.fare ELSE fare END, reason = COALESCE(x.why, reason), set_at = now(), set_by = auth.uid(), batch_id = p_id
      WHERE student_id = x.id AND year = p_year AND term = p_term;
      CONTINUE;
    END IF;
    IF x.charged IS NOT NULL THEN PERFORM sport_invoice_line_off(p_school_id, x.old_invoice, x.old_item); END IF;
    v_item := sport_invoice_line(p_school_id, x.invoice_id, concat_ws(': ', 'Bus fare', COALESCE(x.what, x.was_what)), x.amount);
    INSERT INTO transport_fare_charges AS c (school_id, student_id, year, term, outcome, what, fare, amount, reason, seen_what, invoice_id, item_id, day, set_by, batch_id)
    VALUES (p_school_id, x.id, p_year, p_term, 'charged', COALESCE(x.what, x.was_what), COALESCE(x.fare, x.was_fare), x.amount, x.why, COALESCE(x.what, ''), x.invoice_id, v_item, transport_today(), auth.uid(), p_id)
    ON CONFLICT (student_id, year, term) DO UPDATE SET what = EXCLUDED.what, fare = EXCLUDED.fare, amount = EXCLUDED.amount, reason = EXCLUDED.reason, seen_what = EXCLUDED.seen_what,
      invoice_id = EXCLUDED.invoice_id, item_id = EXCLUDED.item_id, day = EXCLUDED.day, set_at = now(), set_by = EXCLUDED.set_by, batch_id = EXCLUDED.batch_id;
    PERFORM allocate_student_payments(x.id);
  END LOOP;
  RETURN jsonb_array_length(p_lines);
END;
$$;

-- These learners do not pay for this term, for a reason. Who does not pay already keeps the first reason.
CREATE OR REPLACE FUNCTION public.excuse_transport_fares(p_school_id UUID, p_id UUID, p_year INT, p_term INT, p_student_ids UUID[], p_reason TEXT)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ids    UUID[] := ARRAY(SELECT DISTINCT x FROM unnest(p_student_ids) AS x WHERE x IS NOT NULL);
  v_reason TEXT := transport_text(p_reason);
  v_name   TEXT;
BEGIN
  PERFORM transport_check_money(p_school_id, 'finance.edit');
  PERFORM transport_check_term(p_year, p_term);
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  IF v_reason IS NULL THEN RAISE EXCEPTION 'Say why they do not pay'; END IF;
  IF length(v_reason) > 200 THEN RAISE EXCEPTION 'Keep it to 200 letters'; END IF;
  IF cardinality(v_ids) = 0 THEN RAISE EXCEPTION 'Choose at least one learner'; END IF;
  IF cardinality(v_ids) > 300 THEN RAISE EXCEPTION 'That is more than 300 learners. Do it in parts'; END IF;
  IF (SELECT count(*) FROM students WHERE id = ANY (v_ids) AND school_id = p_school_id) <> cardinality(v_ids) THEN RAISE EXCEPTION 'One of the learners was not found. Open the page again' USING HINT = 'changed'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('transport_fares ' || p_school_id));
  SELECT transport_name(s.first_name, s.last_name) INTO v_name FROM transport_fare_charges c JOIN students s ON s.id = c.student_id
  WHERE c.year = p_year AND c.term = p_term AND c.student_id = ANY (v_ids) AND c.outcome = 'charged' LIMIT 1;
  IF FOUND THEN RAISE EXCEPTION '% was charged in the meantime', v_name USING HINT = 'changed'; END IF;
  INSERT INTO transport_fare_charges (school_id, student_id, year, term, outcome, what, fare, reason, day, set_by, batch_id)
  SELECT p_school_id, x.id, p_year, p_term, 'excused', r.what, r.fare, v_reason, transport_today(), auth.uid(), p_id
  FROM unnest(v_ids) AS x(id) LEFT JOIN transport_fare_rows(p_school_id, p_year, p_term) r ON r.student_id = x.id
  ON CONFLICT (student_id, year, term) DO NOTHING;
  RETURN cardinality(v_ids);
END;
$$;

-- The fare is taken off again, or they pay it after all.
CREATE OR REPLACE FUNCTION public.take_off_transport_fare(p_school_id UUID, p_year INT, p_term INT, p_student_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_charge transport_fare_charges;
BEGIN
  PERFORM transport_check_money(p_school_id, 'finance.edit');
  PERFORM pg_advisory_xact_lock(hashtext('transport_fares ' || p_school_id));
  SELECT * INTO v_charge FROM transport_fare_charges WHERE school_id = p_school_id AND year = p_year AND term = p_term AND student_id = p_student_id FOR UPDATE;
  IF v_charge.id IS NULL THEN RETURN; END IF; -- done already
  IF v_charge.outcome = 'charged' THEN PERFORM sport_invoice_line_off(p_school_id, v_charge.invoice_id, v_charge.item_id); END IF;
  DELETE FROM transport_fare_charges WHERE id = v_charge.id;
END;
$$;

-- For Home. to_charge, amount: riders with a fare and an invoice who were not charged this term, and what
-- it comes to. changed: charged, and they ride another way now. unpriced: riders whose stop has no price,
-- in a term that has prices
CREATE OR REPLACE FUNCTION public.get_transport_fare_figures(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_term RECORD;
BEGIN
  IF NOT transport_has(p_school_id, 'transport.setup') THEN PERFORM transport_check_money(p_school_id, 'finance.see'); END IF;
  SELECT * INTO v_term FROM sport_fee_term(p_school_id);
  IF NOT EXISTS (SELECT 1 FROM transport_fares WHERE school_id = p_school_id AND year = v_term.year AND term = v_term.term) AND NOT EXISTS (SELECT 1 FROM transport_fare_charges WHERE school_id = p_school_id AND year = v_term.year AND term = v_term.term) THEN
    RETURN jsonb_build_object('term', v_term.term, 'to_charge', 0, 'amount', 0, 'changed', 0, 'unpriced', 0);
  END IF;
  RETURN (SELECT jsonb_build_object('term', v_term.term,
      'to_charge', count(*) FILTER (WHERE x.outcome IS NULL AND x.fare IS NOT NULL AND x.invoice_id IS NOT NULL AND x.twice IS NULL),
      'amount', COALESCE(sum(x.fare) FILTER (WHERE x.outcome IS NULL AND x.invoice_id IS NOT NULL AND x.twice IS NULL), 0),
      'changed', count(*) FILTER (WHERE x.changed IS NOT NULL),
      'unpriced', count(*) FILTER (WHERE x.why_not = 'no_price' AND x.outcome IS NULL))
    FROM transport_fare_rows(p_school_id, v_term.year, v_term.term) x);
END;
$$;

-- =====================================================================
-- 5. Who may call what
-- =====================================================================

DO $$
DECLARE
  f RECORD;
BEGIN
  FOR f IN SELECT p.oid::regprocedure AS name, p.proname FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname ~ '(^|_)transport(_|$)' LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.name);
    IF f.proname NOT LIKE 'transport\_%' THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f.name); END IF;
  END LOOP;
END;
$$;
GRANT EXECUTE ON FUNCTION public.transport_for_parent(UUID, UUID, TEXT), public.transport_parent_away(UUID, UUID, TEXT, TEXT, DATE, DATE, BOOLEAN, BOOLEAN, TEXT), public.transport_parent_back(UUID, UUID, TEXT, UUID) TO service_role;

NOTIFY pgrst, 'reload schema';
