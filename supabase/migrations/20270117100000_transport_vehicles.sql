-- Transport, step 6: what the buses cost, when their service is due, and trips beside the school run.
--
-- Three tables:
--   transport_fuel      every fill: litres, what it cost, and the kilometres on the meter
--   transport_work      service, repairs, tyres, insurance and inspection, with when the next one is due
--   transport_bookings  a bus for a match or an outing: asked for, booked, turned down or called off
--
-- These are the notes of the transport office, not the books. A bill is still entered in Finance, and a
-- note here points to it (bill_id, or voucher_id for petty cash), so that no money is counted twice.
--
-- A coach asks for a bus from the page of the match in Sports. The transport office gives one. A bus or a
-- driver is never in two places; a school run in that time is said, and needs a yes.
--
-- Run it after 20270116100000. It can be run again.

-- =====================================================================
-- 1. The tables
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.transport_fuel (
  id           UUID PRIMARY KEY,                      -- made by the app
  school_id    UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  bus_id       UUID NOT NULL REFERENCES transport_buses(id),
  day          DATE NOT NULL,
  litres       NUMERIC(7, 2) NOT NULL CHECK (litres > 0),
  amount       NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  km           INT CHECK (km BETWEEN 0 AND 5000000),  -- what the meter said. NULL: nobody looked
  is_new_meter BOOLEAN NOT NULL DEFAULT false,        -- the meter starts again from here
  place        TEXT CHECK (length(place) <= 80),      -- the station
  bill_id      UUID REFERENCES supplier_invoices(id) ON DELETE SET NULL,
  voucher_id   UUID REFERENCES expense_vouchers(id) ON DELETE SET NULL,
  note         TEXT CHECK (length(note) <= 300),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by   UUID,
  CHECK (bill_id IS NULL OR voucher_id IS NULL)
);
CREATE INDEX IF NOT EXISTS transport_fuel_school ON public.transport_fuel (school_id, day);
CREATE INDEX IF NOT EXISTS transport_fuel_bill ON public.transport_fuel (bill_id) WHERE bill_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS transport_fuel_voucher ON public.transport_fuel (voucher_id) WHERE voucher_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.transport_work (
  id           UUID PRIMARY KEY,                      -- made by the app
  school_id    UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  bus_id       UUID NOT NULL REFERENCES transport_buses(id),
  kind         TEXT NOT NULL CHECK (kind IN ('service', 'repair', 'tyres', 'insurance', 'inspection', 'other')),
  day          DATE NOT NULL,
  what         TEXT NOT NULL CHECK (what <> '' AND length(what) <= 200),
  amount       NUMERIC(12, 2) CHECK (amount >= 0),    -- NULL: not known yet
  km           INT CHECK (km BETWEEN 0 AND 5000000),
  is_new_meter BOOLEAN NOT NULL DEFAULT false,
  place        TEXT CHECK (length(place) <= 80),      -- the garage
  next_day     DATE CHECK (next_day > day),           -- of a service: the next one. Of insurance and inspection: until when
  next_km      INT CHECK (next_km > 0),               -- of a service
  bill_id      UUID REFERENCES supplier_invoices(id) ON DELETE SET NULL,
  voucher_id   UUID REFERENCES expense_vouchers(id) ON DELETE SET NULL,
  note         TEXT CHECK (length(note) <= 300),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by   UUID,
  CHECK (bill_id IS NULL OR voucher_id IS NULL),
  CHECK (next_day IS NULL OR kind IN ('service', 'insurance', 'inspection')),
  CHECK (next_km IS NULL OR kind = 'service')
);
CREATE INDEX IF NOT EXISTS transport_work_school ON public.transport_work (school_id, day);
CREATE INDEX IF NOT EXISTS transport_work_bill ON public.transport_work (bill_id) WHERE bill_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS transport_work_voucher ON public.transport_work (voucher_id) WHERE voucher_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.transport_bookings (
  id         UUID PRIMARY KEY,                        -- made by the app
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  state      TEXT NOT NULL CHECK (state IN ('asked', 'booked', 'refused', 'cancelled')),
  fixture_id UUID REFERENCES sport_fixtures(id) ON DELETE SET NULL,
  what       TEXT NOT NULL CHECK (what <> '' AND length(what) <= 160), -- 'Grade 7 to the museum'
  place      TEXT CHECK (length(place) <= 80),
  starts     TIMESTAMP NOT NULL,                      -- it leaves, by the clocks of the school
  ends       TIMESTAMP NOT NULL,                      -- it is back
  people     INT CHECK (people BETWEEN 1 AND 500),    -- who travel, with their teachers
  contact    TEXT CHECK (length(contact) <= 80),      -- who goes along
  note       TEXT CHECK (length(note) <= 300),
  bus_id     UUID REFERENCES transport_buses(id),
  driver_id  UUID REFERENCES staff(id) ON DELETE SET NULL,
  reason     TEXT CHECK (length(reason) <= 200),      -- why there is no bus, or why it was called off
  asked_by   UUID,                                    -- the coach. NULL: the office booked it itself
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID,
  CHECK (ends > starts AND ends <= starts + interval '14 days'),
  CHECK (state <> 'booked' OR bus_id IS NOT NULL),
  CHECK (state <> 'asked' OR bus_id IS NULL),
  CHECK (state <> 'refused' OR reason IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS transport_bookings_school ON public.transport_bookings (school_id, starts);
CREATE INDEX IF NOT EXISTS transport_bookings_bus ON public.transport_bookings (bus_id, starts);
CREATE INDEX IF NOT EXISTS transport_bookings_fixture ON public.transport_bookings (fixture_id) WHERE fixture_id IS NOT NULL;

-- Who may read them straight. Nobody has a rule to change them.
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['transport_fuel', 'transport_work', 'transport_bookings'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_read', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (school_id IN (SELECT public.my_schools(''transport.see'')))', t || '_read', t);
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', t || '_audit', t);
    EXECUTE format('CREATE TRIGGER %I AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.transport_audit_row()', t || '_audit', t);
  END LOOP;
END;
$$;

-- As in 20270116100000, with the bill, the driver and the match by name.
CREATE OR REPLACE FUNCTION public.transport_named(p_table TEXT, p_row JSONB)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE WHEN p_row IS NULL THEN NULL ELSE (p_row - ARRAY['bus_id', 'route_id', 'on_stop_id', 'off_stop_id'] - CASE p_table WHEN 'transport_parent_codes' THEN ARRAY['code', 'used_at', 'wrong', 'wrong_since']
        WHEN 'transport_fares' THEN ARRAY['stop_id', 'set_at', 'set_by'] WHEN 'transport_fare_charges' THEN ARRAY['invoice_id', 'item_id', 'batch_id', 'seen_what', 'set_at', 'set_by']
        WHEN 'transport_fuel' THEN ARRAY['bill_id', 'voucher_id'] WHEN 'transport_work' THEN ARRAY['bill_id', 'voucher_id'] WHEN 'transport_bookings' THEN ARRAY['driver_id', 'fixture_id'] ELSE '{}' END)
    || CASE WHEN p_row ? 'bus_id' THEN jsonb_build_object('bus', (SELECT name FROM transport_buses WHERE id = (p_row ->> 'bus_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'route_id' THEN jsonb_build_object('route', (SELECT name FROM transport_routes WHERE id = (p_row ->> 'route_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'on_stop_id' THEN jsonb_build_object('on_stop', (SELECT name FROM transport_stops WHERE id = (p_row ->> 'on_stop_id')::uuid),
                                                             'off_stop', (SELECT name FROM transport_stops WHERE id = (p_row ->> 'off_stop_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_table IN ('transport_fuel', 'transport_work') THEN jsonb_build_object('paid_with', COALESCE((SELECT bill_no FROM supplier_invoices WHERE id = (p_row ->> 'bill_id')::uuid), (SELECT voucher_no FROM expense_vouchers WHERE id = (p_row ->> 'voucher_id')::uuid))) ELSE '{}' END
    || CASE p_table WHEN 'transport_crew' THEN jsonb_build_object('person', (SELECT full_name FROM staff WHERE id = (p_row ->> 'staff_id')::uuid))
         WHEN 'transport_fares' THEN (SELECT jsonb_build_object('stop', t.name, 'route', r.name) FROM transport_stops t JOIN transport_routes r ON r.id = t.route_id WHERE t.id = (p_row ->> 'stop_id')::uuid)
         WHEN 'transport_fare_charges' THEN jsonb_build_object('invoice_no', (SELECT invoice_no FROM fee_invoices WHERE id = (p_row ->> 'invoice_id')::uuid))
         WHEN 'transport_bookings' THEN jsonb_build_object('driver', (SELECT full_name FROM staff WHERE id = (p_row ->> 'driver_id')::uuid)) ELSE '{}' END END
$$;

-- =====================================================================
-- 2. Kilometres, and what a bus uses
-- =====================================================================

-- Everything that was written down about a bus with a day. meter: how many times the meter had
-- started again by then, since kilometres of two meters say nothing about each other.
CREATE OR REPLACE FUNCTION public.transport_readings(p_school_id UUID)
RETURNS TABLE (id UUID, bus_id UUID, day DATE, km INT, is_new_meter BOOLEAN, litres NUMERIC, meter BIGINT, made_at TIMESTAMPTZ)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT x.id, x.bus_id, x.day, x.km, x.is_new_meter, x.litres, count(*) FILTER (WHERE x.is_new_meter) OVER (PARTITION BY x.bus_id ORDER BY x.day, x.created_at, x.id), x.created_at
  FROM (SELECT f.id, f.bus_id, f.day, f.km, f.is_new_meter, f.litres, f.created_at FROM transport_fuel f WHERE f.school_id = p_school_id
        UNION ALL SELECT w.id, w.bus_id, w.day, w.km, w.is_new_meter, NULL, w.created_at FROM transport_work w WHERE w.school_id = p_school_id) x
$$;

-- km: driven between the first and the last reading in these days. fuel_km, fuel_litres: the same between
-- the first and the last fill with a reading; what went in at the first was for the road before it
CREATE OR REPLACE FUNCTION public.transport_usage(p_school_id UUID, p_from DATE, p_to DATE)
RETURNS TABLE (bus_id UUID, km BIGINT, fuel_km BIGINT, fuel_litres NUMERIC)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH r AS (SELECT * FROM transport_readings(p_school_id) WHERE day BETWEEN p_from AND p_to),
  m AS (
    SELECT r.bus_id, r.meter, max(r.km) - min(r.km) AS km, min(r.km) FILTER (WHERE r.litres IS NOT NULL) AS first_km, max(r.km) FILTER (WHERE r.litres IS NOT NULL) AS last_km,
      min(r.day) FILTER (WHERE r.litres IS NOT NULL AND r.km IS NOT NULL) AS first_day, max(r.day) FILTER (WHERE r.litres IS NOT NULL AND r.km IS NOT NULL) AS last_day
    FROM r GROUP BY r.bus_id, r.meter)
  SELECT m.bus_id, sum(m.km)::bigint, sum(m.last_km - m.first_km)::bigint,
    sum((SELECT sum(r.litres) FROM r WHERE r.bus_id = m.bus_id AND r.meter = m.meter AND (r.km > m.first_km OR (r.km IS NULL AND r.day > m.first_day AND r.day <= m.last_day))))
  FROM m GROUP BY m.bus_id
$$;

-- Stops when a reading cannot be right beside the others of that bus.
CREATE OR REPLACE FUNCTION public.transport_check_km(p_school_id UUID, p_id UUID, p_bus_id UUID, p_day DATE, p_km INT, p_is_new BOOLEAN)
RETURNS VOID
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_was  RECORD;
  v_next RECORD;
  v_made TIMESTAMPTZ := COALESCE((SELECT r.made_at FROM transport_readings(p_school_id) r WHERE r.id = p_id), now());
BEGIN
  IF p_km IS NULL THEN RETURN; END IF;
  -- The reading before this one. On the same day only a new meter counts: nobody writes the hour down.
  SELECT r.km, r.day INTO v_was FROM transport_readings(p_school_id) r WHERE r.bus_id = p_bus_id AND r.id <> p_id AND r.km IS NOT NULL
    AND (r.day < p_day OR (r.day = p_day AND r.is_new_meter AND r.made_at <= v_made)) ORDER BY r.day DESC, r.made_at DESC LIMIT 1;
  IF FOUND AND NOT p_is_new THEN
    IF p_km < v_was.km THEN RAISE EXCEPTION 'On % the meter said % km already. Look at the kilometres again', to_char(v_was.day, 'FMDD FMMonth YYYY'), to_char(v_was.km, 'FM9,999,999') USING HINT = 'new_meter'; END IF;
    IF p_km > v_was.km + 1000 * (p_day - v_was.day + 1) THEN RAISE EXCEPTION 'That is % km more than on %. Look at the kilometres again', to_char(p_km - v_was.km, 'FM9,999,999'), to_char(v_was.day, 'FMDD FMMonth YYYY') USING HINT = 'new_meter'; END IF;
  END IF;
  SELECT r.km, r.day, r.is_new_meter INTO v_next FROM transport_readings(p_school_id) r WHERE r.bus_id = p_bus_id AND r.id <> p_id AND r.km IS NOT NULL AND r.day > p_day ORDER BY r.day, r.made_at LIMIT 1;
  IF FOUND AND NOT v_next.is_new_meter AND p_km > v_next.km THEN
    RAISE EXCEPTION 'On %, later, the meter said only % km. Look at the kilometres again', to_char(v_next.day, 'FMDD FMMonth YYYY'), to_char(v_next.km, 'FM9,999,999');
  END IF;
END;
$$;

-- Every bus with its kilometres, its last service, and whether the next one is due: within two weeks or 500 km
CREATE OR REPLACE FUNCTION public.transport_services(p_school_id UUID)
RETURNS TABLE (bus_id UUID, km INT, km_day DATE, last_day DATE, last_km INT, next_day DATE, next_km INT, is_due BOOLEAN, is_over BOOLEAN)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT b.id, k.km, k.day, s.day, s.km, s.next_day, s.next_km,
    COALESCE(s.next_day <= transport_today() + 14, false) OR COALESCE(k.km >= s.next_km - 500, false), COALESCE(s.next_day < transport_today(), false) OR COALESCE(k.km > s.next_km, false)
  FROM transport_buses b
  LEFT JOIN LATERAL (SELECT r.km, r.day FROM transport_readings(p_school_id) r WHERE r.bus_id = b.id AND r.km IS NOT NULL ORDER BY r.day DESC, r.made_at DESC LIMIT 1) k ON true
  LEFT JOIN LATERAL (SELECT w.day, w.km, w.next_day, w.next_km FROM transport_work w WHERE w.bus_id = b.id AND w.kind = 'service' ORDER BY w.day DESC, w.created_at DESC LIMIT 1) s ON true
  WHERE b.school_id = p_school_id
$$;

-- =====================================================================
-- 3. Fuel, service and repairs
-- =====================================================================

-- The bill or the petty cash voucher that a note points to. NULL: none
CREATE OR REPLACE FUNCTION public.transport_paid_with(p_bill_id UUID, p_voucher_id UUID)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object('id', i.id, 'kind', 'bill', 'no', i.bill_no, 'ref', i.supplier_ref, 'who', s.name, 'day', i.bill_date, 'total', i.total, 'is_void', i.status = 'void')
  FROM supplier_invoices i JOIN suppliers s ON s.id = i.supplier_id WHERE i.id = p_bill_id
  UNION ALL
  SELECT jsonb_build_object('id', v.id, 'kind', 'voucher', 'no', v.voucher_no, 'ref', NULL, 'who', v.payee, 'day', v.expense_date, 'total', v.amount, 'is_void', v.status = 'voided')
  FROM expense_vouchers v WHERE v.id = p_voucher_id
  LIMIT 1
$$;

-- What was written down of the notes that point to a bill, together.
CREATE OR REPLACE FUNCTION public.transport_noted(p_bill_id UUID, p_voucher_id UUID)
RETURNS NUMERIC LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT COALESCE((SELECT sum(amount) FROM transport_fuel WHERE bill_id = p_bill_id OR voucher_id = p_voucher_id), 0) + COALESCE((SELECT sum(amount) FROM transport_work WHERE bill_id = p_bill_id OR voucher_id = p_voucher_id), 0)
$$;

-- fuel, work: what was written down in these days. buses: all of them, with their kilometres and their service,
-- and how far a litre takes them over the last half year. can_link: this school keeps its bills in Finance
CREATE OR REPLACE FUNCTION public.get_transport_costs(p_school_id UUID, p_from DATE, p_to DATE)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM transport_check(p_school_id, 'transport.see');
  IF p_from IS NULL OR p_to IS NULL OR p_to < p_from OR p_to > p_from + 366 THEN RAISE EXCEPTION 'Choose the days again: a year at most'; END IF;
  RETURN jsonb_build_object(
    'can_link', transport_can_charge(p_school_id),
    'buses', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', b.id, 'name', b.name, 'plate', b.plate, 'is_active', b.is_active, 'km', s.km, 'km_day', s.km_day, 'last_day', s.last_day, 'last_km', s.last_km, 'next_day', s.next_day, 'next_km', s.next_km,
                'is_due', s.is_due, 'is_over', s.is_over, 'insurance_until', b.insurance_until, 'inspection_until', b.inspection_until,
                'per_litre', CASE WHEN u.fuel_km > 0 AND u.fuel_litres > 0 THEN round(u.fuel_km / u.fuel_litres, 1) END) ORDER BY b.is_active DESC, lower(b.name)), '[]')
              FROM transport_buses b JOIN transport_services(p_school_id) s ON s.bus_id = b.id LEFT JOIN transport_usage(p_school_id, transport_today() - 183, transport_today()) u ON u.bus_id = b.id WHERE b.school_id = p_school_id),
    'fuel', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', f.id, 'bus_id', f.bus_id, 'day', f.day, 'litres', f.litres, 'amount', f.amount, 'km', f.km, 'is_new_meter', f.is_new_meter, 'place', f.place, 'note', f.note,
               'paid_with', transport_paid_with(f.bill_id, f.voucher_id), 'by', (SELECT st.full_name FROM staff st WHERE st.auth_user_id = f.created_by AND st.school_id = p_school_id LIMIT 1)) ORDER BY f.day DESC, f.created_at DESC), '[]')
             FROM transport_fuel f WHERE f.school_id = p_school_id AND f.day BETWEEN p_from AND p_to),
    'work', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', w.id, 'bus_id', w.bus_id, 'kind', w.kind, 'day', w.day, 'what', w.what, 'amount', w.amount, 'km', w.km, 'is_new_meter', w.is_new_meter, 'place', w.place, 'next_day', w.next_day, 'next_km', w.next_km, 'note', w.note,
               'paid_with', transport_paid_with(w.bill_id, w.voucher_id), 'by', (SELECT st.full_name FROM staff st WHERE st.auth_user_id = w.created_by AND st.school_id = p_school_id LIMIT 1)) ORDER BY w.day DESC, w.created_at DESC), '[]')
             FROM transport_work w WHERE w.school_id = p_school_id AND w.day BETWEEN p_from AND p_to));
