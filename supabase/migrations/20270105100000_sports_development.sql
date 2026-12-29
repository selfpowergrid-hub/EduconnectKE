-- Sports, step 5: development. Goals for the term, what the coach says at its end, the average
-- in class beside the sport, scholarships, and portfolios for a scout or a university.
--
--   sport_goals         up to three for each athlete, sport and term: a result to reach in an
--                       event or a fitness test, or something in words
--   sport_reviews       what the coach writes in the report of a term
--   sport_scholarships  who holds one. Not how much: the money is a bursary in Finance
--   sport_portfolios    each portfolio that was made: for whom, and which parent agreed
--
-- Whether a goal in figures is reached is not kept: it is worked out from the results each time.
--
-- The average is the one that the school sees on the page of the learner and on the report card.
-- A coach gets that one figure and what it is of, never the marks behind it.
--
-- Safe to run again. Run it after 20270104100000.

-- =====================================================================
-- 1. The tables
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.sport_goals (
  id           UUID PRIMARY KEY,                      -- made by the app
  school_id    UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  student_id   UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  sport_id     UUID NOT NULL REFERENCES sports(id),
  year         INT NOT NULL CHECK (year BETWEEN 2000 AND 2100), -- the year of sport, from December
  term         INT NOT NULL CHECK (term BETWEEN 1 AND 3),
  event_id     UUID REFERENCES sport_events(id),      -- one of these three
  test_id      UUID REFERENCES sport_tests(id),
  words        TEXT CHECK (words <> '' AND length(words) <= 160),
  target       NUMERIC CHECK (target >= 0),           -- the result to reach
  outcome      TEXT CHECK (outcome IN ('met', 'partly', 'not_met')), -- of a goal in words: what the coach says
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by   UUID,
  withdrawn_at TIMESTAMPTZ,
  withdrawn_by UUID,
  CHECK (num_nonnulls(event_id, test_id, words) = 1),
  CHECK ((words IS NULL) = (target IS NOT NULL)),
  CHECK (outcome IS NULL OR words IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS sport_goals_student ON public.sport_goals (student_id, year, term);
CREATE INDEX IF NOT EXISTS sport_goals_school ON public.sport_goals (school_id, year, term);

CREATE TABLE IF NOT EXISTS public.sport_reviews (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  sport_id   UUID NOT NULL REFERENCES sports(id),
  year       INT NOT NULL CHECK (year BETWEEN 2000 AND 2100),
  term       INT NOT NULL CHECK (term BETWEEN 1 AND 3),
  words      TEXT CHECK (words <> '' AND length(words) <= 600), -- NULL: taken out again
  written_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  written_by UUID,
  UNIQUE (student_id, sport_id, year, term)
);
CREATE INDEX IF NOT EXISTS sport_reviews_school ON public.sport_reviews (school_id, year, term);

CREATE TABLE IF NOT EXISTS public.sport_scholarships (
  id           UUID PRIMARY KEY,                      -- made by the app
  school_id    UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  student_id   UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  sport_id     UUID REFERENCES sports(id),            -- NULL: for sport as a whole
  given_by     TEXT NOT NULL CHECK (given_by <> '' AND length(given_by) <= 120), -- the school, a club, a sponsor
  from_day     DATE NOT NULL,
  until_day    DATE CHECK (until_day >= from_day),    -- its last day. NULL: until it is ended
  note         TEXT CHECK (length(note) <= 200),      -- what it depends on
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by   UUID,
  withdrawn_at TIMESTAMPTZ,                           -- taken back: it was a mistake
  withdrawn_by UUID
);
CREATE INDEX IF NOT EXISTS sport_scholarships_school ON public.sport_scholarships (school_id);
CREATE INDEX IF NOT EXISTS sport_scholarships_student ON public.sport_scholarships (student_id);

CREATE TABLE IF NOT EXISTS public.sport_portfolios (
  id           UUID PRIMARY KEY,                      -- made by the app
  school_id    UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  student_id   UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  for_whom     TEXT NOT NULL CHECK (for_whom <> '' AND length(for_whom) <= 120),
  agreed_by    TEXT NOT NULL CHECK (agreed_by <> '' AND length(agreed_by) <= 120), -- the parent or guardian
  agreed_on    DATE NOT NULL,
  words        TEXT CHECK (length(words) <= 1000),    -- what the school says of the athlete
  with_average BOOLEAN NOT NULL DEFAULT false,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by   UUID,
  withdrawn_at TIMESTAMPTZ,                           -- it can no longer be printed
  withdrawn_by UUID
);
CREATE INDEX IF NOT EXISTS sport_portfolios_school ON public.sport_portfolios (school_id);
CREATE INDEX IF NOT EXISTS sport_portfolios_student ON public.sport_portfolios (student_id);

-- Who may read them straight. A portfolio has the name of a parent, so only who works in Sports.
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['sport_goals', 'sport_reviews', 'sport_scholarships', 'sport_portfolios'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_read', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (school_id IN (SELECT public.my_schools(%L)))',
      t || '_read', t, CASE t WHEN 'sport_portfolios' THEN 'sports.edit' ELSE 'sports.see' END);
  END LOOP;
END;
$$;

-- =====================================================================
-- 2. What the functions share. Nobody can call these from outside
-- =====================================================================

-- The term of a day, by the calendar as everywhere in the app: January to April, May to August,
-- September to November. December belongs to the first term of the year that follows, as for consent.
CREATE OR REPLACE FUNCTION public.sport_term(p_day DATE)
RETURNS INT LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT CASE WHEN EXTRACT(MONTH FROM p_day) IN (12, 1, 2, 3, 4) THEN 1 WHEN EXTRACT(MONTH FROM p_day) <= 8 THEN 2 ELSE 3 END $$;

CREATE OR REPLACE FUNCTION public.sport_term_from(p_year INT, p_term INT)
RETURNS DATE LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT CASE p_term WHEN 1 THEN make_date(p_year - 1, 12, 1) WHEN 2 THEN make_date(p_year, 5, 1) ELSE make_date(p_year, 9, 1) END $$;

CREATE OR REPLACE FUNCTION public.sport_term_to(p_year INT, p_term INT)
RETURNS DATE LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT CASE p_term WHEN 1 THEN make_date(p_year, 4, 30) WHEN 2 THEN make_date(p_year, 8, 31) ELSE make_date(p_year, 11, 30) END $$;

CREATE OR REPLACE FUNCTION public.sport_check_term(p_year INT, p_term INT)
RETURNS VOID LANGUAGE plpgsql IMMUTABLE SET search_path = public
AS $$
BEGIN
  IF p_year IS NULL OR p_year NOT BETWEEN 2000 AND 2100 OR p_term IS NULL OR p_term NOT BETWEEN 1 AND 3 THEN RAISE EXCEPTION 'Choose the term'; END IF;
END;
$$;

-- Whether the person asking sees this athlete: they see all of Sports, or coach a squad of theirs.
CREATE OR REPLACE FUNCTION public.sport_sees_athlete(p_school_id UUID, p_student_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM students WHERE id = p_student_id AND school_id = p_school_id)
    AND (sport_has(p_school_id, 'sports.see') OR EXISTS (
      SELECT 1 FROM sport_squad_members m WHERE m.student_id = p_student_id AND m.left_on IS NULL AND m.squad_id IN (SELECT sport_my_squads())))
$$;

-- The sports that an athlete plays now, in which the person asking may set goals and write: those
-- of the squads that they coach, or all for who works in all of Sports.
CREATE OR REPLACE FUNCTION public.sport_may_develop(p_school_id UUID, p_student_id UUID)
RETURNS UUID[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT COALESCE(array_agg(DISTINCT q.sport_id), '{}')
  FROM sport_squad_members m JOIN sport_squads q ON q.id = m.squad_id AND q.is_active
  WHERE m.school_id = p_school_id AND m.student_id = p_student_id AND m.left_on IS NULL
    AND (sport_has(p_school_id, 'sports.edit') OR q.id IN (SELECT sport_my_squads()))
$$;

CREATE OR REPLACE FUNCTION public.sport_check_develop(p_school_id UUID, p_student_id UUID, p_sport_id UUID)
RETURNS VOID LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  IF NOT COALESCE(p_sport_id = ANY (sport_may_develop(p_school_id, p_student_id)), false) THEN
    RAISE EXCEPTION 'You may only do this for athletes who play this sport in your squads' USING ERRCODE = '42501';
  END IF;
END;
$$;

-- The latest two averages of each learner, as the page of a learner has them (src/lib/termResults.js):
-- the average of a whole term once its exams add up to 100%, and before that the one of its last
-- exam. Change one, change both. Rounded as they are shown, so that what went up or down fits.
CREATE OR REPLACE FUNCTION public.sport_averages(p_school_id UUID, p_students UUID[])
RETURNS TABLE (student_id UUID, average JSONB)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
-- As in get_class_means(): Postgres expects few marks, and would compare each with every other.
SET enable_nestloop = off SET jit = off SET work_mem = '16MB'
AS $$
  WITH learner AS MATERIALIZED (
    SELECT s.id, s.level_id FROM students s WHERE s.school_id = p_school_id AND s.id = ANY (p_students)
  ), exam AS MATERIALIZED (
    SELECT e.id, e.level_id, e.term, e.name, COALESCE(NULLIF(e.total_marks, 0), 100)::float8 AS out_of,
      COALESCE(NULLIF(regexp_replace(e.weight::text, '[^0-9.]', '', 'g'), ''), '0')::float8 AS weight,
      row_number() OVER (ORDER BY e.display_order NULLS LAST, e.created_at, e.id) AS n
    FROM exams e WHERE e.school_id = p_school_id
  ), own AS MATERIALIZED (        -- this year and the one before are enough for the latest two
    SELECT m.student_id, m.exam_id, m.subject_id, m.level_id, m.term, m.year::int AS year, m.score::float8 AS score
    FROM marks m JOIN learner l ON l.id = m.student_id
    WHERE m.student_id = ANY (p_students) AND (m.score IS NOT NULL OR m.status IS NOT NULL) AND m.year::int >= EXTRACT(YEAR FROM sport_today())::int - 1
  ), period AS (                  -- a term of a learner, in the class that they were in then
    SELECT DISTINCT o.student_id, o.year, o.term, o.level_id, o.level_id = l.level_id AS is_now FROM own o JOIN learner l ON l.id = o.student_id
  ), begun_in_class AS MATERIALIZED (          -- an exam has begun when anyone who is in the class now has a mark in it
    SELECT DISTINCT m.exam_id, m.year::int AS year
    FROM marks m JOIN students s ON s.id = m.student_id AND s.school_id = p_school_id AND s.level_id = m.level_id
    JOIN exam e ON e.id = m.exam_id AND e.level_id = m.level_id AND e.term = m.term
    JOIN subjects b ON b.id = m.subject_id AND b.level_category = m.level_id
    WHERE s.level_id IN (SELECT l.level_id FROM learner l) AND m.score IS NOT NULL AND m.year::int >= EXTRACT(YEAR FROM sport_today())::int - 1
  ), took AS (
    SELECT DISTINCT o.student_id, o.year, o.term, o.level_id, o.exam_id FROM own o
  ), begun AS MATERIALIZED (
    SELECT p.student_id, p.year, p.term, p.level_id, e.id AS exam_id, e.name, e.out_of, e.weight, e.n, k.exam_id IS NOT NULL AS has_mark
    FROM period p JOIN exam e ON e.level_id = p.level_id AND e.term = p.term
    LEFT JOIN took k ON (k.student_id, k.year, k.term, k.level_id, k.exam_id) = (p.student_id, p.year, p.term, p.level_id, e.id)
    LEFT JOIN begun_in_class c ON p.is_now AND c.exam_id = e.id AND c.year = p.year
    WHERE k.exam_id IS NOT NULL OR c.exam_id IS NOT NULL
  ), part AS (                    -- the whole term, or its last exam with a mark
    SELECT b.student_id, b.year, b.term, b.level_id, round(sum(b.weight))::int = 100 AS is_whole,
      (array_agg(b.exam_id ORDER BY b.n DESC) FILTER (WHERE b.has_mark))[1] AS last_exam
    FROM begun b GROUP BY 1, 2, 3, 4
  ), scored AS (                  -- each subject
    SELECT p.student_id, p.year, p.term, p.level_id, o.subject_id, COALESCE(NULLIF(b2.subject_group, 0), 1)::int AS grp,
      sum(o.score / b.out_of * 100 * CASE WHEN p.is_whole THEN b.weight / 100 ELSE 1 END ORDER BY b.n) AS score
    FROM part p
    JOIN begun b ON (b.student_id, b.year, b.term, b.level_id) = (p.student_id, p.year, p.term, p.level_id) AND (p.is_whole OR b.exam_id = p.last_exam)
    JOIN own o ON (o.student_id, o.year, o.term, o.level_id, o.exam_id) = (b.student_id, b.year, b.term, b.level_id, b.exam_id) AND o.score IS NOT NULL
    JOIN subjects b2 ON b2.id = o.subject_id
    GROUP BY 1, 2, 3, 4, 5, 6
  ), policy AS (                  -- which subjects count, as in get_class_means()
    SELECT a.level_category AS level_id, COALESCE(a.min_subjects, 0) AS least, CASE WHEN jsonb_typeof(a.rules) = 'array' THEN a.rules ELSE '[]'::jsonb END AS rules,
      (a.count_all IS NOT DISTINCT FROM false AND jsonb_typeof(a.rules) = 'array' AND jsonb_array_length(a.rules) > 0) AS has_rules
    FROM aggregation_policies a WHERE a.school_id = p_school_id
  ), take AS (
    SELECT y.level_id, (r.rule ->> 'group')::int AS grp,
      sum(CASE WHEN r.rule ->> 'take' = 'all' THEN 1000 ELSE COALESCE(substring(r.rule ->> 'take' FROM '^\d+')::int, 0) END) AS n
    FROM policy y CROSS JOIN LATERAL jsonb_array_elements(y.rules) AS r(rule)
    WHERE r.rule ->> 'remaining' IS DISTINCT FROM 'true' AND r.rule ->> 'group' ~ '^\d+$' GROUP BY 1, 2
  ), take_rest AS (
    SELECT DISTINCT ON (y.level_id) y.level_id, COALESCE(substring(r.rule ->> 'take' FROM '^\d+')::int, 0) AS n
    FROM policy y CROSS JOIN LATERAL jsonb_array_elements(y.rules) WITH ORDINALITY AS r(rule, at)
    WHERE r.rule ->> 'remaining' = 'true' ORDER BY y.level_id, r.at
  ), in_group AS (
    SELECT s.*, COALESCE(y.least, 0) AS least, COALESCE(z.n, 0) AS rest, NOT COALESCE(y.has_rules, false)
        OR row_number() OVER (PARTITION BY s.student_id, s.year, s.term, s.level_id, s.grp ORDER BY s.score DESC, s.subject_id) <= COALESCE(t.n, 0) AS counts
    FROM scored s LEFT JOIN policy y ON y.level_id = s.level_id LEFT JOIN take t ON t.level_id = s.level_id AND t.grp = s.grp LEFT JOIN take_rest z ON z.level_id = s.level_id
  ), chosen AS (
    SELECT i.*, i.counts OR row_number() OVER (PARTITION BY i.student_id, i.year, i.term, i.level_id, i.counts ORDER BY i.score DESC, i.subject_id) <= i.rest AS counted
    FROM in_group i
  ), means AS (
    SELECT c.student_id, c.year, c.term, c.level_id, floor(avg(c.score) FILTER (WHERE c.counted) + 0.5)::int AS average, count(*) FILTER (WHERE c.counted)::int AS subjects
    FROM chosen c GROUP BY c.student_id, c.year, c.term, c.level_id, c.least
    HAVING count(*) FILTER (WHERE c.counted) > 0 AND (c.least <= 0 OR count(*) >= c.least)
  ), latest AS (
    SELECT m.*, CASE WHEN p.is_whole THEN NULL ELSE e.name END AS exam,
      row_number() OVER (PARTITION BY m.student_id ORDER BY m.year DESC, m.term DESC, m.level_id = l.level_id DESC, m.level_id) AS n
    FROM means m JOIN learner l ON l.id = m.student_id
    JOIN part p ON (p.student_id, p.year, p.term, p.level_id) = (m.student_id, m.year, m.term, m.level_id) LEFT JOIN exam e ON e.id = p.last_exam
  )
  SELECT a.student_id, jsonb_build_object('value', a.average, 'term', a.term, 'year', a.year, 'exam', a.exam, 'subjects', a.subjects,
    'before', CASE WHEN b.student_id IS NOT NULL THEN jsonb_build_object('value', b.average, 'term', b.term, 'year', b.year, 'exam', b.exam) END,
    'change', a.average - b.average)
  FROM latest a LEFT JOIN latest b ON b.student_id = a.student_id AND b.n = 2 WHERE a.n = 1
$$;

-- "100 m in 13 s or less", "Long jump, 4.60 m or more", or the words themselves.
CREATE OR REPLACE FUNCTION public.sport_goal_words(p_goal sport_goals)
RETURNS TEXT LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT COALESCE(p_goal.words,
    (SELECT v.name || CASE v.measured WHEN 'time' THEN ' in ' ELSE ', ' END || sport_mark(p_goal.target, v.measured) || CASE v.best WHEN 'less' THEN ' or less' ELSE ' or more' END FROM sport_events v WHERE v.id = p_goal.event_id),
    (SELECT t.name || CASE WHEN t.unit IN ('s', 'min') THEN ' in ' ELSE ', ' END || sport_figure(p_goal.target, t.unit) || CASE t.best WHEN 'less' THEN ' or less' ELSE ' or more' END FROM sport_tests t WHERE t.id = p_goal.test_id))
$$;

-- A goal with how it stands: the best before its term, the best in it, and whether that is enough.
CREATE OR REPLACE FUNCTION public.sport_goal_row(p_goal sport_goals)
RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  WITH kind AS (
    SELECT v.name, v.measured, NULL::text AS unit, v.best FROM sport_events v WHERE v.id = p_goal.event_id
    UNION ALL SELECT t.name, NULL, t.unit, t.best FROM sport_tests t WHERE t.id = p_goal.test_id
  ), figure AS (
    SELECT e.value, f.day, sport_year(f.day) = p_goal.year AND f.term = p_goal.term AS is_in,
      f.day < sport_term_from(p_goal.year, p_goal.term) AND NOT (sport_year(f.day) = p_goal.year AND f.term = p_goal.term) AS is_before
    FROM sport_entries e JOIN sport_fixtures f ON f.id = e.fixture_id AND f.cancelled_at IS NULL
    WHERE p_goal.event_id IS NOT NULL AND e.event_id = p_goal.event_id AND e.student_id = p_goal.student_id AND e.value IS NOT NULL AND e.outcome IS NULL
    UNION ALL
    SELECT r.value, d.day, d.day BETWEEN sport_term_from(p_goal.year, p_goal.term) AND sport_term_to(p_goal.year, p_goal.term), d.day < sport_term_from(p_goal.year, p_goal.term)
    FROM sport_results r JOIN sport_testing_days d ON d.id = r.day_id
    WHERE p_goal.test_id IS NOT NULL AND r.test_id = p_goal.test_id AND r.student_id = p_goal.student_id AND r.value IS NOT NULL
  ), ranked AS (
    SELECT f.*, CASE k.best WHEN 'less' THEN -f.value ELSE f.value END AS score FROM figure f CROSS JOIN kind k
  ), here AS (
    SELECT value, day, score FROM ranked WHERE is_in ORDER BY score DESC, day LIMIT 1
  ), earlier AS (
    SELECT value FROM ranked WHERE is_before ORDER BY score DESC, day LIMIT 1
  )
  SELECT jsonb_build_object('id', p_goal.id, 'sport_id', p_goal.sport_id, 'sport', (SELECT name FROM sports WHERE id = p_goal.sport_id), 'year', p_goal.year, 'term', p_goal.term,
    'title', sport_goal_words(p_goal), 'words', p_goal.words, 'event_id', p_goal.event_id, 'test_id', p_goal.test_id, 'target', p_goal.target, 'outcome', p_goal.outcome,
    'measured', (SELECT measured FROM kind), 'unit', (SELECT unit FROM kind), 'best', (SELECT best FROM kind),
    'before', (SELECT value FROM earlier), 'now', (SELECT value FROM here), 'now_on', (SELECT day FROM here),
    'reached', CASE WHEN p_goal.words IS NOT NULL THEN COALESCE(p_goal.outcome = 'met', false)
      ELSE COALESCE((SELECT h.score >= CASE k.best WHEN 'less' THEN -p_goal.target ELSE p_goal.target END FROM here h CROSS JOIN kind k), false) END)
$$;

-- The registers of some athletes in some days, over all their squads.
CREATE OR REPLACE FUNCTION public.sport_attended(p_school_id UUID, p_students UUID[], p_from DATE, p_to DATE)
RETURNS TABLE (student_id UUID, attended JSONB) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT x.id, jsonb_build_object('present', count(*) FILTER (WHERE a.status = 'present'), 'late', count(*) FILTER (WHERE a.status = 'late'),
    'absent', count(*) FILTER (WHERE a.status = 'absent'), 'excused', count(*) FILTER (WHERE a.status = 'excused'))
  FROM unnest(p_students) AS x(id)
  LEFT JOIN (SELECT m.student_id, m.status FROM sport_attendance m JOIN sport_sessions s ON s.id = m.session_id AND s.cancelled_at IS NULL
             WHERE m.school_id = p_school_id AND m.student_id = ANY (p_students) AND s.day BETWEEN p_from AND p_to) a ON a.student_id = x.id
  GROUP BY x.id
$$;

-- What one athlete did in a term: for their page and the report that goes home. Nothing in it
-- compares them with others, and nothing is about their health.
CREATE OR REPLACE FUNCTION public.sport_term_report(p_school_id UUID, p_student_id UUID, p_year INT, p_term INT)
RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  WITH days AS (
    SELECT sport_term_from(p_year, p_term) AS first, sport_term_to(p_year, p_term) AS last
  ), took AS (          -- the fixtures of the term that they were in
    SELECT e.*, f.day, f.stage, f.name AS fixture_name, f.opponent, f.results_by, f.our_score, f.their_score, f.team_place, f.sport_id
    FROM sport_entries e JOIN sport_fixtures f ON f.id = e.fixture_id AND f.cancelled_at IS NULL
    WHERE e.school_id = p_school_id AND e.student_id = p_student_id AND sport_year(f.day) = p_year AND f.term = p_term AND f.day <= sport_today()
  ), marks AS (
    SELECT e.event_id, e.value, CASE v.best WHEN 'less' THEN -e.value ELSE e.value END AS score, f.day,
      sport_year(f.day) = p_year AND f.term = p_term AS is_in,
      f.day < (SELECT first FROM days) AND NOT (sport_year(f.day) = p_year AND f.term = p_term) AS is_before
    FROM sport_entries e JOIN sport_fixtures f ON f.id = e.fixture_id AND f.cancelled_at IS NULL JOIN sport_events v ON v.id = e.event_id
    WHERE e.school_id = p_school_id AND e.student_id = p_student_id AND e.value IS NOT NULL AND e.outcome IS NULL
  ), here AS (
    SELECT DISTINCT ON (event_id) event_id, value, score, day FROM marks WHERE is_in ORDER BY event_id, score DESC, day
  ), earlier AS (
    SELECT DISTINCT ON (event_id) event_id, value, score FROM marks WHERE is_before ORDER BY event_id, score DESC, day
  )
  SELECT jsonb_build_object('student_id', s.id, 'adm_no', s.adm_no, 'name', sport_name(s.first_name, s.last_name), 'gender', sport_gender(s.gender), 'level_id', s.level_id, 'stream', t.name,
    'year', p_year, 'term', p_term,
    'squads', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', q.id, 'sport_id', p.id, 'sport', p.name, 'name', q.name, 'gender', q.gender, 'position', m.position, 'left_on', m.left_on)
                 ORDER BY m.left_on DESC NULLS FIRST, lower(p.name), lower(q.name)), '[]')
               FROM (SELECT DISTINCT ON (x.squad_id) x.* FROM sport_squad_members x CROSS JOIN days d WHERE x.student_id = s.id AND x.joined_on <= d.last AND (x.left_on IS NULL OR x.left_on >= d.first)
                     ORDER BY x.squad_id, x.left_on DESC NULLS FIRST) m
               JOIN sport_squads q ON q.id = m.squad_id JOIN sports p ON p.id = q.sport_id),
    'attendance', (SELECT a.attended FROM days d CROSS JOIN LATERAL sport_attended(p_school_id, ARRAY[s.id], d.first, d.last) a),
    'goals', (SELECT COALESCE(jsonb_agg(sport_goal_row(g) ORDER BY g.created_at, g.id), '[]') FROM sport_goals g
              WHERE g.student_id = s.id AND g.school_id = p_school_id AND g.year = p_year AND g.term = p_term AND g.withdrawn_at IS NULL),
    'next_goals', (SELECT COALESCE(jsonb_agg(sport_goal_row(g) ORDER BY g.created_at, g.id), '[]') FROM sport_goals g
              WHERE g.student_id = s.id AND g.school_id = p_school_id AND g.withdrawn_at IS NULL
                AND (g.year, g.term) = (CASE p_term WHEN 3 THEN p_year + 1 ELSE p_year END, p_term % 3 + 1)),
    'results', (SELECT COALESCE(jsonb_agg(jsonb_build_object('fixture_id', x.fixture_id, 'day', x.day, 'title', sport_fixture_title(x.stage, x.fixture_name, x.opponent), 'sport', p.name,
                  'results_by', x.results_by, 'event', v.name, 'measured', v.measured, 'value', x.value, 'place', x.place, 'outcome', x.outcome, 'played', x.played, 'scored', x.scored,
                  'our_score', x.our_score, 'their_score', x.their_score, 'team_place', x.team_place) ORDER BY x.day, v.sort_order, lower(v.name)), '[]')
                FROM took x JOIN sports p ON p.id = x.sport_id LEFT JOIN sport_events v ON v.id = x.event_id
                WHERE x.value IS NOT NULL OR x.place IS NOT NULL OR x.outcome IS NOT NULL OR (x.results_by = 'match' AND (x.played OR (x.played IS NULL AND NOT x.is_reserve AND x.our_score IS NOT NULL)))),
    'bests', (SELECT COALESCE(jsonb_agg(jsonb_build_object('event_id', v.id, 'event', v.name, 'sport', p.name, 'measured', v.measured, 'value', h.value, 'day', h.day, 'before', b.value,
                  'is_best', b.score IS NULL OR h.score > b.score) ORDER BY lower(p.name), v.sort_order, lower(v.name)), '[]')
              FROM here h JOIN sport_events v ON v.id = h.event_id JOIN sports p ON p.id = v.sport_id LEFT JOIN earlier b ON b.event_id = h.event_id),
    'medals', (SELECT COALESCE(jsonb_agg(jsonb_build_object('sport', p.name, 'event', v.name, 'place', m.place, 'title', m.title, 'day', m.day) ORDER BY m.day, m.place), '[]')
               FROM sport_medals(p_school_id) m JOIN sport_fixtures f ON f.id = m.fixture_id JOIN sports p ON p.id = m.sport_id LEFT JOIN sport_events v ON v.id = m.event_id
               WHERE m.student_id = s.id AND sport_year(m.day) = p_year AND f.term = p_term),
    'tests', (SELECT COALESCE(jsonb_agg(jsonb_build_object('test', x.name, 'unit', x.unit, 'value', x.value, 'day', x.day) ORDER BY x.name), '[]')
              FROM (SELECT DISTINCT ON (r.test_id) lower(y.name) AS key, y.name, y.unit, r.value, z.day FROM sport_results r JOIN sport_testing_days z ON z.id = r.day_id JOIN sport_tests y ON y.id = r.test_id CROSS JOIN days d
                    WHERE r.student_id = s.id AND r.school_id = p_school_id AND r.value IS NOT NULL AND y.measures <> 'body' AND z.day BETWEEN d.first AND d.last ORDER BY r.test_id, z.day DESC, r.entered_at DESC) x),
    'reviews', (SELECT COALESCE(jsonb_agg(jsonb_build_object('sport_id', p.id, 'sport', p.name, 'words', w.words, 'by', (SELECT f.full_name FROM staff f WHERE f.auth_user_id = w.written_by AND f.school_id = p_school_id LIMIT 1),
                  'on', sport_day_of(w.written_at)) ORDER BY lower(p.name)), '[]')
                FROM sport_reviews w JOIN sports p ON p.id = w.sport_id WHERE w.student_id = s.id AND w.year = p_year AND w.term = p_term AND w.words IS NOT NULL))
  FROM students s LEFT JOIN streams t ON t.id = s.stream_id WHERE s.id = p_student_id AND s.school_id = p_school_id
