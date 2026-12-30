-- Transport, step 3: watching the buses. A live map, warnings that need a clock, and every trip played
-- back.
--
--   transport_trip_stops   when the bus was at each stop of a trip that has ended, and when it should
--                          have been. It stays when the readings of where the bus was are deleted
--
-- What the office is warned about, besides what 20270113100000 warns about:
--   left_on_bus   five minutes at school, and a learner is still marked on board
--   off_route     more than a kilometre from the route for three minutes
--   no_signal     nobody knows where the bus is for fifteen minutes
--   overdue       the trip should have ended an hour ago
-- Each closes by itself when it is over. One that someone closed does not come again for the same
-- reason.
--
-- transport_watch() looks at the clock. Where the extension pg_cron is on, it runs every minute. Where
-- it is not, it runs when someone looks at the live map or the warnings. To switch it on later: turn
-- the extension on, then run this file again.
--
-- Where a bus was is deleted after 90 days: transport_tidy().
--
-- Safe to run again. Run it after 20270113100000.

-- =====================================================================
-- 1. The tables
-- =====================================================================

ALTER TABLE public.transport_trips
  ADD COLUMN IF NOT EXISTS reached_at   TIMESTAMPTZ,                       -- the bus is on its route: the way to the first stop is not
  ADD COLUMN IF NOT EXISTS off_since    TIMESTAMPTZ,                       -- away from the route since
  ADD COLUMN IF NOT EXISTS school_at    TIMESTAMPTZ,                       -- in the morning: when it reached school
  ADD COLUMN IF NOT EXISTS watched_at   TIMESTAMPTZ,                       -- when transport_watch() last looked
  ADD COLUMN IF NOT EXISTS late_minutes INT CHECK (late_minutes >= 0),     -- the most it was behind. NULL: nothing to compare with
  ADD COLUMN IF NOT EXISTS metres       INT CHECK (metres >= 0),           -- how far it drove
  ADD COLUMN IF NOT EXISTS has_track    BOOLEAN NOT NULL DEFAULT true;     -- false: the readings are deleted

CREATE TABLE IF NOT EXISTS public.transport_trip_stops (
  trip_id    UUID NOT NULL REFERENCES transport_trips(id) ON DELETE CASCADE,
  place      INT NOT NULL,                                                 -- the order of this trip: the afternoon goes the other way round
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  stop_id    UUID,                                                         -- NULL: the school
  name       TEXT NOT NULL,                                                -- as it was that day
  latitude   DOUBLE PRECISION,
  longitude  DOUBLE PRECISION,
  due_at     TIMESTAMPTZ,
  arrived_at TIMESTAMPTZ,                                                  -- NULL: nobody saw the bus there
  PRIMARY KEY (trip_id, place)
);
ALTER TABLE public.transport_trip_stops ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.transport_trip_stops FROM anon, authenticated;
GRANT SELECT ON public.transport_trip_stops TO authenticated;
DROP POLICY IF EXISTS transport_trip_stops_read ON public.transport_trip_stops;
CREATE POLICY transport_trip_stops_read ON public.transport_trip_stops FOR SELECT TO authenticated USING (school_id IN (SELECT public.my_schools('transport.see')));

-- One open warning of a kind for each trip.
CREATE UNIQUE INDEX IF NOT EXISTS transport_alerts_one ON public.transport_alerts (trip_id, kind) WHERE closed_at IS NULL AND kind IN ('left_on_bus', 'off_route', 'no_signal', 'overdue');
CREATE INDEX IF NOT EXISTS transport_alerts_day ON public.transport_alerts (school_id, created_at);
CREATE INDEX IF NOT EXISTS transport_trips_open ON public.transport_trips (school_id) WHERE state = 'active';

-- =====================================================================
-- 2. What the functions share
-- =====================================================================

-- A time of the timetable on one day.
CREATE OR REPLACE FUNCTION public.transport_due(p_day DATE, p_time TIME)
RETURNS TIMESTAMPTZ LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT (p_day + p_time) AT TIME ZONE 'Africa/Nairobi' $$;

-- '6:45 am', for a warning.
CREATE OR REPLACE FUNCTION public.transport_clock(p_at TIMESTAMPTZ)
RETURNS TEXT LANGUAGE sql STABLE SET search_path = public
AS $$ SELECT to_char(p_at AT TIME ZONE 'Africa/Nairobi', 'FMHH12:MI am') $$;

