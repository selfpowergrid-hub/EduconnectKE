-- Stores, step 4: not running out.
--
--   store_requests       what the storekeeper asks to be bought (REQ-2026-000001)
--   store_request_lines  each item of it, in the unit of the item, with what was left on that day
--
-- The bursar makes orders from a request, for one supplier or for several. Each line of such an order names the
-- line of the request that it is for. Whether a request waits is never written down: it follows from its orders.
-- When an order is cancelled, what was on it waits again.
--
-- How long a thing lasts: what is there, divided by what was used a day in the last four weeks of school. Days
-- of the holidays are not counted, and neither are days on which there was none of it. What went back to a supplier
-- is not use. Less than two weeks of days, or given out only once: the app says nothing.
--
-- The dates of the terms (school_terms, 20270113100000) get a function of their own, for Settings.
--
-- Safe to run again. Run it after 20270121100000 and 20270113100000. Run it again after one of the earlier
-- updates of Stores (20270119100000, 20270120100000, 20270121100000) was run again: they bring back older
-- versions of the functions here.

-- =====================================================================
-- 1. The tables
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.store_requests (
  id           UUID PRIMARY KEY,
  school_id    UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  req_no       TEXT NOT NULL,
  day          DATE NOT NULL,
  note         TEXT,
  closed_at    TIMESTAMPTZ,                                -- what was not ordered by then is not waited for any more
  close_reason TEXT,
  closed_by    UUID,
  voided_at    TIMESTAMPTZ,
  void_reason  TEXT,
  voided_by    UUID,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by   UUID,
  UNIQUE (school_id, req_no)
);
CREATE INDEX IF NOT EXISTS store_requests_day ON public.store_requests (school_id, day);

-- unit, pack, pack_size, left_then and a_day: as they were on that day. left_then is NULL for an item that was not
-- counted yet, and a_day where the app did not know what is used.
CREATE TABLE IF NOT EXISTS public.store_request_lines (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  request_id UUID NOT NULL REFERENCES store_requests(id) ON DELETE CASCADE,
  place      INT NOT NULL,
  item_id    UUID NOT NULL REFERENCES store_items(id),
  unit       TEXT NOT NULL,
  pack       TEXT,
  pack_size  NUMERIC(12, 3),
  quantity   NUMERIC(14, 3) NOT NULL CHECK (quantity > 0),
  left_then  NUMERIC(14, 3),
  a_day      NUMERIC(14, 3),
  UNIQUE (request_id, item_id)
);
CREATE INDEX IF NOT EXISTS store_request_lines_item ON public.store_request_lines (item_id);

