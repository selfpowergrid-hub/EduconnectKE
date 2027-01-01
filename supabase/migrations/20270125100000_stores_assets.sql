-- Stores, step 7: the asset register. Things that stay: furniture, computers, equipment.
--
--   store_rooms              where they are: 'Form 1 East', 'Science laboratory'. Not the places of the stock
--   store_asset_kinds        furniture, computers... A school adds its own
--   store_assets             one thing with its own number, or many of one kind on one line with how many there are.
--                            Its number is never used twice in a school
--   store_asset_events       what happened to it: registered, moved, a part of it moved, checked, written off
--   store_asset_checks       the yearly check (CHK-2026-000001), of the whole school or of one room. It goes from
--                            checking, over handed in, to finished. Or it is taken back, as long as it is not finished
--   store_asset_check_lines  something that is in it, with how many were found and how they are
--
-- Writing off is as in step 5, on the same paper: a line of it now is an item of the stock, or something of the
-- register. It stays on the register until someone with full control agrees. What is written off completely has a
-- quantity of 0 and keeps its number and its past.
--
-- A check never takes anything off the register. What was not found is missing until it is found, or written off as
-- lost. When more was found than there should be, the register takes that number over.
--
-- How many there are, what one cost and when it came can be changed on the day it was typed by whoever typed it.
-- After that it takes full control: otherwise something could go without being written off.
--
-- Textbooks are in the Library and buses in Transport. Nothing here posts anything in the accounts.
--
-- Safe to run again. Run it after 20270124100000. Run it again after an earlier step of Stores was run again: they
-- bring back older versions of the functions here.

-- =====================================================================
-- 1. The tables
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.store_rooms (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  name       TEXT NOT NULL CHECK (name <> '')
);
CREATE UNIQUE INDEX IF NOT EXISTS store_rooms_name ON public.store_rooms (school_id, lower(name));

CREATE TABLE IF NOT EXISTS public.store_asset_kinds (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  name       TEXT NOT NULL CHECK (name <> '')
);
CREATE UNIQUE INDEX IF NOT EXISTS store_asset_kinds_name ON public.store_asset_kinds (school_id, lower(name));

-- missing and broken: how many of them. Those that are missing are not counted as broken.
CREATE TABLE IF NOT EXISTS public.store_assets (
  id               UUID PRIMARY KEY,
  school_id        UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  asset_no         TEXT NOT NULL CHECK (asset_no <> ''),
  name             TEXT NOT NULL CHECK (name <> ''),
  asset_kind_id    UUID NOT NULL REFERENCES store_asset_kinds(id),
  room_id          UUID REFERENCES store_rooms(id),
  quantity         INT NOT NULL DEFAULT 1 CHECK (quantity BETWEEN 0 AND 100000),
  condition        TEXT CHECK (condition IN ('good', 'fair', 'poor')), -- of those that are not broken. NULL: not known
  broken           INT NOT NULL DEFAULT 0 CHECK (broken >= 0),
  missing          INT NOT NULL DEFAULT 0 CHECK (missing >= 0),
  price            NUMERIC(14, 2) CHECK (price >= 0),      -- of one. NULL: not known, which is not nothing
  got_on           DATE,
  source           TEXT CHECK (source IN ('bought', 'given', 'made')),
  from_whom        TEXT,                                   -- who sold it or gave it
  paper_no         TEXT,                                   -- the receipt, or the note of the delivery
  serial           TEXT,                                   -- what the maker wrote on it
  holder           TEXT,                                   -- who answers for it
  note             TEXT,
  delivery_line_id UUID REFERENCES store_delivery_lines(id) ON DELETE SET NULL,
  checked_on       DATE,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by       UUID,
  CONSTRAINT store_assets_sum CHECK (broken + missing <= quantity)
);
CREATE UNIQUE INDEX IF NOT EXISTS store_assets_no ON public.store_assets (school_id, lower(asset_no));
CREATE INDEX IF NOT EXISTS store_assets_kind ON public.store_assets (asset_kind_id);
CREATE INDEX IF NOT EXISTS store_assets_room ON public.store_assets (room_id);
CREATE INDEX IF NOT EXISTS store_assets_delivery_line ON public.store_assets (delivery_line_id) WHERE delivery_line_id IS NOT NULL;

-- room: where the check is. NULL: the whole school.
CREATE TABLE IF NOT EXISTS public.store_asset_checks (
  id           UUID PRIMARY KEY,
  school_id    UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  check_no     TEXT NOT NULL,
  day          DATE NOT NULL,                              -- on which it began. After it is finished: the last day on which something was looked at
  room         TEXT,
  note         TEXT,
  checked_with TEXT,                                       -- who went along
  handed_at    TIMESTAMPTZ,
  handed_by    UUID,
  finished_at  TIMESTAMPTZ,
  finished_by  UUID,
  voided_at    TIMESTAMPTZ,
  void_reason  TEXT,
  voided_by    UUID,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by   UUID,
  UNIQUE (school_id, check_no),
  CHECK (finished_at IS NULL OR (handed_at IS NOT NULL AND voided_at IS NULL))
);

-- room, holder, quantity, was_condition and was_broken: by the register. They are written down when the check is
-- finished. Until then the register says it.
CREATE TABLE IF NOT EXISTS public.store_asset_check_lines (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id      UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  asset_check_id UUID NOT NULL REFERENCES store_asset_checks(id) ON DELETE CASCADE,
  asset_id       UUID NOT NULL REFERENCES store_assets(id) ON DELETE CASCADE,
  day            DATE,
  seen           INT CHECK (seen BETWEEN 0 AND 100000),   -- how many were found. NULL: nobody looked
  condition      TEXT CHECK (condition IN ('good', 'fair', 'poor')),
  broken         INT NOT NULL DEFAULT 0 CHECK (broken >= 0),
  note           TEXT,
  checked_by     UUID,
  room           TEXT,
  holder         TEXT,
  quantity       INT,
  was_condition  TEXT,
  was_broken     INT,
  UNIQUE (asset_check_id, asset_id),
  CHECK ((seen IS NULL) = (day IS NULL)),
  CHECK (broken <= COALESCE(seen, 0))
);
CREATE INDEX IF NOT EXISTS store_asset_check_lines_asset ON public.store_asset_check_lines (asset_id);

-- A write-off: a line is of the stock or of the register. was_missing and was_broken: how many of them were counted
-- as that before, so that they are again when it is taken back.
ALTER TABLE public.store_write_off_lines ALTER COLUMN item_id DROP NOT NULL;
ALTER TABLE public.store_write_off_lines ADD COLUMN IF NOT EXISTS asset_id UUID REFERENCES store_assets(id);
ALTER TABLE public.store_write_off_lines ADD COLUMN IF NOT EXISTS price NUMERIC(14, 2);
ALTER TABLE public.store_write_off_lines ADD COLUMN IF NOT EXISTS was_missing INT NOT NULL DEFAULT 0;
ALTER TABLE public.store_write_off_lines ADD COLUMN IF NOT EXISTS was_broken INT NOT NULL DEFAULT 0;
ALTER TABLE public.store_write_off_lines DROP CONSTRAINT IF EXISTS store_write_off_lines_of;
ALTER TABLE public.store_write_off_lines ADD CONSTRAINT store_write_off_lines_of CHECK (num_nonnulls(item_id, asset_id) = 1 AND (asset_id IS NULL OR quantity = trunc(quantity)));
CREATE INDEX IF NOT EXISTS store_write_off_lines_asset ON public.store_write_off_lines (asset_id) WHERE asset_id IS NOT NULL;

-- what: in (registered), from (it was a part of another line), moved, parted (some of it became another line), state,
-- found (again), check, off. The names are those of that day.
CREATE TABLE IF NOT EXISTS public.store_asset_events (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seq               BIGINT GENERATED ALWAYS AS IDENTITY,
  school_id         UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  asset_id          UUID NOT NULL REFERENCES store_assets(id) ON DELETE CASCADE,
  day               DATE NOT NULL,
  what              TEXT NOT NULL CHECK (what IN ('in', 'from', 'moved', 'parted', 'state', 'found', 'check', 'off')),
  quantity          INT,
  room              TEXT,
  was_room          TEXT,
  holder            TEXT,
  was_holder        TEXT,
  condition         TEXT,
  broken            INT,
  missing           INT,
  other_no          TEXT,
  note              TEXT,
  write_off_line_id UUID UNIQUE REFERENCES store_write_off_lines(id) ON DELETE CASCADE,
  asset_check_id    UUID REFERENCES store_asset_checks(id) ON DELETE CASCADE,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by        UUID
);
CREATE INDEX IF NOT EXISTS store_asset_events_asset ON public.store_asset_events (asset_id, seq);

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['store_rooms', 'store_asset_kinds', 'store_assets', 'store_asset_checks', 'store_asset_check_lines', 'store_asset_events'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_read', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (school_id IN (SELECT public.my_schools(''stores.see'')))', t || '_read', t);
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', t || '_audit', t);
    -- The events only repeat what the log says already.
    IF t NOT IN ('store_assets', 'store_asset_events', 'store_asset_check_lines') THEN EXECUTE format('CREATE TRIGGER %I AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.store_audit_row()', t || '_audit', t); END IF;
  END LOOP;