-- Whole minutes behind the timetable, as anyone would say who reads the two times. More than two hours
-- either way: that trip did not go by the timetable.
CREATE OR REPLACE FUNCTION public.transport_late(p_due TIMESTAMPTZ, p_at TIMESTAMPTZ)
RETURNS INT LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT CASE WHEN abs(extract(epoch FROM p_at - p_due)) <= 7200 THEN greatest(0, floor(extract(epoch FROM p_at - p_due) / 60))::int END $$;

-- Whether a place is on a route: within a kilometre of the straight lines from stop to stop and on to
-- the school, or within a third of the length of a long one, as a road is seldom straight. NULL: a stop
-- or the school is not on the map, so nobody can tell.
CREATE OR REPLACE FUNCTION public.transport_on_route(p_school_id UUID, p_route_id UUID, p_latitude DOUBLE PRECISION, p_longitude DOUBLE PRECISION)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH line AS (
    SELECT t.place, t.latitude::float8 AS lat, t.longitude::float8 AS lng FROM transport_stops t WHERE t.route_id = p_route_id AND t.is_active
    UNION ALL SELECT 100000, x.latitude::float8, x.longitude::float8 FROM (SELECT 1) one LEFT JOIN transport_settings x ON x.school_id = p_school_id
  ), flat AS ( -- metres east and north of the bus
    SELECT place, (lng - p_longitude) * 111320 * cos(radians(p_latitude)) AS x, (lat - p_latitude) * 111320 AS y FROM line
  ), pieces AS (
    SELECT x, y, lead(x) OVER w - x AS dx, lead(y) OVER w - y AS dy FROM flat WINDOW w AS (ORDER BY place)
  )
  SELECT CASE WHEN count(*) < 2 OR count(x) < count(*) THEN NULL ELSE COALESCE(bool_or(
    sqrt((x + dx * part.t) ^ 2 + (y + dy * part.t) ^ 2) <= greatest(1000, 0.3 * sqrt(dx ^ 2 + dy ^ 2))), false) END
  FROM pieces CROSS JOIN LATERAL (SELECT COALESCE(least(1, greatest(0, -(x * dx + y * dy) / NULLIF(dx ^ 2 + dy ^ 2, 0))), 0) AS t) part
$$;

-- The stops of a trip in the order of that trip, with when the bus was there. Where learners were
-- marked, the bus had come shortly before; anywhere else it is when the bus first came near.
CREATE OR REPLACE FUNCTION public.transport_arrivals(p_trip_id UUID)
RETURNS TABLE (place INT, stop_id UUID, name TEXT, latitude DOUBLE PRECISION, longitude DOUBLE PRECISION, due_at TIMESTAMPTZ, arrived_at TIMESTAMPTZ)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT row_number() OVER (ORDER BY CASE t.half WHEN 'morning' THEN s.place ELSE -s.place END)::int, s.id, s.name, s.latitude::float8, s.longitude::float8,
    transport_due(t.day, CASE t.half WHEN 'morning' THEN s.morning ELSE s.afternoon END), COALESCE(near.at, marked.at)
  FROM transport_trips t JOIN transport_stops s ON s.route_id = t.route_id AND s.is_active
  CROSS JOIN LATERAL (
    SELECT min(e.happened_at) AS at FROM transport_trip_events e
    WHERE e.trip_id = t.id AND e.stop_id = s.id AND e.kind <> 'undo' AND NOT EXISTS (SELECT 1 FROM transport_trip_events u WHERE u.undoes = e.id)
  ) marked
  CROSS JOIN LATERAL (
    SELECT min(p.at) AS at FROM transport_trip_points p
    WHERE p.trip_id = t.id AND transport_metres(p.latitude, p.longitude, s.latitude, s.longitude) <= 150 AND (marked.at IS NULL OR p.at BETWEEN marked.at - interval '10 minutes' AND marked.at)
  ) near
  WHERE t.id = p_trip_id
  UNION ALL
  SELECT 1000, NULL, 'School', x.latitude::float8, x.longitude::float8, transport_due(t.day, x.arrive_at), t.school_at
  FROM transport_trips t LEFT JOIN transport_settings x ON x.school_id = t.school_id
  WHERE t.id = p_trip_id AND t.half = 'morning'
$$;

