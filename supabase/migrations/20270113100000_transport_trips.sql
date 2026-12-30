-- Transport, step 2: the trips of the buses. The bus app records them (apps/bus), and the office
-- sees them.
--
--   transport_settings       where the school is, and when its day begins and ends
--   school_terms             the first and last day of each term. For every module
--   transport_trips          one bus, one day, morning or afternoon
--   transport_trip_learners  who was to be on it, and how it went for each
--   transport_trip_events    each time someone got on or off. Nobody can change or delete one
--   transport_trip_points    where the bus was
--   transport_absences       who does not come, told beforehand
--   transport_alerts         what the office has to look at
--
-- A phone sends what it recorded with sync_transport_trip(), as often as it likes: what has arrived
-- already is not saved twice. How it stands with a learner is always worked out from the events, and
-- never sent by the phone: it is the latest one that was not undone. apps/bus/lib/trip/logic.dart
-- follows the same rule without signal.
--
-- A trip is there from the moment that the crew start it. Who is to be on a trip that has not begun
-- is worked out from the seats and the absences.
--
-- Safe to run again. Run it after 20270112100000. After running 20270110100000 again, run this one
-- again too: it lets the crew see the photos of the learners on their bus.

-- =====================================================================
-- 1. The tables
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.transport_settings (
  school_id UUID PRIMARY KEY REFERENCES school_registrations(id) ON DELETE CASCADE,
  latitude  NUMERIC(8, 5) CHECK (latitude BETWEEN -90 AND 90),   -- the gate of the school
  longitude NUMERIC(8, 5) CHECK (longitude BETWEEN -180 AND 180),
  arrive_at TIME,                                                -- when the buses are to be at school
  leave_at  TIME,                                                -- when they leave for home
  CHECK ((latitude IS NULL) = (longitude IS NULL))
);

CREATE TABLE IF NOT EXISTS public.school_terms (
  school_id UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  year      INT NOT NULL CHECK (year BETWEEN 2000 AND 2100),
  term      INT NOT NULL CHECK (term BETWEEN 1 AND 3),
  starts_on DATE NOT NULL,
  ends_on   DATE NOT NULL,
  PRIMARY KEY (school_id, year, term),
  CHECK (ends_on > starts_on)
);

CREATE TABLE IF NOT EXISTS public.transport_trips (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  bus_id     UUID NOT NULL REFERENCES transport_buses(id),
  route_id   UUID REFERENCES transport_routes(id),
  day        DATE NOT NULL,
  half       TEXT NOT NULL CHECK (half IN ('morning', 'afternoon')),
  state      TEXT NOT NULL DEFAULT 'active' CHECK (state IN ('active', 'completed', 'alert')), -- alert: it ended with a learner marked on board
  started_at TIMESTAMPTZ NOT NULL,
  started_by UUID,
  ended_at   TIMESTAMPTZ CHECK (ended_at >= started_at),
  headcount  INT CHECK (headcount >= 0),                         -- typed by the assistant at school
  walked_at  TIMESTAMPTZ,                                        -- the walk to the back of the empty bus
  heard_at     TIMESTAMPTZ,                                      -- when a phone last sent something, by our clock
  next_stop_id UUID,                                             -- where the bus goes next, as the phone said then. NULL: the school, or the end
  eta_minutes  INT,                                              -- how long that takes
  UNIQUE (bus_id, day, half)
);
CREATE INDEX IF NOT EXISTS transport_trips_day ON public.transport_trips (school_id, day);

