-- Takes back 20270108100000_modules_per_person.sql: roles alone decide again what someone can
-- open.
--
-- Not a migration. Run it by hand in the SQL editor, after
-- supabase/undo/20270109100000_registers_closed.sql and with the older version of the app:
-- the new version needs learner_cards and staff_cards.
--
-- What is lost: what was chosen for one person. It is still in the audit log. LOOK AT IT FIRST:
-- someone who was given less than their role gets the whole role back.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'students' AND policyname = 'students_read' AND qual NOT LIKE '%finance.see%') THEN
    RAISE EXCEPTION 'Run supabase/undo/20270109100000_registers_closed.sql first';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.my_abilities()
RETURNS TABLE (school_id UUID, ability TEXT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
ROWS 15
AS $$
  WITH job AS (
    -- Whoever registered the school runs it.
    SELECT s.id AS school, s.departments, 'admin'::text AS role
    FROM school_registrations s
    WHERE s.user_id = auth.uid() OR lower(s.email) = lower(auth.jwt() ->> 'email')
    UNION
    SELECT s.id, s.departments, r.role
    FROM staff st
    JOIN school_registrations s ON s.id = st.school_id
    CROSS JOIN LATERAL unnest(st.app_roles) AS r(role)
    WHERE st.auth_user_id = auth.uid()
  )
  SELECT DISTINCT job.school, given.ability
  FROM job
  JOIN access_levels l ON l.department IN ('people', 'settings') OR l.department = ANY (job.departments)
  CROSS JOIN LATERAL unnest(l.abilities) AS given(ability)
  WHERE job.role = 'admin'
     OR l.level = (
          SELECT r.level FROM role_levels r
          WHERE r.role = job.role AND r.department = l.department AND (r.school_id = job.school OR r.school_id IS NULL)
          ORDER BY r.school_id NULLS LAST -- what the school chose itself comes first
          LIMIT 1
        )
  UNION
  -- Anyone with a role is part of the school: its name, streams, subjects and exams.
  SELECT job.school, 'member' FROM job
$$;

CREATE OR REPLACE FUNCTION public.get_my_access()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_school school_registrations;
  v_person staff;
  v_owner  BOOLEAN;
BEGIN
  IF auth.uid() IS NULL THEN RETURN NULL; END IF;

  SELECT * INTO v_school FROM school_registrations s
  WHERE s.user_id = auth.uid() OR lower(s.email) = lower(auth.jwt() ->> 'email')
  ORDER BY (s.user_id = auth.uid()) DESC NULLS LAST, s.created_at LIMIT 1;
  v_owner := FOUND;

  SELECT * INTO v_person FROM staff st
  WHERE st.auth_user_id = auth.uid() AND (NOT v_owner OR st.school_id = v_school.id) LIMIT 1;
  IF NOT v_owner THEN
    SELECT * INTO v_school FROM school_registrations s WHERE s.id = v_person.school_id;
    IF NOT FOUND THEN RETURN NULL; END IF;
    -- Their sign-in was taken away.
    IF v_person.app_roles = '{}' THEN
      RETURN jsonb_build_object('school', jsonb_build_object('id', v_school.id, 'school_name', v_school.school_name), 'roles', '[]'::jsonb, 'abilities', '[]'::jsonb);
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'school',    to_jsonb(v_school),
    'person',    CASE WHEN v_person.id IS NOT NULL THEN jsonb_build_object('id', v_person.id, 'full_name', v_person.full_name, 'email', v_person.email) END,
    'roles',     to_jsonb(CASE WHEN v_owner THEN ARRAY['admin'] ELSE v_person.app_roles END),
    'abilities', COALESCE((SELECT jsonb_agg(a.ability ORDER BY a.ability) FROM public.my_abilities() a WHERE a.school_id = v_school.id), '[]'::jsonb),
    'classes',   COALESCE((SELECT jsonb_agg(jsonb_build_object('level_id', c.level_id, 'stream_id', c.stream_id, 'subject_id', c.subject_id)
                                            ORDER BY c.level_id, c.subject_id, c.stream_id)
                           FROM public.my_classes() c WHERE c.school_id = v_school.id), '[]'::jsonb)
  );
END;
$$;

DROP FUNCTION IF EXISTS public.set_person_access(UUID, UUID, TEXT[], JSONB);
DROP FUNCTION IF EXISTS public.get_library_borrowers(UUID, BOOLEAN);
DROP VIEW IF EXISTS public.learner_cards, public.staff_cards;
DROP TABLE IF EXISTS public.staff_levels;
DROP FUNCTION IF EXISTS public.log_person_level();

NOTIFY pgrst, 'reload schema';