END;
$$;

-- What fuel and work have in common: the bus, the day, the kilometres and the bill are looked at here.
CREATE OR REPLACE FUNCTION public.transport_check_cost(p_school_id UUID, p_id UUID, p_values JSONB)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_bus     UUID := NULLIF(p_values ->> 'bus_id', '')::uuid;
  v_day     DATE := NULLIF(p_values ->> 'day', '')::date;
  v_bill    UUID := NULLIF(p_values ->> 'bill_id', '')::uuid;
  v_voucher UUID := NULLIF(p_values ->> 'voucher_id', '')::uuid;
  v_paid    JSONB;
BEGIN
  PERFORM transport_check(p_school_id, 'transport.edit');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  IF EXISTS (SELECT 1 FROM transport_fuel WHERE id = p_id AND school_id <> p_school_id) OR EXISTS (SELECT 1 FROM transport_work WHERE id = p_id AND school_id <> p_school_id) THEN RAISE EXCEPTION 'This was not found' USING ERRCODE = '42501'; END IF;
  PERFORM 1 FROM transport_buses WHERE id = v_bus AND school_id = p_school_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Choose the bus'; END IF;
  IF v_day IS NULL THEN RAISE EXCEPTION 'Choose the day'; END IF;
  IF v_day > transport_today() THEN RAISE EXCEPTION 'That day is still to come'; END IF;
  IF v_day < transport_today() - 3660 THEN RAISE EXCEPTION 'That day is too long ago. Look at the year'; END IF;
  IF v_bill IS NOT NULL OR v_voucher IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM supplier_invoices WHERE id = v_bill AND school_id = p_school_id UNION ALL SELECT 1 FROM expense_vouchers WHERE id = v_voucher AND school_id = p_school_id) THEN RAISE EXCEPTION 'This bill was not found in Finance'; END IF;
    v_paid := transport_paid_with(v_bill, v_voucher);
    IF (v_paid ->> 'is_void')::boolean AND NOT EXISTS (SELECT 1 FROM transport_fuel WHERE id = p_id AND (bill_id = v_bill OR voucher_id = v_voucher) UNION ALL SELECT 1 FROM transport_work WHERE id = p_id AND (bill_id = v_bill OR voucher_id = v_voucher)) THEN
      RAISE EXCEPTION '% was made void in Finance', v_paid ->> 'no';
    END IF;
  END IF;
  PERFORM transport_check_km(p_school_id, p_id, v_bus, v_day, NULLIF(p_values ->> 'km', '')::int, COALESCE((p_values ->> 'is_new_meter')::boolean, false));