ALTER TABLE public.purchase_order_items ADD COLUMN IF NOT EXISTS request_line_id UUID REFERENCES store_request_lines(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS purchase_order_items_request ON public.purchase_order_items (request_line_id) WHERE request_line_id IS NOT NULL;

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['store_requests', 'store_request_lines'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_read', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (school_id IN (SELECT public.my_schools(''stores.see'')))', t || '_read', t);
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', t || '_audit', t);
    EXECUTE format('CREATE TRIGGER %I AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.store_audit_row()', t || '_audit', t);
  END LOOP;
END;
$$;

-- As in step 3, and with the request.
CREATE OR REPLACE FUNCTION public.store_named(p_row JSONB)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE WHEN p_row IS NULL THEN NULL ELSE (p_row - ARRAY['kind_id', 'place_id', 'item_id', 'seq', 'order_id', 'bill_id', 'delivery_id', 'delivery_line_id', 'order_item_id', 'issue_id', 'request_id', 'issue_line_id', 'taker_id', 'staff_id', 'student_id', 'bus_id', 'stream_id', 'kit_id'])
    || CASE WHEN p_row ? 'kind_id' THEN jsonb_build_object('store_kind', (SELECT name FROM store_kinds WHERE id = (p_row ->> 'kind_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'place_id' THEN jsonb_build_object('store_place', (SELECT name FROM store_places WHERE id = (p_row ->> 'place_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'item_id' THEN COALESCE((SELECT jsonb_build_object('item', name, 'unit', unit) FROM store_items WHERE id = (p_row ->> 'item_id')::uuid), '{}') ELSE '{}' END
    || CASE WHEN p_row ? 'order_id' THEN jsonb_build_object('for_order', (SELECT lpo_no FROM purchase_orders WHERE id = (p_row ->> 'order_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'bill_id' THEN jsonb_build_object('for_bill', (SELECT bill_no FROM supplier_invoices WHERE id = (p_row ->> 'bill_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'delivery_id' THEN jsonb_build_object('delivery', (SELECT grn_no FROM store_deliveries WHERE id = (p_row ->> 'delivery_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'issue_id' THEN jsonb_build_object('voucher', (SELECT siv_no FROM store_issues WHERE id = (p_row ->> 'issue_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'request_id' THEN jsonb_build_object('request', (SELECT req_no FROM store_requests WHERE id = (p_row ->> 'request_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ->> 'issue_line_id' IS NOT NULL THEN jsonb_build_object('voucher', (SELECT s.siv_no FROM store_issue_lines l JOIN store_issues s ON s.id = l.issue_id WHERE l.id = (p_row ->> 'issue_line_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ->> 'taker_id' IS NOT NULL THEN jsonb_build_object('to_name', (SELECT name FROM store_takers WHERE id = (p_row ->> 'taker_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ->> 'kit_id' IS NOT NULL THEN jsonb_build_object('to_kit', (SELECT name FROM sport_kit WHERE id = (p_row ->> 'kit_id')::uuid)) ELSE '{}' END END
$$;

-- =====================================================================
-- 2. The dates of the terms
-- =====================================================================

-- For the page Term dates in Settings. Everyone at the school can read them (school_terms_read).
--   p_years  the years that are on the page. A term of these that is not in p_terms is taken away
--   p_terms  [{ year, term, starts_on, ends_on }]
CREATE OR REPLACE FUNCTION public.save_school_terms(p_school_id UUID, p_years INT[], p_terms JSONB)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_terms JSONB := CASE WHEN jsonb_typeof(p_terms) = 'array' THEN p_terms ELSE '[]' END;
  v_text  TEXT;
BEGIN
  IF p_school_id IS NULL OR NOT public.is_school_admin(p_school_id) THEN RAISE EXCEPTION 'You may not change the settings of this school' USING ERRCODE = '42501'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_to_recordset(v_terms) AS x(year INT, term INT, starts_on DATE, ends_on DATE) WHERE x.year IS NULL OR NOT x.year = ANY (COALESCE(p_years, '{}')) OR x.term IS NULL OR x.term NOT BETWEEN 1 AND 3) THEN
    RAISE EXCEPTION 'One of the terms is not known. Open the page again';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_to_recordset(v_terms) AS x(starts_on DATE, ends_on DATE) WHERE x.starts_on IS NULL OR x.ends_on IS NULL OR x.ends_on <= x.starts_on) THEN
    RAISE EXCEPTION 'A term needs its first and its last day, and the last comes later';
  END IF;
  SELECT format('Term %s %s has a day in another year', x.term, x.year) INTO v_text FROM jsonb_to_recordset(v_terms) AS x(year INT, term INT, starts_on DATE, ends_on DATE)
  WHERE extract(year FROM x.starts_on) <> x.year OR extract(year FROM x.ends_on) <> x.year ORDER BY x.year, x.term LIMIT 1;
  IF v_text IS NOT NULL THEN RAISE EXCEPTION '%', v_text; END IF;
  SELECT format('Term %s %s begins before Term %s is over', b.term, b.year, a.term) INTO v_text
  FROM jsonb_to_recordset(v_terms) AS a(year INT, term INT, starts_on DATE, ends_on DATE) JOIN jsonb_to_recordset(v_terms) AS b(year INT, term INT, starts_on DATE, ends_on DATE) ON a.year = b.year AND a.term < b.term AND a.ends_on >= b.starts_on
  ORDER BY a.year, a.term LIMIT 1;
  IF v_text IS NOT NULL THEN RAISE EXCEPTION '%', v_text; END IF;
  -- Without the second term, the app would take all of it for a holiday.
  SELECT format('Type the days of Term 2 %s too', x.year) INTO v_text FROM jsonb_to_recordset(v_terms) AS x(year INT, term INT) GROUP BY x.year HAVING bool_or(x.term = 1) AND bool_or(x.term = 3) AND NOT bool_or(x.term = 2) LIMIT 1;
  IF v_text IS NOT NULL THEN RAISE EXCEPTION '%', v_text; END IF;

  DELETE FROM school_terms t WHERE t.school_id = p_school_id AND t.year = ANY (COALESCE(p_years, '{}'))
    AND NOT EXISTS (SELECT 1 FROM jsonb_to_recordset(v_terms) AS x(year INT, term INT) WHERE x.year = t.year AND x.term = t.term);
  INSERT INTO school_terms (school_id, year, term, starts_on, ends_on)
  SELECT p_school_id, x.year, x.term, x.starts_on, x.ends_on FROM jsonb_to_recordset(v_terms) AS x(year INT, term INT, starts_on DATE, ends_on DATE)
  ON CONFLICT (school_id, year, term) DO UPDATE SET starts_on = EXCLUDED.starts_on, ends_on = EXCLUDED.ends_on;
END;
$$;
REVOKE ALL ON FUNCTION public.save_school_terms(UUID, INT[], JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_school_terms(UUID, INT[], JSONB) TO authenticated;

-- =====================================================================
-- 3. What the functions share. Nobody can call these from outside
-- =====================================================================

-- The days of a time that are in no holiday, weekends too: a boarding school eats on them, and in a day school
-- every week has the same two. A holiday is what lies between the terms that are known. Of a year without any, and
-- after the last term that is known when more are to come, every day counts.
CREATE OR REPLACE FUNCTION public.store_term_days(p_school_id UUID, p_from DATE, p_to DATE)
RETURNS TABLE (day DATE)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT d.day FROM (SELECT g::date AS day FROM generate_series(p_from, p_to, interval '1 day') g) d
  LEFT JOIN (SELECT year, min(starts_on) AS starts, max(ends_on) AS ends, bool_or(term = 1) AS has_first, bool_or(term = 3) AS has_last FROM school_terms WHERE school_id = p_school_id GROUP BY year) y ON y.year = extract(year FROM d.day)
  WHERE y.year IS NULL OR (d.day < y.starts AND NOT y.has_first) OR (d.day > y.ends AND NOT y.has_last)
    OR EXISTS (SELECT 1 FROM school_terms t WHERE t.school_id = p_school_id AND d.day BETWEEN t.starts_on AND t.ends_on)
$$;

-- The term that it is now, or the next one when it begins within ten weeks. day_count: its days from today on.
CREATE OR REPLACE FUNCTION public.store_term(p_school_id UUID)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object('year', t.year, 'term', t.term, 'starts_on', t.starts_on, 'ends_on', t.ends_on, 'day_count', t.ends_on - greatest(t.starts_on, store_today()) + 1)
  FROM school_terms t WHERE t.school_id = p_school_id AND t.ends_on >= store_today() AND t.starts_on <= store_today() + 70 ORDER BY t.starts_on LIMIT 1
$$;

-- What is used of each item in a day, and how long what is there lasts. Only items of which that is known.
--   a_day     what was used in a day
--   weeks     over how many weeks that was looked at: 4, or 12 for what is given out less often
--   days      for how many days it lasts, 999 at most. Days of the holidays are not among them
--   until     the last of these days. NULL: it does not last a day, or for more than a year
CREATE OR REPLACE FUNCTION public.store_use(p_school_id UUID)
RETURNS TABLE (item_id UUID, a_day NUMERIC, weeks INT, days INT, until DATE)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH past AS (
    SELECT d.day, row_number() OVER (ORDER BY d.day DESC)::int AS n FROM store_term_days(p_school_id, store_today() - 400, store_today() - 1) d
  ), ahead AS (
    SELECT d.day, row_number() OVER (ORDER BY d.day)::int AS n FROM store_term_days(p_school_id, store_today(), store_today() + 400) d
  ), spans AS (
    -- The first day of the last 28 days, and of the last 84. Fewer are known at the beginning.
    SELECT s.weeks, COALESCE((SELECT day FROM past WHERE n = s.weeks * 7), (SELECT min(day) FROM past)) AS day FROM (VALUES (4), (12)) s(weeks)
  ), held AS (
    SELECT m.item_id, m.day, sum(sum(m.quantity)) OVER w AS n, lead(m.day) OVER w AS next, min(m.day) OVER (PARTITION BY m.item_id) AS first
    FROM store_moves m WHERE m.school_id = p_school_id GROUP BY m.item_id, m.day WINDOW w AS (PARTITION BY m.item_id ORDER BY m.day)
  ), now AS (
    SELECT h.item_id, h.n AS quantity, h.first FROM held h JOIN store_items i ON i.id = h.item_id AND i.is_active WHERE h.next IS NULL
  ), used AS (
    SELECT m.item_id, m.day, sum(-m.quantity) AS n FROM store_moves m JOIN store_issue_lines l ON l.id = m.issue_line_id
    WHERE m.school_id = p_school_id AND m.kind = 'issue' AND l.delivery_line_id IS NULL AND m.day >= (SELECT min(day) FROM spans) GROUP BY m.item_id, m.day
  ), none AS (
    SELECT h.item_id, p.day FROM held h JOIN past p ON p.day > h.day AND (h.next IS NULL OR p.day < h.next) WHERE h.n = 0
  ), used_now AS MATERIALIZED (
    SELECT u.item_id FROM used u WHERE u.day = store_today()
  ), used_in AS (
    SELECT u.item_id, s.weeks, sum(u.n) AS n FROM used u JOIN spans s ON u.day >= s.day WHERE u.day < store_today() GROUP BY 1, 2 HAVING count(*) >= 2
  ), none_in AS (
    SELECT x.item_id, s.weeks, count(*) AS n FROM none x JOIN spans s ON x.day >= s.day GROUP BY 1, 2
  ), looked AS (
    SELECT n.item_id, n.quantity, s.weeks, u.n AS used, (SELECT count(*) FROM past p WHERE p.day >= greatest(s.day, n.first)) - COALESCE(x.n, 0) AS days
    FROM now n JOIN used_in u ON u.item_id = n.item_id JOIN spans s ON s.weeks = u.weeks LEFT JOIN none_in x ON x.item_id = n.item_id AND x.weeks = s.weeks
  ), known AS (
    SELECT DISTINCT ON (l.item_id) l.item_id, l.quantity, l.weeks, l.used / l.days AS a_day FROM looked l WHERE l.days >= 14 ORDER BY l.item_id, l.weeks
  ), lasting AS (
    SELECT k.*, least(floor(k.quantity / k.a_day), 999)::int AS days, u.item_id IS NOT NULL AS is_done FROM known k LEFT JOIN used_now u ON u.item_id = k.item_id
  )
  -- When some went out today already, what is left is for tomorrow on.
  SELECT l.item_id, round(l.a_day, 3), l.weeks, l.days, a.day FROM lasting l LEFT JOIN ahead a ON l.days > 0 AND a.n = l.days + l.is_done::int
$$;

-- What each item cost the last time, for one of its unit, and who brought it.
CREATE OR REPLACE FUNCTION public.store_last_prices(p_school_id UUID, p_day DATE DEFAULT NULL)
RETURNS TABLE (item_id UUID, price NUMERIC, brought_by TEXT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT DISTINCT ON (m.item_id) m.item_id, m.cost / m.quantity, COALESCE(s.name, d.from_name)
  FROM store_moves m LEFT JOIN store_delivery_lines l ON l.id = m.delivery_line_id LEFT JOIN store_deliveries d ON d.id = l.delivery_id LEFT JOIN suppliers s ON s.id = d.supplier_id
  WHERE m.school_id = p_school_id AND m.quantity > 0 AND m.cost IS NOT NULL AND (p_day IS NULL OR m.day <= p_day) ORDER BY m.item_id, m.day DESC, m.seq DESC
$$;

-- Each line of a request and what became of it. ordered, accepted and to_come: in the unit of the item.
--   state  waiting, ordered (an order that is not cancelled has it), or closed (it was not ordered, and is not
--          waited for any more)
CREATE OR REPLACE FUNCTION public.store_asked(p_school_id UUID, p_request_id UUID DEFAULT NULL)
RETURNS TABLE (line UUID, request_id UUID, state TEXT, orders JSONB, ordered NUMERIC, accepted NUMERIC, to_come NUMERIC)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH on_order AS (
    SELECT i.request_line_id AS line, jsonb_agg(DISTINCT jsonb_build_object('id', o.id, 'lpo_no', o.lpo_no, 'supplier', s.name)) AS orders,
      sum(i.quantity * COALESCE(i.store_size, 1)) AS ordered, sum(l.accepted * COALESCE(i.store_size, 1)) AS accepted, sum(l.to_come * COALESCE(i.store_size, 1)) AS to_come
    FROM purchase_order_items i JOIN purchase_orders o ON o.id = i.po_id JOIN suppliers s ON s.id = o.supplier_id JOIN store_order_lines(p_school_id) l ON l.order_item_id = i.id
    WHERE i.school_id = p_school_id AND i.request_line_id IS NOT NULL AND o.status <> 'cancelled' GROUP BY 1
  )
  SELECT l.id, l.request_id, CASE WHEN o.line IS NOT NULL THEN 'ordered' WHEN r.closed_at IS NOT NULL THEN 'closed' ELSE 'waiting' END, COALESCE(o.orders, '[]'), o.ordered, o.accepted, o.to_come
  FROM store_request_lines l JOIN store_requests r ON r.id = l.request_id LEFT JOIN on_order o ON o.line = l.id
  WHERE l.school_id = p_school_id AND r.voided_at IS NULL AND (p_request_id IS NULL OR r.id = p_request_id)
$$;

-- Requests as the pages show them, the newest first.
--   p_waiting  only those that wait, and of these only what waits. The oldest first
CREATE OR REPLACE FUNCTION public.store_request_rows(p_school_id UUID, p_id UUID, p_waiting BOOLEAN)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH people AS (
    SELECT DISTINCT ON (st.auth_user_id) st.auth_user_id, st.full_name FROM staff st WHERE st.school_id = p_school_id AND st.auth_user_id IS NOT NULL ORDER BY st.auth_user_id
  ), lines AS (
    SELECT l.request_id, count(*) FILTER (WHERE a.state = 'waiting') AS waiting, count(*) FILTER (WHERE a.state = 'ordered') AS ordered, sum(a.to_come) AS to_come,
      jsonb_agg(jsonb_build_object('id', l.id, 'item_id', l.item_id, 'name', i.name, 'kind', k.name, 'unit', l.unit, 'pack', l.pack, 'pack_size', l.pack_size, 'quantity', l.quantity, 'left_then', l.left_then, 'a_day', l.a_day,
        'price', p.price, 'brought_by', p.brought_by, 'state', a.state, 'orders', COALESCE(a.orders, '[]'), 'ordered', a.ordered, 'accepted', a.accepted, 'to_come', a.to_come) ORDER BY l.place) AS lines
    FROM store_request_lines l JOIN store_items i ON i.id = l.item_id JOIN store_kinds k ON k.id = i.kind_id LEFT JOIN store_asked(p_school_id, p_id) a ON a.line = l.id LEFT JOIN store_last_prices(p_school_id) p ON p.item_id = l.item_id
    WHERE l.school_id = p_school_id AND (p_id IS NULL OR l.request_id = p_id) AND (NOT p_waiting OR a.state = 'waiting') GROUP BY l.request_id
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object('id', r.id, 'req_no', r.req_no, 'day', r.day, 'note', r.note, 'by', w.full_name, 'created_at', r.created_at,
    'state', CASE WHEN r.voided_at IS NOT NULL THEN 'void' WHEN l.waiting > 0 THEN CASE WHEN l.ordered > 0 THEN 'part' ELSE 'waiting' END WHEN l.ordered = 0 THEN 'closed' WHEN l.to_come > 0 THEN 'ordered' ELSE 'done' END,
    'is_void', r.voided_at IS NOT NULL, 'void_reason', r.void_reason, 'closed_on', (r.closed_at AT TIME ZONE 'Africa/Nairobi')::date, 'close_reason', r.close_reason, 'closed_by', c.full_name, 'lines', l.lines)
    ORDER BY CASE WHEN p_waiting THEN r.created_at END, r.created_at DESC), '[]')
  FROM store_requests r JOIN lines l ON l.request_id = r.id LEFT JOIN people w ON w.auth_user_id = r.created_by LEFT JOIN people c ON c.auth_user_id = r.closed_by
  WHERE r.school_id = p_school_id AND (NOT p_waiting OR r.voided_at IS NULL)
$$;

-- =====================================================================
-- 4. What the pages read
-- =====================================================================

-- As in step 1. For today also how long each item lasts, what is on its way and what was asked for.
--   term   see store_term(). has_terms: whether the days of the terms of this year are typed in Settings
CREATE OR REPLACE FUNCTION public.get_store_items(p_school_id UUID, p_day DATE DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_day    DATE := COALESCE(p_day, store_today());
  v_is_now BOOLEAN := COALESCE(p_day, store_today()) = store_today();
BEGIN
  PERFORM store_check(p_school_id, 'stores.see');
  RETURN jsonb_build_object(
    'items', (
      WITH coming AS MATERIALIZED (
        SELECT o.store_item_id AS item, sum(l.to_come * COALESCE(o.store_size, 1)) AS n FROM store_order_lines(p_school_id) l JOIN purchase_order_items o ON o.id = l.order_item_id WHERE v_is_now AND o.store_item_id IS NOT NULL AND l.to_come > 0 GROUP BY 1
      ), asked AS MATERIALIZED (
        SELECT l.item_id AS item, sum(l.quantity) AS n FROM store_asked(p_school_id) a JOIN store_request_lines l ON l.id = a.line WHERE v_is_now AND a.state = 'waiting' GROUP BY 1
      ), used AS MATERIALIZED (SELECT * FROM store_use(p_school_id) WHERE v_is_now)
      SELECT COALESCE(jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'kind', k.name, 'place', p.name, 'unit', i.unit, 'pack', i.pack, 'pack_size', i.pack_size, 'low_at', i.low_at,
        'expires', i.expires, 'note', i.note, 'is_active', i.is_active, 'is_counted', l.item_id IS NOT NULL, 'quantity', l.quantity, 'value', l.value, 'expires_on', l.expires_on, 'price', round(c.price * COALESCE(i.pack_size, 1), 2),
        'last_day', (SELECT max(m.day) FROM store_moves m WHERE m.item_id = i.id AND m.day <= v_day),
        'a_day', u.a_day, 'weeks', u.weeks, 'days', u.days, 'until', u.until, 'coming', COALESCE(g.n, 0), 'asked', COALESCE(q.n, 0), 'brought_by', c.brought_by) ORDER BY lower(i.name)), '[]')
      FROM store_items i JOIN store_kinds k ON k.id = i.kind_id LEFT JOIN store_places p ON p.id = i.place_id
      LEFT JOIN store_left(p_school_id, v_day) l ON l.item_id = i.id
      LEFT JOIN store_last_prices(p_school_id, v_day) c ON c.item_id = i.id
      LEFT JOIN used u ON u.item_id = i.id LEFT JOIN coming g ON g.item = i.id LEFT JOIN asked q ON q.item = i.id
      WHERE i.school_id = p_school_id),
    'kinds', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'items', (SELECT count(*) FROM store_items i WHERE i.kind_id = k.id)) ORDER BY lower(k.name)), '[]') FROM store_kinds k WHERE k.school_id = p_school_id),
    'places', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'items', (SELECT count(*) FROM store_items i WHERE i.place_id = p.id)) ORDER BY lower(p.name)), '[]') FROM store_places p WHERE p.school_id = p_school_id),
    'term', store_term(p_school_id), 'has_terms', EXISTS (SELECT 1 FROM school_terms WHERE school_id = p_school_id AND year = extract(year FROM store_today()))
  );
END;
$$;

-- As in step 2. low: only what nobody did anything about yet. What is on its way or was asked for is not in it.
-- An item without a level counts as low when it lasts for less than a week.
CREATE OR REPLACE FUNCTION public.get_store_figures(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM store_check(p_school_id, 'stores.see');
  RETURN (
    WITH coming AS MATERIALIZED (
      SELECT l.order_id, o.store_item_id AS item FROM store_order_lines(p_school_id) l JOIN purchase_order_items o ON o.id = l.order_item_id WHERE l.to_come > 0
    ), asked AS MATERIALIZED (
      SELECT q.item_id AS item FROM store_asked(p_school_id) a JOIN store_request_lines q ON q.id = a.line WHERE a.state = 'waiting'
    ), now AS (
      SELECT i.id, i.name, u.days, l.quantity, l.expires_on, l.item_id IS NOT NULL AS is_counted, (l.quantity = 0 OR l.quantity <= i.low_at OR (i.low_at IS NULL AND u.days < 7)) IS TRUE
        AND NOT EXISTS (SELECT 1 FROM coming c WHERE c.item = i.id) AND NOT EXISTS (SELECT 1 FROM asked a WHERE a.item = i.id) AS is_low
      FROM store_items i LEFT JOIN store_left(p_school_id, store_today()) l ON l.item_id = i.id LEFT JOIN store_use(p_school_id) u ON u.item_id = i.id WHERE i.school_id = p_school_id AND i.is_active
    )
    SELECT jsonb_build_object('items', count(*), 'uncounted', count(*) FILTER (WHERE NOT is_counted),
      'low', COALESCE(jsonb_agg(name ORDER BY quantity > 0, days NULLS LAST, lower(name)) FILTER (WHERE is_low), '[]'),
      'expiring', COALESCE(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'expires_on', expires_on) ORDER BY expires_on, lower(name)) FILTER (WHERE quantity > 0 AND expires_on <= store_today() + 30), '[]'),
      'coming', (SELECT COALESCE(jsonb_agg(s.name ORDER BY o.order_date, o.lpo_no), '[]') FROM purchase_orders o JOIN suppliers s ON s.id = o.supplier_id WHERE o.id IN (SELECT order_id FROM coming)))
    FROM now
  );
END;
$$;

-- All requests with their lines, the newest first, or one of them. Finance reads them too: it makes the orders.
CREATE OR REPLACE FUNCTION public.get_store_requests(p_school_id UUID, p_id UUID DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_school_id IS NULL OR NOT public.is_finance_reader(p_school_id) THEN PERFORM store_check(p_school_id, 'stores.see'); END IF;
  RETURN store_request_rows(p_school_id, p_id, false);
END;
$$;

-- For the search window: requests by their number, their note or an item.
CREATE OR REPLACE FUNCTION public.find_store_requests(p_school_id UUID, p_text TEXT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_words TEXT[] := regexp_split_to_array(lower(store_text(p_text)), ' ');
BEGIN
  PERFORM store_check(p_school_id, 'stores.see');
  IF COALESCE(length(store_text(p_text)), 0) < 2 THEN RETURN '[]'; END IF;
  RETURN (
    SELECT COALESCE(jsonb_agg(to_jsonb(x) ORDER BY x.day DESC, x.req_no DESC), '[]') FROM (
      SELECT r.id, r.req_no, r.day, n.names AS items, r.voided_at IS NOT NULL AS is_void
      FROM store_requests r CROSS JOIN LATERAL (SELECT string_agg(i.name, ', ' ORDER BY l.place) AS names FROM store_request_lines l JOIN store_items i ON i.id = l.item_id WHERE l.request_id = r.id) n
      WHERE r.school_id = p_school_id AND NOT EXISTS (SELECT 1 FROM unnest(v_words) AS word WHERE position(word IN lower(concat_ws(' ', r.req_no, r.note, n.names))) = 0)
      ORDER BY r.day DESC, r.req_no DESC LIMIT 6
    ) x
  );
END;
$$;

-- For the start page of whoever makes the orders: how many requests wait, and for what.
CREATE OR REPLACE FUNCTION public.get_store_request_figures(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_school_id IS NULL OR NOT public.is_finance_reader(p_school_id) THEN RAISE EXCEPTION 'You may not read this' USING ERRCODE = '42501'; END IF;
  RETURN (
    SELECT jsonb_build_object('waiting', count(DISTINCT a.request_id), 'items', COALESCE(jsonb_agg(DISTINCT i.name), '[]'), 'since', min(r.day))
    FROM store_asked(p_school_id) a JOIN store_request_lines l ON l.id = a.line JOIN store_items i ON i.id = l.item_id JOIN store_requests r ON r.id = a.request_id WHERE a.state = 'waiting'
  );
END;
$$;

-- As in step 2, and with the requests that wait for an order.
CREATE OR REPLACE FUNCTION public.get_goods_for_bills(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_finance_reader(p_school_id) THEN RAISE EXCEPTION 'Not authorized to read the bills of this school' USING ERRCODE = '42501'; END IF;
  IF NOT store_is_on(p_school_id) THEN RETURN jsonb_build_object('is_on', false, 'needs_goods', false, 'items', '[]'::jsonb, 'orders', '[]'::jsonb, 'bills', '[]'::jsonb, 'waiting', '[]'::jsonb, 'requests', '[]'::jsonb); END IF;
  RETURN (
    WITH booked AS (
      SELECT COALESCE(l.store_item_id, o.store_item_id) AS item, l.gl_account_id AS head, l.created_at
      FROM supplier_invoice_items l LEFT JOIN purchase_order_items o ON o.id = l.order_item_id WHERE l.school_id = p_school_id AND COALESCE(l.store_item_id, o.store_item_id) IS NOT NULL
      UNION ALL SELECT store_item_id, gl_account_id, created_at FROM purchase_order_items WHERE school_id = p_school_id AND store_item_id IS NOT NULL AND gl_account_id IS NOT NULL
    ), of_item AS (SELECT DISTINCT ON (item) item, head FROM booked ORDER BY item, created_at DESC),
    of_kind AS (SELECT DISTINCT ON (i.kind_id) i.kind_id, b.head FROM booked b JOIN store_items i ON i.id = b.item ORDER BY i.kind_id, b.created_at DESC),
    of_order AS (
      SELECT l.order_id, sum(l.accepted) > 0 AS has_come, bool_and(l.accepted >= i.quantity) AS is_all, sum(l.to_come) > 0 AS is_waiting, sum(l.billed) > 0 AS is_billed
      FROM store_order_lines(p_school_id) l JOIN purchase_order_items i ON i.id = l.order_item_id GROUP BY l.order_id
    )
    SELECT jsonb_build_object('is_on', true, 'needs_goods', COALESCE((SELECT needs_goods FROM store_settings WHERE school_id = p_school_id), false),
      'items', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'kind', k.name, 'unit', i.unit, 'pack', i.pack, 'pack_size', i.pack_size, 'head', COALESCE(a.head, g.head)) ORDER BY lower(i.name)), '[]')
        FROM store_items i JOIN store_kinds k ON k.id = i.kind_id LEFT JOIN of_item a ON a.item = i.id LEFT JOIN of_kind g ON g.kind_id = i.kind_id WHERE i.school_id = p_school_id AND i.is_active),
      'orders', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', order_id, 'goods', CASE WHEN is_all THEN 'in' WHEN has_come THEN 'part' ELSE 'not' END, 'is_waiting', is_waiting)), '[]') FROM of_order WHERE has_come OR is_waiting),
      'bills', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', COALESCE(g.bill_id, n.bill_id), 'goods', g.goods, 'notes', COALESCE(n.notes, '[]'))), '[]')
        FROM store_goods_of_bills(p_school_id) g FULL JOIN (SELECT d.bill_id, jsonb_agg(d.grn_no ORDER BY d.grn_no) AS notes FROM store_deliveries d WHERE d.school_id = p_school_id AND d.bill_id IS NOT NULL AND d.voided_at IS NULL GROUP BY d.bill_id) n ON n.bill_id = g.bill_id),
      'waiting', (SELECT COALESCE(jsonb_agg(store_delivery_for_bill(d) ORDER BY d.day, d.grn_no), '[]') FROM store_deliveries d WHERE d.school_id = p_school_id AND d.supplier_id IS NOT NULL AND d.bill_id IS NULL AND d.voided_at IS NULL),
      'requests', store_request_rows(p_school_id, NULL, true))
  );
END;
$$;

-- =====================================================================
-- 5. What the pages change
-- =====================================================================

-- The storekeeper asks for things. The id is made by the browser: sent twice, it is saved once.
--   p_lines  [{ item_id, quantity }], in the unit of the item
CREATE OR REPLACE FUNCTION public.save_store_request(p_school_id UUID, p_id UUID, p_note TEXT, p_lines JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_lines JSONB := CASE WHEN jsonb_typeof(p_lines) = 'array' THEN p_lines ELSE '[]' END;
  v_was   store_requests;
  v_year  INT := EXTRACT(YEAR FROM store_today())::int;
  v_no    TEXT;
  v_name  TEXT;
  r       RECORD;
BEGIN
  PERFORM store_check(p_school_id, 'stores.edit');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('store_request' || p_id::text, 0)); -- sent twice at once
  SELECT * INTO v_was FROM store_requests WHERE id = p_id;
  IF v_was.id IS NOT NULL THEN
    IF v_was.school_id <> p_school_id THEN RAISE EXCEPTION 'This request was not found' USING ERRCODE = '42501'; END IF;
    RETURN jsonb_build_object('id', v_was.id, 'req_no', v_was.req_no);
  END IF;
  IF jsonb_array_length(v_lines) = 0 THEN RAISE EXCEPTION 'Tick what is to be ordered'; END IF;
  IF jsonb_array_length(v_lines) > 200 THEN RAISE EXCEPTION 'That is more than 200 items. Ask for them in parts'; END IF;
  IF length(store_text(p_note)) > 300 THEN RAISE EXCEPTION 'Keep what you write shorter'; END IF;

  v_no := 'REQ-' || v_year || '-' || lpad(public.next_fee_doc_no(p_school_id, 'REQ', v_year)::text, 6, '0');
  INSERT INTO store_requests (id, school_id, req_no, day, note, created_by) VALUES (p_id, p_school_id, v_no, store_today(), store_text(p_note), auth.uid());
  FOR r IN
    SELECT l.n, i.id, i.name, i.is_active, i.unit, i.pack, i.pack_size, round(x.quantity, 3) AS quantity, h.quantity AS left_then, u.a_day, count(*) OVER (PARTITION BY x.item_id) AS times
    FROM jsonb_array_elements(v_lines) WITH ORDINALITY AS l(line, n) CROSS JOIN LATERAL jsonb_to_record(l.line) AS x(item_id UUID, quantity NUMERIC)
    LEFT JOIN store_items i ON i.id = x.item_id AND i.school_id = p_school_id LEFT JOIN store_left(p_school_id, store_today()) h ON h.item_id = i.id LEFT JOIN store_use(p_school_id) u ON u.item_id = i.id
    ORDER BY l.n
  LOOP
    IF r.id IS NULL THEN RAISE EXCEPTION 'One of the items was not found. Open the page again' USING HINT = 'changed'; END IF;
    IF NOT r.is_active THEN RAISE EXCEPTION '% is no longer used', r.name USING HINT = 'changed'; END IF;
    IF r.times > 1 THEN RAISE EXCEPTION '% is there twice', r.name; END IF;
    IF r.quantity IS NULL OR r.quantity <= 0 OR r.quantity >= 1e9 THEN RAISE EXCEPTION 'Type how much % is to be ordered', r.name; END IF;
    INSERT INTO store_request_lines (school_id, request_id, place, item_id, unit, pack, pack_size, quantity, left_then, a_day)
    VALUES (p_school_id, p_id, r.n, r.id, r.unit, r.pack, r.pack_size, r.quantity, r.left_then, r.a_day);
  END LOOP;
  RETURN jsonb_build_object('id', p_id, 'req_no', v_no);
END;
$$;

-- A request that was written down wrongly. Not when something of it is on an order.
CREATE OR REPLACE FUNCTION public.void_store_request(p_school_id UUID, p_id UUID, p_reason TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_was   store_requests;
  v_order TEXT;
BEGIN
  PERFORM store_check(p_school_id, 'stores.edit');
  SELECT * INTO v_was FROM store_requests WHERE id = p_id AND school_id = p_school_id FOR UPDATE;
  IF v_was.id IS NULL THEN RAISE EXCEPTION 'This request was not found' USING ERRCODE = '42501'; END IF;
  IF v_was.voided_at IS NOT NULL THEN RETURN; END IF;
  SELECT o ->> 'lpo_no' INTO v_order FROM store_asked(p_school_id, p_id) a, jsonb_array_elements(a.orders) o LIMIT 1;
  IF v_order IS NOT NULL THEN RAISE EXCEPTION 'Something of % is on % already. Say “Nothing more is needed” in place of taking it back', v_was.req_no, v_order USING HINT = 'changed'; END IF;
  IF store_text(p_reason) IS NULL THEN RAISE EXCEPTION 'Say why it is taken back'; END IF;
  UPDATE store_requests SET voided_at = now(), void_reason = left(store_text(p_reason), 300), voided_by = auth.uid() WHERE id = p_id;
END;
$$;

-- What still waits of a request is not waited for any more: it was bought another way, or it is not bought now. The
-- storekeeper can say so, and whoever makes the orders.
CREATE OR REPLACE FUNCTION public.close_store_request(p_school_id UUID, p_id UUID, p_reason TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_was store_requests;
BEGIN
  IF p_school_id IS NULL OR NOT (public.is_school_admin(p_school_id) OR public.is_finance_staff(p_school_id)) THEN PERFORM store_check(p_school_id, 'stores.edit'); END IF;
  SELECT * INTO v_was FROM store_requests WHERE id = p_id AND school_id = p_school_id FOR UPDATE;
  IF v_was.id IS NULL THEN RAISE EXCEPTION 'This request was not found' USING ERRCODE = '42501'; END IF;
  IF v_was.closed_at IS NOT NULL THEN RETURN; END IF;
  IF v_was.voided_at IS NOT NULL THEN RAISE EXCEPTION '% was taken back', v_was.req_no USING HINT = 'changed'; END IF;
  IF NOT EXISTS (SELECT 1 FROM store_asked(p_school_id, p_id) WHERE state = 'waiting') THEN RAISE EXCEPTION 'All of % is ordered already', v_was.req_no USING HINT = 'changed'; END IF;
  IF store_text(p_reason) IS NULL THEN RAISE EXCEPTION 'Say why'; END IF;
  UPDATE store_requests SET closed_at = now(), close_reason = left(store_text(p_reason), 300), closed_by = auth.uid() WHERE id = p_id;
END;
$$;

-- As in step 2. A line can be for a line of a request (request_line_id): then that does not wait any more.
CREATE OR REPLACE FUNCTION public.create_purchase_order(
  p_school_id   UUID,
  p_supplier_id UUID,
  p_order_date  DATE,
  p_memo        TEXT,
  p_items       JSONB,     -- [{description, quantity?, unit_cost?, amount, gl_account_id?, store_item_id?, store_size?, store_word?, request_line_id?}]
  p_egp_no      TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_date   DATE := COALESCE(p_order_date, current_date);
  v_year   INT  := EXTRACT(YEAR FROM COALESCE(p_order_date, current_date))::INT;
  v_no     INT;
  v_lpo_no TEXT;
  v_id     UUID;
  v_asked  UUID[];
  v_text   TEXT;
BEGIN
  IF NOT public.is_school_admin(p_school_id)
     AND NOT public.is_finance_staff(p_school_id) THEN
    RAISE EXCEPTION 'Not authorized to raise purchase orders';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM suppliers
                 WHERE id = p_supplier_id AND school_id = p_school_id AND is_active) THEN
    RAISE EXCEPTION 'Unknown or inactive supplier for this school';
  END IF;
  IF p_items IS NULL OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'An LPO needs at least one line';
  END IF;
  PERFORM store_check_items(p_school_id, p_items);
  SELECT array_agg(DISTINCT NULLIF(l->>'request_line_id', '')::UUID) INTO v_asked FROM jsonb_array_elements(p_items) l WHERE NULLIF(l->>'request_line_id', '') IS NOT NULL;
  IF v_asked IS NOT NULL THEN
    -- One at a time: two people could order the same.
    PERFORM 1 FROM store_requests WHERE school_id = p_school_id AND id IN (SELECT request_id FROM store_request_lines WHERE id = ANY (v_asked)) ORDER BY id FOR UPDATE;
    IF (SELECT count(*) FROM store_request_lines WHERE id = ANY (v_asked) AND school_id = p_school_id) < cardinality(v_asked) THEN RAISE EXCEPTION 'The request was not found. Open the page again' USING HINT = 'changed'; END IF;
    SELECT format('%s is no longer asked for: %s was %s', i.name, r.req_no, CASE WHEN r.voided_at IS NOT NULL THEN 'taken back' ELSE 'closed' END) INTO v_text
    FROM store_request_lines l JOIN store_requests r ON r.id = l.request_id JOIN store_items i ON i.id = l.item_id WHERE l.id = ANY (v_asked) AND (r.voided_at IS NOT NULL OR r.closed_at IS NOT NULL) ORDER BY l.place LIMIT 1;
    IF v_text IS NOT NULL THEN RAISE EXCEPTION '%', v_text USING HINT = 'changed'; END IF;
    SELECT format('%s is ordered already, on %s', i.name, o.lpo_no) INTO v_text
    FROM purchase_order_items p JOIN purchase_orders o ON o.id = p.po_id JOIN store_request_lines l ON l.id = p.request_line_id JOIN store_items i ON i.id = l.item_id WHERE p.request_line_id = ANY (v_asked) AND o.status <> 'cancelled' ORDER BY l.place LIMIT 1;
    IF v_text IS NOT NULL THEN RAISE EXCEPTION '%', v_text USING HINT = 'changed'; END IF;
  END IF;

  v_no := public.next_fee_doc_no(p_school_id, 'LPO', v_year);
  v_lpo_no := 'LPO-' || v_year || '-' || lpad(v_no::TEXT, 6, '0');

  INSERT INTO purchase_orders (school_id, supplier_id, lpo_no, order_date, memo, egp_no, created_by)
  VALUES (p_school_id, p_supplier_id, v_lpo_no, v_date,
          NULLIF(trim(COALESCE(p_memo, '')), ''), left(store_text(p_egp_no), 60), auth.uid())
  RETURNING id INTO v_id;

  INSERT INTO purchase_order_items (school_id, po_id, gl_account_id,
                                    description, quantity, unit_cost, amount, store_item_id, store_size, store_word, request_line_id)
  SELECT p_school_id, v_id,
         NULLIF(l->>'gl_account_id', '')::UUID,
         COALESCE(NULLIF(trim(l->>'description'), ''), 'Item'),
         COALESCE(NULLIF(l->>'quantity', '')::NUMERIC, 1),
         COALESCE(NULLIF(l->>'unit_cost', '')::NUMERIC, 0),
         round((l->>'amount')::NUMERIC, 2), i.id,
         CASE WHEN i.id IS NOT NULL THEN COALESCE(NULLIF(l->>'store_size', '')::NUMERIC, 1) END,
         CASE WHEN i.id IS NOT NULL THEN COALESCE(store_text(l->>'store_word'), i.unit) END,
         NULLIF(l->>'request_line_id', '')::UUID
  FROM jsonb_array_elements(p_items) WITH ORDINALITY AS x(l, n) LEFT JOIN store_items i ON i.id = NULLIF(l->>'store_item_id', '')::UUID
  ORDER BY n;

  RETURN jsonb_build_object('ok', true, 'po_id', v_id, 'lpo_no', v_lpo_no);
END;
$$;
REVOKE ALL ON FUNCTION public.create_purchase_order(UUID, UUID, DATE, TEXT, JSONB, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_purchase_order(UUID, UUID, DATE, TEXT, JSONB, TEXT) TO authenticated;

-- As in step 3. An item that was asked for stays too.
CREATE OR REPLACE FUNCTION public.remove_store_item(p_school_id UUID, p_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name TEXT;
BEGIN
  PERFORM store_check(p_school_id, 'stores.setup');
  SELECT name INTO v_name FROM store_items WHERE id = p_id AND school_id = p_school_id FOR UPDATE;
  IF v_name IS NULL THEN RETURN; END IF; -- it is gone already
  IF EXISTS (SELECT 1 FROM store_moves WHERE item_id = p_id AND kind <> 'start') OR EXISTS (SELECT 1 FROM store_delivery_lines WHERE item_id = p_id) OR EXISTS (SELECT 1 FROM store_issue_lines WHERE item_id = p_id) THEN RAISE EXCEPTION '% came in or went out already, so it stays on record. You can stop using it', v_name; END IF;
  IF EXISTS (SELECT 1 FROM purchase_order_items WHERE store_item_id = p_id) OR EXISTS (SELECT 1 FROM supplier_invoice_items WHERE store_item_id = p_id) THEN RAISE EXCEPTION '% is on an order or a bill, so it stays on record. You can stop using it', v_name; END IF;
  IF EXISTS (SELECT 1 FROM store_request_lines WHERE item_id = p_id) THEN RAISE EXCEPTION '% was asked for in a request, so it stays on record. You can stop using it', v_name; END IF;
  DELETE FROM store_moves WHERE item_id = p_id; -- first, so that the log still knows whose they were
  DELETE FROM store_items WHERE id = p_id;
END;
$$;

-- =====================================================================
-- 6. Who may call what
-- =====================================================================

DO $$
DECLARE
  f RECORD;
BEGIN
  FOR f IN SELECT p.oid::regprocedure AS name, p.proname FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname ~ '(^|_)stores?(_|$)' LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.name);
    -- The names that begin with store_ are parts of the others.
    IF f.proname NOT LIKE 'store\_%' THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f.name); END IF;
  END LOOP;
END;
$$;

NOTIFY pgrst, 'reload schema';