-- What is kept of a trip that has ended. Not again once the readings are deleted: they are what it
-- is worked out from.
CREATE OR REPLACE FUNCTION public.transport_sum_up(p_trip_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_school UUID;
BEGIN
  SELECT school_id INTO v_school FROM transport_trips WHERE id = p_trip_id AND ended_at IS NOT NULL AND has_track;
  IF NOT FOUND THEN RETURN; END IF;
  DELETE FROM transport_trip_stops WHERE trip_id = p_trip_id;
  INSERT INTO transport_trip_stops (trip_id, place, school_id, stop_id, name, latitude, longitude, due_at, arrived_at)
  SELECT p_trip_id, a.place, v_school, a.stop_id, a.name, a.latitude, a.longitude, a.due_at, a.arrived_at FROM transport_arrivals(p_trip_id) a;
  UPDATE transport_trips SET
    late_minutes = (SELECT max(transport_late(s.due_at, s.arrived_at)) FROM transport_trip_stops s WHERE s.trip_id = p_trip_id),
    metres = (SELECT round(sum(transport_metres(p.latitude, p.longitude, p.lat, p.lng)))
              FROM (SELECT latitude, longitude, lag(latitude) OVER w AS lat, lag(longitude) OVER w AS lng FROM transport_trip_points WHERE trip_id = p_trip_id WINDOW w AS (ORDER BY at)) p)
  WHERE id = p_trip_id;
END;
$$;

-- =====================================================================
-- 3. The watch
-- =====================================================================

-- A warning of the watch. p_since is when the trouble began: there is one warning for it, also when
-- someone has closed that one.
CREATE OR REPLACE FUNCTION public.transport_warn(p_trip transport_trips, p_kind TEXT, p_is_urgent BOOLEAN, p_since TIMESTAMPTZ, p_message TEXT, p_latitude DOUBLE PRECISION DEFAULT NULL, p_longitude DOUBLE PRECISION DEFAULT NULL)
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  INSERT INTO transport_alerts (school_id, kind, is_urgent, trip_id, bus_id, message, latitude, longitude)
  SELECT p_trip.school_id, p_kind, p_is_urgent, p_trip.id, p_trip.bus_id, p_message, p_latitude, p_longitude
  WHERE NOT EXISTS (SELECT 1 FROM transport_alerts a WHERE a.trip_id = p_trip.id AND a.kind = p_kind AND a.created_at >= p_since)
  ON CONFLICT DO NOTHING
$$;
CREATE OR REPLACE FUNCTION public.transport_is_over(p_trip_id UUID, p_kinds TEXT[], p_note TEXT)
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$ UPDATE transport_alerts SET closed_at = now(), note = p_note WHERE trip_id = p_trip_id AND kind = ANY (p_kinds) AND closed_at IS NULL $$;

-- Looks at one trip.
--   p_by_clock  false: a phone has just sent something. It may be the first part of what it kept for
--               an hour without signal, so then nobody is warned about what the rest may solve
CREATE OR REPLACE FUNCTION public.transport_watch_trip(p_trip_id UUID, p_by_clock BOOLEAN)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  t        transport_trips;
  v_bus    TEXT;
  v_on     INT;
  v_many   TEXT;
  v_last   transport_trip_points;
  v_near   BOOLEAN; -- the last place. NULL: nobody can tell
  v_back   TIMESTAMPTZ;
  v_first  TIMESTAMPTZ;
  v_end    TIMESTAMPTZ;
BEGIN
  -- The bus too, as sync_transport_trip() does. Who has it now looks at the trip themselves.
  SELECT b.name INTO v_bus FROM transport_buses b JOIN transport_trips x ON x.bus_id = b.id WHERE x.id = p_trip_id FOR UPDATE OF b SKIP LOCKED;
  IF NOT FOUND THEN RETURN; END IF;
  SELECT * INTO t FROM transport_trips WHERE id = p_trip_id FOR UPDATE SKIP LOCKED;
  IF NOT FOUND THEN RETURN; END IF;
  SELECT count(*) INTO v_on FROM transport_trip_learners WHERE trip_id = t.id AND state = 'onBoard';
  v_many := CASE v_on WHEN 1 THEN '1 learner' ELSE v_on || ' learners' END;

  -- A clock that runs ahead does not count.
  SELECT * INTO v_last FROM transport_trip_points WHERE trip_id = t.id AND at <= now() + interval '2 minutes' ORDER BY at DESC LIMIT 1;

  v_near := CASE WHEN v_last.at IS NOT NULL THEN transport_on_route(t.school_id, t.route_id, v_last.latitude, v_last.longitude) END;

  -- In the morning the bus is on its route once it is at a stop, and at school when it comes there
  -- after that: it may have spent the night at school. In the afternoon it begins at school.
  IF t.reached_at IS NULL THEN
    IF t.half = 'morning' THEN
      SELECT min(p.at) INTO t.reached_at FROM transport_trip_points p WHERE p.trip_id = t.id
        AND EXISTS (SELECT 1 FROM transport_stops s WHERE s.route_id = t.route_id AND s.is_active AND transport_metres(p.latitude, p.longitude, s.latitude, s.longitude) <= 300);
      t.reached_at := least(t.reached_at, (SELECT min(e.happened_at) FROM transport_trip_events e WHERE e.trip_id = t.id AND e.kind = 'boarded'));
    ELSIF v_near THEN
      t.reached_at := v_last.at;
    ELSIF NOT v_near THEN
      SELECT p.at INTO t.reached_at FROM transport_trip_points p WHERE p.trip_id = t.id AND transport_on_route(t.school_id, t.route_id, p.latitude, p.longitude) ORDER BY p.at LIMIT 1;
    END IF;
  END IF;
  IF t.half = 'morning' AND t.school_at IS NULL AND t.reached_at IS NOT NULL THEN
    SELECT min(p.at) INTO t.school_at FROM transport_trip_points p JOIN transport_settings x ON x.school_id = t.school_id
    WHERE p.trip_id = t.id AND p.at > t.reached_at AND transport_metres(p.latitude, p.longitude, x.latitude, x.longitude) <= 200;
  END IF;

  IF t.state <> 'active' THEN
    UPDATE transport_trips SET reached_at = t.reached_at, school_at = t.school_at, off_since = NULL WHERE id = t.id;
    PERFORM transport_is_over(t.id, ARRAY['off_route', 'no_signal', 'overdue'], 'The trip has ended');
    -- One from before the end is over. That someone was still marked when the trip ended is a new
    -- one, and it stays until a person says what was done.
    UPDATE transport_alerts SET closed_at = now(), note = CASE v_on WHEN 0 THEN 'Everyone was marked off the bus' ELSE 'The trip has ended' END WHERE trip_id = t.id AND kind = 'left_on_bus' AND closed_at IS NULL AND created_at < t.ended_at;
    IF v_on > 0 THEN PERFORM transport_warn(t, 'left_on_bus', true, t.ended_at, format('%s ended its trip with %s still marked on board', v_bus, v_many)); END IF;
    RETURN;
  END IF;

  -- No signal.
  IF v_last.at > now() - interval '15 minutes' THEN
    PERFORM transport_is_over(t.id, ARRAY['no_signal'], 'It says where it is again');
  ELSIF p_by_clock AND greatest(t.started_at, v_last.at) <= now() - interval '15 minutes' THEN
    PERFORM transport_warn(t, 'no_signal', false, greatest(t.started_at, v_last.at),
      CASE WHEN v_last.at IS NULL THEN format('%s started at %s, and nobody knows where it is', v_bus, transport_clock(t.started_at)) ELSE format('Nobody knows where %s is since %s', v_bus, transport_clock(v_last.at)) END, v_last.latitude, v_last.longitude);
  END IF;

  -- Off the route: it began with the first reading after the last one that was on it.
  IF v_last.at IS NOT NULL THEN
    IF v_near IS NOT FALSE OR t.reached_at IS NULL THEN
      t.off_since := NULL;
      IF v_near THEN PERFORM transport_is_over(t.id, ARRAY['off_route'], 'The bus is back on its route'); END IF;
    ELSE
      IF t.off_since IS NULL THEN
        SELECT p.at INTO v_back FROM transport_trip_points p WHERE p.trip_id = t.id AND p.at <= v_last.at AND transport_on_route(t.school_id, t.route_id, p.latitude, p.longitude) ORDER BY p.at DESC LIMIT 1;
        SELECT min(p.at) INTO t.off_since FROM transport_trip_points p WHERE p.trip_id = t.id AND p.at > greatest(COALESCE(v_back, '-infinity'), t.reached_at);
      END IF;
      -- Up to now, and not to the last reading: a bus that stands still says less often where it is.
      IF t.off_since <= now() - interval '3 minutes' AND v_last.at > now() - interval '5 minutes' THEN
        PERFORM transport_warn(t, 'off_route', true, t.off_since, format('%s has been away from its route since %s', v_bus, transport_clock(t.off_since)), v_last.latitude, v_last.longitude);
      END IF;
    END IF;
  END IF;

  -- At school, and someone is still marked on board.
  IF v_on = 0 THEN
    PERFORM transport_is_over(t.id, ARRAY['left_on_bus'], 'Everyone was marked off the bus');
  ELSIF t.half = 'morning' AND t.school_at <= now() - interval '5 minutes' AND (p_by_clock OR v_last.at > now() - interval '5 minutes') THEN
    PERFORM transport_warn(t, 'left_on_bus', true, t.school_at, format('%s reached school at %s, and %s still marked on board', v_bus, transport_clock(t.school_at), v_many || CASE v_on WHEN 1 THEN ' is' ELSE ' are' END));
  END IF;

  -- Still going. A trip that began late gets as long as the timetable takes.
  IF p_by_clock THEN
    SELECT min(transport_due(t.day, x.at)), max(transport_due(t.day, x.at)) INTO v_first, v_end
    FROM (SELECT CASE t.half WHEN 'morning' THEN s.morning ELSE s.afternoon END AS at FROM transport_stops s WHERE s.route_id = t.route_id AND s.is_active
          UNION ALL SELECT CASE t.half WHEN 'morning' THEN s.arrive_at ELSE s.leave_at END FROM transport_settings s WHERE s.school_id = t.school_id) x;
    v_end := COALESCE(greatest(v_end, t.started_at + (v_end - v_first)), t.started_at + interval '2 hours');
    IF v_end <= now() - interval '1 hour' THEN
      PERFORM transport_warn(t, 'overdue', v_on > 0, t.started_at, format('The %s trip of %s should have ended by %s, and is still going%s', t.half, v_bus, transport_clock(v_end), CASE WHEN v_on > 0 THEN format(', with %s on board', v_many) ELSE '' END));
    END IF;
  END IF;

  UPDATE transport_trips SET reached_at = t.reached_at, school_at = t.school_at, off_since = t.off_since, watched_at = CASE WHEN p_by_clock THEN now() ELSE watched_at END WHERE id = t.id;
END;
$$;

-- Looks at every trip that is under way, of one school or of all. One that goes wrong does not stop
-- the others.
CREATE OR REPLACE FUNCTION public.transport_watch(p_school_id UUID DEFAULT NULL)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id UUID;
BEGIN
  FOR v_id IN SELECT id FROM transport_trips WHERE state = 'active' AND (p_school_id IS NULL OR school_id = p_school_id) AND day >= transport_today() - 7
              AND (watched_at IS NULL OR watched_at < now() - interval '30 seconds') ORDER BY id LOOP
    BEGIN
      PERFORM transport_watch_trip(v_id, true);
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'Trip % was not looked at: %', v_id, SQLERRM;
    END;
  END LOOP;
END;
$$;

-- Deletes where the buses were, more than 90 days ago. Times, and who rode, stay.
CREATE OR REPLACE FUNCTION public.transport_tidy(p_school_id UUID DEFAULT NULL)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ids UUID[];
  v_n   INT;
BEGIN
  WITH old AS (
    UPDATE transport_trips SET has_track = false WHERE has_track AND day < transport_today() - 90 AND (p_school_id IS NULL OR school_id = p_school_id) RETURNING id
  ) SELECT array_agg(id) INTO v_ids FROM old;
  DELETE FROM transport_trip_points WHERE trip_id = ANY (v_ids);
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END;
$$;

-- After each time that a phone has sent something. Whatever goes wrong here never keeps a trip from
-- being saved.
CREATE OR REPLACE FUNCTION public.transport_heard()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM transport_tidy(NEW.school_id);
  ELSE
    PERFORM transport_watch_trip(NEW.id, false);
    IF NEW.ended_at IS NOT NULL THEN PERFORM transport_sum_up(NEW.id); END IF;
  END IF;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'Trip % was not looked at: %', NEW.id, SQLERRM;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS transport_trips_begun ON public.transport_trips;
CREATE TRIGGER transport_trips_begun AFTER INSERT ON public.transport_trips FOR EACH ROW EXECUTE FUNCTION public.transport_heard();
DROP TRIGGER IF EXISTS transport_trips_heard ON public.transport_trips;
CREATE TRIGGER transport_trips_heard AFTER UPDATE OF heard_at ON public.transport_trips FOR EACH ROW EXECUTE FUNCTION public.transport_heard();

-- =====================================================================
-- 4. What the office reads
-- =====================================================================

-- Every bus now: where it is, how it goes, and the routes to draw. A bus that is not on a trip shows
-- where its last trip of today ended, and nothing of where it is after that.
CREATE OR REPLACE FUNCTION public.get_transport_live(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM transport_check(p_school_id, 'transport.see');
  PERFORM transport_watch(p_school_id);
  RETURN jsonb_build_object(
    'now', now(),
    'school', (SELECT jsonb_build_object('name', s.school_name, 'latitude', x.latitude, 'longitude', x.longitude) FROM school_registrations s LEFT JOIN transport_settings x ON x.school_id = s.id WHERE s.id = p_school_id),
    'routes', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'stops', (
                 SELECT COALESCE(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'latitude', t.latitude, 'longitude', t.longitude) ORDER BY t.place), '[]') FROM transport_stops t WHERE t.route_id = r.id AND t.is_active)) ORDER BY lower(r.name)), '[]')
               FROM transport_routes r WHERE r.school_id = p_school_id AND r.is_active AND EXISTS (SELECT 1 FROM transport_buses b WHERE b.route_id = r.id AND b.is_active)),
    'buses', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('id', b.id, 'name', b.name, 'plate', b.plate, 'route_id', COALESCE(t.route_id, b.route_id),
        'crew', (SELECT COALESCE(jsonb_agg(jsonb_build_object('name', st.full_name, 'job', c.job, 'phone', st.phone) ORDER BY c.job), '[]') FROM transport_crew c JOIN staff st ON st.id = c.staff_id WHERE c.bus_id = b.id),
        'trip', CASE WHEN t.id IS NOT NULL THEN jsonb_build_object('id', t.id, 'day', t.day, 'half', t.half, 'school_at', t.school_at,
          'next', CASE WHEN t.state = 'active' THEN COALESCE(n.name, CASE WHEN t.half = 'morning' AND t.heard_at IS NOT NULL THEN 'School' END) END,
          -- By the timetable, and by what the phone said when it was last heard. It is there already
          -- when it says no time.
          'late', CASE WHEN t.state = 'active' AND t.school_at IS NOT NULL THEN transport_late(transport_due(t.day, x.arrive_at), t.school_at) WHEN t.state = 'active' AND t.heard_at IS NOT NULL THEN transport_late(transport_due(t.day, CASE t.half WHEN 'morning' THEN CASE WHEN t.next_stop_id IS NULL THEN x.arrive_at ELSE n.morning END ELSE n.afternoon END),
            greatest(now(), t.heard_at + make_interval(mins => COALESCE(t.eta_minutes, 0)))) ELSE t.late_minutes END) || transport_half(b.id, t.day, t.half) END,
        'place', CASE WHEN p.at IS NOT NULL THEN jsonb_build_object('latitude', p.latitude, 'longitude', p.longitude, 'heading', p.heading, 'speed', p.speed, 'at', p.at) END) ORDER BY lower(b.name)), '[]')
      FROM transport_buses b
      LEFT JOIN LATERAL (SELECT * FROM transport_trips o WHERE o.bus_id = b.id AND (o.day = transport_today() OR (o.state = 'active' AND o.day >= transport_today() - 1)) ORDER BY o.state = 'active' DESC, o.started_at DESC LIMIT 1) t ON true
      LEFT JOIN transport_stops n ON n.id = t.next_stop_id
      LEFT JOIN transport_settings x ON x.school_id = b.school_id
      LEFT JOIN LATERAL (SELECT * FROM transport_trip_points q WHERE q.trip_id = t.id ORDER BY q.at DESC LIMIT 1) p ON true
      WHERE b.school_id = p_school_id AND (b.is_active OR t.id IS NOT NULL)),
    'alerts', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', a.id, 'kind', a.kind, 'is_urgent', a.is_urgent, 'message', a.message, 'bus_id', a.bus_id, 'trip_id', a.trip_id, 'latitude', a.latitude, 'longitude', a.longitude, 'created_at', a.created_at, 'closed_at', NULL)
                 ORDER BY a.is_urgent DESC, a.created_at DESC), '[]') FROM transport_alerts a WHERE a.school_id = p_school_id AND a.closed_at IS NULL));
