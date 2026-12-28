-- Sports, step 2: finding talent. Tests, testing days, nominations and the talent list.
--
--   sport_tests          a test that the school uses: a sprint, a jump, or a body measure
--   sport_test_links     which tests matter to which sport
--   sport_testing_days   a day on which some classes do some tests
--   sport_results        what each learner did in each test, on each day
--   sport_nominations    a word from a teacher: this learner, and what was seen
--   sport_decisions      what was decided about a learner: trial, watch or not now
--
-- The talent list is not a table. It is worked out when it is asked for (sport_talent below):
-- a learner is on it for being among the best of their age and sex at this school, for having
-- improved the most, or for a nomination. The coach decides.
--
-- A new level, "Nominate": name a learner for the list, and see nothing else of Sports.
-- Teachers and exams officers have it. "Own squads" and the levels above it include it.
--
-- Nothing is deleted, but a testing day on which nothing was typed can be taken away.
--
-- Safe to run again. Run it after 20270101100000.

-- =====================================================================
-- 1. Who may do what
-- =====================================================================

INSERT INTO public.access_levels (department, level, abilities) VALUES
  ('sports', 'nominate', '{sports.nominate}'),
  ('sports', 'own',  '{sports.own,sports.nominate}'),
  ('sports', 'view', '{sports.own,sports.see,sports.nominate}'),
  ('sports', 'work', '{sports.own,sports.see,sports.edit,sports.nominate}'),
  ('sports', 'full', '{sports.own,sports.see,sports.edit,sports.setup,sports.nominate}')
-- What a later step added to a level stays, when this one is run again.
ON CONFLICT (department, level) DO UPDATE SET abilities = EXCLUDED.abilities
  || ARRAY(SELECT x FROM unnest(access_levels.abilities) AS x WHERE x <> ALL (EXCLUDED.abilities));

-- The usual level of a teacher and of an exams officer. What a school chose itself stays.
DELETE FROM public.role_levels WHERE school_id IS NULL AND department = 'sports' AND role IN ('teacher', 'exams_officer');
INSERT INTO public.role_levels (role, department, level) VALUES ('teacher', 'sports', 'nominate'), ('exams_officer', 'sports', 'nominate');

-- =====================================================================
-- 2. The tables
-- =====================================================================

-- Who is listed for a test: in the best talent_percent in a hundred of their age and sex, or
-- among the first talent_places, where at least talent_least of them did it.
ALTER TABLE public.sport_settings ADD COLUMN IF NOT EXISTS talent_percent INT NOT NULL DEFAULT 10 CHECK (talent_percent BETWEEN 0 AND 50);
ALTER TABLE public.sport_settings ADD COLUMN IF NOT EXISTS talent_places  INT NOT NULL DEFAULT 3 CHECK (talent_places BETWEEN 0 AND 20);
ALTER TABLE public.sport_settings ADD COLUMN IF NOT EXISTS talent_least   INT NOT NULL DEFAULT 8 CHECK (talent_least BETWEEN 2 AND 100);

