-- Sports, step 3: training and care. Venues, training sessions and their registers, athletes who
-- are not fit, and warnings when a child trains too much.
--
--   sport_venues        a ground, a pool or a hall, and how many squads fit there at once
--   sport_sessions      one training of one squad: the day, the time, the venue and how hard
--   sport_attendance    the register of a session
--   sport_unfit         an athlete who is not fit: since when, until when, what they must not do
--   sport_health        what kind of trouble it is
--   sport_health_notes  what was noted about it, line by line
--
-- Health is kept apart. Nobody reads sport_unfit, sport_health or sport_health_notes straight:
-- everything goes through the functions below. A coach is told until when, and what their athlete
-- must not do. What the trouble is goes only to who has "sports.health": Full control.
--
-- After a knock to the head an athlete is out until the head of sports records who cleared them,
-- and never before the days that the school sets are over: 21 at least, which is what the
-- guidance for school and club sport in the United Kingdom says of competition.
--
-- A record of not fit is not changed. It ends on its day, is cleared, or is taken back.
--
-- Safe to run again. Run it after 20270102100000.

-- =====================================================================
-- 1. Who may do what
-- =====================================================================

INSERT INTO public.access_levels (department, level, abilities) VALUES
  ('sports', 'full', '{sports.own,sports.see,sports.edit,sports.setup,sports.nominate,sports.health}')
ON CONFLICT (department, level) DO UPDATE SET abilities = EXCLUDED.abilities;

-- =====================================================================
-- 2. The tables
-- =====================================================================

-- When the warnings come, and how long a knock to the head keeps someone out.
ALTER TABLE public.sport_settings ADD COLUMN IF NOT EXISTS weekly_hours INT NOT NULL DEFAULT 16 CHECK (weekly_hours BETWEEN 4 AND 40);
ALTER TABLE public.sport_settings ADD COLUMN IF NOT EXISTS jump_percent INT NOT NULL DEFAULT 50 CHECK (jump_percent BETWEEN 10 AND 300);
ALTER TABLE public.sport_settings ADD COLUMN IF NOT EXISTS head_days    INT NOT NULL DEFAULT 21 CHECK (head_days BETWEEN 21 AND 90);

CREATE TABLE IF NOT EXISTS public.sport_venues (
  id         UUID PRIMARY KEY,                       -- made by the app
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  name       TEXT NOT NULL CHECK (name <> ''),
  holds      INT NOT NULL DEFAULT 1 CHECK (holds BETWEEN 1 AND 10), -- how many squads at the same time
  is_active  BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID
);
CREATE UNIQUE INDEX IF NOT EXISTS sport_venues_name ON public.sport_venues (school_id, lower(name));

CREATE TABLE IF NOT EXISTS public.sport_sessions (
  id           UUID PRIMARY KEY,                     -- made by the app, or worked out from what it made
  school_id    UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  squad_id     UUID NOT NULL REFERENCES sport_squads(id) ON DELETE CASCADE,
  day          DATE NOT NULL,
  starts       TIME NOT NULL,
  minutes      INT NOT NULL CHECK (minutes BETWEEN 10 AND 480),
  venue_id     UUID REFERENCES sport_venues(id),
  effort       TEXT NOT NULL DEFAULT 'moderate' CHECK (effort IN ('light', 'moderate', 'hard')),
  note         TEXT CHECK (length(note) <= 200),
  batch_id     UUID NOT NULL,                        -- the first of a weekly run. Alone: itself
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by   UUID,
  cancelled_at TIMESTAMPTZ,                          -- called off: it takes no ground and counts for nothing
  cancelled_by UUID
);
CREATE INDEX IF NOT EXISTS sport_sessions_day ON public.sport_sessions (school_id, day);
CREATE INDEX IF NOT EXISTS sport_sessions_squad ON public.sport_sessions (squad_id, day);
CREATE INDEX IF NOT EXISTS sport_sessions_venue ON public.sport_sessions (venue_id, day);
CREATE INDEX IF NOT EXISTS sport_sessions_batch ON public.sport_sessions (batch_id);

CREATE TABLE IF NOT EXISTS public.sport_attendance (
  session_id UUID NOT NULL REFERENCES sport_sessions(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  status     TEXT NOT NULL CHECK (status IN ('present', 'late', 'absent', 'excused')),
  marked_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  marked_by  UUID,
  PRIMARY KEY (session_id, student_id)
);
CREATE INDEX IF NOT EXISTS sport_attendance_student ON public.sport_attendance (student_id);

CREATE TABLE IF NOT EXISTS public.sport_unfit (
  id            UUID PRIMARY KEY,                    -- made by the app
  school_id     UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  student_id    UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  from_day      DATE NOT NULL,
  until_day     DATE CHECK (until_day >= from_day),  -- the last day out. NULL: until cleared
  earliest_back DATE,                                -- never back before this day
  restriction   TEXT NOT NULL CHECK (restriction <> '' AND length(restriction) <= 200), -- what they must not do
  recorded_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  recorded_by   UUID,
  cleared_on    DATE,                                -- from this day they are fit again
  cleared_name  TEXT,                                -- who said so: a doctor, a clinical officer
  cleared_at    TIMESTAMPTZ,
  cleared_by    UUID,                                -- who wrote it down
  withdrawn_at  TIMESTAMPTZ,                         -- taken back: it was a mistake
  withdrawn_by  UUID
);
CREATE INDEX IF NOT EXISTS sport_unfit_school ON public.sport_unfit (school_id, student_id);

CREATE TABLE IF NOT EXISTS public.sport_health (
  unfit_id  UUID PRIMARY KEY REFERENCES sport_unfit(id) ON DELETE CASCADE,
  school_id UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  kind      TEXT NOT NULL CHECK (kind IN ('injury', 'head', 'illness', 'other')),
  sport_id  UUID REFERENCES sports(id)               -- where it happened, if it was in sport
);

CREATE TABLE IF NOT EXISTS public.sport_health_notes (
  id        UUID PRIMARY KEY,                        -- made by the app
  school_id UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  unfit_id  UUID NOT NULL REFERENCES sport_unfit(id) ON DELETE CASCADE,
  note      TEXT NOT NULL CHECK (note <> '' AND length(note) <= 500),
  noted_at  TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  noted_by  UUID
);
CREATE INDEX IF NOT EXISTS sport_health_notes_unfit ON public.sport_health_notes (unfit_id);

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['sport_venues', 'sport_sessions', 'sport_attendance'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_read', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (school_id IN (SELECT public.my_schools(''sports.see'')))', t || '_read', t);
  END LOOP;
  -- Health: no rule, and no right to read. Only the functions below.
  FOREACH t IN ARRAY ARRAY['sport_unfit', 'sport_health', 'sport_health_notes'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
  END LOOP;
END;
$$;

-- =====================================================================
-- 3. What the functions share. Nobody can call these from outside
-- =====================================================================

-- "Netball, Under 17 girls"
CREATE OR REPLACE FUNCTION public.sport_squad_words(p_squad_id UUID)
RETURNS TEXT LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT p.name || ', ' || q.name || CASE q.gender WHEN 'mixed' THEN '' ELSE ' ' || q.gender END
  FROM sport_squads q JOIN sports p ON p.id = q.sport_id WHERE q.id = p_squad_id
$$;

-- The minutes after midnight of a time of day.
CREATE OR REPLACE FUNCTION public.sport_minute(p_time TIME)
RETURNS INT LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT (EXTRACT(HOUR FROM p_time) * 60 + EXTRACT(MINUTE FROM p_time))::int $$;

-- "16:00 to 17:30"
CREATE OR REPLACE FUNCTION public.sport_hours_words(p_starts TIME, p_minutes INT)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT to_char(p_starts, 'HH24:MI') || ' to ' || to_char(p_starts + make_interval(mins => p_minutes), 'HH24:MI') $$;

-- The learners who were in a squad on a day.
CREATE OR REPLACE FUNCTION public.sport_members_on(p_school_id UUID, p_squad_id UUID, p_day DATE)
RETURNS SETOF UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT DISTINCT m.student_id FROM sport_squad_members m
  JOIN students s ON s.id = m.student_id AND s.school_id = p_school_id AND COALESCE(s.status, 'Active') = 'Active'
  WHERE m.squad_id = p_squad_id AND m.joined_on <= p_day AND (m.left_on IS NULL OR m.left_on >= p_day)
$$;

-- The last day that a record keeps someone out. NULL: until they are cleared.
CREATE OR REPLACE FUNCTION public.sport_unfit_last(p_cleared_on DATE, p_until DATE)
RETURNS DATE LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT LEAST(p_cleared_on - 1, p_until) $$; -- LEAST passes over what is not there

-- What the records say of one learner on one day, for who may not know more.
CREATE OR REPLACE FUNCTION public.sport_out_on(p_school_id UUID, p_student_id UUID, p_day DATE)
RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object('from_day', u.from_day, 'last_day', sport_unfit_last(u.cleared_on, u.until_day),
    'earliest_back', u.earliest_back, 'restriction', u.restriction) ORDER BY u.from_day), '[]')
  FROM sport_unfit u
  WHERE u.school_id = p_school_id AND u.student_id = p_student_id AND u.withdrawn_at IS NULL
    AND u.from_day <= p_day AND COALESCE(sport_unfit_last(u.cleared_on, u.until_day), 'infinity') >= p_day
