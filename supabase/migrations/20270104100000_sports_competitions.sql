-- Sports, step 4: competitions. The events of a sport, fixtures, who is picked for them, results,
-- personal bests and school records.
--
--   sports.results_by   'match': a score for the team, and who scored. 'events': each athlete in
--                       events, with a time, a distance or a score
--   sport_events        100 m, long jump, stroke play: what is measured
--   sport_fixtures      a match or a meet: when, where, at home or away, born on or after
--   sport_entries       who is picked, for which event, and how they did
--   sport_records       school records from before the app
--
-- Personal bests, school records and medals are not kept: they are worked out from the results
-- each time they are asked for. Only records from before are typed.
--
-- For a fixture that is today or to come, nobody is picked who is not fit that day, is too old,
-- has no consent to play for the year, or may not travel when the team goes away. A fixture that
-- has passed takes the team as it played, and the page says who should not have. A coach works on
-- the fixtures of the squads that they coach; a fixture of a whole sport is for who works in
-- Sports. A fixture at school takes its whole venue for its time.
--
-- Safe to run again. Run it after 20270103100000, and again after 20270102100000 or
-- 20270103100000 were run again: this file changes what they made (the talent list, the venue
-- and squad clashes, the venues, and the training warnings).

-- =====================================================================
-- 1. The tables
-- =====================================================================

-- What a sport is usually played as, to start from.
CREATE OR REPLACE FUNCTION public.sport_results_by_usual(p_name TEXT)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT CASE WHEN lower(btrim(p_name)) IN ('athletics', 'swimming', 'cross country', 'cycling', 'golf') THEN 'events' ELSE 'match' END $$;

ALTER TABLE public.sports ADD COLUMN IF NOT EXISTS results_by TEXT CHECK (results_by IN ('match', 'events'));
-- Those that are there already. Nobody changed them, so the audit log has no line of it.
ALTER TABLE public.sports DISABLE TRIGGER sports_audit;
UPDATE public.sports SET results_by = public.sport_results_by_usual(name) WHERE results_by IS NULL;
ALTER TABLE public.sports ENABLE TRIGGER sports_audit;
ALTER TABLE public.sports ALTER COLUMN results_by SET NOT NULL; -- a trigger below fills it for new ones

CREATE TABLE IF NOT EXISTS public.sport_events (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  sport_id   UUID NOT NULL REFERENCES sports(id) ON DELETE CASCADE,
  name       TEXT NOT NULL CHECK (name <> ''),
  measured   TEXT NOT NULL CHECK (measured IN ('time', 'distance', 'score')), -- seconds, metres, points
  best       TEXT NOT NULL CHECK (best IN ('less', 'more')),
  lowest     NUMERIC NOT NULL CHECK (lowest >= 0),    -- figures outside these are a slip of the finger
  highest    NUMERIC NOT NULL,
  sort_order INT NOT NULL DEFAULT 1000,
  is_active  BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID,
  CHECK (highest > lowest),
  CHECK (measured <> 'time' OR best = 'less'),
  CHECK (measured <> 'distance' OR best = 'more')
);
CREATE UNIQUE INDEX IF NOT EXISTS sport_events_name ON public.sport_events (sport_id, lower(name));
CREATE INDEX IF NOT EXISTS sport_events_school ON public.sport_events (school_id);

CREATE TABLE IF NOT EXISTS public.sport_fixtures (
  id           UUID PRIMARY KEY,                      -- made by the app
  school_id    UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  sport_id     UUID NOT NULL REFERENCES sports(id),
  squad_id     UUID REFERENCES sport_squads(id),      -- NULL: the whole sport
  results_by   TEXT NOT NULL CHECK (results_by IN ('match', 'events')), -- as the sport was then
  stage        TEXT NOT NULL CHECK (stage IN ('friendly', 'league', 'sports_day', 'tournament', 'zone', 'sub_county', 'county', 'regional', 'national')),
  name         TEXT CHECK (length(name) <= 80),
  opponent     TEXT CHECK (length(opponent) <= 80),
  day          DATE NOT NULL,
  starts       TIME,
  minutes      INT CHECK (minutes BETWEEN 10 AND 720),
  is_away      BOOLEAN NOT NULL DEFAULT false,
  venue_id     UUID REFERENCES sport_venues(id),      -- at school: it books the venue
  location     TEXT CHECK (length(location) <= 80),   -- away: where
  born_from    DATE,
  term         INT NOT NULL CHECK (term BETWEEN 1 AND 3),
  our_score    INT CHECK (our_score BETWEEN 0 AND 100000),
  their_score  INT CHECK (their_score BETWEEN 0 AND 100000),
  team_place   INT CHECK (team_place BETWEEN 1 AND 500),
  note         TEXT CHECK (length(note) <= 300),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by   UUID,
  cancelled_at TIMESTAMPTZ,                           -- called off: it takes no ground
  cancelled_by UUID,
  CHECK ((starts IS NULL) = (minutes IS NULL)),
  CHECK (venue_id IS NULL OR (starts IS NOT NULL AND NOT is_away)),
  CHECK ((our_score IS NULL) = (their_score IS NULL))
);
CREATE INDEX IF NOT EXISTS sport_fixtures_day ON public.sport_fixtures (school_id, day);
CREATE INDEX IF NOT EXISTS sport_fixtures_squad ON public.sport_fixtures (squad_id, day);
CREATE INDEX IF NOT EXISTS sport_fixtures_venue ON public.sport_fixtures (venue_id, day);