END;
$$;
-- That a thing was there is in the check itself, so the day alone is no line in the log.
DROP TRIGGER IF EXISTS store_assets_audit_change ON public.store_assets;
CREATE TRIGGER store_assets_audit AFTER INSERT OR DELETE ON public.store_assets FOR EACH ROW EXECUTE FUNCTION public.store_audit_row();
CREATE TRIGGER store_assets_audit_change AFTER UPDATE ON public.store_assets FOR EACH ROW WHEN (to_jsonb(OLD) - 'checked_on' IS DISTINCT FROM to_jsonb(NEW) - 'checked_on') EXECUTE FUNCTION public.store_audit_row();
-- In a check, only what somebody typed is worth a line in the log.
CREATE TRIGGER store_asset_check_lines_audit AFTER UPDATE OF seen, condition, broken, note ON public.store_asset_check_lines FOR EACH ROW WHEN ((OLD.seen, OLD.condition, OLD.broken, OLD.note) IS DISTINCT FROM (NEW.seen, NEW.condition, NEW.broken, NEW.note)) EXECUTE FUNCTION public.store_audit_row();

-- As in step 6, and with the register.
CREATE OR REPLACE FUNCTION public.store_named(p_row JSONB)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN (SELECT CASE WHEN p_row IS NULL THEN NULL ELSE (p_row - ARRAY['kind_id', 'place_id', 'item_id', 'seq', 'order_id', 'bill_id', 'delivery_id', 'delivery_line_id', 'order_item_id', 'issue_id', 'request_id', 'count_id', 'write_off_id', 'count_line_id', 'write_off_line_id', 'issue_line_id', 'taker_id', 'staff_id', 'student_id', 'bus_id', 'stream_id', 'kit_id', 'meal_id', 'asset_id', 'asset_kind_id', 'room_id', 'asset_check_id'])
    || CASE WHEN p_row ? 'kind_id' THEN jsonb_build_object('store_kind', (SELECT name FROM store_kinds WHERE id = (p_row ->> 'kind_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'place_id' THEN jsonb_build_object('store_place', (SELECT name FROM store_places WHERE id = (p_row ->> 'place_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'asset_kind_id' THEN jsonb_build_object('store_kind', (SELECT name FROM store_asset_kinds WHERE id = (p_row ->> 'asset_kind_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'room_id' THEN jsonb_build_object('store_room', (SELECT name FROM store_rooms WHERE id = (p_row ->> 'room_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ->> 'asset_id' IS NOT NULL THEN jsonb_build_object('asset', (SELECT name || ', ' || asset_no FROM store_assets WHERE id = (p_row ->> 'asset_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'asset_check_id' THEN jsonb_build_object('asset_check', (SELECT check_no FROM store_asset_checks WHERE id = (p_row ->> 'asset_check_id')::uuid)) ELSE '{}' END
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

-- =====================================================================
-- 2. What the functions share. Nobody can call these from outside
-- =====================================================================

CREATE OR REPLACE FUNCTION public.store_room_of(p_school_id UUID, p_name TEXT)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id UUID;
BEGIN
  IF p_name IS NULL THEN RETURN NULL; END IF;
  INSERT INTO store_rooms (school_id, name) VALUES (p_school_id, p_name) ON CONFLICT (school_id, lower(name)) DO NOTHING;
  SELECT id INTO v_id FROM store_rooms WHERE school_id = p_school_id AND lower(name) = lower(p_name);
  RETURN v_id;
END;
$$;
CREATE OR REPLACE FUNCTION public.store_asset_kind_of(p_school_id UUID, p_name TEXT)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id UUID;
BEGIN
  INSERT INTO store_asset_kinds (school_id, name) VALUES (p_school_id, p_name) ON CONFLICT (school_id, lower(name)) DO NOTHING;
  SELECT id INTO v_id FROM store_asset_kinds WHERE school_id = p_school_id AND lower(name) = lower(p_name);
  RETURN v_id;
END;
$$;
CREATE OR REPLACE FUNCTION public.store_room_name(p_id UUID)
RETURNS TEXT LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT name FROM store_rooms WHERE id = p_id $$;

-- The next numbers that no other has: A-0001. They are taken in one go: one by one, a long list
-- from Excel would change the same row of the counter for every line.
CREATE OR REPLACE FUNCTION public.store_next_asset_nos(p_school_id UUID, p_count INT)
RETURNS TEXT[]
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_n    INT;
  v_no   TEXT;
  v_nos  TEXT[] := '{}';
BEGIN
  IF p_count < 1 THEN RETURN v_nos; END IF;
  INSERT INTO fee_doc_counters AS c (school_id, doc_type, year, last_no) VALUES (p_school_id, 'AST', 0, 0) ON CONFLICT (school_id, doc_type, year) DO UPDATE SET last_no = c.last_no RETURNING c.last_no INTO v_n; -- and nobody else takes one until this is done
  WHILE cardinality(v_nos) < p_count LOOP
    v_n := v_n + 1;
    v_no := 'A-' || lpad(v_n::text, greatest(4, length(v_n::text)), '0');
    IF NOT EXISTS (SELECT 1 FROM store_assets WHERE school_id = p_school_id AND lower(asset_no) = lower(v_no)) THEN v_nos := v_nos || v_no; END IF;
  END LOOP;
  UPDATE fee_doc_counters SET last_no = v_n WHERE school_id = p_school_id AND doc_type = 'AST' AND year = 0;
  RETURN v_nos;
END;
$$;

-- It is time to look at it again: nobody did for a year. What was registered this year was looked at then.
CREATE OR REPLACE FUNCTION public.store_asset_is_due(p_asset store_assets)
RETURNS BOOLEAN LANGUAGE sql STABLE SET search_path = public
AS $$ SELECT p_asset.quantity > 0 AND greatest(p_asset.checked_on, (p_asset.created_at AT TIME ZONE 'Africa/Nairobi')::date) < store_today() - 365 $$;

CREATE OR REPLACE FUNCTION public.store_take_asset(p_school_id UUID, p_id UUID)
RETURNS store_assets
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_asset store_assets;
BEGIN
  SELECT * INTO v_asset FROM store_assets WHERE id = p_id AND school_id = p_school_id FOR UPDATE;
  IF v_asset.id IS NULL THEN RAISE EXCEPTION 'This was not found' USING ERRCODE = '42501'; END IF;
  RETURN v_asset;
END;
$$;
CREATE OR REPLACE FUNCTION public.store_take_asset_check(p_school_id UUID, p_id UUID)
RETURNS store_asset_checks
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_check store_asset_checks;
BEGIN
  SELECT * INTO v_check FROM store_asset_checks WHERE id = p_id AND school_id = p_school_id FOR UPDATE;
  IF v_check.id IS NULL THEN RAISE EXCEPTION 'This check was not found' USING ERRCODE = '42501'; END IF;
  RETURN v_check;
END;
$$;

-- The line of something in a check that is going on, if there is one.
CREATE OR REPLACE FUNCTION public.store_open_check_line(p_asset_id UUID)
RETURNS UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT l.id FROM store_asset_check_lines l JOIN store_asset_checks c ON c.id = l.asset_check_id WHERE l.asset_id = p_asset_id AND c.finished_at IS NULL AND c.voided_at IS NULL LIMIT 1 $$;

-- What someone looked at before they finish a check. It changes when the check or the register does.
CREATE OR REPLACE FUNCTION public.store_asset_check_stamp(p_check_id UUID)
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT md5(COALESCE(string_agg(concat_ws(' ', l.asset_id, l.seen, l.condition, l.broken, 'of', a.quantity, a.broken, a.condition), ',' ORDER BY l.asset_id), '')) FROM store_asset_check_lines l JOIN store_assets a ON a.id = l.asset_id WHERE l.asset_check_id = p_check_id
$$;

-- Takes the things of a write-off off the register. What is lost is first what was missing already, and otherwise
-- what was broken goes first.
CREATE OR REPLACE FUNCTION public.store_take_assets_off(p_off store_write_offs)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_asset store_assets;
  v_gone  BOOLEAN := p_off.why IN ('lost', 'stolen');
  v_ok    INT;
  v_miss  INT;
  v_broke INT;
  v_line  UUID;
  r       RECORD;
BEGIN
  FOR r IN SELECT l.id, l.asset_id, l.quantity::int AS n FROM store_write_off_lines l WHERE l.write_off_id = p_off.id AND l.asset_id IS NOT NULL ORDER BY l.asset_id, l.place LOOP
    SELECT * INTO v_asset FROM store_assets WHERE id = r.asset_id FOR UPDATE;
    IF r.n > v_asset.quantity THEN RAISE EXCEPTION '%', CASE WHEN v_asset.quantity = 0 THEN format('%s (%s) was written off already', v_asset.name, v_asset.asset_no) ELSE format('There are only %s of %s (%s) now', v_asset.quantity, v_asset.name, v_asset.asset_no) END USING HINT = 'changed'; END IF;
    v_ok := v_asset.quantity - v_asset.missing - v_asset.broken;
    IF v_gone THEN
      v_miss := least(r.n, v_asset.missing);
      v_broke := greatest(0, r.n - v_miss - v_ok);
    ELSE
      v_broke := least(r.n, v_asset.broken);
      v_miss := greatest(0, r.n - v_broke - v_ok);
    END IF;
    UPDATE store_assets SET quantity = quantity - r.n, missing = missing - v_miss, broken = broken - v_broke WHERE id = r.asset_id;
    UPDATE store_write_off_lines SET was_missing = v_miss, was_broken = v_broke, price = v_asset.price WHERE id = r.id;
    INSERT INTO store_asset_events (school_id, asset_id, day, what, quantity, room, write_off_line_id, created_by) VALUES (p_off.school_id, r.asset_id, p_off.day, 'off', r.n, store_room_name(v_asset.room_id), r.id, auth.uid());
    -- A check that is going on has seen what was there before.
    v_line := store_open_check_line(r.asset_id);
    UPDATE store_asset_check_lines l SET seen = x.n, broken = least(l.broken, x.n) FROM (SELECT greatest(0, CASE WHEN v_gone THEN least(k.seen, v_asset.quantity - r.n) ELSE k.seen - r.n END) AS n FROM store_asset_check_lines k WHERE k.id = v_line) x WHERE l.id = v_line AND l.seen IS NOT NULL;
  END LOOP;
END;
$$;
CREATE OR REPLACE FUNCTION public.store_put_assets_back(p_off store_write_offs)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN SELECT l.id, l.asset_id, l.quantity::int AS n, l.was_missing, l.was_broken FROM store_write_off_lines l WHERE l.write_off_id = p_off.id AND l.asset_id IS NOT NULL ORDER BY l.asset_id, l.place LOOP
    UPDATE store_assets SET quantity = quantity + r.n, missing = missing + r.was_missing, broken = broken + r.was_broken WHERE id = r.asset_id;
    DELETE FROM store_asset_events WHERE write_off_line_id = r.id;
    IF p_off.why NOT IN ('lost', 'stolen') THEN UPDATE store_asset_check_lines SET seen = seen + r.n WHERE id = store_open_check_line(r.asset_id) AND seen IS NOT NULL; END IF;
  END LOOP;
END;
$$;

-- As in step 5, for the register too.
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
  SELECT p_off.school_id, l.item_id, p_off.day, 'write_off', -l.quantity, l.id, auth.uid() FROM store_write_off_lines l WHERE l.write_off_id = p_off.id AND l.item_id IS NOT NULL ORDER BY l.place;
  FOR r IN SELECT DISTINCT item_id FROM store_write_off_lines WHERE write_off_id = p_off.id AND item_id IS NOT NULL LOOP PERFORM store_check_stock(r.item_id); END LOOP;
  PERFORM store_take_assets_off(p_off);
  UPDATE store_write_offs SET approved_at = now(), approved_by = auth.uid() WHERE id = p_off.id;
END;
$$;

-- =====================================================================
-- 3. What the app reads
-- =====================================================================

-- The whole register, with what was written off completely too.
--   waiting    how many of it are on a write-off that waits for a yes
--   may_fix    how many there are, what one cost and when it came can be changed by whoever asks
--   people     the staff, to choose who answers for something
CREATE OR REPLACE FUNCTION public.get_store_assets(p_school_id UUID)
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
  RETURN jsonb_build_object(
    'assets', (
      WITH waiting AS MATERIALIZED (
        SELECT l.asset_id, sum(l.quantity)::int AS n FROM store_write_off_lines l JOIN store_write_offs w ON w.id = l.write_off_id WHERE l.school_id = p_school_id AND l.asset_id IS NOT NULL AND w.approved_at IS NULL AND w.voided_at IS NULL GROUP BY l.asset_id
      )
      SELECT COALESCE(jsonb_agg(jsonb_build_object('id', a.id, 'asset_no', a.asset_no, 'name', a.name, 'kind', k.name, 'room', r.name, 'quantity', a.quantity, 'condition', a.condition, 'broken', a.broken, 'missing', a.missing, 'price', a.price, 'got_on', a.got_on, 'source', a.source, 'from_whom', a.from_whom, 'paper_no', a.paper_no,
        'serial', a.serial, 'holder', a.holder, 'note', a.note, 'delivery_line_id', a.delivery_line_id, 'checked_on', a.checked_on, 'is_due', store_asset_is_due(a), 'waiting', COALESCE(w.n, 0), 'may_fix', v_full OR (v_edit AND store_is_mine_today(a.created_by, a.created_at))) ORDER BY lower(a.name), lower(a.asset_no)), '[]')
      FROM store_assets a JOIN store_asset_kinds k ON k.id = a.asset_kind_id LEFT JOIN store_rooms r ON r.id = a.room_id LEFT JOIN waiting w ON w.asset_id = a.id WHERE a.school_id = p_school_id),
    'rooms', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'items', (SELECT count(*) FROM store_assets a WHERE a.room_id = r.id)) ORDER BY lower(r.name)), '[]') FROM store_rooms r WHERE r.school_id = p_school_id),
    'kinds', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'items', (SELECT count(*) FROM store_assets a WHERE a.asset_kind_id = k.id)) ORDER BY lower(k.name)), '[]') FROM store_asset_kinds k WHERE k.school_id = p_school_id),
    'people', (SELECT COALESCE(jsonb_agg(DISTINCT store_text(s.full_name)), '[]') FROM staff s WHERE s.school_id = p_school_id AND store_text(s.full_name) IS NOT NULL));
END;
$$;

-- What happened to one of them, the newest first.
CREATE OR REPLACE FUNCTION public.get_store_asset_past(p_school_id UUID, p_id UUID)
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
    )
    SELECT COALESCE(jsonb_agg(jsonb_build_object('id', e.id, 'day', e.day, 'what', e.what, 'quantity', e.quantity, 'room', e.room, 'was_room', e.was_room, 'holder', e.holder, 'was_holder', e.was_holder, 'condition', e.condition, 'broken', e.broken, 'missing', e.missing, 'other_no', e.other_no, 'note', e.note,
      'off_id', w.id, 'off_no', w.off_no, 'why', w.why, 'check_id', c.id, 'check_no', c.check_no, 'by', b.full_name) ORDER BY e.seq DESC), '[]')
    FROM store_asset_events e LEFT JOIN store_write_off_lines l ON l.id = e.write_off_line_id LEFT JOIN store_write_offs w ON w.id = l.write_off_id LEFT JOIN store_asset_checks c ON c.id = e.asset_check_id LEFT JOIN people b ON b.auth_user_id = e.created_by
    WHERE e.asset_id = p_id AND e.school_id = p_school_id
  );