$$;

-- =====================================================================
-- 3. What the pages read
-- =====================================================================

-- Every athlete that the person asking sees, with how the term goes: training, average, and for
-- each of their sports the goals and whether the coach has written.
CREATE OR REPLACE FUNCTION public.get_sports_progress(p_school_id UUID, p_year INT, p_term INT)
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
  v_from DATE;
  v_to   DATE;
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  PERFORM sport_check_term(p_year, p_term);
  v_seen := ARRAY(SELECT sport_seen(p_school_id));
  v_mine := ARRAY(SELECT sport_my_squads());
  v_edit := sport_has(p_school_id, 'sports.edit');
  v_from := sport_term_from(p_year, p_term);
  v_to := sport_term_to(p_year, p_term);
  RETURN (
    WITH people AS MATERIALIZED (
      SELECT DISTINCT m.student_id FROM sport_squad_members m JOIN sport_squads q ON q.id = m.squad_id AND q.is_active
      JOIN students s ON s.id = m.student_id AND COALESCE(s.status, 'Active') = 'Active'
      WHERE m.school_id = p_school_id AND m.left_on IS NULL AND m.squad_id = ANY (v_seen)
    ), averages AS MATERIALIZED (
      SELECT * FROM sport_averages(p_school_id, ARRAY(SELECT student_id FROM people))
    ), registers AS MATERIALIZED (
      SELECT * FROM sport_attended(p_school_id, ARRAY(SELECT student_id FROM people), v_from, v_to)
    ), goals AS MATERIALIZED (
      SELECT g.student_id, g.sport_id, count(*) AS n, count(*) FILTER (WHERE (sport_goal_row(g) ->> 'reached')::boolean) AS reached FROM sport_goals g JOIN people p ON p.student_id = g.student_id
      WHERE g.school_id = p_school_id AND g.year = p_year AND g.term = p_term AND g.withdrawn_at IS NULL GROUP BY g.student_id, g.sport_id
    )
    SELECT COALESCE(jsonb_agg(jsonb_build_object('student_id', s.id, 'adm_no', s.adm_no, 'name', sport_name(s.first_name, s.last_name), 'level_id', s.level_id, 'stream', t.name,
      'squads', sport_squads_of(s.id, v_seen),
      'attendance', w.attended, 'average', a.average,
      -- Each sport that they play in a squad that the person asking sees. mine: it is theirs to write.
      'sports', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'mine', x.mine, 'goals', COALESCE(g.n, 0), 'reached', COALESCE(g.reached, 0),
                    'written', EXISTS (SELECT 1 FROM sport_reviews w WHERE w.student_id = s.id AND w.sport_id = x.id AND w.year = p_year AND w.term = p_term AND w.words IS NOT NULL)) ORDER BY lower(x.name)), '[]')
                 FROM (SELECT p.id, p.name, bool_or(v_edit OR q.id = ANY (v_mine)) AS mine FROM sport_squad_members m JOIN sport_squads q ON q.id = m.squad_id AND q.is_active JOIN sports p ON p.id = q.sport_id
                       WHERE m.student_id = s.id AND m.left_on IS NULL AND m.squad_id = ANY (v_seen) GROUP BY p.id, p.name) x
                 LEFT JOIN goals g ON g.student_id = s.id AND g.sport_id = x.id))
      ORDER BY lower(sport_name(s.first_name, s.last_name)), s.adm_no), '[]')
    FROM people x JOIN students s ON s.id = x.student_id LEFT JOIN streams t ON t.id = s.stream_id
    LEFT JOIN averages a ON a.student_id = s.id LEFT JOIN registers w ON w.student_id = s.id);