CREATE TABLE IF NOT EXISTS public.transport_trip_learners (
  trip_id    UUID NOT NULL REFERENCES transport_trips(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  stop_id    UUID REFERENCES transport_stops(id),                -- where they were to get on or off
  state      TEXT NOT NULL DEFAULT 'expected' CHECK (state IN ('expected', 'onBoard', 'dropped', 'absent')),
  PRIMARY KEY (trip_id, student_id)
);
CREATE INDEX IF NOT EXISTS transport_trip_learners_student ON public.transport_trip_learners (student_id);

CREATE TABLE IF NOT EXISTS public.transport_trip_events (
  id          UUID PRIMARY KEY,                                  -- made on the phone
  school_id   UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  trip_id     UUID NOT NULL REFERENCES transport_trips(id) ON DELETE CASCADE,
  student_id  UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL CHECK (kind IN ('boarded', 'alighted', 'markedAbsent', 'undo')),
  method      TEXT NOT NULL CHECK (method IN ('photoTap', 'bulk', 'manual')),
  latitude    DOUBLE PRECISION,
  longitude   DOUBLE PRECISION,
  stop_id     UUID,                                              -- the stop that the bus was at. NULL: the school
  happened_at TIMESTAMPTZ NOT NULL,                              -- by the clock of the phone
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  recorded_by UUID,
  undoes      UUID REFERENCES transport_trip_events(id) ON DELETE CASCADE,
  seq         INT NOT NULL CHECK (seq >= 0),                     -- the order within the trip: clocks can jump
  CHECK ((kind = 'undo') = (undoes IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS transport_trip_events_trip ON public.transport_trip_events (trip_id, student_id);
CREATE INDEX IF NOT EXISTS transport_trip_events_student ON public.transport_trip_events (student_id);
CREATE INDEX IF NOT EXISTS transport_trip_events_undoes ON public.transport_trip_events (undoes) WHERE undoes IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.transport_trip_points (
  trip_id   UUID NOT NULL REFERENCES transport_trips(id) ON DELETE CASCADE,
  at        TIMESTAMPTZ NOT NULL,
  school_id UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  latitude  DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  speed     REAL,                                                -- metres a second
  heading   REAL,
  accuracy  REAL,
  PRIMARY KEY (trip_id, at)
);

CREATE TABLE IF NOT EXISTS public.transport_absences (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  day        DATE NOT NULL,
  morning    BOOLEAN NOT NULL,
  afternoon  BOOLEAN NOT NULL,
  reason     TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID,
  told_by    TEXT,                                               -- the parent who said it in the parent portal. NULL: the office
  UNIQUE (student_id, day),
  CHECK (morning OR afternoon)
);
CREATE INDEX IF NOT EXISTS transport_absences_day ON public.transport_absences (school_id, day);

CREATE TABLE IF NOT EXISTS public.transport_alerts (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL,                                      -- 'emergency', 'left_on_bus', 'wrong_place', 'not_marked'
  is_urgent  BOOLEAN NOT NULL,                                   -- red: closing it needs a note
  trip_id    UUID REFERENCES transport_trips(id) ON DELETE CASCADE,
  bus_id     UUID REFERENCES transport_buses(id),
  student_id UUID REFERENCES students(id) ON DELETE CASCADE,
  message    TEXT NOT NULL,
  latitude   DOUBLE PRECISION,
  longitude  DOUBLE PRECISION,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at  TIMESTAMPTZ,
  closed_by  UUID,                                               -- NULL: it closed by itself
  note       TEXT                                                -- what was done about it
);
CREATE INDEX IF NOT EXISTS transport_alerts_open ON public.transport_alerts (school_id) WHERE closed_at IS NULL;
CREATE INDEX IF NOT EXISTS transport_alerts_trip ON public.transport_alerts (trip_id);

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['transport_settings', 'school_terms', 'transport_trips', 'transport_trip_learners', 'transport_trip_events', 'transport_trip_points', 'transport_absences', 'transport_alerts'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_read', t);
    -- The dates of the terms are for everyone who works at the school.
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (school_id IN (SELECT public.my_schools(%L)))', t || '_read', t, CASE t WHEN 'school_terms' THEN 'member' ELSE 'transport.see' END);
  END LOOP;
END;
$$;

-- As in 20270112100000, for tables without an id of their own too.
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
  IF v_old IS NOT DISTINCT FROM v_new OR NOT EXISTS (SELECT 1 FROM school_registrations WHERE id = (v_row ->> 'school_id')::uuid) THEN RETURN NULL; END IF;
  INSERT INTO fee_audit_logs (school_id, actor_id, action, entity, entity_id, before, after)
  VALUES ((v_row ->> 'school_id')::uuid, auth.uid(), lower(TG_OP), TG_TABLE_NAME, COALESCE(v_row ->> 'id', v_row ->> 'staff_id', v_row ->> 'school_id')::uuid,
    transport_named(TG_TABLE_NAME, v_old), transport_named(TG_TABLE_NAME, v_new));
  RETURN NULL;
END;
$$;
DO $$
DECLARE
  t TEXT;
BEGIN
  -- Not the trips: their events cannot be changed, and say themselves who recorded them.
  FOREACH t IN ARRAY ARRAY['transport_settings', 'school_terms', 'transport_absences'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', t || '_audit', t);
    EXECUTE format('CREATE TRIGGER %I AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.transport_audit_row()', t || '_audit', t);
  END LOOP;
  -- A warning comes by itself, and may close by itself. Only what a person did about it is recorded.
  DROP TRIGGER IF EXISTS transport_alerts_audit ON public.transport_alerts;
  CREATE TRIGGER transport_alerts_audit AFTER UPDATE ON public.transport_alerts FOR EACH ROW WHEN (NEW.closed_by IS NOT NULL) EXECUTE FUNCTION public.transport_audit_row();
END;
$$;

-- =====================================================================
-- 2. What the functions share
-- =====================================================================

-- Metres between two places. Null when one of them is not known: STRICT, because least(1, NULL) is 1.
CREATE OR REPLACE FUNCTION public.transport_metres(p_lat1 DOUBLE PRECISION, p_lng1 DOUBLE PRECISION, p_lat2 DOUBLE PRECISION, p_lng2 DOUBLE PRECISION)
RETURNS DOUBLE PRECISION LANGUAGE sql IMMUTABLE STRICT SET search_path = public
AS $$
  SELECT 2 * 6371000 * asin(least(1, sqrt(sin(radians(p_lat2 - p_lat1) / 2) ^ 2 + cos(radians(p_lat1)) * cos(radians(p_lat2)) * sin(radians(p_lng2 - p_lng1) / 2) ^ 2)))
$$;

-- 'g8' -> 'Grade 8', for the bus app: it does not know the codes.
CREATE OR REPLACE FUNCTION public.transport_class(p_level TEXT)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT CASE WHEN p_level ~ '^pp\d+$' THEN upper(p_level) WHEN p_level ~ '^g\d+$' THEN 'Grade ' || substr(p_level, 2) WHEN p_level ~ '^f\d+$' THEN 'Form ' || substr(p_level, 2) ELSE p_level END $$;

-- Whether the school is open on a day: a weekday within a term. When the terms of that year are not
-- known, every weekday.
CREATE OR REPLACE FUNCTION public.transport_is_school_day(p_school_id UUID, p_day DATE)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT extract(isodow FROM p_day) < 6 AND (NOT EXISTS (SELECT 1 FROM school_terms WHERE school_id = p_school_id AND year = extract(year FROM p_day))
    OR EXISTS (SELECT 1 FROM school_terms WHERE school_id = p_school_id AND p_day BETWEEN starts_on AND ends_on))
$$;

-- Who has a seat on a bus for one half of a day, where they get on or off, and who told beforehand
-- that they do not come.
CREATE OR REPLACE FUNCTION public.transport_roster(p_bus_id UUID, p_day DATE, p_half TEXT)
RETURNS TABLE (student_id UUID, stop_id UUID, is_absent BOOLEAN)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT DISTINCT ON (w.student_id) w.student_id, CASE p_half WHEN 'morning' THEN w.on_stop_id ELSE w.off_stop_id END,
    EXISTS (SELECT 1 FROM transport_absences a WHERE a.student_id = w.student_id AND a.day = p_day AND CASE p_half WHEN 'morning' THEN a.morning ELSE a.afternoon END)
  FROM transport_ways w
  WHERE w.bus_id = p_bus_id AND CASE p_half WHEN 'morning' THEN w.come_by ELSE w.go_by END = 'bus'
    -- Now, or for a day that has been: as it was then.
    AND CASE WHEN p_day >= transport_today() THEN w.to_day IS NULL ELSE w.from_day <= p_day AND (w.to_day IS NULL OR w.to_day >= p_day) END
  ORDER BY w.student_id, w.from_day DESC
$$;

-- How it stands with every learner of a trip, worked out from the events.
CREATE OR REPLACE FUNCTION public.transport_work_out(p_trip_id UUID)
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  WITH latest AS (
    SELECT DISTINCT ON (e.student_id) e.student_id, e.kind
    FROM transport_trip_events e
    WHERE e.trip_id = p_trip_id AND e.kind <> 'undo' AND NOT EXISTS (SELECT 1 FROM transport_trip_events u WHERE u.undoes = e.id)
    ORDER BY e.student_id, e.seq DESC, e.happened_at DESC, e.id DESC
  ), wanted AS (
    SELECT l.student_id, CASE x.kind WHEN 'boarded' THEN 'onBoard' WHEN 'alighted' THEN 'dropped' WHEN 'markedAbsent' THEN 'absent'
      ELSE CASE WHEN EXISTS (SELECT 1 FROM transport_absences a WHERE a.student_id = l.student_id AND a.day = t.day AND CASE t.half WHEN 'morning' THEN a.morning ELSE a.afternoon END) THEN 'absent' ELSE 'expected' END END AS state
    FROM transport_trip_learners l JOIN transport_trips t ON t.id = l.trip_id LEFT JOIN latest x ON x.student_id = l.student_id
    WHERE l.trip_id = p_trip_id
  )
  UPDATE transport_trip_learners l SET state = w.state FROM wanted w WHERE l.trip_id = p_trip_id AND l.student_id = w.student_id AND l.state <> w.state
$$;

-- Where someone who got off should have: the school in the morning, their stop in the afternoon. And
-- how far from it that was, and whether that is somewhere else. Without a stop there is no name.
CREATE OR REPLACE FUNCTION public.transport_off_at(p_event transport_trip_events)
RETURNS TABLE (name TEXT, metres DOUBLE PRECISION, is_elsewhere BOOLEAN)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT x.name, x.metres, COALESCE(x.name IS NOT NULL AND CASE WHEN x.metres IS NULL THEN x.is_other ELSE x.metres > 300 END, false)
  FROM (
    SELECT CASE o.half WHEN 'morning' THEN 'the school' ELSE t.name END AS name,
      CASE o.half WHEN 'morning' THEN transport_metres(p_event.latitude, p_event.longitude, s.latitude, s.longitude) ELSE transport_metres(p_event.latitude, p_event.longitude, t.latitude, t.longitude) END AS metres,
      CASE o.half WHEN 'morning' THEN p_event.stop_id IS NOT NULL ELSE p_event.stop_id IS DISTINCT FROM t.id END AS is_other
    FROM transport_trips o LEFT JOIN transport_trip_learners l ON l.trip_id = o.id AND l.student_id = p_event.student_id
    LEFT JOIN transport_stops t ON t.id = l.stop_id LEFT JOIN transport_settings s ON s.school_id = o.school_id
    WHERE o.id = p_event.trip_id
  ) x
$$;

-- =====================================================================
-- 3. What the bus app asks for and sends
-- =====================================================================

-- What whoever signs in is on a bus: one line for each school. Nothing: they are no crew.
CREATE OR REPLACE FUNCTION public.get_transport_jobs()
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object('staff_id', st.id, 'name', st.full_name, 'job', c.job, 'school_id', s.id, 'school', s.school_name) ORDER BY lower(s.school_name)), '[]')
  FROM staff st JOIN transport_crew c ON c.staff_id = st.id AND c.school_id = st.school_id JOIN school_registrations s ON s.id = st.school_id
  WHERE st.auth_user_id = auth.uid() AND st.school_id IN (SELECT public.my_schools('transport.own'))
$$;

-- Everything that a phone needs to do a whole day without signal. A driver gets numbers, and nothing
-- about any learner.
CREATE OR REPLACE FUNCTION public.get_transport_crew_day(p_staff_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_me    RECORD;
  v_bus   transport_buses;
  v_today DATE := transport_today();
  v_names BOOLEAN;
BEGIN
  SELECT st.full_name, c.job, c.bus_id, c.school_id INTO v_me FROM staff st JOIN transport_crew c ON c.staff_id = st.id AND c.school_id = st.school_id
  WHERE st.id = p_staff_id AND st.auth_user_id = auth.uid() AND st.school_id IN (SELECT public.my_schools('transport.own'));
  IF NOT FOUND THEN RAISE EXCEPTION 'You are not in the crew of a bus' USING ERRCODE = '42501'; END IF;
  v_names := v_me.job = 'assistant';
  SELECT * INTO v_bus FROM transport_buses WHERE id = v_me.bus_id AND is_active;

  RETURN jsonb_build_object(
    'date', v_today,
    'staff', jsonb_build_object('name', v_me.full_name, 'role', v_me.job),
    'school', (SELECT jsonb_build_object('name', s.school_name, 'phone', s.phone, 'latitude', x.latitude, 'longitude', x.longitude, 'morningStart', to_char(x.arrive_at, 'HH24:MI'), 'afternoonStart', to_char(x.leave_at, 'HH24:MI'))
               FROM school_registrations s LEFT JOIN transport_settings x ON x.school_id = s.id WHERE s.id = v_me.school_id),
    'bus', CASE WHEN v_bus.id IS NOT NULL THEN jsonb_build_object('id', v_bus.id, 'nickname', v_bus.name, 'plate', v_bus.plate) END,
    'route', (SELECT jsonb_build_object('name', r.name, 'stops', (
        SELECT COALESCE(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'latitude', t.latitude, 'longitude', t.longitude, 'order', t.place, 'morning', to_char(t.morning, 'HH24:MI'), 'afternoon', to_char(t.afternoon, 'HH24:MI'), 'radius', 150) ORDER BY t.place), '[]')
        FROM transport_stops t WHERE t.route_id = r.id AND t.is_active)) FROM transport_routes r WHERE r.id = v_bus.route_id),
    -- The two of today, whether they have begun or not, and any that was never ended.
    'trips', CASE WHEN v_bus.id IS NULL THEN '[]' ELSE (
      SELECT jsonb_agg(jsonb_build_object('type', d.half, 'date', d.day, 'status', COALESCE(t.state, 'scheduled'), 'startedAt', t.started_at, 'endedAt', t.ended_at, 'startedByMe', COALESCE(t.started_by = auth.uid(), false),
          'headcount', t.headcount, 'emptyBusCheckAt', t.walked_at,
          'counts', jsonb_build_object('expected', c.expected, 'absent', c.absent, 'onBoard', c.on_board),
          'students', CASE WHEN v_names THEN c.learners END,
          'events', CASE WHEN v_names THEN (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', e.id, 'studentId', e.student_id, 'type', e.kind, 'method', e.method, 'latitude', e.latitude, 'longitude', e.longitude, 'stopId', e.stop_id, 'deviceTime', e.happened_at, 'seq', e.seq, 'undoes', e.undoes) ORDER BY e.seq), '[]') FROM transport_trip_events e WHERE e.trip_id = t.id) END)
        ORDER BY d.day, d.half DESC)
      FROM (
        SELECT v_today AS day, h AS half FROM unnest(ARRAY['morning', 'afternoon']) AS h
        UNION SELECT o.day, o.half FROM transport_trips o WHERE o.bus_id = v_bus.id AND o.state = 'active' AND o.day >= v_today - 7
      ) d
      LEFT JOIN transport_trips t ON t.bus_id = v_bus.id AND t.day = d.day AND t.half = d.half
      CROSS JOIN LATERAL (
        SELECT count(*) FILTER (WHERE q.state <> 'absent') AS expected, count(*) FILTER (WHERE q.state = 'absent') AS absent, count(*) FILTER (WHERE q.state = 'onBoard') AS on_board,
          COALESCE(jsonb_agg(jsonb_build_object('id', q.student_id, 'reportedAbsent', q.told)), '[]') AS learners
        FROM (
          SELECT l.student_id, l.state, EXISTS (SELECT 1 FROM transport_absences a WHERE a.student_id = l.student_id AND a.day = d.day AND CASE d.half WHEN 'morning' THEN a.morning ELSE a.afternoon END) AS told
          FROM transport_trip_learners l WHERE l.trip_id = t.id
          UNION ALL
          SELECT r.student_id, CASE WHEN r.is_absent THEN 'absent' ELSE 'expected' END, r.is_absent FROM transport_roster(v_bus.id, d.day, d.half) r WHERE t.id IS NULL
        ) q
      ) c) END,
    'students', CASE WHEN v_names THEN (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('id', s.id, 'name', transport_name(s.first_name, s.last_name), 'className', transport_class(s.level_id), 'stream', t.name, 'photo', NULLIF(s.photo_path, ''),
        'pickupStopId', w.on_stop_id, 'dropoffStopId', w.off_stop_id, 'specialNeeds', transport_text(s.special_needs), 'note', w.note, 'collectBy', w.collect_by, 'collectPhone', w.collect_phone,
        'contacts', (SELECT COALESCE(jsonb_agg(jsonb_build_object('name', COALESCE(transport_text(g.full_name), 'Parent'), 'phone', g.phone, 'relationship', g.relationship) ORDER BY g.is_primary DESC NULLS LAST, g.full_name), '[]') FROM student_guardians g WHERE g.student_id = s.id AND transport_text(g.phone) IS NOT NULL))
        ORDER BY lower(transport_name(s.first_name, s.last_name))), '[]')
      -- Those with a seat now, and those who were on a trip that is still open.
      FROM students s LEFT JOIN streams t ON t.id = s.stream_id LEFT JOIN transport_ways w ON w.student_id = s.id AND w.to_day IS NULL AND w.bus_id = v_bus.id
      WHERE s.school_id = v_me.school_id AND (w.id IS NOT NULL OR s.id IN (SELECT l.student_id FROM transport_trip_learners l JOIN transport_trips o ON o.id = l.trip_id WHERE o.bus_id = v_bus.id AND o.state = 'active' AND o.day >= v_today - 7))) END);
END;
$$;

-- Takes what a phone has recorded of one trip. It may come in parts, twice, or days later.
--   p_data  { busId, type, date, startedAt, events[], points[], emergencies[], headcount, emptyBusCheckAt, endedAt }
-- Gives { status, onBoard, endedAt, rejected[] }. rejected: events that can never be saved, so that
-- the phone does not send them for ever.
-- What the phone acts on: 42501 not theirs, 22023 not to be understood, SR005 the bus has no route,
-- SR006 nobody walked to the back of the bus.
CREATE OR REPLACE FUNCTION public.sync_transport_trip(p_data JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_half   TEXT := p_data ->> 'type';
  v_day    DATE := (p_data ->> 'date')::date;
  v_events JSONB := COALESCE(NULLIF(p_data -> 'events', 'null'), '[]');
  v_points JSONB := COALESCE(NULLIF(p_data -> 'points', 'null'), '[]');
  v_calls  JSONB := COALESCE(NULLIF(p_data -> 'emergencies', 'null'), '[]');
  v_ends   BOOLEAN := p_data ->> 'endedAt' IS NOT NULL;
  v_bus    transport_buses;
  v_me     RECORD;
  v_trip   transport_trips;
  v_new    UUID[];
  v_reject JSONB;
  v_on     INT;
  v_open   INT;
  v_names  TEXT;
BEGIN
  SELECT * INTO v_bus FROM transport_buses WHERE id = (p_data ->> 'busId')::uuid;
  SELECT st.full_name, c.job, c.bus_id INTO v_me FROM staff st JOIN transport_crew c ON c.staff_id = st.id AND c.school_id = st.school_id
  WHERE st.auth_user_id = auth.uid() AND st.school_id = v_bus.school_id AND st.school_id IN (SELECT public.my_schools('transport.own'));
  IF NOT FOUND THEN RAISE EXCEPTION 'You are not in the crew of this bus' USING ERRCODE = '42501'; END IF;
  IF COALESCE(v_half, '') NOT IN ('morning', 'afternoon') OR v_day IS NULL OR v_day NOT BETWEEN transport_today() - 30 AND transport_today() + 1
     OR jsonb_array_length(v_events) > 500 OR jsonb_array_length(v_points) > 1000 OR jsonb_array_length(v_calls) > 20 THEN
    RAISE EXCEPTION 'This is no trip' USING ERRCODE = '22023';
  END IF;

  -- One at a time for each bus: both phones of a crew may send in the same moment.
  PERFORM 1 FROM transport_buses WHERE id = v_bus.id FOR UPDATE;
  SELECT * INTO v_trip FROM transport_trips WHERE bus_id = v_bus.id AND day = v_day AND half = v_half;
  -- Who works on another bus now may still send a trip that they started.
  IF v_me.bus_id IS DISTINCT FROM v_bus.id AND v_trip.started_by IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'You are not in the crew of this bus' USING ERRCODE = '42501'; END IF;
  IF v_me.job = 'driver' AND jsonb_array_length(v_events) > 0 THEN RAISE EXCEPTION 'A driver does not record learners' USING ERRCODE = '42501'; END IF;

  IF v_trip.id IS NULL THEN
    IF v_bus.route_id IS NULL THEN RAISE EXCEPTION 'The bus has no route' USING ERRCODE = 'SR005'; END IF;
    IF p_data ->> 'startedAt' IS NULL THEN RAISE EXCEPTION 'The trip has not begun' USING ERRCODE = '22023'; END IF;
    INSERT INTO transport_trips (school_id, bus_id, route_id, day, half, started_at, started_by)
    VALUES (v_bus.school_id, v_bus.id, v_bus.route_id, v_day, v_half, least((p_data ->> 'startedAt')::timestamptz, now()), auth.uid()) RETURNING * INTO v_trip;
    INSERT INTO transport_trip_learners (trip_id, student_id, school_id, stop_id, state)
    SELECT v_trip.id, r.student_id, v_trip.school_id, r.stop_id, CASE WHEN r.is_absent THEN 'absent' ELSE 'expected' END FROM transport_roster(v_bus.id, v_day, v_half) r;
  END IF;

  -- A learner who was moved to another bus since the phone last had signal still counts on this one.
  INSERT INTO transport_trip_learners (trip_id, student_id, school_id)
  SELECT DISTINCT v_trip.id, s.id, v_trip.school_id FROM jsonb_array_elements(v_events) e JOIN students s ON s.id = (e ->> 'studentId')::uuid AND s.school_id = v_trip.school_id
  ON CONFLICT DO NOTHING;
  WITH incoming AS (
    SELECT * FROM jsonb_to_recordset(v_events) AS e(id UUID, "studentId" UUID, type TEXT, method TEXT, latitude DOUBLE PRECISION, longitude DOUBLE PRECISION, "stopId" UUID, "deviceTime" TIMESTAMPTZ, seq INT, undoes UUID)
  ), saved AS (
    INSERT INTO transport_trip_events (id, school_id, trip_id, student_id, kind, method, latitude, longitude, stop_id, happened_at, recorded_by, undoes, seq)
    SELECT i.id, v_trip.school_id, v_trip.id, i."studentId", i.type, i.method, i.latitude, i.longitude, i."stopId", i."deviceTime", auth.uid(), i.undoes, i.seq
    FROM incoming i
    WHERE EXISTS (SELECT 1 FROM transport_trip_learners l WHERE l.trip_id = v_trip.id AND l.student_id = i."studentId")
      AND (i.type <> 'undo'
        OR EXISTS (SELECT 1 FROM transport_trip_events o WHERE o.id = i.undoes AND o.trip_id = v_trip.id AND o.student_id = i."studentId" AND o.kind <> 'undo')
        OR EXISTS (SELECT 1 FROM incoming o WHERE o.id = i.undoes AND o."studentId" = i."studentId" AND o.type <> 'undo'))
    ON CONFLICT (id) DO NOTHING RETURNING id
  )
  SELECT COALESCE(array_agg(id), '{}') INTO v_new FROM saved;
  SELECT COALESCE(jsonb_agg(e ->> 'id'), '[]') INTO v_reject FROM jsonb_array_elements(v_events) e
  WHERE NOT EXISTS (SELECT 1 FROM transport_trip_events x WHERE x.id = (e ->> 'id')::uuid AND x.trip_id = v_trip.id);

  -- Someone who got off far from where they should: the assistant said yes to it, and the office is told.
  INSERT INTO transport_alerts (school_id, kind, is_urgent, trip_id, bus_id, student_id, message, latitude, longitude, created_at)
  SELECT v_trip.school_id, 'wrong_place', false, v_trip.id, v_bus.id, s.id,
    transport_name(s.first_name, s.last_name) || CASE WHEN place.metres IS NULL THEN format(' got off %s somewhere else than at %s', v_bus.name, place.name)
      ELSE format(' got off %s about %s m from %s', v_bus.name, round(place.metres::numeric, -1), place.name) END,
    e.latitude, e.longitude, least(e.happened_at, now())
  FROM transport_trip_events e
  JOIN students s ON s.id = e.student_id
  CROSS JOIN LATERAL transport_off_at(e) place
  WHERE e.id = ANY (v_new) AND e.kind = 'alighted' AND place.is_elsewhere
    AND NOT EXISTS (SELECT 1 FROM transport_trip_events u WHERE u.undoes = e.id);

  INSERT INTO transport_alerts (id, school_id, kind, is_urgent, trip_id, bus_id, message, latitude, longitude, created_at)
  SELECT x.id, v_trip.school_id, 'emergency', true, v_trip.id, v_bus.id, format('Emergency on %s, sent by %s', v_bus.name, v_me.full_name), x.latitude, x.longitude, least(COALESCE(x.at, now()), now())
  FROM jsonb_to_recordset(v_calls) AS x(id UUID, latitude DOUBLE PRECISION, longitude DOUBLE PRECISION, at TIMESTAMPTZ)
  ON CONFLICT (id) DO NOTHING;

  IF v_ends AND v_trip.ended_at IS NULL THEN
    IF v_me.job = 'driver' AND v_trip.started_by IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'The bus assistant ends this trip' USING ERRCODE = '42501'; END IF;
    IF COALESCE(p_data ->> 'emptyBusCheckAt', v_trip.walked_at::text) IS NULL THEN RAISE EXCEPTION 'Nobody has walked to the back of the bus' USING ERRCODE = 'SR006'; END IF;
  END IF;
  UPDATE transport_trips SET headcount = COALESCE((p_data ->> 'headcount')::int, headcount), walked_at = COALESCE(walked_at, (p_data ->> 'emptyBusCheckAt')::timestamptz),
    ended_at = CASE WHEN ended_at IS NULL AND v_ends THEN greatest(least((p_data ->> 'endedAt')::timestamptz, now()), started_at) ELSE ended_at END
  WHERE id = v_trip.id RETURNING * INTO v_trip;

  -- Where the bus was, up to the end of the trip and no further.
  INSERT INTO transport_trip_points (trip_id, at, school_id, latitude, longitude, speed, heading, accuracy)
  SELECT v_trip.id, x.at, v_trip.school_id, x.latitude, x.longitude, x.speed, x.heading, x.accuracy
  FROM jsonb_to_recordset(v_points) AS x(latitude DOUBLE PRECISION, longitude DOUBLE PRECISION, speed REAL, heading REAL, accuracy REAL, at TIMESTAMPTZ)
  WHERE v_trip.ended_at IS NULL OR x.at <= v_trip.ended_at
  ON CONFLICT DO NOTHING;

  PERFORM transport_work_out(v_trip.id);
  SELECT count(*) FILTER (WHERE state = 'onBoard'), count(*) FILTER (WHERE state = 'expected') INTO v_on, v_open FROM transport_trip_learners WHERE trip_id = v_trip.id;

  -- A trip is only done when nobody is left on board, in whatever order things arrive.
  IF v_trip.ended_at IS NOT NULL THEN
    UPDATE transport_trips SET state = CASE v_on WHEN 0 THEN 'completed' ELSE 'alert' END WHERE id = v_trip.id RETURNING * INTO v_trip;
    IF v_on > 0 AND NOT EXISTS (SELECT 1 FROM transport_alerts WHERE trip_id = v_trip.id AND kind = 'left_on_bus' AND closed_at IS NULL) THEN
      INSERT INTO transport_alerts (school_id, kind, is_urgent, trip_id, bus_id, message)
      VALUES (v_trip.school_id, 'left_on_bus', true, v_trip.id, v_bus.id, format('%s ended its trip with %s still marked on board', v_bus.name, CASE v_on WHEN 1 THEN '1 learner' ELSE v_on || ' learners' END));
    END IF;
    IF v_open = 0 THEN
      UPDATE transport_alerts SET closed_at = now() WHERE trip_id = v_trip.id AND kind = 'not_marked' AND closed_at IS NULL;
    ELSIF v_me.job = 'assistant' AND NOT EXISTS (SELECT 1 FROM transport_alerts WHERE trip_id = v_trip.id AND kind = 'not_marked') THEN
      SELECT string_agg(q.name, ', ') || CASE WHEN v_open > 5 THEN format(' and %s more', v_open - 5) ELSE '' END INTO v_names
      FROM (SELECT transport_name(s.first_name, s.last_name) AS name FROM transport_trip_learners l JOIN students s ON s.id = l.student_id WHERE l.trip_id = v_trip.id AND l.state = 'expected' ORDER BY 1 LIMIT 5) q;
      INSERT INTO transport_alerts (school_id, kind, is_urgent, trip_id, bus_id, message)
      VALUES (v_trip.school_id, 'not_marked', false, v_trip.id, v_bus.id, format('Nobody marked %s on the %s trip of %s', v_names, v_half, v_bus.name));
    END IF;
  END IF;
  -- Last of all: 20270114100000 looks at the trip when this changes.
  UPDATE transport_trips SET heard_at = now(), next_stop_id = (SELECT id FROM transport_stops WHERE id = (p_data ->> 'nextStopId')::uuid AND route_id = v_trip.route_id),
    eta_minutes = CASE WHEN (p_data ->> 'etaMinutes')::int BETWEEN 0 AND 600 THEN (p_data ->> 'etaMinutes')::int END WHERE id = v_trip.id;
  RETURN jsonb_build_object('status', v_trip.state, 'onBoard', v_on, 'endedAt', v_trip.ended_at, 'rejected', v_reject);
END;
$$;

-- The photos of the learners on their bus are for its assistant, and those of every rider for the
-- office. Otherwise as in 20270110100000.
CREATE OR REPLACE FUNCTION public.my_photos()
RETURNS SETOF TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT s.photo_path FROM students s
  WHERE s.photo_path <> ''
    AND (s.school_id IN (SELECT public.my_schools('people.see', 'academics.see', 'finance.see', 'sports.see', 'transport.see'))
      OR s.id IN (SELECT public.learners_in_my_classes())
      OR s.id IN (SELECT m.student_id FROM sport_squad_members m
                  WHERE m.left_on IS NULL AND m.squad_id IN (SELECT public.sport_my_squads()))
      OR s.id IN (SELECT e.student_id FROM sport_entries e JOIN sport_fixtures f ON f.id = e.fixture_id
                  WHERE f.squad_id IN (SELECT public.sport_my_squads()))
      OR s.id IN (SELECT w.student_id FROM staff st JOIN transport_crew c ON c.staff_id = st.id AND c.school_id = st.school_id JOIN transport_ways w ON w.bus_id = c.bus_id AND w.to_day IS NULL
                  WHERE st.auth_user_id = auth.uid() AND c.job = 'assistant' AND st.school_id IN (SELECT public.my_schools('transport.own'))))
$$;
REVOKE ALL ON FUNCTION public.my_photos() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_photos() TO authenticated;

-- =====================================================================
-- 4. What the office reads
-- =====================================================================

-- One half of the day of a bus, in numbers.
CREATE OR REPLACE FUNCTION public.transport_half(p_bus_id UUID, p_day DATE, p_half TEXT)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object('trip_id', t.id, 'state', COALESCE(t.state, 'none'), 'started_at', t.started_at, 'ended_at', t.ended_at, 'headcount', t.headcount,
    'crew', (SELECT st.full_name FROM staff st JOIN transport_buses b ON b.id = p_bus_id AND b.school_id = st.school_id WHERE st.auth_user_id = t.started_by),
    'first_at', (SELECT to_char(min(CASE p_half WHEN 'morning' THEN s.morning ELSE s.afternoon END), 'HH24:MI') FROM transport_stops s JOIN transport_buses b ON b.route_id = s.route_id WHERE b.id = p_bus_id AND s.is_active),
    'all', q.n, 'expected', q.expected, 'on_board', q.on_board, 'dropped', q.dropped, 'absent', q.absent)
  FROM (SELECT 1) one LEFT JOIN transport_trips t ON t.bus_id = p_bus_id AND t.day = p_day AND t.half = p_half
  CROSS JOIN LATERAL (
    SELECT count(*) AS n, count(*) FILTER (WHERE r.state = 'expected') AS expected, count(*) FILTER (WHERE r.state = 'onBoard') AS on_board, count(*) FILTER (WHERE r.state = 'dropped') AS dropped, count(*) FILTER (WHERE r.state = 'absent') AS absent
    FROM (SELECT l.state FROM transport_trip_learners l WHERE l.trip_id = t.id
          UNION ALL SELECT CASE WHEN x.is_absent THEN 'absent' ELSE 'expected' END FROM transport_roster(p_bus_id, p_day, p_half) x WHERE t.id IS NULL) r
  ) q
$$;

-- The trips of a day, who does not come, and what the office has to look at.
CREATE OR REPLACE FUNCTION public.get_transport_day(p_school_id UUID, p_day DATE)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM transport_check(p_school_id, 'transport.see');
  RETURN jsonb_build_object(
    'day', p_day, 'is_school_day', transport_is_school_day(p_school_id, p_day), 'has_terms', EXISTS (SELECT 1 FROM school_terms WHERE school_id = p_school_id AND year = extract(year FROM p_day)),
    'buses', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', b.id, 'name', b.name, 'plate', b.plate, 'has_route', b.route_id IS NOT NULL, 'morning', transport_half(b.id, p_day, 'morning'), 'afternoon', transport_half(b.id, p_day, 'afternoon')) ORDER BY lower(b.name)), '[]')
              FROM transport_buses b WHERE b.school_id = p_school_id AND (b.is_active OR EXISTS (SELECT 1 FROM transport_trips t WHERE t.bus_id = b.id AND t.day = p_day))),
    'absences', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', a.id, 'student_id', s.id, 'name', transport_name(s.first_name, s.last_name), 'adm_no', s.adm_no, 'level_id', s.level_id, 'stream', t.name, 'morning', a.morning, 'afternoon', a.afternoon, 'reason', a.reason, 'told_by', a.told_by, 'bus', b.name) ORDER BY lower(transport_name(s.first_name, s.last_name))), '[]')
                 FROM transport_absences a JOIN students s ON s.id = a.student_id LEFT JOIN streams t ON t.id = s.stream_id LEFT JOIN transport_ways w ON w.student_id = s.id AND w.to_day IS NULL LEFT JOIN transport_buses b ON b.id = w.bus_id
                 WHERE a.school_id = p_school_id AND a.day = p_day),
    -- Every one that is still open, and those of this day that are closed.
    'alerts', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', a.id, 'kind', a.kind, 'is_urgent', a.is_urgent, 'message', a.message, 'trip_id', a.trip_id, 'latitude', a.latitude, 'longitude', a.longitude, 'created_at', a.created_at,
                 'closed_at', a.closed_at, 'note', a.note, 'closed_by', (SELECT st.full_name FROM staff st WHERE st.auth_user_id = a.closed_by AND st.school_id = p_school_id)) ORDER BY a.closed_at IS NOT NULL, a.is_urgent DESC, a.created_at DESC), '[]')
               FROM transport_alerts a WHERE a.school_id = p_school_id AND (a.closed_at IS NULL OR (a.created_at AT TIME ZONE 'Africa/Nairobi')::date = p_day)));