END;
$$;

-- The checks, the newest first. With p_id: that one, with its lines.
--   differs  of a line: how many more or fewer were found than there should be. Only when somebody looked
CREATE OR REPLACE FUNCTION public.get_store_asset_checks(p_school_id UUID, p_id UUID DEFAULT NULL)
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
    ), chosen AS (
      SELECT c.*, CASE WHEN c.voided_at IS NOT NULL THEN 'void' WHEN c.finished_at IS NOT NULL THEN 'done' WHEN c.handed_at IS NOT NULL THEN 'waiting' ELSE 'counting' END AS state FROM store_asset_checks c WHERE c.school_id = p_school_id AND (p_id IS NULL OR c.id = p_id)
    ), lines AS (
      SELECT l.id, l.asset_check_id, l.asset_id, l.day, l.seen, l.condition, l.broken, l.note, l.checked_by, a.asset_no, a.name, k.name AS kind, a.serial, a.price, CASE WHEN c.state = 'done' THEN l.room ELSE r.name END AS room, CASE WHEN c.state = 'done' THEN l.holder ELSE a.holder END AS holder,
        CASE WHEN c.state = 'done' THEN l.quantity ELSE a.quantity END AS quantity, CASE WHEN c.state = 'done' THEN l.was_condition ELSE a.condition END AS was_condition, CASE WHEN c.state = 'done' THEN l.was_broken ELSE a.broken END AS was_broken
      FROM store_asset_check_lines l JOIN chosen c ON c.id = l.asset_check_id JOIN store_assets a ON a.id = l.asset_id JOIN store_asset_kinds k ON k.id = a.asset_kind_id LEFT JOIN store_rooms r ON r.id = a.room_id
      WHERE c.state = 'done' OR a.quantity > 0
    ), sums AS (
      SELECT l.asset_check_id, count(*) AS lines, count(l.seen) AS checked, max(l.day) AS last_day, COALESCE(sum(l.quantity - l.seen) FILTER (WHERE l.seen < l.quantity), 0) AS missing, COALESCE(sum(l.seen - l.quantity) FILTER (WHERE l.seen > l.quantity), 0) AS more, COALESCE(sum(l.broken), 0) AS broken,
        (SELECT jsonb_agg(w.full_name ORDER BY w.full_name) FROM people w WHERE w.auth_user_id = ANY (array_agg(l.checked_by))) AS checked_by,
        CASE WHEN p_id IS NOT NULL THEN jsonb_agg(jsonb_build_object('id', l.id, 'asset_id', l.asset_id, 'asset_no', l.asset_no, 'name', l.name, 'kind', l.kind, 'serial', l.serial, 'price', l.price, 'room', l.room, 'holder', l.holder, 'quantity', l.quantity, 'was_condition', l.was_condition, 'was_broken', l.was_broken,
          'day', l.day, 'found', l.seen, 'differs', l.seen - l.quantity, 'condition', l.condition, 'broken', l.broken, 'note', l.note) ORDER BY lower(l.room) NULLS LAST, lower(l.name), lower(l.asset_no)) END AS list
      FROM lines l GROUP BY l.asset_check_id
    )
    SELECT COALESCE(jsonb_agg(jsonb_build_object('id', c.id, 'check_no', c.check_no, 'day', COALESCE(s.last_day, c.day), 'began_on', (c.created_at AT TIME ZONE 'Africa/Nairobi')::date, 'room', c.room, 'note', c.note, 'checked_with', c.checked_with, 'state', c.state, 'by', b.full_name, 'checked_by', COALESCE(s.checked_by, '[]'),
      'finished_by', f.full_name, 'finished_on', (c.finished_at AT TIME ZONE 'Africa/Nairobi')::date, 'void_reason', c.void_reason, 'lines_all', COALESCE(s.lines, 0), 'checked', COALESCE(s.checked, 0), 'missing', COALESCE(s.missing, 0), 'more', COALESCE(s.more, 0), 'broken', COALESCE(s.broken, 0),
      'may_void', c.state IN ('counting', 'waiting') AND (v_full OR (v_edit AND c.state = 'counting')), 'lines', CASE WHEN p_id IS NOT NULL THEN COALESCE(s.list, '[]') END, 'stamp', CASE WHEN p_id IS NOT NULL AND c.state = 'waiting' THEN store_asset_check_stamp(c.id) END) ORDER BY c.created_at DESC), '[]')
    FROM chosen c LEFT JOIN sums s ON s.asset_check_id = c.id LEFT JOIN people b ON b.auth_user_id = c.created_by LEFT JOIN people f ON f.auth_user_id = c.finished_by
  );
