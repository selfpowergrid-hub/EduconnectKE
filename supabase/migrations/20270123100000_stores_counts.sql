-- Stores, step 5: counting, and what is written off.
--
--   store_counts           one stock count (SCT-2026-000001): of everything, of one kind or of one place. It goes
--                          from counting, over handed in, to finished. Or it is taken back
--   store_count_lines      an item that is in it, with how much there was. An item is in one open count at a time
--   store_write_offs       things that are spoilt, expired, broken, lost, stolen or not needed (WOF-2026-000001).
--                          The storekeeper writes them down. They leave the stock when someone with full control
--                          agrees
--   store_write_off_lines  the items of it
--
-- Whoever counts does not see what there should be until the numbers are handed in. A number that is changed after
-- that keeps what it was at first.
--
-- Counting goes on while things come and go. What there should be is what was written down for the time before the
-- item was counted: on earlier days, and on that day until that moment. When the count was of an earlier day, all of
-- that day. So a voucher that was forgotten can be written down until the count is finished, and the difference is
-- gone.
--
-- A finished count is a move of the kind 'count' for each item, also when there was no difference: the ledger
-- then says so. What came in or went out before it cannot be changed any more, because the count has settled it.
-- Who has full control can take a count back, as long as the same items were not counted again.
--
-- What is too little costs what was paid, with the oldest used first, as everything that goes out. What is too much
-- comes in at the last price. Nothing here posts anything in the accounts.
--
-- Safe to run again. Run it after 20270122100000. Run it again after an earlier step of Stores was run again: they
-- bring back older versions of the functions here.

-- =====================================================================
-- 1. The tables
-- =====================================================================

-- kind and place: what is counted, by the names of that day. NULL: all of them.
CREATE TABLE IF NOT EXISTS public.store_counts (
  id           UUID PRIMARY KEY,
  school_id    UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  count_no     TEXT NOT NULL,
  day          DATE NOT NULL,                              -- on which it began
  kind         TEXT,
  place        TEXT,
  note         TEXT,
  counted_with TEXT,                                       -- who stood beside whoever counted
  handed_at    TIMESTAMPTZ,
  handed_by    UUID,
  finished_at  TIMESTAMPTZ,
  finished_by  UUID,
  voided_at    TIMESTAMPTZ,
  void_reason  TEXT,
  voided_by    UUID,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by   UUID,
  UNIQUE (school_id, count_no),
  CHECK (finished_at IS NULL OR handed_at IS NOT NULL)
);

-- unit, pack and pack_size: as they were when it was counted.
CREATE TABLE IF NOT EXISTS public.store_count_lines (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id     UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  count_id      UUID NOT NULL REFERENCES store_counts(id) ON DELETE CASCADE,
  item_id       UUID NOT NULL REFERENCES store_items(id),
  unit          TEXT NOT NULL,
  pack          TEXT,
  pack_size     NUMERIC(12, 3),
  counted       NUMERIC(14, 3) CHECK (counted >= 0),       -- NULL: not counted
  day           DATE,
  counted_at    TIMESTAMPTZ,
  counted_until TIMESTAMPTZ,                               -- what was written down on that day until then is in it. Infinity: all of that day
  counted_by    UUID,
  first_counted NUMERIC(14, 3),                            -- what was handed in, when it was changed after that
  expected      NUMERIC(14, 3),                            -- what there should have been. Written down when the count is finished
  reason        TEXT,                                      -- why there is a difference
  UNIQUE (count_id, item_id),
  CHECK ((counted IS NULL) = (counted_until IS NULL) AND (counted IS NULL) = (day IS NULL))
);
CREATE INDEX IF NOT EXISTS store_count_lines_item ON public.store_count_lines (item_id, day);

CREATE TABLE IF NOT EXISTS public.store_write_offs (
  id          UUID PRIMARY KEY,
  school_id   UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  off_no      TEXT NOT NULL,
  day         DATE NOT NULL,
  why         TEXT NOT NULL CHECK (why IN ('spoilt', 'expired', 'broken', 'lost', 'stolen', 'unneeded')),
  how         TEXT NOT NULL CHECK (how IN ('destroyed', 'sold', 'given', 'gone')), -- what happens to it. gone: there is nothing left of it
  to_whom     TEXT,                                        -- who bought it or got it
  valued_at   NUMERIC(14, 2) CHECK (valued_at >= 0),       -- what an expert said it is still worth
  valued_by   TEXT,
  got         NUMERIC(14, 2) CHECK (got >= 0),             -- what it was sold for
  receipt_no  TEXT,
  decided_by  TEXT[] NOT NULL DEFAULT '{}',                -- the committee
  note        TEXT,
  approved_at TIMESTAMPTZ,                                 -- NULL: it is only asked for, and still in the stock
  approved_by UUID,
  voided_at   TIMESTAMPTZ,
  void_reason TEXT,
  voided_by   UUID,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by  UUID,
  UNIQUE (school_id, off_no),
  CHECK ((why IN ('lost', 'stolen')) = (how = 'gone')),
  CHECK (how = 'sold' OR (got IS NULL AND receipt_no IS NULL))
);
CREATE INDEX IF NOT EXISTS store_write_offs_day ON public.store_write_offs (school_id, day);

CREATE TABLE IF NOT EXISTS public.store_write_off_lines (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id    UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  write_off_id UUID NOT NULL REFERENCES store_write_offs(id) ON DELETE CASCADE,
  place        INT NOT NULL,
  item_id      UUID NOT NULL REFERENCES store_items(id),
  unit         TEXT NOT NULL,
  pack         TEXT,
  pack_size    NUMERIC(12, 3),
  quantity     NUMERIC(14, 3) NOT NULL CHECK (quantity > 0)
);
CREATE INDEX IF NOT EXISTS store_write_off_lines_off ON public.store_write_off_lines (write_off_id);
CREATE INDEX IF NOT EXISTS store_write_off_lines_item ON public.store_write_off_lines (item_id);

ALTER TABLE public.store_moves ADD COLUMN IF NOT EXISTS count_line_id UUID UNIQUE REFERENCES store_count_lines(id) ON DELETE CASCADE;
ALTER TABLE public.store_moves ADD COLUMN IF NOT EXISTS write_off_line_id UUID UNIQUE REFERENCES store_write_off_lines(id) ON DELETE CASCADE;
ALTER TABLE public.store_moves DROP CONSTRAINT IF EXISTS store_moves_kind;
ALTER TABLE public.store_moves ADD CONSTRAINT store_moves_kind CHECK (kind IN ('start', 'delivery', 'issue', 'count', 'write_off')
  AND (kind = 'delivery') = (delivery_line_id IS NOT NULL) AND (kind = 'issue') = (issue_line_id IS NOT NULL) AND (kind = 'count') = (count_line_id IS NOT NULL) AND (kind = 'write_off') = (write_off_line_id IS NOT NULL)
  AND (kind = 'count' OR (kind IN ('issue', 'write_off')) = (quantity < 0)));
ALTER TABLE public.store_moves DROP CONSTRAINT IF EXISTS store_moves_quantity;
ALTER TABLE public.store_moves ADD CONSTRAINT store_moves_quantity CHECK (quantity <> 0 OR kind IN ('start', 'count'));

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['store_counts', 'store_count_lines', 'store_write_offs', 'store_write_off_lines'] LOOP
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
-- In a count, only what somebody typed is worth a line in the log, not the empty list that it begins with.
DROP TRIGGER IF EXISTS store_count_lines_audit ON public.store_count_lines;
CREATE TRIGGER store_count_lines_audit AFTER UPDATE OF counted, reason ON public.store_count_lines FOR EACH ROW WHEN (OLD.counted IS DISTINCT FROM NEW.counted OR OLD.reason IS DISTINCT FROM NEW.reason) EXECUTE FUNCTION public.store_audit_row();

