-- Transport, step 1: how every day scholar comes to school and goes home, and the buses, routes
-- and crews of the school.
--
--   transport_routes  a route that a bus drives
--   transport_stops   its stops in order, with the times
--   transport_buses   a bus: plate, seats, route, papers
--   transport_crew    who drives a bus, and who looks after the children on it
--   transport_ways    how one learner comes and goes, from when until when. For who takes the bus
--                     also which one, and where they get on and off
--
-- The tables can only be read, and only by who sees all of Transport. Everything else goes through
-- the functions below, which look who asks: a bus assistant gets their own bus, and a driver gets
-- it without any names.
--
-- Nothing is lost. When a learner changes from one bus to another, the old line keeps its days: in a
-- later step the fares go by them.
--
-- The department is off for every school, until an administrator switches it on in Settings,
-- Modules. New schools can tick it when they register.
--
-- Safe to run again. Run it after 20270111100000. Run it again after 20261225130000 or
-- 20261226150000 were run again: they clear the usual levels of the new roles.

-- =====================================================================
-- 1. The department: who may do what
-- =====================================================================

INSERT INTO public.access_levels (department, level, abilities) VALUES
  -- own: the bus they are the crew of. see: every bus and learner. edit: ways to school and seats.
  -- setup: buses, routes and crews
  ('transport', 'none', '{}'),
  ('transport', 'own',  '{transport.own}'),
  ('transport', 'view', '{transport.own,transport.see}'),
  ('transport', 'work', '{transport.own,transport.see,transport.edit}'),
  ('transport', 'full', '{transport.own,transport.see,transport.edit,transport.setup}')
ON CONFLICT (department, level) DO NOTHING;

INSERT INTO public.role_levels (role, department, level)
SELECT r, d, CASE WHEN d <> 'transport' THEN 'none' WHEN r = 'transport_manager' THEN 'full' ELSE 'own' END
FROM unnest(ARRAY['transport_manager', 'bus_assistant', 'driver']) AS r
CROSS JOIN unnest(ARRAY['people', 'academics', 'finance', 'library', 'sports', 'transport']) AS d
ON CONFLICT DO NOTHING;
INSERT INTO public.role_levels (role, department, level)
SELECT r, 'transport', CASE r WHEN 'secretary' THEN 'work' ELSE 'none' END
FROM unnest(ARRAY['secretary', 'exams_officer', 'teacher', 'bursar', 'accountant', 'auditor', 'librarian', 'sports_head', 'coach']) AS r
ON CONFLICT DO NOTHING;

-- =====================================================================
-- 2. The tables
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.transport_routes (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  name       TEXT NOT NULL CHECK (name <> ''),
  note       TEXT,                                    -- which way it goes
  is_active  BOOLEAN NOT NULL DEFAULT true,           -- false: not driven now, but its past stays
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID
);
CREATE UNIQUE INDEX IF NOT EXISTS transport_routes_name ON public.transport_routes (school_id, lower(name)) WHERE is_active;

CREATE TABLE IF NOT EXISTS public.transport_stops (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  route_id   UUID NOT NULL REFERENCES transport_routes(id) ON DELETE CASCADE,
  name       TEXT NOT NULL CHECK (name <> ''),
  place      INT NOT NULL,                            -- 1 is the first in the morning, and so the last in the afternoon
  morning    TIME,                                    -- when the bus is there
  afternoon  TIME,
  latitude   NUMERIC(8, 5) CHECK (latitude BETWEEN -90 AND 90),
  longitude  NUMERIC(8, 5) CHECK (longitude BETWEEN -180 AND 180),
  is_active  BOOLEAN NOT NULL DEFAULT true,           -- false: taken off the route
  CHECK ((latitude IS NULL) = (longitude IS NULL))
);
CREATE INDEX IF NOT EXISTS transport_stops_route ON public.transport_stops (route_id, place);
CREATE INDEX IF NOT EXISTS transport_stops_school ON public.transport_stops (school_id);

CREATE TABLE IF NOT EXISTS public.transport_buses (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id        UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  name             TEXT NOT NULL CHECK (name <> ''),  -- 'Bus 1'
  plate            TEXT NOT NULL CHECK (plate <> ''), -- 'KDA 456X'
  seats            INT NOT NULL CHECK (seats BETWEEN 1 AND 120), -- for learners: not the crew
  route_id         UUID REFERENCES transport_routes(id),
  insurance_until  DATE,
  inspection_until DATE,
  is_active        BOOLEAN NOT NULL DEFAULT true,     -- false: sold or off the road for good
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by       UUID
);
CREATE UNIQUE INDEX IF NOT EXISTS transport_buses_name ON public.transport_buses (school_id, lower(name)) WHERE is_active;
CREATE UNIQUE INDEX IF NOT EXISTS transport_buses_plate ON public.transport_buses (school_id, plate) WHERE is_active;

CREATE TABLE IF NOT EXISTS public.transport_crew (
  staff_id      UUID PRIMARY KEY REFERENCES staff(id) ON DELETE CASCADE,
  school_id     UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  job           TEXT NOT NULL CHECK (job IN ('driver', 'assistant')),
  bus_id        UUID REFERENCES transport_buses(id),
  licence_no    TEXT,                                 -- of a driver
  licence_until DATE,
  badge_no      TEXT,                                 -- the PSV badge
  badge_until   DATE
);
-- One driver and one assistant on a bus.
CREATE UNIQUE INDEX IF NOT EXISTS transport_crew_bus ON public.transport_crew (bus_id, job) WHERE bus_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS transport_crew_school ON public.transport_crew (school_id);