CREATE TABLE IF NOT EXISTS public.sport_tests (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  name       TEXT NOT NULL CHECK (name <> ''),
  measures   TEXT NOT NULL CHECK (measures IN ('speed', 'power', 'agility', 'endurance', 'flexibility', 'strength', 'body')),
  unit       TEXT NOT NULL CHECK (unit IN ('s', 'min', 'cm', 'm', 'kg', 'count', 'level')), -- 'min': minutes and seconds, kept as seconds
  best       TEXT CHECK (best IN ('less', 'more')),  -- NULL: a body measure, where no figure is better than another
  lowest     NUMERIC NOT NULL,                       -- a figure outside these two was typed wrongly
  highest    NUMERIC NOT NULL,
  is_active  BOOLEAN NOT NULL DEFAULT true,          -- false: not done now, but its results stay
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID,
  CHECK (highest > lowest),
  CHECK ((measures = 'body') = (best IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS sport_tests_name ON public.sport_tests (school_id, lower(name));

CREATE TABLE IF NOT EXISTS public.sport_test_links (
  sport_id  UUID NOT NULL REFERENCES sports(id) ON DELETE CASCADE,
  test_id   UUID NOT NULL REFERENCES sport_tests(id) ON DELETE CASCADE,
  school_id UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  PRIMARY KEY (sport_id, test_id)
);

CREATE TABLE IF NOT EXISTS public.sport_testing_days (
  id         UUID PRIMARY KEY,                       -- made by the app: asked again, it is the same day
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  name       TEXT NOT NULL CHECK (name <> ''),
  day        DATE NOT NULL,
  level_ids  TEXT[] NOT NULL CHECK (cardinality(level_ids) > 0), -- the classes that are tested
  test_ids   UUID[] NOT NULL CHECK (cardinality(test_ids) > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID
);
CREATE INDEX IF NOT EXISTS sport_testing_days_school ON public.sport_testing_days (school_id, day);

CREATE TABLE IF NOT EXISTS public.sport_results (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  day_id     UUID NOT NULL REFERENCES sport_testing_days(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  test_id    UUID NOT NULL REFERENCES sport_tests(id),
  value      NUMERIC,                                -- NULL: taken out again
  entered_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  entered_by UUID,
  UNIQUE (day_id, student_id, test_id)
);
CREATE INDEX IF NOT EXISTS sport_results_student ON public.sport_results (student_id);
CREATE INDEX IF NOT EXISTS sport_results_school ON public.sport_results (school_id, test_id);

CREATE TABLE IF NOT EXISTS public.sport_nominations (
  id           UUID PRIMARY KEY,                     -- made by the app
  school_id    UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  student_id   UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  sport_id     UUID REFERENCES sports(id),           -- NULL: not sure which
  said         TEXT NOT NULL CHECK (said <> '' AND length(said) <= 500),
  nominated_by UUID,
  staff_id     UUID REFERENCES staff(id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  withdrawn_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS sport_nominations_school ON public.sport_nominations (school_id, student_id);

CREATE TABLE IF NOT EXISTS public.sport_decisions (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  sport_id   UUID REFERENCES sports(id),             -- NULL: about the learner in every sport
  decision   TEXT NOT NULL CHECK (decision IN ('trial', 'watch', 'not_now', 'none')), -- 'none': to be looked at again
  note       TEXT CHECK (length(note) <= 500),
  decided_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  decided_by UUID
);
CREATE INDEX IF NOT EXISTS sport_decisions_student ON public.sport_decisions (school_id, student_id);

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['sport_tests', 'sport_test_links', 'sport_testing_days', 'sport_results', 'sport_nominations', 'sport_decisions'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_read', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (school_id IN (SELECT public.my_schools(''sports.see'')))', t || '_read', t);
  END LOOP;
END;
$$;

-- =====================================================================
-- 3. What the functions share. Nobody can call these from outside
-- =====================================================================

-- The year of sport that a day falls in. December belongs to the next one.
CREATE OR REPLACE FUNCTION public.sport_year(p_day DATE)
RETURNS INT LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT EXTRACT(YEAR FROM p_day + INTERVAL '1 month')::int $$;

-- The day in Kenya of a moment.
CREATE OR REPLACE FUNCTION public.sport_day_of(p_at TIMESTAMPTZ)
RETURNS DATE LANGUAGE sql STABLE SET search_path = public
AS $$ SELECT (p_at AT TIME ZONE 'Africa/Nairobi')::date $$;

-- A figure as it is written: "4.7 s", "2:05.3", "182 cm".
CREATE OR REPLACE FUNCTION public.sport_figure(p_value NUMERIC, p_unit TEXT)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = public
AS $$
  SELECT CASE
    WHEN p_value IS NULL THEN NULL
    WHEN p_unit = 'min' THEN floor(p_value / 60)::int::text || ':' || CASE WHEN p_value - floor(p_value / 60) * 60 < 10 THEN '0' ELSE '' END || trim_scale(p_value - floor(p_value / 60) * 60)::text
    WHEN p_unit = 'level' THEN 'level ' || trim_scale(p_value)::text
    WHEN p_unit = 'count' THEN trim_scale(p_value)::text
    ELSE trim_scale(p_value)::text || ' ' || p_unit
  END
$$;

-- The tests that most schools can do with a stopwatch, a tape and a ball. A school changes them.
CREATE OR REPLACE FUNCTION public.sport_usual_tests()
RETURNS TABLE (name TEXT, measures TEXT, unit TEXT, best TEXT, lowest NUMERIC, highest NUMERIC)
LANGUAGE sql IMMUTABLE SET search_path = public
AS $$
  VALUES
    ('30 m sprint', 'speed', 's', 'less', 3::numeric, 15::numeric),
    ('Standing long jump', 'power', 'cm', 'more', 30, 350),
    ('Shuttle run (4 × 10 m)', 'agility', 's', 'less', 7, 30),
    ('600 m run', 'endurance', 'min', 'less', 60, 900),
    ('Sit and reach', 'flexibility', 'cm', 'more', -30, 60),
    ('Ball throw', 'strength', 'm', 'more', 2, 100),
    ('Height', 'body', 'cm', NULL, 80, 230),
    ('Weight', 'body', 'kg', NULL, 15, 150),
    ('Arm span', 'body', 'cm', NULL, 80, 250)
$$;

-- Which of them matter to which sport, to begin with. Both names in small letters.
CREATE OR REPLACE FUNCTION public.sport_usual_links()
RETURNS TABLE (sport TEXT, test TEXT)
LANGUAGE sql IMMUTABLE SET search_path = public
AS $$
  SELECT lower(s.name), lower(t.name)
  FROM (VALUES
    ('Athletics',    ARRAY['30 m sprint', 'Standing long jump', '600 m run']),
    ('Football',     ARRAY['30 m sprint', 'Shuttle run (4 × 10 m)', '600 m run']),
    ('Netball',      ARRAY['Shuttle run (4 × 10 m)', 'Standing long jump', 'Ball throw']),
    ('Rugby',        ARRAY['30 m sprint', 'Standing long jump', 'Ball throw']),
    ('Basketball',   ARRAY['Shuttle run (4 × 10 m)', 'Standing long jump']),
    ('Volleyball',   ARRAY['Standing long jump', 'Shuttle run (4 × 10 m)']),
    ('Handball',     ARRAY['30 m sprint', 'Ball throw', 'Shuttle run (4 × 10 m)']),
    ('Hockey',       ARRAY['30 m sprint', 'Shuttle run (4 × 10 m)', '600 m run']),
    ('Cricket',      ARRAY['Ball throw', '30 m sprint']),
    ('Badminton',    ARRAY['Shuttle run (4 × 10 m)', 'Standing long jump']),
    ('Tennis',       ARRAY['Shuttle run (4 × 10 m)', '30 m sprint']),
    ('Table tennis', ARRAY['Shuttle run (4 × 10 m)']),
    ('Padel',        ARRAY['Shuttle run (4 × 10 m)']),
    ('Swimming',     ARRAY['Sit and reach', '600 m run']),
    ('Cycling',      ARRAY['600 m run'])
  ) AS s(name, tests)
  CROSS JOIN LATERAL unnest(s.tests) AS t(name)
$$;

-- A sport that is added gets the usual tests that the school has.
CREATE OR REPLACE FUNCTION public.sport_link_usual()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO sport_test_links (sport_id, test_id, school_id)
  SELECT NEW.id, t.id, NEW.school_id
  FROM sport_usual_links() u JOIN sport_tests t ON t.school_id = NEW.school_id AND lower(t.name) = u.test
  WHERE u.sport = lower(NEW.name)
  ON CONFLICT DO NOTHING;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS sports_usual_tests ON public.sports;
CREATE TRIGGER sports_usual_tests AFTER INSERT ON public.sports FOR EACH ROW EXECUTE FUNCTION public.sport_link_usual();

-- The names of some tests, for the audit log.
CREATE OR REPLACE FUNCTION public.sport_test_names(p_ids JSONB)
RETURNS JSONB
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT COALESCE(jsonb_agg(t.name ORDER BY lower(t.name)), '[]')
  FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(p_ids) = 'array' THEN p_ids ELSE '[]' END) AS x
  JOIN sport_tests t ON t.id = x::uuid
$$;

-- In the audit log, with the names written out. A testing day is hundreds of figures, and
-- the table itself says who typed each: the log gets those that were changed afterwards.
CREATE OR REPLACE FUNCTION public.sport_talent_audit_row()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_old   JSONB := CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END;
  v_new   JSONB := CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END;
  v_row   JSONB := COALESCE(v_new, v_old);
  v_names JSONB := '{}';
  v_drop  TEXT[] := '{}';
  v_unit  TEXT;
BEGIN
  -- When a whole school is removed, there is no log left for this.
  IF v_old IS NOT DISTINCT FROM v_new OR NOT EXISTS (SELECT 1 FROM school_registrations WHERE id = (v_row ->> 'school_id')::uuid) THEN RETURN NULL; END IF;
  IF v_row ? 'sport_id' THEN
    v_names := jsonb_build_object('sport', (SELECT name FROM sports WHERE id = (v_row ->> 'sport_id')::uuid));
  END IF;
  IF TG_TABLE_NAME = 'sport_testing_days' THEN
    IF v_old IS NOT NULL THEN v_old := v_old || jsonb_build_object('tests', sport_test_names(v_old -> 'test_ids')); END IF;
    IF v_new IS NOT NULL THEN v_new := v_new || jsonb_build_object('tests', sport_test_names(v_new -> 'test_ids')); END IF;
    v_drop := '{test_ids}';
  ELSIF TG_TABLE_NAME = 'sport_results' THEN
    IF TG_OP = 'INSERT' OR (TG_OP = 'DELETE' AND v_old ->> 'value' IS NULL) THEN RETURN NULL; END IF;
    SELECT unit INTO v_unit FROM sport_tests WHERE id = (v_row ->> 'test_id')::uuid;
    IF v_old IS NOT NULL THEN v_old := v_old || jsonb_build_object('result', sport_figure((v_old ->> 'value')::numeric, v_unit)); END IF;
    IF v_new IS NOT NULL THEN v_new := v_new || jsonb_build_object('result', sport_figure((v_new ->> 'value')::numeric, v_unit)); END IF;
    v_names := jsonb_build_object('test', (SELECT name FROM sport_tests WHERE id = (v_row ->> 'test_id')::uuid),
      'testing_day', (SELECT name FROM sport_testing_days WHERE id = (v_row ->> 'day_id')::uuid));
    v_drop := '{value,test_id,day_id,entered_at,entered_by}';
  ELSIF TG_TABLE_NAME = 'sport_nominations' THEN
    v_drop := '{sport_id,nominated_by,staff_id}';
  ELSIF TG_TABLE_NAME = 'sport_decisions' THEN
    v_drop := '{sport_id,decided_at,decided_by}';
  END IF;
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
  FOREACH t IN ARRAY ARRAY['sport_tests', 'sport_testing_days', 'sport_results', 'sport_nominations', 'sport_decisions'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', t || '_audit', t);
    EXECUTE format('CREATE TRIGGER %I AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.sport_talent_audit_row()', t || '_audit', t);
  END LOOP;
END;
$$;

-- Who is listed for a test, as the school set it.
CREATE OR REPLACE FUNCTION public.sport_rule(p_school_id UUID)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object('percent', COALESCE(s.talent_percent, 10), 'places', COALESCE(s.talent_places, 3), 'least', COALESCE(s.talent_least, 8))
  FROM (SELECT 1) AS one LEFT JOIN sport_settings s ON s.school_id = p_school_id
$$;

-- The sports that they coach a squad of.
CREATE OR REPLACE FUNCTION public.sport_coached(p_school_id UUID)
RETURNS UUID[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT ARRAY(SELECT DISTINCT q.sport_id FROM sport_squads q WHERE q.school_id = p_school_id AND q.is_active AND q.id IN (SELECT public.sport_my_squads()))
$$;

-- The talent list of a year of sport.
--   p_sports   only for these sports: a coach. NULL: all of them
--   p_student  only this learner. They are still compared with everyone
-- A learner on it has "slots", one for each sport that a reason points to (or one without a
-- sport), each with its own decision, and "reasons".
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
    UNION SELECT student_id FROM latest WHERE decision <> 'none'
  ), suggested AS (     -- the sports that the reasons and the decisions point to
    SELECT x.student_id, k.sport_id
    FROM (SELECT student_id, test_id FROM stood_out UNION SELECT student_id, test_id FROM improved) AS x
    JOIN sport_test_links k ON k.test_id = x.test_id AND k.school_id = p_school_id
    JOIN sports p ON p.id = k.sport_id AND p.is_active
    UNION SELECT student_id, sport_id FROM noms WHERE sport_id IS NOT NULL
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

-- The results of one learner: each test with its figures by testing day, and the place among
-- those of their age and sex who did it that day.
CREATE OR REPLACE FUNCTION public.sport_form(p_school_id UUID, p_student_id UUID)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH mine AS (
    SELECT DISTINCT day_id FROM sport_results WHERE school_id = p_school_id AND student_id = p_student_id AND value IS NOT NULL
  ), figures AS (
    SELECT r.day_id, r.student_id, r.test_id, r.value, sport_gender(s.gender) AS sex, date_part('year', age(d.day, s.date_of_birth))::int AS age,
      CASE t.best WHEN 'less' THEN -r.value WHEN 'more' THEN r.value END AS score
    FROM sport_results r
    JOIN mine m ON m.day_id = r.day_id
    JOIN sport_testing_days d ON d.id = r.day_id
    JOIN sport_tests t ON t.id = r.test_id
    JOIN students s ON s.id = r.student_id AND s.school_id = p_school_id
    WHERE r.value IS NOT NULL
  ), placed AS (
    SELECT *,
      CASE WHEN score IS NOT NULL AND sex IS NOT NULL AND age IS NOT NULL THEN rank() OVER (PARTITION BY day_id, test_id, sex, age ORDER BY score DESC) END AS place,
      CASE WHEN score IS NOT NULL AND sex IS NOT NULL AND age IS NOT NULL THEN count(*) OVER (PARTITION BY day_id, test_id, sex, age) END AS of_all
    FROM figures
  ), theirs AS (
    SELECT * FROM placed WHERE student_id = p_student_id
  )
  SELECT jsonb_build_object(
    'days', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name, 'day', d.day) ORDER BY d.day DESC, d.created_at DESC), '[]')
             FROM sport_testing_days d WHERE d.id IN (SELECT day_id FROM theirs)),
    'tests', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'unit', t.unit, 'measures', t.measures, 'best', t.best,
                 'results', (SELECT jsonb_object_agg(x.day_id, jsonb_build_object('value', x.value, 'place', x.place, 'of', x.of_all, 'age', x.age)) FROM theirs x WHERE x.test_id = t.id))
               ORDER BY array_position(ARRAY['speed', 'power', 'agility', 'endurance', 'flexibility', 'strength', 'body'], t.measures), lower(t.name)), '[]')
              FROM sport_tests t WHERE t.id IN (SELECT test_id FROM theirs))
  )
