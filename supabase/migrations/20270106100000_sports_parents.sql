-- Sports, step 6: what parents see of it in the parent portal.
--
--   sport_settings.for_parents  whether the school shows Sports there. Off until the school
--                               switches it on, in Sports settings
--   sport_for_parent()          what the portal shows of one child. Only the server function
--                               parent-portal may call it, once the parent gave the right details
--
-- A parent signs in with a phone number and an admission number. That is not much, so there is
-- nothing here about health, not even that a child is not fit; no comparison with other children;
-- not who signed the consent form, nor the note on it; and for a match away from school not where
-- it is, so that nobody learns from it where a child will be.
--
-- Safe to run again. Run it after 20270105100000. The server function also works before this has
-- run: then the portal shows no Sports.

ALTER TABLE public.sport_settings ADD COLUMN IF NOT EXISTS for_parents BOOLEAN NOT NULL DEFAULT false;

-- Its name begins with sport_ and has to stay so: the end of each Sports migration opens every
-- other name to whoever is signed in.
-- Null: Sports is off, is not shown to parents, or the child never took part.
CREATE OR REPLACE FUNCTION public.sport_for_parent(p_school_id UUID, p_student_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today  DATE := sport_today();
  v_year   INT := sport_year(v_today);
  v_term   INT := sport_term(v_today);
  v_squads UUID[];
BEGIN
  IF NOT EXISTS (SELECT 1 FROM school_registrations r JOIN sport_settings t ON t.school_id = r.id AND t.for_parents
                 WHERE r.id = p_school_id AND 'sports' = ANY (r.departments))
     OR NOT EXISTS (SELECT 1 FROM students WHERE id = p_student_id AND school_id = p_school_id)
     OR NOT EXISTS (SELECT 1 FROM sport_squad_members WHERE student_id = p_student_id AND school_id = p_school_id) THEN
    RETURN NULL;
  END IF;
  v_squads := ARRAY(SELECT m.squad_id FROM sport_squad_members m JOIN sport_squads q ON q.id = m.squad_id AND q.is_active
                    WHERE m.student_id = p_student_id AND m.school_id = p_school_id AND m.left_on IS NULL);
  RETURN jsonb_build_object('year', v_year, 'term', v_term,
    'squads', sport_squads_of(p_student_id, v_squads),
    -- What was agreed to for this year. Null: no form yet.
    'consent', (SELECT jsonb_build_object('may_play', c.may_play, 'may_travel', c.may_travel, 'may_photo', c.may_photo, 'given_on', c.given_on)
                FROM sport_consents c WHERE c.school_id = p_school_id AND c.student_id = p_student_id AND c.year = v_year),
    -- The matches and meets that they are picked for. While they are not fit these are left out, and nothing says so.
    'fixtures', (SELECT COALESCE(jsonb_agg(x.line ORDER BY x.day, x.starts NULLS FIRST), '[]') FROM (
        SELECT f.day, f.starts, jsonb_build_object('id', f.id, 'day', f.day, 'starts', to_char(f.starts, 'HH24:MI'), 'minutes', f.minutes, 'is_away', f.is_away, 'sport', p.name,
            'title', sport_fixture_title(f.stage, f.name, f.opponent), 'is_reserve', bool_and(e.is_reserve),
            'events', COALESCE(jsonb_agg(v.name ORDER BY v.sort_order, lower(v.name)) FILTER (WHERE v.id IS NOT NULL), '[]')) AS line
        FROM sport_entries e JOIN sport_fixtures f ON f.id = e.fixture_id AND f.cancelled_at IS NULL JOIN sports p ON p.id = f.sport_id
        LEFT JOIN sport_events v ON v.id = e.event_id
        WHERE e.school_id = p_school_id AND e.student_id = p_student_id AND f.day BETWEEN v_today AND v_today + 60
          AND NOT sport_has_results(f.id) AND sport_out_on(p_school_id, p_student_id, f.day) = '[]'::jsonb
        GROUP BY f.id, p.name) AS x),
    -- Training of their squads in the next two weeks.
    'sessions', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', s.id, 'day', s.day, 'starts', to_char(s.starts, 'HH24:MI'), 'minutes', s.minutes, 'squad_id', s.squad_id)
                    ORDER BY s.day, s.starts), '[]')
                 FROM sport_sessions s WHERE s.squad_id = ANY (v_squads) AND s.cancelled_at IS NULL AND s.day BETWEEN v_today AND v_today + 13),
    -- This term, and the terms before it in which they took part: four at most.
    'terms', (SELECT COALESCE(jsonb_agg(sport_term_report(p_school_id, p_student_id, t.year, t.term) ORDER BY t.n), '[]') FROM (
        SELECT a.n, a.at / 3 AS year, a.at % 3 + 1 AS term FROM (SELECT n, v_year * 3 + v_term - 1 - n AS at FROM generate_series(0, 5) AS n) a
        WHERE a.n = 0
          OR EXISTS (SELECT 1 FROM sport_squad_members m WHERE m.student_id = p_student_id AND m.school_id = p_school_id
                     AND m.joined_on <= sport_term_to(a.at / 3, a.at % 3 + 1) AND (m.left_on IS NULL OR m.left_on >= sport_term_from(a.at / 3, a.at % 3 + 1)))
          OR EXISTS (SELECT 1 FROM sport_entries e JOIN sport_fixtures f ON f.id = e.fixture_id AND f.cancelled_at IS NULL
                     WHERE e.student_id = p_student_id AND e.school_id = p_school_id AND sport_year(f.day) = a.at / 3 AND f.term = a.at % 3 + 1 AND f.day <= v_today)
        ORDER BY a.n LIMIT 4) t),
    -- The best that they ever did in each event.
    'bests', (SELECT COALESCE(jsonb_agg(jsonb_build_object('event_id', v.id, 'event', v.name, 'sport', p.name, 'measured', v.measured, 'best', b.value, 'day', b.day)
                 ORDER BY lower(p.name), v.sort_order, lower(v.name)), '[]')
              FROM (SELECT DISTINCT ON (m.event_id) m.event_id, m.value, m.day FROM sport_event_marks(p_school_id) m WHERE m.student_id = p_student_id ORDER BY m.event_id, m.score DESC, m.day) b
              JOIN sport_events v ON v.id = b.event_id JOIN sports p ON p.id = v.sport_id));
END;
$$;

-- Whether parents see it, for the settings.
CREATE OR REPLACE FUNCTION public.get_sports_for_parents(p_school_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  RETURN COALESCE((SELECT for_parents FROM sport_settings WHERE school_id = p_school_id), false);
END;
$$;

CREATE OR REPLACE FUNCTION public.save_sports_for_parents(p_school_id UUID, p_on BOOLEAN)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM sport_check(p_school_id, 'sports.setup');
  IF p_on IS NULL THEN RAISE EXCEPTION 'Say yes or no'; END IF;
  INSERT INTO sport_settings (school_id, for_parents) VALUES (p_school_id, p_on)
  ON CONFLICT (school_id) DO UPDATE SET for_parents = EXCLUDED.for_parents;
END;
$$;

REVOKE ALL ON FUNCTION public.sport_for_parent(UUID, UUID), public.get_sports_for_parents(UUID), public.save_sports_for_parents(UUID, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sport_for_parent(UUID, UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.get_sports_for_parents(UUID), public.save_sports_for_parents(UUID, BOOLEAN) TO authenticated;

NOTIFY pgrst, 'reload schema';