CREATE TABLE IF NOT EXISTS public.sport_entries (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  fixture_id UUID NOT NULL REFERENCES sport_fixtures(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  event_id   UUID REFERENCES sport_events(id),        -- NULL for a match
  is_reserve BOOLEAN NOT NULL DEFAULT false,
  position   TEXT CHECK (length(position) <= 40),
  played     BOOLEAN,                                 -- a match: whether they played
  scored     INT CHECK (scored BETWEEN 0 AND 10000),  -- a match: goals or points
  value      NUMERIC CHECK (value >= 0),              -- an event: seconds, metres or points
  place      INT CHECK (place BETWEEN 1 AND 500),     -- an event: where they came
  outcome    TEXT CHECK (outcome IN ('dns', 'dnf', 'dq')), -- did not start, did not finish, disqualified
  picked_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  picked_by  UUID,
  CHECK (outcome IS NULL OR (value IS NULL AND place IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS sport_entries_match ON public.sport_entries (fixture_id, student_id) WHERE event_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS sport_entries_event ON public.sport_entries (fixture_id, event_id, student_id) WHERE event_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS sport_entries_student ON public.sport_entries (student_id);
CREATE INDEX IF NOT EXISTS sport_entries_school ON public.sport_entries (school_id);

CREATE TABLE IF NOT EXISTS public.sport_records (
  id           UUID PRIMARY KEY,                      -- made by the app
  school_id    UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  event_id     UUID NOT NULL REFERENCES sport_events(id) ON DELETE CASCADE,
  sex          TEXT NOT NULL CHECK (sex IN ('M', 'F')),
  value        NUMERIC NOT NULL CHECK (value > 0),
  holder       TEXT NOT NULL CHECK (holder <> '' AND length(holder) <= 120),
  year         INT CHECK (year BETWEEN 1900 AND 2100),
  note         TEXT CHECK (length(note) <= 200),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by   UUID,
  withdrawn_at TIMESTAMPTZ,
  withdrawn_by UUID
);
CREATE INDEX IF NOT EXISTS sport_records_school ON public.sport_records (school_id);

-- Who may read them straight: who sees all of Sports. Changes go through the functions below.
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['sport_events', 'sport_fixtures', 'sport_entries', 'sport_records'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_read', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (school_id IN (SELECT public.my_schools(''sports.see'')))', t || '_read', t);
  END LOOP;
END;
$$;

-- =====================================================================
-- 2. The events that most schools run
-- =====================================================================

CREATE OR REPLACE FUNCTION public.sport_usual_events(p_sport TEXT)
RETURNS TABLE (name TEXT, measured TEXT, best TEXT, lowest NUMERIC, highest NUMERIC, sort_order INT)
LANGUAGE sql IMMUTABLE SET search_path = public
AS $$
  SELECT e.name, e.measured, CASE e.measured WHEN 'distance' THEN 'more' ELSE 'less' END, e.lowest, e.highest, e.sort_order
  FROM (VALUES
    ('athletics', '100 m', 'time', 9::numeric, 40::numeric, 1),
    ('athletics', '200 m', 'time', 18, 90, 2),
    ('athletics', '400 m', 'time', 40, 240, 3),
    ('athletics', '800 m', 'time', 90, 600, 4),
    ('athletics', '1500 m', 'time', 200, 900, 5),
    ('athletics', '3000 m', 'time', 420, 1800, 6),
    ('athletics', '5000 m', 'time', 720, 3000, 7),
    ('athletics', '10,000 m', 'time', 1500, 6000, 8),
    ('athletics', '100 m hurdles', 'time', 11, 60, 9),
    ('athletics', '110 m hurdles', 'time', 12, 60, 10),
    ('athletics', '400 m hurdles', 'time', 45, 240, 11),
    ('athletics', '4 × 100 m relay', 'time', 35, 150, 12),
    ('athletics', '4 × 400 m relay', 'time', 170, 600, 13),
    ('athletics', 'Long jump', 'distance', 1, 9.5, 14),
    ('athletics', 'High jump', 'distance', 0.5, 2.5, 15),
    ('athletics', 'Triple jump', 'distance', 3, 19, 16),
    ('athletics', 'Shot put', 'distance', 2, 25, 17),
    ('athletics', 'Discus', 'distance', 5, 80, 18),
    ('athletics', 'Javelin', 'distance', 5, 100, 19),
    ('swimming', '50 m freestyle', 'time', 20, 180, 1),
    ('swimming', '100 m freestyle', 'time', 45, 400, 2),
    ('swimming', '200 m freestyle', 'time', 100, 900, 3),
    ('swimming', '50 m backstroke', 'time', 24, 180, 4),
    ('swimming', '50 m breaststroke', 'time', 26, 200, 5),
    ('swimming', '50 m butterfly', 'time', 22, 180, 6),
    ('swimming', '4 × 50 m freestyle relay', 'time', 90, 600, 7),
    ('cross country', 'Cross country', 'time', 300, 5400, 1),
    ('cycling', 'Road race', 'time', 300, 21600, 1),
    ('cycling', 'Time trial', 'time', 60, 7200, 2),
    ('golf', 'Stroke play', 'score', 18, 250, 1)
  ) AS e(sport, name, measured, lowest, highest, sort_order)
  WHERE e.sport = lower(btrim(p_sport))
$$;

CREATE OR REPLACE FUNCTION public.sport_new_sport()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_WHEN = 'BEFORE' THEN
    NEW.results_by := COALESCE(NEW.results_by, sport_results_by_usual(NEW.name));
    RETURN NEW;
  END IF;
  INSERT INTO sport_events (school_id, sport_id, name, measured, best, lowest, highest, sort_order, created_by)
  SELECT NEW.school_id, NEW.id, u.name, u.measured, u.best, u.lowest, u.highest, u.sort_order, NEW.created_by FROM sport_usual_events(NEW.name) u
  ON CONFLICT DO NOTHING;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS sports_results_by ON public.sports;
CREATE TRIGGER sports_results_by BEFORE INSERT ON public.sports FOR EACH ROW EXECUTE FUNCTION public.sport_new_sport();
DROP TRIGGER IF EXISTS sports_usual_events ON public.sports;
CREATE TRIGGER sports_usual_events AFTER INSERT ON public.sports FOR EACH ROW EXECUTE FUNCTION public.sport_new_sport();

-- The sports that are there already, once: only those with no event.
INSERT INTO public.sport_events (school_id, sport_id, name, measured, best, lowest, highest, sort_order, created_by)
SELECT p.school_id, p.id, u.name, u.measured, u.best, u.lowest, u.highest, u.sort_order, p.created_by
FROM public.sports p CROSS JOIN LATERAL public.sport_usual_events(p.name) u
WHERE NOT EXISTS (SELECT 1 FROM public.sport_events e WHERE e.sport_id = p.id)
ON CONFLICT DO NOTHING;

-- =====================================================================
-- 3. What the functions share. Nobody can call these from outside
-- =====================================================================

CREATE OR REPLACE FUNCTION public.sport_stage_words(p_stage TEXT)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = public
AS $$
  SELECT CASE p_stage WHEN 'friendly' THEN 'Friendly' WHEN 'league' THEN 'League match' WHEN 'sports_day' THEN 'Sports day'
    WHEN 'tournament' THEN 'Tournament' WHEN 'zone' THEN 'Zone games' WHEN 'sub_county' THEN 'Sub-county games'
    WHEN 'county' THEN 'County games' WHEN 'regional' THEN 'Regional games' WHEN 'national' THEN 'National games' END
$$;

-- "County games", "Friendly against Moi Girls"
CREATE OR REPLACE FUNCTION public.sport_fixture_title(p_stage TEXT, p_name TEXT, p_opponent TEXT)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT COALESCE(p_name, public.sport_stage_words(p_stage)) || COALESCE(' against ' || p_opponent, '') $$;

-- A result as it is written: "11.24 s", "2:05.3", "4.52 m", "72".
CREATE OR REPLACE FUNCTION public.sport_mark(p_value NUMERIC, p_measured TEXT)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = public
AS $$
  SELECT CASE
    WHEN p_value IS NULL THEN NULL
    WHEN p_measured = 'distance' THEN CASE WHEN p_value = round(p_value, 2) THEN to_char(p_value, 'FM999990.00') ELSE trim_scale(p_value)::text END || ' m'
    WHEN p_measured = 'score' THEN trim_scale(p_value)::text
    WHEN p_value < 60 THEN trim_scale(p_value)::text || ' s'
    ELSE CASE WHEN p_value >= 3600 THEN floor(p_value / 3600)::int::text || ':' || lpad((floor(p_value / 60)::int % 60)::text, 2, '0')
              ELSE floor(p_value / 60)::int::text END
      || ':' || CASE WHEN p_value - floor(p_value / 60) * 60 < 10 THEN '0' ELSE '' END || trim_scale(p_value - floor(p_value / 60) * 60)::text
  END
$$;

-- Whether anything was typed of how a fixture went.
CREATE OR REPLACE FUNCTION public.sport_has_results(p_fixture_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM sport_fixtures f WHERE f.id = p_fixture_id AND (f.our_score IS NOT NULL OR f.team_place IS NOT NULL))
      OR EXISTS (SELECT 1 FROM sport_entries e WHERE e.fixture_id = p_fixture_id
                 AND (e.value IS NOT NULL OR e.place IS NOT NULL OR e.outcome IS NOT NULL OR e.scored IS NOT NULL OR e.played IS NOT NULL))
$$;

-- Whether a learner is, or was on the day of the fixture, in its squad, or in a squad of its sport
-- when it is for the whole sport.
CREATE OR REPLACE FUNCTION public.sport_of_fixture(p_fixture sport_fixtures, p_student_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM sport_squad_members m JOIN sport_squads q ON q.id = m.squad_id
    WHERE m.student_id = p_student_id AND m.school_id = p_fixture.school_id AND (m.left_on IS NULL OR m.left_on >= p_fixture.day)
      AND (q.id = p_fixture.squad_id OR (p_fixture.squad_id IS NULL AND q.sport_id = p_fixture.sport_id)))
$$;

-- Why a learner should not play in a fixture: none when nothing stands in the way.
CREATE OR REPLACE FUNCTION public.sport_reasons(p_fixture sport_fixtures, p_student_id UUID)
RETURNS TEXT[]
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_why     TEXT[] := '{}';
  v_born    DATE;
  v_status  TEXT;
  v_consent sport_consents;
  v_last    DATE;
  v_open    BOOLEAN;
BEGIN
  SELECT date_of_birth, COALESCE(status, 'Active') INTO v_born, v_status FROM students WHERE id = p_student_id AND school_id = p_fixture.school_id;
  IF NOT FOUND OR v_status <> 'Active' THEN RETURN ARRAY['Not at the school now']; END IF;
  SELECT bool_or(sport_unfit_last(u.cleared_on, u.until_day) IS NULL), max(sport_unfit_last(u.cleared_on, u.until_day)) INTO v_open, v_last
  FROM sport_unfit u
  WHERE u.school_id = p_fixture.school_id AND u.student_id = p_student_id AND u.withdrawn_at IS NULL
    AND p_fixture.day >= u.from_day AND COALESCE(p_fixture.day <= sport_unfit_last(u.cleared_on, u.until_day), true);
  IF v_open THEN v_why := v_why || 'Not fit, until cleared'::text;
  ELSIF v_last IS NOT NULL THEN v_why := v_why || format('Not fit until %s', to_char(v_last, 'FMDD FMMonth'));
  END IF;
  IF p_fixture.born_from IS NOT NULL AND v_born IS NULL THEN v_why := v_why || 'No date of birth'::text;
  ELSIF v_born < p_fixture.born_from THEN v_why := v_why || format('Born before %s', to_char(p_fixture.born_from, 'FMDD FMMonth YYYY'));
  END IF;
  SELECT * INTO v_consent FROM sport_consents WHERE school_id = p_fixture.school_id AND student_id = p_student_id AND year = sport_year(p_fixture.day);
  IF NOT FOUND THEN v_why := v_why || format('No consent form for %s', sport_year(p_fixture.day));
  ELSIF NOT v_consent.may_play THEN v_why := v_why || 'Parent said no to playing'::text;
  ELSIF p_fixture.is_away AND NOT v_consent.may_travel THEN v_why := v_why || 'No consent to travel'::text;
  END IF;
  RETURN v_why;
END;
$$;

-- Refuses a learner who may not be put on the team of a fixture.
CREATE OR REPLACE FUNCTION public.sport_check_pick(p_fixture sport_fixtures, p_student_id UUID)
RETURNS VOID
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name TEXT;
  v_why  TEXT[];
BEGIN
  SELECT sport_name(first_name, last_name) INTO v_name FROM students WHERE id = p_student_id AND school_id = p_fixture.school_id;
  IF NOT FOUND OR NOT sport_of_fixture(p_fixture, p_student_id) THEN
    RAISE EXCEPTION '% is not in %', COALESCE(v_name, 'This learner'),
      CASE WHEN p_fixture.squad_id IS NULL THEN 'a squad of this sport' ELSE 'the squad' END USING HINT = 'changed';
  END IF;
  IF p_fixture.day < sport_today() THEN RETURN; END IF; -- what has passed is written as it was
  v_why := sport_reasons(p_fixture, p_student_id);
  IF cardinality(v_why) > 0 THEN
    RAISE EXCEPTION '%', format('%s cannot be picked: %s', v_name, lower(left(v_why[1], 1)) || substr(v_why[1], 2));
  END IF;
END;
$$;

-- A fixture that the person asking may change, locked while they do.
CREATE OR REPLACE FUNCTION public.sport_fixture_of(p_school_id UUID, p_fixture_id UUID)
RETURNS sport_fixtures
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_fixture sport_fixtures;
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  SELECT * INTO v_fixture FROM sport_fixtures WHERE id = p_fixture_id AND school_id = p_school_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'This fixture was not found' USING ERRCODE = '42501'; END IF;
  IF v_fixture.squad_id IS NULL THEN PERFORM sport_check(p_school_id, 'sports.edit');
  ELSE PERFORM sport_check_squad(p_school_id, v_fixture.squad_id);
  END IF;
  IF v_fixture.cancelled_at IS NOT NULL THEN RAISE EXCEPTION 'This fixture was called off'; END IF;
  RETURN v_fixture;
END;
$$;

-- Whether the person asking sees a fixture: all of them, or those of their squads and sports, and
-- those where an athlete of theirs is picked.
CREATE OR REPLACE FUNCTION public.sport_sees_fixture(p_fixture sport_fixtures, p_all BOOLEAN, p_squads UUID[], p_sports UUID[])
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT p_all OR COALESCE(p_fixture.squad_id = ANY (p_squads), false) OR (p_fixture.squad_id IS NULL AND p_fixture.sport_id = ANY (p_sports))
    OR EXISTS (SELECT 1 FROM sport_entries e JOIN sport_squad_members m ON m.student_id = e.student_id AND m.left_on IS NULL
               WHERE e.fixture_id = p_fixture.id AND m.squad_id = ANY (p_squads))
$$;

-- A fixture as the pages read it.
CREATE OR REPLACE FUNCTION public.sport_fixture_row(p_fixture sport_fixtures, p_may BOOLEAN)
RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT jsonb_build_object('id', p_fixture.id, 'sport_id', p_fixture.sport_id, 'sport', p.name, 'squad_id', p_fixture.squad_id,
    'squad', sport_squad_words(p_fixture.squad_id), 'results_by', p_fixture.results_by, 'stage', p_fixture.stage, 'name', p_fixture.name,
    'opponent', p_fixture.opponent, 'title', sport_fixture_title(p_fixture.stage, p_fixture.name, p_fixture.opponent),
    'day', p_fixture.day, 'starts', left(p_fixture.starts::text, 5), 'minutes', p_fixture.minutes, 'is_away', p_fixture.is_away,
    'venue_id', p_fixture.venue_id, 'venue', (SELECT v.name FROM sport_venues v WHERE v.id = p_fixture.venue_id), 'location', p_fixture.location,
    'born_from', p_fixture.born_from, 'term', p_fixture.term, 'our_score', p_fixture.our_score, 'their_score', p_fixture.their_score,
    'team_place', p_fixture.team_place, 'note', p_fixture.note, 'cancelled', p_fixture.cancelled_at IS NOT NULL, 'may_work', p_may,
    'picked', (SELECT count(DISTINCT e.student_id) FROM sport_entries e WHERE e.fixture_id = p_fixture.id),
    'results', sport_has_results(p_fixture.id))
  FROM sports p WHERE p.id = p_fixture.sport_id
$$;

-- Why a time is taken: the squad is busy, or the venue is. Null when it is free. For a fixture, which
-- takes the whole venue.
CREATE OR REPLACE FUNCTION public.sport_fixture_clash(p_fixture UUID, p_squad UUID, p_day DATE, p_starts TIME, p_minutes INT, p_venue UUID)
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_from    INT := sport_minute(p_starts);
  v_session sport_sessions;
  v_other   sport_fixtures;
  v_name    TEXT;
BEGIN
  SELECT * INTO v_session FROM sport_sessions x WHERE x.squad_id = p_squad AND x.day = p_day AND x.cancelled_at IS NULL
    AND sport_minute(x.starts) < v_from + p_minutes AND v_from < sport_minute(x.starts) + x.minutes ORDER BY x.starts LIMIT 1;
  IF FOUND THEN RETURN format('The squad trains then, %s. Call that session off first', sport_hours_words(v_session.starts, v_session.minutes)); END IF;
  SELECT * INTO v_other FROM sport_fixtures x WHERE x.squad_id = p_squad AND x.day = p_day AND x.cancelled_at IS NULL AND x.id <> p_fixture
    AND sport_minute(x.starts) < v_from + p_minutes AND v_from < sport_minute(x.starts) + x.minutes ORDER BY x.starts LIMIT 1;
  IF FOUND THEN RETURN format('The squad has a fixture then: %s, %s', sport_fixture_title(v_other.stage, v_other.name, v_other.opponent), sport_hours_words(v_other.starts, v_other.minutes)); END IF;
  IF p_venue IS NULL THEN RETURN NULL; END IF;
  SELECT name INTO v_name FROM sport_venues WHERE id = p_venue;
  SELECT * INTO v_session FROM sport_sessions x WHERE x.venue_id = p_venue AND x.day = p_day AND x.cancelled_at IS NULL
    AND sport_minute(x.starts) < v_from + p_minutes AND v_from < sport_minute(x.starts) + x.minutes ORDER BY x.starts LIMIT 1;
  IF FOUND THEN RETURN format('%s is taken then: %s trains, %s', v_name, sport_squad_words(v_session.squad_id), sport_hours_words(v_session.starts, v_session.minutes)); END IF;
  SELECT * INTO v_other FROM sport_fixtures x WHERE x.venue_id = p_venue AND x.day = p_day AND x.cancelled_at IS NULL AND x.id <> p_fixture
    AND sport_minute(x.starts) < v_from + p_minutes AND v_from < sport_minute(x.starts) + x.minutes ORDER BY x.starts LIMIT 1;
  IF FOUND THEN RETURN format('%s is taken then: %s, %s', v_name, sport_fixture_title(v_other.stage, v_other.name, v_other.opponent), sport_hours_words(v_other.starts, v_other.minutes)); END IF;
  RETURN NULL;
END;
$$;

-- As in step 3, with fixtures: a squad with a fixture then, or a venue with one, is not free.
CREATE OR REPLACE FUNCTION public.sport_clash(p_session UUID, p_squad UUID, p_day DATE, p_starts TIME, p_minutes INT, p_venue UUID)
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_from    INT := sport_minute(p_starts);
  v_other   sport_sessions;
  v_fixture sport_fixtures;
  v_holds   INT;
  v_name    TEXT;
  v_most    INT;
BEGIN
  SELECT * INTO v_other FROM sport_sessions x WHERE x.squad_id = p_squad AND x.day = p_day AND x.cancelled_at IS NULL AND x.id <> p_session
    AND sport_minute(x.starts) < v_from + p_minutes AND v_from < sport_minute(x.starts) + x.minutes ORDER BY x.starts LIMIT 1;
  IF FOUND THEN RETURN format('The squad trains then already, %s', sport_hours_words(v_other.starts, v_other.minutes)); END IF;
  SELECT * INTO v_fixture FROM sport_fixtures x WHERE x.squad_id = p_squad AND x.day = p_day AND x.cancelled_at IS NULL
    AND sport_minute(x.starts) < v_from + p_minutes AND v_from < sport_minute(x.starts) + x.minutes ORDER BY x.starts LIMIT 1;
  IF FOUND THEN RETURN format('The squad plays then: %s, %s', sport_fixture_title(v_fixture.stage, v_fixture.name, v_fixture.opponent), sport_hours_words(v_fixture.starts, v_fixture.minutes)); END IF;
  IF p_venue IS NULL THEN RETURN NULL; END IF;
  SELECT holds, name INTO v_holds, v_name FROM sport_venues WHERE id = p_venue;
  SELECT * INTO v_fixture FROM sport_fixtures x WHERE x.venue_id = p_venue AND x.day = p_day AND x.cancelled_at IS NULL
    AND sport_minute(x.starts) < v_from + p_minutes AND v_from < sport_minute(x.starts) + x.minutes ORDER BY x.starts LIMIT 1;
  IF FOUND THEN RETURN format('%s is taken then: %s, %s', v_name, sport_fixture_title(v_fixture.stage, v_fixture.name, v_fixture.opponent), sport_hours_words(v_fixture.starts, v_fixture.minutes)); END IF;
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

-- As in step 3, with the matches: the time of a match counts for who was picked to play, or did
-- play. A meet does not count: it takes a day, of which an athlete is busy for a short time.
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
  ), played AS (        -- matches: those who played, or are picked to and are fit
    SELECT e.student_id, f.day, f.minutes
    FROM sport_entries e
    JOIN sport_fixtures f ON f.id = e.fixture_id AND f.school_id = p_school_id AND f.cancelled_at IS NULL AND f.results_by = 'match' AND f.minutes IS NOT NULL
    CROSS JOIN this_week w
    WHERE e.student_id = ANY (p_students) AND f.day BETWEEN w.monday - 28 AND w.monday + 6
      AND (e.played OR (e.played IS NULL AND NOT e.is_reserve AND NOT EXISTS (SELECT 1 FROM sport_unfit u
        WHERE u.school_id = p_school_id AND u.student_id = e.student_id AND u.withdrawn_at IS NULL
          AND f.day >= u.from_day AND COALESCE(f.day <= sport_unfit_last(u.cleared_on, u.until_day), true))))
  ), trained AS (
    SELECT x.student_id, date_trunc('week', x.day)::date AS monday, sum(x.minutes) AS minutes
    FROM (
      SELECT h.student_id, h.day, h.minutes
      FROM held h
      LEFT JOIN sport_attendance a ON a.session_id = h.id AND a.student_id = h.student_id
      WHERE a.status IN ('present', 'late') OR (a.status IS NULL AND NOT EXISTS (SELECT 1 FROM sport_unfit u
        WHERE u.school_id = p_school_id AND u.student_id = h.student_id AND u.withdrawn_at IS NULL
          AND h.day >= u.from_day AND COALESCE(h.day <= sport_unfit_last(u.cleared_on, u.until_day), true)))
      UNION ALL
      SELECT p.student_id, p.day, p.minutes FROM played p
    ) AS x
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

-- =====================================================================
-- 4. Fixtures, and who is picked
-- =====================================================================

CREATE OR REPLACE FUNCTION public.save_sport_fixture(p_school_id UUID, p_id UUID, p_values JSONB)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_old      sport_fixtures;
  v_new      sport_fixtures;
  v_sport    sports;
  v_squad    sport_squads;
  v_ground   sport_venues;
  v_why      TEXT;
  v_starts   TEXT := NULLIF(p_values ->> 'starts', '');
  v_minutes  TEXT := NULLIF(p_values ->> 'minutes', '');
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  SELECT * INTO v_old FROM sport_fixtures WHERE id = p_id FOR UPDATE;
  IF FOUND THEN v_old := sport_fixture_of(p_school_id, p_id); END IF; -- theirs to change, and not called off
  v_new := v_old;
  v_new.id := p_id;
  v_new.school_id := p_school_id;
  v_new.squad_id := NULLIF(p_values ->> 'squad_id', '')::uuid;
  IF v_new.squad_id IS NULL THEN
    PERFORM sport_check(p_school_id, 'sports.edit');
    SELECT * INTO v_sport FROM sports WHERE id = NULLIF(p_values ->> 'sport_id', '')::uuid AND school_id = p_school_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Choose a sport'; END IF;
  ELSE
    PERFORM sport_check_squad(p_school_id, v_new.squad_id);
    SELECT * INTO v_squad FROM sport_squads WHERE id = v_new.squad_id FOR NO KEY UPDATE; -- one booking of a squad at a time
    IF NOT v_squad.is_active AND v_new.squad_id IS DISTINCT FROM v_old.squad_id THEN RAISE EXCEPTION 'This squad no longer plays'; END IF;
    SELECT * INTO v_sport FROM sports WHERE id = v_squad.sport_id;
  END IF;
  IF NOT v_sport.is_active AND v_sport.id IS DISTINCT FROM v_old.sport_id THEN RAISE EXCEPTION '% is not played now', v_sport.name; END IF;
  v_new.sport_id := v_sport.id;
  IF v_old.id IS NOT NULL AND (v_old.sport_id <> v_new.sport_id OR v_old.squad_id IS DISTINCT FROM v_new.squad_id)
     AND EXISTS (SELECT 1 FROM sport_entries WHERE fixture_id = p_id) THEN
    RAISE EXCEPTION 'Take the team out before changing whose fixture it is';
  END IF;
  -- Its results stay as they were typed, so how it is played stays with them.
  v_new.results_by := CASE WHEN v_old.sport_id = v_new.sport_id AND (sport_has_results(p_id) OR EXISTS (SELECT 1 FROM sport_entries WHERE fixture_id = p_id))
    THEN v_old.results_by ELSE v_sport.results_by END;

  v_new.stage := COALESCE(NULLIF(p_values ->> 'stage', ''), 'friendly');
  IF sport_stage_words(v_new.stage) IS NULL THEN RAISE EXCEPTION 'Say what kind of fixture it is'; END IF;
  v_new.name := sport_text(p_values ->> 'name');
  v_new.opponent := sport_text(p_values ->> 'opponent');
  v_new.location := sport_text(p_values ->> 'location');
  v_new.note := CASE WHEN p_values ? 'note' THEN sport_text(p_values ->> 'note') ELSE v_old.note END;
  IF length(v_new.name) > 80 OR length(v_new.opponent) > 80 OR length(v_new.location) > 80 THEN RAISE EXCEPTION 'Keep each name to 80 letters'; END IF;
  IF length(v_new.note) > 300 THEN RAISE EXCEPTION 'Keep the note to 300 letters'; END IF;

  v_new.day := NULLIF(p_values ->> 'day', '')::date;
  IF v_new.day IS NULL OR (v_new.day IS DISTINCT FROM v_old.day AND NOT v_new.day BETWEEN sport_today() - 365 AND sport_today() + 370) THEN
    RAISE EXCEPTION 'Look at the day again';
  END IF;
  IF v_new.day > sport_today() AND v_old.id IS NOT NULL AND sport_has_results(p_id) THEN
    RAISE EXCEPTION 'It has results, so it cannot move to a day that has not come';
  END IF;
  IF (v_starts IS NULL) <> (v_minutes IS NULL) THEN RAISE EXCEPTION 'Give both the time it starts and how long it takes, or neither'; END IF;
  v_new.starts := NULL;
  v_new.minutes := NULL;
  IF v_starts IS NOT NULL THEN
    IF v_starts !~ '^([01]?[0-9]|2[0-3]):[0-5][0-9]$' THEN RAISE EXCEPTION 'Give the time it starts, such as 14:00'; END IF;
    IF v_minutes !~ '^[0-9]{1,3}$' OR v_minutes::int NOT BETWEEN 10 AND 720 THEN RAISE EXCEPTION 'It takes from 10 minutes to 12 hours'; END IF;
    v_new.starts := v_starts::time;
    v_new.minutes := v_minutes::int;
    IF sport_minute(v_new.starts) + v_new.minutes > 1440 THEN RAISE EXCEPTION 'It ends on the day that it starts'; END IF;
  END IF;

  v_new.is_away := COALESCE((p_values ->> 'is_away')::boolean, false);
  v_new.venue_id := CASE WHEN v_new.is_away THEN NULL ELSE NULLIF(p_values ->> 'venue_id', '')::uuid END;
  IF NOT v_new.is_away THEN v_new.location := NULL; END IF;
  IF v_new.venue_id IS NOT NULL THEN
    IF v_new.starts IS NULL THEN RAISE EXCEPTION 'Give the time, so that the venue can be booked'; END IF;
    SELECT * INTO v_ground FROM sport_venues WHERE id = v_new.venue_id AND school_id = p_school_id FOR UPDATE; -- one booking of a venue at a time
    IF NOT FOUND THEN RAISE EXCEPTION 'This venue was not found' USING HINT = 'changed'; END IF;
    IF NOT v_ground.is_active AND v_new.venue_id IS DISTINCT FROM v_old.venue_id THEN RAISE EXCEPTION '% is not used now', v_ground.name; END IF;
  END IF;

  v_new.born_from := NULLIF(p_values ->> 'born_from', '')::date;
  IF v_new.born_from IS NOT NULL AND NOT v_new.born_from BETWEEN DATE '1950-01-01' AND sport_today() THEN RAISE EXCEPTION 'Look at the day of birth again'; END IF;
  v_new.term := NULLIF(p_values ->> 'term', '')::int;
  IF v_new.term IS NULL OR v_new.term NOT BETWEEN 1 AND 3 THEN RAISE EXCEPTION 'Choose the term'; END IF;

  -- A new booking, or one that moved. What was booked before this stays.
  IF v_new.starts IS NOT NULL AND (v_old.id IS NULL OR v_old.day IS DISTINCT FROM v_new.day OR v_old.starts IS DISTINCT FROM v_new.starts
      OR v_old.minutes IS DISTINCT FROM v_new.minutes OR v_old.venue_id IS DISTINCT FROM v_new.venue_id OR v_old.squad_id IS DISTINCT FROM v_new.squad_id) THEN
    v_why := sport_fixture_clash(p_id, v_new.squad_id, v_new.day, v_new.starts, v_new.minutes, v_new.venue_id);
    IF v_why IS NOT NULL THEN RAISE EXCEPTION '%', v_why; END IF;
  END IF;
  IF v_old.id IS NOT NULL THEN
    IF v_new.results_by <> v_old.results_by THEN
      v_new.our_score := NULL;
      v_new.their_score := NULL;
    END IF;
    IF v_new.stage IN ('friendly', 'league') THEN v_new.team_place := NULL; END IF;
    UPDATE sport_fixtures SET sport_id = v_new.sport_id, squad_id = v_new.squad_id, results_by = v_new.results_by, stage = v_new.stage, name = v_new.name,
      opponent = v_new.opponent, day = v_new.day, starts = v_new.starts, minutes = v_new.minutes, is_away = v_new.is_away, venue_id = v_new.venue_id,
      location = v_new.location, born_from = v_new.born_from, term = v_new.term, note = v_new.note, our_score = v_new.our_score,
      their_score = v_new.their_score, team_place = v_new.team_place WHERE id = p_id;
  ELSE
    INSERT INTO sport_fixtures (id, school_id, sport_id, squad_id, results_by, stage, name, opponent, day, starts, minutes, is_away, venue_id, location, born_from, term, note, created_by)
    VALUES (p_id, p_school_id, v_new.sport_id, v_new.squad_id, v_new.results_by, v_new.stage, v_new.name, v_new.opponent, v_new.day, v_new.starts, v_new.minutes,
      v_new.is_away, v_new.venue_id, v_new.location, v_new.born_from, v_new.term, v_new.note, auth.uid());
  END IF;
  RETURN p_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_sport_fixture(p_school_id UUID, p_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_fixture sport_fixtures;
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  SELECT * INTO v_fixture FROM sport_fixtures WHERE id = p_id AND school_id = p_school_id;
  IF FOUND AND v_fixture.cancelled_at IS NOT NULL THEN -- the answer was lost on the way
    IF v_fixture.squad_id IS NULL THEN PERFORM sport_check(p_school_id, 'sports.edit'); ELSE PERFORM sport_check_squad(p_school_id, v_fixture.squad_id); END IF;
    RETURN;
  END IF;
  v_fixture := sport_fixture_of(p_school_id, p_id);
  IF sport_has_results(p_id) THEN RAISE EXCEPTION 'It has results, so it was played'; END IF;
  UPDATE sport_fixtures SET cancelled_at = now(), cancelled_by = auth.uid() WHERE id = p_id;
END;
$$;

-- The team of a match: who is in it, who is a reserve, and where each one plays. It takes the place
-- of the team that was there. picks: [{ student_id, is_reserve, position }]
CREATE OR REPLACE FUNCTION public.save_sport_team(p_school_id UUID, p_fixture_id UUID, p_picks JSONB)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_fixture sport_fixtures := sport_fixture_of(p_school_id, p_fixture_id);
  v_ids     UUID[];
  v_pick    RECORD;
  v_name    TEXT;
BEGIN
  IF v_fixture.results_by <> 'match' THEN RAISE EXCEPTION 'Athletes are entered in the events of this fixture'; END IF;
  IF p_picks IS NULL OR jsonb_typeof(p_picks) <> 'array' THEN RAISE EXCEPTION 'Choose the team'; END IF;
  IF jsonb_array_length(p_picks) > 80 THEN RAISE EXCEPTION 'That is more than 80 players'; END IF;
  v_ids := ARRAY(SELECT DISTINCT (x ->> 'student_id')::uuid FROM jsonb_array_elements(p_picks) x);
  SELECT sport_name(s.first_name, s.last_name) INTO v_name FROM sport_entries e JOIN students s ON s.id = e.student_id
  WHERE e.fixture_id = p_fixture_id AND NOT e.student_id = ANY (v_ids) AND e.scored > 0 ORDER BY 1 LIMIT 1;
  IF FOUND THEN RAISE EXCEPTION '% scored in it. Take the score out of the results first', v_name; END IF;
  FOR v_pick IN
    SELECT DISTINCT ON (student_id) * FROM (
      SELECT (x ->> 'student_id')::uuid AS student_id, COALESCE((x ->> 'is_reserve')::boolean, false) AS is_reserve, sport_text(x ->> 'position') AS position
      FROM jsonb_array_elements(p_picks) x) AS p
    ORDER BY student_id
  LOOP
    IF length(v_pick.position) > 40 THEN RAISE EXCEPTION 'Keep each position to 40 letters'; END IF;
    IF NOT EXISTS (SELECT 1 FROM sport_entries WHERE fixture_id = p_fixture_id AND student_id = v_pick.student_id) THEN
      PERFORM sport_check_pick(v_fixture, v_pick.student_id);
    END IF;
    INSERT INTO sport_entries (school_id, fixture_id, student_id, is_reserve, position, picked_by)
    VALUES (p_school_id, p_fixture_id, v_pick.student_id, v_pick.is_reserve, v_pick.position, auth.uid())
    ON CONFLICT (fixture_id, student_id) WHERE event_id IS NULL
    DO UPDATE SET is_reserve = EXCLUDED.is_reserve, position = EXCLUDED.position
    WHERE (sport_entries.is_reserve, sport_entries.position) IS DISTINCT FROM (EXCLUDED.is_reserve, EXCLUDED.position);
  END LOOP;
  DELETE FROM sport_entries WHERE fixture_id = p_fixture_id AND NOT student_id = ANY (v_ids);
  RETURN cardinality(v_ids);
END;
$$;

-- Who is in one event of a meet. It takes the place of those who were there.
CREATE OR REPLACE FUNCTION public.save_sport_event_entries(p_school_id UUID, p_fixture_id UUID, p_event_id UUID, p_student_ids UUID[])
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_fixture sport_fixtures := sport_fixture_of(p_school_id, p_fixture_id);
  v_event   sport_events;
  v_ids     UUID[] := ARRAY(SELECT DISTINCT x FROM unnest(p_student_ids) x WHERE x IS NOT NULL);
  v_id      UUID;
  v_name    TEXT;
BEGIN
  IF v_fixture.results_by <> 'events' THEN RAISE EXCEPTION 'This fixture has a team, not events'; END IF;
  SELECT * INTO v_event FROM sport_events WHERE id = p_event_id AND sport_id = v_fixture.sport_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'This event was not found' USING HINT = 'changed'; END IF;
  IF cardinality(v_ids) > 100 THEN RAISE EXCEPTION 'That is more than 100 athletes'; END IF;
  SELECT sport_name(s.first_name, s.last_name) INTO v_name FROM sport_entries e JOIN students s ON s.id = e.student_id
  WHERE e.fixture_id = p_fixture_id AND e.event_id = p_event_id AND NOT e.student_id = ANY (v_ids)
    AND (e.value IS NOT NULL OR e.place IS NOT NULL OR e.outcome IS NOT NULL) ORDER BY 1 LIMIT 1;
  IF FOUND THEN RAISE EXCEPTION '% has a result in it. Take the result out first', v_name; END IF;
  FOREACH v_id IN ARRAY v_ids LOOP
    IF EXISTS (SELECT 1 FROM sport_entries WHERE fixture_id = p_fixture_id AND event_id = p_event_id AND student_id = v_id) THEN CONTINUE; END IF;
    IF NOT v_event.is_active THEN RAISE EXCEPTION '% is not run now', v_event.name; END IF;
    PERFORM sport_check_pick(v_fixture, v_id);
    INSERT INTO sport_entries (school_id, fixture_id, student_id, event_id, picked_by) VALUES (p_school_id, p_fixture_id, v_id, p_event_id, auth.uid());
  END LOOP;
  DELETE FROM sport_entries WHERE fixture_id = p_fixture_id AND event_id = p_event_id AND NOT student_id = ANY (v_ids);
  RETURN cardinality(v_ids);
END;
$$;

-- How it went. values: { our_score, their_score, team_place, note,
--   entries: [{ id, played, scored, value, place, outcome }] }
CREATE OR REPLACE FUNCTION public.save_sport_result(p_school_id UUID, p_fixture_id UUID, p_values JSONB)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_fixture sport_fixtures := sport_fixture_of(p_school_id, p_fixture_id);
  v_row     JSONB;
  v_entry   sport_entries;
  v_event   sport_events;
  v_value   NUMERIC;
  v_outcome TEXT;
  v_whole   TEXT := '^[0-9]{1,6}$';
  v_our     TEXT := NULLIF(p_values ->> 'our_score', '');
  v_their   TEXT := NULLIF(p_values ->> 'their_score', '');
  v_place   TEXT := NULLIF(p_values ->> 'team_place', '');
  v_note    TEXT := CASE WHEN p_values ? 'note' THEN sport_text(p_values ->> 'note') ELSE v_fixture.note END;
  v_name    TEXT;
  v_text    TEXT;
BEGIN
  IF v_fixture.day > sport_today() THEN RAISE EXCEPTION 'It has not been played yet'; END IF;
  IF v_fixture.results_by = 'match' THEN
    IF (v_our IS NULL) <> (v_their IS NULL) THEN RAISE EXCEPTION 'Type the score of both sides'; END IF;
    IF v_our !~ v_whole OR v_their !~ v_whole OR v_our::int > 100000 OR v_their::int > 100000 THEN RAISE EXCEPTION 'A score is a whole number'; END IF;
  ELSE
    v_our := NULL;
    v_their := NULL;
  END IF;
  IF v_place IS NOT NULL THEN
    IF v_fixture.stage IN ('friendly', 'league') THEN RAISE EXCEPTION 'A friendly or a league match has no place'; END IF;
    IF v_place !~ v_whole OR v_place::int NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'The place is a number from 1'; END IF;
  END IF;
  IF length(v_note) > 300 THEN RAISE EXCEPTION 'Keep the note to 300 letters'; END IF;
  UPDATE sport_fixtures SET our_score = v_our::int, their_score = v_their::int, team_place = v_place::int, note = v_note
  WHERE id = p_fixture_id AND (our_score, their_score, team_place, note) IS DISTINCT FROM (v_our::int, v_their::int, v_place::int, v_note);

  FOR v_row IN SELECT x FROM jsonb_array_elements(COALESCE(p_values -> 'entries', '[]')) x LOOP
    SELECT * INTO v_entry FROM sport_entries WHERE id = (v_row ->> 'id')::uuid AND fixture_id = p_fixture_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'The team has changed. Look at it again' USING HINT = 'changed'; END IF;
    SELECT sport_name(first_name, last_name) INTO v_name FROM students WHERE id = v_entry.student_id;
    IF v_fixture.results_by = 'match' THEN
      v_text := NULLIF(v_row ->> 'scored', '');
      IF v_text !~ v_whole OR v_text::int > 10000 THEN RAISE EXCEPTION 'What % scored is a whole number', v_name; END IF;
      UPDATE sport_entries SET played = (v_row ->> 'played')::boolean,
        scored = CASE WHEN COALESCE((v_row ->> 'played')::boolean, true) THEN NULLIF(v_text::int, 0) END
      WHERE id = v_entry.id AND (played, scored) IS DISTINCT FROM ((v_row ->> 'played')::boolean, CASE WHEN COALESCE((v_row ->> 'played')::boolean, true) THEN NULLIF(v_text::int, 0) END);
    ELSE
      SELECT * INTO v_event FROM sport_events WHERE id = v_entry.event_id;
      v_outcome := NULLIF(v_row ->> 'outcome', '');
      IF v_outcome IS NOT NULL AND v_outcome NOT IN ('dns', 'dnf', 'dq') THEN RAISE EXCEPTION 'Say what happened'; END IF;
      v_text := NULLIF(v_row ->> 'value', '');
      IF v_text !~ '^[0-9]{1,7}(\.[0-9]{1,3})?$' THEN RAISE EXCEPTION 'Type a number for % in %', v_name, v_event.name; END IF;
      v_value := v_text::numeric;
      IF v_value IS NOT NULL AND NOT v_value BETWEEN v_event.lowest AND v_event.highest THEN
        RAISE EXCEPTION '% for %: from % to %', v_event.name, v_name, sport_mark(v_event.lowest, v_event.measured), sport_mark(v_event.highest, v_event.measured);
      END IF;
      v_text := NULLIF(v_row ->> 'place', '');
      IF v_text !~ v_whole OR v_text::int NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'A place is a number from 1'; END IF;
      IF v_outcome IS NOT NULL AND (v_value IS NOT NULL OR v_text IS NOT NULL) THEN RAISE EXCEPTION '% cannot have a result and also not finish', v_name; END IF;
      UPDATE sport_entries SET value = v_value, place = v_text::int, outcome = v_outcome
      WHERE id = v_entry.id AND (value, place, outcome) IS DISTINCT FROM (v_value, v_text::int, v_outcome);
    END IF;
  END LOOP;
END;
$$;

-- =====================================================================
-- 5. Settings, events and school records from before
-- =====================================================================

CREATE OR REPLACE FUNCTION public.set_sport_results_by(p_school_id UUID, p_sport_id UUID, p_results_by TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM sport_check(p_school_id, 'sports.setup');
  IF p_results_by NOT IN ('match', 'events') THEN RAISE EXCEPTION 'Choose a match score, or events'; END IF;
  UPDATE sports SET results_by = p_results_by WHERE id = p_sport_id AND school_id = p_school_id AND results_by <> p_results_by;
  IF NOT FOUND AND NOT EXISTS (SELECT 1 FROM sports WHERE id = p_sport_id AND school_id = p_school_id) THEN
    RAISE EXCEPTION 'This sport was not found' USING ERRCODE = '42501';
  END IF;
  -- Its fixtures with nobody picked and nothing typed go along. The others stay as they were played.
  UPDATE sport_fixtures f SET results_by = p_results_by
  WHERE f.school_id = p_school_id AND f.sport_id = p_sport_id AND f.results_by <> p_results_by
    AND NOT sport_has_results(f.id) AND NOT EXISTS (SELECT 1 FROM sport_entries e WHERE e.fixture_id = f.id);
END;
$$;

CREATE OR REPLACE FUNCTION public.save_sport_event(p_school_id UUID, p_id UUID, p_values JSONB)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_old      sport_events;
  v_sport    UUID;
  v_name     TEXT := sport_text(p_values ->> 'name');
  v_measured TEXT := p_values ->> 'measured';
  v_best     TEXT;
  v_active   BOOLEAN := COALESCE((p_values ->> 'is_active')::boolean, true);
  v_lowest   NUMERIC;
  v_highest  NUMERIC;
BEGIN
  PERFORM sport_check(p_school_id, 'sports.setup');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  SELECT * INTO v_old FROM sport_events WHERE id = p_id FOR UPDATE;
  IF FOUND AND v_old.school_id <> p_school_id THEN RAISE EXCEPTION 'This event was not found' USING ERRCODE = '42501'; END IF;
  v_sport := COALESCE(v_old.sport_id, NULLIF(p_values ->> 'sport_id', '')::uuid);
  IF NOT EXISTS (SELECT 1 FROM sports WHERE id = v_sport AND school_id = p_school_id) THEN RAISE EXCEPTION 'Choose a sport'; END IF;
  IF v_name IS NULL THEN RAISE EXCEPTION 'The event needs a name, such as "100 m"'; END IF;
  IF length(v_name) > 60 THEN RAISE EXCEPTION 'A name of 60 letters at most'; END IF;
  IF v_measured IS NULL OR v_measured NOT IN ('time', 'distance', 'score') THEN RAISE EXCEPTION 'Choose what is measured'; END IF;
  v_best := CASE v_measured WHEN 'time' THEN 'less' WHEN 'distance' THEN 'more' ELSE p_values ->> 'best' END;
  IF v_best IS NULL OR v_best NOT IN ('less', 'more') THEN RAISE EXCEPTION 'Say which is better'; END IF;
  IF v_old.id IS NOT NULL AND (v_old.measured <> v_measured OR v_old.best <> v_best)
     AND (EXISTS (SELECT 1 FROM sport_entries WHERE event_id = p_id AND value IS NOT NULL) OR EXISTS (SELECT 1 FROM sport_records WHERE event_id = p_id)) THEN
    RAISE EXCEPTION 'It has results, so what it measures stays. Make a new event instead';
  END IF;
  -- A usual event keeps its limits while it measures the same thing.
  IF v_old.id IS NOT NULL AND v_old.measured = v_measured THEN
    v_lowest := v_old.lowest;
    v_highest := v_old.highest;
  ELSE
    v_lowest := CASE v_measured WHEN 'time' THEN 1 WHEN 'distance' THEN 0.01 ELSE 0 END;
    v_highest := CASE v_measured WHEN 'time' THEN 86400 WHEN 'distance' THEN 1000 ELSE 1000000 END;
  END IF;
  INSERT INTO sport_events (id, school_id, sport_id, name, measured, best, lowest, highest, is_active, created_by)
  VALUES (p_id, p_school_id, v_sport, v_name, v_measured, v_best, v_lowest, v_highest, v_active, auth.uid())
  ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, measured = EXCLUDED.measured, best = EXCLUDED.best, lowest = EXCLUDED.lowest, highest = EXCLUDED.highest, is_active = EXCLUDED.is_active;
  RETURN p_id;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'There is an event called "%" for this sport already', v_name;
END;
$$;

CREATE OR REPLACE FUNCTION public.save_sport_record(p_school_id UUID, p_id UUID, p_values JSONB)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event  sport_events;
  v_sex    TEXT := p_values ->> 'sex';
  v_text   TEXT := NULLIF(p_values ->> 'value', '');
  v_holder TEXT := sport_text(p_values ->> 'holder');
  v_year   TEXT := NULLIF(p_values ->> 'year', '');
  v_note   TEXT := sport_text(p_values ->> 'note');
BEGIN
  PERFORM sport_check(p_school_id, 'sports.edit');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  IF EXISTS (SELECT 1 FROM sport_records WHERE id = p_id) THEN -- the answer was lost on the way
    IF NOT EXISTS (SELECT 1 FROM sport_records WHERE id = p_id AND school_id = p_school_id) THEN RAISE EXCEPTION 'This record was not found' USING ERRCODE = '42501'; END IF;
    RETURN p_id;
  END IF;
  SELECT * INTO v_event FROM sport_events WHERE id = NULLIF(p_values ->> 'event_id', '')::uuid AND school_id = p_school_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Choose the event'; END IF;
  IF v_sex IS NULL OR v_sex NOT IN ('M', 'F') THEN RAISE EXCEPTION 'Choose boys or girls'; END IF;
  IF v_text IS NULL OR v_text !~ '^[0-9]{1,7}(\.[0-9]{1,3})?$' THEN RAISE EXCEPTION 'Type the record'; END IF;
  IF v_text::numeric = 0 THEN RAISE EXCEPTION 'A record is more than 0'; END IF;
  IF NOT v_text::numeric BETWEEN v_event.lowest AND v_event.highest THEN
    RAISE EXCEPTION 'From % to %', sport_mark(v_event.lowest, v_event.measured), sport_mark(v_event.highest, v_event.measured);
  END IF;
  IF v_holder IS NULL THEN RAISE EXCEPTION 'Type who holds it'; END IF;
  IF length(v_holder) > 120 THEN RAISE EXCEPTION 'Keep the name to 120 letters'; END IF;
  IF v_year IS NOT NULL AND (v_year !~ '^[0-9]{4}$' OR v_year::int NOT BETWEEN 1900 AND sport_year(sport_today())) THEN RAISE EXCEPTION 'Look at the year again'; END IF;
  IF length(v_note) > 200 THEN RAISE EXCEPTION 'Keep the note to 200 letters'; END IF;
  INSERT INTO sport_records (id, school_id, event_id, sex, value, holder, year, note, created_by)
  VALUES (p_id, p_school_id, v_event.id, v_sex, v_text::numeric, v_holder, v_year::int, v_note, auth.uid());
  RETURN p_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.withdraw_sport_record(p_school_id UUID, p_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM sport_check(p_school_id, 'sports.edit');
  IF NOT EXISTS (SELECT 1 FROM sport_records WHERE id = p_id AND school_id = p_school_id) THEN RAISE EXCEPTION 'This record was not found' USING ERRCODE = '42501'; END IF;
  UPDATE sport_records SET withdrawn_at = now(), withdrawn_by = auth.uid() WHERE id = p_id AND withdrawn_at IS NULL;
END;
$$;

-- =====================================================================
-- 6. What the pages read
-- =====================================================================

-- The fixtures from a day to a day, with what a new one can be made for.
CREATE OR REPLACE FUNCTION public.get_sports_fixtures(p_school_id UUID, p_from DATE, p_to DATE)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_all    BOOLEAN;
  v_edit   BOOLEAN;
  v_mine   UUID[];
  v_sports UUID[];
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  v_all := sport_has(p_school_id, 'sports.see');
  v_edit := sport_has(p_school_id, 'sports.edit');
  v_mine := ARRAY(SELECT sport_my_squads());
  v_sports := sport_coached(p_school_id);
  RETURN jsonb_build_object(
    'whole_sports', v_edit,
    -- mine: it is theirs to pick and to type. That is the coach of the squad, and where nobody
    -- coaches it, or it is of a whole sport, those who work on all of Sports.
    'fixtures', (SELECT COALESCE(jsonb_agg(sport_fixture_row(f, v_edit OR COALESCE(f.squad_id = ANY (v_mine), false)) || jsonb_build_object('mine',
                     COALESCE(f.squad_id = ANY (v_mine), false) OR (v_edit AND NOT EXISTS (SELECT 1 FROM sport_squad_coaches c WHERE c.squad_id = f.squad_id)))
                   ORDER BY f.day, f.starts NULLS LAST, f.created_at), '[]')
                 FROM sport_fixtures f WHERE f.school_id = p_school_id AND f.day BETWEEN p_from AND p_to AND sport_sees_fixture(f, v_all, v_mine, v_sports)),
    'squads', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', q.id, 'sport_id', q.sport_id, 'sport', p.name, 'name', q.name, 'gender', q.gender, 'born_from', q.born_from)
                 ORDER BY lower(p.name), lower(q.name), q.gender), '[]')
               FROM sport_squads q JOIN sports p ON p.id = q.sport_id
               WHERE q.school_id = p_school_id AND q.is_active AND (v_edit OR q.id = ANY (v_mine))),
    'sports', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'results_by', p.results_by, 'is_active', p.is_active) ORDER BY lower(p.name)), '[]')
               FROM sports p WHERE p.school_id = p_school_id),
    'venues', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'is_active', v.is_active) ORDER BY lower(v.name)), '[]')
               FROM sport_venues v WHERE v.school_id = p_school_id));