$$;

CREATE OR REPLACE FUNCTION public.sport_nominations_of(p_school_id UUID, p_student_id UUID)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object('id', n.id, 'sport_id', n.sport_id, 'sport', p.name, 'said', n.said, 'by', f.full_name, 'on', sport_day_of(n.created_at),
    'mine', n.nominated_by = auth.uid()) ORDER BY n.created_at DESC), '[]')
  FROM sport_nominations n LEFT JOIN sports p ON p.id = n.sport_id LEFT JOIN staff f ON f.id = n.staff_id
  WHERE n.school_id = p_school_id AND n.student_id = p_student_id AND n.withdrawn_at IS NULL
$$;

CREATE OR REPLACE FUNCTION public.sport_decisions_of(p_school_id UUID, p_student_id UUID)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object('id', d.id, 'sport_id', d.sport_id, 'sport', p.name, 'decision', d.decision, 'note', d.note, 'on', sport_day_of(d.decided_at),
    'by', (SELECT f.full_name FROM staff f WHERE f.auth_user_id = d.decided_by AND f.school_id = d.school_id LIMIT 1)) ORDER BY d.decided_at DESC), '[]')
  FROM sport_decisions d LEFT JOIN sports p ON p.id = d.sport_id
  WHERE d.school_id = p_school_id AND d.student_id = p_student_id