-- As in step 4, and with the count and the write-off.
CREATE OR REPLACE FUNCTION public.store_named(p_row JSONB)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN (SELECT CASE WHEN p_row IS NULL THEN NULL ELSE (p_row - ARRAY['kind_id', 'place_id', 'item_id', 'seq', 'order_id', 'bill_id', 'delivery_id', 'delivery_line_id', 'order_item_id', 'issue_id', 'request_id', 'count_id', 'write_off_id', 'count_line_id', 'write_off_line_id', 'issue_line_id', 'taker_id', 'staff_id', 'student_id', 'bus_id', 'stream_id', 'kit_id'])
    || CASE WHEN p_row ? 'kind_id' THEN jsonb_build_object('store_kind', (SELECT name FROM store_kinds WHERE id = (p_row ->> 'kind_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'place_id' THEN jsonb_build_object('store_place', (SELECT name FROM store_places WHERE id = (p_row ->> 'place_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'item_id' THEN COALESCE((SELECT jsonb_build_object('item', name, 'unit', unit) FROM store_items WHERE id = (p_row ->> 'item_id')::uuid), '{}') ELSE '{}' END
    || CASE WHEN p_row ? 'order_id' THEN jsonb_build_object('for_order', (SELECT lpo_no FROM purchase_orders WHERE id = (p_row ->> 'order_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'bill_id' THEN jsonb_build_object('for_bill', (SELECT bill_no FROM supplier_invoices WHERE id = (p_row ->> 'bill_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'delivery_id' THEN jsonb_build_object('delivery', (SELECT grn_no FROM store_deliveries WHERE id = (p_row ->> 'delivery_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'issue_id' THEN jsonb_build_object('voucher', (SELECT siv_no FROM store_issues WHERE id = (p_row ->> 'issue_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'request_id' THEN jsonb_build_object('request', (SELECT req_no FROM store_requests WHERE id = (p_row ->> 'request_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'count_id' THEN jsonb_build_object('stock_count', (SELECT count_no FROM store_counts WHERE id = (p_row ->> 'count_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'write_off_id' THEN jsonb_build_object('write_off', (SELECT off_no FROM store_write_offs WHERE id = (p_row ->> 'write_off_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ->> 'count_line_id' IS NOT NULL THEN jsonb_build_object('stock_count', (SELECT c.count_no FROM store_count_lines l JOIN store_counts c ON c.id = l.count_id WHERE l.id = (p_row ->> 'count_line_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ->> 'write_off_line_id' IS NOT NULL THEN jsonb_build_object('write_off', (SELECT w.off_no FROM store_write_off_lines l JOIN store_write_offs w ON w.id = l.write_off_id WHERE l.id = (p_row ->> 'write_off_line_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ->> 'issue_line_id' IS NOT NULL THEN jsonb_build_object('voucher', (SELECT s.siv_no FROM store_issue_lines l JOIN store_issues s ON s.id = l.issue_id WHERE l.id = (p_row ->> 'issue_line_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ->> 'taker_id' IS NOT NULL THEN jsonb_build_object('to_name', (SELECT name FROM store_takers WHERE id = (p_row ->> 'taker_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ->> 'kit_id' IS NOT NULL THEN jsonb_build_object('to_kit', (SELECT name FROM sport_kit WHERE id = (p_row ->> 'kit_id')::uuid)) ELSE '{}' END END);
END;
$$;

-- =====================================================================
-- 2. What the functions share. Nobody can call these from outside
-- =====================================================================

-- Whether a move was there when an item was counted: it is of an earlier day, or was written down that day before
-- the count was. A count of an earlier day is of its evening.
CREATE OR REPLACE FUNCTION public.store_is_in_count(p_day DATE, p_at TIMESTAMPTZ, p_count_day DATE, p_until TIMESTAMPTZ)
RETURNS BOOLEAN LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT p_day < p_count_day OR (p_day = p_count_day AND p_at <= p_until) $$;

-- What a finished count has settled stays as it is.
CREATE OR REPLACE FUNCTION public.store_move_settled()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_was  store_moves := CASE WHEN TG_OP <> 'INSERT' THEN OLD END;
  v_is   store_moves := CASE WHEN TG_OP <> 'DELETE' THEN NEW END;
  v_name TEXT;
  r      RECORD;
BEGIN
  IF COALESCE(v_is.kind, v_was.kind) = 'count' OR (TG_OP = 'UPDATE' AND (v_was.item_id, v_was.day, v_was.quantity) = (v_is.item_id, v_is.day, v_is.quantity)) THEN RETURN COALESCE(v_is, v_was); END IF;
  SELECT c.count_no, l.day, l.item_id INTO r FROM store_count_lines l JOIN store_counts c ON c.id = l.count_id
  WHERE l.item_id IN (v_was.item_id, v_is.item_id) AND l.counted IS NOT NULL AND c.finished_at IS NOT NULL AND c.voided_at IS NULL
    AND (store_is_in_count(v_was.day, v_was.created_at, l.day, l.counted_until) OR store_is_in_count(v_is.day, v_is.created_at, l.day, l.counted_until))
  ORDER BY l.day DESC LIMIT 1;
  IF r.count_no IS NULL OR NOT EXISTS (SELECT 1 FROM school_registrations WHERE id = COALESCE(v_is.school_id, v_was.school_id)) THEN RETURN COALESCE(v_is, v_was); END IF; -- a whole school is being removed
  SELECT name INTO v_name FROM store_items WHERE id = r.item_id;
  RAISE EXCEPTION '%', format('%s was counted on %s (%s), and that settled everything before it. %s', v_name, to_char(r.day, 'FMDD FMMonth YYYY'), r.count_no,
    CASE TG_OP WHEN 'INSERT' THEN 'Choose a later day. If it was forgotten, someone with full control can take the count back' ELSE 'To change this, someone with full control has to take the count back first' END);
END;
$$;
DROP TRIGGER IF EXISTS store_moves_settled ON public.store_moves;
CREATE TRIGGER store_moves_settled BEFORE INSERT OR UPDATE OF item_id, day, quantity OR DELETE ON public.store_moves FOR EACH ROW EXECUTE FUNCTION public.store_move_settled();

-- What everything that left the stock cost: what was given out, written off or not found in a count. As
-- store_issue_costs() in step 3, by move.
CREATE OR REPLACE FUNCTION public.store_out_costs(p_school_id UUID, p_items UUID[] DEFAULT NULL)
RETURNS TABLE (move UUID, cost NUMERIC)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH lots AS (
    SELECT l.item_id, l.quantity, l.cost, row_number() OVER w AS n, sum(l.quantity) OVER w - l.quantity AS start,
      COALESCE(sum(l.cost) OVER w, 0) - COALESCE(l.cost, 0) AS before, sum(CASE WHEN l.cost IS NULL THEN l.quantity ELSE 0 END) OVER w - CASE WHEN l.cost IS NULL THEN l.quantity ELSE 0 END AS unknown
    FROM store_lots(p_school_id, NULL, p_items) l
    WINDOW w AS (PARTITION BY l.item_id ORDER BY l.day, l.seq)
  ), outs AS (
    SELECT m.item_id, m.id AS line, -m.quantity AS quantity, sum(-m.quantity) OVER (PARTITION BY m.item_id ORDER BY m.day, m.seq) AS until
    FROM store_moves m LEFT JOIN store_issue_lines l ON l.id = m.issue_line_id
    WHERE m.school_id = p_school_id AND m.quantity < 0 AND l.delivery_line_id IS NULL AND (p_items IS NULL OR m.item_id = ANY (p_items))
  ), points AS (
    SELECT p.item_id, p.line, p.x, max(p.n) OVER (PARTITION BY p.item_id ORDER BY p.x, (p.line IS NOT NULL)) AS at
    FROM (
      SELECT item_id, NULL::uuid AS line, start AS x, n FROM lots
      UNION ALL SELECT item_id, line, until, NULL FROM outs
      UNION ALL SELECT item_id, line, until - quantity, NULL FROM outs
    ) p
  ), worth AS (
    SELECT p.line, l.before + COALESCE(l.cost * (p.x - l.start) / l.quantity, 0) AS cost, l.unknown + CASE WHEN l.cost IS NULL THEN p.x - l.start ELSE 0 END AS unknown
    FROM points p JOIN lots l ON l.item_id = p.item_id AND l.n = p.at WHERE p.line IS NOT NULL
  ), back AS (
    SELECT o.id AS line, m.cost, m.quantity AS of_all, l.quantity, sum(l.quantity) OVER (PARTITION BY l.delivery_line_id ORDER BY s.day, o.seq) AS until
    FROM store_issues s JOIN store_issue_lines l ON l.issue_id = s.id JOIN store_moves o ON o.issue_line_id = l.id JOIN store_moves m ON m.delivery_line_id = l.delivery_line_id
    WHERE s.school_id = p_school_id AND s.to_kind = 'supplier' AND s.voided_at IS NULL AND (p_items IS NULL OR l.item_id = ANY (p_items))
  )
  -- Half a cent goes down here, because it goes up in what is left.
  SELECT w.line, CASE WHEN max(w.unknown) = min(w.unknown) THEN ceil(max(w.cost) * 100 - 0.5) / 100 - ceil(min(w.cost) * 100 - 0.5) / 100 END FROM worth w GROUP BY w.line
  UNION ALL SELECT b.line, round(b.cost * b.until / b.of_all, 2) - round(b.cost * (b.until - b.quantity) / b.of_all, 2) FROM back b
$$;

CREATE OR REPLACE FUNCTION public.store_issue_costs(p_school_id UUID, p_items UUID[] DEFAULT NULL)
RETURNS TABLE (line UUID, cost NUMERIC)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT m.issue_line_id, c.cost FROM store_out_costs(p_school_id, p_items) c JOIN store_moves m ON m.id = c.move WHERE m.issue_line_id IS NOT NULL
$$;

-- As in step 4. What a count found is no price that was paid.
CREATE OR REPLACE FUNCTION public.store_last_prices(p_school_id UUID, p_day DATE DEFAULT NULL)
RETURNS TABLE (item_id UUID, price NUMERIC, brought_by TEXT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT DISTINCT ON (m.item_id) m.item_id, m.cost / m.quantity, COALESCE(s.name, d.from_name)
  FROM store_moves m LEFT JOIN store_delivery_lines l ON l.id = m.delivery_line_id LEFT JOIN store_deliveries d ON d.id = l.delivery_id LEFT JOIN suppliers s ON s.id = d.supplier_id
  WHERE m.school_id = p_school_id AND m.quantity > 0 AND m.kind <> 'count' AND m.cost IS NOT NULL AND (p_day IS NULL OR m.day <= p_day) ORDER BY m.item_id, m.day DESC, m.seq DESC
$$;

-- How much there should be of each item of a count that was counted.
CREATE OR REPLACE FUNCTION public.store_count_expected(p_count_id UUID)
RETURNS TABLE (line UUID, expected NUMERIC)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT l.id, COALESCE(sum(m.quantity), 0)
  FROM store_count_lines l LEFT JOIN store_moves m ON m.item_id = l.item_id AND store_is_in_count(m.day, m.created_at, l.day, l.counted_until)
  WHERE l.count_id = p_count_id AND l.counted IS NOT NULL GROUP BY l.id
$$;

-- What someone looked at before finishing: when a number has changed since, this has too.
CREATE OR REPLACE FUNCTION public.store_count_stamp(p_count_id UUID)
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT md5(COALESCE(string_agg(concat_ws(' ', l.item_id, trim_scale(l.counted), trim_scale(e.expected)), ',' ORDER BY l.item_id), '')) FROM store_count_lines l JOIN store_count_expected(p_count_id) e ON e.line = l.id
$$;

-- The count, held until the end of the change.
CREATE OR REPLACE FUNCTION public.store_take_count(p_school_id UUID, p_id UUID)
RETURNS store_counts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count store_counts;
BEGIN
  SELECT * INTO v_count FROM store_counts WHERE id = p_id AND school_id = p_school_id FOR UPDATE;
  IF v_count.id IS NULL THEN RAISE EXCEPTION 'This count was not found' USING ERRCODE = '42501'; END IF;
  RETURN v_count;
END;
$$;

-- =====================================================================
-- 3. What the pages read
-- =====================================================================

-- As in step 4. counted_on: when it was counted the last time.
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
        'counted_on', (SELECT max(m.day) FROM store_moves m WHERE m.item_id = i.id AND m.kind IN ('start', 'count') AND m.day <= v_day),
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

-- As in step 4, and with the counts that are not finished and the write-offs that nobody agreed to yet.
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
      'coming', (SELECT COALESCE(jsonb_agg(s.name ORDER BY o.order_date, o.lpo_no), '[]') FROM purchase_orders o JOIN suppliers s ON s.id = o.supplier_id WHERE o.id IN (SELECT order_id FROM coming)),
      'counts', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', c.id, 'count_no', c.count_no, 'kind', c.kind, 'place', c.place, 'is_handed_in', c.handed_at IS NOT NULL, 'items', n.items, 'counted', n.counted) ORDER BY c.created_at), '[]')
        FROM store_counts c CROSS JOIN LATERAL (SELECT count(*) AS items, count(l.counted) AS counted FROM store_count_lines l WHERE l.count_id = c.id) n WHERE c.school_id = p_school_id AND c.finished_at IS NULL AND c.voided_at IS NULL),
      'write_offs', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', w.id, 'off_no', w.off_no) ORDER BY w.created_at), '[]') FROM store_write_offs w WHERE w.school_id = p_school_id AND w.approved_at IS NULL AND w.voided_at IS NULL))
    FROM now
  );
END;
$$;

-- As in step 3, and with what was counted and written off. A line of a count says how much there was.
CREATE OR REPLACE FUNCTION public.get_store_ledger(p_school_id UUID, p_item_id UUID DEFAULT NULL, p_from DATE DEFAULT NULL, p_to DATE DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_full BOOLEAN := store_has(p_school_id, 'stores.setup');
  v_edit BOOLEAN := store_has(p_school_id, 'stores.edit');
BEGIN
  PERFORM store_check(p_school_id, 'stores.see');
  RETURN (
    WITH people AS (
      SELECT DISTINCT ON (st.auth_user_id) st.auth_user_id, st.full_name FROM staff st WHERE st.school_id = p_school_id AND st.auth_user_id IS NOT NULL ORDER BY st.auth_user_id
    ), papers AS (
      SELECT dl.id, d.id AS delivery_id, d.grn_no AS paper, d.note_no, COALESCE(s.name, d.from_name) AS "from", d.source
      FROM store_deliveries d JOIN store_delivery_lines dl ON dl.delivery_id = d.id LEFT JOIN suppliers s ON s.id = d.supplier_id
      WHERE d.school_id = p_school_id AND (p_item_id IS NULL OR dl.item_id = p_item_id)
    ), given AS (
      SELECT l.id, s.id AS issue_id, s.siv_no, store_to_name(s) AS "to", s.to_kind, s.level_id, s.book_no, s.what_for
      FROM store_issues s JOIN store_issue_lines l ON l.issue_id = s.id
      WHERE s.school_id = p_school_id AND s.voided_at IS NULL AND (p_item_id IS NULL OR l.item_id = p_item_id)
    ), counted AS (
      SELECT l.id, l.item_id, l.day, l.counted_until, l.counted, l.reason, c.id AS count_id, c.count_no FROM store_count_lines l JOIN store_counts c ON c.id = l.count_id
      WHERE c.school_id = p_school_id AND c.finished_at IS NOT NULL AND c.voided_at IS NULL AND l.counted IS NOT NULL AND (p_item_id IS NULL OR l.item_id = p_item_id)
    ), gone AS (
      SELECT l.id, w.id AS write_off_id, w.off_no, w.why, w.note FROM store_write_offs w JOIN store_write_off_lines l ON l.write_off_id = w.id
      WHERE w.school_id = p_school_id AND w.approved_at IS NOT NULL AND w.voided_at IS NULL AND (p_item_id IS NULL OR l.item_id = p_item_id)
    ), later AS (
      -- What was written down on the day of a count but after it, stands below it.
      SELECT m.id, count(*) AS n FROM counted c JOIN store_moves m ON m.item_id = c.item_id AND m.day = c.day AND m.count_line_id IS DISTINCT FROM c.id AND NOT store_is_in_count(m.day, m.created_at, c.day, c.counted_until) GROUP BY m.id
    ), lines AS (
      SELECT m.id, m.item_id, m.day, m.kind, m.quantity, m.cost, m.expires_on, w.full_name AS by, m.kind = 'start' AND (v_full OR (v_edit AND store_is_mine_today(m.created_by, m.created_at))) AS may_change, p.delivery_id, COALESCE(p.paper, g.siv_no, c.count_no, o.off_no) AS paper, p.note_no, p."from", p.source,
        g.issue_id, g."to", g.to_kind, g.level_id, g.book_no, COALESCE(g.what_for, c.reason, o.note) AS what_for, c.count_id, c.counted, o.write_off_id, o.why,
        sum(m.quantity) OVER inside AS balance, row_number() OVER inside AS place
      FROM store_moves m LEFT JOIN people w ON w.auth_user_id = m.created_by LEFT JOIN papers p ON p.id = m.delivery_line_id LEFT JOIN given g ON g.id = m.issue_line_id LEFT JOIN counted c ON c.id = m.count_line_id LEFT JOIN gone o ON o.id = m.write_off_line_id LEFT JOIN later a ON a.id = m.id
      WHERE m.school_id = p_school_id AND (p_item_id IS NULL OR m.item_id = p_item_id) AND m.day <= COALESCE(p_to, store_today())
      WINDOW inside AS (PARTITION BY m.item_id ORDER BY m.day, COALESCE(a.n, 0), (m.kind = 'count'), (m.kind <> 'start'), (m.quantity < 0), m.seq)
    ), ledgers AS (
      SELECT l.item_id, COALESCE(sum(l.quantity) FILTER (WHERE l.day < p_from), 0) AS opening, sum(l.quantity) AS closing,
        COALESCE(jsonb_agg(to_jsonb(l) - ARRAY['item_id', 'place'] ORDER BY l.place) FILTER (WHERE p_from IS NULL OR l.day >= p_from), '[]') AS lines
      FROM lines l GROUP BY l.item_id
    )
    SELECT COALESCE(jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'kind', k.name, 'place', p.name, 'unit', i.unit, 'pack', i.pack, 'pack_size', i.pack_size, 'is_active', i.is_active,
      'opening', COALESCE(g.opening, 0), 'closing', COALESCE(g.closing, 0), 'lines', COALESCE(g.lines, '[]')) ORDER BY lower(i.name)), '[]')
    FROM store_items i JOIN store_kinds k ON k.id = i.kind_id LEFT JOIN store_places p ON p.id = i.place_id LEFT JOIN ledgers g ON g.item_id = i.id
    WHERE i.school_id = p_school_id AND (i.id = p_item_id OR (p_item_id IS NULL AND g.item_id IS NOT NULL))
  );
END;
$$;

-- The stock counts, the newest first, or one of them.
--   p_id          one count, with its lines
--   p_from, p_to  only finished counts of these days, with their lines
-- state: counting, waiting (handed in), done or void. While it is counting, nothing says how much there should be.
-- cost of a line: what the difference costs, as a figure above zero. While the count waits, at the last price.
CREATE OR REPLACE FUNCTION public.get_store_counts(p_school_id UUID, p_id UUID DEFAULT NULL, p_from DATE DEFAULT NULL, p_to DATE DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_counts UUID[];
  v_items  UUID[];
BEGIN
  PERFORM store_check(p_school_id, 'stores.see');
  SELECT array_agg(c.id) INTO v_counts FROM store_counts c WHERE c.school_id = p_school_id AND (p_id IS NULL OR c.id = p_id)
    AND (p_from IS NULL OR (c.finished_at IS NOT NULL AND c.voided_at IS NULL AND EXISTS (SELECT 1 FROM store_count_lines l WHERE l.count_id = c.id AND l.day BETWEEN p_from AND COALESCE(p_to, store_today()))));
  SELECT array_agg(DISTINCT m.item_id) INTO v_items FROM store_count_lines l JOIN store_moves m ON m.count_line_id = l.id WHERE l.count_id = ANY (v_counts) AND m.quantity < 0;
  RETURN (
    WITH people AS (
      SELECT DISTINCT ON (st.auth_user_id) st.auth_user_id, st.full_name FROM staff st WHERE st.school_id = p_school_id AND st.auth_user_id IS NOT NULL ORDER BY st.auth_user_id
    ), chosen AS (
      SELECT c.*, CASE WHEN c.voided_at IS NOT NULL THEN 'void' WHEN c.finished_at IS NOT NULL THEN 'done' WHEN c.handed_at IS NOT NULL THEN 'waiting' ELSE 'counting' END AS state FROM store_counts c WHERE c.id = ANY (v_counts)
    ), prices AS MATERIALIZED (SELECT * FROM store_last_prices(p_school_id)
    ), costs AS MATERIALIZED (SELECT * FROM store_out_costs(p_school_id, COALESCE(v_items, '{}'))
    ), expected AS MATERIALIZED (
      SELECT e.* FROM chosen c CROSS JOIN LATERAL store_count_expected(c.id) e WHERE c.state = 'waiting'
    ), lines AS (
      SELECT l.*, i.name, k.name AS kind, p.name AS kept_in, CASE WHEN c.state IN ('counting', 'waiting') THEN i.unit ELSE l.unit END AS unit_now, CASE WHEN c.state IN ('counting', 'waiting') THEN i.pack ELSE l.pack END AS pack_now, CASE WHEN c.state IN ('counting', 'waiting') THEN i.pack_size ELSE l.pack_size END AS size_now, x.expected AS should, l.counted - x.expected AS differs, c.state, r.price,
        CASE WHEN l.counted = x.expected THEN 0 WHEN c.state = 'waiting' THEN round(abs(l.counted - x.expected) * r.price, 2) WHEN c.state = 'done' THEN CASE WHEN m.quantity > 0 THEN m.cost ELSE o.cost END END AS cost
      FROM store_count_lines l JOIN chosen c ON c.id = l.count_id JOIN store_items i ON i.id = l.item_id JOIN store_kinds k ON k.id = i.kind_id LEFT JOIN store_places p ON p.id = i.place_id
      LEFT JOIN expected e ON e.line = l.id LEFT JOIN store_moves m ON m.count_line_id = l.id LEFT JOIN costs o ON o.move = m.id LEFT JOIN prices r ON r.item_id = l.item_id
      CROSS JOIN LATERAL (SELECT CASE WHEN c.finished_at IS NOT NULL THEN l.expected ELSE e.expected END AS expected) x
    ), sums AS (
      SELECT l.count_id, count(*) AS items, count(l.counted) AS counted, max(l.day) AS last_day, count(*) FILTER (WHERE l.differs <> 0) AS differ, COALESCE(sum(l.cost) FILTER (WHERE l.differs < 0), 0) AS short, COALESCE(sum(l.cost) FILTER (WHERE l.differs > 0), 0) AS over,
        count(*) FILTER (WHERE l.differs <> 0 AND l.cost IS NULL) AS unpriced,
        (SELECT jsonb_agg(w.full_name ORDER BY w.full_name) FROM people w WHERE w.auth_user_id = ANY (array_agg(l.counted_by))) AS counted_by,
        CASE WHEN p_id IS NOT NULL OR p_from IS NOT NULL THEN jsonb_agg(jsonb_build_object('id', l.id, 'item_id', l.item_id, 'name', l.name, 'kind', l.kind, 'place', l.kept_in, 'unit', l.unit_now, 'pack', l.pack_now, 'pack_size', l.size_now, 'counted', l.counted, 'day', l.day,
          'first_counted', l.first_counted, 'expected', l.should, 'differs', l.differs, 'cost', l.cost, 'reason', l.reason) ORDER BY lower(l.name)) END AS lines
      FROM lines l GROUP BY l.count_id
    )
    SELECT COALESCE(jsonb_agg(jsonb_build_object('id', c.id, 'count_no', c.count_no, 'day', COALESCE(s.last_day, c.day), 'began_on', c.day, 'kind', c.kind, 'place', c.place, 'note', c.note, 'counted_with', c.counted_with, 'state', c.state, 'by', b.full_name, 'counted_by', COALESCE(s.counted_by, '[]'),
      'finished_by', f.full_name, 'finished_on', (c.finished_at AT TIME ZONE 'Africa/Nairobi')::date, 'void_reason', c.void_reason, 'created_at', c.created_at, 'items', s.items, 'counted', s.counted,
      'differ', CASE WHEN c.state IN ('waiting', 'done') THEN s.differ END, 'short', s.short, 'over', s.over, 'unpriced', s.unpriced, 'lines', s.lines, 'stamp', CASE WHEN p_id IS NOT NULL AND c.state = 'waiting' THEN store_count_stamp(c.id) END) ORDER BY c.created_at DESC), '[]')
    FROM chosen c JOIN sums s ON s.count_id = c.id LEFT JOIN people b ON b.auth_user_id = c.created_by LEFT JOIN people f ON f.auth_user_id = c.finished_by
  );
END;
$$;

-- What was written off on some days and what still waits for someone to agree, the newest first. Or one of them.
-- cost of a line: what was paid for it. While it waits, at the last price.
CREATE OR REPLACE FUNCTION public.get_store_write_offs(p_school_id UUID, p_from DATE DEFAULT NULL, p_to DATE DEFAULT NULL, p_id UUID DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_full  BOOLEAN := store_has(p_school_id, 'stores.setup');
  v_edit  BOOLEAN := store_has(p_school_id, 'stores.edit');
  v_offs  UUID[];
  v_items UUID[];
BEGIN
  PERFORM store_check(p_school_id, 'stores.see');
  SELECT array_agg(w.id) INTO v_offs FROM store_write_offs w WHERE w.school_id = p_school_id AND (p_id IS NULL OR w.id = p_id)
    AND (((p_from IS NULL OR w.day >= p_from) AND (p_to IS NULL OR w.day <= p_to)) OR (w.approved_at IS NULL AND w.voided_at IS NULL));
  SELECT array_agg(DISTINCT l.item_id) INTO v_items FROM store_write_off_lines l JOIN store_moves m ON m.write_off_line_id = l.id WHERE l.write_off_id = ANY (v_offs);
  RETURN (
    WITH people AS (
      SELECT DISTINCT ON (st.auth_user_id) st.auth_user_id, st.full_name FROM staff st WHERE st.school_id = p_school_id AND st.auth_user_id IS NOT NULL ORDER BY st.auth_user_id
    ), prices AS MATERIALIZED (SELECT * FROM store_last_prices(p_school_id)
    ), costs AS MATERIALIZED (SELECT * FROM store_out_costs(p_school_id, COALESCE(v_items, '{}'))
    ), lines AS (
      SELECT l.write_off_id, jsonb_agg(jsonb_build_object('id', l.id, 'item_id', l.item_id, 'name', i.name, 'kind', k.name, 'unit', l.unit, 'pack', l.pack, 'pack_size', l.pack_size, 'quantity', l.quantity,
        'cost', CASE WHEN m.id IS NULL THEN round(l.quantity * r.price, 2) ELSE o.cost END) ORDER BY l.place) AS lines
      FROM store_write_off_lines l JOIN store_items i ON i.id = l.item_id JOIN store_kinds k ON k.id = i.kind_id LEFT JOIN store_moves m ON m.write_off_line_id = l.id LEFT JOIN costs o ON o.move = m.id LEFT JOIN prices r ON r.item_id = l.item_id
      WHERE l.write_off_id = ANY (v_offs) GROUP BY l.write_off_id
    )
    SELECT COALESCE(jsonb_agg(jsonb_build_object('id', w.id, 'off_no', w.off_no, 'day', w.day, 'why', w.why, 'how', w.how, 'to_whom', w.to_whom, 'valued_at', w.valued_at, 'valued_by', w.valued_by, 'got', w.got, 'receipt_no', w.receipt_no, 'decided_by', w.decided_by, 'note', w.note,
      'state', CASE WHEN w.voided_at IS NOT NULL THEN 'void' WHEN w.approved_at IS NOT NULL THEN 'done' ELSE 'waiting' END, 'is_void', w.voided_at IS NOT NULL, 'void_reason', w.void_reason, 'by', b.full_name, 'approved_by', a.full_name, 'approved_on', (w.approved_at AT TIME ZONE 'Africa/Nairobi')::date, 'created_at', w.created_at,
      'may_approve', v_full AND w.approved_at IS NULL AND w.voided_at IS NULL, 'may_void', w.voided_at IS NULL AND (v_full OR (v_edit AND w.approved_at IS NULL AND COALESCE(w.created_by = auth.uid(), false))), 'lines', l.lines) ORDER BY w.day DESC, w.created_at DESC), '[]')
    FROM store_write_offs w JOIN lines l ON l.write_off_id = w.id LEFT JOIN people b ON b.auth_user_id = w.created_by LEFT JOIN people a ON a.auth_user_id = w.approved_by
  );
END;
$$;

-- For the search window: stock counts and write-offs, by their number, what was counted, the note or an item that
-- was written off.
CREATE OR REPLACE FUNCTION public.find_store_checks(p_school_id UUID, p_text TEXT)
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
  IF COALESCE(length(store_text(p_text)), 0) < 3 THEN RETURN '[]'; END IF;
  RETURN (
    SELECT COALESCE(jsonb_agg(to_jsonb(y) ORDER BY y.day DESC, y.no DESC), '[]') FROM (
      SELECT x.* FROM (
        SELECT c.id, 'count' AS what, c.count_no AS no, c.day, c.kind, c.place, NULL::text AS items, c.note, c.voided_at IS NOT NULL AS is_void FROM store_counts c WHERE c.school_id = p_school_id
        UNION ALL SELECT w.id, 'write_off', w.off_no, w.day, NULL, NULL, (SELECT string_agg(i.name, ', ' ORDER BY l.place) FROM store_write_off_lines l JOIN store_items i ON i.id = l.item_id WHERE l.write_off_id = w.id), w.note, w.voided_at IS NOT NULL FROM store_write_offs w WHERE w.school_id = p_school_id
      ) x WHERE NOT EXISTS (SELECT 1 FROM unnest(v_words) AS word WHERE position(word IN lower(concat_ws(' ', x.no, x.kind, x.place, x.items, x.note, CASE x.what WHEN 'count' THEN 'stock count' ELSE 'written off' END))) = 0)
      ORDER BY x.day DESC, x.no DESC LIMIT 6
    ) y
  );
END;
$$;

-- =====================================================================
-- 4. What changes things: a stock count
-- =====================================================================

-- Begins a count. Items that were never counted are not in it: they have the first count. The same id again gives
-- the same count.
--   p_kind, p_place  only items of this kind or in this place, by name
CREATE OR REPLACE FUNCTION public.start_store_count(p_school_id UUID, p_id UUID, p_kind TEXT, p_place TEXT, p_note TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_was   store_counts;
  v_kind  TEXT := store_text(p_kind);
  v_place TEXT := store_text(p_place);
  v_no    TEXT;
  v_items UUID[];
  r       RECORD;
BEGIN
  PERFORM store_check(p_school_id, 'stores.edit');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('store_count' || p_school_id::text, 0)); -- so that two counts do not take the same item
  SELECT * INTO v_was FROM store_counts WHERE id = p_id;
  IF v_was.id IS NOT NULL THEN
    IF v_was.school_id <> p_school_id THEN RAISE EXCEPTION 'This count was not found' USING ERRCODE = '42501'; END IF;
    RETURN jsonb_build_object('id', v_was.id, 'count_no', v_was.count_no);
  END IF;
  IF length(store_text(p_note)) > 200 THEN RAISE EXCEPTION 'Keep what you write shorter'; END IF;
  SELECT array_agg(i.id) INTO v_items FROM store_items i JOIN store_kinds k ON k.id = i.kind_id LEFT JOIN store_places p ON p.id = i.place_id
  WHERE i.school_id = p_school_id AND i.is_active AND (v_kind IS NULL OR lower(k.name) = lower(v_kind)) AND (v_place IS NULL OR lower(p.name) = lower(v_place)) AND EXISTS (SELECT 1 FROM store_moves m WHERE m.item_id = i.id AND m.kind = 'start');
  IF v_items IS NULL THEN RAISE EXCEPTION 'There is nothing to count there. What was never counted has the first count, under Stock'; END IF;
  SELECT i.name, c.count_no INTO r FROM store_count_lines l JOIN store_counts c ON c.id = l.count_id JOIN store_items i ON i.id = l.item_id
  WHERE l.item_id = ANY (v_items) AND c.finished_at IS NULL AND c.voided_at IS NULL ORDER BY lower(i.name) LIMIT 1;
  IF r.name IS NOT NULL THEN RAISE EXCEPTION '% is being counted already, in %. Finish that count first', r.name, r.count_no USING HINT = 'changed'; END IF;

  v_no := 'SCT-' || EXTRACT(YEAR FROM store_today())::int || '-' || lpad(public.next_fee_doc_no(p_school_id, 'SCT', EXTRACT(YEAR FROM store_today())::int)::text, 6, '0');
  INSERT INTO store_counts (id, school_id, count_no, day, kind, place, note, created_by) VALUES (p_id, p_school_id, v_no, store_today(), v_kind, v_place, store_text(p_note), auth.uid());
  INSERT INTO store_count_lines (school_id, count_id, item_id, unit, pack, pack_size) SELECT p_school_id, p_id, i.id, i.unit, i.pack, i.pack_size FROM store_items i WHERE i.id = ANY (v_items);
  RETURN jsonb_build_object('id', p_id, 'count_no', v_no);
END;
$$;

-- Writes down what was counted, or why there is a difference.
--   p_day   on which it was counted
--   p_rows  [{ item_id, counted, reason }]. Only what is there is changed. counted: in the unit of the item. null: not
--           counted after all
CREATE OR REPLACE FUNCTION public.save_store_count(p_school_id UUID, p_id UUID, p_day DATE, p_rows JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rows  JSONB := CASE WHEN jsonb_typeof(p_rows) = 'array' THEN p_rows ELSE '[]' END;
  v_count store_counts;
  v_item  store_items;
  v_line  store_count_lines;
  v_day   DATE;
  v_n     NUMERIC;
  r       JSONB;
BEGIN
  PERFORM store_check(p_school_id, 'stores.edit');
  IF jsonb_array_length(v_rows) = 0 THEN RAISE EXCEPTION 'Type at least one count'; END IF;
  IF jsonb_array_length(v_rows) > 500 THEN RAISE EXCEPTION 'That is more than 500 items. Save them in parts'; END IF;
  v_count := store_take_count(p_school_id, p_id);
  IF v_count.finished_at IS NOT NULL OR v_count.voided_at IS NOT NULL THEN RAISE EXCEPTION '% is closed. Open the page again', v_count.count_no USING HINT = 'changed'; END IF;
  FOR r IN SELECT x FROM jsonb_array_elements(v_rows) x LOOP
    SELECT * INTO v_line FROM store_count_lines WHERE count_id = p_id AND item_id = NULLIF(r ->> 'item_id', '')::uuid;
    IF v_line.id IS NULL THEN RAISE EXCEPTION 'One of the items is not in this count. Open the page again' USING HINT = 'changed'; END IF;
    SELECT * INTO v_item FROM store_items WHERE id = v_line.item_id;
    IF r ? 'counted' THEN
      v_n := (r ->> 'counted')::numeric;
      IF v_n IS NULL THEN
        IF v_count.handed_at IS NOT NULL THEN RAISE EXCEPTION 'The numbers are handed in. Type how much % there is', v_item.name; END IF;
        UPDATE store_count_lines SET counted = NULL, day = NULL, counted_at = NULL, counted_until = NULL, counted_by = NULL WHERE id = v_line.id;
      ELSE
        IF v_n < 0 OR v_n >= 1e9 THEN RAISE EXCEPTION 'Type how much % there is, or 0', v_item.name; END IF;
        IF round(v_n, 3) = 0 AND v_n > 0 THEN RAISE EXCEPTION 'That is too little of % to write down', v_item.name; END IF;
        IF p_day IS NULL OR p_day > store_today() OR p_day < store_today() - 60 THEN RAISE EXCEPTION 'Choose the day on which you counted: today, or in the last two months'; END IF;
        SELECT m.day INTO v_day FROM store_moves m WHERE m.item_id = v_item.id AND m.kind = 'start';
        IF p_day < v_day THEN RAISE EXCEPTION '% only has a first count of %. Choose a later day', v_item.name, to_char(v_day, 'FMDD FMMonth YYYY'); END IF;
        SELECT max(l.day) INTO v_day FROM store_count_lines l JOIN store_counts c ON c.id = l.count_id WHERE l.item_id = v_item.id AND c.finished_at IS NOT NULL AND c.voided_at IS NULL;
        IF p_day < v_day THEN RAISE EXCEPTION '% was counted again on %. Choose a later day', v_item.name, to_char(v_day, 'FMDD FMMonth YYYY'); END IF;
        UPDATE store_count_lines SET counted = round(v_n, 3), day = p_day, counted_at = clock_timestamp(), counted_by = auth.uid(),
          -- A number that is typed again on the same day puts right what was typed. Only when it was counted again it is of this moment.
          counted_until = CASE WHEN v_line.day = p_day AND NOT COALESCE((r ->> 'again')::boolean, false) THEN v_line.counted_until WHEN p_day < store_today() THEN 'infinity' ELSE clock_timestamp() END, unit = v_item.unit, pack = v_item.pack, pack_size = v_item.pack_size,
          first_counted = CASE WHEN v_count.handed_at IS NULL THEN NULL WHEN first_counted IS NULL AND counted IS DISTINCT FROM round(v_n, 3) THEN counted ELSE first_counted END
        WHERE id = v_line.id;
      END IF;
    END IF;
    IF r ? 'reason' THEN
      IF length(store_text(r ->> 'reason')) > 200 THEN RAISE EXCEPTION 'Keep what you write shorter'; END IF;
      UPDATE store_count_lines SET reason = store_text(r ->> 'reason') WHERE id = v_line.id;
    END IF;
  END LOOP;
  RETURN (SELECT jsonb_build_object('items', count(*), 'counted', count(counted)) FROM store_count_lines WHERE count_id = p_id);
END;
$$;

-- The numbers are in: from now on everyone sees the differences. What was not counted stays as it is.
CREATE OR REPLACE FUNCTION public.hand_in_store_count(p_school_id UUID, p_id UUID, p_counted_with TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count store_counts;
BEGIN
  PERFORM store_check(p_school_id, 'stores.edit');
  v_count := store_take_count(p_school_id, p_id);
  IF v_count.voided_at IS NOT NULL THEN RAISE EXCEPTION '% was taken back', v_count.count_no USING HINT = 'changed'; END IF;
  IF v_count.handed_at IS NOT NULL THEN RETURN; END IF;
  IF length(store_text(p_counted_with)) > 200 THEN RAISE EXCEPTION 'Keep what you write shorter'; END IF;
  IF NOT EXISTS (SELECT 1 FROM store_count_lines WHERE count_id = p_id AND counted IS NOT NULL) THEN RAISE EXCEPTION 'Nothing is counted yet'; END IF;
  UPDATE store_counts SET handed_at = now(), handed_by = auth.uid(), counted_with = store_text(p_counted_with) WHERE id = p_id;
END;
$$;

-- Makes the stock what was counted.
--   p_stamp  of get_store_counts(): what the person looked at
CREATE OR REPLACE FUNCTION public.finish_store_count(p_school_id UUID, p_id UUID, p_stamp TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count store_counts;
  v_name  TEXT;
  r       RECORD;
BEGIN
  PERFORM store_check(p_school_id, 'stores.setup');
  v_count := store_take_count(p_school_id, p_id);
  IF v_count.voided_at IS NOT NULL THEN RAISE EXCEPTION '% was taken back', v_count.count_no USING HINT = 'changed'; END IF;
  IF v_count.finished_at IS NOT NULL THEN RETURN; END IF;
  IF v_count.handed_at IS NULL THEN RAISE EXCEPTION 'The numbers are not handed in yet'; END IF;
  PERFORM 1 FROM store_items WHERE id IN (SELECT item_id FROM store_count_lines WHERE count_id = p_id AND counted IS NOT NULL) ORDER BY id FOR UPDATE;
  SELECT i.name INTO v_name FROM store_count_lines l JOIN store_items i ON i.id = l.item_id WHERE l.count_id = p_id AND l.counted IS NOT NULL AND l.unit <> i.unit ORDER BY lower(i.name) LIMIT 1;
  IF v_name IS NOT NULL THEN RAISE EXCEPTION '% is counted in something else since then. Type again how much there is', v_name USING HINT = 'changed'; END IF;
  IF p_stamp IS DISTINCT FROM store_count_stamp(p_id) THEN RAISE EXCEPTION 'Something changed since you looked. Look at the differences again' USING HINT = 'changed'; END IF;

  UPDATE store_count_lines l SET expected = e.expected FROM store_count_expected(p_id) e WHERE e.line = l.id;
  INSERT INTO store_moves (school_id, item_id, day, kind, quantity, cost, count_line_id, created_by)
  SELECT p_school_id, l.item_id, l.day, 'count', l.counted - l.expected, CASE WHEN l.counted > l.expected THEN round((l.counted - l.expected) * p.price, 2) END, l.id, auth.uid()
  FROM store_count_lines l LEFT JOIN store_last_prices(p_school_id) p ON p.item_id = l.item_id WHERE l.count_id = p_id AND l.counted IS NOT NULL ORDER BY l.item_id;
  FOR r IN SELECT item_id FROM store_count_lines WHERE count_id = p_id AND counted < expected LOOP PERFORM store_check_stock(r.item_id); END LOOP;
  UPDATE store_counts SET finished_at = clock_timestamp(), finished_by = auth.uid() WHERE id = p_id;
END;
$$;

-- Takes a count back. One that is handed in or finished takes full control: nobody drops a count because of what it
-- shows. Of a finished one the stock is again what it was without it.
CREATE OR REPLACE FUNCTION public.void_store_count(p_school_id UUID, p_id UUID, p_reason TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count store_counts;
  r       RECORD;
BEGIN
  PERFORM store_check(p_school_id, 'stores.edit');
  v_count := store_take_count(p_school_id, p_id);
  IF v_count.voided_at IS NOT NULL THEN RETURN; END IF;
  IF v_count.handed_at IS NOT NULL AND NOT store_has(p_school_id, 'stores.setup') THEN RAISE EXCEPTION 'The numbers are handed in. Only someone with full control in Stores can take this count back' USING ERRCODE = '42501'; END IF;
  IF store_text(p_reason) IS NULL THEN RAISE EXCEPTION 'Say why it is taken back'; END IF;
  IF v_count.finished_at IS NOT NULL THEN
    PERFORM 1 FROM store_items WHERE id IN (SELECT item_id FROM store_count_lines WHERE count_id = p_id AND counted IS NOT NULL) ORDER BY id FOR UPDATE;
    SELECT i.name, c.count_no INTO r FROM store_count_lines l JOIN store_count_lines n ON n.item_id = l.item_id AND n.count_id <> l.count_id AND n.counted IS NOT NULL JOIN store_counts c ON c.id = n.count_id JOIN store_items i ON i.id = l.item_id
    WHERE l.count_id = p_id AND l.counted IS NOT NULL AND c.finished_at > v_count.finished_at AND c.voided_at IS NULL ORDER BY c.finished_at DESC, lower(i.name) LIMIT 1;
    IF r.name IS NOT NULL THEN RAISE EXCEPTION '% was counted again after this, in %. That count comes first', r.name, r.count_no; END IF;
    DELETE FROM store_moves m USING store_count_lines l WHERE m.count_line_id = l.id AND l.count_id = p_id;
  END IF;
  UPDATE store_counts SET voided_at = now(), void_reason = left(store_text(p_reason), 300), voided_by = auth.uid() WHERE id = p_id;
  IF v_count.finished_at IS NOT NULL THEN
    FOR r IN SELECT item_id FROM store_count_lines WHERE count_id = p_id AND counted > expected LOOP PERFORM store_check_stock(r.item_id); END LOOP;
  END IF;
END;
$$;

-- =====================================================================
-- 5. What changes things: what is written off
-- =====================================================================

-- Takes the goods of a write-off out of the stock. The caller has checked who asks.
CREATE OR REPLACE FUNCTION public.store_take_off(p_off store_write_offs)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r RECORD;
BEGIN
  PERFORM 1 FROM store_items WHERE id IN (SELECT item_id FROM store_write_off_lines WHERE write_off_id = p_off.id) ORDER BY id FOR UPDATE;
  INSERT INTO store_moves (school_id, item_id, day, kind, quantity, write_off_line_id, created_by)
  SELECT p_off.school_id, l.item_id, p_off.day, 'write_off', -l.quantity, l.id, auth.uid() FROM store_write_off_lines l WHERE l.write_off_id = p_off.id ORDER BY l.place;
  FOR r IN SELECT DISTINCT item_id FROM store_write_off_lines WHERE write_off_id = p_off.id LOOP PERFORM store_check_stock(r.item_id); END LOOP;
  UPDATE store_write_offs SET approved_at = now(), approved_by = auth.uid() WHERE id = p_off.id;
END;
$$;

-- Writes something off, or asks for it. The same id again gives the same write-off.
--   p_off    { day, why, how, to_whom, valued_at, valued_by, got, receipt_no, decided_by: [names], note }
--   p_lines  [{ item_id, quantity }]. quantity: in the unit of the item
--   p_agree  someone with full control agrees at once. Otherwise it waits
CREATE OR REPLACE FUNCTION public.save_store_write_off(p_school_id UUID, p_id UUID, p_off JSONB, p_lines JSONB, p_agree BOOLEAN)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_lines JSONB := CASE WHEN jsonb_typeof(p_lines) = 'array' THEN p_lines ELSE '[]' END;
  v_off   store_write_offs;
  v_item  store_items;
  v_day   DATE := NULLIF(p_off ->> 'day', '')::date;
  v_why   TEXT := COALESCE(p_off ->> 'why', '');
  v_how   TEXT := CASE WHEN p_off ->> 'why' IN ('lost', 'stolen') THEN 'gone' ELSE COALESCE(p_off ->> 'how', '') END;
  v_by    TEXT[];
  v_left  NUMERIC;
  v_start DATE;
  v_no    TEXT;
  r       RECORD;
BEGIN
  PERFORM store_check(p_school_id, 'stores.edit');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('store_write_off' || p_id::text, 0)); -- sent twice at once
  SELECT * INTO v_off FROM store_write_offs WHERE id = p_id;
  IF v_off.id IS NOT NULL THEN
    IF v_off.school_id <> p_school_id THEN RAISE EXCEPTION 'This was not found' USING ERRCODE = '42501'; END IF;
    RETURN jsonb_build_object('id', v_off.id, 'off_no', v_off.off_no, 'is_agreed', v_off.approved_at IS NOT NULL);
  END IF;
  IF COALESCE(p_agree, false) AND NOT store_has(p_school_id, 'stores.setup') THEN RAISE EXCEPTION 'Only someone with full control in Stores can agree to this' USING ERRCODE = '42501'; END IF;

  IF v_day IS NULL OR v_day > store_today() OR v_day < store_today() - 400 THEN RAISE EXCEPTION 'Choose the day on which it is taken out: today, or in the last year'; END IF;
  IF v_why NOT IN ('spoilt', 'expired', 'broken', 'lost', 'stolen', 'unneeded') THEN RAISE EXCEPTION 'Say why it is written off'; END IF;
  IF v_how NOT IN ('destroyed', 'sold', 'given', 'gone') OR (v_how = 'gone' AND v_why NOT IN ('lost', 'stolen')) THEN RAISE EXCEPTION 'Say what happens to it'; END IF;
  IF jsonb_array_length(v_lines) = 0 THEN RAISE EXCEPTION 'Type what is written off'; END IF;
  IF jsonb_array_length(v_lines) > 200 THEN RAISE EXCEPTION 'That is more than 200 lines. Save them in parts'; END IF;
  SELECT array_agg(y.name ORDER BY y.n) INTO v_by FROM (SELECT store_text(x.name) AS name, min(x.n) AS n FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(p_off -> 'decided_by') = 'array' THEN p_off -> 'decided_by' ELSE '[]' END) WITH ORDINALITY AS x(name, n) WHERE store_text(x.name) IS NOT NULL GROUP BY 1) y;
  IF length(store_text(p_off ->> 'to_whom')) > 100 OR length(store_text(p_off ->> 'valued_by')) > 100 OR length(store_text(p_off ->> 'receipt_no')) > 40 OR length(store_text(p_off ->> 'note')) > 300 OR cardinality(v_by) > 12 OR EXISTS (SELECT 1 FROM unnest(v_by) n WHERE length(n) > 80) THEN RAISE EXCEPTION 'Keep what you write shorter'; END IF;
  IF (p_off ->> 'valued_at')::numeric NOT BETWEEN 0 AND 1e11 OR (p_off ->> 'got')::numeric NOT BETWEEN 0 AND 1e11 THEN RAISE EXCEPTION 'The amount is not right'; END IF;

  v_no := 'WOF-' || EXTRACT(YEAR FROM v_day)::int || '-' || lpad(public.next_fee_doc_no(p_school_id, 'WOF', EXTRACT(YEAR FROM v_day)::int)::text, 6, '0');
  INSERT INTO store_write_offs (id, school_id, off_no, day, why, how, to_whom, valued_at, valued_by, got, receipt_no, decided_by, note, created_by)
  VALUES (p_id, p_school_id, v_no, v_day, v_why, v_how, CASE WHEN v_how IN ('sold', 'given') THEN store_text(p_off ->> 'to_whom') END, CASE WHEN v_how <> 'gone' THEN round((p_off ->> 'valued_at')::numeric, 2) END, CASE WHEN v_how <> 'gone' THEN store_text(p_off ->> 'valued_by') END,
    CASE WHEN v_how = 'sold' THEN round((p_off ->> 'got')::numeric, 2) END, CASE WHEN v_how = 'sold' THEN store_text(p_off ->> 'receipt_no') END, COALESCE(v_by, '{}'), store_text(p_off ->> 'note'), auth.uid())
  RETURNING * INTO v_off;

  FOR r IN SELECT l.n, x.item_id, round(x.quantity, 3) AS quantity FROM jsonb_array_elements(v_lines) WITH ORDINALITY AS l(line, n), jsonb_to_record(l.line) AS x(item_id UUID, quantity NUMERIC) ORDER BY l.n LOOP
    SELECT * INTO v_item FROM store_items WHERE id = r.item_id AND school_id = p_school_id;
    IF v_item.id IS NULL THEN RAISE EXCEPTION 'One of the items was not found. Open the page again' USING HINT = 'changed'; END IF;
    IF r.quantity IS NULL OR r.quantity <= 0 OR r.quantity >= 1e9 THEN RAISE EXCEPTION 'Type how much % is written off', v_item.name; END IF;
    SELECT day INTO v_start FROM store_moves WHERE item_id = v_item.id AND kind = 'start';
    IF v_start IS NULL THEN RAISE EXCEPTION '% is not counted yet. Count it first', v_item.name; END IF;
    IF v_start > v_day THEN RAISE EXCEPTION '% was counted on %. What was gone before that day is not in that count', v_item.name, to_char(v_start, 'FMDD FMMonth YYYY'); END IF;
    INSERT INTO store_write_off_lines (school_id, write_off_id, place, item_id, unit, pack, pack_size, quantity) VALUES (p_school_id, p_id, r.n, v_item.id, v_item.unit, v_item.pack, v_item.pack_size, r.quantity);
  END LOOP;
  -- What is only asked for stays in the stock, but there has to be that much.
  FOR r IN SELECT l.item_id, sum(l.quantity) AS n FROM store_write_off_lines l WHERE l.write_off_id = p_id GROUP BY l.item_id LOOP
    SELECT i.* INTO v_item FROM store_items i WHERE i.id = r.item_id;
    SELECT COALESCE(sum(m.quantity), 0) INTO v_left FROM store_moves m WHERE m.item_id = r.item_id;
    IF r.n > v_left THEN RAISE EXCEPTION 'There is only % % of %', store_figure(v_left), v_item.unit, v_item.name; END IF;
  END LOOP;
  IF COALESCE(p_agree, false) THEN PERFORM store_take_off(v_off); END IF;
  RETURN jsonb_build_object('id', p_id, 'off_no', v_no, 'is_agreed', COALESCE(p_agree, false));
END;
$$;

-- Someone with full control agrees to what was asked for: it leaves the stock.
CREATE OR REPLACE FUNCTION public.approve_store_write_off(p_school_id UUID, p_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_off store_write_offs;
BEGIN
  PERFORM store_check(p_school_id, 'stores.setup');
  SELECT * INTO v_off FROM store_write_offs WHERE id = p_id AND school_id = p_school_id FOR UPDATE;
  IF v_off.id IS NULL THEN RAISE EXCEPTION 'This was not found' USING ERRCODE = '42501'; END IF;
  IF v_off.voided_at IS NOT NULL THEN RAISE EXCEPTION '% was taken back', v_off.off_no USING HINT = 'changed'; END IF;
  IF v_off.approved_at IS NOT NULL THEN RETURN; END IF;
  PERFORM store_take_off(v_off);
END;
$$;

-- Takes a write-off back: its goods are in the stock again. What only waits can be taken back by whoever asked for it
-- too. This is also how someone with full control says no.
CREATE OR REPLACE FUNCTION public.void_store_write_off(p_school_id UUID, p_id UUID, p_reason TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_off store_write_offs;
BEGIN
  PERFORM store_check(p_school_id, 'stores.edit');
  SELECT * INTO v_off FROM store_write_offs WHERE id = p_id AND school_id = p_school_id FOR UPDATE;
  IF v_off.id IS NULL THEN RAISE EXCEPTION 'This was not found' USING ERRCODE = '42501'; END IF;
  IF v_off.voided_at IS NOT NULL THEN RETURN; END IF;
  IF NOT (store_has(p_school_id, 'stores.setup') OR (v_off.approved_at IS NULL AND COALESCE(v_off.created_by = auth.uid(), false))) THEN RAISE EXCEPTION 'Only someone with full control in Stores can take this back' USING ERRCODE = '42501'; END IF;
  IF store_text(p_reason) IS NULL THEN RAISE EXCEPTION 'Say why it is taken back'; END IF;
  PERFORM 1 FROM store_items WHERE id IN (SELECT item_id FROM store_write_off_lines WHERE write_off_id = p_id) ORDER BY id FOR UPDATE;
  DELETE FROM store_moves m USING store_write_off_lines l WHERE m.write_off_line_id = l.id AND l.write_off_id = p_id;
  UPDATE store_write_offs SET voided_at = now(), void_reason = left(store_text(p_reason), 300), voided_by = auth.uid() WHERE id = p_id;
END;
$$;

-- As in step 4. An item that was counted again or written off stays too.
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
  IF EXISTS (SELECT 1 FROM store_count_lines WHERE item_id = p_id) THEN RAISE EXCEPTION '% is in a stock count, so it stays on record. You can stop using it', v_name; END IF;
  IF EXISTS (SELECT 1 FROM store_write_off_lines WHERE item_id = p_id) THEN RAISE EXCEPTION '% was written off, so it stays on record. You can stop using it', v_name; END IF;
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