$$;

-- One record of not fit. p_health: with what the trouble is, and what was noted.
CREATE OR REPLACE FUNCTION public.sport_record(p_record public.sport_unfit, p_health BOOLEAN)
RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT jsonb_build_object('id', p_record.id, 'student_id', p_record.student_id, 'from_day', p_record.from_day, 'until_day', p_record.until_day,
    'earliest_back', p_record.earliest_back, 'last_day', sport_unfit_last(p_record.cleared_on, p_record.until_day), 'restriction', p_record.restriction,
    'cleared_on', p_record.cleared_on, 'cleared_name', p_record.cleared_name, 'recorded_on', sport_day_of(p_record.recorded_at),
    'recorded_by', (SELECT full_name FROM staff WHERE auth_user_id = p_record.recorded_by AND school_id = p_record.school_id LIMIT 1),
    -- Who wrote it down may take it back that day. Not after a knock to the head.
    'may_withdraw', p_health OR COALESCE(p_record.recorded_by = auth.uid() AND sport_day_of(p_record.recorded_at) = sport_today() AND p_record.cleared_on IS NULL
      AND EXISTS (SELECT 1 FROM sport_health h WHERE h.unfit_id = p_record.id AND h.kind <> 'head'), false),
    'health', CASE WHEN p_health THEN (
      SELECT jsonb_build_object('kind', h.kind, 'sport', p.name, 'notes', (
        SELECT COALESCE(jsonb_agg(jsonb_build_object('note', n.note, 'on', sport_day_of(n.noted_at),
          'by', (SELECT full_name FROM staff WHERE auth_user_id = n.noted_by AND school_id = n.school_id LIMIT 1)) ORDER BY n.noted_at), '[]')
        FROM sport_health_notes n WHERE n.unfit_id = p_record.id))
      FROM sport_health h LEFT JOIN sports p ON p.id = h.sport_id WHERE h.unfit_id = p_record.id) END)
$$;

-- How much these learners train: the week of p_day (Monday to Sunday) and the four before it.
-- A session counts for who was in the squad that day, unless the register says away. What is
-- planned for later in the week counts too, so that a warning comes before the week is over. A
-- day they are not fit counts only if the register has them there.
--   over    more hours this week than their age, or than the school's limit
--   jump    much more than in the weeks before (two of them at least had training)
--   missed  away from the last three sessions that they were marked for
CREATE OR REPLACE FUNCTION public.sport_load(p_school_id UUID, p_day DATE, p_students UUID[])
RETURNS TABLE (student_id UUID, age INT, cap INT, hours NUMERIC, usual NUMERIC, over BOOLEAN, jump BOOLEAN, missed BOOLEAN)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  WITH limits AS (
    SELECT COALESCE(max(t.weekly_hours), 16) AS cap, COALESCE(max(t.jump_percent), 50) AS jump FROM sport_settings t WHERE t.school_id = p_school_id
  ), this_week AS (
    SELECT date_trunc('week', p_day)::date AS monday
  ), held AS (
    SELECT DISTINCT m.student_id, s.id, s.day, s.minutes
    FROM sport_squad_members m
    CROSS JOIN this_week w
    JOIN sport_sessions s ON s.squad_id = m.squad_id AND s.school_id = p_school_id AND s.cancelled_at IS NULL
      AND s.day BETWEEN w.monday - 28 AND w.monday + 6 AND s.day >= m.joined_on AND (m.left_on IS NULL OR s.day <= m.left_on)
    WHERE m.student_id = ANY (p_students)
  ), trained AS (
    SELECT h.student_id, date_trunc('week', h.day)::date AS monday, sum(h.minutes) AS minutes
    FROM held h
    LEFT JOIN sport_attendance a ON a.session_id = h.id AND a.student_id = h.student_id
    WHERE a.status IN ('present', 'late') OR (a.status IS NULL AND NOT EXISTS (SELECT 1 FROM sport_unfit u
      WHERE u.school_id = p_school_id AND u.student_id = h.student_id AND u.withdrawn_at IS NULL
        AND h.day >= u.from_day AND COALESCE(h.day <= sport_unfit_last(u.cleared_on, u.until_day), true)))
    GROUP BY 1, 2
  ), weeks AS (
    SELECT x.id AS student_id,
      COALESCE(sum(t.minutes) FILTER (WHERE t.monday = w.monday), 0) / 60.0 AS hours,
      COALESCE(sum(t.minutes) FILTER (WHERE t.monday < w.monday), 0) / 240.0 AS usual, -- a week, over four weeks
      count(t.monday) FILTER (WHERE t.monday < w.monday) AS earlier
    FROM unnest(p_students) AS x(id) CROSS JOIN this_week w LEFT JOIN trained t ON t.student_id = x.id
    GROUP BY x.id, w.monday
  )
  SELECT w.student_id, a.years, r.cap::int, round(w.hours, 1), round(w.usual, 1),
    w.hours > LEAST(COALESCE(a.years, r.cap), r.cap),
    w.earlier >= 2 AND w.hours >= w.usual * (1 + r.jump / 100.0) AND w.hours - w.usual >= 3,
    COALESCE((SELECT count(*) = 3 AND bool_and(recent.status = 'absent') FROM (
      SELECT a2.status FROM sport_attendance a2 JOIN sport_sessions s2 ON s2.id = a2.session_id
      WHERE a2.student_id = w.student_id AND a2.school_id = p_school_id AND s2.cancelled_at IS NULL
      ORDER BY s2.day DESC, s2.starts DESC LIMIT 3) AS recent), false)
  FROM weeks w CROSS JOIN limits r
  LEFT JOIN LATERAL (SELECT EXTRACT(YEAR FROM age(p_day, s.date_of_birth))::int AS years FROM students s WHERE s.id = w.student_id) a ON true
$$;