$$;

-- =====================================================================
-- 4. What the pages read
-- =====================================================================

-- The tests, the sports that each matters to, and the rule of the talent list.
CREATE OR REPLACE FUNCTION public.get_sports_tests(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  RETURN jsonb_build_object(
    'tests', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'measures', t.measures, 'unit', t.unit, 'best', t.best, 'lowest', t.lowest,
                 'highest', t.highest, 'is_active', t.is_active,
                 'used', EXISTS (SELECT 1 FROM sport_results r WHERE r.test_id = t.id AND r.value IS NOT NULL),
                 'sport_ids', (SELECT COALESCE(jsonb_agg(k.sport_id), '[]') FROM sport_test_links k WHERE k.test_id = t.id))
               ORDER BY array_position(ARRAY['speed', 'power', 'agility', 'endurance', 'flexibility', 'strength', 'body'], t.measures), lower(t.name)), '[]')
              FROM sport_tests t WHERE t.school_id = p_school_id),
    'rule', sport_rule(p_school_id),
    'usual_missing', (SELECT count(*) FROM sport_usual_tests() u WHERE NOT EXISTS (SELECT 1 FROM sport_tests t WHERE t.school_id = p_school_id AND lower(t.name) = lower(u.name)))
  );
END;
$$;

-- The testing days, newest first, and the classes with how many learners they have.
CREATE OR REPLACE FUNCTION public.get_sports_testing_days(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM sport_check(p_school_id, 'sports.see');
  RETURN jsonb_build_object(
    'days', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name, 'day', d.day, 'level_ids', d.level_ids, 'test_ids', d.test_ids,
                'tested', (SELECT count(DISTINCT r.student_id) FROM sport_results r WHERE r.day_id = d.id AND r.value IS NOT NULL),
                'figures', (SELECT count(*) FROM sport_results r WHERE r.day_id = d.id AND r.value IS NOT NULL))
              ORDER BY d.day DESC, d.created_at DESC), '[]')
             FROM sport_testing_days d WHERE d.school_id = p_school_id),
    'classes', (SELECT COALESCE(jsonb_agg(jsonb_build_object('level_id', x.level_id, 'learners', x.n)), '[]')
                FROM (SELECT level_id, count(*) AS n FROM students WHERE school_id = p_school_id AND COALESCE(status, 'Active') = 'Active' AND level_id IS NOT NULL GROUP BY level_id) AS x)
  );
END;
$$;

-- One testing day: its tests, the learners of its classes, and the figures. Null: there is none.
CREATE OR REPLACE FUNCTION public.get_sports_testing_day(p_school_id UUID, p_day_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_day sport_testing_days;
BEGIN
  PERFORM sport_check(p_school_id, 'sports.see');
  SELECT * INTO v_day FROM sport_testing_days WHERE id = p_day_id AND school_id = p_school_id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  RETURN jsonb_build_object('id', v_day.id, 'name', v_day.name, 'day', v_day.day, 'level_ids', v_day.level_ids, 'test_ids', v_day.test_ids,
    'tests', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'measures', t.measures, 'unit', t.unit, 'best', t.best, 'lowest', t.lowest, 'highest', t.highest)
                ORDER BY array_position(ARRAY['speed', 'power', 'agility', 'endurance', 'flexibility', 'strength', 'body'], t.measures), lower(t.name)), '[]')
              FROM sport_tests t WHERE t.id = ANY (v_day.test_ids)),
    'learners', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', s.id, 'name', sport_name(s.first_name, s.last_name), 'adm_no', s.adm_no, 'gender', sport_gender(s.gender),
                    'date_of_birth', s.date_of_birth, 'level_id', s.level_id, 'stream_id', s.stream_id, 'stream', t.name) ORDER BY lower(sport_name(s.first_name, s.last_name)), s.adm_no), '[]')
                 FROM students s LEFT JOIN streams t ON t.id = s.stream_id
                 -- Who has figures stays, though they have left or moved up since.
                 WHERE s.school_id = p_school_id AND ((COALESCE(s.status, 'Active') = 'Active' AND s.level_id = ANY (v_day.level_ids))
                   OR EXISTS (SELECT 1 FROM sport_results r WHERE r.day_id = v_day.id AND r.student_id = s.id AND r.value IS NOT NULL))),
    'results', (SELECT COALESCE(jsonb_object_agg(x.student_id, x.figures), '{}')
                FROM (SELECT student_id, jsonb_object_agg(test_id, value) AS figures FROM sport_results WHERE day_id = v_day.id AND value IS NOT NULL GROUP BY student_id) AS x)
  );
END;
$$;

-- The talent list. A coach gets it for the sports that they coach.
CREATE OR REPLACE FUNCTION public.get_sports_talent(p_school_id UUID, p_year INT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sports UUID[];
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  IF p_year IS NULL OR p_year NOT BETWEEN 2000 AND 2100 THEN RAISE EXCEPTION 'Choose the year'; END IF;
  IF NOT sport_has(p_school_id, 'sports.see') THEN v_sports := sport_coached(p_school_id); END IF;
  RETURN jsonb_build_object(
    'learners', sport_talent(p_school_id, p_year, v_sports, NULL),
    'sports', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name) ORDER BY lower(p.name)), '[]')
               FROM sports p WHERE p.school_id = p_school_id AND p.is_active AND (v_sports IS NULL OR p.id = ANY (v_sports))),
    'all', v_sports IS NULL,
    'rule', sport_rule(p_school_id),
    'tested', (SELECT count(DISTINCT r.student_id) FROM sport_results r JOIN sport_testing_days d ON d.id = r.day_id
               WHERE r.school_id = p_school_id AND r.value IS NOT NULL AND sport_year(d.day) = p_year),
    -- Who cannot be compared: no date of birth, or neither boy nor girl written.
    'unranked', (SELECT count(DISTINCT s.id) FROM sport_results r JOIN sport_testing_days d ON d.id = r.day_id JOIN students s ON s.id = r.student_id
                 WHERE r.school_id = p_school_id AND r.value IS NOT NULL AND sport_year(d.day) = p_year AND COALESCE(s.status, 'Active') = 'Active'
                   AND (s.date_of_birth IS NULL OR sport_gender(s.gender) IS NULL))
  );
END;
$$;

-- How many on the list still have to be looked at.
CREATE OR REPLACE FUNCTION public.get_sports_talent_count(p_school_id UUID, p_year INT)
RETURNS INT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sports UUID[];
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  IF NOT sport_has(p_school_id, 'sports.see') THEN v_sports := sport_coached(p_school_id); END IF;
  RETURN (SELECT count(*) FROM jsonb_array_elements(sport_talent(p_school_id, p_year, v_sports, NULL)) AS x WHERE x ->> 'status' = 'new');
END;
$$;