END;
$$;

-- One fixture: its team or events, how they did, and who can still be picked. A person's name,
-- class and why they should not play; who may work on it also gets what the team list prints.
CREATE OR REPLACE FUNCTION public.get_sports_fixture(p_school_id UUID, p_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_fixture sport_fixtures;
  v_may     BOOLEAN;
  v_mine    UUID[];
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  SELECT * INTO v_fixture FROM sport_fixtures WHERE id = p_id AND school_id = p_school_id;
  v_mine := ARRAY(SELECT sport_my_squads());
  IF NOT FOUND OR NOT sport_sees_fixture(v_fixture, sport_has(p_school_id, 'sports.see'), v_mine, sport_coached(p_school_id)) THEN RETURN NULL; END IF;
  v_may := sport_has(p_school_id, 'sports.edit') OR COALESCE(v_fixture.squad_id = ANY (v_mine), false);
  RETURN sport_fixture_row(v_fixture, v_may) || jsonb_build_object(
    'events', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'measured', v.measured, 'best', v.best, 'lowest', v.lowest, 'highest', v.highest, 'is_active', v.is_active)
                 ORDER BY v.sort_order, lower(v.name)), '[]')
               FROM sport_events v WHERE v.sport_id = v_fixture.sport_id AND (v.is_active OR EXISTS (SELECT 1 FROM sport_entries e WHERE e.fixture_id = p_id AND e.event_id = v.id))),
    'entries', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', e.id, 'student_id', s.id, 'adm_no', s.adm_no, 'name', sport_name(s.first_name, s.last_name),
                   'gender', sport_gender(s.gender), 'level_id', s.level_id, 'stream', t.name, 'date_of_birth', CASE WHEN v_may THEN s.date_of_birth END,
                   'upi_number', CASE WHEN v_may THEN s.upi_number END, 'birth_cert_no', CASE WHEN v_may THEN s.birth_cert_no END,
                   'photo_path', CASE WHEN v_may THEN s.photo_path END,
                   'event_id', e.event_id, 'is_reserve', e.is_reserve, 'position', e.position, 'played', e.played, 'scored', e.scored,
                   'value', e.value, 'place', e.place, 'outcome', e.outcome,
                   'reasons', CASE WHEN v_may THEN to_jsonb(sport_reasons(v_fixture, s.id) || CASE WHEN sport_of_fixture(v_fixture, s.id) THEN '{}'::text[] ELSE ARRAY['Not in the squad now'] END) ELSE '[]'::jsonb END)
                 ORDER BY e.is_reserve, lower(sport_name(s.first_name, s.last_name)), s.adm_no), '[]')
               FROM sport_entries e JOIN students s ON s.id = e.student_id LEFT JOIN streams t ON t.id = s.stream_id WHERE e.fixture_id = p_id),
    'candidates', CASE WHEN v_may AND v_fixture.cancelled_at IS NULL THEN
      (SELECT COALESCE(jsonb_agg(jsonb_build_object('student_id', s.id, 'adm_no', s.adm_no, 'name', sport_name(s.first_name, s.last_name), 'gender', sport_gender(s.gender),
          'level_id', s.level_id, 'stream', t.name, 'date_of_birth', s.date_of_birth, 'position', c.position, 'squads', c.squads, 'reasons', to_jsonb(sport_reasons(v_fixture, s.id)))
          ORDER BY lower(sport_name(s.first_name, s.last_name)), s.adm_no), '[]')
       FROM (SELECT m.student_id, max(m.position) AS position, jsonb_agg(DISTINCT q.name) AS squads
             FROM sport_squad_members m JOIN sport_squads q ON q.id = m.squad_id
             WHERE m.school_id = p_school_id AND (m.left_on IS NULL OR m.left_on >= v_fixture.day)
               AND (q.id = v_fixture.squad_id OR (v_fixture.squad_id IS NULL AND q.sport_id = v_fixture.sport_id AND q.is_active))
             GROUP BY m.student_id) AS c
       JOIN students s ON s.id = c.student_id AND COALESCE(s.status, 'Active') = 'Active'
       LEFT JOIN streams t ON t.id = s.stream_id)
      ELSE '[]'::jsonb END);
