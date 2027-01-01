-- Stores, step 3: what goes out.
--
--   store_takers       the places that take things: kitchen, boarding, laboratory
--   store_issues       one issue voucher (SIV-2026-000001): to a place, a member of staff, a class, a
--                      learner, a bus or Sports. Or goods that go back to the supplier: then it names the
--                      delivery that they came with
--   store_issue_lines  what went out, in the unit of the item. Each is a move of the kind 'issue'. To
--                      Sports, a line can be a kind of kit there: it then has that many more
--
-- A voucher that was written down wrongly is taken back: its goods are in the stock again, and its number
-- stays.
--
-- What it cost: the oldest is used first, as for what is left. What goes back to a supplier is taken from its
-- own delivery. Nothing is kept: when a price becomes known later, everything follows. So what was given out and
-- what is left always come to what was paid. Nothing here posts anything in the accounts.
--
-- Goods that went back are no longer accepted: their order waits for them again, and Finance sees that the
-- bill is for more than what stayed.
--
-- Safe to run again. Run it after 20270120100000 and 20270107100000. Run it again after one of 20270119100000
-- and 20270120100000 was run again: they bring back older versions of the functions here.

-- =====================================================================
-- 1. The tables
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.store_takers (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  name       TEXT NOT NULL CHECK (name <> '')
);
CREATE UNIQUE INDEX IF NOT EXISTS store_takers_name ON public.store_takers (school_id, lower(name));