END;
$$;

-- The term of one athlete, with what a goal can be set in and their average. Null for who may not see them.
CREATE OR REPLACE FUNCTION public.get_sports_athlete_term(p_school_id UUID, p_student_id UUID, p_year INT, p_term INT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_may UUID[];
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  PERFORM sport_check_term(p_year, p_term);
  IF NOT sport_sees_athlete(p_school_id, p_student_id) THEN RETURN NULL; END IF;
  v_may := sport_may_develop(p_school_id, p_student_id);
  RETURN sport_term_report(p_school_id, p_student_id, p_year, p_term) || jsonb_build_object(
    'average', (SELECT a.average FROM sport_averages(p_school_id, ARRAY[p_student_id]) a),
    -- What they may set goals in and write of, with the best of the athlete in each event.
    'sports', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name,
        'events', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'measured', v.measured, 'best', v.best, 'lowest', v.lowest, 'highest', v.highest,
                      'own', (SELECT CASE v.best WHEN 'less' THEN min(e.value) ELSE max(e.value) END FROM sport_entries e JOIN sport_fixtures f ON f.id = e.fixture_id AND f.cancelled_at IS NULL
                              WHERE e.event_id = v.id AND e.student_id = p_student_id AND e.value IS NOT NULL AND e.outcome IS NULL)) ORDER BY v.sort_order, lower(v.name)), '[]')
                   FROM sport_events v WHERE v.sport_id = p.id AND v.is_active)) ORDER BY lower(p.name)), '[]')
      FROM sports p WHERE p.id = ANY (v_may)),
    'tests_to_choose', CASE WHEN cardinality(v_may) = 0 THEN '[]'::jsonb ELSE
      (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', y.id, 'name', y.name, 'unit', y.unit, 'best', y.best, 'lowest', y.lowest, 'highest', y.highest,
          'own', (SELECT CASE y.best WHEN 'less' THEN min(r.value) ELSE max(r.value) END FROM sport_results r WHERE r.test_id = y.id AND r.student_id = p_student_id AND r.value IS NOT NULL)) ORDER BY lower(y.name)), '[]')
       FROM sport_tests y WHERE y.school_id = p_school_id AND y.is_active AND y.best IS NOT NULL) END,
    'scholarships', CASE WHEN sport_has(p_school_id, 'sports.see') THEN
      (SELECT COALESCE(jsonb_agg(jsonb_build_object('given_by', c.given_by, 'sport', p.name, 'until_day', c.until_day) ORDER BY c.from_day), '[]')
       FROM sport_scholarships c LEFT JOIN sports p ON p.id = c.sport_id
       WHERE c.student_id = p_student_id AND c.withdrawn_at IS NULL AND c.from_day <= sport_today() AND (c.until_day IS NULL OR c.until_day >= sport_today())) END);