END;
$$;

-- Where a bus went on one trip: its stops, and what happened. get_transport_trip() has the learners.
--   p_with_points  the readings too, to play it back: [seconds, latitude, longitude, heading]
CREATE OR REPLACE FUNCTION public.get_transport_track(p_school_id UUID, p_trip_id UUID, p_with_points BOOLEAN)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  t transport_trips;
BEGIN
  PERFORM transport_check(p_school_id, 'transport.see');
  SELECT * INTO t FROM transport_trips WHERE id = p_trip_id AND school_id = p_school_id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  RETURN jsonb_build_object('id', t.id, 'late', t.late_minutes, 'metres', t.metres, 'school_at', t.school_at, 'has_track', t.has_track,
    'school', (SELECT jsonb_build_object('latitude', x.latitude, 'longitude', x.longitude) FROM transport_settings x WHERE x.school_id = p_school_id),
    'stops', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', s.stop_id, 'name', s.name, 'latitude', s.latitude, 'longitude', s.longitude, 'due_at', s.due_at, 'arrived_at', s.arrived_at, 'late', transport_late(s.due_at, s.arrived_at)) ORDER BY s.place), '[]')
              FROM (SELECT k.place, k.stop_id, k.name, k.latitude, k.longitude, k.due_at, k.arrived_at FROM transport_trip_stops k WHERE k.trip_id = t.id
                    UNION ALL SELECT a.* FROM transport_arrivals(t.id) a WHERE NOT EXISTS (SELECT 1 FROM transport_trip_stops k WHERE k.trip_id = t.id)) s),
    'warnings', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', a.id, 'kind', a.kind, 'is_urgent', a.is_urgent, 'message', a.message, 'created_at', a.created_at, 'closed_at', a.closed_at, 'note', a.note) ORDER BY a.created_at), '[]') FROM transport_alerts a WHERE a.trip_id = t.id),
    'events', CASE WHEN p_with_points THEN (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', e.id, 'student_id', e.student_id, 'kind', e.kind, 'method', e.method, 'at', e.happened_at, 'seq', e.seq, 'undoes', e.undoes, 'stop', COALESCE(s.name, 'School')) ORDER BY e.seq, e.happened_at), '[]')
                 FROM transport_trip_events e LEFT JOIN transport_stops s ON s.id = e.stop_id WHERE e.trip_id = t.id) END,
    'points', CASE WHEN p_with_points THEN (SELECT COALESCE(jsonb_agg(jsonb_build_array(extract(epoch FROM p.at)::bigint, round(p.latitude::numeric, 5), round(p.longitude::numeric, 5), round(p.heading)) ORDER BY p.at), '[]') FROM transport_trip_points p WHERE p.trip_id = t.id) END);