END;
$$;

-- Every result of an event that counts: of a fixture that was not called off, finished and measured.
CREATE OR REPLACE FUNCTION public.sport_event_marks(p_school_id UUID)
RETURNS TABLE (entry_id UUID, student_id UUID, event_id UUID, fixture_id UUID, day DATE, value NUMERIC, score NUMERIC)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT e.id, e.student_id, e.event_id, f.id, f.day, e.value, CASE v.best WHEN 'less' THEN -e.value ELSE e.value END
  FROM sport_entries e
  JOIN sport_fixtures f ON f.id = e.fixture_id AND f.cancelled_at IS NULL
  JOIN sport_events v ON v.id = e.event_id
  WHERE e.school_id = p_school_id AND e.value IS NOT NULL AND e.outcome IS NULL
$$;

-- The medals: the first three of an event, and the players of a team that came first, second or
-- third, in a competition. Friendlies and league matches have none.
CREATE OR REPLACE FUNCTION public.sport_medals(p_school_id UUID)
RETURNS TABLE (student_id UUID, sport_id UUID, fixture_id UUID, day DATE, stage TEXT, title TEXT, event_id UUID, place INT)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT e.student_id, f.sport_id, f.id, f.day, f.stage, sport_fixture_title(f.stage, f.name, f.opponent), e.event_id,
    CASE WHEN f.results_by = 'events' THEN e.place ELSE f.team_place END
  FROM sport_entries e
  JOIN sport_fixtures f ON f.id = e.fixture_id AND f.cancelled_at IS NULL AND f.stage NOT IN ('friendly', 'league')
  WHERE e.school_id = p_school_id
    AND CASE WHEN f.results_by = 'events' THEN e.place <= 3 ELSE f.team_place <= 3 AND COALESCE(e.played, NOT e.is_reserve) END