-- One learner for whoever decides: why they are listed, their results, what was said and
-- decided, and the squads that they could join. A coach gets those of their sports and squads.
CREATE OR REPLACE FUNCTION public.get_sports_talent_learner(p_school_id UUID, p_student_id UUID, p_year INT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sports UUID[];
  v_entry  JSONB;
  v_edit   BOOLEAN;
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  IF NOT EXISTS (SELECT 1 FROM students WHERE id = p_student_id AND school_id = p_school_id) THEN RETURN NULL; END IF;
  v_edit := sport_has(p_school_id, 'sports.edit');
  IF NOT sport_has(p_school_id, 'sports.see') THEN v_sports := sport_coached(p_school_id); END IF;
  v_entry := sport_talent(p_school_id, p_year, v_sports, p_student_id) -> 0;
  IF v_sports IS NOT NULL AND v_entry IS NULL
     AND NOT EXISTS (SELECT 1 FROM sport_squad_members m WHERE m.student_id = p_student_id AND m.left_on IS NULL AND m.squad_id IN (SELECT sport_my_squads())) THEN
    RETURN NULL;
  END IF;
  RETURN (
    SELECT jsonb_build_object(
      'student', jsonb_build_object('id', s.id, 'name', sport_name(s.first_name, s.last_name), 'adm_no', s.adm_no, 'gender', sport_gender(s.gender),
        'date_of_birth', s.date_of_birth, 'level_id', s.level_id, 'stream', t.name, 'status', s.status),
      'entry', v_entry,
      'form', sport_form(p_school_id, s.id),
      'nominations', sport_nominations_of(p_school_id, s.id),
      'decisions', sport_decisions_of(p_school_id, s.id),
      'squads', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', q.id, 'sport_id', q.sport_id, 'sport', p.name, 'name', q.name, 'gender', q.gender, 'born_from', q.born_from,
                   'is_member', EXISTS (SELECT 1 FROM sport_squad_members m WHERE m.squad_id = q.id AND m.student_id = s.id AND m.left_on IS NULL))
                   ORDER BY lower(p.name), lower(q.name), q.gender), '[]')
                 FROM sport_squads q JOIN sports p ON p.id = q.sport_id
                 WHERE q.school_id = p_school_id AND q.is_active AND (v_edit OR q.id IN (SELECT sport_my_squads()))
                   AND (q.gender = 'mixed' OR sport_gender(s.gender) IS NULL OR sport_gender(s.gender) = CASE q.gender WHEN 'girls' THEN 'F' ELSE 'M' END))
    )
    FROM students s LEFT JOIN streams t ON t.id = s.stream_id WHERE s.id = p_student_id
  );
END;
$$;