-- One session, as the pages show it. p_may: they may change it and take its register.
CREATE OR REPLACE FUNCTION public.sport_session(p_session public.sport_sessions, p_may BOOLEAN)
RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT jsonb_build_object('id', p_session.id, 'squad_id', q.id, 'sport', p.name, 'name', q.name, 'gender', q.gender, 'day', p_session.day,
    'starts', to_char(p_session.starts, 'HH24:MI'), 'minutes', p_session.minutes, 'venue_id', p_session.venue_id,
    'venue', (SELECT v.name FROM sport_venues v WHERE v.id = p_session.venue_id), 'effort', p_session.effort, 'note', p_session.note,
    'in_run', (SELECT count(*) > 1 FROM sport_sessions x WHERE x.batch_id = p_session.batch_id), 'cancelled', p_session.cancelled_at IS NOT NULL, 'may_work', p_may,
    'members', (SELECT count(*) FROM sport_members_on(p_session.school_id, p_session.squad_id, p_session.day)),
    'marked', (SELECT count(*) FROM sport_attendance a WHERE a.session_id = p_session.id),
    'there', (SELECT count(*) FROM sport_attendance a WHERE a.session_id = p_session.id AND a.status IN ('present', 'late')))
  FROM sport_squads q JOIN sports p ON p.id = q.sport_id WHERE q.id = p_session.squad_id
$$;

-- Why a squad cannot have a venue at a time, or null. p_session: the one that is being booked.
CREATE OR REPLACE FUNCTION public.sport_clash(p_session UUID, p_squad UUID, p_day DATE, p_starts TIME, p_minutes INT, p_venue UUID)
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_from  INT := sport_minute(p_starts);
  v_other sport_sessions;
  v_holds INT;
  v_name  TEXT;
  v_most  INT;
BEGIN
  SELECT * INTO v_other FROM sport_sessions x WHERE x.squad_id = p_squad AND x.day = p_day AND x.cancelled_at IS NULL AND x.id <> p_session
    AND sport_minute(x.starts) < v_from + p_minutes AND v_from < sport_minute(x.starts) + x.minutes ORDER BY x.starts LIMIT 1;
  IF FOUND THEN RETURN format('The squad trains then already, %s', sport_hours_words(v_other.starts, v_other.minutes)); END IF;
  IF p_venue IS NULL THEN RETURN NULL; END IF;
  SELECT holds, name INTO v_holds, v_name FROM sport_venues WHERE id = p_venue;
  -- The most squads that are there at one moment of this time. It can only rise where one begins.
  SELECT max((SELECT count(*) FROM sport_sessions y WHERE y.venue_id = p_venue AND y.day = p_day AND y.cancelled_at IS NULL AND y.id <> p_session
    AND sport_minute(y.starts) <= t.moment AND t.moment < sport_minute(y.starts) + y.minutes))
  INTO v_most
  FROM (SELECT v_from AS moment
        UNION SELECT sport_minute(x.starts) FROM sport_sessions x WHERE x.venue_id = p_venue AND x.day = p_day AND x.cancelled_at IS NULL AND x.id <> p_session
          AND sport_minute(x.starts) > v_from AND sport_minute(x.starts) < v_from + p_minutes) AS t;
  IF v_most < v_holds THEN RETURN NULL; END IF;
  SELECT * INTO v_other FROM sport_sessions x WHERE x.venue_id = p_venue AND x.day = p_day AND x.cancelled_at IS NULL AND x.id <> p_session
    AND sport_minute(x.starts) < v_from + p_minutes AND v_from < sport_minute(x.starts) + x.minutes ORDER BY x.starts LIMIT 1;
  RETURN format('%s is taken then: %s, %s', v_name, sport_squad_words(v_other.squad_id), sport_hours_words(v_other.starts, v_other.minutes));
END;
$$;

-- In the audit log: venues, sessions, a mark that was changed, and who was not fit. What the
-- trouble is, and what an athlete must not do, never go into it.
CREATE OR REPLACE FUNCTION public.sport_training_audit_row()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_old     JSONB := CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END;
  v_new     JSONB := CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END;
  v_row     JSONB := COALESCE(v_new, v_old);
  v_drop    TEXT[] := '{}';
  v_names   JSONB := '{}';
  v_session sport_sessions;
BEGIN
  IF v_old IS NOT DISTINCT FROM v_new OR NOT EXISTS (SELECT 1 FROM school_registrations WHERE id = (v_row ->> 'school_id')::uuid) THEN RETURN NULL; END IF;
  IF TG_TABLE_NAME = 'sport_sessions' THEN
    -- With names, and the time without seconds. What is not there stays not there.
    v_old := v_old || jsonb_build_object('squad', sport_squad_words((v_old ->> 'squad_id')::uuid), 'venue', (SELECT name FROM sport_venues WHERE id = (v_old ->> 'venue_id')::uuid), 'starts', left(v_old ->> 'starts', 5));
    v_new := v_new || jsonb_build_object('squad', sport_squad_words((v_new ->> 'squad_id')::uuid), 'venue', (SELECT name FROM sport_venues WHERE id = (v_new ->> 'venue_id')::uuid), 'starts', left(v_new ->> 'starts', 5));
    v_drop := '{squad_id,venue_id,batch_id,cancelled_by}';
  ELSIF TG_TABLE_NAME = 'sport_attendance' THEN
    SELECT * INTO v_session FROM sport_sessions WHERE id = (v_row ->> 'session_id')::uuid;
    v_names := jsonb_build_object('squad', sport_squad_words(v_session.squad_id), 'day', v_session.day);
    v_drop := '{session_id,marked_at,marked_by}';
  ELSIF TG_TABLE_NAME = 'sport_unfit' THEN
    v_drop := '{restriction,recorded_at,recorded_by,cleared_at,cleared_by,withdrawn_by}';
  END IF;
  INSERT INTO fee_audit_logs (school_id, actor_id, action, entity, entity_id, before, after)
  VALUES ((v_row ->> 'school_id')::uuid, auth.uid(), lower(TG_OP), TG_TABLE_NAME, COALESCE(v_row ->> 'id', v_row ->> 'session_id')::uuid,
    (v_old - v_drop) || v_names, (v_new - v_drop) || v_names);
  RETURN NULL;
END;
$$;

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['sport_venues', 'sport_sessions', 'sport_unfit'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', t || '_audit', t);
    EXECUTE format('CREATE TRIGGER %I AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.sport_training_audit_row()', t || '_audit', t);
  END LOOP;
END;
$$;
-- A register that is taken for the first time is not news. A mark that is changed is.
DROP TRIGGER IF EXISTS sport_attendance_audit ON public.sport_attendance;
CREATE TRIGGER sport_attendance_audit AFTER UPDATE ON public.sport_attendance FOR EACH ROW EXECUTE FUNCTION public.sport_training_audit_row();

-- The log is read in Finance. Who was not fit is for who may see health details, and nobody else.
-- A rule of its own, on top of the log's, so that running an earlier migration again leaves it.
DROP POLICY IF EXISTS sport_health_hidden ON public.fee_audit_logs;
CREATE POLICY sport_health_hidden ON public.fee_audit_logs AS RESTRICTIVE FOR SELECT TO authenticated
  USING (entity <> 'sport_unfit' OR school_id IN (SELECT public.my_schools('sports.health')));

-- =====================================================================
-- 4. What the pages read
-- =====================================================================

-- The venues with what is still to come at each, and the rules for warnings.
CREATE OR REPLACE FUNCTION public.get_sports_venues(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  RETURN jsonb_build_object(
    'venues', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'holds', v.holds, 'is_active', v.is_active,
        'to_come', (SELECT count(*) FROM sport_sessions s WHERE s.venue_id = v.id AND s.day >= sport_today() AND s.cancelled_at IS NULL)) ORDER BY lower(v.name)), '[]')
      FROM sport_venues v WHERE v.school_id = p_school_id),
    'rules', (SELECT jsonb_build_object('weekly_hours', COALESCE(max(t.weekly_hours), 16), 'jump_percent', COALESCE(max(t.jump_percent), 50), 'head_days', COALESCE(max(t.head_days), 21))
      FROM sport_settings t WHERE t.school_id = p_school_id));