END;
$$;

-- The trips of some days, the latest first.
CREATE OR REPLACE FUNCTION public.get_transport_trips(p_school_id UUID, p_from DATE, p_to DATE)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM transport_check(p_school_id, 'transport.see');
  IF p_from IS NULL OR p_to IS NULL OR p_to < p_from OR p_to > p_from + 92 THEN RAISE EXCEPTION 'Choose the days again: three months at most'; END IF;
  RETURN (
    SELECT COALESCE(jsonb_agg(jsonb_build_object('id', t.id, 'day', t.day, 'half', t.half, 'state', t.state, 'bus_id', b.id, 'bus', b.name, 'route', r.name, 'started_at', t.started_at, 'ended_at', t.ended_at, 'late', t.late_minutes, 'metres', t.metres,
      'crew', (SELECT st.full_name FROM staff st WHERE st.auth_user_id = t.started_by AND st.school_id = p_school_id),
      'all', q.n, 'rode', q.rode, 'absent', q.absent, 'expected', q.expected, 'on_board', q.on_board, 'warnings', (SELECT count(*) FROM transport_alerts a WHERE a.trip_id = t.id)) ORDER BY t.day DESC, t.started_at DESC, t.id), '[]')
    FROM transport_trips t JOIN transport_buses b ON b.id = t.bus_id LEFT JOIN transport_routes r ON r.id = t.route_id
    CROSS JOIN LATERAL (SELECT count(*) AS n, count(*) FILTER (WHERE l.state IN ('onBoard', 'dropped')) AS rode, count(*) FILTER (WHERE l.state = 'absent') AS absent, count(*) FILTER (WHERE l.state = 'expected') AS expected, count(*) FILTER (WHERE l.state = 'onBoard') AS on_board
                        FROM transport_trip_learners l WHERE l.trip_id = t.id) q
    WHERE t.school_id = p_school_id AND t.day BETWEEN p_from AND p_to
  );