END;
$$;

CREATE OR REPLACE FUNCTION public.save_transport_fuel(p_school_id UUID, p_id UUID, p_values JSONB)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_litres NUMERIC := NULLIF(p_values ->> 'litres', '')::numeric;
  v_amount NUMERIC := NULLIF(p_values ->> 'amount', '')::numeric;
BEGIN
  PERFORM transport_check_cost(p_school_id, p_id, p_values);
  IF v_litres IS NULL OR round(v_litres, 2) <= 0 OR v_litres > 2000 THEN RAISE EXCEPTION 'Type how many litres went in'; END IF;
  IF v_amount IS NULL OR round(v_amount, 2) <= 0 OR v_amount > 10000000 THEN RAISE EXCEPTION 'Type what it cost'; END IF;
  INSERT INTO transport_fuel (id, school_id, bus_id, day, litres, amount, km, is_new_meter, place, bill_id, voucher_id, note, created_by)
  VALUES (p_id, p_school_id, (p_values ->> 'bus_id')::uuid, (p_values ->> 'day')::date, v_litres, v_amount, NULLIF(p_values ->> 'km', '')::int, COALESCE((p_values ->> 'is_new_meter')::boolean, false) AND NULLIF(p_values ->> 'km', '') IS NOT NULL,
    transport_text(p_values ->> 'place'), NULLIF(p_values ->> 'bill_id', '')::uuid, NULLIF(p_values ->> 'voucher_id', '')::uuid, transport_text(p_values ->> 'note'), auth.uid())
  ON CONFLICT (id) DO UPDATE SET bus_id = EXCLUDED.bus_id, day = EXCLUDED.day, litres = EXCLUDED.litres, amount = EXCLUDED.amount, km = EXCLUDED.km, is_new_meter = EXCLUDED.is_new_meter, place = EXCLUDED.place,
    bill_id = EXCLUDED.bill_id, voucher_id = EXCLUDED.voucher_id, note = EXCLUDED.note;
  RETURN p_id;
END;
$$;

-- Insurance and inspection with a last day also move that day on the bus, unless it is good for longer already.
CREATE OR REPLACE FUNCTION public.save_transport_work(p_school_id UUID, p_id UUID, p_values JSONB)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_kind   TEXT := p_values ->> 'kind';
  v_what   TEXT := transport_text(p_values ->> 'what');
  v_amount NUMERIC := NULLIF(p_values ->> 'amount', '')::numeric;
  v_bus    UUID := NULLIF(p_values ->> 'bus_id', '')::uuid;
  v_day    DATE := NULLIF(p_values ->> 'day', '')::date;
  v_km     INT := NULLIF(p_values ->> 'km', '')::int;
  v_until  DATE := CASE WHEN p_values ->> 'kind' IN ('service', 'insurance', 'inspection') THEN NULLIF(p_values ->> 'next_day', '')::date END;
  v_next   INT := CASE WHEN p_values ->> 'kind' = 'service' THEN NULLIF(p_values ->> 'next_km', '')::int END;