END;
$$;

-- The sessions from p_from to p_to of the squads that they may see, with the squads and venues
-- for making new ones.
CREATE OR REPLACE FUNCTION public.get_sports_training(p_school_id UUID, p_from DATE, p_to DATE)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_seen UUID[];
  v_mine UUID[];
  v_edit BOOLEAN;
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  IF p_from IS NULL OR p_to IS NULL OR p_to < p_from OR p_to - p_from > 62 THEN RAISE EXCEPTION 'Choose up to two months'; END IF;
  v_seen := ARRAY(SELECT sport_seen(p_school_id));
  v_mine := ARRAY(SELECT sport_my_squads());
  v_edit := sport_has(p_school_id, 'sports.edit');
  RETURN jsonb_build_object(
    'sessions', (SELECT COALESCE(jsonb_agg(sport_session(s, v_edit OR s.squad_id = ANY (v_mine)) ORDER BY s.day, s.starts, lower(p.name), lower(q.name), q.gender), '[]')
      FROM sport_sessions s JOIN sport_squads q ON q.id = s.squad_id JOIN sports p ON p.id = q.sport_id
      WHERE s.school_id = p_school_id AND s.day BETWEEN p_from AND p_to AND s.squad_id = ANY (v_seen)),
    'squads', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', q.id, 'sport', p.name, 'name', q.name, 'gender', q.gender, 'may_work', v_edit OR q.id = ANY (v_mine))
        ORDER BY lower(p.name), lower(q.name), q.gender), '[]')
      FROM sport_squads q JOIN sports p ON p.id = q.sport_id WHERE q.id = ANY (v_seen) AND q.is_active),
    'venues', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'holds', v.holds, 'is_active', v.is_active) ORDER BY lower(v.name)), '[]')
      FROM sport_venues v WHERE v.school_id = p_school_id));
END;
$$;

-- One session with its register: everyone who was in the squad that day, or is marked. Who is
-- not fit that day, what they must not do, their consent and how much they train. Null: there is
-- no such session, or it is not one of theirs.
CREATE OR REPLACE FUNCTION public.get_sports_session(p_school_id UUID, p_session_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session sport_sessions;
  v_people  UUID[];
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  SELECT * INTO v_session FROM sport_sessions WHERE id = p_session_id AND school_id = p_school_id;
  IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM sport_seen(p_school_id) x WHERE x = v_session.squad_id) THEN RETURN NULL; END IF;
  v_people := ARRAY(SELECT sport_members_on(p_school_id, v_session.squad_id, v_session.day)
    UNION SELECT a.student_id FROM sport_attendance a WHERE a.session_id = v_session.id);
  RETURN sport_session(v_session, sport_has(p_school_id, 'sports.edit') OR EXISTS (SELECT 1 FROM sport_my_squads() x WHERE x = v_session.squad_id))
    || jsonb_build_object('people', (SELECT COALESCE(jsonb_agg(jsonb_build_object('student_id', s.id, 'adm_no', s.adm_no, 'name', sport_name(s.first_name, s.last_name),
        'level_id', s.level_id, 'stream', t.name, 'status', a.status,
        'not_fit', sport_out_on(p_school_id, s.id, v_session.day),
        'consent', sport_consent(p_school_id, s.id, sport_year(v_session.day), false),
        'load', jsonb_build_object('hours', l.hours, 'usual', l.usual, 'age', l.age, 'cap', l.cap, 'over', l.over, 'jump', l.jump, 'missed', l.missed))
        ORDER BY lower(sport_name(s.first_name, s.last_name)), s.adm_no), '[]')
      FROM students s
      LEFT JOIN streams t ON t.id = s.stream_id
      LEFT JOIN sport_attendance a ON a.session_id = v_session.id AND a.student_id = s.id
      LEFT JOIN sport_load(p_school_id, v_session.day, v_people) l ON l.student_id = s.id
      WHERE s.id = ANY (v_people)));
END;
$$;

-- Athletes to look out for in the week of p_day: too much training, a jump, or three missed.
CREATE OR REPLACE FUNCTION public.get_sports_load_warnings(p_school_id UUID, p_day DATE)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_seen UUID[];
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  IF p_day IS NULL THEN RAISE EXCEPTION 'Choose the week'; END IF;
  v_seen := ARRAY(SELECT q.id FROM sport_squads q WHERE q.is_active AND q.id IN (SELECT sport_seen(p_school_id)));
  RETURN (
    SELECT COALESCE(jsonb_agg(jsonb_build_object('student_id', s.id, 'adm_no', s.adm_no, 'name', sport_name(s.first_name, s.last_name), 'level_id', s.level_id,
      'stream', t.name, 'squads', sport_squads_of(s.id, v_seen), 'hours', l.hours, 'usual', l.usual, 'age', l.age, 'cap', l.cap, 'over', l.over, 'jump', l.jump, 'missed', l.missed)
      ORDER BY lower(sport_name(s.first_name, s.last_name)), s.adm_no), '[]')
    FROM sport_load(p_school_id, p_day, ARRAY(
      SELECT DISTINCT m.student_id FROM sport_squad_members m
      JOIN students s2 ON s2.id = m.student_id AND s2.school_id = p_school_id AND COALESCE(s2.status, 'Active') = 'Active'
      WHERE m.left_on IS NULL AND m.squad_id = ANY (v_seen))) l
    JOIN students s ON s.id = l.student_id
    LEFT JOIN streams t ON t.id = s.stream_id
    WHERE l.over OR l.jump OR l.missed
  );
END;
$$;

-- The attendance of a squad from p_from to p_to. Only sessions with a register count. Null: the
-- squad is not one of theirs.
CREATE OR REPLACE FUNCTION public.get_sports_attendance(p_school_id UUID, p_squad_id UUID, p_from DATE, p_to DATE)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_held UUID[];
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  IF p_from IS NULL OR p_to IS NULL OR p_to < p_from OR p_to - p_from > 400 THEN RAISE EXCEPTION 'Choose up to a year'; END IF;
  IF NOT EXISTS (SELECT 1 FROM sport_seen(p_school_id) x WHERE x = p_squad_id) THEN RETURN NULL; END IF;
  v_held := ARRAY(SELECT s.id FROM sport_sessions s WHERE s.school_id = p_school_id AND s.squad_id = p_squad_id AND s.cancelled_at IS NULL
    AND s.day BETWEEN p_from AND p_to AND EXISTS (SELECT 1 FROM sport_attendance a WHERE a.session_id = s.id));
  RETURN jsonb_build_object('sessions', cardinality(v_held), 'people', (
    WITH marks AS (
      SELECT a.student_id, a.status FROM sport_attendance a WHERE a.session_id = ANY (v_held)
    ), people AS (
      SELECT student_id FROM marks
      UNION SELECT m.student_id FROM sport_squad_members m WHERE m.squad_id = p_squad_id AND m.left_on IS NULL
    )
    SELECT COALESCE(jsonb_agg(jsonb_build_object('student_id', s.id, 'adm_no', s.adm_no, 'name', sport_name(s.first_name, s.last_name), 'level_id', s.level_id, 'stream', t.name,
      'present', (SELECT count(*) FROM marks k WHERE k.student_id = s.id AND k.status = 'present'),
      'late', (SELECT count(*) FROM marks k WHERE k.student_id = s.id AND k.status = 'late'),
      'absent', (SELECT count(*) FROM marks k WHERE k.student_id = s.id AND k.status = 'absent'),
      'excused', (SELECT count(*) FROM marks k WHERE k.student_id = s.id AND k.status = 'excused'))
      ORDER BY lower(sport_name(s.first_name, s.last_name)), s.adm_no), '[]')
    FROM people x JOIN students s ON s.id = x.student_id LEFT JOIN streams t ON t.id = s.stream_id
    WHERE s.school_id = p_school_id AND COALESCE(s.status, 'Active') = 'Active'));