END;
$$;

-- As in step 5, and with the things of the register.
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
      SELECT l.write_off_id, jsonb_agg(jsonb_build_object('id', l.id, 'item_id', l.item_id, 'asset_id', l.asset_id, 'asset_no', a.asset_no, 'room', o2.name, 'name', COALESCE(i.name, a.name), 'kind', COALESCE(k.name, ak.name), 'unit', l.unit, 'pack', l.pack, 'pack_size', l.pack_size, 'quantity', l.quantity,
        'cost', CASE WHEN l.asset_id IS NOT NULL THEN round(l.quantity * COALESCE(l.price, a.price), 2) WHEN m.id IS NULL THEN round(l.quantity * r.price, 2) ELSE o.cost END) ORDER BY l.place) AS lines
      FROM store_write_off_lines l LEFT JOIN store_items i ON i.id = l.item_id LEFT JOIN store_kinds k ON k.id = i.kind_id LEFT JOIN store_assets a ON a.id = l.asset_id LEFT JOIN store_asset_kinds ak ON ak.id = a.asset_kind_id LEFT JOIN store_rooms o2 ON o2.id = a.room_id LEFT JOIN store_moves m ON m.write_off_line_id = l.id LEFT JOIN costs o ON o.move = m.id LEFT JOIN prices r ON r.item_id = l.item_id
      WHERE l.write_off_id = ANY (v_offs) GROUP BY l.write_off_id
    )
    SELECT COALESCE(jsonb_agg(jsonb_build_object('id', w.id, 'off_no', w.off_no, 'day', w.day, 'why', w.why, 'how', w.how, 'to_whom', w.to_whom, 'valued_at', w.valued_at, 'valued_by', w.valued_by, 'got', w.got, 'receipt_no', w.receipt_no, 'decided_by', w.decided_by, 'note', w.note,
      'state', CASE WHEN w.voided_at IS NOT NULL THEN 'void' WHEN w.approved_at IS NOT NULL THEN 'done' ELSE 'waiting' END, 'is_void', w.voided_at IS NOT NULL, 'void_reason', w.void_reason, 'by', b.full_name, 'approved_by', a.full_name, 'approved_on', (w.approved_at AT TIME ZONE 'Africa/Nairobi')::date, 'created_at', w.created_at,
      'may_approve', v_full AND w.approved_at IS NULL AND w.voided_at IS NULL, 'may_void', w.voided_at IS NULL AND (v_full OR (v_edit AND w.approved_at IS NULL AND COALESCE(w.created_by = auth.uid(), false))), 'lines', l.lines) ORDER BY w.day DESC, w.created_at DESC), '[]')
    FROM store_write_offs w JOIN lines l ON l.write_off_id = w.id LEFT JOIN people b ON b.auth_user_id = w.created_by LEFT JOIN people a ON a.auth_user_id = w.approved_by
  );
END;
$$;

-- For the search window: things of the register, by name, number, serial number, room or who answers for it.
CREATE OR REPLACE FUNCTION public.find_store_assets(p_school_id UUID, p_text TEXT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_text  TEXT := lower(store_text(p_text));
  v_words TEXT[] := regexp_split_to_array(lower(store_text(p_text)), ' ');
BEGIN
  PERFORM store_check(p_school_id, 'stores.see');
  IF COALESCE(length(v_text), 0) < 2 THEN RETURN '[]'; END IF;
  RETURN (
    SELECT COALESCE(jsonb_agg(jsonb_build_object('id', x.id, 'asset_no', x.asset_no, 'name', x.name, 'kind', x.kind, 'room', x.room, 'quantity', x.quantity) ORDER BY x.n), '[]') FROM (
      SELECT a.id, a.asset_no, a.name, k.name AS kind, r.name AS room, a.quantity, row_number() OVER (ORDER BY lower(a.asset_no) <> v_text, a.quantity = 0, position(v_text IN lower(a.name)) <> 1, lower(a.name), lower(a.asset_no)) AS n
      FROM store_assets a JOIN store_asset_kinds k ON k.id = a.asset_kind_id LEFT JOIN store_rooms r ON r.id = a.room_id
      WHERE a.school_id = p_school_id AND NOT EXISTS (SELECT 1 FROM unnest(v_words) AS word WHERE position(word IN lower(concat_ws(' ', a.asset_no, a.name, k.name, r.name, a.serial, a.holder))) = 0)
      ORDER BY n LIMIT 6
    ) x
  );
END;
$$;

-- As in step 5, and with the checks of the register.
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
        UNION ALL SELECT w.id, 'write_off', w.off_no, w.day, NULL, NULL, (SELECT string_agg(COALESCE(i.name, a.name || ' ' || a.asset_no), ', ' ORDER BY l.place) FROM store_write_off_lines l LEFT JOIN store_items i ON i.id = l.item_id LEFT JOIN store_assets a ON a.id = l.asset_id WHERE l.write_off_id = w.id), w.note, w.voided_at IS NOT NULL FROM store_write_offs w WHERE w.school_id = p_school_id
        UNION ALL SELECT h.id, 'asset_check', h.check_no, h.day, NULL, h.room, NULL, h.note, h.voided_at IS NOT NULL FROM store_asset_checks h WHERE h.school_id = p_school_id
      ) x WHERE NOT EXISTS (SELECT 1 FROM unnest(v_words) AS word WHERE position(word IN lower(concat_ws(' ', x.no, x.kind, x.place, x.items, x.note, CASE x.what WHEN 'count' THEN 'stock count' WHEN 'asset_check' THEN 'check of the asset register' ELSE 'written off' END))) = 0)
      ORDER BY x.day DESC, x.no DESC LIMIT 6
    ) y
  );
END;
$$;

-- As in step 6, and with the register.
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
        AND NOT store_is_holiday(p_school_id, store_today()) AND NOT EXISTS (SELECT 1 FROM store_servings v JOIN store_issues s ON s.id = v.issue_id WHERE v.meal_id = m.id AND v.day = store_today() AND s.voided_at IS NULL)),
      'assets', (SELECT jsonb_build_object('lines', count(*), 'things', COALESCE(sum(a.quantity), 0), 'missing', COALESCE(sum(a.missing), 0), 'broken', COALESCE(sum(a.broken), 0), 'due', count(*) FILTER (WHERE store_asset_is_due(a)),
          'last', (SELECT max(c.day) FROM store_asset_checks c WHERE c.school_id = p_school_id AND c.finished_at IS NOT NULL),
          'checks', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', c.id, 'check_no', c.check_no, 'room', c.room, 'is_handed_in', c.handed_at IS NOT NULL, 'lines', n.lines, 'checked', n.checked) ORDER BY c.created_at), '[]')
            FROM store_asset_checks c CROSS JOIN LATERAL (SELECT count(*) AS lines, count(l.seen) AS checked FROM store_asset_check_lines l WHERE l.asset_check_id = c.id) n WHERE c.school_id = p_school_id AND c.finished_at IS NULL AND c.voided_at IS NULL))
        FROM store_assets a WHERE a.school_id = p_school_id AND a.quantity > 0))
    FROM now
  );
END;
$$;

-- =====================================================================
-- 4. What changes things: the register
-- =====================================================================

