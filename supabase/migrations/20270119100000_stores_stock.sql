-- Stores, step 1: what the school has in its stores.
--
--   store_kinds   food, stationery, cleaning... A school adds its own
--   store_places  where things are kept: 'Food store', 'Shelf 2'
--   store_items   a thing that is kept: maize, exercise books. It is counted in one unit (kg), and can
--                 come in packs (a bag of 90 kg)
--   store_moves   every change of the stock. What there is, is the sum of them and is kept nowhere
--                 else. In this step there is one kind: 'start', what was counted on the first day
--
-- The tables can only be read. Everything else goes through the functions below. The stock of an item
-- is never below zero at the end of any day.
--
-- The department is off for every school, until an administrator switches it on in Settings,
-- Modules. New schools can tick it when they register.
--
-- Safe to run again. Run it after 20270118100000. Run it again after 20261225130000 or
-- 20261226150000 were run again: they clear the usual levels of the new role.

-- =====================================================================
-- 1. The department: who may do what
-- =====================================================================

INSERT INTO public.access_levels (department, level, abilities) VALUES
  -- see: the stock and the reports. edit: items and the first count. setup: also what was there at
  -- the start once the day is over, and names, and items that are no longer used
  ('stores', 'none', '{}'),
  ('stores', 'view', '{stores.see}'),
  ('stores', 'work', '{stores.see,stores.edit}'),
  ('stores', 'full', '{stores.see,stores.edit,stores.setup}')
ON CONFLICT (department, level) DO NOTHING;

INSERT INTO public.role_levels (role, department, level)
SELECT 'storekeeper', d, CASE d WHEN 'stores' THEN 'work' ELSE 'none' END
FROM unnest(ARRAY['people', 'academics', 'finance', 'library', 'sports', 'transport', 'stores']) AS d
ON CONFLICT DO NOTHING;
INSERT INTO public.role_levels (role, department, level)
SELECT r, 'stores', CASE WHEN r IN ('bursar', 'accountant', 'auditor') THEN 'view' ELSE 'none' END
FROM unnest(ARRAY['secretary', 'exams_officer', 'teacher', 'bursar', 'accountant', 'auditor', 'librarian', 'sports_head', 'coach', 'transport_manager', 'bus_assistant', 'driver']) AS r
ON CONFLICT DO NOTHING;

-- =====================================================================
-- 2. The tables
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.store_kinds (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  name       TEXT NOT NULL CHECK (name <> '')
);
CREATE UNIQUE INDEX IF NOT EXISTS store_kinds_name ON public.store_kinds (school_id, lower(name));

CREATE TABLE IF NOT EXISTS public.store_places (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  name       TEXT NOT NULL CHECK (name <> '')
);
CREATE UNIQUE INDEX IF NOT EXISTS store_places_name ON public.store_places (school_id, lower(name));