$$;

-- The school records: the best of each event, for girls and for boys, from the results and from
-- what was typed of before. Of two the same, the first to set it.
CREATE OR REPLACE FUNCTION public.get_sports_records(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  RETURN jsonb_build_object(
    'records', (
      WITH from_results AS (    -- one holder for each figure of a fixture: a relay team is one
        SELECT m.event_id, sport_gender(s.gender) AS sex, m.value, m.score, m.day, EXTRACT(YEAR FROM m.day)::int AS year, m.fixture_id,
          string_agg(sport_name(s.first_name, s.last_name), ', ' ORDER BY lower(sport_name(s.first_name, s.last_name))) AS holder
        FROM sport_event_marks(p_school_id) m JOIN students s ON s.id = m.student_id
        WHERE sport_gender(s.gender) IS NOT NULL
        GROUP BY m.event_id, sport_gender(s.gender), m.value, m.score, m.day, m.fixture_id
      ), every AS (
        SELECT event_id, sex, value, score, day, year, fixture_id, holder, NULL::uuid AS record_id FROM from_results
        UNION ALL
        SELECT r.event_id, r.sex, r.value, CASE v.best WHEN 'less' THEN -r.value ELSE r.value END, NULL, r.year, NULL, r.holder, r.id
        FROM sport_records r JOIN sport_events v ON v.id = r.event_id WHERE r.school_id = p_school_id AND r.withdrawn_at IS NULL
      ), held AS (
        SELECT DISTINCT ON (event_id, sex) * FROM every ORDER BY event_id, sex, score DESC, year NULLS FIRST, day NULLS FIRST
      )
      SELECT COALESCE(jsonb_agg(jsonb_build_object('event_id', v.id, 'event', v.name, 'sport', p.name, 'measured', v.measured, 'sex', h.sex, 'value', h.value,
          'holder', h.holder, 'year', h.year, 'day', h.day, 'record_id', h.record_id,
          'competition', (SELECT sport_fixture_title(f.stage, f.name, f.opponent) FROM sport_fixtures f WHERE f.id = h.fixture_id))
          ORDER BY lower(p.name), v.sort_order, lower(v.name), h.sex), '[]')
      FROM held h JOIN sport_events v ON v.id = h.event_id JOIN sports p ON p.id = v.sport_id),
    -- Those typed of before, to take out a mistake.
    'typed', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', r.id, 'event_id', r.event_id, 'event', v.name, 'sport', p.name, 'measured', v.measured,
                  'sex', r.sex, 'value', r.value, 'holder', r.holder, 'year', r.year, 'note', r.note) ORDER BY lower(p.name), v.sort_order, r.sex), '[]')
              FROM sport_records r JOIN sport_events v ON v.id = r.event_id JOIN sports p ON p.id = v.sport_id
              WHERE r.school_id = p_school_id AND r.withdrawn_at IS NULL),
    'events', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', v.id, 'sport', p.name, 'name', v.name, 'measured', v.measured, 'lowest', v.lowest, 'highest', v.highest)
                 ORDER BY lower(p.name), v.sort_order, lower(v.name)), '[]')
               FROM sport_events v JOIN sports p ON p.id = v.sport_id WHERE v.school_id = p_school_id AND v.is_active AND p.is_active));