-- Writes things down, or changes them. Saving the same twice changes nothing.
--   p_rows  [{ id, asset_no, name, kind, room, quantity, condition, broken, missing, price, got_on, source, from_whom,
--           paper_no, serial, holder, note, delivery_line_id }]. Of what is known already, only what is there is
--           changed. Without an asset_no it gets the next one. missing: only fewer than before, when it was found
CREATE OR REPLACE FUNCTION public.save_store_assets(p_school_id UUID, p_rows JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET enable_seqscan = off -- a long first list: its plans are made while the register is still empty
AS $$
DECLARE
  v_rows  JSONB := CASE WHEN jsonb_typeof(p_rows) = 'array' THEN p_rows ELSE '[]' END;
  v_full  BOOLEAN := store_has(p_school_id, 'stores.setup');
  v_was   store_assets;
  v_is    store_assets;
  v_new   BOOLEAN;
  v_done  JSONB := '[]';
  v_nos   TEXT[]; -- for what gets its number from the app
  v_used  INT := 0;
  r       JSONB;
BEGIN
  PERFORM store_check(p_school_id, 'stores.edit');
  IF jsonb_array_length(v_rows) = 0 THEN RAISE EXCEPTION 'Type at least one thing'; END IF;
  IF jsonb_array_length(v_rows) > 500 THEN RAISE EXCEPTION 'That is more than 500 lines. Save them in parts'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('store_assets' || p_school_id::text, 0)); -- sent twice at once, or the same number twice
  FOR r IN SELECT x FROM jsonb_array_elements(v_rows) x LOOP
    IF NULLIF(r ->> 'id', '') IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
    SELECT * INTO v_was FROM store_assets WHERE id = (r ->> 'id')::uuid FOR UPDATE;
    v_new := v_was.id IS NULL;
    IF NOT v_new AND v_was.school_id <> p_school_id THEN RAISE EXCEPTION 'This was not found' USING ERRCODE = '42501'; END IF;
    v_is := v_was;
    IF v_new THEN v_is.id := (r ->> 'id')::uuid; v_is.school_id := p_school_id; v_is.quantity := 1; v_is.broken := 0; v_is.missing := 0; v_is.created_at := now(); v_is.created_by := auth.uid(); END IF;
    IF v_new OR r ? 'name' THEN v_is.name := store_text(r ->> 'name'); END IF;
    IF v_is.name IS NULL THEN RAISE EXCEPTION 'Type what it is'; END IF;
    v_is.asset_no := COALESCE(store_text(r ->> 'asset_no'), v_is.asset_no);
    IF v_is.asset_no IS NULL THEN
      IF v_nos IS NULL THEN v_nos := store_next_asset_nos(p_school_id, (SELECT count(*)::int FROM jsonb_array_elements(v_rows) x WHERE store_text(x ->> 'asset_no') IS NULL AND NOT EXISTS (SELECT 1 FROM store_assets a WHERE a.id = NULLIF(x ->> 'id', '')::uuid))); END IF;
      v_used := v_used + 1;
      v_is.asset_no := v_nos[v_used];
    END IF;
    IF r ? 'room' THEN v_is.room_id := store_room_of(p_school_id, left(store_text(r ->> 'room'), 61)); END IF;
    IF r ? 'quantity' THEN v_is.quantity := (r ->> 'quantity')::numeric; END IF;
    IF r ? 'condition' THEN v_is.condition := NULLIF(r ->> 'condition', ''); END IF;
    IF r ? 'broken' THEN v_is.broken := COALESCE((r ->> 'broken')::int, 0); END IF;
    IF r ? 'missing' THEN v_is.missing := COALESCE((r ->> 'missing')::int, 0); END IF;
    IF r ? 'price' THEN v_is.price := round((r ->> 'price')::numeric, 2); END IF;
    IF r ? 'got_on' THEN v_is.got_on := NULLIF(r ->> 'got_on', '')::date; END IF;
    IF r ? 'source' THEN v_is.source := NULLIF(r ->> 'source', ''); END IF;
    IF r ? 'from_whom' THEN v_is.from_whom := store_text(r ->> 'from_whom'); END IF;
    IF r ? 'paper_no' THEN v_is.paper_no := store_text(r ->> 'paper_no'); END IF;
    IF r ? 'serial' THEN v_is.serial := store_text(r ->> 'serial'); END IF;
    IF r ? 'holder' THEN v_is.holder := store_text(r ->> 'holder'); END IF;
    IF r ? 'note' THEN v_is.note := store_text(r ->> 'note'); END IF;
    IF v_new THEN
      v_is.delivery_line_id := NULLIF(r ->> 'delivery_line_id', '')::uuid;
      IF v_is.delivery_line_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM store_delivery_lines WHERE id = v_is.delivery_line_id AND school_id = p_school_id) THEN RAISE EXCEPTION 'The delivery was not found. Open the page again' USING HINT = 'changed'; END IF;
    END IF;

    IF length(v_is.name) > 80 OR length(v_is.asset_no) > 40 OR length(store_text(r ->> 'kind')) > 40 OR length(store_text(r ->> 'room')) > 60 OR length(v_is.from_whom) > 100 OR length(v_is.paper_no) > 40 OR length(v_is.serial) > 80 OR length(v_is.holder) > 80 OR length(v_is.note) > 300 THEN RAISE EXCEPTION '%: keep what you write shorter', left(v_is.name, 80); END IF;
    IF v_new OR store_text(r ->> 'kind') IS NOT NULL THEN v_is.asset_kind_id := store_asset_kind_of(p_school_id, COALESCE(store_text(r ->> 'kind'), 'Other')); END IF;
    IF v_is.quantity IS NULL OR v_is.quantity > 100000 OR v_is.quantity < 0 OR (r ->> 'quantity')::numeric <> trunc((r ->> 'quantity')::numeric) OR (v_is.quantity = 0 AND (v_new OR v_was.quantity > 0)) THEN RAISE EXCEPTION 'Type how many of % there are', v_is.name; END IF;
    IF v_is.condition NOT IN ('good', 'fair', 'poor') THEN RAISE EXCEPTION 'Say how % is', v_is.name; END IF;
    IF v_is.source NOT IN ('bought', 'given', 'made') THEN RAISE EXCEPTION 'Say where % comes from', v_is.name; END IF;
    IF v_is.price < 0 OR v_is.price > 1e11 THEN RAISE EXCEPTION 'The price of % is not right', v_is.name; END IF;
    IF v_is.got_on > store_today() OR v_is.got_on < DATE '1900-01-01' THEN RAISE EXCEPTION 'The day on which % came is not right', v_is.name; END IF;
    IF v_is.missing < 0 OR v_is.missing > v_was.missing OR (v_new AND v_is.missing > 0) THEN RAISE EXCEPTION 'Only a check can say that something is missing'; END IF;
    IF v_is.broken < 0 OR v_is.broken + v_is.missing > v_is.quantity THEN RAISE EXCEPTION '%: there cannot be more broken than there are', v_is.name; END IF;
    IF NOT v_new AND NOT v_full AND NOT store_is_mine_today(v_was.created_by, v_was.created_at) AND (v_is.quantity <> v_was.quantity OR (v_was.price IS NOT NULL AND v_is.price IS DISTINCT FROM v_was.price) OR (v_was.got_on IS NOT NULL AND v_is.got_on IS DISTINCT FROM v_was.got_on)) THEN
      RAISE EXCEPTION 'How many there are, the price and the day can only be changed by someone with full control in Stores. What is broken or lost is written off' USING ERRCODE = '42501';
    END IF;

    BEGIN
      IF v_new THEN
        INSERT INTO store_assets SELECT v_is.*;
      ELSIF v_is IS DISTINCT FROM v_was THEN
        UPDATE store_assets SET asset_no = v_is.asset_no, name = v_is.name, asset_kind_id = v_is.asset_kind_id, room_id = v_is.room_id, quantity = v_is.quantity, condition = v_is.condition, broken = v_is.broken, missing = v_is.missing, price = v_is.price, got_on = v_is.got_on, source = v_is.source,
          from_whom = v_is.from_whom, paper_no = v_is.paper_no, serial = v_is.serial, holder = v_is.holder, note = v_is.note WHERE id = v_is.id;
      END IF;
    EXCEPTION WHEN unique_violation THEN
      RAISE EXCEPTION '%', format('The number %s is on %s already', v_is.asset_no, (SELECT CASE WHEN a.quantity = 0 THEN a.name || ', which was written off,' ELSE a.name END FROM store_assets a WHERE a.school_id = p_school_id AND lower(a.asset_no) = lower(v_is.asset_no)));
    END;
    IF v_new THEN
      INSERT INTO store_asset_events (school_id, asset_id, day, what, quantity, room, holder, condition, broken, created_by) VALUES (p_school_id, v_is.id, store_today(), 'in', v_is.quantity, store_room_name(v_is.room_id), v_is.holder, v_is.condition, v_is.broken, auth.uid());
    ELSE
      -- A number that was wrong was wrong in a check that is going on too.
      IF v_is.quantity < v_was.quantity THEN UPDATE store_asset_check_lines SET seen = least(seen, v_is.quantity), broken = least(broken, v_is.quantity) WHERE id = store_open_check_line(v_is.id) AND seen IS NOT NULL; END IF;
      IF (v_is.room_id, v_is.holder) IS DISTINCT FROM (v_was.room_id, v_was.holder) THEN
        INSERT INTO store_asset_events (school_id, asset_id, day, what, quantity, room, was_room, holder, was_holder, created_by) VALUES (p_school_id, v_is.id, store_today(), 'moved', v_is.quantity, store_room_name(v_is.room_id), store_room_name(v_was.room_id), v_is.holder, v_was.holder, auth.uid());
      END IF;
      IF v_is.missing < v_was.missing THEN INSERT INTO store_asset_events (school_id, asset_id, day, what, quantity, missing, created_by) VALUES (p_school_id, v_is.id, store_today(), 'found', v_was.missing - v_is.missing, v_is.missing, auth.uid()); END IF;
      IF (v_is.condition, v_is.broken) IS DISTINCT FROM (v_was.condition, v_was.broken) THEN INSERT INTO store_asset_events (school_id, asset_id, day, what, quantity, condition, broken, created_by) VALUES (p_school_id, v_is.id, store_today(), 'state', v_is.quantity, v_is.condition, v_is.broken, auth.uid()); END IF;
    END IF;
    v_done := v_done || jsonb_build_array(jsonb_build_object('id', v_is.id, 'asset_no', v_is.asset_no));
  END LOOP;
  RETURN v_done;