BEGIN
  PERFORM transport_check_cost(p_school_id, p_id, p_values);
  IF COALESCE(v_kind, '') NOT IN ('service', 'repair', 'tyres', 'insurance', 'inspection', 'other') THEN RAISE EXCEPTION 'Choose what kind it is'; END IF;
  IF v_what IS NULL THEN RAISE EXCEPTION 'Say what was done'; END IF;
  IF v_amount < 0 OR v_amount > 100000000 THEN RAISE EXCEPTION 'Look at the amount again'; END IF;
  IF v_until <= v_day THEN RAISE EXCEPTION '%', CASE v_kind WHEN 'service' THEN 'The next service comes after this one' ELSE 'The last day comes after the day it was paid' END; END IF;
  IF v_next <= v_km THEN RAISE EXCEPTION 'The next service is at more kilometres than this one'; END IF;
  INSERT INTO transport_work (id, school_id, bus_id, kind, day, what, amount, km, is_new_meter, place, next_day, next_km, bill_id, voucher_id, note, created_by)
  VALUES (p_id, p_school_id, v_bus, v_kind, v_day, v_what, v_amount, v_km, COALESCE((p_values ->> 'is_new_meter')::boolean, false) AND v_km IS NOT NULL, transport_text(p_values ->> 'place'), v_until, v_next,
    NULLIF(p_values ->> 'bill_id', '')::uuid, NULLIF(p_values ->> 'voucher_id', '')::uuid, transport_text(p_values ->> 'note'), auth.uid())
  ON CONFLICT (id) DO UPDATE SET bus_id = EXCLUDED.bus_id, kind = EXCLUDED.kind, day = EXCLUDED.day, what = EXCLUDED.what, amount = EXCLUDED.amount, km = EXCLUDED.km, is_new_meter = EXCLUDED.is_new_meter, place = EXCLUDED.place,
    next_day = EXCLUDED.next_day, next_km = EXCLUDED.next_km, bill_id = EXCLUDED.bill_id, voucher_id = EXCLUDED.voucher_id, note = EXCLUDED.note;
  IF v_kind = 'insurance' THEN UPDATE transport_buses SET insurance_until = v_until WHERE id = v_bus AND (insurance_until IS NULL OR insurance_until < v_until);
  ELSIF v_kind = 'inspection' THEN UPDATE transport_buses SET inspection_until = v_until WHERE id = v_bus AND (inspection_until IS NULL OR inspection_until < v_until);
  END IF;
  RETURN p_id;
END;
$$;