END;
$$;

-- The reports of a term for some athletes, to print. Those whom the person asking does not see are left out.
CREATE OR REPLACE FUNCTION public.get_sports_term_reports(p_school_id UUID, p_student_ids UUID[], p_year INT, p_term INT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  PERFORM sport_check_term(p_year, p_term);
  IF p_student_ids IS NULL OR cardinality(p_student_ids) > 50 THEN RAISE EXCEPTION 'Ask for up to 50 at once'; END IF;
  RETURN (SELECT COALESCE(jsonb_agg(sport_term_report(p_school_id, x.id, p_year, p_term) ORDER BY x.n), '[]')
    FROM unnest(p_student_ids) WITH ORDINALITY AS x(id, n) WHERE sport_sees_athlete(p_school_id, x.id));
END;
$$;

-- For Home, in the last weeks of a term: how many athletes of theirs have no words of the coach yet.
-- That is the coach of the squad, and where nobody coaches it, those who work on all of Sports.
CREATE OR REPLACE FUNCTION public.get_sports_words_due(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today DATE := sport_today();
  v_year  INT := sport_year(v_today);
  v_term  INT := sport_term(v_today);
  v_from  DATE := CASE v_term WHEN 1 THEN make_date(v_year, 3, 10) WHEN 2 THEN make_date(v_year, 7, 6) ELSE make_date(v_year, 10, 1) END;
  v_due   INT := 0;
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  IF v_today BETWEEN v_from AND sport_term_to(v_year, v_term) THEN -- not in December, which belongs to next year
    SELECT count(DISTINCT m.student_id) INTO v_due
    FROM sport_squad_members m JOIN sport_squads q ON q.id = m.squad_id AND q.is_active JOIN students s ON s.id = m.student_id AND COALESCE(s.status, 'Active') = 'Active'
    WHERE m.school_id = p_school_id AND m.left_on IS NULL
      AND (q.id IN (SELECT sport_my_squads()) OR (sport_has(p_school_id, 'sports.edit') AND NOT EXISTS (SELECT 1 FROM sport_squad_coaches c WHERE c.squad_id = q.id)))
      AND NOT EXISTS (SELECT 1 FROM sport_reviews w WHERE w.student_id = m.student_id AND w.sport_id = q.sport_id AND w.year = v_year AND w.term = v_term AND w.words IS NOT NULL);
  END IF;
  RETURN jsonb_build_object('due', v_due, 'year', v_year, 'term', v_term);
END;
$$;

-- Who holds a scholarship, or held one, with what the school looks at when it is renewed.
CREATE OR REPLACE FUNCTION public.get_sports_scholarships(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today DATE := sport_today();
  v_year  INT := sport_year(v_today);
BEGIN
  PERFORM sport_check(p_school_id, 'sports.see');
  RETURN jsonb_build_object('year', v_year,
    'sports', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name) ORDER BY lower(p.name)), '[]') FROM sports p WHERE p.school_id = p_school_id AND p.is_active),
    'holders', (
      WITH held AS MATERIALIZED (
        SELECT c.* FROM sport_scholarships c WHERE c.school_id = p_school_id AND c.withdrawn_at IS NULL
      ), averages AS MATERIALIZED (
        SELECT * FROM sport_averages(p_school_id, ARRAY(SELECT DISTINCT h.student_id FROM held h))
      ), registers AS MATERIALIZED (
        SELECT * FROM sport_attended(p_school_id, ARRAY(SELECT DISTINCT h.student_id FROM held h), sport_term_from(v_year, 1), v_today)
      ), medals AS MATERIALIZED (
        SELECT m.student_id, count(*) AS n FROM sport_medals(p_school_id) m WHERE sport_year(m.day) = v_year GROUP BY m.student_id
      )
      SELECT COALESCE(jsonb_agg(jsonb_build_object('id', h.id, 'student_id', s.id, 'adm_no', s.adm_no, 'name', sport_name(s.first_name, s.last_name), 'level_id', s.level_id, 'stream', t.name,
          'at_school', COALESCE(s.status, 'Active') = 'Active', 'sport_id', h.sport_id, 'sport', p.name, 'given_by', h.given_by, 'from_day', h.from_day, 'until_day', h.until_day, 'note', h.note,
          'holds', h.until_day IS NULL OR h.until_day >= v_today,
          'attendance', w.attended,
          'took_part', (SELECT count(DISTINCT f.id) FROM sport_entries e JOIN sport_fixtures f ON f.id = e.fixture_id AND f.cancelled_at IS NULL
                        WHERE e.student_id = s.id AND sport_year(f.day) = v_year AND f.day <= v_today AND COALESCE(e.played, NOT e.is_reserve)),
          'medals', COALESCE(g.n, 0), 'average', a.average)
        ORDER BY lower(sport_name(s.first_name, s.last_name)), s.adm_no, h.from_day), '[]')
      FROM held h JOIN students s ON s.id = h.student_id LEFT JOIN streams t ON t.id = s.stream_id LEFT JOIN sports p ON p.id = h.sport_id
      LEFT JOIN averages a ON a.student_id = s.id LEFT JOIN registers w ON w.student_id = s.id LEFT JOIN medals g ON g.student_id = s.id));