CREATE TABLE IF NOT EXISTS public.transport_ways (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id     UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  student_id    UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  come_by       TEXT CHECK (come_by IN ('bus', 'walk', 'parent', 'van', 'matatu', 'boda', 'bicycle', 'other')),
  go_by         TEXT CHECK (go_by IN ('bus', 'walk', 'parent', 'van', 'matatu', 'boda', 'bicycle', 'other')),
  bus_id        UUID REFERENCES transport_buses(id),  -- NULL with 'bus': they are to get a seat, and have none yet
  on_stop_id    UUID REFERENCES transport_stops(id),  -- where they get on in the morning
  off_stop_id   UUID REFERENCES transport_stops(id),  -- where they get off in the afternoon
  collect_by    TEXT,                                 -- who may collect them
  collect_phone TEXT,
  note          TEXT,                                 -- 'With an older sister'
  from_day      DATE NOT NULL,
  to_day        DATE CHECK (to_day >= from_day),      -- NULL: this is how it is now
  ended_why     TEXT CHECK (ended_why IN ('changed', 'cleared', 'left', 'boards')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by    UUID,
  CHECK (come_by IS NOT NULL OR go_by IS NOT NULL),
  CHECK (bus_id IS NULL OR COALESCE(come_by = 'bus', false) OR COALESCE(go_by = 'bus', false)),
  CHECK (on_stop_id IS NULL OR (bus_id IS NOT NULL AND COALESCE(come_by = 'bus', false))),
  CHECK (off_stop_id IS NULL OR (bus_id IS NOT NULL AND COALESCE(go_by = 'bus', false))),
  CHECK ((to_day IS NULL) = (ended_why IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS transport_ways_now ON public.transport_ways (student_id) WHERE to_day IS NULL;
CREATE INDEX IF NOT EXISTS transport_ways_student ON public.transport_ways (student_id);
CREATE INDEX IF NOT EXISTS transport_ways_school ON public.transport_ways (school_id, to_day);
CREATE INDEX IF NOT EXISTS transport_ways_bus ON public.transport_ways (bus_id) WHERE to_day IS NULL;

-- Who may read them straight. The crew get theirs from the functions. Nobody has a rule to change them.
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['transport_routes', 'transport_stops', 'transport_buses', 'transport_crew', 'transport_ways'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_read', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (school_id IN (SELECT public.my_schools(''transport.see'')))', t || '_read', t);
  END LOOP;
END;
$$;

-- In the audit log: every change, with the names of the bus, the route and the stops as they were.
CREATE OR REPLACE FUNCTION public.transport_audit_row()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_old   JSONB := CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END;
  v_new   JSONB := CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END;
  v_row   JSONB := COALESCE(v_new, v_old);
BEGIN
  -- When a whole school is removed, there is no log left for this.
  IF v_old IS NOT DISTINCT FROM v_new OR NOT EXISTS (SELECT 1 FROM school_registrations WHERE id = (v_row ->> 'school_id')::uuid) THEN RETURN NULL; END IF;
  INSERT INTO fee_audit_logs (school_id, actor_id, action, entity, entity_id, before, after)
  VALUES ((v_row ->> 'school_id')::uuid, auth.uid(), lower(TG_OP), TG_TABLE_NAME, COALESCE(v_row ->> 'id', v_row ->> 'staff_id')::uuid,
    transport_named(TG_TABLE_NAME, v_old), transport_named(TG_TABLE_NAME, v_new));
  RETURN NULL;
END;
$$;

-- A line for the log: the ids of a bus, a route, a stop and a person as names.
CREATE OR REPLACE FUNCTION public.transport_named(p_table TEXT, p_row JSONB)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE WHEN p_row IS NULL THEN NULL ELSE (p_row - ARRAY['bus_id', 'route_id', 'on_stop_id', 'off_stop_id'])
    || CASE WHEN p_row ? 'bus_id' THEN jsonb_build_object('bus', (SELECT name FROM transport_buses WHERE id = (p_row ->> 'bus_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'route_id' THEN jsonb_build_object('route', (SELECT name FROM transport_routes WHERE id = (p_row ->> 'route_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'on_stop_id' THEN jsonb_build_object('on_stop', (SELECT name FROM transport_stops WHERE id = (p_row ->> 'on_stop_id')::uuid),
                                                             'off_stop', (SELECT name FROM transport_stops WHERE id = (p_row ->> 'off_stop_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_table = 'transport_crew' THEN jsonb_build_object('person', (SELECT full_name FROM staff WHERE id = (p_row ->> 'staff_id')::uuid)) ELSE '{}' END END
$$;

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['transport_routes', 'transport_stops', 'transport_buses', 'transport_crew', 'transport_ways'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', t || '_audit', t);
    EXECUTE format('CREATE TRIGGER %I AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.transport_audit_row()', t || '_audit', t);
  END LOOP;
END;
$$;

-- =====================================================================
-- 3. What the functions share. Nobody can call these from outside
-- =====================================================================

-- Today in Kenya. The clock of the server is three hours behind.
CREATE OR REPLACE FUNCTION public.transport_today()
RETURNS DATE LANGUAGE sql STABLE SET search_path = public
AS $$ SELECT (now() AT TIME ZONE 'Africa/Nairobi')::date $$;

-- What someone typed, without spaces around it or too many in it. Nothing typed: null.
CREATE OR REPLACE FUNCTION public.transport_text(p_text TEXT)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT NULLIF(btrim(regexp_replace(p_text, '\s+', ' ', 'g')), '') $$;

CREATE OR REPLACE FUNCTION public.transport_name(p_first TEXT, p_last TEXT)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT btrim(concat_ws(' ', p_first, p_last)) $$;

CREATE OR REPLACE FUNCTION public.transport_has(p_school_id UUID, p_ability TEXT)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.my_schools(p_ability) s WHERE s = p_school_id) $$;

CREATE OR REPLACE FUNCTION public.transport_check(p_school_id UUID, p_ability TEXT)
RETURNS VOID
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_school_id IS NULL OR NOT transport_has(p_school_id, p_ability) THEN
    RAISE EXCEPTION 'You may not do this in Transport of this school' USING ERRCODE = '42501';
  END IF;
END;
$$;

-- The bus that whoever asks is the crew of, and what they do on it. No row: none.
CREATE OR REPLACE FUNCTION public.transport_my_bus(p_school_id UUID)
RETURNS TABLE (bus_id UUID, job TEXT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
ROWS 1
AS $$
  SELECT c.bus_id, c.job
  FROM staff st JOIN transport_crew c ON c.staff_id = st.id AND c.school_id = st.school_id
  WHERE st.auth_user_id = auth.uid() AND st.school_id = p_school_id AND c.bus_id IS NOT NULL
    AND st.school_id IN (SELECT public.my_schools('transport.own'))
$$;

-- How many learners have a seat on a bus: { morning, afternoon }. A seat can be used by one in the
-- morning and by another in the afternoon.
CREATE OR REPLACE FUNCTION public.transport_riders(p_bus_id UUID)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object('morning', count(*) FILTER (WHERE w.come_by = 'bus'), 'afternoon', count(*) FILTER (WHERE w.go_by = 'bus'), 'learners', count(*))
  FROM transport_ways w WHERE w.bus_id = p_bus_id AND w.to_day IS NULL
$$;

-- Stops when more learners are on a bus than it has seats for.
CREATE OR REPLACE FUNCTION public.transport_check_seats(p_bus_id UUID)
RETURNS VOID
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_bus   transport_buses;
  v_count JSONB := transport_riders(p_bus_id);
  v_most  INT := greatest((v_count ->> 'morning')::int, (v_count ->> 'afternoon')::int);
BEGIN
  SELECT * INTO v_bus FROM transport_buses WHERE id = p_bus_id;
  IF v_most > v_bus.seats THEN
    RAISE EXCEPTION '%', format('%s has %s, and this would put %s learners on it in the %s', v_bus.name, CASE v_bus.seats WHEN 1 THEN '1 seat' ELSE v_bus.seats || ' seats' END, v_most,
      CASE WHEN (v_count ->> 'morning')::int = v_most THEN 'morning' ELSE 'afternoon' END);
  END IF;
END;
$$;

-- The stops of a route in their order, with how many get on and off there now.
CREATE OR REPLACE FUNCTION public.transport_stops_of(p_route_id UUID)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'place', t.place, 'morning', to_char(t.morning, 'HH24:MI'), 'afternoon', to_char(t.afternoon, 'HH24:MI'),
    'latitude', t.latitude, 'longitude', t.longitude,
    'on', (SELECT count(*) FROM transport_ways w WHERE w.on_stop_id = t.id AND w.to_day IS NULL),
    'off', (SELECT count(*) FROM transport_ways w WHERE w.off_stop_id = t.id AND w.to_day IS NULL)) ORDER BY t.place), '[]')
  FROM transport_stops t WHERE t.route_id = p_route_id AND t.is_active
$$;

-- A bus as the pages show it.
CREATE OR REPLACE FUNCTION public.transport_bus(p_bus_id UUID)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object('id', b.id, 'name', b.name, 'plate', b.plate, 'seats', b.seats, 'is_active', b.is_active,
      'route_id', b.route_id, 'route', r.name, 'insurance_until', b.insurance_until, 'inspection_until', b.inspection_until,
      'driver', (SELECT jsonb_build_object('id', st.id, 'name', st.full_name, 'phone', st.phone) FROM transport_crew c JOIN staff st ON st.id = c.staff_id WHERE c.bus_id = b.id AND c.job = 'driver'),
      'assistant', (SELECT jsonb_build_object('id', st.id, 'name', st.full_name, 'phone', st.phone) FROM transport_crew c JOIN staff st ON st.id = c.staff_id WHERE c.bus_id = b.id AND c.job = 'assistant'))
    || transport_riders(b.id)
  FROM transport_buses b LEFT JOIN transport_routes r ON r.id = b.route_id WHERE b.id = p_bus_id
$$;

-- When a learner leaves the school or becomes a boarder, how they came ends by itself, and the seat
-- is free. The front page of Transport says whose. Saving the learner never fails because of this.
CREATE OR REPLACE FUNCTION public.transport_learner_changed()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF COALESCE(NEW.status, 'Active') <> 'Active' OR NEW.boarding_status = 'boarder' THEN
    UPDATE transport_ways SET to_day = greatest(transport_today(), from_day), ended_why = CASE WHEN COALESCE(NEW.status, 'Active') <> 'Active' THEN 'left' ELSE 'boards' END
    WHERE student_id = NEW.id AND to_day IS NULL;
  END IF;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS transport_learner_changed ON public.students;
CREATE TRIGGER transport_learner_changed AFTER UPDATE OF status, boarding_status ON public.students
  FOR EACH ROW WHEN ((OLD.status, OLD.boarding_status) IS DISTINCT FROM (NEW.status, NEW.boarding_status))
  EXECUTE FUNCTION public.transport_learner_changed();

-- =====================================================================
-- 4. What the pages read
-- =====================================================================

-- The front page: how many come how, the buses, and what still has to be done.
CREATE OR REPLACE FUNCTION public.get_transport_overview(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today DATE := transport_today();
  v_soon  DATE := transport_today() + 30;
BEGIN
  PERFORM transport_check(p_school_id, 'transport.see');
  RETURN (
    WITH day AS (
      SELECT s.id, w.come_by, w.go_by, w.bus_id, w.on_stop_id, w.off_stop_id
      FROM students s LEFT JOIN transport_ways w ON w.student_id = s.id AND w.to_day IS NULL
      WHERE s.school_id = p_school_id AND COALESCE(s.status, 'Active') = 'Active' AND s.boarding_status = 'day'
    )
    SELECT jsonb_build_object(
      'day_scholars', count(*),
      'unknown', count(*) FILTER (WHERE come_by IS NULL OR go_by IS NULL),
      'on_bus', count(*) FILTER (WHERE bus_id IS NOT NULL),
      'no_seat', count(*) FILTER (WHERE bus_id IS NULL AND (come_by = 'bus' OR go_by = 'bus')),
      'no_stop', count(*) FILTER (WHERE bus_id IS NOT NULL AND ((come_by = 'bus' AND on_stop_id IS NULL) OR (go_by = 'bus' AND off_stop_id IS NULL))),
      'come', (SELECT COALESCE(jsonb_object_agg(x.come_by, x.n), '{}') FROM (SELECT come_by, count(*) AS n FROM day WHERE come_by IS NOT NULL GROUP BY come_by) x),
      'go', (SELECT COALESCE(jsonb_object_agg(x.go_by, x.n), '{}') FROM (SELECT go_by, count(*) AS n FROM day WHERE go_by IS NOT NULL GROUP BY go_by) x),
      'buses', (SELECT COALESCE(jsonb_agg(transport_bus(b.id) ORDER BY lower(b.name)), '[]') FROM transport_buses b WHERE b.school_id = p_school_id AND b.is_active),
      -- Seats that became free by themselves in the last two weeks.
      'ended', (SELECT COALESCE(jsonb_agg(jsonb_build_object('student_id', s.id, 'name', transport_name(s.first_name, s.last_name), 'level_id', s.level_id, 'stream', t.name, 'bus', b.name,
                  'why', w.ended_why, 'day', w.to_day) ORDER BY w.to_day DESC, lower(s.first_name)), '[]')
                FROM transport_ways w JOIN students s ON s.id = w.student_id JOIN transport_buses b ON b.id = w.bus_id LEFT JOIN streams t ON t.id = s.stream_id
                WHERE w.school_id = p_school_id AND w.ended_why IN ('left', 'boards') AND w.to_day > v_today - 14),
      -- Papers that have run out, or do within 30 days.
      'papers', (SELECT COALESCE(jsonb_agg(jsonb_build_object('kind', p.kind, 'whose', p.whose, 'until', p.until) ORDER BY p.until, p.whose), '[]') FROM (
          SELECT 'insurance' AS kind, b.name AS whose, b.insurance_until AS until FROM transport_buses b WHERE b.school_id = p_school_id AND b.is_active
          UNION ALL SELECT 'inspection', b.name, b.inspection_until FROM transport_buses b WHERE b.school_id = p_school_id AND b.is_active
          UNION ALL SELECT 'licence', st.full_name, c.licence_until FROM transport_crew c JOIN staff st ON st.id = c.staff_id WHERE c.school_id = p_school_id
          UNION ALL SELECT 'badge', st.full_name, c.badge_until FROM transport_crew c JOIN staff st ON st.id = c.staff_id WHERE c.school_id = p_school_id
        ) p WHERE p.until <= v_soon))
    FROM day
  );
END;
$$;

-- Every day scholar with how they come and go now.
CREATE OR REPLACE FUNCTION public.get_transport_ways(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM transport_check(p_school_id, 'transport.see');
  RETURN (
    SELECT COALESCE(jsonb_agg(jsonb_build_object('id', s.id, 'name', transport_name(s.first_name, s.last_name), 'adm_no', s.adm_no, 'level_id', s.level_id, 'stream_id', s.stream_id, 'stream', t.name,
      'come_by', w.come_by, 'go_by', w.go_by, 'bus_id', w.bus_id, 'on_stop_id', w.on_stop_id, 'off_stop_id', w.off_stop_id,
      'collect_by', w.collect_by, 'collect_phone', w.collect_phone, 'note', w.note, 'from_day', w.from_day) ORDER BY lower(transport_name(s.first_name, s.last_name)), s.adm_no), '[]')
    FROM students s
    LEFT JOIN streams t ON t.id = s.stream_id
    LEFT JOIN transport_ways w ON w.student_id = s.id AND w.to_day IS NULL
    WHERE s.school_id = p_school_id AND COALESCE(s.status, 'Active') = 'Active' AND s.boarding_status = 'day'
  );
END;
$$;

-- The buses, routes and crew, to look at and to choose from.
CREATE OR REPLACE FUNCTION public.get_transport_setup(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM transport_check(p_school_id, 'transport.see');
  RETURN jsonb_build_object(
    'buses', (SELECT COALESCE(jsonb_agg(transport_bus(b.id) ORDER BY b.is_active DESC, lower(b.name)), '[]') FROM transport_buses b WHERE b.school_id = p_school_id),
    'routes', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'note', r.note, 'is_active', r.is_active, 'stops', transport_stops_of(r.id),
                 'buses', (SELECT COALESCE(jsonb_agg(b.name ORDER BY lower(b.name)), '[]') FROM transport_buses b WHERE b.route_id = r.id AND b.is_active)) ORDER BY r.is_active DESC, lower(r.name)), '[]')
               FROM transport_routes r WHERE r.school_id = p_school_id),
    'crew', (SELECT COALESCE(jsonb_agg(jsonb_build_object('staff_id', c.staff_id, 'name', st.full_name, 'phone', st.phone, 'job', c.job, 'bus_id', c.bus_id, 'bus', b.name,
               'licence_no', c.licence_no, 'licence_until', c.licence_until, 'badge_no', c.badge_no, 'badge_until', c.badge_until, 'signs_in', st.auth_user_id IS NOT NULL,
               'can_open', transport_can_open(p_school_id, st.id)) ORDER BY lower(st.full_name)), '[]')
             FROM transport_crew c JOIN staff st ON st.id = c.staff_id LEFT JOIN transport_buses b ON b.id = c.bus_id WHERE c.school_id = p_school_id));
END;
$$;

-- Whether what someone may do here lets them open their own bus.
CREATE OR REPLACE FUNCTION public.transport_can_open(p_school_id UUID, p_staff_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM staff st CROSS JOIN LATERAL unnest(st.app_roles) AS r(role)
    WHERE st.id = p_staff_id AND st.auth_user_id IS NOT NULL AND (r.role = 'admin' OR 'transport.own' = ANY (COALESCE((
      SELECT a.abilities FROM access_levels a WHERE a.department = 'transport' AND a.level = COALESCE(
        (SELECT o.level FROM staff_levels o WHERE o.staff_id = st.id AND o.department = 'transport'),
        (SELECT l.level FROM role_levels l WHERE l.role = r.role AND l.department = 'transport' AND (l.school_id = p_school_id OR l.school_id IS NULL) ORDER BY l.school_id NULLS LAST LIMIT 1))), '{}'))))
$$;

-- The staff who are not in the crew yet, to choose from.
CREATE OR REPLACE FUNCTION public.get_transport_staff(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM transport_check(p_school_id, 'transport.setup');
  RETURN (
    SELECT COALESCE(jsonb_agg(jsonb_build_object('id', st.id, 'name', st.full_name, 'job', st.role) ORDER BY lower(st.full_name)), '[]')
    FROM staff st WHERE st.school_id = p_school_id AND NOT EXISTS (SELECT 1 FROM transport_crew c WHERE c.staff_id = st.id)
  );
END;
$$;

-- One bus: its stops, and who is on it. Whoever sees all of Transport may ask for any, the crew for
-- their own, with p_bus_id empty. A driver gets the numbers and no names. What a learner needs help
-- with is for who works in Transport and for the assistant of the bus.
CREATE OR REPLACE FUNCTION public.get_transport_bus(p_school_id UUID, p_bus_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sees BOOLEAN := transport_has(p_school_id, 'transport.see');
  v_own  RECORD;
  v_id   UUID := p_bus_id;
  v_names BOOLEAN;
  v_help BOOLEAN;
BEGIN
  PERFORM transport_check(p_school_id, 'transport.own');
  SELECT * INTO v_own FROM transport_my_bus(p_school_id);
  v_id := COALESCE(p_bus_id, v_own.bus_id);
  IF v_id IS NULL THEN RETURN NULL; END IF;
  IF NOT EXISTS (SELECT 1 FROM transport_buses WHERE id = v_id AND school_id = p_school_id) OR NOT (v_sees OR COALESCE(v_id = v_own.bus_id, false)) THEN
    RAISE EXCEPTION 'This is not your bus' USING ERRCODE = '42501';
  END IF;
  v_names := v_sees OR COALESCE(v_own.job = 'assistant', false);
  v_help := transport_has(p_school_id, 'transport.edit') OR COALESCE(v_own.bus_id = v_id AND v_own.job = 'assistant', false);
  RETURN transport_bus(v_id) || jsonb_build_object(
    'my_job', CASE WHEN v_own.bus_id = v_id THEN v_own.job END,
    'stops', (SELECT transport_stops_of(b.route_id) FROM transport_buses b WHERE b.id = v_id),
    'riders', CASE WHEN v_names THEN (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('id', s.id, 'name', transport_name(s.first_name, s.last_name), 'adm_no', s.adm_no, 'level_id', s.level_id, 'stream', t.name,
        'morning', COALESCE(w.come_by = 'bus', false), 'afternoon', COALESCE(w.go_by = 'bus', false), 'on_stop_id', w.on_stop_id, 'off_stop_id', w.off_stop_id,
        'come_by', w.come_by, 'go_by', w.go_by, 'collect_by', w.collect_by, 'collect_phone', w.collect_phone, 'note', w.note, 'needs', CASE WHEN v_help THEN transport_text(s.special_needs) END,
        'guardians', (SELECT COALESCE(jsonb_agg(jsonb_build_object('name', g.full_name, 'relationship', g.relationship, 'phone', g.phone) ORDER BY g.is_primary DESC NULLS LAST, g.full_name), '[]')
                      FROM student_guardians g WHERE g.student_id = s.id AND transport_text(g.phone) IS NOT NULL),
        'parent_phone', transport_text(s.parent_phone)) ORDER BY lower(transport_name(s.first_name, s.last_name)), s.adm_no), '[]')
      FROM transport_ways w JOIN students s ON s.id = w.student_id LEFT JOIN streams t ON t.id = s.stream_id
      WHERE w.bus_id = v_id AND w.to_day IS NULL) END);
END;
$$;

-- One learner: how they come and go now, and how it was before.
CREATE OR REPLACE FUNCTION public.get_transport_learner(p_school_id UUID, p_student_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM transport_check(p_school_id, 'transport.see');
  RETURN (
    SELECT jsonb_build_object('id', s.id, 'name', transport_name(s.first_name, s.last_name), 'adm_no', s.adm_no, 'level_id', s.level_id, 'stream', t.name,
      'is_day', s.boarding_status = 'day', 'is_active', COALESCE(s.status, 'Active') = 'Active',
      'ways', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', w.id, 'come_by', w.come_by, 'go_by', w.go_by, 'bus_id', w.bus_id, 'bus', b.name, 'on_stop_id', w.on_stop_id, 'on_stop', o.name, 'on_time', to_char(o.morning, 'HH24:MI'),
                 'off_stop_id', w.off_stop_id, 'off_stop', f.name, 'off_time', to_char(f.afternoon, 'HH24:MI'), 'collect_by', w.collect_by, 'collect_phone', w.collect_phone, 'note', w.note,
                 'from_day', w.from_day, 'to_day', w.to_day, 'why', w.ended_why) ORDER BY w.to_day DESC NULLS FIRST, w.from_day DESC, w.created_at DESC), '[]')
               FROM transport_ways w LEFT JOIN transport_buses b ON b.id = w.bus_id LEFT JOIN transport_stops o ON o.id = w.on_stop_id LEFT JOIN transport_stops f ON f.id = w.off_stop_id
               WHERE w.student_id = s.id),
      'assistant', (SELECT jsonb_build_object('name', st.full_name, 'phone', st.phone) FROM transport_ways w JOIN transport_crew c ON c.bus_id = w.bus_id AND c.job = 'assistant' JOIN staff st ON st.id = c.staff_id
                    WHERE w.student_id = s.id AND w.to_day IS NULL))
    FROM students s LEFT JOIN streams t ON t.id = s.stream_id WHERE s.id = p_student_id AND s.school_id = p_school_id
  );
END;
$$;

-- For the search window: day scholars by any part of their name or admission number.
CREATE OR REPLACE FUNCTION public.find_in_transport(p_school_id UUID, p_text TEXT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_words TEXT[] := regexp_split_to_array(lower(transport_text(p_text)), ' ');
BEGIN
  PERFORM transport_check(p_school_id, 'transport.see');
  IF length(transport_text(p_text)) IS NULL OR length(transport_text(p_text)) < 2 THEN RETURN '[]'; END IF;
  RETURN (
    SELECT COALESCE(jsonb_agg(x.one ORDER BY x.by_name), '[]') FROM (
      SELECT lower(transport_name(s.first_name, s.last_name)) AS by_name, jsonb_build_object('id', s.id, 'name', transport_name(s.first_name, s.last_name), 'adm_no', s.adm_no, 'level_id', s.level_id, 'stream', t.name,
        'come_by', w.come_by, 'go_by', w.go_by, 'bus', b.name) AS one
      FROM students s LEFT JOIN streams t ON t.id = s.stream_id
      LEFT JOIN transport_ways w ON w.student_id = s.id AND w.to_day IS NULL LEFT JOIN transport_buses b ON b.id = w.bus_id
      WHERE s.school_id = p_school_id AND COALESCE(s.status, 'Active') = 'Active' AND s.boarding_status = 'day'
        AND NOT EXISTS (SELECT 1 FROM unnest(v_words) AS word WHERE position(word IN lower(concat_ws(' ', s.first_name, s.last_name, s.adm_no))) = 0)
      ORDER BY 1 LIMIT 6
    ) x
  );
END;
$$;

-- =====================================================================
-- 5. What changes things
-- =====================================================================

-- How learners come and go, from today on: one, a whole class, or a list from Excel. The same again
-- changes nothing.
--   p_rows  [{ student_id, come_by, go_by, bus_id, on_stop_id, off_stop_id, collect_by, collect_phone, note }]
--           All that there is to know about each: what is left out is cleared. With both ways empty,
--           the learner is not on the list any more.
CREATE OR REPLACE FUNCTION public.save_transport_ways(p_school_id UUID, p_rows JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rows    JSONB := CASE WHEN jsonb_typeof(p_rows) = 'array' THEN p_rows ELSE '[]' END;
  v_today   DATE := transport_today();
  v_ways    TEXT[] := ARRAY['bus', 'walk', 'parent', 'van', 'matatu', 'boda', 'bicycle', 'other'];
  v_changed INT := 0;
  v_name    TEXT;
  v_bus     UUID;
  v_seated  UUID[] := '{}';
  v_now     transport_ways;
  r         RECORD;
BEGIN
  PERFORM transport_check(p_school_id, 'transport.edit');
  IF jsonb_array_length(v_rows) = 0 THEN RAISE EXCEPTION 'Choose at least one learner'; END IF;
  IF jsonb_array_length(v_rows) > 500 THEN RAISE EXCEPTION 'That is more than 500 learners. Save them in parts'; END IF;
  IF (SELECT count(DISTINCT x.student_id) < count(*) FROM jsonb_to_recordset(v_rows) AS x(student_id UUID)) THEN RAISE EXCEPTION 'One of the learners is there twice'; END IF;

  -- One at a time for each bus, so that two people cannot give away the last seat.
  FOR v_bus IN
    SELECT b.id FROM transport_buses b WHERE b.school_id = p_school_id AND b.id IN (SELECT x.bus_id FROM jsonb_to_recordset(v_rows) AS x(bus_id UUID)) ORDER BY b.id
  LOOP
    PERFORM 1 FROM transport_buses WHERE id = v_bus FOR UPDATE;
  END LOOP;

  FOR r IN
    SELECT x.student_id, NULLIF(x.come_by, '') AS come_by, NULLIF(x.go_by, '') AS go_by, x.bus_id, x.on_stop_id, x.off_stop_id,
      transport_text(x.collect_by) AS collect_by, transport_text(x.collect_phone) AS collect_phone, transport_text(x.note) AS note,
      s.id AS found, transport_name(s.first_name, s.last_name) AS name, COALESCE(s.status, 'Active') = 'Active' AS is_active, s.boarding_status = 'day' AS is_day,
      b.id AS bus_found, b.name AS bus_name, b.is_active AS bus_active, b.route_id
    FROM jsonb_to_recordset(v_rows) AS x(student_id UUID, come_by TEXT, go_by TEXT, bus_id UUID, on_stop_id UUID, off_stop_id UUID, collect_by TEXT, collect_phone TEXT, note TEXT)
    LEFT JOIN students s ON s.id = x.student_id AND s.school_id = p_school_id
    LEFT JOIN transport_buses b ON b.id = x.bus_id AND b.school_id = p_school_id
    ORDER BY x.student_id
  LOOP
    v_name := r.name;
    IF r.found IS NULL OR NOT r.is_active THEN RAISE EXCEPTION 'One of the learners was not found. Open the page again' USING HINT = 'changed'; END IF;
    IF NOT r.is_day THEN RAISE EXCEPTION '% is a boarder', v_name; END IF;
    IF NOT (COALESCE(r.come_by = ANY (v_ways), true) AND COALESCE(r.go_by = ANY (v_ways), true)) THEN RAISE EXCEPTION 'Choose how % comes and goes', v_name; END IF;
    IF length(r.note) > 200 OR length(r.collect_by) > 80 OR length(r.collect_phone) > 40 THEN RAISE EXCEPTION 'Keep what you write about % shorter', v_name; END IF;
    IF r.bus_id IS NOT NULL THEN
      IF r.bus_found IS NULL OR NOT r.bus_active THEN RAISE EXCEPTION 'The bus of % was not found. Open the page again', v_name USING HINT = 'changed'; END IF;
      IF NOT (COALESCE(r.come_by = 'bus', false) OR COALESCE(r.go_by = 'bus', false)) THEN RAISE EXCEPTION '% does not come or go by school bus', v_name; END IF;
    END IF;
    IF (r.on_stop_id IS NOT NULL AND NOT (r.bus_id IS NOT NULL AND COALESCE(r.come_by = 'bus', false))) OR (r.off_stop_id IS NOT NULL AND NOT (r.bus_id IS NOT NULL AND COALESCE(r.go_by = 'bus', false))) THEN
      RAISE EXCEPTION '% has a stop without a bus', v_name;
    END IF;
    IF EXISTS (SELECT 1 FROM unnest(ARRAY[r.on_stop_id, r.off_stop_id]) AS wanted WHERE wanted IS NOT NULL
               AND NOT EXISTS (SELECT 1 FROM transport_stops t WHERE t.id = wanted AND t.is_active AND t.route_id = r.route_id)) THEN
      RAISE EXCEPTION '% does not stop where % gets on or off. Choose the stop again', r.bus_name, v_name;
    END IF;

    SELECT * INTO v_now FROM transport_ways WHERE student_id = r.student_id AND to_day IS NULL FOR UPDATE;
    IF r.come_by IS NULL AND r.go_by IS NULL THEN
      IF v_now.id IS NOT NULL THEN
        UPDATE transport_ways SET to_day = greatest(v_today, from_day), ended_why = 'cleared' WHERE id = v_now.id;
        v_changed := v_changed + 1;
      END IF;
      CONTINUE;
    END IF;
    IF v_now.id IS NOT NULL AND (v_now.come_by, v_now.go_by, v_now.bus_id, v_now.on_stop_id, v_now.off_stop_id, v_now.collect_by, v_now.collect_phone, v_now.note)
        IS NOT DISTINCT FROM (r.come_by, r.go_by, r.bus_id, r.on_stop_id, r.off_stop_id, r.collect_by, r.collect_phone, r.note) THEN CONTINUE; END IF;
    v_changed := v_changed + 1;
    IF r.bus_id IS NOT NULL THEN v_seated := v_seated || r.bus_id; END IF;
    -- A new line only when the way itself changes, and not for what was put right on the same day.
    IF v_now.id IS NOT NULL AND (v_now.from_day >= v_today OR (v_now.come_by, v_now.go_by, v_now.bus_id, v_now.on_stop_id, v_now.off_stop_id) IS NOT DISTINCT FROM (r.come_by, r.go_by, r.bus_id, r.on_stop_id, r.off_stop_id)) THEN
      UPDATE transport_ways SET come_by = r.come_by, go_by = r.go_by, bus_id = r.bus_id, on_stop_id = r.on_stop_id, off_stop_id = r.off_stop_id,
        collect_by = r.collect_by, collect_phone = r.collect_phone, note = r.note WHERE id = v_now.id;
    ELSE
      IF v_now.id IS NOT NULL THEN UPDATE transport_ways SET to_day = v_today - 1, ended_why = 'changed' WHERE id = v_now.id; END IF;
      INSERT INTO transport_ways (school_id, student_id, come_by, go_by, bus_id, on_stop_id, off_stop_id, collect_by, collect_phone, note, from_day, created_by)
      VALUES (p_school_id, r.student_id, r.come_by, r.go_by, r.bus_id, r.on_stop_id, r.off_stop_id, r.collect_by, r.collect_phone, r.note, v_today, auth.uid());
    END IF;
  END LOOP;

  FOR v_bus IN SELECT DISTINCT u FROM unnest(v_seated) AS u LOOP
    PERFORM transport_check_seats(v_bus);
  END LOOP;
  RETURN jsonb_build_object('changed', v_changed);
END;
$$;

-- Adds a route, or changes it.
--   p_values  { name, note, is_active, stops: [{ id, name, morning, afternoon, latitude, longitude }] }
--             stops: all of them, in the order of the morning. One that is not there any more is
--             taken off the route, unless a learner gets on or off there
CREATE OR REPLACE FUNCTION public.save_transport_route(p_school_id UUID, p_id UUID, p_values JSONB)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name   TEXT := transport_text(p_values ->> 'name');
  v_note   TEXT := transport_text(p_values ->> 'note');
  v_active BOOLEAN := COALESCE((p_values ->> 'is_active')::boolean, true);
  v_stops  JSONB := CASE WHEN jsonb_typeof(p_values -> 'stops') = 'array' THEN p_values -> 'stops' ELSE '[]' END;
  v_used   TEXT;
  v_n      INT;
BEGIN
  PERFORM transport_check(p_school_id, 'transport.setup');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  IF EXISTS (SELECT 1 FROM transport_routes WHERE id = p_id AND school_id <> p_school_id) THEN RAISE EXCEPTION 'This route was not found' USING ERRCODE = '42501'; END IF;
  PERFORM 1 FROM transport_routes WHERE id = p_id FOR UPDATE;
  PERFORM 1 FROM transport_buses WHERE route_id = p_id ORDER BY id FOR UPDATE; -- nobody gets a seat while it changes
  IF v_name IS NULL THEN RAISE EXCEPTION 'The route needs a name, such as "Town and Kapsoya"'; END IF;
  IF length(v_name) > 60 OR length(v_note) > 300 THEN RAISE EXCEPTION 'A name of 60 letters at most, and a note of 300'; END IF;
  IF jsonb_array_length(v_stops) > 60 THEN RAISE EXCEPTION 'That is more than 60 stops'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_to_recordset(v_stops) AS x(id UUID, name TEXT) WHERE x.id IS NULL OR transport_text(x.name) IS NULL OR length(transport_text(x.name)) > 60) THEN
    RAISE EXCEPTION 'Every stop needs a name, of 60 letters at most';
  END IF;
  SELECT transport_text(min(x.name)) INTO v_used FROM jsonb_to_recordset(v_stops) AS x(name TEXT) GROUP BY lower(transport_text(x.name)) HAVING count(*) > 1 LIMIT 1;
  IF v_used IS NOT NULL THEN RAISE EXCEPTION 'The stop "%" is there twice', v_used; END IF;
  IF (SELECT count(DISTINCT x.id) < count(*) FROM jsonb_to_recordset(v_stops) AS x(id UUID)) OR EXISTS (SELECT 1 FROM transport_stops t WHERE t.id IN (SELECT x.id FROM jsonb_to_recordset(v_stops) AS x(id UUID)) AND t.route_id <> p_id) THEN
    RAISE EXCEPTION 'A stop belongs to one route. Open the page again';
  END IF;
  IF NOT v_active THEN
    SELECT string_agg(b.name, ', ' ORDER BY lower(b.name)) INTO v_used FROM transport_buses b WHERE b.route_id = p_id AND b.is_active;
    IF v_used IS NOT NULL THEN RAISE EXCEPTION '% still drives this route. Give it another one first', v_used; END IF;
  END IF;
  SELECT t.name, count(*) INTO v_used, v_n FROM transport_stops t JOIN transport_ways w ON w.to_day IS NULL AND t.id IN (w.on_stop_id, w.off_stop_id)
  WHERE t.route_id = p_id AND t.is_active AND t.id NOT IN (SELECT x.id FROM jsonb_to_recordset(v_stops) AS x(id UUID)) GROUP BY t.name ORDER BY t.name LIMIT 1;
  IF v_used IS NOT NULL THEN
    RAISE EXCEPTION '%', format('%s at %s. Give %s another stop first', CASE v_n WHEN 1 THEN '1 learner gets on or off' ELSE v_n || ' learners get on or off' END, v_used, CASE v_n WHEN 1 THEN 'that one' ELSE 'them' END);
  END IF;

  INSERT INTO transport_routes (id, school_id, name, note, is_active, created_by) VALUES (p_id, p_school_id, v_name, v_note, v_active, auth.uid())
  ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, note = EXCLUDED.note, is_active = EXCLUDED.is_active;
  DELETE FROM transport_stops t WHERE t.route_id = p_id AND t.id NOT IN (SELECT x.id FROM jsonb_to_recordset(v_stops) AS x(id UUID))
    AND NOT EXISTS (SELECT 1 FROM transport_ways w WHERE t.id IN (w.on_stop_id, w.off_stop_id));
  UPDATE transport_stops t SET is_active = false WHERE t.route_id = p_id AND t.is_active AND t.id NOT IN (SELECT x.id FROM jsonb_to_recordset(v_stops) AS x(id UUID));
  INSERT INTO transport_stops (id, school_id, route_id, name, place, morning, afternoon, latitude, longitude)
  SELECT (x.one ->> 'id')::uuid, p_school_id, p_id, transport_text(x.one ->> 'name'), x.place, NULLIF(x.one ->> 'morning', '')::time, NULLIF(x.one ->> 'afternoon', '')::time,
    round(NULLIF(x.one ->> 'latitude', '')::numeric, 5), round(NULLIF(x.one ->> 'longitude', '')::numeric, 5)
  FROM jsonb_array_elements(v_stops) WITH ORDINALITY AS x(one, place)
  ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, place = EXCLUDED.place, morning = EXCLUDED.morning, afternoon = EXCLUDED.afternoon,
    latitude = EXCLUDED.latitude, longitude = EXCLUDED.longitude, is_active = true;
  RETURN p_id;
EXCEPTION
  WHEN unique_violation THEN RAISE EXCEPTION 'There is a route called "%" already', v_name;
  WHEN check_violation THEN RAISE EXCEPTION 'The place of a stop is not right. Copy it from the map again';
END;
$$;

-- "kda456x" and "KDA 456 X" are the same bus: KDA 456X.
CREATE OR REPLACE FUNCTION public.transport_plate(p_text TEXT)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = public
AS $$
  SELECT CASE WHEN x.bare ~ '^K[A-Z]{2}[0-9]{3}[A-Z]?$' THEN left(x.bare, 3) || ' ' || substr(x.bare, 4) ELSE upper(transport_text(p_text)) END
  FROM (SELECT upper(regexp_replace(COALESCE(p_text, ''), '[^A-Za-z0-9]', '', 'g')) AS bare) x
$$;

-- Adds a bus, or changes it.
--   p_values  { name, plate, seats, route_id, insurance_until, inspection_until, is_active }
-- Gives { id, cleared }. cleared: how many learners lost their stop, because the bus has another
-- route now.
CREATE OR REPLACE FUNCTION public.save_transport_bus(p_school_id UUID, p_id UUID, p_values JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name    TEXT := transport_text(p_values ->> 'name');
  v_plate   TEXT := transport_plate(p_values ->> 'plate');
  v_seats   INT := NULLIF(p_values ->> 'seats', '')::int;
  v_route   UUID := NULLIF(p_values ->> 'route_id', '')::uuid;
  v_active  BOOLEAN := COALESCE((p_values ->> 'is_active')::boolean, true);
  v_cleared INT := 0;
  v_n       INT;
  v_rule    TEXT;
BEGIN
  PERFORM transport_check(p_school_id, 'transport.setup');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  IF EXISTS (SELECT 1 FROM transport_buses WHERE id = p_id AND school_id <> p_school_id) THEN RAISE EXCEPTION 'This bus was not found' USING ERRCODE = '42501'; END IF;
  PERFORM 1 FROM transport_buses WHERE id = p_id FOR UPDATE; -- nobody gets a seat while it changes
  IF v_name IS NULL THEN RAISE EXCEPTION 'The bus needs a name, such as "Bus 1"'; END IF;
  IF v_plate IS NULL THEN RAISE EXCEPTION 'Type the number plate'; END IF;
  IF length(v_name) > 40 OR length(v_plate) > 20 THEN RAISE EXCEPTION 'A name of 40 letters at most, and a number plate of 20'; END IF;
  IF v_seats IS NULL OR v_seats NOT BETWEEN 1 AND 120 THEN RAISE EXCEPTION 'Type how many learners can sit in it, from 1 to 120'; END IF;
  IF v_route IS NOT NULL AND NOT EXISTS (SELECT 1 FROM transport_routes WHERE id = v_route AND school_id = p_school_id AND is_active) THEN RAISE EXCEPTION 'This route was not found. Open the page again'; END IF;
  IF NOT v_active THEN
    SELECT count(*) INTO v_n FROM transport_ways WHERE bus_id = p_id AND to_day IS NULL;
    IF v_n > 0 THEN RAISE EXCEPTION '%', format('%s still %s a seat on it. Give %s another bus first', CASE v_n WHEN 1 THEN '1 learner' ELSE v_n || ' learners' END, CASE v_n WHEN 1 THEN 'has' ELSE 'have' END, CASE v_n WHEN 1 THEN 'that one' ELSE 'them' END); END IF;
    UPDATE transport_crew SET bus_id = NULL WHERE bus_id = p_id;
  END IF;
  INSERT INTO transport_buses (id, school_id, name, plate, seats, route_id, insurance_until, inspection_until, is_active, created_by)
  VALUES (p_id, p_school_id, v_name, v_plate, v_seats, v_route, NULLIF(p_values ->> 'insurance_until', '')::date, NULLIF(p_values ->> 'inspection_until', '')::date, v_active, auth.uid())
  ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, plate = EXCLUDED.plate, seats = EXCLUDED.seats, route_id = EXCLUDED.route_id,
    insurance_until = EXCLUDED.insurance_until, inspection_until = EXCLUDED.inspection_until, is_active = EXCLUDED.is_active;
  PERFORM transport_check_seats(p_id);
  UPDATE transport_ways w SET on_stop_id = NULL, off_stop_id = NULL
  WHERE w.bus_id = p_id AND w.to_day IS NULL AND EXISTS (SELECT 1 FROM transport_stops t WHERE t.id IN (w.on_stop_id, w.off_stop_id) AND t.route_id IS DISTINCT FROM v_route);
  GET DIAGNOSTICS v_cleared = ROW_COUNT;
  RETURN jsonb_build_object('id', p_id, 'cleared', v_cleared);
EXCEPTION WHEN unique_violation THEN
  GET STACKED DIAGNOSTICS v_rule = CONSTRAINT_NAME;
  IF v_rule = 'transport_buses_plate' THEN RAISE EXCEPTION 'There is a bus with the number plate % already', v_plate; END IF;
  RAISE EXCEPTION 'There is a bus called "%" already', v_name;
END;
$$;

-- Puts someone of the staff in the crew, or changes what they do.
--   p_values  { job, bus_id, licence_no, licence_until, badge_no, badge_until }. NULL: out of the crew
-- Gives { freed }: who had that place on the bus until now, or null. That person is without a bus.
CREATE OR REPLACE FUNCTION public.save_transport_crew(p_school_id UUID, p_staff_id UUID, p_values JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_job   TEXT := p_values ->> 'job';
  v_bus   UUID := NULLIF(p_values ->> 'bus_id', '')::uuid;
  v_freed TEXT;
BEGIN
  PERFORM transport_check(p_school_id, 'transport.setup');
  PERFORM 1 FROM staff WHERE id = p_staff_id AND school_id = p_school_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'This person is not on the staff list any more' USING ERRCODE = '42501'; END IF;
  IF p_values IS NULL OR jsonb_typeof(p_values) = 'null' THEN
    DELETE FROM transport_crew WHERE staff_id = p_staff_id;
    RETURN jsonb_build_object('freed', NULL);
  END IF;
  IF COALESCE(v_job, '') NOT IN ('driver', 'assistant') THEN RAISE EXCEPTION 'Choose whether they drive or look after the learners'; END IF;
  IF v_bus IS NOT NULL THEN
    PERFORM 1 FROM transport_buses WHERE id = v_bus AND school_id = p_school_id AND is_active FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'This bus was not found. Open the page again'; END IF;
    UPDATE transport_crew c SET bus_id = NULL FROM staff st WHERE st.id = c.staff_id AND c.bus_id = v_bus AND c.job = v_job AND c.staff_id <> p_staff_id RETURNING st.full_name INTO v_freed;
  END IF;
  IF length(p_values ->> 'licence_no') > 40 OR length(p_values ->> 'badge_no') > 40 THEN RAISE EXCEPTION 'A number of 40 letters at most'; END IF;
  INSERT INTO transport_crew (staff_id, school_id, job, bus_id, licence_no, licence_until, badge_no, badge_until)
  VALUES (p_staff_id, p_school_id, v_job, v_bus, CASE v_job WHEN 'driver' THEN transport_text(p_values ->> 'licence_no') END, CASE v_job WHEN 'driver' THEN NULLIF(p_values ->> 'licence_until', '')::date END,
    transport_text(p_values ->> 'badge_no'), NULLIF(p_values ->> 'badge_until', '')::date)
  ON CONFLICT (staff_id) DO UPDATE SET job = EXCLUDED.job, bus_id = EXCLUDED.bus_id, licence_no = EXCLUDED.licence_no, licence_until = EXCLUDED.licence_until, badge_no = EXCLUDED.badge_no, badge_until = EXCLUDED.badge_until;
  RETURN jsonb_build_object('freed', v_freed);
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
    -- The names that begin with transport_ are parts of the others.
    IF f.proname NOT LIKE 'transport\_%' THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f.name); END IF;
  END LOOP;
END;
$$;

NOTIFY pgrst, 'reload schema';