CREATE TABLE IF NOT EXISTS public.store_items (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  name       TEXT NOT NULL CHECK (name <> ''),
  kind_id    UUID NOT NULL REFERENCES store_kinds(id),
  place_id   UUID REFERENCES store_places(id),
  unit       TEXT NOT NULL CHECK (unit <> ''),             -- what it is counted and given out in: 'kg'
  pack       TEXT CHECK (pack <> ''),                      -- how it comes: 'bag'
  pack_size  NUMERIC(12, 3) CHECK (pack_size > 0),         -- how many units are in one: 90
  low_at     NUMERIC(14, 3) CHECK (low_at >= 0),           -- with this much left, order more
  expires    BOOLEAN NOT NULL DEFAULT false,               -- it has a day on it
  note       TEXT,
  is_active  BOOLEAN NOT NULL DEFAULT true,                -- false: no longer used, but its past stays
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID,
  CHECK ((pack IS NULL) = (pack_size IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS store_items_name ON public.store_items (school_id, lower(name));
CREATE INDEX IF NOT EXISTS store_items_kind ON public.store_items (kind_id);
CREATE INDEX IF NOT EXISTS store_items_place ON public.store_items (place_id);

CREATE TABLE IF NOT EXISTS public.store_moves (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seq        BIGINT GENERATED ALWAYS AS IDENTITY,          -- the order in which they were written down
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  item_id    UUID NOT NULL REFERENCES store_items(id) ON DELETE CASCADE,
  day        DATE NOT NULL,
  kind       TEXT NOT NULL,
  quantity   NUMERIC(14, 3) NOT NULL,                      -- in the unit of the item. Out is below zero
  cost       NUMERIC(14, 2) CHECK (cost >= 0),             -- of all of it together. NULL: not known, which is not nothing
  expires_on DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID,
  CONSTRAINT store_moves_kind CHECK (kind IN ('start')),
  CONSTRAINT store_moves_quantity CHECK (quantity <> 0 OR kind = 'start')
);
CREATE UNIQUE INDEX IF NOT EXISTS store_moves_start ON public.store_moves (item_id) WHERE kind = 'start';
CREATE INDEX IF NOT EXISTS store_moves_item ON public.store_moves (item_id, day, seq);
CREATE INDEX IF NOT EXISTS store_moves_school ON public.store_moves (school_id, day);

-- Who may read them. Nobody has a rule to change them.
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['store_kinds', 'store_places', 'store_items', 'store_moves'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_read', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (school_id IN (SELECT public.my_schools(''stores.see'')))', t || '_read', t);
  END LOOP;
END;
$$;

-- In the audit log: every change, with the names as they were.
CREATE OR REPLACE FUNCTION public.store_named(p_row JSONB)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE WHEN p_row IS NULL THEN NULL ELSE (p_row - ARRAY['kind_id', 'place_id', 'item_id', 'seq'])
    || CASE WHEN p_row ? 'kind_id' THEN jsonb_build_object('store_kind', (SELECT name FROM store_kinds WHERE id = (p_row ->> 'kind_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'place_id' THEN jsonb_build_object('store_place', (SELECT name FROM store_places WHERE id = (p_row ->> 'place_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'item_id' THEN (SELECT jsonb_build_object('item', name, 'unit', unit) FROM store_items WHERE id = (p_row ->> 'item_id')::uuid) ELSE '{}' END END
$$;

CREATE OR REPLACE FUNCTION public.store_audit_row()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_old JSONB := CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END;
  v_new JSONB := CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END;
  v_row JSONB := COALESCE(v_new, v_old);
BEGIN
  -- When a whole school is removed, there is no log left for this.
  IF v_old IS NOT DISTINCT FROM v_new OR NOT EXISTS (SELECT 1 FROM school_registrations WHERE id = (v_row ->> 'school_id')::uuid) THEN RETURN NULL; END IF;
  INSERT INTO fee_audit_logs (school_id, actor_id, action, entity, entity_id, before, after)
  VALUES ((v_row ->> 'school_id')::uuid, auth.uid(), lower(TG_OP), TG_TABLE_NAME, (v_row ->> 'id')::uuid, store_named(v_old), store_named(v_new));
  RETURN NULL;
END;
$$;

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['store_kinds', 'store_places', 'store_items', 'store_moves'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', t || '_audit', t);
    EXECUTE format('CREATE TRIGGER %I AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.store_audit_row()', t || '_audit', t);
  END LOOP;
END;
$$;

-- =====================================================================
-- 3. What the functions share. Nobody can call these from outside
-- =====================================================================

-- Today in Kenya. The clock of the server is three hours behind.
CREATE OR REPLACE FUNCTION public.store_today()
RETURNS DATE LANGUAGE sql STABLE SET search_path = public
AS $$ SELECT (now() AT TIME ZONE 'Africa/Nairobi')::date $$;

-- What someone typed, without spaces around it or too many in it. Nothing typed: null.
CREATE OR REPLACE FUNCTION public.store_text(p_text TEXT)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT NULLIF(btrim(regexp_replace(p_text, '\s+', ' ', 'g')), '') $$;

-- 90.000 as 90, for a sentence.
CREATE OR REPLACE FUNCTION public.store_figure(p_n NUMERIC)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT trim_scale(p_n)::text $$;

CREATE OR REPLACE FUNCTION public.store_has(p_school_id UUID, p_ability TEXT)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.my_schools(p_ability) s WHERE s = p_school_id) $$;

CREATE OR REPLACE FUNCTION public.store_check(p_school_id UUID, p_ability TEXT)
RETURNS VOID
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_school_id IS NULL OR NOT store_has(p_school_id, p_ability) THEN
    RAISE EXCEPTION 'You may not do this in Stores of this school' USING ERRCODE = '42501';
  END IF;
END;
$$;

-- Stops when an item would be below zero at the end of any day. To be called after a change, with the
-- item locked.
CREATE OR REPLACE FUNCTION public.store_check_stock(p_item_id UUID)
RETURNS VOID
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item  store_items;
  v_day   DATE;
  v_short NUMERIC;
BEGIN
  SELECT x.day, -x.held INTO v_day, v_short FROM (
    SELECT m.day, sum(sum(m.quantity)) OVER (ORDER BY m.day) AS held FROM store_moves m WHERE m.item_id = p_item_id GROUP BY m.day
  ) x WHERE x.held < 0 ORDER BY x.day LIMIT 1;
  IF v_short IS NULL THEN RETURN; END IF;
  SELECT * INTO v_item FROM store_items WHERE id = p_item_id;
  RAISE EXCEPTION '%', format('There was not that much %s on %s. It is %s %s short', v_item.name, to_char(v_day, 'FMDD FMMonth YYYY'), store_figure(v_short), v_item.unit);
END;
$$;

-- What is left of every item at the end of a day, and what was paid for it. The oldest is used first,
-- so what is left is the newest. value is null when the price of a part of it is not known.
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
    FROM store_moves m JOIN held h ON h.item_id = m.item_id
    WHERE m.school_id = p_school_id AND m.day <= p_day AND m.quantity > 0
  )
  SELECT h.item_id, h.quantity,
    CASE WHEN h.quantity = 0 THEN 0 WHEN bool_or(l.cost IS NULL) THEN NULL ELSE round(sum(l.cost * least(l.quantity, l.older) / l.quantity), 2) END,
    min(l.expires_on)
  FROM held h LEFT JOIN lots l ON l.item_id = h.item_id AND l.older > 0
  GROUP BY h.item_id, h.quantity
$$;

-- The id of a kind or of a place with this name. One that is not there yet is made.
CREATE OR REPLACE FUNCTION public.store_kind_of(p_school_id UUID, p_name TEXT)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id UUID;
BEGIN
  INSERT INTO store_kinds (school_id, name) VALUES (p_school_id, p_name) ON CONFLICT (school_id, lower(name)) DO NOTHING;
  SELECT id INTO v_id FROM store_kinds WHERE school_id = p_school_id AND lower(name) = lower(p_name);
  RETURN v_id;
END;
$$;
CREATE OR REPLACE FUNCTION public.store_place_of(p_school_id UUID, p_name TEXT)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id UUID;
BEGIN
  IF p_name IS NULL THEN RETURN NULL; END IF;
  INSERT INTO store_places (school_id, name) VALUES (p_school_id, p_name) ON CONFLICT (school_id, lower(name)) DO NOTHING;
  SELECT id INTO v_id FROM store_places WHERE school_id = p_school_id AND lower(name) = lower(p_name);
  RETURN v_id;
END;
$$;

-- Whether whoever asks may change what an item had at the start: they typed it today, or they have
-- full control.
CREATE OR REPLACE FUNCTION public.store_may_restart(p_move store_moves)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT store_has(p_move.school_id, 'stores.setup')
    OR (store_has(p_move.school_id, 'stores.edit') AND p_move.created_by = auth.uid() AND (p_move.created_at AT TIME ZONE 'Africa/Nairobi')::date = (now() AT TIME ZONE 'Africa/Nairobi')::date)
$$;

-- Writes down what there was of an item on the first day, or puts it right. The same again changes
-- nothing. The caller has checked who asks, and has locked the item.
CREATE OR REPLACE FUNCTION public.store_put_start(p_item store_items, p_day DATE, p_quantity NUMERIC, p_cost NUMERIC, p_expires_on DATE)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_was      store_moves;
  v_quantity NUMERIC := round(p_quantity, 3);
  v_cost     NUMERIC := CASE WHEN round(p_quantity, 3) > 0 THEN round(p_cost, 2) END;
  v_expires  DATE := CASE WHEN p_item.expires AND round(p_quantity, 3) > 0 THEN p_expires_on END;
BEGIN
  IF v_quantity IS NULL OR v_quantity < 0 OR v_quantity >= 1e9 THEN RAISE EXCEPTION 'Type how much % there is, or 0', p_item.name; END IF;
  IF v_quantity = 0 AND p_quantity > 0 THEN RAISE EXCEPTION 'That is too little of % to write down', p_item.name; END IF;
  IF v_cost < 0 OR v_cost >= 1e11 THEN RAISE EXCEPTION 'The price of % is not right', p_item.name; END IF;
  IF p_day IS NULL OR p_day > store_today() OR p_day < store_today() - 400 THEN RAISE EXCEPTION 'Choose the day on which you counted: today, or in the last year'; END IF;
  SELECT * INTO v_was FROM store_moves WHERE item_id = p_item.id AND kind = 'start' FOR UPDATE;
  IF v_was.id IS NOT NULL AND (v_was.day, v_was.quantity, v_was.cost, v_was.expires_on) IS NOT DISTINCT FROM (p_day, v_quantity, v_cost, v_expires) THEN RETURN false; END IF;
  IF v_was.id IS NOT NULL AND NOT store_may_restart(v_was) THEN
    RAISE EXCEPTION '% was counted before. Only someone with full control in Stores can change that', p_item.name USING ERRCODE = '42501';
  END IF;
  IF EXISTS (SELECT 1 FROM store_moves m WHERE m.item_id = p_item.id AND m.kind <> 'start' AND m.day < p_day) THEN
    RAISE EXCEPTION '% came in or went out before that day. Choose an earlier day', p_item.name;
  END IF;
  IF v_was.id IS NULL THEN
    INSERT INTO store_moves (school_id, item_id, day, kind, quantity, cost, expires_on, created_by)
    VALUES (p_item.school_id, p_item.id, p_day, 'start', v_quantity, v_cost, v_expires, auth.uid());
  ELSE
    UPDATE store_moves SET day = p_day, quantity = v_quantity, cost = v_cost, expires_on = v_expires WHERE id = v_was.id;
  END IF;
  PERFORM store_check_stock(p_item.id);
  RETURN true;
END;
$$;

-- =====================================================================
-- 4. What the pages read
-- =====================================================================

-- Every item with what there is of it at the end of a day, and the names to choose from.
--   p_day  NULL: now
-- price: of one pack, or of one unit when it comes in none, as it was paid last.
CREATE OR REPLACE FUNCTION public.get_store_items(p_school_id UUID, p_day DATE DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_day DATE := COALESCE(p_day, store_today());
BEGIN
  PERFORM store_check(p_school_id, 'stores.see');
  RETURN jsonb_build_object(
    'items', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'kind', k.name, 'place', p.name, 'unit', i.unit, 'pack', i.pack, 'pack_size', i.pack_size, 'low_at', i.low_at,
        'expires', i.expires, 'note', i.note, 'is_active', i.is_active, 'is_counted', l.item_id IS NOT NULL, 'quantity', l.quantity, 'value', l.value, 'expires_on', l.expires_on, 'price', c.price,
        'last_day', (SELECT max(m.day) FROM store_moves m WHERE m.item_id = i.id AND m.day <= v_day)) ORDER BY lower(i.name)), '[]')
      FROM store_items i JOIN store_kinds k ON k.id = i.kind_id LEFT JOIN store_places p ON p.id = i.place_id
      LEFT JOIN store_left(p_school_id, v_day) l ON l.item_id = i.id
      LEFT JOIN LATERAL (
        SELECT round(m.cost / m.quantity * COALESCE(i.pack_size, 1), 2) AS price FROM store_moves m
        WHERE m.item_id = i.id AND m.quantity > 0 AND m.cost IS NOT NULL AND m.day <= v_day ORDER BY m.day DESC, m.seq DESC LIMIT 1
      ) c ON true
      WHERE i.school_id = p_school_id),
    'kinds', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'items', (SELECT count(*) FROM store_items i WHERE i.kind_id = k.id)) ORDER BY lower(k.name)), '[]') FROM store_kinds k WHERE k.school_id = p_school_id),
    'places', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'items', (SELECT count(*) FROM store_items i WHERE i.place_id = p.id)) ORDER BY lower(p.name)), '[]') FROM store_places p WHERE p.school_id = p_school_id)
  );
