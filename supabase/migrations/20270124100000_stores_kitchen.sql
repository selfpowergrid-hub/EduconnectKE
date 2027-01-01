-- Stores, step 6: the kitchen.
--
--   store_meals          the menu: a dish, at which time of the day, on which days of the week, and who eats it
--   store_meal_lines     its ration: how much of an item one person gets, in the unit of the item
--   store_servings       a meal of one day for which something was given out, with how many ate. It keeps its name
--                        and its ration, so that a change of the menu changes no earlier day
--   store_serving_lines  how much of each item it should have been by the ration of that day
--
-- What is given out for the meals of a day is one issue voucher, as in step 3: the stock, the ledger and what it
-- cost follow from that. When the voucher is taken back, its meals were not given out either.
--
-- How many eat: the learners who are here, all of them or only boarders or day scholars, less those who are marked
-- absent in the register of that day, and the staff who eat. Someone can type another number. Both are kept.
--
-- What a meal cost is its part of the voucher: of each item as much as its ration is of all rations on it. What is
-- on the voucher but in no ration is shared by how many ate.
--
-- Safe to run again. Run it after 20270123100000. Run it again after an earlier step of Stores was run again: they
-- bring back older versions of the functions here.

-- =====================================================================
-- 1. The tables
-- =====================================================================