END;
$$;

-- Who is not fit: now or to come, or earlier (p_past). Who sees all of Sports gets every
-- learner; a coach gets those in their squads. What the trouble is goes to "sports.health".
CREATE OR REPLACE FUNCTION public.get_sports_not_fit(p_school_id UUID, p_past BOOLEAN DEFAULT false)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_all    BOOLEAN;
  v_health BOOLEAN;
  v_mine   UUID[];
  v_seen   UUID[];
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  v_all := sport_has(p_school_id, 'sports.see');
  v_health := sport_has(p_school_id, 'sports.health');
  v_mine := ARRAY(SELECT DISTINCT m.student_id FROM sport_squad_members m WHERE m.school_id = p_school_id AND m.left_on IS NULL AND m.squad_id IN (SELECT sport_my_squads()));
  v_seen := ARRAY(SELECT q.id FROM sport_squads q WHERE q.is_active AND q.id IN (SELECT sport_seen(p_school_id)));
  RETURN (
    SELECT COALESCE(jsonb_agg(sport_record(u, v_health) || jsonb_build_object('adm_no', s.adm_no, 'name', sport_name(s.first_name, s.last_name), 'level_id', s.level_id,
        'stream', t.name, 'squads', sport_squads_of(s.id, v_seen), 'may_record', v_all OR s.id = ANY (v_mine))
      ORDER BY CASE WHEN p_past THEN u.from_day END DESC, lower(sport_name(s.first_name, s.last_name)), u.from_day, u.id), '[]')
    FROM sport_unfit u
    JOIN students s ON s.id = u.student_id AND s.school_id = p_school_id
    LEFT JOIN streams t ON t.id = s.stream_id
    WHERE u.school_id = p_school_id AND u.withdrawn_at IS NULL AND (v_all OR u.student_id = ANY (v_mine))
      AND CASE WHEN p_past
            THEN sport_unfit_last(u.cleared_on, u.until_day) < sport_today() AND u.from_day >= sport_today() - 730
            ELSE COALESCE(sport_unfit_last(u.cleared_on, u.until_day), 'infinity') >= sport_today() AND COALESCE(s.status, 'Active') = 'Active'
          END
  );
END;
$$;