END;
$$;

-- Every warning that is open, and those of some days that are closed.
CREATE OR REPLACE FUNCTION public.get_transport_warnings(p_school_id UUID, p_from DATE, p_to DATE)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM transport_check(p_school_id, 'transport.see');
  IF p_from IS NULL OR p_to IS NULL OR p_to < p_from OR p_to > p_from + 92 THEN RAISE EXCEPTION 'Choose the days again: three months at most'; END IF;
  PERFORM transport_watch(p_school_id);
  RETURN (
    SELECT COALESCE(jsonb_agg(jsonb_build_object('id', a.id, 'kind', a.kind, 'is_urgent', a.is_urgent, 'message', a.message, 'trip_id', a.trip_id, 'bus', b.name, 'latitude', a.latitude, 'longitude', a.longitude, 'created_at', a.created_at,
      'closed_at', a.closed_at, 'note', a.note, 'closed_by', (SELECT st.full_name FROM staff st WHERE st.auth_user_id = a.closed_by AND st.school_id = p_school_id)) ORDER BY a.closed_at IS NOT NULL, CASE WHEN a.closed_at IS NULL THEN a.is_urgent END DESC, a.created_at DESC), '[]')
    FROM transport_alerts a LEFT JOIN transport_buses b ON b.id = a.bus_id
    WHERE a.school_id = p_school_id AND (a.closed_at IS NULL OR (a.created_at >= transport_due(p_from, '00:00') AND a.created_at < transport_due(p_to + 1, '00:00'))));