END;
$$;

-- The ledger: everything that happened to one item, or to each of them, in the order of the days, with
-- what was left after it.
--   p_item_id  NULL: every item with something to show
--   p_from, p_to  NULL: from the beginning, until today
CREATE OR REPLACE FUNCTION public.get_store_ledger(p_school_id UUID, p_item_id UUID DEFAULT NULL, p_from DATE DEFAULT NULL, p_to DATE DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM store_check(p_school_id, 'stores.see');
  RETURN (
    WITH people AS (
      SELECT DISTINCT ON (st.auth_user_id) st.auth_user_id, st.full_name FROM staff st WHERE st.school_id = p_school_id AND st.auth_user_id IS NOT NULL ORDER BY st.auth_user_id
    ), lines AS (
      SELECT m.id, m.item_id, m.day, m.kind, m.quantity, m.cost, m.expires_on, w.full_name AS by, CASE WHEN m.kind = 'start' THEN store_may_restart(m) ELSE false END AS may_change,
        sum(m.quantity) OVER inside AS balance, row_number() OVER inside AS place
      FROM store_moves m LEFT JOIN people w ON w.auth_user_id = m.created_by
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

-- For Home and the front page: how many there are, and which need someone.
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
    WITH now AS (
      SELECT i.id, i.name, i.low_at, l.quantity, l.expires_on, l.item_id IS NOT NULL AS is_counted
      FROM store_items i LEFT JOIN store_left(p_school_id, store_today()) l ON l.item_id = i.id WHERE i.school_id = p_school_id AND i.is_active
    )
    SELECT jsonb_build_object('items', count(*), 'uncounted', count(*) FILTER (WHERE NOT is_counted),
      'low', COALESCE(jsonb_agg(name ORDER BY quantity > 0, lower(name)) FILTER (WHERE quantity <= low_at), '[]'),
      'expiring', COALESCE(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'expires_on', expires_on) ORDER BY expires_on, lower(name)) FILTER (WHERE quantity > 0 AND expires_on <= store_today() + 30), '[]'))
    FROM now
  );