-- A note that was wrong goes. The audit log keeps what it said.
CREATE OR REPLACE FUNCTION public.remove_transport_cost(p_school_id UUID, p_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM transport_check(p_school_id, 'transport.edit');
  DELETE FROM transport_fuel WHERE id = p_id AND school_id = p_school_id;
  DELETE FROM transport_work WHERE id = p_id AND school_id = p_school_id;
END;
$$;

-- The bills and vouchers of Finance that a note can point to. Who sees Finance looks among all of them; the
-- transport office finds one by its whole number, ours or that of the supplier. noted: what points to it already
CREATE OR REPLACE FUNCTION public.find_transport_bills(p_school_id UUID, p_text TEXT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_all   BOOLEAN := transport_has(p_school_id, 'finance.see');
  v_text  TEXT := lower(COALESCE(transport_text(p_text), ''));
  v_words TEXT[] := regexp_split_to_array(lower(COALESCE(transport_text(p_text), '')), ' ');
BEGIN
  PERFORM transport_check(p_school_id, 'transport.edit');
  IF NOT transport_can_charge(p_school_id) OR (v_text = '' AND NOT v_all) THEN RETURN '[]'; END IF;
  RETURN (
    SELECT COALESCE(jsonb_agg(x.paid || jsonb_build_object('noted', x.noted) ORDER BY x.day DESC, x.no DESC), '[]') FROM (
      SELECT transport_paid_with(y.bill, y.voucher) AS paid, transport_noted(y.bill, y.voucher) AS noted, y.day, y.no FROM (
        SELECT i.id AS bill, NULL::uuid AS voucher, i.bill_date AS day, i.bill_no AS no, i.supplier_ref AS ref, lower(concat_ws(' ', i.bill_no, i.supplier_ref, s.name, i.memo)) AS words
        FROM supplier_invoices i JOIN suppliers s ON s.id = i.supplier_id WHERE i.school_id = p_school_id AND i.status NOT IN ('draft', 'void')
        UNION ALL
        SELECT NULL, v.id, v.expense_date, v.voucher_no, NULL, lower(concat_ws(' ', v.voucher_no, v.payee, v.description)) FROM expense_vouchers v WHERE v.school_id = p_school_id AND v.status = 'active'
      ) y
      WHERE CASE WHEN v_all THEN NOT EXISTS (SELECT 1 FROM unnest(v_words) w WHERE position(w IN y.words) = 0) ELSE v_text IN (lower(y.no), lower(y.ref)) END
      ORDER BY y.day DESC, y.no DESC LIMIT 8) x
  );
END;
$$;

-- The licence or the PSV badge of someone in the crew was renewed.
CREATE OR REPLACE FUNCTION public.renew_transport_paper(p_school_id UUID, p_staff_id UUID, p_kind TEXT, p_until DATE, p_no TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_job TEXT;
BEGIN
  PERFORM transport_check(p_school_id, 'transport.setup');
  SELECT job INTO v_job FROM transport_crew WHERE staff_id = p_staff_id AND school_id = p_school_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'This person is not in the crew any more' USING ERRCODE = '42501'; END IF;
  IF p_kind NOT IN ('licence', 'badge') OR (p_kind = 'licence' AND v_job <> 'driver') THEN RAISE EXCEPTION 'Choose the paper again'; END IF;
  IF p_until IS NULL THEN RAISE EXCEPTION 'Choose until when it is good'; END IF;
  IF p_until < transport_today() THEN RAISE EXCEPTION 'That day has passed'; END IF;
  IF length(p_no) > 40 THEN RAISE EXCEPTION 'A number of 40 letters at most'; END IF;
  IF p_kind = 'licence' THEN UPDATE transport_crew SET licence_until = p_until, licence_no = transport_text(p_no) WHERE staff_id = p_staff_id;
  ELSE UPDATE transport_crew SET badge_until = p_until, badge_no = transport_text(p_no) WHERE staff_id = p_staff_id; END IF;
END;
$$;

-- =====================================================================
-- 4. A bus for a match or an outing
-- =====================================================================

CREATE OR REPLACE FUNCTION public.transport_when(p_at TIMESTAMP)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT to_char(p_at, 'FMDD FMMonth') || ', ' || to_char(p_at, 'FMHH12:MI am') $$;

-- The school runs of a bus that fall in this time, as sentences about it: it has learners then, on a school day.
-- The times are those of its stops and of the school; where they are not written down, the usual ones.
CREATE OR REPLACE FUNCTION public.transport_runs_in(p_bus_id UUID, p_starts TIMESTAMP, p_ends TIMESTAMP)
RETURNS TEXT[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH bus AS (
    SELECT b.school_id, (r.x ->> 'morning')::int AS morning, (r.x ->> 'afternoon')::int AS afternoon,
      COALESCE(min(t.morning), s.arrive_at - interval '1 hour', '06:00') AS m1, COALESCE(s.arrive_at, max(t.morning) + interval '15 minutes', '08:00') AS m2,
      COALESCE(s.leave_at, min(t.afternoon) - interval '15 minutes', '16:00') AS a1, COALESCE(max(t.afternoon), s.leave_at + interval '1 hour', '18:00') AS a2
    FROM transport_buses b CROSS JOIN LATERAL (SELECT transport_riders(b.id) AS x) r
    LEFT JOIN transport_stops t ON t.route_id = b.route_id AND t.is_active LEFT JOIN transport_settings s ON s.school_id = b.school_id
    WHERE b.id = p_bus_id GROUP BY b.school_id, r.x, s.arrive_at, s.leave_at),
  runs AS (
    SELECT d::date + v.a AS a, d::date + v.b AS b, v.n, v.words
    FROM bus CROSS JOIN generate_series(p_starts::date, p_ends::date, interval '1 day') d
    CROSS JOIN LATERAL (VALUES (bus.m1, bus.m2, bus.morning, 'to school'), (bus.a1, bus.a2, bus.afternoon, 'home')) v(a, b, n, words)
    WHERE v.n > 0 AND d::date + v.a < p_ends AND d::date + v.b > p_starts AND transport_is_school_day(bus.school_id, d::date))
  SELECT CASE WHEN count(*) > 2 THEN ARRAY[format('It has %s school runs in that time, with up to %s', count(*), CASE max(n) WHEN 1 THEN '1 learner' ELSE max(n) || ' learners' END)]
    ELSE COALESCE(array_agg(format('It takes %s %s on %s to %s', CASE n WHEN 1 THEN '1 learner' ELSE n || ' learners' END, words, transport_when(a), to_char(b, 'FMHH12:MI am')) ORDER BY a), '{}') END
  FROM runs
$$;

-- What speaks against this bus, or this driver, for a trip: no: it cannot be. mind: it can, if someone has seen to it
CREATE OR REPLACE FUNCTION public.transport_against_bus(p_id UUID, p_bus_id UUID, p_starts TIMESTAMP, p_ends TIMESTAMP, p_people INT, OUT no TEXT[], OUT mind TEXT[])
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT ARRAY(SELECT format('It is away for “%s” until %s', k.what, transport_when(k.ends)) FROM transport_bookings k WHERE k.bus_id = b.id AND k.id <> p_id AND k.state = 'booked' AND k.starts < p_ends AND k.ends > p_starts ORDER BY k.starts LIMIT 2)
      || CASE WHEN p_people > b.seats THEN ARRAY[format('It has %s', CASE b.seats WHEN 1 THEN '1 seat' ELSE b.seats || ' seats' END)] ELSE '{}' END,
    transport_runs_in(b.id, p_starts, p_ends)
      || CASE WHEN b.insurance_until < p_ends::date THEN ARRAY['Its insurance ends on ' || to_char(b.insurance_until, 'FMDD FMMonth YYYY')] ELSE '{}' END
      || CASE WHEN b.inspection_until < p_ends::date THEN ARRAY['Its inspection ends on ' || to_char(b.inspection_until, 'FMDD FMMonth YYYY')] ELSE '{}' END
  FROM transport_buses b WHERE b.id = p_bus_id
$$;

-- p_bus_id: the bus they are to drive. When it is not their own, their own has no driver for its school runs
CREATE OR REPLACE FUNCTION public.transport_against_driver(p_id UUID, p_staff_id UUID, p_bus_id UUID, p_starts TIMESTAMP, p_ends TIMESTAMP, OUT no TEXT[], OUT mind TEXT[])
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT ARRAY(SELECT format('%s drives for “%s” until %s', st.full_name, k.what, transport_when(k.ends)) FROM transport_bookings k WHERE k.driver_id = c.staff_id AND k.id <> p_id AND k.state = 'booked' AND k.starts < p_ends AND k.ends > p_starts ORDER BY k.starts LIMIT 2),
    CASE WHEN c.bus_id IS DISTINCT FROM p_bus_id AND cardinality(transport_runs_in(c.bus_id, p_starts, p_ends)) > 0 THEN ARRAY[format('%s drives the school run of %s in that time', st.full_name, (SELECT name FROM transport_buses WHERE id = c.bus_id))] ELSE '{}' END
      || CASE WHEN c.licence_until < p_ends::date THEN ARRAY[format('The licence of %s ends on %s', st.full_name, to_char(c.licence_until, 'FMDD FMMonth YYYY'))] ELSE '{}' END
  FROM transport_crew c JOIN staff st ON st.id = c.staff_id WHERE c.staff_id = p_staff_id AND c.job = 'driver'
$$;

-- One booking, as the pages show it. match: what became of the match since
CREATE OR REPLACE FUNCTION public.transport_booking_row(p_booking transport_bookings)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object('id', p_booking.id, 'state', p_booking.state, 'fixture_id', p_booking.fixture_id, 'what', p_booking.what, 'place', p_booking.place,
    'starts', to_char(p_booking.starts, 'YYYY-MM-DD"T"HH24:MI'), 'ends', to_char(p_booking.ends, 'YYYY-MM-DD"T"HH24:MI'), 'people', p_booking.people, 'contact', p_booking.contact, 'note', p_booking.note, 'reason', p_booking.reason,
    'bus_id', p_booking.bus_id, 'bus', (SELECT name FROM transport_buses WHERE id = p_booking.bus_id), 'plate', (SELECT plate FROM transport_buses WHERE id = p_booking.bus_id),
    'driver_id', p_booking.driver_id, 'driver', (SELECT full_name FROM staff WHERE id = p_booking.driver_id), 'driver_phone', (SELECT phone FROM staff WHERE id = p_booking.driver_id),
    'asked_by', (SELECT full_name FROM staff WHERE auth_user_id = p_booking.asked_by AND school_id = p_booking.school_id LIMIT 1), 'is_mine', COALESCE(p_booking.asked_by = auth.uid(), false),
    'match', (SELECT jsonb_build_object('day', f.day, 'starts', left(f.starts::text, 5), 'is_off', f.cancelled_at IS NOT NULL, 'has_moved', f.day NOT BETWEEN p_booking.starts::date AND p_booking.ends::date) FROM sport_fixtures f WHERE f.id = p_booking.fixture_id))
$$;

CREATE OR REPLACE FUNCTION public.transport_fixture_words(p_fixture sport_fixtures)
RETURNS TEXT LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT left(COALESCE(sport_squad_words(p_fixture.squad_id), (SELECT name FROM sports WHERE id = p_fixture.sport_id)) || ': ' || sport_fixture_title(p_fixture.stage, p_fixture.name, p_fixture.opponent), 160) $$;

-- bookings: those that touch these days, and all that wait for a bus. matches: away, in these days and still to
-- come, without a bus. NULL: this school does not use Sports
CREATE OR REPLACE FUNCTION public.get_transport_bookings(p_school_id UUID, p_from DATE, p_to DATE)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM transport_check(p_school_id, 'transport.see');
  IF p_from IS NULL OR p_to IS NULL OR p_to < p_from OR p_to > p_from + 366 THEN RAISE EXCEPTION 'Choose the days again: a year at most'; END IF;
  RETURN jsonb_build_object(
    'bookings', (SELECT COALESCE(jsonb_agg(transport_booking_row(k) ORDER BY k.starts, k.created_at), '[]') FROM transport_bookings k
                 WHERE k.school_id = p_school_id AND ((k.starts < p_to + 1 AND k.ends >= p_from) OR (k.state = 'asked' AND k.ends >= transport_today()))),
    'matches', CASE WHEN EXISTS (SELECT 1 FROM school_registrations WHERE id = p_school_id AND departments @> ARRAY['sports']) THEN
      (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', f.id, 'what', transport_fixture_words(f), 'day', f.day, 'starts', left(f.starts::text, 5), 'minutes', f.minutes, 'place', f.location,
          'picked', (SELECT count(DISTINCT e.student_id) FROM sport_entries e WHERE e.fixture_id = f.id)) ORDER BY f.day, f.starts), '[]')
       FROM sport_fixtures f WHERE f.school_id = p_school_id AND f.is_away AND f.cancelled_at IS NULL AND f.day BETWEEN GREATEST(p_from, transport_today()) AND p_to
         AND NOT EXISTS (SELECT 1 FROM transport_bookings k WHERE k.fixture_id = f.id AND k.state IN ('asked', 'booked'))) END);
END;
$$;

-- Which buses and drivers are free for a trip. p_id: the booking itself, which does not stand in its own way
CREATE OR REPLACE FUNCTION public.get_transport_free(p_school_id UUID, p_id UUID, p_starts TIMESTAMP, p_ends TIMESTAMP, p_people INT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM transport_check(p_school_id, 'transport.edit');
  IF p_starts IS NULL OR p_ends IS NULL OR p_ends <= p_starts OR p_ends > p_starts + interval '14 days' THEN RAISE EXCEPTION 'Look at the days and the times again: two weeks at most'; END IF;
  RETURN jsonb_build_object(
    'buses', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', b.id, 'name', b.name, 'plate', b.plate, 'seats', b.seats, 'driver_id', (SELECT c.staff_id FROM transport_crew c WHERE c.bus_id = b.id AND c.job = 'driver' LIMIT 1), 'no', a.no, 'mind', a.mind)
                ORDER BY cardinality(a.no) > 0, cardinality(a.mind) > 0, b.seats, lower(b.name)), '[]')
              FROM transport_buses b CROSS JOIN LATERAL transport_against_bus(COALESCE(p_id, gen_random_uuid()), b.id, p_starts, p_ends, p_people) a WHERE b.school_id = p_school_id AND b.is_active),
    'drivers', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', c.staff_id, 'name', st.full_name, 'bus_id', c.bus_id, 'no', a.no) ORDER BY cardinality(a.no) > 0, lower(st.full_name)), '[]')
                FROM transport_crew c JOIN staff st ON st.id = c.staff_id CROSS JOIN LATERAL transport_against_driver(COALESCE(p_id, gen_random_uuid()), c.staff_id, NULL, p_starts, p_ends) a WHERE c.school_id = p_school_id AND c.job = 'driver'));