END;
$$;

-- One trip: everyone on it, and when and where they got on and off.
CREATE OR REPLACE FUNCTION public.get_transport_trip(p_school_id UUID, p_trip_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM transport_check(p_school_id, 'transport.see');
  RETURN (
    SELECT jsonb_build_object('id', t.id, 'bus', b.name, 'plate', b.plate, 'route', r.name, 'day', t.day, 'half', t.half, 'walked_at', t.walked_at) || transport_half(b.id, t.day, t.half) || jsonb_build_object(
      'learners', (
        SELECT COALESCE(jsonb_agg(jsonb_build_object('id', s.id, 'name', transport_name(s.first_name, s.last_name), 'adm_no', s.adm_no, 'level_id', s.level_id, 'stream', m.name, 'state', l.state, 'stop', p.name,
          'told', EXISTS (SELECT 1 FROM transport_absences a WHERE a.student_id = s.id AND a.day = t.day AND CASE t.half WHEN 'morning' THEN a.morning ELSE a.afternoon END),
          'on', transport_moment(t.id, s.id, 'boarded'), 'off', transport_moment(t.id, s.id, 'alighted'), 'parent_phone', COALESCE((SELECT g.phone FROM student_guardians g WHERE g.student_id = s.id AND transport_text(g.phone) IS NOT NULL ORDER BY g.is_primary DESC NULLS LAST LIMIT 1), s.parent_phone))
          ORDER BY p.place NULLS LAST, lower(transport_name(s.first_name, s.last_name))), '[]')
        FROM transport_trip_learners l JOIN students s ON s.id = l.student_id LEFT JOIN streams m ON m.id = s.stream_id LEFT JOIN transport_stops p ON p.id = l.stop_id WHERE l.trip_id = t.id))
    FROM transport_trips t JOIN transport_buses b ON b.id = t.bus_id LEFT JOIN transport_routes r ON r.id = t.route_id WHERE t.id = p_trip_id AND t.school_id = p_school_id
  );
END;
$$;

-- When and where a learner last got on or off on a trip, if that was not undone.
CREATE OR REPLACE FUNCTION public.transport_moment(p_trip_id UUID, p_student_id UUID, p_kind TEXT)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object('at', e.happened_at, 'stop', COALESCE(t.name, 'School'), 'method', e.method)
  FROM transport_trip_events e LEFT JOIN transport_stops t ON t.id = e.stop_id
  WHERE e.trip_id = p_trip_id AND e.student_id = p_student_id AND e.kind = p_kind AND NOT EXISTS (SELECT 1 FROM transport_trip_events u WHERE u.undoes = e.id)
  ORDER BY e.seq DESC LIMIT 1
$$;

CREATE OR REPLACE FUNCTION public.get_transport_settings(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM transport_check(p_school_id, 'transport.see');
  RETURN jsonb_build_object(
    'latitude', (SELECT latitude FROM transport_settings WHERE school_id = p_school_id), 'longitude', (SELECT longitude FROM transport_settings WHERE school_id = p_school_id),
    'arrive_at', (SELECT to_char(arrive_at, 'HH24:MI') FROM transport_settings WHERE school_id = p_school_id), 'leave_at', (SELECT to_char(leave_at, 'HH24:MI') FROM transport_settings WHERE school_id = p_school_id),
    'terms', (SELECT COALESCE(jsonb_agg(jsonb_build_object('year', year, 'term', term, 'starts_on', starts_on, 'ends_on', ends_on) ORDER BY year, term), '[]') FROM school_terms WHERE school_id = p_school_id));
END;
$$;

-- =====================================================================
-- 5. What the office changes
-- =====================================================================

-- A learner who does not come: from one day to another, weekdays only. A day that is there already is
-- replaced. It says how many days were saved.
CREATE OR REPLACE FUNCTION public.save_transport_absence(p_school_id UUID, p_student_id UUID, p_from DATE, p_to DATE, p_morning BOOLEAN, p_afternoon BOOLEAN, p_reason TEXT)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_n INT;
BEGIN
  PERFORM transport_check(p_school_id, 'transport.edit');
  IF NOT EXISTS (SELECT 1 FROM students WHERE id = p_student_id AND school_id = p_school_id) THEN RAISE EXCEPTION 'This learner was not found' USING ERRCODE = '42501'; END IF;
  IF NOT (COALESCE(p_morning, false) OR COALESCE(p_afternoon, false)) THEN RAISE EXCEPTION 'Choose the morning, the afternoon or both'; END IF;
  IF p_from IS NULL OR p_to IS NULL OR p_to < p_from THEN RAISE EXCEPTION 'Look at the days again'; END IF;
  IF p_from < transport_today() THEN RAISE EXCEPTION 'That day is over'; END IF;
  IF p_to > p_from + 31 THEN RAISE EXCEPTION 'That is more than a month. Take away their seat instead, in Ways to school'; END IF;
  IF length(p_reason) > 200 THEN RAISE EXCEPTION 'Keep the reason shorter'; END IF;
  INSERT INTO transport_absences AS a (school_id, student_id, day, morning, afternoon, reason, created_by)
  SELECT p_school_id, p_student_id, d::date, COALESCE(p_morning, false), COALESCE(p_afternoon, false), transport_text(p_reason), auth.uid()
  FROM generate_series(p_from, p_to, interval '1 day') AS d WHERE extract(isodow FROM d) < 6
  ON CONFLICT (student_id, day) DO UPDATE SET morning = EXCLUDED.morning, afternoon = EXCLUDED.afternoon, reason = EXCLUDED.reason, created_by = EXCLUDED.created_by, told_by = NULL;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF v_n = 0 THEN RAISE EXCEPTION 'There is no school on those days'; END IF;
  -- On a trip that is under way, those who were not marked yet are absent now.
  PERFORM transport_work_out(l.trip_id) FROM transport_trip_learners l JOIN transport_trips t ON t.id = l.trip_id WHERE l.student_id = p_student_id AND t.day BETWEEN p_from AND p_to AND t.state = 'active';
  RETURN v_n;
END;
$$;

CREATE OR REPLACE FUNCTION public.remove_transport_absence(p_school_id UUID, p_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_gone transport_absences;
BEGIN
  PERFORM transport_check(p_school_id, 'transport.edit');
  DELETE FROM transport_absences WHERE id = p_id AND school_id = p_school_id RETURNING * INTO v_gone;
  PERFORM transport_work_out(l.trip_id) FROM transport_trip_learners l JOIN transport_trips t ON t.id = l.trip_id WHERE l.student_id = v_gone.student_id AND t.day = v_gone.day AND t.state = 'active';
END;
$$;

-- Something that the office has looked at. For a red one it says what was done.
CREATE OR REPLACE FUNCTION public.close_transport_alert(p_school_id UUID, p_id UUID, p_note TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_one transport_alerts;
BEGIN
  PERFORM transport_check(p_school_id, 'transport.edit');
  SELECT * INTO v_one FROM transport_alerts WHERE id = p_id AND school_id = p_school_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'This warning was not found' USING ERRCODE = '42501'; END IF;
  IF v_one.closed_at IS NOT NULL THEN RETURN; END IF;
  IF v_one.is_urgent AND transport_text(p_note) IS NULL THEN RAISE EXCEPTION 'Write what was done about it'; END IF;
  IF length(p_note) > 500 THEN RAISE EXCEPTION 'Keep it to 500 letters'; END IF;
  UPDATE transport_alerts SET closed_at = now(), closed_by = auth.uid(), note = transport_text(p_note) WHERE id = p_id;
END;
$$;

--   p_values  { latitude, longitude, arrive_at, leave_at, years: [2027], terms: [{ year, term, starts_on, ends_on }] }
--             terms: those of these years. One that is not there any more is taken away
CREATE OR REPLACE FUNCTION public.save_transport_settings(p_school_id UUID, p_values JSONB)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_terms JSONB := CASE WHEN jsonb_typeof(p_values -> 'terms') = 'array' THEN p_values -> 'terms' ELSE '[]' END;
BEGIN
  PERFORM transport_check(p_school_id, 'transport.setup');
  INSERT INTO transport_settings (school_id, latitude, longitude, arrive_at, leave_at)
  VALUES (p_school_id, round(NULLIF(p_values ->> 'latitude', '')::numeric, 5), round(NULLIF(p_values ->> 'longitude', '')::numeric, 5), NULLIF(p_values ->> 'arrive_at', '')::time, NULLIF(p_values ->> 'leave_at', '')::time)
  ON CONFLICT (school_id) DO UPDATE SET latitude = EXCLUDED.latitude, longitude = EXCLUDED.longitude, arrive_at = EXCLUDED.arrive_at, leave_at = EXCLUDED.leave_at;
  IF EXISTS (SELECT 1 FROM jsonb_to_recordset(v_terms) AS x(term INT, starts_on DATE, ends_on DATE) WHERE x.starts_on IS NULL OR x.ends_on IS NULL OR x.ends_on <= x.starts_on) THEN
    RAISE EXCEPTION 'A term needs its first and its last day, and the last comes later';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_to_recordset(v_terms) AS a(term INT, starts_on DATE, ends_on DATE) JOIN jsonb_to_recordset(v_terms) AS b(term INT, starts_on DATE, ends_on DATE) ON a.starts_on < b.starts_on AND a.ends_on >= b.starts_on) THEN
    RAISE EXCEPTION 'Two terms are on the same days. Look at the dates again';
  END IF;
  DELETE FROM school_terms t WHERE t.school_id = p_school_id AND t.year IN (SELECT (y #>> '{}')::int FROM jsonb_array_elements(COALESCE(p_values -> 'years', '[]')) y)
    AND NOT EXISTS (SELECT 1 FROM jsonb_to_recordset(v_terms) AS x(year INT, term INT) WHERE x.year = t.year AND x.term = t.term);
  INSERT INTO school_terms (school_id, year, term, starts_on, ends_on) SELECT p_school_id, x.year, x.term, x.starts_on, x.ends_on FROM jsonb_to_recordset(v_terms) AS x(year INT, term INT, starts_on DATE, ends_on DATE)
  ON CONFLICT (school_id, year, term) DO UPDATE SET starts_on = EXCLUDED.starts_on, ends_on = EXCLUDED.ends_on;
EXCEPTION WHEN check_violation THEN
  RAISE EXCEPTION 'The place of the school is not right. Copy it from the map again';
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

NOTIFY pgrst, 'reload schema';