END;
$$;

-- For the search window: items by any part of their name, kind or place.
CREATE OR REPLACE FUNCTION public.find_in_stores(p_school_id UUID, p_text TEXT)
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
    SELECT COALESCE(jsonb_agg(to_jsonb(x) - 'by_name' ORDER BY x.is_active DESC, x.by_name), '[]') FROM (
      SELECT lower(i.name) AS by_name, i.id, i.name, k.name AS kind, i.unit, i.pack, i.pack_size, i.is_active, (SELECT sum(m.quantity) FROM store_moves m WHERE m.item_id = i.id) AS quantity
      FROM store_items i JOIN store_kinds k ON k.id = i.kind_id LEFT JOIN store_places p ON p.id = i.place_id
      WHERE i.school_id = p_school_id AND NOT EXISTS (SELECT 1 FROM unnest(v_words) AS word WHERE position(word IN lower(concat_ws(' ', i.name, k.name, p.name))) = 0)
      ORDER BY i.is_active DESC, 1 LIMIT 6
    ) x
  );
END;
$$;

-- =====================================================================
-- 5. What changes things
-- =====================================================================

-- Adds items or changes them: one, or a list from Excel. The same again changes nothing.
--   p_rows  [{ id, name, kind, place, unit, pack, pack_size, low_at, expires, note, start }]
--           All that there is to know about each: what is left out is cleared. kind and place are
--           names. One that is not there yet is made
--           start: { day, quantity, cost, expires_on }, or left out: its count stays as it is
CREATE OR REPLACE FUNCTION public.save_store_items(p_school_id UUID, p_rows JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rows    JSONB := CASE WHEN jsonb_typeof(p_rows) = 'array' THEN p_rows ELSE '[]' END;
  v_name    TEXT;
  v_was     store_items;
  v_item    store_items;
  v_changed INT := 0;
  v_differs BOOLEAN;
  r         RECORD;
BEGIN
  PERFORM store_check(p_school_id, 'stores.edit');
  IF jsonb_array_length(v_rows) = 0 THEN RAISE EXCEPTION 'There is nothing to save'; END IF;
  IF jsonb_array_length(v_rows) > 500 THEN RAISE EXCEPTION 'That is more than 500 items. Save them in parts'; END IF;

  -- In the order of the ids, so that two people who save the same ones do not wait for each other.
  FOR r IN
    SELECT x.id, store_text(x.name) AS name, store_text(x.kind) AS kind, store_text(x.place) AS place, store_text(x.unit) AS unit, store_text(x.pack) AS pack, round(x.pack_size, 3) AS pack_size,
      round(x.low_at, 3) AS low_at, COALESCE(x.expires, false) AS expires, store_text(x.note) AS note, CASE WHEN jsonb_typeof(x.start) = 'object' THEN x.start END AS start
    FROM jsonb_to_recordset(v_rows) AS x(id UUID, name TEXT, kind TEXT, place TEXT, unit TEXT, pack TEXT, pack_size NUMERIC, low_at NUMERIC, expires BOOLEAN, note TEXT, start JSONB)
    ORDER BY x.id
  LOOP
    v_name := r.name;
    IF r.id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
    IF v_name IS NULL THEN RAISE EXCEPTION 'Every item needs a name'; END IF;
    IF r.kind IS NULL THEN RAISE EXCEPTION 'Say what kind of thing % is', v_name; END IF;
    IF r.unit IS NULL THEN RAISE EXCEPTION 'Say what % is counted in, such as kg or pieces', v_name; END IF;
    IF length(v_name) > 80 OR length(r.kind) > 40 OR length(r.place) > 60 OR length(r.unit) > 20 OR length(r.pack) > 20 OR length(r.note) > 300 THEN RAISE EXCEPTION 'Keep what you write about % shorter', left(v_name, 80); END IF;
    IF (r.pack IS NULL) <> (r.pack_size IS NULL) THEN RAISE EXCEPTION 'Say both how % comes and how much is in one', v_name; END IF;
    IF r.pack_size <= 0 OR r.pack_size >= 1e6 THEN RAISE EXCEPTION 'Type how many % are in one % of %', r.unit, r.pack, v_name; END IF;
    IF r.low_at < 0 OR r.low_at >= 1e9 THEN RAISE EXCEPTION 'The level at which to order % is not right', v_name; END IF;

    v_was := NULL;
    SELECT * INTO v_was FROM store_items WHERE id = r.id FOR UPDATE;
    IF v_was.id IS NOT NULL AND v_was.school_id <> p_school_id THEN RAISE EXCEPTION 'This item was not found' USING ERRCODE = '42501'; END IF;
    IF v_was.id IS NOT NULL AND v_was.unit <> r.unit AND EXISTS (SELECT 1 FROM store_moves WHERE item_id = r.id) AND NOT store_has(p_school_id, 'stores.setup') THEN
      RAISE EXCEPTION '% was counted in %. Only someone with full control in Stores can change that', v_name, v_was.unit USING ERRCODE = '42501';
    END IF;
    INSERT INTO store_items (id, school_id, name, kind_id, place_id, unit, pack, pack_size, low_at, expires, note, created_by)
    VALUES (r.id, p_school_id, v_name, store_kind_of(p_school_id, r.kind), store_place_of(p_school_id, r.place), r.unit, r.pack, r.pack_size, r.low_at, r.expires, r.note, auth.uid())
    ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, kind_id = EXCLUDED.kind_id, place_id = EXCLUDED.place_id, unit = EXCLUDED.unit, pack = EXCLUDED.pack, pack_size = EXCLUDED.pack_size,
      low_at = EXCLUDED.low_at, expires = EXCLUDED.expires, note = EXCLUDED.note
      WHERE store_items.school_id = p_school_id
    RETURNING * INTO v_item;
    IF v_item.id IS NULL THEN RAISE EXCEPTION 'This item was not found' USING ERRCODE = '42501'; END IF;
    v_differs := v_was IS DISTINCT FROM v_item;
    IF r.start IS NOT NULL AND store_put_start(v_item, NULLIF(r.start ->> 'day', '')::date, NULLIF(r.start ->> 'quantity', '')::numeric, NULLIF(r.start ->> 'cost', '')::numeric, NULLIF(r.start ->> 'expires_on', '')::date) THEN
      v_differs := true;
    END IF;
    IF v_differs THEN v_changed := v_changed + 1; END IF;
  END LOOP;
  RETURN jsonb_build_object('changed', v_changed);
EXCEPTION WHEN unique_violation THEN
  IF EXISTS (SELECT 1 FROM store_items WHERE school_id = p_school_id AND lower(name) = lower(v_name) AND NOT is_active) THEN
    RAISE EXCEPTION 'There is an item called "%" that is no longer used. Take that one into use again', v_name;
  END IF;
  RAISE EXCEPTION 'There is an item called "%" already', v_name;
END;
$$;

-- The first count of many items: all that lie in the store on the first day. Those that are typed.
--   p_rows  [{ item_id, quantity, cost, expires_on }]
CREATE OR REPLACE FUNCTION public.save_store_start(p_school_id UUID, p_day DATE, p_rows JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rows    JSONB := CASE WHEN jsonb_typeof(p_rows) = 'array' THEN p_rows ELSE '[]' END;
  v_item    store_items;
  v_changed INT := 0;
  r         RECORD;
BEGIN
  PERFORM store_check(p_school_id, 'stores.edit');
  IF jsonb_array_length(v_rows) = 0 THEN RAISE EXCEPTION 'Type at least one count'; END IF;
  IF jsonb_array_length(v_rows) > 500 THEN RAISE EXCEPTION 'That is more than 500 items. Save them in parts'; END IF;
  FOR r IN SELECT x.* FROM jsonb_to_recordset(v_rows) AS x(item_id UUID, quantity NUMERIC, cost NUMERIC, expires_on DATE) ORDER BY x.item_id LOOP
    v_item := NULL;
    SELECT * INTO v_item FROM store_items WHERE id = r.item_id AND school_id = p_school_id FOR UPDATE;
    IF v_item.id IS NULL THEN RAISE EXCEPTION 'One of the items was not found. Open the page again' USING HINT = 'changed'; END IF;
    IF store_put_start(v_item, p_day, r.quantity, r.cost, r.expires_on) THEN v_changed := v_changed + 1; END IF;
  END LOOP;
  RETURN jsonb_build_object('changed', v_changed);
END;
$$;

-- An item that is no longer used, or is used again. Its past stays.
CREATE OR REPLACE FUNCTION public.use_store_item(p_school_id UUID, p_id UUID, p_is_active BOOLEAN)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item store_items;
  v_left NUMERIC;
BEGIN
  PERFORM store_check(p_school_id, 'stores.setup');
  SELECT * INTO v_item FROM store_items WHERE id = p_id AND school_id = p_school_id FOR UPDATE;
  IF v_item.id IS NULL THEN RAISE EXCEPTION 'This item was not found' USING ERRCODE = '42501'; END IF;
  SELECT sum(quantity) INTO v_left FROM store_moves WHERE item_id = p_id;
  IF NOT COALESCE(p_is_active, true) AND v_left > 0 THEN RAISE EXCEPTION 'There is still % % of % in the store', store_figure(v_left), v_item.unit, v_item.name; END IF;
  UPDATE store_items SET is_active = COALESCE(p_is_active, true) WHERE id = p_id;
END;
$$;

-- Removes an item that was added by mistake: nothing came in or went out yet.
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
  IF EXISTS (SELECT 1 FROM store_moves WHERE item_id = p_id AND kind <> 'start') THEN RAISE EXCEPTION '% came in or went out already, so it stays on record. You can stop using it', v_name; END IF;
  DELETE FROM store_moves WHERE item_id = p_id; -- first, so that the log still knows whose they were
  DELETE FROM store_items WHERE id = p_id;
END;
$$;

-- Adds a kind or a place where things are kept, or gives it another name.
--   p_what  'kind' or 'place'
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
  IF COALESCE(p_what, '') NOT IN ('kind', 'place') OR p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  IF v_name IS NULL THEN RAISE EXCEPTION 'Type a name'; END IF;
  IF length(v_name) > (CASE p_what WHEN 'kind' THEN 40 ELSE 60 END) THEN RAISE EXCEPTION 'That name is too long'; END IF;
  IF p_what = 'kind' THEN
    IF EXISTS (SELECT 1 FROM store_kinds WHERE id = p_id AND school_id <> p_school_id) THEN RAISE EXCEPTION 'This was not found' USING ERRCODE = '42501'; END IF;
    INSERT INTO store_kinds (id, school_id, name) VALUES (p_id, p_school_id, v_name) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name;
  ELSE
    IF EXISTS (SELECT 1 FROM store_places WHERE id = p_id AND school_id <> p_school_id) THEN RAISE EXCEPTION 'This was not found' USING ERRCODE = '42501'; END IF;
    INSERT INTO store_places (id, school_id, name) VALUES (p_id, p_school_id, v_name) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name;
  END IF;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'There is one called "%" already', v_name;
END;
$$;

-- Removes one that no item uses.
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
  END IF;
EXCEPTION WHEN foreign_key_violation THEN
  RAISE EXCEPTION 'There are still items in it. Give them another one first';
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