END;
$$;

-- Books a bus, changes a booking, or gives a bus to who asked for one. p_values.is_sure: what is to be minded was read
CREATE OR REPLACE FUNCTION public.save_transport_booking(p_school_id UUID, p_id UUID, p_values JSONB)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_was     transport_bookings;
  v_fixture sport_fixtures;
  v_what    TEXT := transport_text(p_values ->> 'what');
  v_starts  TIMESTAMP := NULLIF(p_values ->> 'starts', '')::timestamp;
  v_ends    TIMESTAMP := NULLIF(p_values ->> 'ends', '')::timestamp;
  v_people  INT := NULLIF(p_values ->> 'people', '')::int;
  v_bus     UUID := NULLIF(p_values ->> 'bus_id', '')::uuid;
  v_driver  UUID := NULLIF(p_values ->> 'driver_id', '')::uuid;
  v_name    TEXT;
  v_against RECORD;
  v_mind    TEXT[];
BEGIN
  PERFORM transport_check(p_school_id, 'transport.edit');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  SELECT * INTO v_was FROM transport_bookings WHERE id = p_id FOR UPDATE;
  IF FOUND AND v_was.school_id <> p_school_id THEN RAISE EXCEPTION 'This booking was not found' USING ERRCODE = '42501'; END IF;
  IF v_was.state IN ('refused', 'cancelled') THEN RAISE EXCEPTION 'This was called off in the meantime. Make a new booking' USING HINT = 'changed'; END IF;
  IF v_what IS NULL THEN RAISE EXCEPTION 'Say what the bus is for'; END IF;
  IF v_starts IS NULL OR v_ends IS NULL THEN RAISE EXCEPTION 'Say when the bus leaves, and when it is back'; END IF;
  IF v_ends <= v_starts THEN RAISE EXCEPTION 'The bus is back later than it leaves'; END IF;
  IF v_ends > v_starts + interval '14 days' THEN RAISE EXCEPTION 'Two weeks at most. Make another booking for the rest'; END IF;
  IF v_starts < transport_today() - 60 OR v_starts > transport_today() + 400 THEN RAISE EXCEPTION 'Look at the day again'; END IF;
  IF v_people NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'Look at how many travel'; END IF;
  IF NULLIF(p_values ->> 'fixture_id', '') IS NOT NULL THEN
    SELECT * INTO v_fixture FROM sport_fixtures WHERE id = (p_values ->> 'fixture_id')::uuid AND school_id = p_school_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'This match was not found'; END IF;
    IF v_fixture.cancelled_at IS NOT NULL THEN RAISE EXCEPTION 'This match was called off'; END IF;
  END IF;
  -- One at a time for a bus and for a driver, so that two people cannot book them at once.
  SELECT name INTO v_name FROM transport_buses WHERE id = v_bus AND school_id = p_school_id AND is_active FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Choose the bus'; END IF;
  SELECT * INTO v_against FROM transport_against_bus(p_id, v_bus, v_starts, v_ends, v_people);
  IF cardinality(v_against.no) > 0 THEN RAISE EXCEPTION '%: %', v_name, lower(left(v_against.no[1], 1)) || substr(v_against.no[1], 2) USING HINT = 'taken'; END IF;
  v_mind := v_against.mind;
  IF v_driver IS NOT NULL THEN
    PERFORM 1 FROM transport_crew WHERE staff_id = v_driver AND school_id = p_school_id AND job = 'driver' FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'This driver is not in the crew any more. Choose another'; END IF;
    SELECT * INTO v_against FROM transport_against_driver(p_id, v_driver, v_bus, v_starts, v_ends);
    IF cardinality(v_against.no) > 0 THEN RAISE EXCEPTION '%', v_against.no[1] USING HINT = 'taken'; END IF;
    v_mind := v_mind || v_against.mind;
  END IF;
  IF cardinality(v_mind) > 0 AND NOT COALESCE((p_values ->> 'is_sure')::boolean, false) THEN RAISE EXCEPTION '%', array_to_string(v_mind, '. ') USING HINT = 'sure'; END IF;
  INSERT INTO transport_bookings (id, school_id, state, fixture_id, what, place, starts, ends, people, contact, note, bus_id, driver_id, created_by)
  VALUES (p_id, p_school_id, 'booked', v_fixture.id, v_what, transport_text(p_values ->> 'place'), v_starts, v_ends, v_people, transport_text(p_values ->> 'contact'), transport_text(p_values ->> 'note'), v_bus, v_driver, auth.uid())
  ON CONFLICT (id) DO UPDATE SET state = 'booked', fixture_id = EXCLUDED.fixture_id, what = EXCLUDED.what, place = EXCLUDED.place, starts = EXCLUDED.starts, ends = EXCLUDED.ends, people = EXCLUDED.people, contact = EXCLUDED.contact,
    note = EXCLUDED.note, bus_id = EXCLUDED.bus_id, driver_id = EXCLUDED.driver_id;
  RETURN p_id;
END;
$$;