END;
$$;

-- The results of a year of sport: each fixture that has any, with who did what, and the medals. A
-- coach gets those of the fixtures that they see.
CREATE OR REPLACE FUNCTION public.get_sports_results(p_school_id UUID, p_year INT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_all    BOOLEAN;
  v_mine   UUID[];
  v_sports UUID[];
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  v_all := sport_has(p_school_id, 'sports.see');
  v_mine := ARRAY(SELECT sport_my_squads());
  v_sports := sport_coached(p_school_id);
  RETURN jsonb_build_object(
    'fixtures', (SELECT COALESCE(jsonb_agg(sport_fixture_row(f, false) || jsonb_build_object(
        'lines', (SELECT COALESCE(jsonb_agg(jsonb_build_object('name', sport_name(s.first_name, s.last_name), 'adm_no', s.adm_no, 'event', v.name, 'measured', v.measured,
                      'value', e.value, 'place', e.place, 'outcome', e.outcome, 'scored', e.scored)
                    ORDER BY v.sort_order, lower(v.name), e.place NULLS LAST, e.scored DESC NULLS LAST, lower(sport_name(s.first_name, s.last_name))), '[]')
                  FROM sport_entries e JOIN students s ON s.id = e.student_id LEFT JOIN sport_events v ON v.id = e.event_id
                  WHERE e.fixture_id = f.id AND (e.value IS NOT NULL OR e.place IS NOT NULL OR e.outcome IS NOT NULL OR e.scored > 0)))
        ORDER BY f.day, f.starts NULLS LAST), '[]')
      FROM sport_fixtures f WHERE f.school_id = p_school_id AND f.cancelled_at IS NULL AND sport_year(f.day) = p_year
        AND sport_has_results(f.id) AND sport_sees_fixture(f, v_all, v_mine, v_sports)),
    'medals', (SELECT COALESCE(jsonb_agg(jsonb_build_object('student_id', s.id, 'name', sport_name(s.first_name, s.last_name), 'adm_no', s.adm_no,
          'level_id', s.level_id, 'stream', t.name, 'sport', p.name, 'event', v.name, 'place', m.place, 'title', m.title, 'day', m.day)
          ORDER BY m.place, m.day, lower(p.name), lower(sport_name(s.first_name, s.last_name))), '[]')
      FROM sport_medals(p_school_id) m JOIN sport_fixtures f ON f.id = m.fixture_id JOIN students s ON s.id = m.student_id LEFT JOIN streams t ON t.id = s.stream_id
      JOIN sports p ON p.id = m.sport_id LEFT JOIN sport_events v ON v.id = m.event_id
      WHERE sport_year(m.day) = p_year AND sport_sees_fixture(f, v_all, v_mine, v_sports)));
END;
$$;

-- How one athlete has done: their bests, medals and latest fixtures. Null for who may not see them.
CREATE OR REPLACE FUNCTION public.get_sports_athlete_competitions(p_school_id UUID, p_student_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_year INT := sport_year(sport_today());
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  IF NOT EXISTS (SELECT 1 FROM students WHERE id = p_student_id AND school_id = p_school_id)
     OR NOT (sport_has(p_school_id, 'sports.see') OR EXISTS (SELECT 1 FROM sport_squad_members m WHERE m.student_id = p_student_id AND m.left_on IS NULL
             AND m.squad_id IN (SELECT sport_my_squads()))) THEN
    RETURN NULL;
  END IF;
  RETURN jsonb_build_object('year', v_year,
    'bests', (
      WITH marks AS (SELECT * FROM sport_event_marks(p_school_id) WHERE student_id = p_student_id),
      best AS (SELECT DISTINCT ON (event_id) event_id, value, day, fixture_id FROM marks ORDER BY event_id, score DESC, day),
      season AS (SELECT DISTINCT ON (event_id) event_id, value FROM marks WHERE sport_year(day) = v_year ORDER BY event_id, score DESC, day)
      SELECT COALESCE(jsonb_agg(jsonb_build_object('event_id', v.id, 'event', v.name, 'sport', p.name, 'measured', v.measured, 'best', b.value, 'day', b.day,
          'season', s.value) ORDER BY lower(p.name), v.sort_order, lower(v.name)), '[]')
      FROM best b JOIN sport_events v ON v.id = b.event_id JOIN sports p ON p.id = v.sport_id LEFT JOIN season s ON s.event_id = b.event_id),
    'medals', (SELECT COALESCE(jsonb_agg(jsonb_build_object('sport', p.name, 'event', v.name, 'place', m.place, 'title', m.title, 'day', m.day) ORDER BY m.day DESC, m.place), '[]')
      FROM sport_medals(p_school_id) m JOIN sports p ON p.id = m.sport_id LEFT JOIN sport_events v ON v.id = m.event_id WHERE m.student_id = p_student_id),
    'played', (SELECT count(DISTINCT f.id) FROM sport_entries e JOIN sport_fixtures f ON f.id = e.fixture_id AND f.cancelled_at IS NULL
      WHERE e.school_id = p_school_id AND e.student_id = p_student_id AND sport_year(f.day) = v_year AND f.day <= sport_today()
        AND COALESCE(e.played, NOT e.is_reserve)),
    'results', (SELECT COALESCE(jsonb_agg(x.line ORDER BY x.day DESC, x.sort_order), '[]') FROM (
      SELECT f.day, v.sort_order, jsonb_build_object('fixture_id', f.id, 'day', f.day, 'title', sport_fixture_title(f.stage, f.name, f.opponent), 'sport', p.name,
          'results_by', f.results_by, 'event', v.name, 'measured', v.measured, 'value', e.value, 'place', e.place, 'outcome', e.outcome, 'played', e.played,
          'scored', e.scored, 'our_score', f.our_score, 'their_score', f.their_score, 'team_place', f.team_place) AS line
      FROM sport_entries e JOIN sport_fixtures f ON f.id = e.fixture_id AND f.cancelled_at IS NULL JOIN sports p ON p.id = f.sport_id
      LEFT JOIN sport_events v ON v.id = e.event_id
      WHERE e.school_id = p_school_id AND e.student_id = p_student_id AND f.day <= sport_today()
      ORDER BY f.day DESC, v.sort_order LIMIT 30) AS x));
END;
$$;

-- What the settings show of events.
CREATE OR REPLACE FUNCTION public.get_sports_events(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  RETURN jsonb_build_object(
    'sports', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'results_by', p.results_by, 'is_active', p.is_active) ORDER BY lower(p.name)), '[]')
               FROM sports p WHERE p.school_id = p_school_id),
    'events', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', v.id, 'sport_id', v.sport_id, 'name', v.name, 'measured', v.measured, 'best', v.best, 'is_active', v.is_active,
                  'used', EXISTS (SELECT 1 FROM sport_entries e WHERE e.event_id = v.id AND e.value IS NOT NULL) OR EXISTS (SELECT 1 FROM sport_records r WHERE r.event_id = v.id))
                 ORDER BY v.sort_order, lower(v.name)), '[]')
               FROM sport_events v WHERE v.school_id = p_school_id));