END;
$$;

-- Brings something to another room, or gives it to someone else. When it is only some of them, they get a line and a
-- number of their own.
--   p_new_id    the id of that line. Sent twice, it is moved once
--   p_quantity  how many. NULL: all of them
--   p_broken    how many of those are broken
CREATE OR REPLACE FUNCTION public.move_store_asset(p_school_id UUID, p_id UUID, p_new_id UUID, p_day DATE, p_quantity INT, p_broken INT, p_room TEXT, p_holder TEXT, p_note TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_asset store_assets;
  v_part  store_assets;
  v_room  UUID;
  v_n     INT;
  v_broke INT := COALESCE(p_broken, 0);
  v_line  store_asset_check_lines;
BEGIN
  PERFORM store_check(p_school_id, 'stores.edit');
  v_asset := store_take_asset(p_school_id, p_id);
  SELECT * INTO v_part FROM store_assets WHERE id = p_new_id;
  IF v_part.id IS NOT NULL THEN
    IF v_part.school_id <> p_school_id OR p_new_id = p_id THEN RAISE EXCEPTION 'This was not found' USING ERRCODE = '42501'; END IF;
    RETURN jsonb_build_object('id', v_part.id, 'asset_no', v_part.asset_no);
  END IF;
  IF v_asset.quantity = 0 THEN RAISE EXCEPTION '% was written off', v_asset.name USING HINT = 'changed'; END IF;
  IF p_day IS NULL OR p_day > store_today() OR p_day < store_today() - 400 THEN RAISE EXCEPTION 'Choose the day on which it was moved: today, or in the last year'; END IF;
  IF length(store_text(p_room)) > 60 OR length(store_text(p_holder)) > 80 OR length(store_text(p_note)) > 200 THEN RAISE EXCEPTION 'Keep what you write shorter'; END IF;
  v_n := COALESCE(p_quantity, v_asset.quantity);
  IF v_n < 1 OR v_n > v_asset.quantity THEN RAISE EXCEPTION 'There are only % of them', v_asset.quantity; END IF;
  v_room := store_room_of(p_school_id, store_text(p_room));
  IF (v_room, store_text(p_holder)) IS NOT DISTINCT FROM (v_asset.room_id, v_asset.holder) THEN
    IF v_n = v_asset.quantity THEN RETURN jsonb_build_object('id', v_asset.id, 'asset_no', v_asset.asset_no); END IF;
    RAISE EXCEPTION 'They are there already. Choose another room, or someone else who answers for them';
  END IF;

  IF v_n = v_asset.quantity THEN
    UPDATE store_assets SET room_id = v_room, holder = store_text(p_holder) WHERE id = p_id;
    INSERT INTO store_asset_events (school_id, asset_id, day, what, quantity, room, was_room, holder, was_holder, note, created_by) VALUES (p_school_id, p_id, p_day, 'moved', v_n, store_room_name(v_room), store_room_name(v_asset.room_id), store_text(p_holder), v_asset.holder, store_text(p_note), auth.uid());
    RETURN jsonb_build_object('id', v_asset.id, 'asset_no', v_asset.asset_no);
  END IF;
  IF p_new_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  IF v_n > v_asset.quantity - v_asset.missing THEN RAISE EXCEPTION '% of them are missing, so only % can be moved', v_asset.missing, v_asset.quantity - v_asset.missing; END IF;
  IF v_broke < 0 OR v_broke > least(v_n, v_asset.broken) THEN RAISE EXCEPTION 'Only % of them are broken', v_asset.broken; END IF;
  IF v_n - v_broke > v_asset.quantity - v_asset.missing - v_asset.broken THEN RAISE EXCEPTION 'Only % of them are whole. Say how many of those you move are broken', v_asset.quantity - v_asset.missing - v_asset.broken; END IF;
  v_part := v_asset;
  v_part.id := p_new_id;
  v_part.asset_no := (store_next_asset_nos(p_school_id, 1))[1];
  v_part.quantity := v_n; v_part.broken := v_broke; v_part.missing := 0; v_part.room_id := v_room; v_part.holder := store_text(p_holder); v_part.serial := NULL;
  INSERT INTO store_assets SELECT v_part.*; -- with the day and the name of who registered them, so that a part is no way to change how many there are
  UPDATE store_assets SET quantity = quantity - v_n, broken = broken - v_broke WHERE id = p_id;
  INSERT INTO store_asset_events (school_id, asset_id, day, what, quantity, room, was_room, holder, was_holder, broken, other_no, note, created_by) VALUES
    (p_school_id, p_id, p_day, 'parted', v_n, store_room_name(v_room), store_room_name(v_asset.room_id), v_part.holder, v_asset.holder, v_broke, v_part.asset_no, store_text(p_note), auth.uid()),
    (p_school_id, p_new_id, p_day, 'from', v_n, store_room_name(v_room), store_room_name(v_asset.room_id), v_part.holder, v_asset.holder, v_broke, v_asset.asset_no, store_text(p_note), auth.uid());
  -- In a check that is going on, those that are moved were seen where they were.
  SELECT * INTO v_line FROM store_asset_check_lines WHERE id = store_open_check_line(p_id);
  IF v_line.id IS NOT NULL THEN
    INSERT INTO store_asset_check_lines (school_id, asset_check_id, asset_id, day, seen, condition, broken, checked_by) VALUES (p_school_id, v_line.asset_check_id, p_new_id, v_line.day, least(v_line.seen, v_n), v_line.condition, least(v_line.broken, v_broke, v_line.seen), v_line.checked_by);
    UPDATE store_asset_check_lines SET seen = greatest(0, v_line.seen - v_n), broken = least(greatest(0, v_line.broken - v_broke), greatest(0, v_line.seen - v_n)) WHERE id = v_line.id AND seen IS NOT NULL;
  END IF;
  RETURN jsonb_build_object('id', p_new_id, 'asset_no', v_part.asset_no);
END;
$$;

-- Takes something off that was written down by mistake, as if it never was. Everything else is written off.
CREATE OR REPLACE FUNCTION public.remove_store_asset(p_school_id UUID, p_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_asset store_assets;
  v_no    TEXT;
BEGIN
  PERFORM store_check(p_school_id, 'stores.edit');
  SELECT * INTO v_asset FROM store_assets WHERE id = p_id AND school_id = p_school_id FOR UPDATE;
  IF v_asset.id IS NULL THEN RETURN; END IF; -- it is gone already
  IF NOT (store_has(p_school_id, 'stores.setup') OR store_is_mine_today(v_asset.created_by, v_asset.created_at)) THEN RAISE EXCEPTION 'Only someone with full control in Stores can do this. What is broken or lost is written off' USING ERRCODE = '42501'; END IF;
  SELECT w.off_no INTO v_no FROM store_write_off_lines l JOIN store_write_offs w ON w.id = l.write_off_id WHERE l.asset_id = p_id ORDER BY w.created_at LIMIT 1;
  IF v_no IS NOT NULL THEN RAISE EXCEPTION '% is on %, so it stays on record', v_asset.name, v_no; END IF;
  SELECT c.check_no INTO v_no FROM store_asset_check_lines l JOIN store_asset_checks c ON c.id = l.asset_check_id WHERE l.asset_id = p_id AND c.finished_at IS NOT NULL ORDER BY c.created_at LIMIT 1;
  IF v_no IS NOT NULL THEN RAISE EXCEPTION '% was there in the check %, so it stays on record. Write it off when it is gone', v_asset.name, v_no; END IF;
  SELECT e.other_no INTO v_no FROM store_asset_events e WHERE e.asset_id = p_id AND e.what IN ('parted', 'from') LIMIT 1;
  IF v_no IS NOT NULL THEN RAISE EXCEPTION '% was one line with %, so it stays on record. Write it off when it is gone', v_asset.name, v_no; END IF;
  DELETE FROM store_assets WHERE id = p_id;
END;
$$;

-- As in step 3, and with the rooms and the kinds of the register.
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
  IF COALESCE(p_what, '') NOT IN ('kind', 'place', 'taker', 'room', 'asset_kind') OR p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  IF v_name IS NULL THEN RAISE EXCEPTION 'Type a name'; END IF;
  IF length(v_name) > (CASE p_what WHEN 'place' THEN 60 WHEN 'room' THEN 60 ELSE 40 END) THEN RAISE EXCEPTION 'That name is too long'; END IF;
  IF p_what = 'kind' THEN
    IF EXISTS (SELECT 1 FROM store_kinds WHERE id = p_id AND school_id <> p_school_id) THEN RAISE EXCEPTION 'This was not found' USING ERRCODE = '42501'; END IF;
    INSERT INTO store_kinds (id, school_id, name) VALUES (p_id, p_school_id, v_name) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name;
  ELSIF p_what = 'taker' THEN
    IF EXISTS (SELECT 1 FROM store_takers WHERE id = p_id AND school_id <> p_school_id) THEN RAISE EXCEPTION 'This was not found' USING ERRCODE = '42501'; END IF;
    INSERT INTO store_takers (id, school_id, name) VALUES (p_id, p_school_id, v_name) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name;
  ELSIF p_what = 'room' THEN
    IF EXISTS (SELECT 1 FROM store_rooms WHERE id = p_id AND school_id <> p_school_id) THEN RAISE EXCEPTION 'This was not found' USING ERRCODE = '42501'; END IF;
    INSERT INTO store_rooms (id, school_id, name) VALUES (p_id, p_school_id, v_name) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name;
  ELSIF p_what = 'asset_kind' THEN
    IF EXISTS (SELECT 1 FROM store_asset_kinds WHERE id = p_id AND school_id <> p_school_id) THEN RAISE EXCEPTION 'This was not found' USING ERRCODE = '42501'; END IF;
    INSERT INTO store_asset_kinds (id, school_id, name) VALUES (p_id, p_school_id, v_name) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name;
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
  ELSIF p_what = 'room' THEN DELETE FROM store_rooms WHERE id = p_id AND school_id = p_school_id;
  ELSIF p_what = 'asset_kind' THEN DELETE FROM store_asset_kinds WHERE id = p_id AND school_id = p_school_id;
  END IF;
EXCEPTION WHEN foreign_key_violation THEN
  IF p_what = 'taker' THEN RAISE EXCEPTION 'Something was given to it already, so it stays'; END IF;
  IF p_what IN ('room', 'asset_kind') THEN RAISE EXCEPTION 'There is still something in it on the asset register, or there was. Give that another one first'; END IF;
  RAISE EXCEPTION 'There are still items in it. Give them another one first';
END;
$$;

-- =====================================================================
-- 5. What changes things: the yearly check
-- =====================================================================

-- Begins a check, of everything or of one room. The same id again gives the same check.
CREATE OR REPLACE FUNCTION public.start_store_asset_check(p_school_id UUID, p_id UUID, p_room TEXT, p_note TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_was    store_asset_checks;
  v_room   TEXT := store_text(p_room);
  v_assets UUID[];
  v_no     TEXT;
  r        RECORD;
BEGIN
  PERFORM store_check(p_school_id, 'stores.edit');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('store_asset_check' || p_school_id::text, 0)); -- so that two checks do not take the same thing
  SELECT * INTO v_was FROM store_asset_checks WHERE id = p_id;
  IF v_was.id IS NOT NULL THEN
    IF v_was.school_id <> p_school_id THEN RAISE EXCEPTION 'This check was not found' USING ERRCODE = '42501'; END IF;
    RETURN jsonb_build_object('id', v_was.id, 'check_no', v_was.check_no);
  END IF;
  IF length(store_text(p_note)) > 200 THEN RAISE EXCEPTION 'Keep what you write shorter'; END IF;
  SELECT array_agg(a.id) INTO v_assets FROM store_assets a LEFT JOIN store_rooms o ON o.id = a.room_id WHERE a.school_id = p_school_id AND a.quantity > 0 AND (v_room IS NULL OR lower(o.name) = lower(v_room));
  IF v_assets IS NULL THEN RAISE EXCEPTION 'There is nothing on the register there'; END IF;
  SELECT a.name, c.check_no INTO r FROM store_asset_check_lines l JOIN store_asset_checks c ON c.id = l.asset_check_id JOIN store_assets a ON a.id = l.asset_id
  WHERE l.asset_id = ANY (v_assets) AND c.finished_at IS NULL AND c.voided_at IS NULL ORDER BY lower(a.name) LIMIT 1;
  IF r.name IS NOT NULL THEN RAISE EXCEPTION '% is being checked already, in %. Finish that check first', r.name, r.check_no USING HINT = 'changed'; END IF;
  v_no := 'CHK-' || EXTRACT(YEAR FROM store_today())::int || '-' || lpad(public.next_fee_doc_no(p_school_id, 'CHK', EXTRACT(YEAR FROM store_today())::int)::text, 6, '0');
  INSERT INTO store_asset_checks (id, school_id, check_no, day, room, note, created_by) VALUES (p_id, p_school_id, v_no, store_today(), v_room, store_text(p_note), auth.uid());
  INSERT INTO store_asset_check_lines (school_id, asset_check_id, asset_id) SELECT p_school_id, p_id, x FROM unnest(v_assets) x;
  RETURN jsonb_build_object('id', p_id, 'check_no', v_no);
END;
$$;

-- Writes down what was found.
--   p_rows  [{ asset_id, found, condition, broken, note }]. found null: nobody looked after all
CREATE OR REPLACE FUNCTION public.save_store_asset_check(p_school_id UUID, p_id UUID, p_day DATE, p_rows JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
SET enable_seqscan = off -- a long first list: its plans are made while the register is still empty
AS $$
DECLARE
  v_rows  JSONB := CASE WHEN jsonb_typeof(p_rows) = 'array' THEN p_rows ELSE '[]' END;
  v_check store_asset_checks;
  v_line  store_asset_check_lines;
  v_asset store_assets;
  r       RECORD;
BEGIN
  PERFORM store_check(p_school_id, 'stores.edit');
  IF jsonb_array_length(v_rows) = 0 THEN RAISE EXCEPTION 'Type what you found'; END IF;
  IF jsonb_array_length(v_rows) > 500 THEN RAISE EXCEPTION 'That is more than 500 lines. Save them in parts'; END IF;
  v_check := store_take_asset_check(p_school_id, p_id);
  IF v_check.finished_at IS NOT NULL OR v_check.voided_at IS NOT NULL THEN RAISE EXCEPTION '% is closed. Open the page again', v_check.check_no USING HINT = 'changed'; END IF;
  IF p_day IS NULL OR p_day > store_today() OR p_day < store_today() - 60 THEN RAISE EXCEPTION 'Choose the day on which you looked: today, or in the last two months'; END IF;
  FOR r IN SELECT x.* FROM jsonb_to_recordset(v_rows) AS x(asset_id UUID, found NUMERIC, condition TEXT, broken NUMERIC, note TEXT) LOOP
    SELECT * INTO v_line FROM store_asset_check_lines WHERE asset_check_id = p_id AND asset_id = r.asset_id;
    IF v_line.id IS NULL THEN RAISE EXCEPTION 'Something is not in this check any more. Open the page again' USING HINT = 'changed'; END IF;
    SELECT * INTO v_asset FROM store_assets WHERE id = r.asset_id;
    IF r.found < 0 OR r.found > 100000 OR r.found <> trunc(r.found) THEN RAISE EXCEPTION 'Type how many of % there are, or 0', v_asset.name; END IF;
    IF NULLIF(r.condition, '') NOT IN ('good', 'fair', 'poor') THEN RAISE EXCEPTION 'Say how % is', v_asset.name; END IF;
    IF COALESCE(r.broken, 0) < 0 OR COALESCE(r.broken, 0) > COALESCE(r.found, 0) OR r.broken <> trunc(r.broken) THEN RAISE EXCEPTION '%: there cannot be more broken than you found', v_asset.name; END IF;
    IF length(store_text(r.note)) > 200 THEN RAISE EXCEPTION 'Keep what you write shorter'; END IF;
    UPDATE store_asset_check_lines SET seen = r.found, day = CASE WHEN r.found IS NOT NULL THEN p_day END, condition = CASE WHEN r.found > 0 THEN NULLIF(r.condition, '') END, broken = COALESCE(r.broken, 0), note = store_text(r.note), checked_by = CASE WHEN r.found IS NOT NULL THEN auth.uid() END WHERE id = v_line.id;
  END LOOP;
  RETURN (SELECT jsonb_build_object('lines', count(*), 'checked', count(seen)) FROM store_asset_check_lines WHERE asset_check_id = p_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.hand_in_store_asset_check(p_school_id UUID, p_id UUID, p_checked_with TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_check store_asset_checks;
BEGIN
  PERFORM store_check(p_school_id, 'stores.edit');
  v_check := store_take_asset_check(p_school_id, p_id);
  IF v_check.voided_at IS NOT NULL THEN RAISE EXCEPTION '% was taken back', v_check.check_no USING HINT = 'changed'; END IF;
  IF v_check.handed_at IS NOT NULL THEN RETURN; END IF;
  IF length(store_text(p_checked_with)) > 200 THEN RAISE EXCEPTION 'Keep what you write shorter'; END IF;
  IF NOT EXISTS (SELECT 1 FROM store_asset_check_lines WHERE asset_check_id = p_id AND seen IS NOT NULL) THEN RAISE EXCEPTION 'Nothing is checked yet'; END IF;
  UPDATE store_asset_checks SET handed_at = now(), handed_by = auth.uid(), checked_with = store_text(p_checked_with) WHERE id = p_id;
END;
$$;

-- The register takes over what was found. What nobody looked at stays as it is.
--   p_stamp  of get_store_asset_checks(): what the person looked at
CREATE OR REPLACE FUNCTION public.finish_store_asset_check(p_school_id UUID, p_id UUID, p_stamp TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_check store_asset_checks;
BEGIN
  PERFORM store_check(p_school_id, 'stores.setup');
  PERFORM 1 FROM store_assets WHERE id IN (SELECT asset_id FROM store_asset_check_lines WHERE asset_check_id = p_id AND school_id = p_school_id) ORDER BY id FOR UPDATE;
  v_check := store_take_asset_check(p_school_id, p_id);
  IF v_check.voided_at IS NOT NULL THEN RAISE EXCEPTION '% was taken back', v_check.check_no USING HINT = 'changed'; END IF;
  IF v_check.finished_at IS NOT NULL THEN RETURN; END IF;
  IF v_check.handed_at IS NULL THEN RAISE EXCEPTION 'The check is not handed in yet'; END IF;
  IF p_stamp IS DISTINCT FROM store_asset_check_stamp(p_id) THEN RAISE EXCEPTION 'Something changed since you looked. Look at it again' USING HINT = 'changed'; END IF;
  DELETE FROM store_asset_check_lines l USING store_assets a WHERE l.asset_check_id = p_id AND a.id = l.asset_id AND a.quantity = 0; -- written off in the meantime
  UPDATE store_asset_check_lines l SET room = store_room_name(a.room_id), holder = a.holder, quantity = a.quantity, was_condition = a.condition, was_broken = a.broken FROM store_assets a WHERE l.asset_check_id = p_id AND a.id = l.asset_id;
  UPDATE store_assets a SET quantity = greatest(a.quantity, l.seen), missing = greatest(0, a.quantity - l.seen), broken = l.broken, condition = COALESCE(l.condition, a.condition), checked_on = greatest(a.checked_on, l.day)
  FROM store_asset_check_lines l WHERE l.asset_check_id = p_id AND l.asset_id = a.id AND l.seen IS NOT NULL;
  INSERT INTO store_asset_events (school_id, asset_id, day, what, quantity, room, holder, condition, broken, missing, note, asset_check_id, created_by)
  SELECT p_school_id, l.asset_id, l.day, 'check', l.seen, l.room, l.holder, l.condition, l.broken, greatest(0, l.quantity - l.seen), l.note, p_id, auth.uid() FROM store_asset_check_lines l WHERE l.asset_check_id = p_id AND l.seen IS NOT NULL ORDER BY l.asset_id;
  UPDATE store_asset_checks SET finished_at = clock_timestamp(), finished_by = auth.uid(), day = COALESCE((SELECT max(l.day) FROM store_asset_check_lines l WHERE l.asset_check_id = p_id), day) WHERE id = p_id;
END;
$$;

-- Stops a check. One that is handed in takes full control: nobody drops a check because of what it shows. One that is
-- finished stays: what is wrong on the register is put right there.
CREATE OR REPLACE FUNCTION public.void_store_asset_check(p_school_id UUID, p_id UUID, p_reason TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_check store_asset_checks;
BEGIN
  PERFORM store_check(p_school_id, 'stores.edit');
  v_check := store_take_asset_check(p_school_id, p_id);
  IF v_check.voided_at IS NOT NULL THEN RETURN; END IF;
  IF v_check.finished_at IS NOT NULL THEN RAISE EXCEPTION '% is finished, so it stays. Put right what is wrong on the register itself', v_check.check_no; END IF;
  IF v_check.handed_at IS NOT NULL AND NOT store_has(p_school_id, 'stores.setup') THEN RAISE EXCEPTION 'The check is handed in. Only someone with full control in Stores can take it back' USING ERRCODE = '42501'; END IF;
  IF store_text(p_reason) IS NULL THEN RAISE EXCEPTION 'Say why it is taken back'; END IF;
  UPDATE store_asset_checks SET voided_at = now(), void_reason = left(store_text(p_reason), 300), voided_by = auth.uid() WHERE id = p_id;
END;
$$;

-- =====================================================================
-- 6. What changes things: what is written off. As in step 5, for the register too
-- =====================================================================

-- A line of p_lines is { item_id, quantity } or { asset_id, quantity }.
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
  v_asset store_assets;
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

  FOR r IN SELECT l.n, x.item_id, x.asset_id, round(x.quantity, 3) AS quantity FROM jsonb_array_elements(v_lines) WITH ORDINALITY AS l(line, n), jsonb_to_record(l.line) AS x(item_id UUID, asset_id UUID, quantity NUMERIC) ORDER BY l.n LOOP
    IF r.asset_id IS NOT NULL THEN
      SELECT * INTO v_asset FROM store_assets WHERE id = r.asset_id AND school_id = p_school_id;
      IF v_asset.id IS NULL THEN RAISE EXCEPTION 'One of the things was not found. Open the page again' USING HINT = 'changed'; END IF;
      IF r.quantity IS NULL OR r.quantity <= 0 OR r.quantity <> trunc(r.quantity) OR r.quantity >= 1e6 THEN RAISE EXCEPTION 'Type how many of % are written off', v_asset.name; END IF;
      IF v_why IN ('spoilt', 'expired') THEN RAISE EXCEPTION 'What is on the asset register is broken, lost, stolen or not needed any more'; END IF;
      IF v_asset.got_on > v_day THEN RAISE EXCEPTION '% only came on %', v_asset.name, to_char(v_asset.got_on, 'FMDD FMMonth YYYY'); END IF;
      INSERT INTO store_write_off_lines (school_id, write_off_id, place, asset_id, unit, quantity) VALUES (p_school_id, p_id, r.n, v_asset.id, 'piece', r.quantity);
      CONTINUE;
    END IF;
    SELECT * INTO v_item FROM store_items WHERE id = r.item_id AND school_id = p_school_id;
    IF v_item.id IS NULL THEN RAISE EXCEPTION 'One of the items was not found. Open the page again' USING HINT = 'changed'; END IF;
    IF r.quantity IS NULL OR r.quantity <= 0 OR r.quantity >= 1e9 THEN RAISE EXCEPTION 'Type how much % is written off', v_item.name; END IF;
    SELECT day INTO v_start FROM store_moves WHERE item_id = v_item.id AND kind = 'start';
    IF v_start IS NULL THEN RAISE EXCEPTION '% is not counted yet. Count it first', v_item.name; END IF;
    IF v_start > v_day THEN RAISE EXCEPTION '% was counted on %. What was gone before that day is not in that count', v_item.name, to_char(v_start, 'FMDD FMMonth YYYY'); END IF;
    INSERT INTO store_write_off_lines (school_id, write_off_id, place, item_id, unit, pack, pack_size, quantity) VALUES (p_school_id, p_id, r.n, v_item.id, v_item.unit, v_item.pack, v_item.pack_size, r.quantity);
  END LOOP;
  -- What is only asked for stays in the stock, but there has to be that much.
  FOR r IN SELECT l.item_id, sum(l.quantity) AS n FROM store_write_off_lines l WHERE l.write_off_id = p_id AND l.item_id IS NOT NULL GROUP BY l.item_id LOOP
    SELECT i.* INTO v_item FROM store_items i WHERE i.id = r.item_id;
    SELECT COALESCE(sum(m.quantity), 0) INTO v_left FROM store_moves m WHERE m.item_id = r.item_id;
    IF r.n > v_left THEN RAISE EXCEPTION 'There is only % % of %', store_figure(v_left), v_item.unit, v_item.name; END IF;
  END LOOP;
  FOR r IN SELECT a.name, a.asset_no, a.quantity, sum(l.quantity) AS n FROM store_write_off_lines l JOIN store_assets a ON a.id = l.asset_id WHERE l.write_off_id = p_id GROUP BY a.id LOOP
    IF r.n > r.quantity THEN RAISE EXCEPTION '%', CASE WHEN r.quantity = 0 THEN format('%s (%s) was written off already', r.name, r.asset_no) ELSE format('There are only %s of %s (%s)', r.quantity, r.name, r.asset_no) END; END IF;
  END LOOP;
  IF COALESCE(p_agree, false) THEN PERFORM store_take_off(v_off); END IF;
  RETURN jsonb_build_object('id', p_id, 'off_no', v_no, 'is_agreed', COALESCE(p_agree, false));
END;
$$;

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
  IF v_off.approved_at IS NOT NULL THEN PERFORM store_put_assets_back(v_off); END IF;
  UPDATE store_write_offs SET voided_at = now(), void_reason = left(store_text(p_reason), 300), voided_by = auth.uid() WHERE id = p_id;
END;
$$;

-- =====================================================================
-- 7. Who may call what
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