-- One athlete: whether they are fit, how much they train and their attendance of the last 30
-- days. Null: they are not one of theirs.
CREATE OR REPLACE FUNCTION public.get_sports_care(p_school_id UUID, p_student_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_mine   BOOLEAN;
  v_health BOOLEAN;
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  IF NOT EXISTS (SELECT 1 FROM students WHERE id = p_student_id AND school_id = p_school_id) THEN RETURN NULL; END IF;
  v_mine := EXISTS (SELECT 1 FROM sport_squad_members m WHERE m.student_id = p_student_id AND m.left_on IS NULL AND m.squad_id IN (SELECT sport_my_squads()));
  IF NOT v_mine AND NOT sport_has(p_school_id, 'sports.see') THEN RETURN NULL; END IF;
  v_health := sport_has(p_school_id, 'sports.health');
  RETURN jsonb_build_object(
    'may_record', v_mine OR sport_has(p_school_id, 'sports.edit'),
    'not_fit', (SELECT COALESCE(jsonb_agg(sport_record(u, v_health) ORDER BY u.from_day DESC, u.recorded_at DESC), '[]')
      FROM sport_unfit u WHERE u.school_id = p_school_id AND u.student_id = p_student_id AND u.withdrawn_at IS NULL),
    'load', (SELECT jsonb_build_object('hours', l.hours, 'usual', l.usual, 'age', l.age, 'cap', l.cap, 'over', l.over, 'jump', l.jump, 'missed', l.missed)
      FROM sport_load(p_school_id, sport_today(), ARRAY[p_student_id]) l),
    'attendance', (SELECT jsonb_build_object('present', count(*) FILTER (WHERE a.status = 'present'), 'late', count(*) FILTER (WHERE a.status = 'late'),
        'absent', count(*) FILTER (WHERE a.status = 'absent'), 'excused', count(*) FILTER (WHERE a.status = 'excused'))
      FROM sport_attendance a JOIN sport_sessions s ON s.id = a.session_id
      WHERE a.student_id = p_student_id AND s.school_id = p_school_id AND s.cancelled_at IS NULL AND s.day BETWEEN sport_today() - 29 AND sport_today()));
END;
$$;

-- For the overview and Home: today's sessions, how many are not fit, who may now be cleared and
-- how many to look out for this week.
CREATE OR REPLACE FUNCTION public.get_sports_day(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_seen UUID[];
  v_mine UUID[];
  v_all  BOOLEAN;
  v_edit BOOLEAN;
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  v_seen := ARRAY(SELECT sport_seen(p_school_id));
  v_mine := ARRAY(SELECT sport_my_squads());
  v_all := sport_has(p_school_id, 'sports.see');
  v_edit := sport_has(p_school_id, 'sports.edit');
  RETURN jsonb_build_object(
    'sessions', (SELECT COALESCE(jsonb_agg(sport_session(s, v_edit OR s.squad_id = ANY (v_mine)) || jsonb_build_object('mine', s.squad_id = ANY (v_mine))
        ORDER BY s.starts, lower(p.name), lower(q.name), q.gender), '[]')
      FROM sport_sessions s JOIN sport_squads q ON q.id = s.squad_id JOIN sports p ON p.id = q.sport_id
      WHERE s.school_id = p_school_id AND s.day = sport_today() AND s.cancelled_at IS NULL AND s.squad_id = ANY (v_seen)),
    'not_fit', (SELECT count(DISTINCT u.student_id) FROM sport_unfit u JOIN students s ON s.id = u.student_id AND s.school_id = p_school_id AND COALESCE(s.status, 'Active') = 'Active'
      WHERE u.school_id = p_school_id AND u.withdrawn_at IS NULL AND u.from_day <= sport_today() AND COALESCE(sport_unfit_last(u.cleared_on, u.until_day), 'infinity') >= sport_today()
        AND (v_all OR u.student_id IN (SELECT m.student_id FROM sport_squad_members m WHERE m.left_on IS NULL AND m.squad_id = ANY (v_mine)))),
    'to_clear', CASE WHEN sport_has(p_school_id, 'sports.health') THEN (SELECT count(*) FROM sport_unfit u
      WHERE u.school_id = p_school_id AND u.withdrawn_at IS NULL AND u.cleared_on IS NULL AND u.earliest_back <= sport_today()) ELSE 0 END,
    'warnings', jsonb_array_length(get_sports_load_warnings(p_school_id, sport_today())));
END;
$$;

-- Injuries of a time, counted by sport and kind, without names.
CREATE OR REPLACE FUNCTION public.get_sports_injury_counts(p_school_id UUID, p_from DATE, p_to DATE)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM sport_check(p_school_id, 'sports.health');
  IF p_from IS NULL OR p_to IS NULL OR p_to < p_from OR p_to - p_from > 1100 THEN RAISE EXCEPTION 'Choose up to three years'; END IF;
  RETURN (
    SELECT COALESCE(jsonb_agg(jsonb_build_object('sport', x.sport, 'injury', x.injury, 'head', x.head, 'illness', x.illness, 'other', x.other, 'total', x.total)
      ORDER BY lower(x.sport) NULLS LAST), '[]')
    FROM (
      SELECT p.name AS sport, count(*) FILTER (WHERE h.kind = 'injury') AS injury, count(*) FILTER (WHERE h.kind = 'head') AS head,
        count(*) FILTER (WHERE h.kind = 'illness') AS illness, count(*) FILTER (WHERE h.kind = 'other') AS other, count(*) AS total
      FROM sport_unfit u JOIN sport_health h ON h.unfit_id = u.id LEFT JOIN sports p ON p.id = h.sport_id
      WHERE u.school_id = p_school_id AND u.withdrawn_at IS NULL AND u.from_day BETWEEN p_from AND p_to
      GROUP BY p.name
    ) x
  );
END;
$$;

-- =====================================================================
-- 5. What changes things
-- =====================================================================

-- Adds a venue, or changes it.
CREATE OR REPLACE FUNCTION public.save_sport_venue(p_school_id UUID, p_id UUID, p_name TEXT, p_holds INT, p_is_active BOOLEAN)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name TEXT := sport_text(p_name);
  v_old  sport_venues;
  v_n    INT;
BEGIN
  PERFORM sport_check(p_school_id, 'sports.setup');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  IF v_name IS NULL THEN RAISE EXCEPTION 'The venue needs a name, such as "Main field"'; END IF;
  IF length(v_name) > 60 THEN RAISE EXCEPTION 'A name of 60 letters at most'; END IF;
  IF p_holds IS NULL OR p_holds NOT BETWEEN 1 AND 10 THEN RAISE EXCEPTION 'From 1 to 10 squads can be there at once'; END IF;
  SELECT * INTO v_old FROM sport_venues WHERE id = p_id FOR UPDATE; -- nothing is booked while it changes
  IF FOUND THEN
    IF v_old.school_id <> p_school_id THEN RAISE EXCEPTION 'This venue was not found' USING ERRCODE = '42501'; END IF;
    IF NOT COALESCE(p_is_active, true) THEN
      SELECT count(*) INTO v_n FROM sport_sessions WHERE venue_id = p_id AND day >= sport_today() AND cancelled_at IS NULL;
      IF v_n > 0 THEN
        RAISE EXCEPTION '%', format('%s has %s to come. Move %s or call %s off first', v_old.name, CASE v_n WHEN 1 THEN 'a session' ELSE v_n || ' sessions' END,
          CASE v_n WHEN 1 THEN 'it' ELSE 'them' END, CASE v_n WHEN 1 THEN 'it' ELSE 'them' END);
      END IF;
    END IF;
    IF p_holds < v_old.holds AND EXISTS (
      SELECT 1 FROM sport_sessions s WHERE s.venue_id = p_id AND s.day >= sport_today() AND s.cancelled_at IS NULL
        AND (SELECT count(*) FROM sport_sessions y WHERE y.venue_id = p_id AND y.day = s.day AND y.cancelled_at IS NULL
             AND sport_minute(y.starts) <= sport_minute(s.starts) AND sport_minute(s.starts) < sport_minute(y.starts) + y.minutes) > p_holds) THEN
      RAISE EXCEPTION 'On some days to come it is booked for more squads at once than that';
    END IF;
  END IF;
  INSERT INTO sport_venues (id, school_id, name, holds, is_active, created_by) VALUES (p_id, p_school_id, v_name, p_holds, COALESCE(p_is_active, true), auth.uid())
  ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, holds = EXCLUDED.holds, is_active = EXCLUDED.is_active;
  RETURN p_id;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'There is a venue called "%" already', v_name;
END;
$$;

-- When the warnings come, and the days out after a knock to the head.
CREATE OR REPLACE FUNCTION public.save_sport_training_rules(p_school_id UUID, p_weekly_hours INT, p_jump_percent INT, p_head_days INT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM sport_check(p_school_id, 'sports.setup');
  IF p_weekly_hours IS NULL OR p_weekly_hours NOT BETWEEN 4 AND 40 THEN RAISE EXCEPTION 'The hours a week can be from 4 to 40'; END IF;
  IF p_jump_percent IS NULL OR p_jump_percent NOT BETWEEN 10 AND 300 THEN RAISE EXCEPTION 'The jump can be from 10 to 300 in a hundred'; END IF;
  IF p_head_days IS NULL OR p_head_days NOT BETWEEN 21 AND 90 THEN RAISE EXCEPTION 'After a knock to the head: from 21 to 90 days'; END IF;
  INSERT INTO sport_settings (school_id, weekly_hours, jump_percent, head_days) VALUES (p_school_id, p_weekly_hours, p_jump_percent, p_head_days)
  ON CONFLICT (school_id) DO UPDATE SET weekly_hours = EXCLUDED.weekly_hours, jump_percent = EXCLUDED.jump_percent, head_days = EXCLUDED.head_days;
END;
$$;

-- Books a training session, or changes one.  p_values: { squad_id, day, starts, minutes,
-- venue_id, effort, note, repeat_until }. With repeat_until, one is made for every week up to
-- that day; a week whose time is taken is left out, and said. Nothing is booked twice.
CREATE OR REPLACE FUNCTION public.save_sport_session(p_school_id UUID, p_id UUID, p_values JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_old     sport_sessions;
  v_squad   UUID;
  v_day     DATE := NULLIF(p_values ->> 'day', '')::date;
  v_starts  TIME;
  v_minutes INT;
  v_venue   UUID := NULLIF(p_values ->> 'venue_id', '')::uuid;
  v_ground  sport_venues;
  v_effort  TEXT := COALESCE(NULLIF(p_values ->> 'effort', ''), 'moderate');
  v_note    TEXT := sport_text(p_values ->> 'note');
  v_until   DATE := NULLIF(p_values ->> 'repeat_until', '')::date;
  v_d       DATE;
  v_id      UUID;
  v_why     TEXT;
  v_made    INT := 0;
  v_skipped JSONB := '[]';
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  SELECT * INTO v_old FROM sport_sessions WHERE id = p_id FOR UPDATE;
  IF FOUND AND v_old.school_id <> p_school_id THEN RAISE EXCEPTION 'This session was not found' USING ERRCODE = '42501'; END IF;
  -- A run of weeks that was made already: the answer was lost on the way.
  IF v_until IS NOT NULL AND EXISTS (SELECT 1 FROM sport_sessions WHERE school_id = p_school_id AND batch_id = p_id) THEN
    SELECT squad_id INTO v_squad FROM sport_sessions WHERE school_id = p_school_id AND batch_id = p_id LIMIT 1;
    PERFORM sport_check_squad(p_school_id, v_squad);
    RETURN jsonb_build_object('made', (SELECT count(*) FROM sport_sessions WHERE school_id = p_school_id AND batch_id = p_id), 'skipped', '[]'::jsonb);
  END IF;
  v_squad := COALESCE(v_old.squad_id, (p_values ->> 'squad_id')::uuid); -- a session stays with its squad
  PERFORM sport_check_squad(p_school_id, v_squad);
  PERFORM 1 FROM sport_squads WHERE id = v_squad FOR NO KEY UPDATE; -- one booking of a squad at a time
  IF v_old.id IS NULL AND NOT EXISTS (SELECT 1 FROM sport_squads WHERE id = v_squad AND is_active) THEN RAISE EXCEPTION 'This squad no longer plays'; END IF;
  IF v_old.cancelled_at IS NOT NULL THEN RAISE EXCEPTION 'This session was called off'; END IF;
  IF v_day IS NULL OR NOT v_day BETWEEN sport_today() - 365 AND sport_today() + 370 THEN RAISE EXCEPTION 'Look at the day again'; END IF;
  IF COALESCE(p_values ->> 'starts', '') !~ '^([01]?[0-9]|2[0-3]):[0-5][0-9]$' THEN RAISE EXCEPTION 'Give the time it starts, such as 16:00'; END IF;
  v_starts := (p_values ->> 'starts')::time;
  IF COALESCE(p_values ->> 'minutes', '') !~ '^[0-9]{1,3}$' THEN RAISE EXCEPTION 'Say how long it lasts'; END IF;
  v_minutes := (p_values ->> 'minutes')::int;
  IF v_minutes NOT BETWEEN 10 AND 480 THEN RAISE EXCEPTION 'A session lasts from 10 minutes to 8 hours'; END IF;
  IF sport_minute(v_starts) + v_minutes > 1440 THEN RAISE EXCEPTION 'A session ends on the day that it starts'; END IF;
  IF v_effort NOT IN ('light', 'moderate', 'hard') THEN RAISE EXCEPTION 'Say how hard it is'; END IF;
  IF length(v_note) > 200 THEN RAISE EXCEPTION 'Keep the note to 200 letters'; END IF;
  IF v_venue IS NOT NULL THEN
    SELECT * INTO v_ground FROM sport_venues WHERE id = v_venue AND school_id = p_school_id FOR UPDATE; -- one booking of a venue at a time
    IF NOT FOUND THEN RAISE EXCEPTION 'This venue was not found' USING HINT = 'changed'; END IF;
    IF NOT v_ground.is_active AND v_venue IS DISTINCT FROM v_old.venue_id THEN RAISE EXCEPTION '% is not used now', v_ground.name; END IF;
  END IF;
  IF v_old.id IS NOT NULL THEN
    IF v_day > sport_today() AND EXISTS (SELECT 1 FROM sport_attendance WHERE session_id = p_id) THEN
      RAISE EXCEPTION 'Its register was taken, so it cannot move to a day that has not come';
    END IF;
    v_why := sport_clash(p_id, v_squad, v_day, v_starts, v_minutes, v_venue);
    IF v_why IS NOT NULL THEN RAISE EXCEPTION '%', v_why; END IF;
    UPDATE sport_sessions SET day = v_day, starts = v_starts, minutes = v_minutes, venue_id = v_venue, effort = v_effort, note = v_note WHERE id = p_id;
    RETURN jsonb_build_object('made', 1, 'skipped', '[]'::jsonb);
  END IF;
  IF v_until IS NOT NULL AND (v_until < v_day OR v_until > v_day + 280) THEN RAISE EXCEPTION 'Choose a last week within nine months of the first'; END IF;
  FOR v_d IN SELECT d::date FROM generate_series(v_day, COALESCE(v_until, v_day), INTERVAL '7 days') AS d LOOP
    v_id := CASE WHEN v_d = v_day THEN p_id ELSE md5(p_id::text || v_d::text)::uuid END;
    v_why := sport_clash(v_id, v_squad, v_d, v_starts, v_minutes, v_venue);
    IF v_why IS NULL THEN
      INSERT INTO sport_sessions (id, school_id, squad_id, day, starts, minutes, venue_id, effort, note, batch_id, created_by)
      VALUES (v_id, p_school_id, v_squad, v_d, v_starts, v_minutes, v_venue, v_effort, v_note, p_id, auth.uid());
      v_made := v_made + 1;
    ELSE
      v_skipped := v_skipped || jsonb_build_object('day', v_d, 'why', v_why);
    END IF;
  END LOOP;
  IF v_made = 0 THEN RAISE EXCEPTION '%', v_skipped -> 0 ->> 'why'; END IF;
  RETURN jsonb_build_object('made', v_made, 'skipped', v_skipped);
END;
$$;

-- Calls a session off. p_later: the later ones of its weekly run too. One whose register was
-- taken was held, and stays.
CREATE OR REPLACE FUNCTION public.cancel_sport_session(p_school_id UUID, p_id UUID, p_later BOOLEAN DEFAULT false)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session sport_sessions;
  v_n       INT;
BEGIN
  SELECT * INTO v_session FROM sport_sessions WHERE id = p_id AND school_id = p_school_id FOR UPDATE;
  PERFORM sport_check_squad(p_school_id, v_session.squad_id);
  IF v_session.cancelled_at IS NULL AND EXISTS (SELECT 1 FROM sport_attendance WHERE session_id = p_id) THEN
    RAISE EXCEPTION 'Its register was taken, so it was held';
  END IF;
  UPDATE sport_sessions s SET cancelled_at = now(), cancelled_by = auth.uid()
  WHERE s.school_id = p_school_id AND s.cancelled_at IS NULL
    AND (s.id = p_id OR (COALESCE(p_later, false) AND s.batch_id = v_session.batch_id AND s.day > v_session.day))
    AND NOT EXISTS (SELECT 1 FROM sport_attendance a WHERE a.session_id = s.id);
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END;
$$;

-- The register of a session.  p_rows: [{ student_id, status }]. Only what changed is written.
CREATE OR REPLACE FUNCTION public.save_sport_register(p_school_id UUID, p_session_id UUID, p_rows JSONB)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session sport_sessions;
  v_rows    JSONB := CASE WHEN jsonb_typeof(p_rows) = 'array' THEN p_rows ELSE '[]' END;
  v_n       INT;
BEGIN
  SELECT * INTO v_session FROM sport_sessions WHERE id = p_session_id AND school_id = p_school_id FOR UPDATE;
  PERFORM sport_check_squad(p_school_id, v_session.squad_id);
  IF v_session.cancelled_at IS NOT NULL THEN RAISE EXCEPTION 'This session was called off' USING HINT = 'changed'; END IF;
  IF v_session.day > sport_today() THEN RAISE EXCEPTION 'The register is taken on the day, not before'; END IF;
  IF jsonb_array_length(v_rows) = 0 THEN RETURN 0; END IF;
  IF jsonb_array_length(v_rows) > 300 THEN RAISE EXCEPTION 'That is more than 300 marks'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_to_recordset(v_rows) AS r(status TEXT) WHERE COALESCE(r.status NOT IN ('present', 'late', 'absent', 'excused'), true)) THEN
    RAISE EXCEPTION 'Mark each one present, late, away or excused';
  END IF;
  IF (SELECT count(DISTINCT r.student_id) < count(*) FROM jsonb_to_recordset(v_rows) AS r(student_id UUID)) THEN RAISE EXCEPTION 'One of the learners is there twice'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_to_recordset(v_rows) AS r(student_id UUID)
             WHERE r.student_id IS NULL OR (r.student_id NOT IN (SELECT sport_members_on(p_school_id, v_session.squad_id, v_session.day))
               AND NOT EXISTS (SELECT 1 FROM sport_attendance a WHERE a.session_id = p_session_id AND a.student_id = r.student_id))) THEN
    RAISE EXCEPTION 'One of the learners is not in the squad. Open the page again' USING HINT = 'changed';
  END IF;
  INSERT INTO sport_attendance AS x (session_id, student_id, school_id, status, marked_by)
  SELECT p_session_id, r.student_id, p_school_id, r.status, auth.uid() FROM jsonb_to_recordset(v_rows) AS r(student_id UUID, status TEXT)
  ORDER BY r.student_id
  ON CONFLICT (session_id, student_id) DO UPDATE SET status = EXCLUDED.status, marked_at = now(), marked_by = auth.uid()
  WHERE x.status IS DISTINCT FROM EXCLUDED.status;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END;
$$;

-- An athlete is not fit.  p_values: { from_day, until_day, kind, sport_id, restriction, note }
-- A coach records it for the athletes of their squads; who works in all of Sports, for anyone.
CREATE OR REPLACE FUNCTION public.record_sport_unfit(p_school_id UUID, p_id UUID, p_student_id UUID, p_values JSONB)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_kind  TEXT := p_values ->> 'kind';
  v_from  DATE := NULLIF(p_values ->> 'from_day', '')::date;
  v_until DATE := NULLIF(p_values ->> 'until_day', '')::date;
  v_sport UUID := NULLIF(p_values ->> 'sport_id', '')::uuid;
  v_must  TEXT := sport_text(p_values ->> 'restriction');
  v_note  TEXT := sport_text(p_values ->> 'note');
  v_days  INT;
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  IF EXISTS (SELECT 1 FROM sport_unfit WHERE id = p_id) THEN -- sent twice
    IF NOT EXISTS (SELECT 1 FROM sport_unfit WHERE id = p_id AND school_id = p_school_id AND recorded_by = auth.uid()) THEN
      RAISE EXCEPTION 'This record was not found' USING ERRCODE = '42501';
    END IF;
    RETURN p_id;
  END IF;
  PERFORM 1 FROM students WHERE id = p_student_id AND school_id = p_school_id AND COALESCE(status, 'Active') = 'Active' FOR NO KEY UPDATE; -- one at a time
  IF NOT FOUND THEN RAISE EXCEPTION 'This learner was not found'; END IF;
  IF NOT sport_has(p_school_id, 'sports.edit')
     AND NOT EXISTS (SELECT 1 FROM sport_squad_members m WHERE m.student_id = p_student_id AND m.left_on IS NULL AND m.squad_id IN (SELECT sport_my_squads())) THEN
    RAISE EXCEPTION 'You may only record this for the athletes of your squads' USING ERRCODE = '42501';
  END IF;
  IF COALESCE(v_kind NOT IN ('injury', 'head', 'illness', 'other'), true) THEN RAISE EXCEPTION 'Say what kind it is'; END IF;
  IF v_from IS NULL OR NOT v_from BETWEEN sport_today() - 365 AND sport_today() THEN RAISE EXCEPTION 'Look at the day it happened again'; END IF;
  IF v_kind = 'head' THEN v_until := NULL; END IF; -- out until cleared
  IF v_until IS NOT NULL AND NOT v_until BETWEEN v_from AND v_from + 730 THEN RAISE EXCEPTION 'Look at the last day out again'; END IF;
  IF v_must IS NULL THEN RAISE EXCEPTION 'Say what they must not do'; END IF;
  IF length(v_must) > 200 THEN RAISE EXCEPTION 'Keep what they must not do to 200 letters'; END IF;
  IF length(v_note) > 500 THEN RAISE EXCEPTION 'Keep the note to 500 letters'; END IF;
  IF v_sport IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sports WHERE id = v_sport AND school_id = p_school_id) THEN RAISE EXCEPTION 'This sport was not found'; END IF;
  SELECT COALESCE(max(head_days), 21) INTO v_days FROM sport_settings WHERE school_id = p_school_id;
  INSERT INTO sport_unfit (id, school_id, student_id, from_day, until_day, earliest_back, restriction, recorded_by)
  VALUES (p_id, p_school_id, p_student_id, v_from, v_until, CASE WHEN v_kind = 'head' THEN v_from + v_days END, v_must, auth.uid());
  INSERT INTO sport_health (unfit_id, school_id, kind, sport_id) VALUES (p_id, p_school_id, v_kind, v_sport);
  IF v_note IS NOT NULL THEN
    INSERT INTO sport_health_notes (id, school_id, unfit_id, note, noted_by) VALUES (md5(p_id::text || 'first')::uuid, p_school_id, p_id, v_note, auth.uid());
  END IF;
  RETURN p_id;
END;
$$;

-- An athlete is fit again from p_day, and p_name says who decided it: a doctor, a clinical
-- officer. After a knock to the head, never before the days are over.
CREATE OR REPLACE FUNCTION public.clear_sport_unfit(p_school_id UUID, p_id UUID, p_day DATE, p_name TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name   TEXT := sport_text(p_name);
  v_record sport_unfit;
BEGIN
  PERFORM sport_check(p_school_id, 'sports.health');
  SELECT * INTO v_record FROM sport_unfit WHERE id = p_id AND school_id = p_school_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'This record was not found' USING ERRCODE = '42501'; END IF;
  IF v_record.withdrawn_at IS NOT NULL THEN RAISE EXCEPTION 'This record was taken back' USING HINT = 'changed'; END IF;
  IF v_record.cleared_on IS NOT NULL THEN
    IF v_record.cleared_on = p_day AND v_record.cleared_name = v_name THEN RETURN; END IF; -- sent twice
    RAISE EXCEPTION 'This was cleared already' USING HINT = 'changed';
  END IF;
  IF v_name IS NULL THEN RAISE EXCEPTION 'Say who decided that they are fit'; END IF;
  IF length(v_name) > 100 THEN RAISE EXCEPTION 'A name of 100 letters at most'; END IF;
  IF p_day IS NULL OR NOT p_day BETWEEN v_record.from_day AND sport_today() + 14 THEN RAISE EXCEPTION 'Look at the day again'; END IF;
  IF v_record.until_day IS NOT NULL AND p_day > v_record.until_day THEN RAISE EXCEPTION 'This one ends by itself before that day'; END IF;
  IF p_day < v_record.earliest_back THEN
    RAISE EXCEPTION '%', format('After a knock to the head, not before %s', to_char(v_record.earliest_back, 'FMDD FMMonth YYYY'));
  END IF;
  UPDATE sport_unfit SET cleared_on = p_day, cleared_name = v_name, cleared_at = now(), cleared_by = auth.uid() WHERE id = p_id;
END;
$$;

-- Takes a record back: it was a mistake. Who wrote it down, the same day, unless it was a knock
-- to the head; who has "sports.health", at any time.
CREATE OR REPLACE FUNCTION public.withdraw_sport_unfit(p_school_id UUID, p_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_record sport_unfit;
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  SELECT * INTO v_record FROM sport_unfit WHERE id = p_id AND school_id = p_school_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'This record was not found' USING ERRCODE = '42501'; END IF;
  IF NOT sport_has(p_school_id, 'sports.health') AND NOT (sport_record(v_record, false) ->> 'may_withdraw')::boolean THEN
    RAISE EXCEPTION 'Only the head of sports can take this back' USING ERRCODE = '42501';
  END IF;
  UPDATE sport_unfit SET withdrawn_at = now(), withdrawn_by = auth.uid() WHERE id = p_id AND withdrawn_at IS NULL;
END;
$$;

-- Something more about the trouble, such as what a doctor said.
CREATE OR REPLACE FUNCTION public.add_sport_health_note(p_school_id UUID, p_id UUID, p_unfit_id UUID, p_note TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_note TEXT := sport_text(p_note);
BEGIN
  PERFORM sport_check(p_school_id, 'sports.health');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  IF NOT EXISTS (SELECT 1 FROM sport_unfit WHERE id = p_unfit_id AND school_id = p_school_id) THEN RAISE EXCEPTION 'This record was not found' USING ERRCODE = '42501'; END IF;
  IF v_note IS NULL THEN RAISE EXCEPTION 'Type the note'; END IF;
  IF length(v_note) > 500 THEN RAISE EXCEPTION 'Keep the note to 500 letters'; END IF;
  INSERT INTO sport_health_notes (id, school_id, unfit_id, note, noted_by) VALUES (p_id, p_school_id, p_unfit_id, v_note, auth.uid())
  ON CONFLICT (id) DO NOTHING;
END;
$$;

-- =====================================================================
-- 6. Who may call what
-- =====================================================================

DO $$
DECLARE
  f RECORD;
BEGIN
  -- "sport" or "sports" as a word of its own, so that nothing about transport is touched.
  FOR f IN SELECT p.oid::regprocedure AS name, p.proname FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname ~ '(^|_)sports?(_|$)' LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.name);
    -- The names that begin with sport_ are parts of the others.
    IF f.proname NOT LIKE 'sport\_%' THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f.name); END IF;
  END LOOP;
END;
$$;

NOTIFY pgrst, 'reload schema';