-- to_name: the name on that day of the member of staff, the learner, the bus, or the stream of a class. It
-- stays when they are gone.
CREATE TABLE IF NOT EXISTS public.store_issues (
  id          UUID PRIMARY KEY,
  school_id   UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  siv_no      TEXT NOT NULL,
  day         DATE NOT NULL,
  to_kind     TEXT NOT NULL CHECK (to_kind IN ('place', 'staff', 'class', 'learner', 'bus', 'sports', 'supplier')),
  taker_id    UUID REFERENCES store_takers(id),
  staff_id    UUID REFERENCES staff(id) ON DELETE SET NULL,
  level_id    TEXT,
  stream_id   UUID REFERENCES streams(id) ON DELETE SET NULL, -- NULL for a class: all of its streams
  student_id  UUID REFERENCES students(id) ON DELETE SET NULL,
  bus_id      UUID REFERENCES transport_buses(id) ON DELETE SET NULL,
  delivery_id UUID REFERENCES store_deliveries(id),
  to_name     TEXT,
  taken_by    TEXT,                                        -- who signs for it
  what_for    TEXT,                                        -- for goods that go back: why
  book_no     TEXT,                                        -- the page in the signed book, in a school that keeps one
  voided_at   TIMESTAMPTZ,
  void_reason TEXT,
  voided_by   UUID,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by  UUID,
  UNIQUE (school_id, siv_no),
  CHECK ((to_kind = 'place') = (taker_id IS NOT NULL)),
  CHECK ((to_kind = 'class') = (level_id IS NOT NULL)),
  CHECK ((to_kind = 'supplier') = (delivery_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS store_issues_day ON public.store_issues (school_id, day);
CREATE INDEX IF NOT EXISTS store_issues_taker ON public.store_issues (taker_id) WHERE taker_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS store_issues_staff ON public.store_issues (staff_id) WHERE staff_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS store_issues_stream ON public.store_issues (stream_id) WHERE stream_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS store_issues_student ON public.store_issues (student_id) WHERE student_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS store_issues_bus ON public.store_issues (bus_id) WHERE bus_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS store_issues_delivery ON public.store_issues (delivery_id) WHERE delivery_id IS NOT NULL;

-- unit, pack and pack_size: as they were on that day.
CREATE TABLE IF NOT EXISTS public.store_issue_lines (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id        UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  issue_id         UUID NOT NULL REFERENCES store_issues(id) ON DELETE CASCADE,
  place            INT NOT NULL,
  item_id          UUID NOT NULL REFERENCES store_items(id),
  delivery_line_id UUID REFERENCES store_delivery_lines(id), -- what goes back
  kit_id           UUID REFERENCES sport_kit(id) ON DELETE SET NULL,
  unit             TEXT NOT NULL,
  pack             TEXT,
  pack_size        NUMERIC(12, 3),
  quantity         NUMERIC(14, 3) NOT NULL CHECK (quantity > 0)
);
CREATE INDEX IF NOT EXISTS store_issue_lines_issue ON public.store_issue_lines (issue_id);
CREATE INDEX IF NOT EXISTS store_issue_lines_item ON public.store_issue_lines (item_id);
CREATE INDEX IF NOT EXISTS store_issue_lines_delivery ON public.store_issue_lines (delivery_line_id) WHERE delivery_line_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS store_issue_lines_kit ON public.store_issue_lines (kit_id) WHERE kit_id IS NOT NULL;

ALTER TABLE public.store_moves ADD COLUMN IF NOT EXISTS issue_line_id UUID UNIQUE REFERENCES store_issue_lines(id) ON DELETE CASCADE;
ALTER TABLE public.store_moves DROP CONSTRAINT IF EXISTS store_moves_kind;
ALTER TABLE public.store_moves ADD CONSTRAINT store_moves_kind CHECK (kind IN ('start', 'delivery', 'issue') AND (kind = 'delivery') = (delivery_line_id IS NOT NULL) AND (kind = 'issue') = (issue_line_id IS NOT NULL) AND (kind = 'issue') = (quantity < 0)) NOT VALID;

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['store_takers', 'store_issues', 'store_issue_lines'] LOOP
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

-- As in step 2, and with who got it.
CREATE OR REPLACE FUNCTION public.store_named(p_row JSONB)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE WHEN p_row IS NULL THEN NULL ELSE (p_row - ARRAY['kind_id', 'place_id', 'item_id', 'seq', 'order_id', 'bill_id', 'delivery_id', 'delivery_line_id', 'order_item_id', 'issue_id', 'issue_line_id', 'taker_id', 'staff_id', 'student_id', 'bus_id', 'stream_id', 'kit_id'])
    || CASE WHEN p_row ? 'kind_id' THEN jsonb_build_object('store_kind', (SELECT name FROM store_kinds WHERE id = (p_row ->> 'kind_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'place_id' THEN jsonb_build_object('store_place', (SELECT name FROM store_places WHERE id = (p_row ->> 'place_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'item_id' THEN COALESCE((SELECT jsonb_build_object('item', name, 'unit', unit) FROM store_items WHERE id = (p_row ->> 'item_id')::uuid), '{}') ELSE '{}' END
    || CASE WHEN p_row ? 'order_id' THEN jsonb_build_object('for_order', (SELECT lpo_no FROM purchase_orders WHERE id = (p_row ->> 'order_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'bill_id' THEN jsonb_build_object('for_bill', (SELECT bill_no FROM supplier_invoices WHERE id = (p_row ->> 'bill_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'delivery_id' THEN jsonb_build_object('delivery', (SELECT grn_no FROM store_deliveries WHERE id = (p_row ->> 'delivery_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'issue_id' THEN jsonb_build_object('voucher', (SELECT siv_no FROM store_issues WHERE id = (p_row ->> 'issue_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ->> 'issue_line_id' IS NOT NULL THEN jsonb_build_object('voucher', (SELECT s.siv_no FROM store_issue_lines l JOIN store_issues s ON s.id = l.issue_id WHERE l.id = (p_row ->> 'issue_line_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ->> 'taker_id' IS NOT NULL THEN jsonb_build_object('to_name', (SELECT name FROM store_takers WHERE id = (p_row ->> 'taker_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ->> 'kit_id' IS NOT NULL THEN jsonb_build_object('to_kit', (SELECT name FROM sport_kit WHERE id = (p_row ->> 'kit_id')::uuid)) ELSE '{}' END END
$$;

-- =====================================================================
-- 2. What the functions share. Nobody can call these from outside
-- =====================================================================

-- Who got it, by the name of today or else of that day. For a class: its stream. The app knows the name of the
-- class itself. Goods that went back: the supplier.
CREATE OR REPLACE FUNCTION public.store_to_name(p_issue store_issues)
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE p_issue.to_kind
    WHEN 'place' THEN (SELECT name FROM store_takers WHERE id = p_issue.taker_id)
    WHEN 'class' THEN COALESCE((SELECT name FROM streams WHERE id = p_issue.stream_id), p_issue.to_name)
    WHEN 'supplier' THEN (SELECT COALESCE(s.name, d.from_name) FROM store_deliveries d LEFT JOIN suppliers s ON s.id = d.supplier_id WHERE d.id = p_issue.delivery_id)
    ELSE p_issue.to_name END
$$;

-- How much of each line of a delivery went back to the supplier.
CREATE OR REPLACE FUNCTION public.store_sent_back(p_school_id UUID, p_day DATE DEFAULT NULL)
RETURNS TABLE (line UUID, n NUMERIC)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT l.delivery_line_id, sum(l.quantity) FROM store_issues s JOIN store_issue_lines l ON l.issue_id = s.id
  WHERE s.school_id = p_school_id AND s.to_kind = 'supplier' AND s.voided_at IS NULL AND (p_day IS NULL OR s.day <= p_day) GROUP BY 1
$$;

-- Everything that came in, without what went back of it: a lot for each time.
CREATE OR REPLACE FUNCTION public.store_lots(p_school_id UUID, p_day DATE DEFAULT NULL, p_items UUID[] DEFAULT NULL)
RETURNS TABLE (item_id UUID, day DATE, seq BIGINT, quantity NUMERIC, cost NUMERIC, expires_on DATE)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT m.item_id, m.day, m.seq, m.quantity - COALESCE(b.n, 0), m.cost - round(m.cost * COALESCE(b.n, 0) / m.quantity, 2), m.expires_on
  FROM store_moves m LEFT JOIN store_sent_back(p_school_id, p_day) b ON b.line = m.delivery_line_id
  WHERE m.school_id = p_school_id AND m.quantity > 0 AND m.quantity > COALESCE(b.n, 0) AND (p_day IS NULL OR m.day <= p_day) AND (p_items IS NULL OR m.item_id = ANY (p_items))
$$;

-- As in step 1. What went back to a supplier is taken from its own delivery, and all else from the oldest.
CREATE OR REPLACE FUNCTION public.store_left(p_school_id UUID, p_day DATE)
RETURNS TABLE (item_id UUID, quantity NUMERIC, value NUMERIC, expires_on DATE)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH held AS (
    SELECT m.item_id, sum(m.quantity) AS quantity FROM store_moves m WHERE m.school_id = p_school_id AND m.day <= p_day GROUP BY m.item_id
  ), lots AS (
    SELECT m.item_id, m.quantity, m.cost, m.expires_on, h.quantity
      - COALESCE(sum(m.quantity) OVER (PARTITION BY m.item_id ORDER BY m.day DESC, m.seq DESC ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING), 0) AS older -- what is left without the newer ones
    FROM store_lots(p_school_id, p_day) m JOIN held h ON h.item_id = m.item_id
  )
  SELECT h.item_id, h.quantity,
    CASE WHEN h.quantity = 0 THEN 0 WHEN bool_or(l.cost IS NULL) THEN NULL ELSE round(sum(l.cost * least(l.quantity, l.older) / l.quantity), 2) END,
    min(l.expires_on)
  FROM held h LEFT JOIN lots l ON l.item_id = h.item_id AND l.older > 0
  GROUP BY h.item_id, h.quantity
$$;

-- What each line that went out cost. NULL: the price of a part of it is not known.
--
-- The lots of an item lie one behind the other, from 0 up, and so do the lines that went out: the third line went
-- from 110 to 130 kg. What it cost is what the first 130 kg cost less what the first 110 did. at: the lot in which
-- such a point lies.
CREATE OR REPLACE FUNCTION public.store_issue_costs(p_school_id UUID, p_items UUID[] DEFAULT NULL)
RETURNS TABLE (line UUID, cost NUMERIC)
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
    SELECT m.item_id, m.issue_line_id AS line, -m.quantity AS quantity, sum(-m.quantity) OVER (PARTITION BY m.item_id ORDER BY m.day, m.seq) AS until
    FROM store_moves m JOIN store_issue_lines l ON l.id = m.issue_line_id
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
    SELECT l.id AS line, m.cost, m.quantity AS of_all, l.quantity, sum(l.quantity) OVER (PARTITION BY l.delivery_line_id ORDER BY s.day, o.seq) AS until
    FROM store_issues s JOIN store_issue_lines l ON l.issue_id = s.id JOIN store_moves o ON o.issue_line_id = l.id JOIN store_moves m ON m.delivery_line_id = l.delivery_line_id
    WHERE s.school_id = p_school_id AND s.to_kind = 'supplier' AND s.voided_at IS NULL AND (p_items IS NULL OR l.item_id = ANY (p_items))
  )
  -- Half a cent goes down here, because it goes up in what is left.
  SELECT w.line, CASE WHEN max(w.unknown) = min(w.unknown) THEN ceil(max(w.cost) * 100 - 0.5) / 100 - ceil(min(w.cost) * 100 - 0.5) / 100 END FROM worth w GROUP BY w.line
  UNION ALL SELECT b.line, round(b.cost * b.until / b.of_all, 2) - round(b.cost * (b.until - b.quantity) / b.of_all, 2) FROM back b
$$;

-- As in step 2. What went back to the supplier is no longer accepted.
CREATE OR REPLACE FUNCTION public.store_goods_of_bills(p_school_id UUID, p_bill_id UUID DEFAULT NULL)
RETURNS TABLE (bill_id UUID, goods TEXT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH billed AS (
    SELECT i.id AS bill, COALESCE(l.store_item_id, o.store_item_id) AS item, sum(l.quantity * COALESCE(l.store_size, o.store_size, 1)) AS n
    FROM supplier_invoices i JOIN supplier_invoice_items l ON l.invoice_id = i.id LEFT JOIN purchase_order_items o ON o.id = l.order_item_id
    WHERE i.school_id = p_school_id AND i.status <> 'void' AND (p_bill_id IS NULL OR i.id = p_bill_id) AND COALESCE(l.store_item_id, o.store_item_id) IS NOT NULL
    GROUP BY 1, 2
  ), came AS (
    SELECT d.bill_id AS bill, l.item_id AS item, sum(l.delivered - l.rejected - COALESCE(b.n, 0)) AS n
    FROM store_deliveries d JOIN store_delivery_lines l ON l.delivery_id = d.id LEFT JOIN store_sent_back(p_school_id) b ON b.line = l.id
    WHERE d.school_id = p_school_id AND d.bill_id IS NOT NULL AND (p_bill_id IS NULL OR d.bill_id = p_bill_id) AND d.voided_at IS NULL AND l.item_id IS NOT NULL
    GROUP BY 1, 2
  )
  SELECT b.bill, CASE WHEN bool_and(COALESCE(c.n, 0) >= b.n - 0.001) THEN 'in' WHEN sum(COALESCE(c.n, 0)) = 0 THEN 'not' ELSE 'part' END
  FROM billed b LEFT JOIN came c ON c.bill = b.bill AND c.item = b.item GROUP BY b.bill
$$;

CREATE OR REPLACE FUNCTION public.store_order_lines(p_school_id UUID, p_order_id UUID DEFAULT NULL)
RETURNS TABLE (order_id UUID, order_item_id UUID, accepted NUMERIC, rejected NUMERIC, billed NUMERIC, to_come NUMERIC)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH came AS (
    SELECT l.order_item_id AS line, sum(l.delivered - l.rejected - COALESCE(b.n, 0)) AS accepted, sum(l.rejected) AS rejected
    FROM store_delivery_lines l JOIN store_deliveries d ON d.id = l.delivery_id LEFT JOIN store_sent_back(p_school_id) b ON b.line = l.id
    WHERE d.school_id = p_school_id AND d.order_id IS NOT NULL AND (p_order_id IS NULL OR d.order_id = p_order_id) AND d.voided_at IS NULL AND l.order_item_id IS NOT NULL
    GROUP BY 1
  ), charged AS (
    SELECT l.order_item_id AS line, sum(l.quantity) AS n
    FROM supplier_invoice_items l JOIN supplier_invoices i ON i.id = l.invoice_id
    WHERE i.school_id = p_school_id AND i.purchase_order_id IS NOT NULL AND (p_order_id IS NULL OR i.purchase_order_id = p_order_id) AND i.status <> 'void' AND l.order_item_id IS NOT NULL
    GROUP BY 1
  ), both_of AS (
    SELECT o.id AS po, o.status, i.id AS line, i.quantity, i.store_item_id, round(COALESCE(c.accepted, 0) / COALESCE(i.store_size, 1), 3) AS accepted, round(COALESCE(c.rejected, 0) / COALESCE(i.store_size, 1), 3) AS rejected, COALESCE(b.n, 0) AS billed
    FROM purchase_orders o JOIN purchase_order_items i ON i.po_id = o.id LEFT JOIN came c ON c.line = i.id LEFT JOIN charged b ON b.line = i.id
    WHERE o.school_id = p_school_id AND (p_order_id IS NULL OR o.id = p_order_id)
  )
  SELECT po, line, accepted, rejected, billed,
    CASE status WHEN 'open' THEN greatest(quantity - accepted, 0) WHEN 'billed' THEN CASE WHEN store_item_id IS NULL THEN 0 ELSE greatest(billed - accepted, 0) END ELSE 0 END
  FROM both_of
$$;

CREATE OR REPLACE FUNCTION public.store_delivery_for_bill(p_delivery store_deliveries)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object('id', p_delivery.id, 'grn_no', p_delivery.grn_no, 'day', p_delivery.day, 'supplier_id', p_delivery.supplier_id, 'order_id', p_delivery.order_id, 'bill_id', p_delivery.bill_id, 'note_no', p_delivery.note_no,
    'lines', (SELECT jsonb_agg(jsonb_build_object('item_id', l.item_id, 'order_item_id', l.order_item_id, 'name', COALESCE(i.name, l.description), 'unit', l.unit, 'pack', l.pack, 'pack_size', l.pack_size, 'accepted', l.delivered - l.rejected - l.back, 'rejected', l.rejected, 'reason', l.reason, 'cost', CASE WHEN l.back = 0 OR l.cost IS NULL THEN l.cost ELSE l.cost - round(l.cost * l.back / (l.delivered - l.rejected), 2) END) ORDER BY l.place)
      FROM (SELECT l.*, COALESCE((SELECT sum(b.quantity) FROM store_issue_lines b JOIN store_issues s ON s.id = b.issue_id WHERE b.delivery_line_id = l.id AND s.voided_at IS NULL), 0) AS back
        FROM store_delivery_lines l WHERE l.delivery_id = p_delivery.id) l LEFT JOIN store_items i ON i.id = l.item_id))
$$;

-- The id of a place that takes things. One that is not there yet is made.
CREATE OR REPLACE FUNCTION public.store_taker_of(p_school_id UUID, p_name TEXT)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id UUID;
BEGIN
  INSERT INTO store_takers (school_id, name) VALUES (p_school_id, p_name) ON CONFLICT (school_id, lower(name)) DO NOTHING;
  SELECT id INTO v_id FROM store_takers WHERE school_id = p_school_id AND lower(name) = lower(p_name);
  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.store_uses(p_school_id UUID, p_department TEXT)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT COALESCE((SELECT p_department = ANY (departments) FROM school_registrations WHERE id = p_school_id), false) $$;

-- =====================================================================
-- 3. What the pages read
-- =====================================================================

-- Who can get something, for the window to give out. Names, and no more than that.
--   takers   the places, with who took things for each the last time, and how many vouchers there are
--   kits     the kinds of kit in Sports. kit_of: what an item was there the last time
CREATE OR REPLACE FUNCTION public.get_store_people(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM store_check(p_school_id, 'stores.edit');
  RETURN jsonb_build_object(
    'takers', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'issues', (SELECT count(*) FROM store_issues s WHERE s.taker_id = t.id),
        'last_by', (SELECT s.taken_by FROM store_issues s WHERE s.taker_id = t.id AND s.voided_at IS NULL ORDER BY s.day DESC, s.created_at DESC LIMIT 1)) ORDER BY lower(t.name)), '[]') FROM store_takers t WHERE t.school_id = p_school_id),
    'staff', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', st.id, 'name', st.full_name, 'job', st.role) ORDER BY lower(st.full_name)), '[]') FROM staff st WHERE st.school_id = p_school_id),
    'classes', (SELECT COALESCE(jsonb_agg(jsonb_build_object('level_id', c.level_id, 'stream_id', c.stream_id, 'stream', t.name, 'learners', c.n) ORDER BY c.level_id, lower(t.name)), '[]')
      FROM (SELECT level_id, stream_id, count(*) AS n FROM students WHERE school_id = p_school_id AND COALESCE(status, 'Active') = 'Active' AND level_id IS NOT NULL GROUP BY 1, 2) c LEFT JOIN streams t ON t.id = c.stream_id),
    'buses', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', b.id, 'name', b.name, 'plate', b.plate) ORDER BY lower(b.name)), '[]') FROM transport_buses b WHERE b.school_id = p_school_id AND b.is_active AND store_uses(p_school_id, 'transport')),
    'has_sports', store_uses(p_school_id, 'sports'),
    'kits', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', k.id, 'name', concat_ws(', ', p.name, k.name)) ORDER BY lower(p.name) NULLS LAST, lower(k.name)), '[]') FROM sport_kit k LEFT JOIN sports p ON p.id = k.sport_id WHERE k.school_id = p_school_id AND k.is_active AND store_uses(p_school_id, 'sports')),
    'kit_of', (SELECT COALESCE(jsonb_object_agg(x.item_id, x.kit_id), '{}') FROM (
      SELECT DISTINCT ON (l.item_id) l.item_id, l.kit_id FROM store_issue_lines l JOIN store_issues s ON s.id = l.issue_id WHERE l.school_id = p_school_id AND l.kit_id IS NOT NULL AND s.voided_at IS NULL ORDER BY l.item_id, s.created_at DESC) x)
  );
END;
$$;

-- Learners to give something to, by any part of their name or their admission number.
CREATE OR REPLACE FUNCTION public.find_store_learners(p_school_id UUID, p_text TEXT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_words TEXT[] := regexp_split_to_array(lower(store_text(p_text)), ' ');
BEGIN
  PERFORM store_check(p_school_id, 'stores.edit');
  IF COALESCE(length(store_text(p_text)), 0) < 2 THEN RETURN '[]'; END IF;
  RETURN (
    SELECT COALESCE(jsonb_agg(to_jsonb(x) ORDER BY lower(x.name), x.adm_no), '[]') FROM (
      SELECT s.id AS student_id, store_text(concat_ws(' ', s.first_name, s.last_name)) AS name, s.adm_no, s.level_id, t.name AS stream
      FROM students s LEFT JOIN streams t ON t.id = s.stream_id
      WHERE s.school_id = p_school_id AND COALESCE(s.status, 'Active') = 'Active' AND NOT EXISTS (SELECT 1 FROM unnest(v_words) AS word WHERE position(word IN lower(concat_ws(' ', s.first_name, s.last_name, s.adm_no))) = 0)
      ORDER BY lower(concat_ws(' ', s.first_name, s.last_name)), s.adm_no LIMIT 20
    ) x
  );
END;
$$;

-- The vouchers of some days with their lines, the newest first, or one of them.
CREATE OR REPLACE FUNCTION public.get_store_issues(p_school_id UUID, p_from DATE DEFAULT NULL, p_to DATE DEFAULT NULL, p_id UUID DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_full  BOOLEAN := store_has(p_school_id, 'stores.setup');
  v_edit  BOOLEAN := store_has(p_school_id, 'stores.edit');
  v_items UUID[];
BEGIN
  PERFORM store_check(p_school_id, 'stores.see');
  SELECT array_agg(DISTINCT l.item_id) INTO v_items FROM store_issues s JOIN store_issue_lines l ON l.issue_id = s.id
  WHERE s.school_id = p_school_id AND (p_id IS NULL OR s.id = p_id) AND (p_from IS NULL OR s.day >= p_from) AND (p_to IS NULL OR s.day <= p_to);
  RETURN (
    WITH people AS (
      SELECT DISTINCT ON (st.auth_user_id) st.auth_user_id, st.full_name FROM staff st WHERE st.school_id = p_school_id AND st.auth_user_id IS NOT NULL ORDER BY st.auth_user_id
    ), chosen AS (
      SELECT s.* FROM store_issues s WHERE s.school_id = p_school_id AND (p_id IS NULL OR s.id = p_id) AND (p_from IS NULL OR s.day >= p_from) AND (p_to IS NULL OR s.day <= p_to)
    ), lines AS (
      SELECT l.issue_id, jsonb_agg(jsonb_build_object('id', l.id, 'item_id', l.item_id, 'name', i.name, 'kind', k.name, 'unit', l.unit, 'pack', l.pack, 'pack_size', l.pack_size, 'quantity', l.quantity, 'cost', c.cost, 'kit_id', l.kit_id, 'kit', y.name, 'delivery_line_id', l.delivery_line_id) ORDER BY l.place) AS lines
      FROM store_issue_lines l JOIN chosen s ON s.id = l.issue_id JOIN store_items i ON i.id = l.item_id JOIN store_kinds k ON k.id = i.kind_id LEFT JOIN sport_kit y ON y.id = l.kit_id LEFT JOIN store_issue_costs(p_school_id, COALESCE(v_items, '{}')) c ON c.line = l.id
      GROUP BY l.issue_id
    )
    SELECT COALESCE(jsonb_agg(jsonb_build_object('id', s.id, 'siv_no', s.siv_no, 'day', s.day, 'to_kind', s.to_kind, 'to', store_to_name(s), 'taker_id', s.taker_id, 'staff_id', s.staff_id, 'level_id', s.level_id, 'stream_id', s.stream_id, 'student_id', s.student_id, 'bus_id', s.bus_id,
      'delivery_id', s.delivery_id, 'grn_no', d.grn_no, 'lpo_no', o.lpo_no, 'taken_by', s.taken_by, 'what_for', s.what_for, 'book_no', s.book_no, 'by', w.full_name, 'created_at', s.created_at, 'is_void', s.voided_at IS NOT NULL, 'void_reason', s.void_reason,
      'may_void', s.voided_at IS NULL AND (v_full OR (v_edit AND store_is_mine_today(s.created_by, s.created_at))), 'lines', l.lines) ORDER BY s.day DESC, s.created_at DESC), '[]')
    FROM chosen s JOIN lines l ON l.issue_id = s.id LEFT JOIN store_deliveries d ON d.id = s.delivery_id LEFT JOIN purchase_orders o ON o.id = d.order_id LEFT JOIN people w ON w.auth_user_id = s.created_by
  );
END;
$$;

-- For the search window: vouchers by their number, who got it, who took it, or the page in the book.
CREATE OR REPLACE FUNCTION public.find_store_issues(p_school_id UUID, p_text TEXT)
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
    SELECT COALESCE(jsonb_agg(to_jsonb(x) ORDER BY x.day DESC, x.siv_no DESC), '[]') FROM (
      SELECT s.id, s.siv_no, s.day, s.to_kind, n.name AS "to", s.level_id, s.voided_at IS NOT NULL AS is_void
      FROM store_issues s CROSS JOIN LATERAL (SELECT store_to_name(s) AS name) n
      WHERE s.school_id = p_school_id AND NOT EXISTS (SELECT 1 FROM unnest(v_words) AS word WHERE position(word IN lower(concat_ws(' ', s.siv_no, s.book_no, s.taken_by, n.name))) = 0)
      ORDER BY s.day DESC, s.siv_no DESC LIMIT 6
    ) x
  );
END;
$$;

-- What the store gave one learner, the newest first.
CREATE OR REPLACE FUNCTION public.get_store_learner(p_school_id UUID, p_student_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM store_check(p_school_id, 'stores.see');
  RETURN (
    SELECT COALESCE(jsonb_agg(jsonb_build_object('id', l.id, 'issue_id', s.id, 'siv_no', s.siv_no, 'day', s.day, 'name', i.name, 'unit', l.unit, 'pack', l.pack, 'pack_size', l.pack_size, 'quantity', l.quantity, 'what_for', s.what_for) ORDER BY s.day DESC, s.created_at DESC, l.place), '[]')
    FROM store_issues s JOIN store_issue_lines l ON l.issue_id = s.id JOIN store_items i ON i.id = l.item_id
    WHERE s.school_id = p_school_id AND s.student_id = p_student_id AND s.voided_at IS NULL
  );
END;
$$;

-- For Transport: what the buses got from the store, with what it cost. It is not written down there a second time.
CREATE OR REPLACE FUNCTION public.get_transport_store(p_school_id UUID, p_from DATE, p_to DATE)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_items UUID[];
BEGIN
  PERFORM transport_check(p_school_id, 'transport.see');
  IF NOT store_is_on(p_school_id) THEN RETURN '[]'; END IF;
  SELECT array_agg(DISTINCT l.item_id) INTO v_items FROM store_issues s JOIN store_issue_lines l ON l.issue_id = s.id WHERE s.school_id = p_school_id AND s.bus_id IS NOT NULL AND s.day BETWEEN p_from AND p_to;
  IF v_items IS NULL THEN RETURN '[]'; END IF;
  RETURN (
    SELECT COALESCE(jsonb_agg(jsonb_build_object('id', l.id, 'issue_id', s.id, 'bus_id', s.bus_id, 'bus', b.name, 'plate', b.plate, 'day', s.day, 'siv_no', s.siv_no, 'name', i.name, 'unit', l.unit, 'pack', l.pack, 'pack_size', l.pack_size, 'quantity', l.quantity, 'cost', c.cost, 'what_for', s.what_for, 'taken_by', s.taken_by) ORDER BY s.day DESC, s.created_at DESC, l.place), '[]')
    FROM store_issues s JOIN store_issue_lines l ON l.issue_id = s.id JOIN store_items i ON i.id = l.item_id JOIN transport_buses b ON b.id = s.bus_id LEFT JOIN store_issue_costs(p_school_id, v_items) c ON c.line = l.id
    WHERE s.school_id = p_school_id AND s.bus_id IS NOT NULL AND s.voided_at IS NULL AND s.day BETWEEN p_from AND p_to
  );
END;
$$;

-- As in step 2. sent_back: how much of a line went back to the supplier later.
CREATE OR REPLACE FUNCTION public.get_store_deliveries(p_school_id UUID, p_from DATE DEFAULT NULL, p_to DATE DEFAULT NULL, p_id UUID DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_full BOOLEAN := store_has(p_school_id, 'stores.setup'); -- asked once, not for every line
  v_edit BOOLEAN := store_has(p_school_id, 'stores.edit');
BEGIN
  PERFORM store_check(p_school_id, 'stores.see');
  RETURN (
    WITH people AS (
      SELECT DISTINCT ON (st.auth_user_id) st.auth_user_id, st.full_name FROM staff st WHERE st.school_id = p_school_id AND st.auth_user_id IS NOT NULL ORDER BY st.auth_user_id
    ), chosen AS (
      SELECT d.* FROM store_deliveries d WHERE d.school_id = p_school_id AND (p_id IS NULL OR d.id = p_id) AND (p_from IS NULL OR d.day >= p_from) AND (p_to IS NULL OR d.day <= p_to)
    ), lines AS (
      SELECT l.delivery_id, jsonb_agg(jsonb_build_object('id', l.id, 'item_id', l.item_id, 'name', COALESCE(i.name, l.description), 'kind', k.name, 'unit', l.unit, 'pack', l.pack, 'pack_size', l.pack_size, 'delivered', l.delivered, 'rejected', l.rejected, 'sent_back', COALESCE(b.n, 0),
        'reason', l.reason, 'cost', CASE WHEN m.id IS NULL THEN l.cost ELSE m.cost END, 'expires_on', l.expires_on, 'order_item_id', l.order_item_id, 'ordered', o.quantity, 'size', o.store_size, 'word', o.store_word) ORDER BY l.place) AS lines
      FROM store_delivery_lines l JOIN chosen d ON d.id = l.delivery_id LEFT JOIN store_items i ON i.id = l.item_id LEFT JOIN store_kinds k ON k.id = i.kind_id LEFT JOIN purchase_order_items o ON o.id = l.order_item_id LEFT JOIN store_moves m ON m.delivery_line_id = l.id LEFT JOIN store_sent_back(p_school_id) b ON b.line = l.id
      GROUP BY l.delivery_id
    )
    SELECT COALESCE(jsonb_agg(jsonb_build_object('id', d.id, 'grn_no', d.grn_no, 'day', d.day, 'source', d.source, 'from', COALESCE(s.name, d.from_name), 'supplier_id', d.supplier_id, 'order_id', d.order_id, 'lpo_no', o.lpo_no,
      'note_no', d.note_no, 'inspected_by', d.inspected_by, 'note', d.note, 'by', w.full_name, 'created_at', d.created_at, 'is_void', d.voided_at IS NOT NULL, 'void_reason', d.void_reason, 'is_billed', d.bill_id IS NOT NULL,
      'may_void', d.voided_at IS NULL AND (v_full OR (v_edit AND store_is_mine_today(d.created_by, d.created_at))), 'lines', l.lines) ORDER BY d.day DESC, d.created_at DESC), '[]')
    FROM chosen d JOIN lines l ON l.delivery_id = d.id LEFT JOIN suppliers s ON s.id = d.supplier_id LEFT JOIN purchase_orders o ON o.id = d.order_id LEFT JOIN people w ON w.auth_user_id = d.created_by
  );
END;
$$;

-- As in step 2. A line that went out says to whom, and on which voucher.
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
    ), lines AS (
      SELECT m.id, m.item_id, m.day, m.kind, m.quantity, m.cost, m.expires_on, w.full_name AS by, m.kind = 'start' AND (v_full OR (v_edit AND store_is_mine_today(m.created_by, m.created_at))) AS may_change, p.delivery_id, COALESCE(p.paper, g.siv_no) AS paper, p.note_no, p."from", p.source,
        g.issue_id, g."to", g.to_kind, g.level_id, g.book_no, g.what_for,
        sum(m.quantity) OVER inside AS balance, row_number() OVER inside AS place
      FROM store_moves m LEFT JOIN people w ON w.auth_user_id = m.created_by LEFT JOIN papers p ON p.id = m.delivery_line_id LEFT JOIN given g ON g.id = m.issue_line_id
      WHERE m.school_id = p_school_id AND (p_item_id IS NULL OR m.item_id = p_item_id) AND m.day <= COALESCE(p_to, store_today())
      WINDOW inside AS (PARTITION BY m.item_id ORDER BY m.day, (m.kind <> 'start'), (m.quantity < 0), m.seq)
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

-- =====================================================================
-- 4. What changes things
-- =====================================================================

-- Gives something out. The same id again gives the same voucher.
--   p_issue  { day, to_kind, taken_by, what_for, book_no } and, by to_kind:
--              place     to: its name. One that is not there yet is made
--              staff     staff_id           class    level_id, and stream_id for one stream
--              learner   student_id         bus      bus_id
--              supplier  delivery_id: what goes back, with the reason in what_for
--   p_lines  [{ item_id, quantity, kit_id, delivery_line_id }]. quantity: in the unit of the item
--              kit_id            to Sports: the kind of kit that it is there
--              delivery_line_id  what goes back
CREATE OR REPLACE FUNCTION public.save_store_issue(p_school_id UUID, p_id UUID, p_issue JSONB, p_lines JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_lines    JSONB := CASE WHEN jsonb_typeof(p_lines) = 'array' THEN p_lines ELSE '[]' END;
  v_was      store_issues;
  v_item     store_items;
  v_start    DATE;
  v_delivery store_deliveries;
  v_line     store_delivery_lines;
  v_left     NUMERIC;
  v_day      DATE := NULLIF(p_issue ->> 'day', '')::date;
  v_kind     TEXT := COALESCE(p_issue ->> 'to_kind', '');
  v_why      TEXT := store_text(p_issue ->> 'what_for');
  v_level    TEXT := CASE WHEN p_issue ->> 'to_kind' = 'class' THEN NULLIF(p_issue ->> 'level_id', '') END;
  v_taker    UUID;
  v_staff    UUID;
  v_stream   UUID;
  v_student  UUID;
  v_bus      UUID;
  v_name     TEXT;
  v_no       TEXT;
  v_id       UUID;
  r          RECORD;
BEGIN
  PERFORM store_check(p_school_id, 'stores.edit');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('store_issue' || p_id::text, 0)); -- sent twice at once
  SELECT * INTO v_was FROM store_issues WHERE id = p_id;
  IF v_was.id IS NOT NULL THEN
    IF v_was.school_id <> p_school_id THEN RAISE EXCEPTION 'This voucher was not found' USING ERRCODE = '42501'; END IF;
    RETURN jsonb_build_object('id', v_was.id, 'siv_no', v_was.siv_no);
  END IF;

  IF v_day IS NULL OR v_day > store_today() OR v_day < store_today() - 400 THEN RAISE EXCEPTION 'Choose the day on which it went out: today, or in the last year'; END IF;
  IF jsonb_array_length(v_lines) = 0 THEN RAISE EXCEPTION 'Type what goes out'; END IF;
  IF jsonb_array_length(v_lines) > 200 THEN RAISE EXCEPTION 'That is more than 200 lines. Save them in parts'; END IF;
  IF length(v_why) > 200 OR length(store_text(p_issue ->> 'taken_by')) > 100 OR length(store_text(p_issue ->> 'book_no')) > 40 THEN RAISE EXCEPTION 'Keep what you write shorter'; END IF;

  -- Who gets it.
  IF v_kind = 'place' THEN
    v_name := store_text(p_issue ->> 'to');
    IF v_name IS NULL THEN RAISE EXCEPTION 'Say who gets it'; END IF;
    IF length(v_name) > 40 THEN RAISE EXCEPTION 'That name is too long'; END IF;
    v_taker := store_taker_of(p_school_id, v_name);
    v_name := NULL;
  ELSIF v_kind = 'staff' THEN
    SELECT id, full_name INTO v_staff, v_name FROM staff WHERE id = NULLIF(p_issue ->> 'staff_id', '')::uuid AND school_id = p_school_id;
    IF v_staff IS NULL THEN RAISE EXCEPTION 'Choose who gets it'; END IF;
  ELSIF v_kind = 'class' THEN
    IF NULLIF(p_issue ->> 'stream_id', '') IS NOT NULL THEN
      SELECT id, name INTO v_stream, v_name FROM streams WHERE id = (p_issue ->> 'stream_id')::uuid AND school_id = p_school_id;
      IF v_stream IS NULL THEN RAISE EXCEPTION 'This class was not found. Open the page again' USING HINT = 'changed'; END IF;
    END IF;
    IF v_level IS NULL OR NOT EXISTS (SELECT 1 FROM students WHERE school_id = p_school_id AND level_id = v_level AND (v_stream IS NULL OR stream_id = v_stream)) THEN RAISE EXCEPTION 'Choose the class'; END IF;
  ELSIF v_kind = 'learner' THEN
    SELECT id, store_text(concat_ws(' ', first_name, last_name)) INTO v_student, v_name FROM students WHERE id = NULLIF(p_issue ->> 'student_id', '')::uuid AND school_id = p_school_id;
    IF v_student IS NULL THEN RAISE EXCEPTION 'Choose the learner'; END IF;
  ELSIF v_kind = 'bus' THEN
    SELECT id, name INTO v_bus, v_name FROM transport_buses WHERE id = NULLIF(p_issue ->> 'bus_id', '')::uuid AND school_id = p_school_id;
    IF v_bus IS NULL THEN RAISE EXCEPTION 'Choose the bus'; END IF;
  ELSIF v_kind = 'sports' THEN
    IF NOT store_uses(p_school_id, 'sports') THEN RAISE EXCEPTION 'This school does not use Sports in the app'; END IF;
  ELSIF v_kind = 'supplier' THEN
    SELECT * INTO v_delivery FROM store_deliveries WHERE id = NULLIF(p_issue ->> 'delivery_id', '')::uuid AND school_id = p_school_id FOR UPDATE; -- one at a time
    IF v_delivery.id IS NULL OR v_delivery.voided_at IS NOT NULL THEN RAISE EXCEPTION 'This delivery was not found, or it was taken back' USING HINT = 'changed'; END IF;
    IF v_delivery.source NOT IN ('supplier', 'bought') THEN RAISE EXCEPTION '% was not bought, so it does not go back', v_delivery.grn_no; END IF;
    IF v_day < v_delivery.day THEN RAISE EXCEPTION '% only came on %', v_delivery.grn_no, to_char(v_delivery.day, 'FMDD FMMonth YYYY'); END IF;
    IF v_why IS NULL THEN RAISE EXCEPTION 'Say why it goes back'; END IF;
  ELSE
    RAISE EXCEPTION 'Say who gets it';
  END IF;

  -- The items and the kit, always in the same order, so that two people do not wait for each other. From
  -- here on nobody else can give out the same.
  PERFORM 1 FROM store_items WHERE school_id = p_school_id AND id IN (SELECT NULLIF(l ->> 'item_id', '')::uuid FROM jsonb_array_elements(v_lines) l) ORDER BY id FOR UPDATE;
  IF v_kind = 'sports' THEN PERFORM sport_lock_kit(p_school_id, ARRAY(SELECT NULLIF(l ->> 'kit_id', '')::uuid FROM jsonb_array_elements(v_lines) l)); END IF;

  v_no := 'SIV-' || EXTRACT(YEAR FROM v_day)::int || '-' || lpad(public.next_fee_doc_no(p_school_id, 'SIV', EXTRACT(YEAR FROM v_day)::int)::text, 6, '0');
  INSERT INTO store_issues (id, school_id, siv_no, day, to_kind, taker_id, staff_id, level_id, stream_id, student_id, bus_id, delivery_id, to_name, taken_by, what_for, book_no, created_by)
  VALUES (p_id, p_school_id, v_no, v_day, v_kind, v_taker, v_staff, v_level, v_stream, v_student, v_bus, v_delivery.id, v_name, store_text(p_issue ->> 'taken_by'), v_why, store_text(p_issue ->> 'book_no'), auth.uid());

  FOR r IN
    SELECT l.n, x.item_id, round(x.quantity, 3) AS quantity, CASE WHEN v_kind = 'sports' THEN x.kit_id END AS kit_id, CASE WHEN v_kind = 'supplier' THEN x.delivery_line_id END AS delivery_line_id
    FROM jsonb_array_elements(v_lines) WITH ORDINALITY AS l(line, n), jsonb_to_record(l.line) AS x(item_id UUID, quantity NUMERIC, kit_id UUID, delivery_line_id UUID)
    ORDER BY l.n
  LOOP
    SELECT * INTO v_item FROM store_items WHERE id = r.item_id AND school_id = p_school_id;
    IF v_item.id IS NULL THEN RAISE EXCEPTION 'One of the items was not found. Open the page again' USING HINT = 'changed'; END IF;
    IF r.quantity IS NULL OR r.quantity <= 0 OR r.quantity >= 1e9 THEN RAISE EXCEPTION 'Type how much % goes out', v_item.name; END IF;
    SELECT day INTO v_start FROM store_moves WHERE item_id = v_item.id AND kind = 'start';
    IF v_start IS NULL THEN RAISE EXCEPTION '% is not counted yet. Count it first', v_item.name; END IF;
    IF v_start > v_day THEN RAISE EXCEPTION '% was counted on %. What went out before that day is not in that count', v_item.name, to_char(v_start, 'FMDD FMMonth YYYY'); END IF;

    IF v_kind = 'supplier' THEN
      SELECT * INTO v_line FROM store_delivery_lines WHERE id = r.delivery_line_id AND delivery_id = v_delivery.id AND item_id = v_item.id;
      IF v_line.id IS NULL THEN RAISE EXCEPTION '% did not come with %', v_item.name, v_delivery.grn_no USING HINT = 'changed'; END IF;
      SELECT v_line.delivered - v_line.rejected - COALESCE(sum(b.quantity), 0) INTO v_left FROM store_issue_lines b JOIN store_issues s ON s.id = b.issue_id WHERE b.delivery_line_id = v_line.id AND s.voided_at IS NULL;
      IF r.quantity > v_left THEN RAISE EXCEPTION 'Of % only % % came with % and did not go back yet', v_item.name, store_figure(v_left), v_item.unit, v_delivery.grn_no; END IF;
    END IF;
    IF r.kit_id IS NOT NULL THEN
      IF NOT EXISTS (SELECT 1 FROM sport_kit WHERE id = r.kit_id AND school_id = p_school_id) THEN RAISE EXCEPTION 'This kit was not found in Sports. Open the page again' USING HINT = 'changed'; END IF;
      IF r.quantity <> trunc(r.quantity) OR r.quantity > 10000 THEN RAISE EXCEPTION 'Kit is counted in whole pieces. Look at % again', v_item.name; END IF;
    END IF;

    INSERT INTO store_issue_lines (school_id, issue_id, place, item_id, delivery_line_id, kit_id, unit, pack, pack_size, quantity)
    VALUES (p_school_id, p_id, r.n, v_item.id, r.delivery_line_id, r.kit_id, v_item.unit, v_item.pack, v_item.pack_size, r.quantity)
    RETURNING id INTO v_id;
    INSERT INTO store_moves (school_id, item_id, day, kind, quantity, issue_line_id, created_by) VALUES (p_school_id, v_item.id, v_day, 'issue', -r.quantity, v_id, auth.uid());
    IF r.kit_id IS NOT NULL THEN
      INSERT INTO sport_kit_moves (school_id, kit_id, day, kind, change, note, batch_id, created_by) VALUES (p_school_id, r.kit_id, v_day, 'bought', r.quantity::int, 'From the store, ' || v_no, v_id, auth.uid());
    END IF;
  END LOOP;

  FOR r IN SELECT DISTINCT item_id FROM store_issue_lines WHERE issue_id = p_id LOOP PERFORM store_check_stock(r.item_id); END LOOP;
  RETURN jsonb_build_object('id', p_id, 'siv_no', v_no);
END;
$$;

-- Takes a voucher back that was written down wrongly: its goods are in the stock again, its number stays.
CREATE OR REPLACE FUNCTION public.void_store_issue(p_school_id UUID, p_id UUID, p_reason TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_was store_issues;
  v_in  INT;
  r     RECORD;
BEGIN
  PERFORM store_check(p_school_id, 'stores.edit');
  SELECT * INTO v_was FROM store_issues WHERE id = p_id AND school_id = p_school_id FOR UPDATE;
  IF v_was.id IS NULL THEN RAISE EXCEPTION 'This voucher was not found' USING ERRCODE = '42501'; END IF;
  IF v_was.voided_at IS NOT NULL THEN RETURN; END IF;
  IF NOT (store_has(p_school_id, 'stores.setup') OR store_is_mine_today(v_was.created_by, v_was.created_at)) THEN RAISE EXCEPTION 'Only someone with full control in Stores can take back a voucher of an earlier day, or of someone else' USING ERRCODE = '42501'; END IF;
  IF store_text(p_reason) IS NULL THEN RAISE EXCEPTION 'Say why it is taken back'; END IF;
  PERFORM 1 FROM store_items WHERE id IN (SELECT item_id FROM store_issue_lines WHERE issue_id = p_id) ORDER BY id FOR UPDATE;

  -- Sports has that many fewer again, when they are still in its own store.
  IF v_was.to_kind = 'sports' THEN
    PERFORM sport_lock_kit(p_school_id, ARRAY(SELECT kit_id FROM store_issue_lines WHERE issue_id = p_id AND kit_id IS NOT NULL));
    FOR r IN SELECT m.kit_id, k.name, sum(m.change)::int AS n FROM sport_kit_moves m JOIN sport_kit k ON k.id = m.kit_id WHERE m.school_id = p_school_id AND m.batch_id IN (SELECT id FROM store_issue_lines WHERE issue_id = p_id) GROUP BY 1, 2 LOOP
      v_in := sport_kit_in(r.kit_id);
      IF v_in < r.n THEN RAISE EXCEPTION 'Sports has only % left of the % of this voucher: %. The others have to come back to Sports first', v_in, r.n, r.name; END IF;
    END LOOP;
    DELETE FROM sport_kit_moves WHERE school_id = p_school_id AND batch_id IN (SELECT id FROM store_issue_lines WHERE issue_id = p_id);
  END IF;
  DELETE FROM store_moves m USING store_issue_lines l WHERE m.issue_line_id = l.id AND l.issue_id = p_id;
  UPDATE store_issues SET voided_at = now(), void_reason = left(store_text(p_reason), 300), voided_by = auth.uid() WHERE id = p_id;
END;
$$;

-- As in step 2. What went back to the supplier has to come first.
CREATE OR REPLACE FUNCTION public.void_store_delivery(p_school_id UUID, p_id UUID, p_reason TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_was   store_deliveries;
  v_items UUID[];
  v_item  UUID;
BEGIN
  PERFORM store_check(p_school_id, 'stores.edit');
  SELECT * INTO v_was FROM store_deliveries WHERE id = p_id AND school_id = p_school_id FOR UPDATE;
  IF v_was.id IS NULL THEN RAISE EXCEPTION 'This delivery was not found' USING ERRCODE = '42501'; END IF;
  IF v_was.voided_at IS NOT NULL THEN RETURN; END IF;
  IF NOT (store_has(p_school_id, 'stores.setup') OR store_is_mine_today(v_was.created_by, v_was.created_at)) THEN RAISE EXCEPTION 'Only someone with full control in Stores can take back a delivery of an earlier day, or of someone else' USING ERRCODE = '42501'; END IF;
  IF store_text(p_reason) IS NULL THEN RAISE EXCEPTION 'Say why it is taken back'; END IF;
  IF v_was.bill_id IS NOT NULL THEN RAISE EXCEPTION '% is on a bill in Finance. They have to take it off that bill first', v_was.grn_no; END IF;
  IF EXISTS (SELECT 1 FROM store_issues WHERE delivery_id = p_id AND voided_at IS NULL) THEN
    RAISE EXCEPTION 'Some of % went back to the supplier: %. Take that voucher back first', v_was.grn_no, (SELECT string_agg(siv_no, ', ' ORDER BY siv_no) FROM store_issues WHERE delivery_id = p_id AND voided_at IS NULL);
  END IF;
  SELECT array_agg(DISTINCT m.item_id) INTO v_items FROM store_moves m JOIN store_delivery_lines l ON l.id = m.delivery_line_id WHERE l.delivery_id = p_id;
  PERFORM 1 FROM store_items WHERE id = ANY (v_items) ORDER BY id FOR UPDATE;
  DELETE FROM store_moves m USING store_delivery_lines l WHERE m.delivery_line_id = l.id AND l.delivery_id = p_id;
  UPDATE store_deliveries SET voided_at = now(), void_reason = left(store_text(p_reason), 300), voided_by = auth.uid() WHERE id = p_id;
  FOREACH v_item IN ARRAY COALESCE(v_items, '{}') LOOP PERFORM store_check_stock(v_item); END LOOP;
END;
$$;

-- As in step 2. An item on a voucher stays on record too.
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
  DELETE FROM store_moves WHERE item_id = p_id; -- first, so that the log still knows whose they were
  DELETE FROM store_items WHERE id = p_id;
END;
$$;

-- As in step 1, and also for a place that takes things.
--   p_what  'kind', 'place' or 'taker'
CREATE OR REPLACE FUNCTION public.save_store_name(p_school_id UUID, p_what TEXT, p_id UUID, p_name TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name TEXT := store_text(p_name);
BEGIN
  PERFORM store_check(p_school_id, 'stores.setup');
  IF COALESCE(p_what, '') NOT IN ('kind', 'place', 'taker') OR p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  IF v_name IS NULL THEN RAISE EXCEPTION 'Type a name'; END IF;
  IF length(v_name) > (CASE p_what WHEN 'place' THEN 60 ELSE 40 END) THEN RAISE EXCEPTION 'That name is too long'; END IF;
  IF p_what = 'kind' THEN
    IF EXISTS (SELECT 1 FROM store_kinds WHERE id = p_id AND school_id <> p_school_id) THEN RAISE EXCEPTION 'This was not found' USING ERRCODE = '42501'; END IF;
    INSERT INTO store_kinds (id, school_id, name) VALUES (p_id, p_school_id, v_name) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name;
  ELSIF p_what = 'taker' THEN
    IF EXISTS (SELECT 1 FROM store_takers WHERE id = p_id AND school_id <> p_school_id) THEN RAISE EXCEPTION 'This was not found' USING ERRCODE = '42501'; END IF;
    INSERT INTO store_takers (id, school_id, name) VALUES (p_id, p_school_id, v_name) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name;
  ELSE
    IF EXISTS (SELECT 1 FROM store_places WHERE id = p_id AND school_id <> p_school_id) THEN RAISE EXCEPTION 'This was not found' USING ERRCODE = '42501'; END IF;
    INSERT INTO store_places (id, school_id, name) VALUES (p_id, p_school_id, v_name) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name;
  END IF;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'There is one called "%" already', v_name;
END;
$$;

CREATE OR REPLACE FUNCTION public.remove_store_name(p_school_id UUID, p_what TEXT, p_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM store_check(p_school_id, 'stores.setup');
  IF p_what = 'kind' THEN DELETE FROM store_kinds WHERE id = p_id AND school_id = p_school_id;
  ELSIF p_what = 'place' THEN DELETE FROM store_places WHERE id = p_id AND school_id = p_school_id;
  ELSIF p_what = 'taker' THEN DELETE FROM store_takers WHERE id = p_id AND school_id = p_school_id;
  END IF;
EXCEPTION WHEN foreign_key_violation THEN
  IF p_what = 'taker' THEN RAISE EXCEPTION 'Something was given to it already, so it stays'; END IF;
  RAISE EXCEPTION 'There are still items in it. Give them another one first';
END;
$$;

-- =====================================================================
-- 5. Who may call what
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
