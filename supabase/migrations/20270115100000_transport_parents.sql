-- Transport, step 4: what parents see of it in the parent portal.
--
--   transport_settings.for_parents  whether the school shows the bus there. Off until the school
--                                   switches it on, on the page Parents of Transport
--   transport_parent_codes          the bus code of a child: six digits that the school hands to the
--                                   family
--   transport_notices               what the office writes to the parents of a bus
--   transport_for_parent()          what the portal shows of one child
--   transport_parent_away()         a parent says that their child does not take the bus
--   transport_parent_back()         and that it does after all
--
-- Only the server function parent-portal may call the last three, once the parent gave the right phone
-- number and admission number. Other people can know both, and this is where a child is right now, and
-- whether the crew wait for it. So nothing of it goes out without the bus code, and ten wrong codes
-- in an hour close it for that hour.
--
-- A parent sees where the bus is only while their own child waits for it or is on it. They never see
-- another child, the stops of others, or the route.
--
-- Safe to run again. Run it after 20270114100000. The server function also works before this has run:
-- then the portal shows no bus.

ALTER TABLE public.transport_settings ADD COLUMN IF NOT EXISTS for_parents BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.transport_parent_codes (
  student_id  UUID PRIMARY KEY REFERENCES students(id) ON DELETE CASCADE,
  school_id   UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  code        TEXT NOT NULL CHECK (code ~ '^\d{6}$'),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by  UUID,
  used_at     TIMESTAMPTZ,                               -- when a parent last came in with it, to the hour
  wrong       INT NOT NULL DEFAULT 0,                    -- wrong codes since wrong_since
  wrong_since TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS transport_parent_codes_school ON public.transport_parent_codes (school_id);

CREATE TABLE IF NOT EXISTS public.transport_notices (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  bus_id     UUID REFERENCES transport_buses(id),        -- NULL: every bus
  words      TEXT NOT NULL CHECK (words <> '' AND length(words) <= 300),
  until_day  DATE NOT NULL,                              -- the last day that parents see it
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID
);
CREATE INDEX IF NOT EXISTS transport_notices_school ON public.transport_notices (school_id, until_day);

-- Nobody reads the codes from the table: get_transport_parents() shows them to who hands them out.
ALTER TABLE public.transport_parent_codes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.transport_parent_codes FROM anon, authenticated;
ALTER TABLE public.transport_notices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.transport_notices FROM anon, authenticated;
GRANT SELECT ON public.transport_notices TO authenticated;
DROP POLICY IF EXISTS transport_notices_read ON public.transport_notices;
CREATE POLICY transport_notices_read ON public.transport_notices FOR SELECT TO authenticated USING (school_id IN (SELECT public.my_schools('transport.see')));

-- As in 20270112100000. The log says that a code was made, and not which.
CREATE OR REPLACE FUNCTION public.transport_named(p_table TEXT, p_row JSONB)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE WHEN p_row IS NULL THEN NULL ELSE (p_row - ARRAY['bus_id', 'route_id', 'on_stop_id', 'off_stop_id'] - CASE p_table WHEN 'transport_parent_codes' THEN ARRAY['code', 'used_at', 'wrong', 'wrong_since'] ELSE '{}' END)
    || CASE WHEN p_row ? 'bus_id' THEN jsonb_build_object('bus', (SELECT name FROM transport_buses WHERE id = (p_row ->> 'bus_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'route_id' THEN jsonb_build_object('route', (SELECT name FROM transport_routes WHERE id = (p_row ->> 'route_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'on_stop_id' THEN jsonb_build_object('on_stop', (SELECT name FROM transport_stops WHERE id = (p_row ->> 'on_stop_id')::uuid),
                                                             'off_stop', (SELECT name FROM transport_stops WHERE id = (p_row ->> 'off_stop_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_table = 'transport_crew' THEN jsonb_build_object('person', (SELECT full_name FROM staff WHERE id = (p_row ->> 'staff_id')::uuid)) ELSE '{}' END END
$$;
DROP TRIGGER IF EXISTS transport_parent_codes_audit ON public.transport_parent_codes;
CREATE TRIGGER transport_parent_codes_audit AFTER INSERT OR UPDATE OF code OR DELETE ON public.transport_parent_codes FOR EACH ROW EXECUTE FUNCTION public.transport_audit_row();
DROP TRIGGER IF EXISTS transport_notices_audit ON public.transport_notices;
CREATE TRIGGER transport_notices_audit AFTER INSERT OR UPDATE OR DELETE ON public.transport_notices FOR EACH ROW EXECUTE FUNCTION public.transport_audit_row();

-- =====================================================================
-- 1. What one child's parents see
-- =====================================================================

-- Whether a bus code opens the page of a child:
--   'none'      there is nothing to open: Transport is off or not shown, no seat, or no code yet
--   'locked'    no code was given
--   'wrong'     it is another one
--   'too_many'  too many wrong ones. Then the right one does not open it either
--   'open'
CREATE OR REPLACE FUNCTION public.transport_parent_key(p_school_id UUID, p_student_id UUID, p_code TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_code  TEXT := regexp_replace(COALESCE(p_code, ''), '\D', '', 'g');
  v_one   transport_parent_codes;
  v_isnew BOOLEAN; -- the hour of the last wrong ones is over
BEGIN
  -- One at a time for each child: a hundred codes at once would otherwise count as one.
  SELECT c.* INTO v_one FROM transport_parent_codes c
  WHERE c.student_id = p_student_id AND c.school_id = p_school_id
    AND EXISTS (SELECT 1 FROM school_registrations r JOIN transport_settings t ON t.school_id = r.id AND t.for_parents WHERE r.id = p_school_id AND 'transport' = ANY (r.departments))
    AND EXISTS (SELECT 1 FROM transport_ways w WHERE w.student_id = p_student_id AND w.school_id = p_school_id AND w.to_day IS NULL AND w.bus_id IS NOT NULL)
  FOR UPDATE OF c;
  IF NOT FOUND THEN RETURN 'none'; END IF;
  v_isnew := v_one.wrong_since IS NULL OR v_one.wrong_since <= now() - interval '1 hour';
  IF v_one.wrong >= 10 AND NOT v_isnew THEN RETURN 'too_many'; END IF;
  IF v_code = '' THEN RETURN 'locked'; END IF;
  IF v_code <> v_one.code THEN
    UPDATE transport_parent_codes SET wrong = CASE WHEN v_isnew THEN 1 ELSE wrong + 1 END, wrong_since = CASE WHEN v_isnew THEN now() ELSE wrong_since END WHERE student_id = p_student_id;
    RETURN 'wrong';
  END IF;
  IF v_one.wrong > 0 OR v_one.used_at IS NULL OR v_one.used_at < now() - interval '1 hour' THEN
    UPDATE transport_parent_codes SET wrong = 0, wrong_since = NULL, used_at = now() WHERE student_id = p_student_id;
  END IF;
  RETURN 'open';
END;
$$;

-- The bus that a child waits for or is on, and how long until it is where that ends: their stop, or
-- the school. Null when there is no such bus, or it has gone past: then where it goes is about
-- other children.
--   minutes  null when nobody can say: nothing was heard for five minutes, or it is still at school
--   late     how far it will be behind the timetable there
--   is_past  it went past the stop of this child, or left school without it
CREATE OR REPLACE FUNCTION public.transport_parent_bus(p_trip_id UUID, p_student_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  t        transport_trips;
  v_state  TEXT;
  v_stop   UUID;                        -- where this child's part ends. NULL: the school
  v_place  INT;                         -- its place in the order of this trip, and that of the next stop
  v_next   INT;
  v_due    TIMESTAMPTZ;
  v_from   TIMESTAMPTZ;
  v_lat    DOUBLE PRECISION;
  v_lng    DOUBLE PRECISION;
  v_nlat   DOUBLE PRECISION;
  v_nlng   DOUBLE PRECISION;
  v_last   transport_trip_points;
  v_fresh  BOOLEAN;
  v_there  TIMESTAMPTZ;                 -- when it is at the next stop
  v_at     TIMESTAMPTZ;                 -- when it is where this child's part ends
  v_metres DOUBLE PRECISION;
BEGIN
  SELECT * INTO t FROM transport_trips WHERE id = p_trip_id AND state = 'active' AND day = transport_today();
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT l.state, CASE WHEN t.half = 'afternoon' OR l.state = 'expected' THEN l.stop_id END INTO v_state, v_stop FROM transport_trip_learners l WHERE l.trip_id = t.id AND l.student_id = p_student_id AND l.state IN ('expected', 'onBoard');
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT * INTO v_last FROM transport_trip_points WHERE trip_id = t.id AND at <= now() + interval '2 minutes' ORDER BY at DESC LIMIT 1;
  v_fresh := COALESCE(v_last.at > now() - interval '5 minutes' AND t.heard_at > now() - interval '5 minutes', false);

  -- The places of this trip in its order. In the morning the school comes last.
  SELECT CASE t.half WHEN 'morning' THEN s.place ELSE -s.place END, transport_due(t.day, CASE t.half WHEN 'morning' THEN s.morning ELSE s.afternoon END), s.latitude, s.longitude
  INTO v_place, v_due, v_lat, v_lng FROM transport_stops s WHERE s.id = v_stop;
  IF v_stop IS NULL AND t.half = 'morning' THEN
    SELECT 100000, transport_due(t.day, x.arrive_at), x.latitude, x.longitude INTO v_place, v_due, v_lat, v_lng FROM (SELECT 1) one LEFT JOIN transport_settings x ON x.school_id = t.school_id;
  END IF;
  SELECT CASE t.half WHEN 'morning' THEN s.place ELSE -s.place END, transport_due(t.day, CASE t.half WHEN 'morning' THEN s.morning ELSE s.afternoon END), s.latitude, s.longitude
  INTO v_next, v_from, v_nlat, v_nlng FROM transport_stops s WHERE s.id = t.next_stop_id;
  IF t.next_stop_id IS NULL AND t.half = 'morning' AND t.heard_at IS NOT NULL THEN
    SELECT 100000, transport_due(t.day, x.arrive_at), x.latitude, x.longitude INTO v_next, v_from, v_nlat, v_nlng FROM (SELECT 1) one LEFT JOIN transport_settings x ON x.school_id = t.school_id;
  END IF;

  -- Gone past their stop, or away from school without them.
  IF v_state = 'expected' AND (v_next > v_place OR (t.half = 'afternoon' AND v_next IS NOT NULL)) THEN
    RETURN jsonb_build_object('half', t.half, 'is_past', true);
  END IF;

  -- By what the phone said about the next stop, and by the timetable from there. In the afternoon
  -- nothing comes next while the bus is still at school.
  IF v_fresh AND v_next <= v_place THEN
    v_there := CASE WHEN t.eta_minutes IS NOT NULL THEN greatest(now(), t.heard_at + make_interval(mins => t.eta_minutes))
                    WHEN transport_metres(v_last.latitude, v_last.longitude, v_nlat, v_nlng) <= 200 THEN now() END;
    v_at := v_there + CASE WHEN v_next = v_place THEN interval '0' WHEN v_due >= v_from THEN v_due - v_from
      -- No times: straight there at six metres a second, and a minute to stop on the way.
      ELSE make_interval(secs => 60 + transport_metres(v_nlat, v_nlng, v_lat, v_lng) / 6) END;
  END IF;
  v_metres := transport_metres(v_last.latitude, v_last.longitude, v_lat, v_lng);
  RETURN jsonb_build_object('half', t.half, 'is_past', COALESCE(v_next > v_place, false),
    'latitude', v_last.latitude, 'longitude', v_last.longitude, 'heading', v_last.heading, 'at', v_last.at,
    'is_there', v_fresh AND COALESCE(v_metres <= 150, false),
    'minutes', CASE WHEN v_at IS NOT NULL THEN greatest(1, round(extract(epoch FROM v_at - now()) / 60)::int) END,
    'late', transport_late(v_due, v_at));
END;
$$;

-- How the trips of some days went for a child. On two buses in one half, it counts where it rode.
CREATE OR REPLACE FUNCTION public.transport_parent_trips(p_student_id UUID, p_from DATE, p_to DATE)
RETURNS TABLE (trip_id UUID, day DATE, half TEXT, line JSONB)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT q.id, q.day, q.half, jsonb_build_object('day', q.day, 'half', q.half, 'bus', q.bus, 'state', q.state, 'started_at', q.started_at, 'ended_at', q.ended_at, 'child', q.child,
    'told', EXISTS (SELECT 1 FROM transport_absences a WHERE a.student_id = p_student_id AND a.day = q.day AND CASE q.half WHEN 'morning' THEN a.morning ELSE a.afternoon END),
    'on', CASE WHEN q.child IN ('onBoard', 'dropped') THEN transport_moment(q.id, p_student_id, 'boarded') - 'method' END,
    'off', CASE WHEN q.child = 'dropped' THEN (transport_moment(q.id, p_student_id, 'alighted') - 'method') || COALESCE((
      SELECT jsonb_build_object('is_elsewhere', o.is_elsewhere, 'from', o.name, 'metres', round(o.metres))
      FROM transport_trip_events e CROSS JOIN LATERAL transport_off_at(e) o
      WHERE e.trip_id = q.id AND e.student_id = p_student_id AND e.kind = 'alighted' AND NOT EXISTS (SELECT 1 FROM transport_trip_events u WHERE u.undoes = e.id) ORDER BY e.seq DESC LIMIT 1), '{}') END)
  FROM (
    SELECT DISTINCT ON (t.day, t.half) t.id, t.day, t.half, t.state, t.started_at, t.ended_at, l.state AS child, b.name AS bus
    FROM transport_trip_learners l JOIN transport_trips t ON t.id = l.trip_id JOIN transport_buses b ON b.id = t.bus_id
    WHERE l.student_id = p_student_id AND t.day BETWEEN p_from AND p_to
    ORDER BY t.day, t.half, l.state IN ('onBoard', 'dropped') DESC, t.started_at DESC, t.id
  ) q
$$;

-- Everything that the page shows. Who asks is known by now.
CREATE OR REPLACE FUNCTION public.transport_parent_page(p_school_id UUID, p_student_id UUID)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'day', d.today, 'now', now(), 'is_school_day', transport_is_school_day(p_school_id, d.today),
    'bus', b.name, 'plate', b.plate,
    'assistant', (SELECT jsonb_build_object('name', st.full_name, 'phone', st.phone) FROM transport_crew c JOIN staff st ON st.id = c.staff_id WHERE c.bus_id = b.id AND c.job = 'assistant'),
    'school', (SELECT jsonb_build_object('latitude', x.latitude, 'longitude', x.longitude) FROM transport_settings x WHERE x.school_id = p_school_id),
    -- Null: the child does not take the bus then.
    'morning', CASE WHEN w.come_by = 'bus' THEN (SELECT jsonb_build_object('stop', s.name, 'time', to_char(s.morning, 'HH24:MI'), 'latitude', s.latitude, 'longitude', s.longitude) FROM (SELECT 1) one LEFT JOIN transport_stops s ON s.id = w.on_stop_id) END,
    'afternoon', CASE WHEN w.go_by = 'bus' THEN (SELECT jsonb_build_object('stop', s.name, 'time', to_char(s.afternoon, 'HH24:MI'), 'latitude', s.latitude, 'longitude', s.longitude) FROM (SELECT 1) one LEFT JOIN transport_stops s ON s.id = w.off_stop_id) END,
    'today', (SELECT COALESCE(jsonb_agg(t.line ORDER BY t.half DESC), '[]') FROM transport_parent_trips(p_student_id, d.today, d.today) t),
    'live', (SELECT x.live FROM (SELECT t.half, transport_parent_bus(t.trip_id, p_student_id) AS live FROM transport_parent_trips(p_student_id, d.today, d.today) t) x WHERE x.live IS NOT NULL ORDER BY x.half LIMIT 1),
    'past', (SELECT COALESCE(jsonb_agg(t.line ORDER BY t.day DESC, t.half), '[]') FROM transport_parent_trips(p_student_id, d.today - 14, d.today - 1) t),
    -- The days to come on which they do not take the bus. is_own: a parent said so here, and can take it back.
    'away', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', a.id, 'day', a.day, 'morning', a.morning, 'afternoon', a.afternoon, 'reason', CASE WHEN a.told_by IS NOT NULL THEN a.reason END, 'is_own', a.told_by IS NOT NULL) ORDER BY a.day), '[]')
             FROM transport_absences a WHERE a.student_id = p_student_id AND a.day >= d.today),
    'notices', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', n.id, 'words', n.words, 'at', n.created_at) ORDER BY n.created_at DESC), '[]')
                FROM transport_notices n WHERE n.school_id = p_school_id AND (n.bus_id IS NULL OR n.bus_id = b.id) AND n.until_day >= d.today))
  FROM (SELECT transport_today() AS today) d, transport_ways w JOIN transport_buses b ON b.id = w.bus_id
  WHERE w.student_id = p_student_id AND w.school_id = p_school_id AND w.to_day IS NULL
$$;

-- Null: nothing of a bus is shown. { "locked": 'locked' | 'wrong' | 'too_many' }: the bus code is
-- missing, or not right. It never raises an error for a wrong code: that would take back the count.
CREATE OR REPLACE FUNCTION public.transport_for_parent(p_school_id UUID, p_student_id UUID, p_code TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_key TEXT := transport_parent_key(p_school_id, p_student_id, p_code);
BEGIN
  RETURN CASE v_key WHEN 'none' THEN NULL WHEN 'open' THEN transport_parent_page(p_school_id, p_student_id) ELSE jsonb_build_object('locked', v_key) END;
END;
$$;

-- The child does not take the bus, from one day to another. Only on school days, and not on a trip
-- that they are on or that is over. What the office wrote down for a day stays, and this comes to it.
--   p_by  who says so, for the office
-- Gives what transport_for_parent() gives then.
CREATE OR REPLACE FUNCTION public.transport_parent_away(p_school_id UUID, p_student_id UUID, p_code TEXT, p_by TEXT, p_from DATE, p_to DATE, p_morning BOOLEAN, p_afternoon BOOLEAN, p_reason TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_key   TEXT := transport_parent_key(p_school_id, p_student_id, p_code);
  v_today DATE := transport_today();
  v_way   transport_ways;
  v_am    BOOLEAN;
  v_pm    BOOLEAN;
  v_n     INT;
BEGIN
  IF v_key <> 'open' THEN RETURN transport_for_parent(p_school_id, p_student_id, NULL) || CASE WHEN v_key = 'wrong' THEN '{"locked": "wrong"}'::jsonb ELSE '{}' END; END IF;
  SELECT * INTO v_way FROM transport_ways WHERE student_id = p_student_id AND to_day IS NULL;
  v_am := COALESCE(p_morning, false) AND COALESCE(v_way.come_by = 'bus', false);
  v_pm := COALESCE(p_afternoon, false) AND COALESCE(v_way.go_by = 'bus', false);
  IF NOT (v_am OR v_pm) THEN RAISE EXCEPTION 'Choose the morning, the afternoon or both.'; END IF;
  IF p_from IS NULL OR p_to IS NULL OR p_to < p_from THEN RAISE EXCEPTION 'Look at the days again.'; END IF;
  IF p_from < v_today THEN RAISE EXCEPTION 'That day is over.'; END IF;
  IF p_to > p_from + 31 OR p_from > v_today + 90 THEN RAISE EXCEPTION 'That is too far ahead. Ask the school office.'; END IF;
  IF length(p_reason) > 200 THEN RAISE EXCEPTION 'Keep the reason shorter.'; END IF;
  IF p_from = v_today AND EXISTS (SELECT 1 FROM transport_trip_learners l JOIN transport_trips t ON t.id = l.trip_id
                                  WHERE l.student_id = p_student_id AND t.day = v_today AND CASE t.half WHEN 'morning' THEN v_am ELSE v_pm END AND (t.ended_at IS NOT NULL OR l.state IN ('onBoard', 'dropped'))) THEN
    RAISE EXCEPTION 'Your child is on that bus already, or its trip is over. Call the school if something is not right.';
  END IF;
  INSERT INTO transport_absences AS a (school_id, student_id, day, morning, afternoon, reason, told_by)
  SELECT p_school_id, p_student_id, d::date, v_am, v_pm, transport_text(p_reason), left(COALESCE(transport_text(p_by), 'A parent'), 200)
  FROM generate_series(p_from, p_to, interval '1 day') AS d WHERE transport_is_school_day(p_school_id, d::date)
  ON CONFLICT (student_id, day) DO UPDATE SET morning = a.morning OR EXCLUDED.morning, afternoon = a.afternoon OR EXCLUDED.afternoon, reason = COALESCE(EXCLUDED.reason, a.reason);
  GET DIAGNOSTICS v_n = ROW_COUNT;
  IF v_n = 0 THEN RAISE EXCEPTION 'There is no school on those days.'; END IF;
  PERFORM transport_work_out(l.trip_id) FROM transport_trip_learners l JOIN transport_trips t ON t.id = l.trip_id WHERE l.student_id = p_student_id AND t.day BETWEEN p_from AND p_to AND t.state = 'active';
  RETURN transport_parent_page(p_school_id, p_student_id);
END;
$$;

-- The child takes the bus after all. A half whose bus has set off stays: the crew may have gone past.
CREATE OR REPLACE FUNCTION public.transport_parent_back(p_school_id UUID, p_student_id UUID, p_code TEXT, p_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_key TEXT := transport_parent_key(p_school_id, p_student_id, p_code);
  v_one transport_absences;
  v_am  BOOLEAN; -- what stays
  v_pm  BOOLEAN;
BEGIN
  IF v_key <> 'open' THEN RETURN transport_for_parent(p_school_id, p_student_id, NULL) || CASE WHEN v_key = 'wrong' THEN '{"locked": "wrong"}'::jsonb ELSE '{}' END; END IF;
  SELECT * INTO v_one FROM transport_absences WHERE id = p_id AND student_id = p_student_id AND school_id = p_school_id FOR UPDATE;
  IF NOT FOUND THEN RETURN transport_parent_page(p_school_id, p_student_id); END IF; -- gone already
  IF v_one.told_by IS NULL THEN RAISE EXCEPTION 'The school wrote this down. Ask the school office.'; END IF;
  SELECT COALESCE(bool_or(t.half = 'morning'), false) AND v_one.morning, COALESCE(bool_or(t.half = 'afternoon'), false) AND v_one.afternoon INTO v_am, v_pm
  FROM transport_trip_learners l JOIN transport_trips t ON t.id = l.trip_id WHERE l.student_id = p_student_id AND t.day = v_one.day;
  IF v_one.day < transport_today() OR (v_am = v_one.morning AND v_pm = v_one.afternoon) THEN RAISE EXCEPTION 'The bus has set off already. Call the school.'; END IF;
  IF v_am OR v_pm THEN UPDATE transport_absences SET morning = v_am, afternoon = v_pm WHERE id = p_id; ELSE DELETE FROM transport_absences WHERE id = p_id; END IF;
  RETURN transport_parent_page(p_school_id, p_student_id);
END;
$$;

-- =====================================================================
-- 2. What the office sees and does
-- =====================================================================

-- For the page Parents: whether parents see the bus, what was written to them, and every learner with
-- a seat, with the bus code.
CREATE OR REPLACE FUNCTION public.get_transport_parents(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM transport_check(p_school_id, 'transport.edit');
  RETURN jsonb_build_object(
    'for_parents', COALESCE((SELECT for_parents FROM transport_settings WHERE school_id = p_school_id), false),
    'buses', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', b.id, 'name', b.name) ORDER BY lower(b.name)), '[]') FROM transport_buses b WHERE b.school_id = p_school_id AND b.is_active),
    'notices', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', n.id, 'bus', b.name, 'words', n.words, 'until_day', n.until_day, 'created_at', n.created_at, 'by', (SELECT st.full_name FROM staff st WHERE st.auth_user_id = n.created_by AND st.school_id = p_school_id)) ORDER BY n.created_at DESC), '[]')
                FROM transport_notices n LEFT JOIN transport_buses b ON b.id = n.bus_id WHERE n.school_id = p_school_id AND n.until_day >= transport_today()),
    'learners', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', s.id, 'name', transport_name(s.first_name, s.last_name), 'adm_no', s.adm_no, 'level_id', s.level_id, 'stream', t.name, 'bus_id', w.bus_id, 'code', c.code, 'used_at', c.used_at,
                   -- Without a phone number the portal lets nobody in.
                   'has_phone', transport_text(s.parent_phone) IS NOT NULL OR EXISTS (SELECT 1 FROM student_guardians g WHERE g.student_id = s.id AND transport_text(g.phone) IS NOT NULL)) ORDER BY lower(transport_name(s.first_name, s.last_name)), s.adm_no), '[]')
                 FROM transport_ways w JOIN students s ON s.id = w.student_id LEFT JOIN streams t ON t.id = s.stream_id LEFT JOIN transport_parent_codes c ON c.student_id = s.id
                 WHERE w.school_id = p_school_id AND w.to_day IS NULL AND w.bus_id IS NOT NULL));
END;
$$;

CREATE OR REPLACE FUNCTION public.save_transport_for_parents(p_school_id UUID, p_on BOOLEAN)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM transport_check(p_school_id, 'transport.setup');
  IF p_on IS NULL THEN RAISE EXCEPTION 'Say yes or no'; END IF;
  INSERT INTO transport_settings (school_id, for_parents) VALUES (p_school_id, p_on)
  ON CONFLICT (school_id) DO UPDATE SET for_parents = EXCLUDED.for_parents;
END;
$$;

-- A bus code for each of these learners who has none. p_again: a new one also for who has one, and
-- the old one stops working.
CREATE OR REPLACE FUNCTION public.make_transport_codes(p_school_id UUID, p_student_ids UUID[], p_again BOOLEAN DEFAULT false)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_n INT;
BEGIN
  PERFORM transport_check(p_school_id, 'transport.edit');
  INSERT INTO transport_parent_codes AS c (student_id, school_id, code, created_by)
  -- 122 of the bits of such an id are left to chance.
  SELECT s.id, p_school_id, lpad(((('x' || left(md5(gen_random_uuid()::text), 12))::bit(48)::bigint) % 1000000)::text, 6, '0'), auth.uid()
  FROM students s WHERE s.id = ANY (p_student_ids) AND s.school_id = p_school_id
    AND EXISTS (SELECT 1 FROM transport_ways w WHERE w.student_id = s.id AND w.to_day IS NULL AND w.bus_id IS NOT NULL)
  ON CONFLICT (student_id) DO UPDATE SET code = EXCLUDED.code, created_at = now(), created_by = EXCLUDED.created_by, used_at = NULL, wrong = 0, wrong_since = NULL WHERE p_again;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END;
$$;

-- What the office tells the parents of a bus, or of every bus.
CREATE OR REPLACE FUNCTION public.save_transport_notice(p_school_id UUID, p_bus_id UUID, p_words TEXT, p_until DATE)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id UUID;
BEGIN
  PERFORM transport_check(p_school_id, 'transport.edit');
  IF transport_text(p_words) IS NULL THEN RAISE EXCEPTION 'Write the message'; END IF;
  IF length(transport_text(p_words)) > 300 THEN RAISE EXCEPTION 'Keep it to 300 letters'; END IF;
  IF p_until IS NULL OR p_until NOT BETWEEN transport_today() AND transport_today() + 31 THEN RAISE EXCEPTION 'Choose a last day within a month'; END IF;
  IF p_bus_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM transport_buses WHERE id = p_bus_id AND school_id = p_school_id AND is_active) THEN RAISE EXCEPTION 'This bus was not found' USING ERRCODE = '42501'; END IF;
  INSERT INTO transport_notices (school_id, bus_id, words, until_day, created_by) VALUES (p_school_id, p_bus_id, transport_text(p_words), p_until, auth.uid()) RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.remove_transport_notice(p_school_id UUID, p_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM transport_check(p_school_id, 'transport.edit');
  DELETE FROM transport_notices WHERE id = p_id AND school_id = p_school_id;
END;
$$;

-- =====================================================================
-- 3. Who may call what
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