-- days: of the week, 1 is Monday. None: it is not on the menu now.
-- staff: how many of the staff eat it too.
CREATE TABLE IF NOT EXISTS public.store_meals (
  id         UUID PRIMARY KEY,
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  time       TEXT NOT NULL CHECK (time IN ('breakfast', 'break', 'lunch', 'tea', 'supper')),
  name       TEXT NOT NULL CHECK (name <> ''),
  days       INT[] NOT NULL DEFAULT '{}' CHECK (days <@ ARRAY[1, 2, 3, 4, 5, 6, 7]),
  eaters     TEXT NOT NULL CHECK (eaters IN ('all', 'boarders', 'day', 'none')),
  staff      INT NOT NULL DEFAULT 0 CHECK (staff BETWEEN 0 AND 5000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID,
  CHECK (eaters <> 'none' OR staff > 0)
);
CREATE INDEX IF NOT EXISTS store_meals_school ON public.store_meals (school_id);

CREATE TABLE IF NOT EXISTS public.store_meal_lines (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  meal_id   UUID NOT NULL REFERENCES store_meals(id) ON DELETE CASCADE,
  place     INT NOT NULL,
  item_id   UUID NOT NULL REFERENCES store_items(id),
  per_head  NUMERIC(12, 6) NOT NULL CHECK (per_head > 0),
  UNIQUE (meal_id, item_id)
);
CREATE INDEX IF NOT EXISTS store_meal_lines_item ON public.store_meal_lines (item_id);

-- day: on which it was eaten. The voucher can be of an earlier day.
-- expected: how many it should have been by the app. is_more: more of a meal that was given out before.
CREATE TABLE IF NOT EXISTS public.store_servings (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  issue_id   UUID NOT NULL REFERENCES store_issues(id) ON DELETE CASCADE,
  meal_id    UUID REFERENCES store_meals(id) ON DELETE SET NULL,
  day        DATE NOT NULL,
  time       TEXT NOT NULL,
  name       TEXT NOT NULL,
  people     INT NOT NULL CHECK (people BETWEEN 0 AND 20000),
  expected   INT NOT NULL,
  is_more    BOOLEAN NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS store_servings_day ON public.store_servings (school_id, day);
CREATE INDEX IF NOT EXISTS store_servings_issue ON public.store_servings (issue_id);
CREATE INDEX IF NOT EXISTS store_servings_meal ON public.store_servings (meal_id) WHERE meal_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.store_serving_lines (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  serving_id UUID NOT NULL REFERENCES store_servings(id) ON DELETE CASCADE,
  item_id    UUID NOT NULL REFERENCES store_items(id),
  per_head   NUMERIC(12, 6) NOT NULL,
  quantity   NUMERIC(14, 3) NOT NULL CHECK (quantity >= 0),
  UNIQUE (serving_id, item_id)
);
CREATE INDEX IF NOT EXISTS store_serving_lines_item ON public.store_serving_lines (item_id);

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['store_meals', 'store_meal_lines', 'store_servings', 'store_serving_lines'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_read', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (school_id IN (SELECT public.my_schools(''stores.see'')))', t || '_read', t);
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', t || '_audit', t);
    -- The ration of a day follows from the menu and the number who ate, so it is no line in the log of its own.
    IF t <> 'store_serving_lines' THEN EXECUTE format('CREATE TRIGGER %I AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.store_audit_row()', t || '_audit', t); END IF;
  END LOOP;
END;
$$;

-- =====================================================================
-- 2. What the functions share. Nobody can call these from outside
-- =====================================================================

CREATE OR REPLACE FUNCTION public.store_meal_order(p_time TEXT)
RETURNS INT LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT array_position(ARRAY['breakfast', 'break', 'lunch', 'tea', 'supper'], p_time) $$;

-- 'Lunch: Githeri'
CREATE OR REPLACE FUNCTION public.store_meal_name(p_time TEXT, p_name TEXT)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT (CASE p_time WHEN 'breakfast' THEN 'Breakfast' WHEN 'break' THEN 'Tea break' WHEN 'lunch' THEN 'Lunch' WHEN 'tea' THEN 'Afternoon tea' WHEN 'supper' THEN 'Supper' END) || ': ' || p_name $$;

-- Between the terms that are typed in Settings. Without them no day is a holiday.
CREATE OR REPLACE FUNCTION public.store_is_holiday(p_school_id UUID, p_day DATE)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT NOT EXISTS (SELECT 1 FROM store_term_days(p_school_id, p_day, p_day)) $$;

-- How many learners there are on a day: { all, boarders, day }, each with { learners, absent, unmarked }.
-- unmarked: whose register is not taken. They count as here.
CREATE OR REPLACE FUNCTION public.store_eaters(p_school_id UUID, p_day DATE)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH here AS (
    SELECT lower(COALESCE(store_text(s.boarding_status), CASE WHEN s.dorm_id IS NOT NULL THEN 'boarder' ELSE 'day' END)) = 'boarder' AS boards, a.status
    FROM students s LEFT JOIN attendance_records a ON a.student_id = s.id AND a.att_date = p_day
    WHERE s.school_id = p_school_id AND COALESCE(s.status, 'Active') = 'Active'
  )
  SELECT jsonb_build_object(
    'all', jsonb_build_object('learners', count(*), 'absent', count(*) FILTER (WHERE status = 'absent'), 'unmarked', count(*) FILTER (WHERE status IS NULL)),
    'boarders', jsonb_build_object('learners', count(*) FILTER (WHERE boards), 'absent', count(*) FILTER (WHERE boards AND status = 'absent'), 'unmarked', count(*) FILTER (WHERE boards AND status IS NULL)),
    'day', jsonb_build_object('learners', count(*) FILTER (WHERE NOT boards), 'absent', count(*) FILTER (WHERE NOT boards AND status = 'absent'), 'unmarked', count(*) FILTER (WHERE NOT boards AND status IS NULL)))
  FROM here
$$;

-- As in step 5, and with the meal.
CREATE OR REPLACE FUNCTION public.store_named(p_row JSONB)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN (SELECT CASE WHEN p_row IS NULL THEN NULL ELSE (p_row - ARRAY['kind_id', 'place_id', 'item_id', 'seq', 'order_id', 'bill_id', 'delivery_id', 'delivery_line_id', 'order_item_id', 'issue_id', 'request_id', 'count_id', 'write_off_id', 'count_line_id', 'write_off_line_id', 'issue_line_id', 'taker_id', 'staff_id', 'student_id', 'bus_id', 'stream_id', 'kit_id', 'meal_id'])
    || CASE WHEN p_row ? 'kind_id' THEN jsonb_build_object('store_kind', (SELECT name FROM store_kinds WHERE id = (p_row ->> 'kind_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'place_id' THEN jsonb_build_object('store_place', (SELECT name FROM store_places WHERE id = (p_row ->> 'place_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'item_id' THEN COALESCE((SELECT jsonb_build_object('item', name, 'unit', unit) FROM store_items WHERE id = (p_row ->> 'item_id')::uuid), '{}') ELSE '{}' END
    || CASE WHEN p_row ? 'order_id' THEN jsonb_build_object('for_order', (SELECT lpo_no FROM purchase_orders WHERE id = (p_row ->> 'order_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'bill_id' THEN jsonb_build_object('for_bill', (SELECT bill_no FROM supplier_invoices WHERE id = (p_row ->> 'bill_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'delivery_id' THEN jsonb_build_object('delivery', (SELECT grn_no FROM store_deliveries WHERE id = (p_row ->> 'delivery_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'issue_id' THEN jsonb_build_object('voucher', (SELECT siv_no FROM store_issues WHERE id = (p_row ->> 'issue_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'meal_id' THEN jsonb_build_object('meal', COALESCE((SELECT store_meal_name(time, name) FROM store_meals WHERE id = (p_row ->> 'meal_id')::uuid), store_meal_name(p_row ->> 'time', p_row ->> 'name'))) ELSE '{}' END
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

-- The ration is in the unit of the item, so that unit stays as long as the item is in the menu.
CREATE OR REPLACE FUNCTION public.store_unit_in_menu()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF lower(NEW.unit) <> lower(OLD.unit) AND EXISTS (SELECT 1 FROM store_meal_lines WHERE item_id = NEW.id) THEN
    RAISE EXCEPTION 'The ration of % is in %. Take it out of the menu first, and put it back when it is counted in %', NEW.name, OLD.unit, NEW.unit;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS store_items_unit_in_menu ON public.store_items;
CREATE TRIGGER store_items_unit_in_menu BEFORE UPDATE OF unit ON public.store_items FOR EACH ROW EXECUTE FUNCTION public.store_unit_in_menu();

-- =====================================================================
-- 3. What the pages read
-- =====================================================================

-- The menu, and what there is to know for the food of one day.
--   counts           of store_eaters()
--   keeps_registers  whether any register was taken in the last two weeks. Otherwise it says nothing that one is missing
--   given            the meals of that day for which something was given out
--   to, last_by      who got the food the last time, and who took it
CREATE OR REPLACE FUNCTION public.get_store_kitchen(p_school_id UUID, p_day DATE DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_day  DATE := COALESCE(p_day, store_today());
  v_last store_issues;
BEGIN
  PERFORM store_check(p_school_id, 'stores.see');
  SELECT s.* INTO v_last FROM store_issues s WHERE s.school_id = p_school_id AND s.voided_at IS NULL AND EXISTS (SELECT 1 FROM store_servings v WHERE v.issue_id = s.id) ORDER BY s.day DESC, s.created_at DESC LIMIT 1;
  RETURN jsonb_build_object(
    'day', v_day, 'is_holiday', store_is_holiday(p_school_id, v_day), 'counts', store_eaters(p_school_id, v_day),
    'keeps_registers', EXISTS (SELECT 1 FROM attendance_records a WHERE a.school_id = p_school_id AND a.att_date BETWEEN v_day - 14 AND v_day),
    'meals', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', m.id, 'time', m.time, 'name', m.name, 'days', to_jsonb(m.days), 'eaters', m.eaters, 'staff', m.staff,
        'lines', (SELECT COALESCE(jsonb_agg(jsonb_build_object('item_id', l.item_id, 'name', i.name, 'unit', i.unit, 'per_head', l.per_head) ORDER BY l.place), '[]') FROM store_meal_lines l JOIN store_items i ON i.id = l.item_id WHERE l.meal_id = m.id)) ORDER BY store_meal_order(m.time), lower(m.name)), '[]')
      FROM store_meals m WHERE m.school_id = p_school_id),
    'given', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', v.id, 'meal_id', v.meal_id, 'time', v.time, 'name', v.name, 'people', v.people, 'is_more', v.is_more, 'issue_id', s.id, 'siv_no', s.siv_no) ORDER BY store_meal_order(v.time), lower(v.name), s.created_at), '[]')
      FROM store_servings v JOIN store_issues s ON s.id = v.issue_id WHERE v.school_id = p_school_id AND v.day = v_day AND s.voided_at IS NULL),
    'to', COALESCE((SELECT name FROM store_takers WHERE id = v_last.taker_id), (SELECT name FROM store_takers WHERE school_id = p_school_id AND name ILIKE '%kitchen%' ORDER BY length(name), lower(name) LIMIT 1), 'Kitchen'),
    'last_by', v_last.taken_by);
END;
$$;

-- What the food of some days was, and what it cost.
--   servings  each meal of each day, with how many ate and its part of the cost
--   items     each item: how much it should have been by the ration, how much was given out, and what that cost
--   besides   what the kitchen got of the same kinds of things on other vouchers. It is in no meal
-- cost: of what has a known price. unpriced: some of it has none.
CREATE OR REPLACE FUNCTION public.get_store_food(p_school_id UUID, p_from DATE, p_to DATE)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_items UUID[];
BEGIN
  PERFORM store_check(p_school_id, 'stores.see');
  IF p_from IS NULL OR p_to IS NULL OR p_from > p_to THEN RAISE EXCEPTION 'Choose the first and the last day'; END IF;
  SELECT array_agg(DISTINCT l.item_id) INTO v_items FROM store_issue_lines l JOIN store_issues s ON s.id = l.issue_id
  WHERE s.school_id = p_school_id AND s.voided_at IS NULL AND s.to_kind = 'place' AND (s.day BETWEEN p_from AND p_to OR EXISTS (SELECT 1 FROM store_servings v WHERE v.issue_id = s.id AND v.day BETWEEN p_from AND p_to));
  RETURN (
    WITH costs AS MATERIALIZED (
      SELECT c.line, c.cost FROM store_issue_costs(p_school_id, COALESCE(v_items, '{}')) c
    ), chosen AS MATERIALIZED (
      SELECT v.*, s.siv_no FROM store_servings v JOIN store_issues s ON s.id = v.issue_id WHERE v.school_id = p_school_id AND v.day BETWEEN p_from AND p_to AND s.voided_at IS NULL
    ), rations AS MATERIALIZED (
      SELECT r.serving_id, r.item_id, r.quantity FROM store_serving_lines r JOIN chosen v ON v.id = r.serving_id
    ), given AS MATERIALIZED (
      SELECT l.issue_id, l.item_id, sum(l.quantity) AS quantity, sum(c.cost) AS cost, bool_or(c.cost IS NULL) AS unpriced
      FROM store_issue_lines l LEFT JOIN costs c ON c.line = l.id WHERE l.issue_id IN (SELECT issue_id FROM chosen) GROUP BY 1, 2
    ), weights AS (
      SELECT v.id, g.issue_id, g.item_id, g.cost, g.unpriced, store_meal_order(v.time) AS place,
        CASE WHEN sum(COALESCE(r.quantity, 0)) OVER w > 0 THEN COALESCE(r.quantity, 0) WHEN sum(v.people) OVER w > 0 THEN v.people ELSE 1 END AS weight
      FROM chosen v JOIN given g ON g.issue_id = v.issue_id LEFT JOIN rations r ON r.serving_id = v.id AND r.item_id = g.item_id
      WINDOW w AS (PARTITION BY g.issue_id, g.item_id)
    ), shares AS (
      -- Added up from the first meal on, so that the parts come to the whole, to the cent.
      SELECT w.id, w.weight > 0 AND w.unpriced AS unpriced, round(w.cost * sum(w.weight) OVER upto / sum(w.weight) OVER whole, 2) - round(w.cost * (sum(w.weight) OVER upto - w.weight) / sum(w.weight) OVER whole, 2) AS cost
      FROM weights w WINDOW whole AS (PARTITION BY w.issue_id, w.item_id), upto AS (PARTITION BY w.issue_id, w.item_id ORDER BY w.place, w.id)
    ), sums AS (
      SELECT id, COALESCE(sum(cost), 0) AS cost, bool_or(unpriced) AS unpriced FROM shares GROUP BY id
    ), by_item AS (
      SELECT x.item_id, sum(x.ration) AS ration, sum(x.given) AS given, sum(x.cost) AS cost, bool_or(x.unpriced) AS unpriced FROM (
        SELECT r.item_id, r.quantity AS ration, 0 AS given, NULL::numeric AS cost, false AS unpriced FROM rations r
        UNION ALL SELECT g.item_id, 0, g.quantity, g.cost, g.unpriced FROM given g) x GROUP BY x.item_id
    ), other AS (
      SELECT count(DISTINCT s.id) AS vouchers, COALESCE(sum(c.cost), 0) AS cost, COALESCE(bool_or(c.cost IS NULL), false) AS unpriced
      FROM store_issues s JOIN store_issue_lines l ON l.issue_id = s.id JOIN store_items i ON i.id = l.item_id LEFT JOIN costs c ON c.line = l.id
      WHERE s.school_id = p_school_id AND s.voided_at IS NULL AND s.day BETWEEN p_from AND p_to AND NOT EXISTS (SELECT 1 FROM store_servings v WHERE v.issue_id = s.id)
        AND s.taker_id IN (SELECT f.taker_id FROM store_issues f JOIN store_servings v ON v.issue_id = f.id WHERE f.school_id = p_school_id)
        AND i.kind_id IN (SELECT k.kind_id FROM store_serving_lines r JOIN store_items k ON k.id = r.item_id WHERE r.school_id = p_school_id)
    )
    SELECT jsonb_build_object(
      'servings', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', v.id, 'day', v.day, 'time', v.time, 'name', v.name, 'people', v.people, 'expected', v.expected, 'is_more', v.is_more, 'issue_id', v.issue_id, 'siv_no', v.siv_no, 'cost', COALESCE(u.cost, 0), 'unpriced', COALESCE(u.unpriced, false))
          ORDER BY v.day, store_meal_order(v.time), lower(v.name), v.is_more, v.siv_no), '[]') FROM chosen v LEFT JOIN sums u ON u.id = v.id),
      'items', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'kind', k.name, 'unit', i.unit, 'pack', i.pack, 'pack_size', i.pack_size, 'ration', b.ration, 'given', b.given, 'cost', b.cost, 'unpriced', b.unpriced) ORDER BY lower(i.name)), '[]')
          FROM by_item b JOIN store_items i ON i.id = b.item_id JOIN store_kinds k ON k.id = i.kind_id),
      'besides', (SELECT to_jsonb(o) FROM other o))
  );
END;
$$;

-- As in step 3, and with the meals that a voucher is for.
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
      'may_void', s.voided_at IS NULL AND (v_full OR (v_edit AND store_is_mine_today(s.created_by, s.created_at))), 'lines', l.lines,
      'meals', (SELECT COALESCE(jsonb_agg(jsonb_build_object('day', v.day, 'time', v.time, 'name', v.name, 'people', v.people, 'expected', v.expected, 'is_more', v.is_more) ORDER BY store_meal_order(v.time), lower(v.name)), '[]') FROM store_servings v WHERE v.issue_id = s.id)) ORDER BY s.day DESC, s.created_at DESC), '[]')
    FROM chosen s JOIN lines l ON l.issue_id = s.id LEFT JOIN store_deliveries d ON d.id = s.delivery_id LEFT JOIN purchase_orders o ON o.id = d.order_id LEFT JOIN people w ON w.auth_user_id = s.created_by
  );