END;
$$;

-- The portfolios that were made: who was given what of which child.
CREATE OR REPLACE FUNCTION public.get_sports_portfolios(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM sport_check(p_school_id, 'sports.edit');
  RETURN (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', o.id, 'student_id', s.id, 'adm_no', s.adm_no, 'name', sport_name(s.first_name, s.last_name), 'level_id', s.level_id, 'stream', t.name,
      'for_whom', o.for_whom, 'agreed_by', o.agreed_by, 'agreed_on', o.agreed_on, 'with_average', o.with_average, 'made_on', sport_day_of(o.created_at),
      'made_by', (SELECT f.full_name FROM staff f WHERE f.auth_user_id = o.created_by AND f.school_id = p_school_id LIMIT 1), 'withdrawn', o.withdrawn_at IS NOT NULL)
      ORDER BY o.created_at DESC, o.id), '[]')
    FROM sport_portfolios o JOIN students s ON s.id = o.student_id LEFT JOIN streams t ON t.id = s.stream_id WHERE o.school_id = p_school_id);
END;
$$;

-- What a portfolio says, as things stand now. Of the body only the height; without health, without the name of a parent, and
-- with a photo only when the parent agreed to photos this year. Null when it was taken back.
CREATE OR REPLACE FUNCTION public.get_sports_portfolio(p_school_id UUID, p_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_one   sport_portfolios;
  v_today DATE := sport_today();
  v_year  INT := sport_year(v_today);
BEGIN
  PERFORM sport_check(p_school_id, 'sports.edit');
  SELECT * INTO v_one FROM sport_portfolios WHERE id = p_id AND school_id = p_school_id AND withdrawn_at IS NULL;
  IF NOT FOUND THEN RETURN NULL; END IF;
  RETURN (
    SELECT jsonb_build_object('id', v_one.id, 'for_whom', v_one.for_whom, 'agreed_on', v_one.agreed_on, 'words', v_one.words, 'year', v_year,
      'name', sport_name(s.first_name, s.last_name), 'gender', sport_gender(s.gender), 'date_of_birth', s.date_of_birth, 'level_id', s.level_id, 'stream', t.name,
      'photo_path', CASE WHEN EXISTS (SELECT 1 FROM sport_consents c WHERE c.school_id = p_school_id AND c.student_id = s.id AND c.year = v_year AND c.may_photo) THEN s.photo_path END,
      'squads', (SELECT COALESCE(jsonb_agg(jsonb_build_object('sport', p.name, 'name', q.name, 'gender', q.gender, 'position', m.position, 'joined_on', m.joined_on, 'left_on', m.left_on)
                   ORDER BY m.left_on DESC NULLS FIRST, m.joined_on DESC, lower(p.name)), '[]')
                 FROM sport_squad_members m JOIN sport_squads q ON q.id = m.squad_id JOIN sports p ON p.id = q.sport_id WHERE m.student_id = s.id AND m.school_id = p_school_id),
      'done', get_sports_athlete_competitions(p_school_id, s.id),
      'tests', (SELECT COALESCE(jsonb_agg(jsonb_build_object('test', x.name, 'unit', x.unit, 'value', x.value, 'day', x.day) ORDER BY x.name), '[]')
                FROM (SELECT DISTINCT ON (r.test_id) y.name, y.unit, r.value, z.day FROM sport_results r JOIN sport_testing_days z ON z.id = r.day_id JOIN sport_tests y ON y.id = r.test_id
                      WHERE r.student_id = s.id AND r.school_id = p_school_id AND r.value IS NOT NULL AND (y.measures <> 'body' OR y.name ILIKE '%height%') ORDER BY r.test_id, z.day DESC, r.entered_at DESC) x),
      'attendance', (SELECT a.attended FROM sport_attended(p_school_id, ARRAY[s.id], sport_term_from(v_year, 1), v_today) a),
      'average', CASE WHEN v_one.with_average THEN (SELECT a.average FROM sport_averages(p_school_id, ARRAY[s.id]) a) END)
    FROM students s LEFT JOIN streams t ON t.id = s.stream_id WHERE s.id = v_one.student_id);
END;
$$;

-- =====================================================================
-- 4. What changes something
-- =====================================================================

-- values: { student_id, sport_id, year, term, and one of: event_id + target, test_id + target, words }
CREATE OR REPLACE FUNCTION public.save_sport_goal(p_school_id UUID, p_id UUID, p_values JSONB)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_old     sport_goals;
  v_student UUID := NULLIF(p_values ->> 'student_id', '')::uuid;
  v_sport   UUID := NULLIF(p_values ->> 'sport_id', '')::uuid;
  v_year    INT := NULLIF(p_values ->> 'year', '')::int;
  v_term    INT := NULLIF(p_values ->> 'term', '')::int;
  v_event   sport_events;
  v_test    sport_tests;
  v_words   TEXT := sport_text(p_values ->> 'words');
  v_text    TEXT := NULLIF(p_values ->> 'target', '');
  v_target  NUMERIC;
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  SELECT * INTO v_old FROM sport_goals WHERE id = p_id FOR UPDATE;
  IF FOUND THEN -- whose it is, and of which term, stays
    IF v_old.school_id <> p_school_id THEN RAISE EXCEPTION 'This goal was not found' USING ERRCODE = '42501'; END IF;
    IF v_old.withdrawn_at IS NOT NULL THEN RAISE EXCEPTION 'This goal was taken out'; END IF;
    v_student := v_old.student_id; v_sport := v_old.sport_id; v_year := v_old.year; v_term := v_old.term;
  END IF;
  PERFORM sport_check_develop(p_school_id, v_student, v_sport);
  PERFORM sport_check_term(v_year, v_term);
  -- This term, or the one after it.
  IF v_year * 3 + v_term - (sport_year(sport_today()) * 3 + sport_term(sport_today())) NOT IN (0, 1) THEN RAISE EXCEPTION 'A goal is for this term or the next one'; END IF;
  IF NULLIF(p_values ->> 'event_id', '') IS NOT NULL THEN
    v_words := NULL;
    SELECT * INTO v_event FROM sport_events WHERE id = (p_values ->> 'event_id')::uuid AND sport_id = v_sport;
    IF NOT FOUND THEN RAISE EXCEPTION 'Choose an event of this sport'; END IF;
    IF v_text IS NULL OR v_text !~ '^[0-9]{1,7}(\.[0-9]{1,3})?$' THEN RAISE EXCEPTION 'Type the result to reach'; END IF;
    v_target := v_text::numeric;
    IF NOT v_target BETWEEN v_event.lowest AND v_event.highest THEN
      RAISE EXCEPTION 'From % to %', sport_mark(v_event.lowest, v_event.measured), sport_mark(v_event.highest, v_event.measured);
    END IF;
  ELSIF NULLIF(p_values ->> 'test_id', '') IS NOT NULL THEN
    v_words := NULL;
    SELECT * INTO v_test FROM sport_tests WHERE id = (p_values ->> 'test_id')::uuid AND school_id = p_school_id AND best IS NOT NULL;
    IF NOT FOUND THEN RAISE EXCEPTION 'Choose a fitness test'; END IF;
    IF v_text IS NULL OR v_text !~ '^-?[0-9]{1,7}(\.[0-9]{1,2})?$' THEN RAISE EXCEPTION 'Type the result to reach'; END IF;
    v_target := v_text::numeric;
    IF v_target < 0 THEN RAISE EXCEPTION 'A goal is 0 or more'; END IF;
    IF NOT v_target BETWEEN v_test.lowest AND v_test.highest THEN
      RAISE EXCEPTION 'From % to %', sport_figure(v_test.lowest, v_test.unit), sport_figure(v_test.highest, v_test.unit);
    END IF;
  ELSE
    IF v_words IS NULL THEN RAISE EXCEPTION 'Say what the goal is'; END IF;
    IF length(v_words) > 160 THEN RAISE EXCEPTION 'Keep the goal to 160 letters'; END IF;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('sport_goals ' || v_student::text || v_sport::text, 0)); -- two people at once do not make four
  IF (SELECT count(*) FROM sport_goals WHERE student_id = v_student AND sport_id = v_sport AND year = v_year AND term = v_term AND withdrawn_at IS NULL AND id <> p_id) >= 3 THEN
    RAISE EXCEPTION 'There are three goals for this term already. Take one out first';
  END IF;
  IF EXISTS (SELECT 1 FROM sport_goals WHERE student_id = v_student AND sport_id = v_sport AND year = v_year AND term = v_term AND withdrawn_at IS NULL AND id <> p_id
             AND (event_id = v_event.id OR test_id = v_test.id OR lower(words) = lower(v_words))) THEN
    RAISE EXCEPTION 'There is a goal for this already in this term';
  END IF;
  INSERT INTO sport_goals (id, school_id, student_id, sport_id, year, term, event_id, test_id, words, target, created_by)
  VALUES (p_id, p_school_id, v_student, v_sport, v_year, v_term, v_event.id, v_test.id, v_words, v_target, auth.uid())
  -- When the words change, what the coach said of the old ones goes.
  ON CONFLICT (id) DO UPDATE SET event_id = EXCLUDED.event_id, test_id = EXCLUDED.test_id, words = EXCLUDED.words, target = EXCLUDED.target,
    outcome = CASE WHEN sport_goals.words = EXCLUDED.words THEN sport_goals.outcome END;
  RETURN p_id;