END;
$$;

-- =====================================================================
-- 7. The venues and the talent list, which now know of fixtures and medals
-- =====================================================================

-- As in step 3, with the fixtures that are to come at each venue.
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
        'to_come', (SELECT count(*) FROM sport_sessions s WHERE s.venue_id = v.id AND s.day >= sport_today() AND s.cancelled_at IS NULL)
          + (SELECT count(*) FROM sport_fixtures f WHERE f.venue_id = v.id AND f.day >= sport_today() AND f.cancelled_at IS NULL)) ORDER BY lower(v.name)), '[]')
      FROM sport_venues v WHERE v.school_id = p_school_id),
    'rules', (SELECT jsonb_build_object('weekly_hours', COALESCE(max(t.weekly_hours), 16), 'jump_percent', COALESCE(max(t.jump_percent), 50), 'head_days', COALESCE(max(t.head_days), 21))
      FROM sport_settings t WHERE t.school_id = p_school_id));
END;
$$;

-- As in step 3: a venue with fixtures to come is not stopped either.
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
      SELECT count(*) INTO v_n FROM sport_fixtures WHERE venue_id = p_id AND day >= sport_today() AND cancelled_at IS NULL;
      IF v_n > 0 THEN
        RAISE EXCEPTION '%', format('%s has %s to come. Move %s or call %s off first', v_old.name, CASE v_n WHEN 1 THEN 'a fixture' ELSE v_n || ' fixtures' END,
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

-- As in step 2, with a fourth reason to be on the list: a medal this year.
CREATE OR REPLACE FUNCTION public.sport_talent(p_school_id UUID, p_year INT, p_sports UUID[], p_student_id UUID)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH bar AS (
    SELECT (r ->> 'percent')::int AS percent, (r ->> 'places')::int AS places, (r ->> 'least')::int AS least FROM sport_rule(p_school_id) AS r
  ), learners AS (
    SELECT st.id, sport_name(st.first_name, st.last_name) AS name, st.adm_no, sport_gender(st.gender) AS sex, st.date_of_birth AS dob, st.level_id, st.stream_id
    FROM students st WHERE st.school_id = p_school_id AND COALESCE(st.status, 'Active') = 'Active'
  ), figures AS (       -- every figure of a test where one is better than another. More score is better
    SELECT r.student_id, r.test_id, r.value, d.day, r.entered_at, CASE t.best WHEN 'less' THEN -r.value ELSE r.value END AS score,
      l.sex, date_part('year', age(d.day, l.dob))::int AS age
    FROM sport_results r
    JOIN sport_testing_days d ON d.id = r.day_id
    JOIN sport_tests t ON t.id = r.test_id AND t.best IS NOT NULL
    JOIN learners l ON l.id = r.student_id
    WHERE r.school_id = p_school_id AND r.value IS NOT NULL AND sport_year(d.day) <= p_year
  ), best AS (          -- the best of each learner in each test, this year
    SELECT DISTINCT ON (student_id, test_id) student_id, test_id, value, score, day, sex, age
    FROM figures WHERE sport_year(day) = p_year
    ORDER BY student_id, test_id, score DESC, day
  ), placed AS (        -- among those of their sex and of their age on that day
    SELECT *, rank() OVER (PARTITION BY test_id, sex, age ORDER BY score DESC) AS place, count(*) OVER (PARTITION BY test_id, sex, age) AS of_all
    FROM best WHERE sex IS NOT NULL AND age IS NOT NULL
  ), stood_out AS (
    SELECT p.* FROM placed p, bar WHERE p.of_all >= bar.least AND p.place <= greatest(bar.places, floor(p.of_all * bar.percent / 100.0))
  ), turns AS (         -- each figure beside the one before it
    SELECT student_id, test_id, value, day, sex, age, score,
      lead(value) OVER w AS value_before, lead(score) OVER w AS score_before, lead(day) OVER w AS day_before, row_number() OVER w AS n
    FROM figures
    WINDOW w AS (PARTITION BY student_id, test_id ORDER BY day DESC, entered_at DESC)
  ), gains AS (         -- how much better than the testing day before, for those tested again this year
    SELECT *, rank() OVER (PARTITION BY test_id, sex, age ORDER BY score - score_before DESC) AS place, count(*) OVER (PARTITION BY test_id, sex, age) AS of_all
    FROM turns WHERE n = 1 AND score_before IS NOT NULL AND sport_year(day) = p_year AND sex IS NOT NULL AND age IS NOT NULL
  ), improved AS (
    SELECT g.* FROM gains g, bar WHERE g.score > g.score_before AND g.of_all >= bar.least AND g.place <= bar.places
  ), noms AS (
    SELECT n.student_id, n.sport_id, n.said, n.created_at, sport_day_of(n.created_at) AS on_day, f.full_name AS by_name
    FROM sport_nominations n LEFT JOIN staff f ON f.id = n.staff_id
    WHERE n.school_id = p_school_id AND n.withdrawn_at IS NULL AND sport_year(sport_day_of(n.created_at)) = p_year
  ), won AS (           -- the medals of this year: the first three in a competition
    SELECT m.student_id, m.sport_id, m.day, m.place, m.title, v.name AS event, p.name AS sport
    FROM sport_medals(p_school_id) m JOIN sports p ON p.id = m.sport_id LEFT JOIN sport_events v ON v.id = m.event_id
    WHERE sport_year(m.day) = p_year
  ), latest AS (        -- the last decision about each learner, for each sport and for none
    SELECT * FROM (
      SELECT DISTINCT ON (student_id, sport_id) student_id, sport_id, decision, note, decided_at, sport_day_of(decided_at) AS on_day
      FROM sport_decisions WHERE school_id = p_school_id AND sport_year(sport_day_of(decided_at)) <= p_year
      ORDER BY student_id, sport_id, decided_at DESC
    ) AS x
    WHERE NOT (x.decision = 'not_now' AND sport_year(x.on_day) < p_year) -- "not now" was for its year
  ), tested AS (
    SELECT student_id, max(day) AS day FROM figures WHERE sport_year(day) = p_year GROUP BY student_id
  ), listed AS (
    SELECT student_id FROM stood_out
    UNION SELECT student_id FROM improved
    UNION SELECT student_id FROM noms
    UNION SELECT student_id FROM won
    UNION SELECT student_id FROM latest WHERE decision <> 'none'
  ), suggested AS (     -- the sports that the reasons and the decisions point to
    SELECT x.student_id, k.sport_id
    FROM (SELECT student_id, test_id FROM stood_out UNION SELECT student_id, test_id FROM improved) AS x
    JOIN sport_test_links k ON k.test_id = x.test_id AND k.school_id = p_school_id
    JOIN sports p ON p.id = k.sport_id AND p.is_active
    UNION SELECT student_id, sport_id FROM noms WHERE sport_id IS NOT NULL
    UNION SELECT student_id, sport_id FROM won
    UNION SELECT student_id, sport_id FROM latest WHERE sport_id IS NOT NULL AND decision <> 'none'
  ), slots AS (
    SELECT l.student_id, s.sport_id, d.decision, d.note, d.decided_at, d.on_day,
      EXISTS (SELECT 1 FROM sport_squad_members m JOIN sport_squads q ON q.id = m.squad_id
              WHERE m.student_id = l.student_id AND m.left_on IS NULL AND q.is_active AND q.sport_id = s.sport_id) AS in_squad
    FROM listed l
    LEFT JOIN suggested s ON s.student_id = l.student_id
    LEFT JOIN LATERAL (  -- what was decided last, for this sport or for all
      SELECT * FROM latest x WHERE x.student_id = l.student_id AND (x.sport_id IS NULL OR x.sport_id = s.sport_id)
      ORDER BY x.decided_at DESC LIMIT 1
    ) AS d ON true
    WHERE p_sports IS NULL OR s.sport_id = ANY (p_sports)
  ), stated AS (
    SELECT s.*, CASE
        WHEN s.in_squad THEN 'squad'
        WHEN s.decision IS NULL OR s.decision = 'none' THEN 'new'
        WHEN EXISTS (SELECT 1 FROM noms n WHERE n.student_id = s.student_id AND (n.sport_id IS NULL OR n.sport_id = s.sport_id) AND n.created_at > s.decided_at) THEN 'new'
        WHEN s.decision IN ('watch', 'not_now') AND EXISTS (SELECT 1 FROM won w WHERE w.student_id = s.student_id AND w.sport_id = s.sport_id AND w.day > s.on_day) THEN 'new'
        WHEN s.decision = 'watch' AND EXISTS (SELECT 1 FROM tested t WHERE t.student_id = s.student_id AND t.day > s.on_day) THEN 'new'
        ELSE s.decision
      END AS status
    FROM slots s
  ), entries AS (
    SELECT s.student_id,
      (array_agg(s.status ORDER BY array_position(ARRAY['new', 'trial', 'watch', 'squad', 'not_now'], s.status)))[1] AS status,
      jsonb_agg(jsonb_build_object('sport_id', s.sport_id, 'sport', p.name, 'status', s.status, 'decision', s.decision, 'decided_on', s.on_day, 'note', s.note) ORDER BY lower(p.name)) AS slots
    FROM stated s LEFT JOIN sports p ON p.id = s.sport_id
    GROUP BY s.student_id
  ), reasons AS (
    SELECT y.student_id, jsonb_agg(y.reason ORDER BY y.sort, y.place, y.named) AS reasons FROM (
      SELECT x.student_id, 1 AS sort, x.place, t.name AS named, jsonb_build_object('kind', 'best', 'test_id', x.test_id, 'test', t.name, 'unit', t.unit, 'value', x.value,
          'place', x.place, 'of', x.of_all, 'age', x.age, 'sex', x.sex, 'day', x.day) AS reason
      FROM stood_out x JOIN sport_tests t ON t.id = x.test_id
      UNION ALL
      SELECT x.student_id, 2, x.place, t.name, jsonb_build_object('kind', 'improved', 'test_id', x.test_id, 'test', t.name, 'unit', t.unit, 'from', x.value_before, 'to', x.value,
          'since', x.day_before, 'day', x.day, 'place', x.place, 'of', x.of_all, 'age', x.age, 'sex', x.sex)
      FROM improved x JOIN sport_tests t ON t.id = x.test_id
      UNION ALL
      SELECT n.student_id, 3, 0, n.created_at::text, jsonb_build_object('kind', 'nomination', 'sport_id', n.sport_id, 'sport', p.name, 'said', n.said, 'by', n.by_name, 'on', n.on_day)
      FROM noms n LEFT JOIN sports p ON p.id = n.sport_id
      UNION ALL
      SELECT w.student_id, 4, w.place, w.day::text, jsonb_build_object('kind', 'medal', 'sport', w.sport, 'event', w.event, 'place', w.place, 'competition', w.title, 'day', w.day)
      FROM won w
      UNION ALL
      SELECT d.student_id, 0, 0, '', jsonb_build_object('kind', 'watched', 'since', d.on_day)
      FROM (SELECT student_id, max(on_day) AS on_day FROM latest WHERE decision = 'watch' GROUP BY student_id) AS d
      JOIN tested t ON t.student_id = d.student_id AND t.day > d.on_day
    ) AS y GROUP BY y.student_id
  )
  SELECT COALESCE(jsonb_agg(jsonb_build_object('student_id', l.id, 'name', l.name, 'adm_no', l.adm_no, 'gender', l.sex, 'level_id', l.level_id, 'stream', t.name,
      'date_of_birth', l.dob, 'status', e.status, 'slots', e.slots, 'reasons', COALESCE(r.reasons, '[]')) ORDER BY lower(l.name), l.adm_no), '[]')
  FROM entries e
  JOIN learners l ON l.id = e.student_id
  LEFT JOIN streams t ON t.id = l.stream_id
  LEFT JOIN reasons r ON r.student_id = e.student_id
  WHERE p_student_id IS NULL OR l.id = p_student_id
$$;

-- =====================================================================
-- 8. The audit log
-- =====================================================================

-- With the names of the sport, the fixture and the event, so that a line reads on its own.
CREATE OR REPLACE FUNCTION public.sport_competition_audit_row()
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
  v_fixture sport_fixtures;
  v_event   sport_events;
BEGIN
  IF v_old IS NOT DISTINCT FROM v_new OR NOT EXISTS (SELECT 1 FROM school_registrations WHERE id = (v_row ->> 'school_id')::uuid) THEN RETURN NULL; END IF;
  IF TG_TABLE_NAME = 'sport_events' AND TG_OP = 'INSERT' AND pg_trigger_depth() > 1 THEN RETURN NULL; END IF; -- the usual ones of a new sport
  IF TG_TABLE_NAME = 'sport_fixtures' THEN
    v_old := v_old || jsonb_build_object('sport', (SELECT name FROM sports WHERE id = (v_old ->> 'sport_id')::uuid), 'squad', sport_squad_words((v_old ->> 'squad_id')::uuid),
      'venue', (SELECT name FROM sport_venues WHERE id = (v_old ->> 'venue_id')::uuid), 'starts', left(v_old ->> 'starts', 5));
    v_new := v_new || jsonb_build_object('sport', (SELECT name FROM sports WHERE id = (v_new ->> 'sport_id')::uuid), 'squad', sport_squad_words((v_new ->> 'squad_id')::uuid),
      'venue', (SELECT name FROM sport_venues WHERE id = (v_new ->> 'venue_id')::uuid), 'starts', left(v_new ->> 'starts', 5));
    v_drop := '{sport_id,squad_id,venue_id,results_by,cancelled_by}';
  ELSIF TG_TABLE_NAME = 'sport_entries' THEN
    SELECT * INTO v_fixture FROM sport_fixtures WHERE id = (v_row ->> 'fixture_id')::uuid;
    SELECT * INTO v_event FROM sport_events WHERE id = (v_row ->> 'event_id')::uuid;
    v_names := jsonb_strip_nulls(jsonb_build_object('fixture', sport_fixture_title(v_fixture.stage, v_fixture.name, v_fixture.opponent), 'day', v_fixture.day, 'event', v_event.name));
    v_old := v_old || jsonb_build_object('value', sport_mark((v_old ->> 'value')::numeric, v_event.measured));
    v_new := v_new || jsonb_build_object('value', sport_mark((v_new ->> 'value')::numeric, v_event.measured));
    v_drop := '{fixture_id,event_id,picked_at,picked_by}';
  ELSIF TG_TABLE_NAME = 'sport_records' THEN
    SELECT * INTO v_event FROM sport_events WHERE id = (v_row ->> 'event_id')::uuid;
    v_names := jsonb_build_object('event', v_event.name, 'sport', (SELECT name FROM sports WHERE id = v_event.sport_id));
    v_old := v_old || jsonb_build_object('value', sport_mark((v_old ->> 'value')::numeric, v_event.measured));
    v_new := v_new || jsonb_build_object('value', sport_mark((v_new ->> 'value')::numeric, v_event.measured));
    v_drop := '{event_id,withdrawn_by}';
  ELSE -- sport_events
    v_names := jsonb_build_object('sport', (SELECT name FROM sports WHERE id = (v_row ->> 'sport_id')::uuid));
    v_drop := '{sport_id,sort_order,lowest,highest}';
  END IF;
  IF TG_OP = 'UPDATE' AND v_old - v_drop = v_new - v_drop THEN RETURN NULL; END IF; -- nothing that the log shows
  INSERT INTO fee_audit_logs (school_id, actor_id, action, entity, entity_id, before, after)
  VALUES ((v_row ->> 'school_id')::uuid, auth.uid(), lower(TG_OP), TG_TABLE_NAME, (v_row ->> 'id')::uuid,
    (v_old - v_drop) || v_names, (v_new - v_drop) || v_names);
  RETURN NULL;
END;
$$;

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['sport_events', 'sport_fixtures', 'sport_entries', 'sport_records'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', t || '_audit', t);
    EXECUTE format('CREATE TRIGGER %I AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.sport_competition_audit_row()', t || '_audit', t);
  END LOOP;
END;
$$;

-- =====================================================================
-- 9. Who may call what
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