END;
$$;

-- As in step 5, and with the meals of today for which nothing was given out yet.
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
      'write_offs', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', w.id, 'off_no', w.off_no) ORDER BY w.created_at), '[]') FROM store_write_offs w WHERE w.school_id = p_school_id AND w.approved_at IS NULL AND w.voided_at IS NULL),
      'food', (SELECT COALESCE(jsonb_agg(jsonb_build_object('time', m.time, 'name', m.name) ORDER BY store_meal_order(m.time), lower(m.name)), '[]') FROM store_meals m WHERE m.school_id = p_school_id AND extract(isodow FROM store_today())::int = ANY (m.days)
        AND NOT store_is_holiday(p_school_id, store_today()) AND NOT EXISTS (SELECT 1 FROM store_servings v JOIN store_issues s ON s.id = v.issue_id WHERE v.meal_id = m.id AND v.day = store_today() AND s.voided_at IS NULL)))
    FROM now
  );
END;
$$;

-- =====================================================================
-- 4. What changes things
-- =====================================================================

-- Adds a meal to the menu, or changes it. What was given out before stays as it was.
--   p_meal   { time, name, days, eaters, staff }
--   p_lines  [{ item_id, per_head }]: its ration, all of it
CREATE OR REPLACE FUNCTION public.save_store_meal(p_school_id UUID, p_id UUID, p_meal JSONB, p_lines JSONB)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_lines  JSONB := CASE WHEN jsonb_typeof(p_lines) = 'array' THEN p_lines ELSE '[]' END;
  v_time   TEXT := COALESCE(p_meal ->> 'time', '');
  v_name   TEXT := store_text(p_meal ->> 'name');
  v_eaters TEXT := COALESCE(p_meal ->> 'eaters', '');
  v_staff  NUMERIC := COALESCE(NULLIF(p_meal ->> 'staff', '')::numeric, 0);
  v_days   INT[];
  v_item   store_items;
  r        RECORD;