-- The results of an athlete, with what was said and decided about them. A coach gets those
-- in their squads.
CREATE OR REPLACE FUNCTION public.get_sports_form(p_school_id UUID, p_student_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  IF NOT EXISTS (SELECT 1 FROM students WHERE id = p_student_id AND school_id = p_school_id) THEN RETURN NULL; END IF;
  IF NOT sport_has(p_school_id, 'sports.see')
     AND NOT EXISTS (SELECT 1 FROM sport_squad_members m WHERE m.student_id = p_student_id AND m.left_on IS NULL AND m.squad_id IN (SELECT sport_my_squads())) THEN
    RETURN NULL;
  END IF;
  RETURN sport_form(p_school_id, p_student_id)
    || jsonb_build_object('nominations', sport_nominations_of(p_school_id, p_student_id), 'decisions', sport_decisions_of(p_school_id, p_student_id));
END;
$$;

-- The nominations of a year: all of them, or for a teacher their own. With what came of each.
CREATE OR REPLACE FUNCTION public.get_sports_nominations(p_school_id UUID, p_year INT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_all    BOOLEAN;
  v_talent JSONB;
BEGIN
  PERFORM sport_check(p_school_id, 'sports.nominate');
  v_all := sport_has(p_school_id, 'sports.see');
  v_talent := sport_talent(p_school_id, p_year, NULL, NULL);
  RETURN (
    WITH listed AS (SELECT (x ->> 'student_id')::uuid AS student_id, x AS entry FROM jsonb_array_elements(v_talent) AS x)
    SELECT COALESCE(jsonb_agg(jsonb_build_object('id', n.id, 'student_id', s.id, 'name', sport_name(s.first_name, s.last_name), 'adm_no', s.adm_no,
        'level_id', s.level_id, 'stream', t.name, 'sport_id', n.sport_id, 'sport', p.name, 'said', n.said, 'by', f.full_name, 'on', sport_day_of(n.created_at),
        'mine', COALESCE(n.nominated_by = auth.uid(), false),
        'status', CASE WHEN COALESCE(s.status, 'Active') <> 'Active' THEN 'left' ELSE COALESCE(
          (SELECT slot ->> 'status' FROM jsonb_array_elements(l.entry -> 'slots') AS slot WHERE (slot ->> 'sport_id')::uuid IS NOT DISTINCT FROM n.sport_id LIMIT 1),
          l.entry ->> 'status', 'new') END) ORDER BY n.created_at DESC), '[]')
    FROM sport_nominations n
    JOIN students s ON s.id = n.student_id
    LEFT JOIN streams t ON t.id = s.stream_id
    LEFT JOIN sports p ON p.id = n.sport_id
    LEFT JOIN staff f ON f.id = n.staff_id
    LEFT JOIN listed l ON l.student_id = n.student_id
    WHERE n.school_id = p_school_id AND n.withdrawn_at IS NULL AND sport_year(sport_day_of(n.created_at)) = p_year AND (v_all OR n.nominated_by = auth.uid())
  );
END;
$$;

-- For naming a learner: found by any part of their name or admission number.
CREATE OR REPLACE FUNCTION public.find_sports_learners(p_school_id UUID, p_text TEXT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_text TEXT := lower(sport_text(p_text));
BEGIN
  PERFORM sport_check(p_school_id, 'sports.nominate');
  IF v_text IS NULL OR length(v_text) < 2 THEN RETURN '[]'; END IF;
  RETURN (
    SELECT COALESCE(jsonb_agg(x.found ORDER BY x.name), '[]') FROM (
      SELECT lower(sport_name(s.first_name, s.last_name)) AS name, jsonb_build_object('student_id', s.id, 'name', sport_name(s.first_name, s.last_name), 'adm_no', s.adm_no,
        'level_id', s.level_id, 'stream', t.name) AS found
      FROM students s LEFT JOIN streams t ON t.id = s.stream_id
      WHERE s.school_id = p_school_id AND COALESCE(s.status, 'Active') = 'Active'
        AND (SELECT bool_and(strpos(lower(concat_ws(' ', s.first_name, s.last_name, s.adm_no)), w) > 0) FROM unnest(string_to_array(v_text, ' ')) AS w)
      ORDER BY 1 LIMIT 20
    ) AS x
  );
END;
$$;

-- The sports that a nomination can name.
CREATE OR REPLACE FUNCTION public.get_sports_names(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM sport_check(p_school_id, 'sports.nominate');
  RETURN (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', id, 'name', name) ORDER BY lower(name)), '[]') FROM sports WHERE school_id = p_school_id AND is_active);
END;
$$;

-- =====================================================================
-- 5. What changes things
-- =====================================================================

-- Adds a test, or changes it.  p_values: { name, measures, unit, best, lowest, highest, is_active }
CREATE OR REPLACE FUNCTION public.save_sport_test(p_school_id UUID, p_id UUID, p_values JSONB)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name     TEXT := sport_text(p_values ->> 'name');
  v_measures TEXT := p_values ->> 'measures';
  v_unit     TEXT := p_values ->> 'unit';
  v_best     TEXT := CASE WHEN p_values ->> 'measures' = 'body' THEN NULL ELSE p_values ->> 'best' END;
  v_low      NUMERIC := NULLIF(p_values ->> 'lowest', '')::numeric;
  v_high     NUMERIC := NULLIF(p_values ->> 'highest', '')::numeric;
  v_old      sport_tests;
BEGIN
  PERFORM sport_check(p_school_id, 'sports.setup');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  IF v_name IS NULL THEN RAISE EXCEPTION 'The test needs a name'; END IF;
  IF length(v_name) > 60 THEN RAISE EXCEPTION 'A name of 60 letters at most'; END IF;
  IF COALESCE(v_measures NOT IN ('speed', 'power', 'agility', 'endurance', 'flexibility', 'strength', 'body'), true) THEN RAISE EXCEPTION 'Choose what it measures'; END IF;
  IF COALESCE(v_unit NOT IN ('s', 'min', 'cm', 'm', 'kg', 'count', 'level'), true) THEN RAISE EXCEPTION 'Choose what it is measured in'; END IF;
  IF v_measures <> 'body' AND COALESCE(v_best NOT IN ('less', 'more'), true) THEN RAISE EXCEPTION 'Say whether less or more is better'; END IF;
  IF v_low IS NULL OR v_high IS NULL THEN RAISE EXCEPTION 'Give the smallest and the largest figure that can be right'; END IF;
  IF NOT (v_high > v_low AND v_low >= -1000 AND v_high <= 100000) THEN RAISE EXCEPTION 'Look at the smallest and the largest figure again'; END IF;
  SELECT * INTO v_old FROM sport_tests WHERE id = p_id FOR UPDATE;
  IF FOUND THEN
    IF v_old.school_id <> p_school_id THEN RAISE EXCEPTION 'This test was not found' USING ERRCODE = '42501'; END IF;
    IF (v_old.measures, v_old.unit, v_old.best) IS DISTINCT FROM (v_measures, v_unit, v_best)
       AND EXISTS (SELECT 1 FROM sport_results WHERE test_id = p_id AND value IS NOT NULL) THEN
      RAISE EXCEPTION 'Results have been typed for this test, so what it measures cannot change. Stop using it, and add another';
    END IF;
  END IF;
  INSERT INTO sport_tests (id, school_id, name, measures, unit, best, lowest, highest, is_active, created_by)
  VALUES (p_id, p_school_id, v_name, v_measures, v_unit, v_best, v_low, v_high, COALESCE((p_values ->> 'is_active')::boolean, true), auth.uid())
  ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, measures = EXCLUDED.measures, unit = EXCLUDED.unit, best = EXCLUDED.best,
    lowest = EXCLUDED.lowest, highest = EXCLUDED.highest, is_active = EXCLUDED.is_active;
  RETURN p_id;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'There is a test called "%" already', v_name;
END;
$$;

-- Adds the usual tests that the school does not have, and links them to its sports.
CREATE OR REPLACE FUNCTION public.add_usual_sport_tests(p_school_id UUID)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_n INT;
BEGIN
  PERFORM sport_check(p_school_id, 'sports.setup');
  WITH added AS (
    INSERT INTO sport_tests (school_id, name, measures, unit, best, lowest, highest, created_by)
    SELECT p_school_id, u.name, u.measures, u.unit, u.best, u.lowest, u.highest, auth.uid() FROM sport_usual_tests() u
    ON CONFLICT (school_id, (lower(name))) DO NOTHING
    RETURNING id, name
  ), linked AS (
    INSERT INTO sport_test_links (sport_id, test_id, school_id)
    SELECT p.id, a.id, p_school_id FROM added a
    JOIN sport_usual_links() k ON k.test = lower(a.name)
    JOIN sports p ON p.school_id = p_school_id AND lower(p.name) = k.sport
    ON CONFLICT DO NOTHING
  )
  SELECT count(*) INTO v_n FROM added;
  RETURN v_n;
END;
$$;

-- Which tests matter to a sport: all of them at once.
CREATE OR REPLACE FUNCTION public.set_sport_tests(p_school_id UUID, p_sport_id UUID, p_test_ids UUID[])
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ids    UUID[] := ARRAY(SELECT DISTINCT x FROM unnest(p_test_ids) AS x WHERE x IS NOT NULL);
  v_sport  TEXT;
  v_before TEXT[];
  v_after  TEXT[];
BEGIN
  PERFORM sport_check(p_school_id, 'sports.setup');
  SELECT name INTO v_sport FROM sports WHERE id = p_sport_id AND school_id = p_school_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'This sport was not found' USING ERRCODE = '42501'; END IF;
  IF (SELECT count(*) FROM sport_tests WHERE id = ANY (v_ids) AND school_id = p_school_id) <> cardinality(v_ids) THEN
    RAISE EXCEPTION 'One of the tests was not found. Open the page again';
  END IF;
  v_before := ARRAY(SELECT t.name FROM sport_test_links k JOIN sport_tests t ON t.id = k.test_id WHERE k.sport_id = p_sport_id ORDER BY lower(t.name));
  DELETE FROM sport_test_links WHERE sport_id = p_sport_id AND NOT test_id = ANY (v_ids);
  INSERT INTO sport_test_links (sport_id, test_id, school_id) SELECT p_sport_id, x, p_school_id FROM unnest(v_ids) AS x ON CONFLICT DO NOTHING;
  v_after := ARRAY(SELECT t.name FROM sport_test_links k JOIN sport_tests t ON t.id = k.test_id WHERE k.sport_id = p_sport_id ORDER BY lower(t.name));
  IF v_before IS DISTINCT FROM v_after THEN
    INSERT INTO fee_audit_logs (school_id, actor_id, action, entity, entity_id, before, after)
    VALUES (p_school_id, auth.uid(), 'update', 'sport_test_links', p_sport_id,
      jsonb_build_object('sport', v_sport, 'tests', v_before), jsonb_build_object('sport', v_sport, 'tests', v_after));
  END IF;
END;
$$;

-- Who is listed for a test.
CREATE OR REPLACE FUNCTION public.save_sport_talent_rule(p_school_id UUID, p_percent INT, p_places INT, p_least INT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM sport_check(p_school_id, 'sports.setup');
  IF p_percent IS NULL OR p_percent NOT BETWEEN 0 AND 50 THEN RAISE EXCEPTION 'The share can be from 0 to 50 in a hundred'; END IF;
  IF p_places IS NULL OR p_places NOT BETWEEN 0 AND 20 THEN RAISE EXCEPTION 'The places can be from 0 to 20'; END IF;
  IF p_least IS NULL OR p_least NOT BETWEEN 2 AND 100 THEN RAISE EXCEPTION 'The smallest group can be from 2 to 100 learners'; END IF;
  INSERT INTO sport_settings (school_id, talent_percent, talent_places, talent_least) VALUES (p_school_id, p_percent, p_places, p_least)
  ON CONFLICT (school_id) DO UPDATE SET talent_percent = EXCLUDED.talent_percent, talent_places = EXCLUDED.talent_places, talent_least = EXCLUDED.talent_least;
END;
$$;

-- Sets up a testing day, or changes it.  p_values: { name, day, level_ids, test_ids }. The id is made by the app.
CREATE OR REPLACE FUNCTION public.save_sport_testing_day(p_school_id UUID, p_id UUID, p_values JSONB)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name   TEXT := sport_text(p_values ->> 'name');
  v_day    DATE := NULLIF(p_values ->> 'day', '')::date;
  v_levels TEXT[] := ARRAY(SELECT DISTINCT x FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(p_values -> 'level_ids') = 'array' THEN p_values -> 'level_ids' ELSE '[]' END) AS x WHERE x <> '');
  v_tests  UUID[] := ARRAY(SELECT DISTINCT x::uuid FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(p_values -> 'test_ids') = 'array' THEN p_values -> 'test_ids' ELSE '[]' END) AS x);
  v_old    sport_testing_days;
  v_lost   TEXT;
BEGIN
  PERFORM sport_check(p_school_id, 'sports.edit');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  SELECT * INTO v_old FROM sport_testing_days WHERE id = p_id FOR UPDATE;
  IF FOUND AND v_old.school_id <> p_school_id THEN RAISE EXCEPTION 'This testing day was not found' USING ERRCODE = '42501'; END IF;
  IF v_name IS NULL THEN RAISE EXCEPTION 'Give the testing day a name, such as "Term 1 testing"'; END IF;
  IF length(v_name) > 80 THEN RAISE EXCEPTION 'A name of 80 letters at most'; END IF;
  IF v_day IS NULL OR NOT v_day BETWEEN DATE '2000-01-01' AND sport_today() + 90 THEN RAISE EXCEPTION 'Look at the day again'; END IF;
  IF cardinality(v_levels) = 0 THEN RAISE EXCEPTION 'Choose at least one class'; END IF;
  IF cardinality(v_levels) > 20 OR EXISTS (SELECT 1 FROM unnest(v_levels) AS x WHERE length(x) > 12) THEN RAISE EXCEPTION 'Look at the classes again'; END IF;
  IF cardinality(v_tests) = 0 THEN RAISE EXCEPTION 'Choose at least one test'; END IF;
  IF (SELECT count(*) FROM sport_tests WHERE id = ANY (v_tests) AND school_id = p_school_id AND (is_active OR id = ANY (v_old.test_ids))) <> cardinality(v_tests) THEN
    RAISE EXCEPTION 'One of the tests is not used any more. Open the page again';
  END IF;
  -- Nothing that was typed is hidden by a change.
  SELECT t.name INTO v_lost FROM sport_results r JOIN sport_tests t ON t.id = r.test_id
  WHERE r.day_id = p_id AND r.value IS NOT NULL AND NOT r.test_id = ANY (v_tests) LIMIT 1;
  IF v_lost IS NOT NULL THEN RAISE EXCEPTION 'Figures have been typed for %. Keep the test, or take its figures out first', v_lost; END IF;
  IF v_day > sport_today() AND EXISTS (SELECT 1 FROM sport_results WHERE day_id = p_id AND value IS NOT NULL) THEN
    RAISE EXCEPTION 'Figures have been typed, so the day cannot be one that has not come';
  END IF;
  INSERT INTO sport_testing_days (id, school_id, name, day, level_ids, test_ids, created_by)
  VALUES (p_id, p_school_id, v_name, v_day, v_levels, v_tests, auth.uid())
  ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, day = EXCLUDED.day, level_ids = EXCLUDED.level_ids, test_ids = EXCLUDED.test_ids;
  RETURN p_id;
END;
$$;

-- Takes away a testing day on which nothing was typed.
CREATE OR REPLACE FUNCTION public.remove_sport_testing_day(p_school_id UUID, p_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM sport_check(p_school_id, 'sports.edit');
  PERFORM 1 FROM sport_testing_days WHERE id = p_id AND school_id = p_school_id FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF; -- taken away already
  IF EXISTS (SELECT 1 FROM sport_results WHERE day_id = p_id AND value IS NOT NULL) THEN
    RAISE EXCEPTION 'Figures have been typed for this day, so it stays';
  END IF;
  DELETE FROM sport_testing_days WHERE id = p_id;
END;
$$;

-- The figures of a testing day.  p_rows: [{ student_id, test_id, value }]. value null: taken out.
-- Sent again, nothing changes. Times in minutes are in seconds.
CREATE OR REPLACE FUNCTION public.save_sport_results(p_school_id UUID, p_day_id UUID, p_rows JSONB)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_day     sport_testing_days;
  v_rows    JSONB := CASE WHEN jsonb_typeof(p_rows) = 'array' THEN p_rows ELSE '[]' END;
  v_bad     RECORD;
  v_cleared INT;
  v_typed   INT;
BEGIN
  PERFORM sport_check(p_school_id, 'sports.edit');
  SELECT * INTO v_day FROM sport_testing_days WHERE id = p_day_id AND school_id = p_school_id FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'This testing day was not found. It may have been taken away' USING HINT = 'changed'; END IF;
  IF v_day.day > sport_today() THEN RAISE EXCEPTION 'This testing day has not come yet'; END IF;
  IF jsonb_array_length(v_rows) > 3000 THEN RAISE EXCEPTION 'That is too many figures at once. Save after each test'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_to_recordset(v_rows) AS r(test_id UUID) WHERE NOT COALESCE(r.test_id = ANY (v_day.test_ids), false)) THEN
    RAISE EXCEPTION 'One of the tests is not part of this testing day. Open the page again' USING HINT = 'changed';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_to_recordset(v_rows) AS r(student_id UUID) WHERE NOT EXISTS (SELECT 1 FROM students s WHERE s.id = r.student_id AND s.school_id = p_school_id)) THEN
    RAISE EXCEPTION 'One of the learners was not found. Open the page again' USING HINT = 'changed';
  END IF;
  SELECT sport_name(s.first_name, s.last_name) AS learner, t.name AS test, sport_figure(t.lowest, t.unit) AS low, sport_figure(t.highest, t.unit) AS high INTO v_bad
  FROM jsonb_to_recordset(v_rows) AS r(student_id UUID, test_id UUID, value NUMERIC)
  JOIN sport_tests t ON t.id = r.test_id JOIN students s ON s.id = r.student_id
  WHERE r.value IS NOT NULL AND NOT r.value BETWEEN t.lowest AND t.highest LIMIT 1;
  IF FOUND THEN RAISE EXCEPTION '%', format('%s, %s: a figure from %s to %s was expected', v_bad.learner, v_bad.test, v_bad.low, v_bad.high); END IF;
  -- Taken out: the line stays, without a figure.
  UPDATE sport_results x SET value = NULL, entered_at = now(), entered_by = auth.uid()
  FROM jsonb_to_recordset(v_rows) AS r(student_id UUID, test_id UUID, value NUMERIC)
  WHERE x.day_id = p_day_id AND x.student_id = r.student_id AND x.test_id = r.test_id AND r.value IS NULL AND x.value IS NOT NULL;
  GET DIAGNOSTICS v_cleared = ROW_COUNT;
  INSERT INTO sport_results AS x (school_id, day_id, student_id, test_id, value, entered_by)
  SELECT DISTINCT ON (r.student_id, r.test_id) p_school_id, p_day_id, r.student_id, r.test_id, round(r.value, 2), auth.uid()
  FROM jsonb_to_recordset(v_rows) AS r(student_id UUID, test_id UUID, value NUMERIC)
  WHERE r.value IS NOT NULL
  ORDER BY r.student_id, r.test_id
  ON CONFLICT (day_id, student_id, test_id) DO UPDATE SET value = EXCLUDED.value, entered_at = now(), entered_by = auth.uid()
  WHERE x.value IS DISTINCT FROM EXCLUDED.value;
  GET DIAGNOSTICS v_typed = ROW_COUNT;
  RETURN v_cleared + v_typed;
END;
$$;

-- "Look at this one": any teacher can say it. p_sport_id null: not sure which sport.
CREATE OR REPLACE FUNCTION public.nominate_for_sport(p_school_id UUID, p_id UUID, p_student_id UUID, p_sport_id UUID, p_said TEXT)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_said TEXT := sport_text(p_said);
BEGIN
  PERFORM sport_check(p_school_id, 'sports.nominate');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  IF EXISTS (SELECT 1 FROM sport_nominations WHERE id = p_id) THEN -- sent twice
    IF NOT EXISTS (SELECT 1 FROM sport_nominations WHERE id = p_id AND school_id = p_school_id AND nominated_by = auth.uid()) THEN
      RAISE EXCEPTION 'This nomination was not found' USING ERRCODE = '42501';
    END IF;
    RETURN p_id;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM students WHERE id = p_student_id AND school_id = p_school_id AND COALESCE(status, 'Active') = 'Active') THEN
    RAISE EXCEPTION 'This learner was not found';
  END IF;
  IF p_sport_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sports WHERE id = p_sport_id AND school_id = p_school_id AND is_active) THEN
    RAISE EXCEPTION 'That sport is not played now';
  END IF;
  IF v_said IS NULL THEN RAISE EXCEPTION 'Say in a few words what you saw'; END IF;
  IF length(v_said) > 500 THEN RAISE EXCEPTION 'Keep it to 500 letters'; END IF;
  INSERT INTO sport_nominations (id, school_id, student_id, sport_id, said, nominated_by, staff_id)
  VALUES (p_id, p_school_id, p_student_id, p_sport_id, v_said, auth.uid(), (SELECT id FROM staff WHERE auth_user_id = auth.uid() AND school_id = p_school_id LIMIT 1))
  ON CONFLICT (id) DO NOTHING;
  RETURN p_id;
END;
$$;

-- Takes a nomination back: who made it, or who works in all of Sports.
CREATE OR REPLACE FUNCTION public.withdraw_sport_nomination(p_school_id UUID, p_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM sport_check(p_school_id, 'sports.nominate');
  IF NOT EXISTS (SELECT 1 FROM sport_nominations WHERE id = p_id AND school_id = p_school_id AND (nominated_by = auth.uid() OR sport_has(p_school_id, 'sports.edit'))) THEN
    RAISE EXCEPTION 'This nomination was not found' USING ERRCODE = '42501';
  END IF;
  UPDATE sport_nominations SET withdrawn_at = now() WHERE id = p_id AND withdrawn_at IS NULL;
END;
$$;

-- What was decided about a learner: trial, watch, not now, or 'none' to look again.
-- p_sport_id null: for every sport. A coach decides for the sports that they coach.
CREATE OR REPLACE FUNCTION public.set_sport_decision(p_school_id UUID, p_student_id UUID, p_sport_id UUID, p_decision TEXT, p_note TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_note TEXT := sport_text(p_note);
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  IF NOT sport_has(p_school_id, 'sports.edit') AND NOT COALESCE(p_sport_id = ANY (sport_coached(p_school_id)), false) THEN
    RAISE EXCEPTION 'You may only decide for the sports that you coach' USING ERRCODE = '42501';
  END IF;
  IF COALESCE(p_decision NOT IN ('trial', 'watch', 'not_now', 'none'), true) THEN RAISE EXCEPTION 'Choose trial, watch or not now'; END IF;
  IF length(v_note) > 500 THEN RAISE EXCEPTION 'Keep the note to 500 letters'; END IF;
  PERFORM 1 FROM students WHERE id = p_student_id AND school_id = p_school_id FOR NO KEY UPDATE; -- one at a time
  IF NOT FOUND THEN RAISE EXCEPTION 'This learner was not found'; END IF;
  IF p_sport_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sports WHERE id = p_sport_id AND school_id = p_school_id) THEN
    RAISE EXCEPTION 'This sport was not found' USING ERRCODE = '42501';
  END IF;
  -- Asked twice over a slow line: once is enough.
  IF EXISTS (SELECT 1 FROM (SELECT decision, note, decided_at, decided_by FROM sport_decisions
                            WHERE school_id = p_school_id AND student_id = p_student_id AND sport_id IS NOT DISTINCT FROM p_sport_id ORDER BY decided_at DESC LIMIT 1) AS x
             WHERE x.decision = p_decision AND x.note IS NOT DISTINCT FROM v_note AND x.decided_by = auth.uid() AND x.decided_at > clock_timestamp() - INTERVAL '1 minute') THEN
    RETURN;
  END IF;
  INSERT INTO sport_decisions (school_id, student_id, sport_id, decision, note, decided_by)
  VALUES (p_school_id, p_student_id, p_sport_id, p_decision, v_note, auth.uid());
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