-- Nobody goes after all, or there is no bus for who asked: then the reason is for them.
CREATE OR REPLACE FUNCTION public.cancel_transport_booking(p_school_id UUID, p_id UUID, p_reason TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_was    transport_bookings;
  v_reason TEXT := transport_text(p_reason);
BEGIN
  PERFORM transport_check(p_school_id, 'transport.edit');
  SELECT * INTO v_was FROM transport_bookings WHERE id = p_id AND school_id = p_school_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'This booking was not found' USING ERRCODE = '42501'; END IF;
  IF v_was.state IN ('refused', 'cancelled') THEN RETURN v_was.state; END IF; -- it is so already
  IF v_was.state = 'asked' AND v_reason IS NULL THEN RAISE EXCEPTION 'Say why there is no bus. The coach reads it'; END IF;
  UPDATE transport_bookings SET state = CASE state WHEN 'asked' THEN 'refused' ELSE 'cancelled' END, reason = v_reason WHERE id = p_id RETURNING state INTO v_was.state;
  RETURN v_was.state;
END;
$$;

-- For the page of a match in Sports. NULL: this school has no bus in the app, or the person does not see the match
CREATE OR REPLACE FUNCTION public.get_transport_fixture(p_school_id UUID, p_fixture_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_fixture sport_fixtures;
  v_mine    UUID[] := ARRAY(SELECT sport_my_squads());
BEGIN
  IF NOT EXISTS (SELECT 1 FROM school_registrations WHERE id = p_school_id AND departments @> ARRAY['transport', 'sports']) OR NOT EXISTS (SELECT 1 FROM transport_buses WHERE school_id = p_school_id AND is_active) THEN RETURN NULL; END IF;
  SELECT * INTO v_fixture FROM sport_fixtures WHERE id = p_fixture_id AND school_id = p_school_id;
  IF NOT FOUND OR NOT sport_has(p_school_id, 'sports.own') OR NOT sport_sees_fixture(v_fixture, sport_has(p_school_id, 'sports.see'), v_mine, sport_coached(p_school_id)) THEN RETURN NULL; END IF;
  RETURN jsonb_build_object(
    'may_ask', v_fixture.is_away AND v_fixture.cancelled_at IS NULL AND v_fixture.day >= transport_today() AND (sport_has(p_school_id, 'sports.edit') OR COALESCE(v_fixture.squad_id = ANY (v_mine), false)),
    'bookings', (SELECT COALESCE(jsonb_agg(transport_booking_row(k) ORDER BY k.starts, k.created_at), '[]') FROM transport_bookings k WHERE k.fixture_id = p_fixture_id AND k.state <> 'cancelled'));
END;
$$;

-- The coach asks for a bus, or changes what was asked while nobody has answered.
CREATE OR REPLACE FUNCTION public.ask_transport_bus(p_school_id UUID, p_id UUID, p_fixture_id UUID, p_values JSONB)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_fixture sport_fixtures := sport_fixture_of(p_school_id, p_fixture_id); -- stops who does not work with this match
  v_was     transport_bookings;
  v_starts  TIMESTAMP := NULLIF(p_values ->> 'starts', '')::timestamp;
  v_ends    TIMESTAMP := NULLIF(p_values ->> 'ends', '')::timestamp;
  v_people  INT := NULLIF(p_values ->> 'people', '')::int;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM school_registrations WHERE id = p_school_id AND departments @> ARRAY['transport']) THEN RAISE EXCEPTION 'This school does not use Transport in the app' USING ERRCODE = '42501'; END IF;
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  SELECT * INTO v_was FROM transport_bookings WHERE id = p_id FOR UPDATE;
  IF FOUND AND v_was.fixture_id IS DISTINCT FROM p_fixture_id THEN RAISE EXCEPTION 'This booking was not found' USING ERRCODE = '42501'; END IF;
  IF v_was.state <> 'asked' THEN RAISE EXCEPTION 'The transport office has answered in the meantime' USING HINT = 'changed'; END IF;
  IF v_starts IS NULL OR v_ends IS NULL THEN RAISE EXCEPTION 'Say when the bus leaves, and when it is back'; END IF;
  IF v_ends <= v_starts THEN RAISE EXCEPTION 'The bus is back later than it leaves'; END IF;
  IF v_ends > v_starts + interval '14 days' THEN RAISE EXCEPTION 'Two weeks at most'; END IF;
  IF v_starts < transport_today() THEN RAISE EXCEPTION 'That day has passed'; END IF;
  IF v_fixture.day NOT BETWEEN v_starts::date AND v_ends::date THEN RAISE EXCEPTION 'The match is on %. The bus leaves before it and is back after it', to_char(v_fixture.day, 'FMDD FMMonth'); END IF;
  IF v_people IS NULL OR v_people NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'Say how many travel'; END IF;
  INSERT INTO transport_bookings (id, school_id, state, fixture_id, what, place, starts, ends, people, contact, note, asked_by, created_by)
  VALUES (p_id, p_school_id, 'asked', p_fixture_id, transport_fixture_words(v_fixture), v_fixture.location, v_starts, v_ends, v_people,
    left((SELECT concat_ws(', ', full_name, phone) FROM staff WHERE auth_user_id = auth.uid() AND school_id = p_school_id LIMIT 1), 80), transport_text(p_values ->> 'note'), auth.uid(), auth.uid())
  ON CONFLICT (id) DO UPDATE SET starts = EXCLUDED.starts, ends = EXCLUDED.ends, people = EXCLUDED.people, note = EXCLUDED.note;
  RETURN p_id;
END;
$$;

-- The coach does not need the bus any more. Once one is booked, the transport office is told by hand
CREATE OR REPLACE FUNCTION public.withdraw_transport_ask(p_school_id UUID, p_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_was transport_bookings;
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  SELECT * INTO v_was FROM transport_bookings WHERE id = p_id AND school_id = p_school_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'This booking was not found' USING ERRCODE = '42501'; END IF;
  IF v_was.asked_by IS DISTINCT FROM auth.uid() THEN PERFORM sport_fixture_of(p_school_id, v_was.fixture_id); END IF; -- stops who does not work with this match
  IF v_was.state = 'cancelled' THEN RETURN; END IF;
  IF v_was.state <> 'asked' THEN RAISE EXCEPTION 'The transport office has answered in the meantime. Call them' USING HINT = 'changed'; END IF;
  UPDATE transport_bookings SET state = 'cancelled' WHERE id = p_id;
END;
$$;

-- =====================================================================
-- 5. For Home, and the reports
-- =====================================================================

-- services: due soon, or late. asked: how many wait for a bus. stale: booked for a match that was called off or
-- moved. next: what the buses do beside the school run in the coming week
CREATE OR REPLACE FUNCTION public.get_transport_vehicle_figures(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM transport_check(p_school_id, 'transport.see');
  RETURN jsonb_build_object(
    'services', (SELECT COALESCE(jsonb_agg(jsonb_build_object('bus', b.name, 'bus_id', b.id, 'next_day', s.next_day, 'next_km', s.next_km, 'km', s.km, 'is_over', s.is_over) ORDER BY s.is_over DESC, s.next_day, lower(b.name)), '[]')
                 FROM transport_services(p_school_id) s JOIN transport_buses b ON b.id = s.bus_id WHERE b.is_active AND s.is_due),
    'asked', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', k.id, 'what', k.what, 'starts', to_char(k.starts, 'YYYY-MM-DD"T"HH24:MI'), 'ends', to_char(k.ends, 'YYYY-MM-DD"T"HH24:MI')) ORDER BY k.starts), '[]') FROM transport_bookings k WHERE k.school_id = p_school_id AND k.state = 'asked' AND k.ends >= transport_today()),
    'stale', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', k.id, 'what', k.what, 'bus', b.name, 'is_off', f.cancelled_at IS NOT NULL) ORDER BY k.starts), '[]')
              FROM transport_bookings k JOIN transport_buses b ON b.id = k.bus_id JOIN sport_fixtures f ON f.id = k.fixture_id
              WHERE k.school_id = p_school_id AND k.state = 'booked' AND k.ends >= transport_today() AND (f.cancelled_at IS NOT NULL OR f.day NOT BETWEEN k.starts::date AND k.ends::date)),
    'next', (SELECT COALESCE(jsonb_agg(transport_booking_row(k) ORDER BY k.starts), '[]') FROM transport_bookings k WHERE k.school_id = p_school_id AND k.state = 'booked' AND k.ends >= transport_today() AND k.starts < transport_today() + 8));
END;
$$;

-- The lists behind Transport reports.
--   riders    each learner: the trips they were on the list of, and how many they rode
--   late      buses: how punctual each was, morning and afternoon. trips: the ones that were 10 minutes late or more
--   absences  who did not come, on which day, and whether anybody had said so
--   costs     buses: what each cost and how far it drove. months: the same month by month
--   bills     the bills of Finance that notes of these days point to, and what was noted without one
CREATE OR REPLACE FUNCTION public.get_transport_report(p_school_id UUID, p_kind TEXT, p_from DATE, p_to DATE)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM transport_check(p_school_id, 'transport.see');
  IF p_from IS NULL OR p_to IS NULL OR p_to < p_from OR p_to > p_from + 366 THEN RAISE EXCEPTION 'Choose the days again: a year at most'; END IF;
  IF p_kind = 'riders' THEN
    RETURN (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('id', s.id, 'name', transport_name(s.first_name, s.last_name), 'adm_no', s.adm_no, 'level_id', s.level_id, 'stream', t.name, 'bus', q.bus, 'trips', q.n, 'rode', q.rode, 'absent', q.absent, 'unmarked', q.n - q.rode - q.absent)
        ORDER BY lower(transport_name(s.first_name, s.last_name)), s.adm_no), '[]')
      FROM (SELECT l.student_id, count(*) AS n, count(*) FILTER (WHERE l.state IN ('onBoard', 'dropped')) AS rode, count(*) FILTER (WHERE l.state = 'absent') AS absent, string_agg(DISTINCT b.name, ', ') AS bus
            FROM transport_trips t JOIN transport_trip_learners l ON l.trip_id = t.id JOIN transport_buses b ON b.id = t.bus_id
            WHERE t.school_id = p_school_id AND t.day BETWEEN p_from AND p_to AND t.state <> 'active' GROUP BY l.student_id) q
      JOIN students s ON s.id = q.student_id LEFT JOIN streams t ON t.id = s.stream_id);
  ELSIF p_kind = 'late' THEN
    RETURN jsonb_build_object(
      'buses', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', x.bus_id || x.half, 'bus', b.name, 'half', x.half, 'trips', x.n, 'timed', x.timed, 'late', x.late, 'minutes', x.minutes, 'most', x.most) ORDER BY lower(b.name), x.half DESC), '[]')
        FROM (SELECT bus_id, half, count(*) AS n, count(late_minutes) AS timed, count(*) FILTER (WHERE late_minutes >= 10) AS late, round(avg(late_minutes)) AS minutes, max(late_minutes) AS most
              FROM transport_trips WHERE school_id = p_school_id AND day BETWEEN p_from AND p_to AND state <> 'active' GROUP BY bus_id, half) x JOIN transport_buses b ON b.id = x.bus_id),
      'trips', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', t.id, 'day', t.day, 'half', t.half, 'bus', b.name, 'route', r.name, 'late', t.late_minutes, 'started_at', t.started_at, 'ended_at', t.ended_at) ORDER BY t.day DESC, t.started_at DESC), '[]')
        FROM transport_trips t JOIN transport_buses b ON b.id = t.bus_id LEFT JOIN transport_routes r ON r.id = t.route_id WHERE t.school_id = p_school_id AND t.day BETWEEN p_from AND p_to AND t.state <> 'active' AND t.late_minutes >= 10));
  ELSIF p_kind = 'absences' THEN
    RETURN (
      WITH seen AS (
        SELECT l.student_id, t.day, bool_or(t.half = 'morning') AS morning, bool_or(t.half = 'afternoon') AS afternoon, min(b.name) AS bus
        FROM transport_trips t JOIN transport_trip_learners l ON l.trip_id = t.id AND l.state = 'absent' JOIN transport_buses b ON b.id = t.bus_id
        WHERE t.school_id = p_school_id AND t.day BETWEEN p_from AND p_to AND t.state <> 'active' GROUP BY l.student_id, t.day),
      said AS (SELECT * FROM transport_absences WHERE school_id = p_school_id AND day BETWEEN p_from AND LEAST(p_to, transport_today()))
      SELECT COALESCE(jsonb_agg(jsonb_build_object('id', s.id || x.day::text, 'student_id', s.id, 'name', transport_name(s.first_name, s.last_name), 'adm_no', s.adm_no, 'level_id', s.level_id, 'stream', t.name, 'day', x.day, 'morning', x.morning, 'afternoon', x.afternoon,
          'bus', COALESCE(x.bus, (SELECT b.name FROM transport_ways w JOIN transport_buses b ON b.id = w.bus_id WHERE w.student_id = s.id AND w.from_day <= x.day AND (w.to_day IS NULL OR w.to_day >= x.day) ORDER BY w.from_day DESC LIMIT 1)),
          'said', x.said, 'reason', x.reason) ORDER BY x.day DESC, lower(transport_name(s.first_name, s.last_name))), '[]')
      FROM (SELECT COALESCE(a.student_id, b.student_id) AS student_id, COALESCE(a.day, b.day) AS day, COALESCE(a.morning, false) OR COALESCE(b.morning, false) AS morning, COALESCE(a.afternoon, false) OR COALESCE(b.afternoon, false) AS afternoon, a.bus,
              CASE WHEN b.id IS NULL THEN 'nobody' WHEN b.told_by IS NOT NULL THEN 'parent' ELSE 'office' END AS said, b.reason
            FROM seen a FULL JOIN said b ON b.student_id = a.student_id AND b.day = a.day) x
      JOIN students s ON s.id = x.student_id LEFT JOIN streams t ON t.id = s.stream_id);
  ELSIF p_kind = 'costs' THEN
    RETURN (
      WITH c AS (
        SELECT bus_id, day, 'fuel' AS kind, amount, litres, transport_paid_with(bill_id, voucher_id) AS paid FROM transport_fuel WHERE school_id = p_school_id AND day BETWEEN p_from AND p_to
        UNION ALL SELECT bus_id, day, CASE WHEN kind IN ('service', 'repair', 'tyres') THEN 'work' WHEN kind IN ('insurance', 'inspection') THEN 'papers' ELSE 'other' END, COALESCE(amount, 0), 0, transport_paid_with(bill_id, voucher_id)
          FROM transport_work WHERE school_id = p_school_id AND day BETWEEN p_from AND p_to)
      SELECT jsonb_build_object(
        'buses', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', b.id, 'bus', b.name, 'plate', b.plate, 'fuel', COALESCE(q.fuel, 0), 'litres', COALESCE(q.litres, 0), 'work', COALESCE(q.work, 0), 'papers', COALESCE(q.papers, 0), 'other', COALESCE(q.other, 0), 'total', COALESCE(q.total, 0),
              'in_books', COALESCE(q.in_books, 0), 'km', u.km, 'per_litre', CASE WHEN u.fuel_km > 0 AND u.fuel_litres > 0 THEN round(u.fuel_km / u.fuel_litres, 1) END, 'per_km', CASE WHEN u.km > 0 THEN round(q.total / u.km, 2) END,
              'trips', (SELECT count(*) FROM transport_trips t WHERE t.bus_id = b.id AND t.day BETWEEN p_from AND p_to)) ORDER BY lower(b.name)), '[]')
            FROM transport_buses b
            LEFT JOIN (SELECT bus_id, sum(amount) AS total, sum(litres) AS litres, sum(amount) FILTER (WHERE kind = 'fuel') AS fuel, sum(amount) FILTER (WHERE kind = 'work') AS work, sum(amount) FILTER (WHERE kind = 'papers') AS papers,
                              sum(amount) FILTER (WHERE kind = 'other') AS other, sum(amount) FILTER (WHERE NOT (paid ->> 'is_void')::boolean) AS in_books FROM c GROUP BY bus_id) q ON q.bus_id = b.id
            LEFT JOIN transport_usage(p_school_id, p_from, p_to) u ON u.bus_id = b.id
            WHERE b.school_id = p_school_id AND (b.is_active OR q.total > 0)),
        'months', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', m.month, 'fuel', m.fuel, 'work', m.work, 'papers', m.papers, 'other', m.other, 'total', m.total) ORDER BY m.month), '[]')
            FROM (SELECT to_char(day, 'YYYY-MM') AS month, sum(amount) AS total, COALESCE(sum(amount) FILTER (WHERE kind = 'fuel'), 0) AS fuel, COALESCE(sum(amount) FILTER (WHERE kind = 'work'), 0) AS work, COALESCE(sum(amount) FILTER (WHERE kind = 'papers'), 0) AS papers,
                         COALESCE(sum(amount) FILTER (WHERE kind = 'other'), 0) AS other FROM c GROUP BY 1) m)));
  ELSIF p_kind = 'bills' THEN
    RETURN (
      WITH c AS (SELECT bill_id, voucher_id, amount FROM transport_fuel WHERE school_id = p_school_id AND day BETWEEN p_from AND p_to UNION ALL SELECT bill_id, voucher_id, COALESCE(amount, 0) FROM transport_work WHERE school_id = p_school_id AND day BETWEEN p_from AND p_to)
      SELECT jsonb_build_object('can_link', transport_can_charge(p_school_id), 'without', (SELECT jsonb_build_object('n', count(*), 'amount', COALESCE(sum(amount), 0)) FROM c WHERE bill_id IS NULL AND voucher_id IS NULL),
        'bills', (SELECT COALESCE(jsonb_agg(transport_paid_with(x.bill_id, x.voucher_id) || jsonb_build_object('notes', x.n, 'noted', transport_noted(x.bill_id, x.voucher_id)) ORDER BY transport_paid_with(x.bill_id, x.voucher_id) ->> 'day' DESC, transport_paid_with(x.bill_id, x.voucher_id) ->> 'no' DESC), '[]')
                  FROM (SELECT bill_id, voucher_id, count(*) AS n FROM c WHERE bill_id IS NOT NULL OR voucher_id IS NOT NULL GROUP BY 1, 2) x)));
  END IF;
  RAISE EXCEPTION 'Choose the report again';
END;
$$;

-- =====================================================================
-- 6. Who may call what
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