END;
$$;

-- What the coach says of a goal in words. '' takes it back.
CREATE OR REPLACE FUNCTION public.set_sport_goal_outcome(p_school_id UUID, p_id UUID, p_outcome TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_goal sport_goals;
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  SELECT * INTO v_goal FROM sport_goals WHERE id = p_id AND school_id = p_school_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'This goal was not found' USING ERRCODE = '42501'; END IF;
  PERFORM sport_check_develop(p_school_id, v_goal.student_id, v_goal.sport_id);
  IF v_goal.withdrawn_at IS NOT NULL THEN RAISE EXCEPTION 'This goal was taken out'; END IF;
  IF v_goal.words IS NULL THEN RAISE EXCEPTION 'The results show whether this goal is reached'; END IF;
  IF COALESCE(p_outcome, '') NOT IN ('', 'met', 'partly', 'not_met') THEN RAISE EXCEPTION 'Say how the goal went'; END IF;
  IF sport_term_from(v_goal.year, v_goal.term) > sport_today() THEN RAISE EXCEPTION 'Its term has not begun yet'; END IF;
  UPDATE sport_goals SET outcome = NULLIF(p_outcome, '') WHERE id = p_id AND outcome IS DISTINCT FROM NULLIF(p_outcome, '');
END;
$$;

CREATE OR REPLACE FUNCTION public.withdraw_sport_goal(p_school_id UUID, p_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_goal sport_goals;
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  SELECT * INTO v_goal FROM sport_goals WHERE id = p_id AND school_id = p_school_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'This goal was not found' USING ERRCODE = '42501'; END IF;
  PERFORM sport_check_develop(p_school_id, v_goal.student_id, v_goal.sport_id);
  IF v_goal.withdrawn_at IS NOT NULL THEN RETURN; END IF;
  IF sport_term_to(v_goal.year, v_goal.term) < sport_today() THEN RAISE EXCEPTION 'The term is over, so its goals stay'; END IF;
  UPDATE sport_goals SET withdrawn_at = now(), withdrawn_by = auth.uid() WHERE id = p_id;
END;
$$;

-- What the coach writes in the report of a term. p_was: what stood there when they began, so that
-- two people do not write over each other.
CREATE OR REPLACE FUNCTION public.save_sport_review(p_school_id UUID, p_student_id UUID, p_sport_id UUID, p_year INT, p_term INT, p_words TEXT, p_was TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_words TEXT := NULLIF(btrim(p_words), '');
  v_now   TEXT;
BEGIN
  PERFORM sport_check_develop(p_school_id, p_student_id, p_sport_id);
  PERFORM sport_check_term(p_year, p_term);
  IF length(v_words) > 600 THEN RAISE EXCEPTION 'Keep it to 600 letters'; END IF;
  IF sport_term_from(p_year, p_term) > sport_today() THEN RAISE EXCEPTION 'This term has not begun yet'; END IF;
  IF p_year < sport_year(sport_today()) - 1 THEN RAISE EXCEPTION 'That term is too long ago'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('sport_reviews ' || p_student_id::text || p_sport_id::text, 0));
  SELECT words INTO v_now FROM sport_reviews WHERE student_id = p_student_id AND sport_id = p_sport_id AND year = p_year AND term = p_term;
  IF v_now IS NOT DISTINCT FROM v_words THEN RETURN; END IF; -- also when the answer was lost on the way
  IF v_now IS DISTINCT FROM NULLIF(btrim(p_was), '') THEN RAISE EXCEPTION 'Someone else changed it in the meantime. Close this and look again'; END IF;
  INSERT INTO sport_reviews (school_id, student_id, sport_id, year, term, words, written_by) VALUES (p_school_id, p_student_id, p_sport_id, p_year, p_term, v_words, auth.uid())
  ON CONFLICT (student_id, sport_id, year, term) DO UPDATE SET words = EXCLUDED.words, written_at = now(), written_by = EXCLUDED.written_by;
END;
$$;

-- values: { student_id, sport_id, given_by, from_day, until_day, note }
CREATE OR REPLACE FUNCTION public.save_sport_scholarship(p_school_id UUID, p_id UUID, p_values JSONB)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_old     sport_scholarships;
  v_student UUID := NULLIF(p_values ->> 'student_id', '')::uuid;
  v_sport   UUID := NULLIF(p_values ->> 'sport_id', '')::uuid;
  v_by      TEXT := sport_text(p_values ->> 'given_by');
  v_note    TEXT := sport_text(p_values ->> 'note');
  v_from    DATE := NULLIF(p_values ->> 'from_day', '')::date;
  v_until   DATE := NULLIF(p_values ->> 'until_day', '')::date;
BEGIN
  PERFORM sport_check(p_school_id, 'sports.edit');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  SELECT * INTO v_old FROM sport_scholarships WHERE id = p_id FOR UPDATE;
  IF FOUND THEN
    IF v_old.school_id <> p_school_id THEN RAISE EXCEPTION 'This scholarship was not found' USING ERRCODE = '42501'; END IF;
    IF v_old.withdrawn_at IS NOT NULL THEN RAISE EXCEPTION 'This scholarship was taken back'; END IF;
    v_student := v_old.student_id; -- whose it is stays
  END IF;
  IF v_student IS NULL OR NOT EXISTS (SELECT 1 FROM students WHERE id = v_student AND school_id = p_school_id) THEN RAISE EXCEPTION 'Choose the learner'; END IF;
  IF v_sport IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sports WHERE id = v_sport AND school_id = p_school_id) THEN RAISE EXCEPTION 'Choose a sport'; END IF;
  IF v_by IS NULL THEN RAISE EXCEPTION 'Say who gives it'; END IF;
  IF length(v_by) > 120 THEN RAISE EXCEPTION 'Keep the name to 120 letters'; END IF;
  IF length(v_note) > 200 THEN RAISE EXCEPTION 'Keep the note to 200 letters'; END IF;
  IF v_from IS NULL OR v_from NOT BETWEEN DATE '2000-01-01' AND sport_today() + 370 THEN RAISE EXCEPTION 'Look at the first day again'; END IF;
  IF v_until < v_from THEN RAISE EXCEPTION 'It ends before it begins'; END IF;
  IF v_until > v_from + 3700 THEN RAISE EXCEPTION 'Look at the last day again'; END IF;
  INSERT INTO sport_scholarships (id, school_id, student_id, sport_id, given_by, from_day, until_day, note, created_by)
  VALUES (p_id, p_school_id, v_student, v_sport, v_by, v_from, v_until, v_note, auth.uid())
  ON CONFLICT (id) DO UPDATE SET sport_id = EXCLUDED.sport_id, given_by = EXCLUDED.given_by, from_day = EXCLUDED.from_day, until_day = EXCLUDED.until_day, note = EXCLUDED.note;
  RETURN p_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.withdraw_sport_scholarship(p_school_id UUID, p_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM sport_check(p_school_id, 'sports.edit');
  IF NOT EXISTS (SELECT 1 FROM sport_scholarships WHERE id = p_id AND school_id = p_school_id) THEN RAISE EXCEPTION 'This scholarship was not found' USING ERRCODE = '42501'; END IF;
  UPDATE sport_scholarships SET withdrawn_at = now(), withdrawn_by = auth.uid() WHERE id = p_id AND withdrawn_at IS NULL;
END;
$$;

-- values: { student_id, for_whom, agreed_by, agreed_on, words, with_average }. It is not changed
-- afterwards: what was given to someone stays as it was agreed.
CREATE OR REPLACE FUNCTION public.save_sport_portfolio(p_school_id UUID, p_id UUID, p_values JSONB)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_student UUID := NULLIF(p_values ->> 'student_id', '')::uuid;
  v_whom    TEXT := sport_text(p_values ->> 'for_whom');
  v_by      TEXT := sport_text(p_values ->> 'agreed_by');
  v_on      DATE := NULLIF(p_values ->> 'agreed_on', '')::date;
  v_words   TEXT := NULLIF(btrim(p_values ->> 'words'), '');
BEGIN
  PERFORM sport_check(p_school_id, 'sports.edit');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  IF EXISTS (SELECT 1 FROM sport_portfolios WHERE id = p_id) THEN -- the answer was lost on the way
    IF NOT EXISTS (SELECT 1 FROM sport_portfolios WHERE id = p_id AND school_id = p_school_id) THEN RAISE EXCEPTION 'This portfolio was not found' USING ERRCODE = '42501'; END IF;
    RETURN p_id;
  END IF;
  IF v_student IS NULL OR NOT EXISTS (SELECT 1 FROM students WHERE id = v_student AND school_id = p_school_id) THEN RAISE EXCEPTION 'Choose the athlete'; END IF;
  IF NOT EXISTS (SELECT 1 FROM sport_squad_members WHERE student_id = v_student AND school_id = p_school_id) THEN RAISE EXCEPTION 'This learner has never been in a squad'; END IF;
  IF v_whom IS NULL THEN RAISE EXCEPTION 'Say who it is for'; END IF;
  IF v_by IS NULL THEN RAISE EXCEPTION 'Type the name of the parent or guardian who agreed'; END IF;
  IF length(v_whom) > 120 OR length(v_by) > 120 THEN RAISE EXCEPTION 'Keep each name to 120 letters'; END IF;
  IF v_on IS NULL OR v_on NOT BETWEEN sport_today() - 365 AND sport_today() THEN RAISE EXCEPTION 'Give the day on which they agreed, within the last year'; END IF;
  IF length(v_words) > 1000 THEN RAISE EXCEPTION 'Keep it to 1,000 letters'; END IF;
  INSERT INTO sport_portfolios (id, school_id, student_id, for_whom, agreed_by, agreed_on, words, with_average, created_by)
  VALUES (p_id, p_school_id, v_student, v_whom, v_by, v_on, v_words, COALESCE((p_values ->> 'with_average')::boolean, false), auth.uid());
  RETURN p_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.withdraw_sport_portfolio(p_school_id UUID, p_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM sport_check(p_school_id, 'sports.edit');
  IF NOT EXISTS (SELECT 1 FROM sport_portfolios WHERE id = p_id AND school_id = p_school_id) THEN RAISE EXCEPTION 'This portfolio was not found' USING ERRCODE = '42501'; END IF;
  UPDATE sport_portfolios SET withdrawn_at = now(), withdrawn_by = auth.uid() WHERE id = p_id AND withdrawn_at IS NULL;
END;
$$;

-- =====================================================================
-- 5. The audit log
-- =====================================================================

CREATE OR REPLACE FUNCTION public.sport_development_audit_row()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_old  JSONB := CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END;
  v_new  JSONB := CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END;
  v_row  JSONB := COALESCE(v_new, v_old);
  v_drop TEXT[] := '{sport_id,created_by,created_at,withdrawn_by,written_by,written_at}';
BEGIN
  IF v_old IS NOT DISTINCT FROM v_new OR NOT EXISTS (SELECT 1 FROM school_registrations WHERE id = (v_row ->> 'school_id')::uuid) THEN RETURN NULL; END IF;
  IF TG_TABLE_NAME <> 'sport_portfolios' THEN
    v_old := v_old || jsonb_build_object('sport', (SELECT name FROM sports WHERE id = (v_old ->> 'sport_id')::uuid));
    v_new := v_new || jsonb_build_object('sport', (SELECT name FROM sports WHERE id = (v_new ->> 'sport_id')::uuid));
  END IF;
  IF TG_TABLE_NAME = 'sport_goals' THEN
    v_old := v_old || jsonb_build_object('goal', CASE WHEN v_old IS NOT NULL THEN sport_goal_words(OLD) END);
    v_new := v_new || jsonb_build_object('goal', CASE WHEN v_new IS NOT NULL THEN sport_goal_words(NEW) END);
    v_drop := v_drop || '{event_id,test_id,words,target}'::text[];
  END IF;
  INSERT INTO fee_audit_logs (school_id, actor_id, action, entity, entity_id, before, after)
  VALUES ((v_row ->> 'school_id')::uuid, auth.uid(), lower(TG_OP), TG_TABLE_NAME, (v_row ->> 'id')::uuid, v_old - v_drop, v_new - v_drop);
  RETURN NULL;
END;
$$;

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['sport_goals', 'sport_reviews', 'sport_scholarships', 'sport_portfolios'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', t || '_audit', t);
    EXECUTE format('CREATE TRIGGER %I AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.sport_development_audit_row()', t || '_audit', t);
  END LOOP;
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