BEGIN
  PERFORM store_check(p_school_id, 'stores.setup');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('store_meal' || p_id::text, 0));
  IF EXISTS (SELECT 1 FROM store_meals WHERE id = p_id AND school_id <> p_school_id) THEN RAISE EXCEPTION 'This meal was not found' USING ERRCODE = '42501'; END IF;
  IF store_meal_order(v_time) IS NULL THEN RAISE EXCEPTION 'Choose the time of the meal'; END IF;
  IF v_name IS NULL THEN RAISE EXCEPTION 'Type what there is to eat'; END IF;
  IF length(v_name) > 80 THEN RAISE EXCEPTION 'That name is too long'; END IF;
  IF v_eaters NOT IN ('all', 'boarders', 'day', 'none') THEN RAISE EXCEPTION 'Say who eats it'; END IF;
  IF v_staff < 0 OR v_staff > 5000 OR v_staff <> trunc(v_staff) THEN RAISE EXCEPTION 'Type how many of the staff eat it, or 0'; END IF;
  IF v_eaters = 'none' AND v_staff = 0 THEN RAISE EXCEPTION 'Say who eats it'; END IF;
  SELECT COALESCE(array_agg(DISTINCT d::int ORDER BY d::int), '{}') INTO v_days FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(p_meal -> 'days') = 'array' THEN p_meal -> 'days' ELSE '[]' END) d;
  IF NOT v_days <@ ARRAY[1, 2, 3, 4, 5, 6, 7] THEN RAISE EXCEPTION 'One of the days is not right'; END IF;
  IF jsonb_array_length(v_lines) = 0 THEN RAISE EXCEPTION 'Type what goes into it'; END IF;
  IF jsonb_array_length(v_lines) > 40 THEN RAISE EXCEPTION 'That is more than 40 things for one meal'; END IF;
  IF (SELECT count(*) <> count(DISTINCT l ->> 'item_id') FROM jsonb_array_elements(v_lines) l) THEN RAISE EXCEPTION 'One of the items is there twice'; END IF;

  INSERT INTO store_meals (id, school_id, time, name, days, eaters, staff, created_by) VALUES (p_id, p_school_id, v_time, v_name, v_days, v_eaters, v_staff::int, auth.uid())
  ON CONFLICT (id) DO UPDATE SET time = EXCLUDED.time, name = EXCLUDED.name, days = EXCLUDED.days, eaters = EXCLUDED.eaters, staff = EXCLUDED.staff;
  DELETE FROM store_meal_lines WHERE meal_id = p_id AND item_id::text NOT IN (SELECT COALESCE(l ->> 'item_id', '') FROM jsonb_array_elements(v_lines) l);
  FOR r IN SELECT l.n, x.item_id, round(x.per_head, 6) AS per_head FROM jsonb_array_elements(v_lines) WITH ORDINALITY AS l(line, n), jsonb_to_record(l.line) AS x(item_id UUID, per_head NUMERIC) ORDER BY l.n LOOP
    SELECT * INTO v_item FROM store_items WHERE id = r.item_id AND school_id = p_school_id FOR SHARE;
    IF v_item.id IS NULL THEN RAISE EXCEPTION 'One of the items was not found. Open the page again' USING HINT = 'changed'; END IF;
    IF r.per_head IS NULL OR r.per_head <= 0 OR r.per_head > 1000 THEN RAISE EXCEPTION 'Type how much % one person gets', v_item.name; END IF;
    INSERT INTO store_meal_lines (school_id, meal_id, place, item_id, per_head) VALUES (p_school_id, p_id, r.n, r.item_id, r.per_head)
    ON CONFLICT (meal_id, item_id) DO UPDATE SET place = EXCLUDED.place, per_head = EXCLUDED.per_head;
  END LOOP;