END;
$$;

-- =====================================================================
-- 5. What the office changes
-- =====================================================================

-- Ends a trip that no phone ends any more: it broke, or was lost. What that phone still has is
-- taken when it comes. Who is still marked on board is a warning to answer.
CREATE OR REPLACE FUNCTION public.end_transport_trip(p_school_id UUID, p_trip_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  t     transport_trips;
  v_bus TEXT;
BEGIN
  PERFORM transport_check(p_school_id, 'transport.edit');
  SELECT b.name INTO v_bus FROM transport_buses b JOIN transport_trips x ON x.bus_id = b.id WHERE x.id = p_trip_id AND x.school_id = p_school_id FOR UPDATE OF b;
  SELECT * INTO t FROM transport_trips WHERE id = p_trip_id AND school_id = p_school_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'This trip was not found' USING ERRCODE = '42501'; END IF;
  IF t.ended_at IS NOT NULL THEN RETURN; END IF;
  IF t.heard_at > now() - interval '10 minutes' THEN RAISE EXCEPTION 'The phone on this bus still answers. Its crew ends the trip'; END IF;
  UPDATE transport_trips SET ended_at = now(), state = CASE WHEN EXISTS (SELECT 1 FROM transport_trip_learners WHERE trip_id = t.id AND state = 'onBoard') THEN 'alert' ELSE 'completed' END WHERE id = t.id;
  PERFORM transport_watch_trip(t.id, false);
  PERFORM transport_sum_up(t.id);
  INSERT INTO fee_audit_logs (school_id, actor_id, action, entity, entity_id, before, after)
  VALUES (t.school_id, auth.uid(), 'update', 'transport_trips', t.id, jsonb_build_object('closed_at', NULL), jsonb_build_object('name', format('%s, %s of %s', v_bus, t.half, to_char(t.day, 'FMDD FMMonth YYYY')), 'closed_at', now()));
END;
$$;

-- =====================================================================
-- 6. Who may call what, and when the watch runs
-- =====================================================================

DO $$
DECLARE
  f RECORD;
BEGIN
  FOR f IN SELECT p.oid::regprocedure AS name, p.proname FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname ~ '(^|_)transport(_|$)' LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.name);
    IF f.proname NOT LIKE 'transport\_%' THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f.name); END IF;
  END LOOP;
  -- Every minute, and at half past one at night.
  IF to_regprocedure('cron.schedule(text, text, text)') IS NOT NULL THEN
    PERFORM cron.schedule('transport-watch', '* * * * *', 'SELECT public.transport_watch()');
    PERFORM cron.schedule('transport-tidy', '30 22 * * *', $cron$SELECT public.transport_tidy(); DELETE FROM cron.job_run_details WHERE end_time < now() - interval '7 days'$cron$);
  END IF;
END;
$$;

NOTIFY pgrst, 'reload schema';