END;
$$;

-- Takes a meal out of the menu for good. What was given out for it stays.
CREATE OR REPLACE FUNCTION public.remove_store_meal(p_school_id UUID, p_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM store_check(p_school_id, 'stores.setup');
  DELETE FROM store_meal_lines WHERE meal_id = p_id AND school_id = p_school_id; -- first, so that the log still knows whose they were
  DELETE FROM store_meals WHERE id = p_id AND school_id = p_school_id;
END;
$$;

-- Gives out the food for meals of one day: one voucher. The same id again gives the same voucher.
--   p_food   { day, to, taken_by, book_no }. day: on which it is eaten, up to a week ahead. The voucher is then of today
--   p_meals  [{ meal_id, people, is_more }]. is_more: it was given out already, and this is more of it. people: how many more
--   p_lines  [{ item_id, quantity }]: what really goes out
CREATE OR REPLACE FUNCTION public.save_store_food(p_school_id UUID, p_id UUID, p_food JSONB, p_meals JSONB, p_lines JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_meals  JSONB := CASE WHEN jsonb_typeof(p_meals) = 'array' THEN p_meals ELSE '[]' END;
  v_day    DATE := NULLIF(p_food ->> 'day', '')::date;
  v_was    store_issues;
  v_meal   store_meals;
  v_counts JSONB;
  v_before TEXT;
  v_for    TEXT;
  v_answer JSONB;
  v_id     UUID;
  r        RECORD;
BEGIN
  PERFORM store_check(p_school_id, 'stores.edit');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('store_food' || p_school_id::text, 0)); -- two people, or sent twice at once
  SELECT * INTO v_was FROM store_issues WHERE id = p_id;
  IF v_was.id IS NOT NULL THEN
    IF v_was.school_id <> p_school_id THEN RAISE EXCEPTION 'This voucher was not found' USING ERRCODE = '42501'; END IF;
    RETURN jsonb_build_object('id', v_was.id, 'siv_no', v_was.siv_no);
  END IF;
  IF v_day IS NULL OR v_day > store_today() + 7 OR v_day < store_today() - 400 THEN RAISE EXCEPTION 'Choose the day on which it is eaten: up to a week ahead, or in the last year'; END IF;
  IF jsonb_array_length(v_meals) = 0 THEN RAISE EXCEPTION 'Choose the meal'; END IF;
  IF jsonb_array_length(v_meals) > 30 OR (SELECT count(*) <> count(DISTINCT m ->> 'meal_id') FROM jsonb_array_elements(v_meals) m) THEN RAISE EXCEPTION 'One of the meals is there twice'; END IF;

  FOR r IN SELECT x.meal_id, x.people, COALESCE(x.is_more, false) AS is_more FROM jsonb_to_recordset(v_meals) AS x(meal_id UUID, people NUMERIC, is_more BOOLEAN) LOOP
    SELECT * INTO v_meal FROM store_meals WHERE id = r.meal_id AND school_id = p_school_id FOR SHARE;
    IF v_meal.id IS NULL THEN RAISE EXCEPTION 'One of the meals is no longer in the menu. Open the page again' USING HINT = 'changed'; END IF;
    SELECT string_agg(s.siv_no, ', ' ORDER BY s.siv_no) INTO v_before FROM store_servings v JOIN store_issues s ON s.id = v.issue_id WHERE v.meal_id = v_meal.id AND v.day = v_day AND s.voided_at IS NULL;
    IF v_before IS NOT NULL AND NOT r.is_more THEN RAISE EXCEPTION '% was given out already, on %', store_meal_name(v_meal.time, v_meal.name), v_before USING HINT = 'changed'; END IF;
    IF r.people IS NULL OR r.people < 0 OR r.people > 20000 OR r.people <> trunc(r.people) OR (r.people = 0 AND v_before IS NULL) THEN RAISE EXCEPTION 'Type how many eat: %', store_meal_name(v_meal.time, v_meal.name); END IF;
  END LOOP;

  SELECT string_agg(format('%s for %s', store_meal_name(m.time, m.name), x.people::int), ', ' ORDER BY store_meal_order(m.time), lower(m.name)) INTO v_for FROM jsonb_to_recordset(v_meals) AS x(meal_id UUID, people NUMERIC) JOIN store_meals m ON m.id = x.meal_id;
  IF v_day > store_today() THEN v_for := to_char(v_day, 'FMDD FMMonth') || '. ' || v_for; END IF;
  IF length(v_for) > 200 THEN v_for := left(v_for, 199) || '…'; END IF;
  v_answer := save_store_issue(p_school_id, p_id, jsonb_build_object('day', least(v_day, store_today()), 'to_kind', 'place', 'to', p_food ->> 'to', 'taken_by', p_food ->> 'taken_by', 'book_no', p_food ->> 'book_no', 'what_for', v_for),
    (SELECT jsonb_agg(jsonb_build_object('item_id', l -> 'item_id', 'quantity', l -> 'quantity') ORDER BY n) FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_lines) = 'array' THEN p_lines ELSE '[]' END) WITH ORDINALITY AS x(l, n)));

  v_counts := store_eaters(p_school_id, v_day);
  FOR r IN SELECT x.meal_id, x.people::int AS people FROM jsonb_to_recordset(v_meals) AS x(meal_id UUID, people NUMERIC) LOOP
    SELECT * INTO v_meal FROM store_meals WHERE id = r.meal_id;
    INSERT INTO store_servings (school_id, issue_id, meal_id, day, time, name, people, expected, is_more)
    VALUES (p_school_id, p_id, v_meal.id, v_day, v_meal.time, v_meal.name, r.people, v_meal.staff + CASE WHEN v_meal.eaters = 'none' THEN 0 ELSE (v_counts -> v_meal.eaters ->> 'learners')::int - (v_counts -> v_meal.eaters ->> 'absent')::int END,
      EXISTS (SELECT 1 FROM store_servings v JOIN store_issues s ON s.id = v.issue_id WHERE v.meal_id = v_meal.id AND v.day = v_day AND s.voided_at IS NULL))
    RETURNING id INTO v_id;
    INSERT INTO store_serving_lines (school_id, serving_id, item_id, per_head, quantity) SELECT p_school_id, v_id, l.item_id, l.per_head, round(l.per_head * r.people, 3) FROM store_meal_lines l WHERE l.meal_id = v_meal.id;
  END LOOP;
  RETURN v_answer;
END;
$$;

-- As in step 5. An item that is in the menu, or was in a meal, stays too.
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
  IF EXISTS (SELECT 1 FROM store_meal_lines WHERE item_id = p_id) THEN RAISE EXCEPTION '% is in the menu: %. Take it out there first', v_name, (SELECT string_agg(store_meal_name(m.time, m.name), ', ' ORDER BY store_meal_order(m.time), lower(m.name)) FROM store_meals m JOIN store_meal_lines l ON l.meal_id = m.id WHERE l.item_id = p_id); END IF;
  IF EXISTS (SELECT 1 FROM store_serving_lines WHERE item_id = p_id) THEN RAISE EXCEPTION '% was in a meal that was given out, so it stays on record. You can stop using it', v_name; END IF;
  DELETE FROM store_moves WHERE item_id = p_id; -- first, so that the log still knows whose they were
  DELETE FROM store_items WHERE id = p_id;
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
