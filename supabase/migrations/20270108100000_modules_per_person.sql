-- Modules for each person, and short lists of learners and staff for each module.
--
-- Until now a role alone decided what someone can open. From here on an administrator can
-- also choose it for one person: a librarian who may look at Finance, or a teacher without
-- the talent list. What is not chosen for the person still follows from their roles.
--
-- People is the register that every module draws from. But a bursar needs a name, a class
-- and a phone number, not a birth certificate. learner_cards and staff_cards give each module
-- only what it needs. The next migration, 20270109100000, then closes the register itself for
-- whoever does not have People.
--
-- This one only adds. Nobody can do more or less after it than before, and administrators
-- always have everything.
--
-- ORDER. Run it before the new version of the app is released: the version of today goes on
-- working with it. Run 20270109100000 only after the release.
--
-- Safe to run again. After running 20261225130000 again, run this one again too.
-- To take it back: supabase/undo/20270108100000_modules_per_person.sql.

-- =====================================================================
-- 1. What an administrator chose for one person
-- =====================================================================
-- A row stands in place of what their roles give in that module. No row: as their roles
-- say. Settings is not in here: that is for administrators only.

CREATE TABLE IF NOT EXISTS public.staff_levels (
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  staff_id   UUID NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  department TEXT NOT NULL CHECK (department <> 'settings'),
  level      TEXT NOT NULL,
  PRIMARY KEY (staff_id, department),
  FOREIGN KEY (department, level) REFERENCES public.access_levels(department, level)
);
CREATE INDEX IF NOT EXISTS staff_levels_school ON public.staff_levels (school_id);

ALTER TABLE public.staff_levels ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.staff_levels FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.staff_levels TO authenticated;
DROP POLICY IF EXISTS staff_levels_read ON public.staff_levels;
CREATE POLICY staff_levels_read ON public.staff_levels FOR SELECT TO authenticated
  USING (school_id IN (SELECT public.my_schools('settings')));
-- It has no rule for writing: only set_person_access() changes it.

-- =====================================================================
-- 2. What the person who asks may do
-- =====================================================================
-- As in 20261225130000, with one more place to look: the person's own level comes first.
-- They still need a role. Without one, a sign-in opens nothing.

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
    SELECT s.id AS school, s.departments, 'admin'::text AS role, NULL::uuid AS person
    FROM school_registrations s
    WHERE s.user_id = auth.uid() OR lower(s.email) = lower(auth.jwt() ->> 'email')
    UNION
    SELECT s.id, s.departments, r.role, st.id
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
     OR l.level = COALESCE(
          (SELECT o.level FROM staff_levels o WHERE o.staff_id = job.person AND o.school_id = job.school AND o.department = l.department),
          (
            SELECT r.level FROM role_levels r
            WHERE r.role = job.role AND r.department = l.department AND (r.school_id = job.school OR r.school_id IS NULL)
            ORDER BY r.school_id NULLS LAST -- what the school chose itself comes first
            LIMIT 1
          )
        )
  UNION
  -- Anyone with a role is part of the school: its name, streams and subjects.
  SELECT job.school, 'member' FROM job
$$;
REVOKE ALL ON FUNCTION public.my_abilities() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_abilities() TO authenticated;

-- =====================================================================
-- 3. Choosing it
-- =====================================================================

-- The roles of a person and their own levels, together or not at all.
--   p_roles   their roles from now on. NULL: they stay as they are
--   p_levels  { "library": "full", "finance": "none" }: every module where they differ from
--             their roles. A module that is not in it goes by the roles again
CREATE OR REPLACE FUNCTION public.set_person_access(p_school_id UUID, p_staff_id UUID, p_roles TEXT[], p_levels JSONB)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_person staff;
  v_levels JSONB := COALESCE(p_levels, '{}');
  x        RECORD;
BEGIN
  IF NOT public.is_school_admin(p_school_id) THEN
    RAISE EXCEPTION 'Only an administrator can change what someone may do' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v_person FROM staff WHERE id = p_staff_id AND school_id = p_school_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'This person is not on the staff list any more'; END IF;
  IF v_person.auth_user_id = auth.uid() THEN
    RAISE EXCEPTION 'You cannot change your own roles. Another administrator can' USING ERRCODE = '42501';
  END IF;
  IF jsonb_typeof(v_levels) <> 'object' THEN RAISE EXCEPTION 'The levels are not a list of modules'; END IF;
  FOR x IN SELECT key AS department, value AS level FROM jsonb_each_text(v_levels) LOOP
    IF x.department = 'settings' OR NOT EXISTS (SELECT 1 FROM access_levels l WHERE l.department = x.department AND l.level = x.level) THEN
      RAISE EXCEPTION 'This cannot be chosen: %, %', x.department, x.level;
    END IF;
  END LOOP;

  -- The trigger staff_access looks after the roles.
  IF p_roles IS NOT NULL THEN
    UPDATE staff SET app_roles = p_roles WHERE id = p_staff_id AND app_roles IS DISTINCT FROM p_roles;
  END IF;
  -- An administrator always has everything.
  IF 'admin' = ANY (COALESCE(p_roles, v_person.app_roles)) THEN v_levels := '{}'; END IF;

  DELETE FROM staff_levels WHERE staff_id = p_staff_id AND NOT v_levels ? department;
  INSERT INTO staff_levels AS o (school_id, staff_id, department, level)
  SELECT p_school_id, p_staff_id, e.key, e.value FROM jsonb_each_text(v_levels) e
  ON CONFLICT (staff_id, department) DO UPDATE SET level = EXCLUDED.level, school_id = EXCLUDED.school_id
    WHERE (o.level, o.school_id) IS DISTINCT FROM (EXCLUDED.level, EXCLUDED.school_id);
END;
$$;
REVOKE ALL ON FUNCTION public.set_person_access(UUID, UUID, TEXT[], JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_person_access(UUID, UUID, TEXT[], JSONB) TO authenticated;

-- Who changed that, and when: in the audit log.
CREATE OR REPLACE FUNCTION public.log_person_level()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row  staff_levels := CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  v_name TEXT := (SELECT full_name FROM staff WHERE id = v_row.staff_id);
BEGIN
  -- Someone who was taken off the staff list, or a whole school: nothing is chosen there.
  IF NOT EXISTS (SELECT 1 FROM staff WHERE id = v_row.staff_id) OR NOT EXISTS (SELECT 1 FROM school_registrations WHERE id = v_row.school_id) THEN RETURN NULL; END IF;
  INSERT INTO fee_audit_logs (school_id, actor_id, action, entity, entity_id, before, after)
  VALUES (
    v_row.school_id, auth.uid(), lower(TG_OP), 'staff_levels', v_row.staff_id,
    CASE WHEN TG_OP <> 'INSERT' THEN jsonb_build_object('full_name', v_name, 'department', OLD.department, 'level', OLD.level) END,
    CASE WHEN TG_OP <> 'DELETE' THEN jsonb_build_object('full_name', v_name, 'department', NEW.department, 'level', NEW.level) END
  );
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.log_person_level() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS staff_levels_log ON public.staff_levels;
CREATE TRIGGER staff_levels_log AFTER INSERT OR UPDATE OR DELETE ON public.staff_levels
  FOR EACH ROW EXECUTE FUNCTION public.log_person_level();

-- =====================================================================
-- 4. Learners and staff, as each module needs them
-- =====================================================================
-- These look at the tables with the rights of the database itself, so what stands after
-- WHERE is all that keeps people out. Nobody can write through them.

-- A learner for the lists of Academics and Finance. The rows are those that people get
-- from the table today. Never in it: birth certificate, UPI number, date of birth,
-- nationality and special needs. Those are in People.
-- NULL stands for what someone's own modules do not need.
CREATE OR REPLACE VIEW public.learner_cards WITH (security_barrier = true) AS
SELECT
  s.id, s.school_id, s.adm_no, s.first_name, s.last_name, s.level_id, s.stream_id, s.dorm_id, s.boarding_status, s.status, s.photo_path, s.created_at,
  -- For results: how girls and boys do, and how far a class has come since primary school.
  CASE WHEN s.school_id IN (SELECT public.my_schools('academics.see', 'people.see')) OR s.id IN (SELECT public.learners_in_my_classes()) THEN s.gender END AS gender,
  CASE WHEN s.school_id IN (SELECT public.my_schools('academics.see', 'people.see')) OR s.id IN (SELECT public.learners_in_my_classes()) THEN s.kcpe_score END AS kcpe_score,
  -- For fees: what they are charged, and whom to ask for it.
  CASE WHEN s.school_id IN (SELECT public.my_schools('finance.see', 'people.see')) THEN s.fee_category_id END AS fee_category_id,
  CASE WHEN s.school_id IN (SELECT public.my_schools('finance.see', 'people.see')) THEN s.parent_name END AS parent_name,
  CASE WHEN s.school_id IN (SELECT public.my_schools('finance.see', 'people.see')) THEN s.parent_phone END AS parent_phone
FROM public.students s
WHERE s.school_id IN (SELECT public.my_schools('people.see', 'academics.see', 'finance.see'))
   OR s.id IN (SELECT public.learners_in_my_classes());

-- Someone of the staff: who recorded a payment, who can be given a class, who is paid. Never
-- in it: phone number, email address and TSC number. A teacher gets nobody from it; the names
-- on their report cards come from get_class_staff().
CREATE OR REPLACE VIEW public.staff_cards WITH (security_barrier = true) AS
SELECT
  f.id, f.school_id, f.full_name, f.role, f.auth_user_id,
  CASE WHEN f.school_id IN (SELECT public.my_schools('academics.setup', 'people.see')) THEN f.type END AS type,
  CASE WHEN f.school_id IN (SELECT public.my_schools('academics.setup', 'people.see')) THEN f.subjects END AS subjects,
  CASE WHEN f.school_id IN (SELECT public.my_schools('academics.setup', 'people.see', 'finance.payroll', 'finance.audit')) THEN f.app_roles END AS app_roles
FROM public.staff f
WHERE f.school_id IN (SELECT public.my_schools('people.see', 'academics.setup', 'finance.see'));

REVOKE ALL ON public.learner_cards, public.staff_cards FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.learner_cards, public.staff_cards TO authenticated;

-- Everyone who can borrow from the Library: a name, a class or a job, and their loans.
--   p_staff  false: the learners. true: the staff
-- [{ id, name, adm_no, level_id, stream_id, stream, job, out, late, next, lent }]
--   out   how many books they have now. late: how many of those should be back
--   next  the first day that something has to be back. lent: how many they ever had
CREATE OR REPLACE FUNCTION public.get_library_borrowers(p_school_id UUID, p_staff BOOLEAN DEFAULT false)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM library_check(p_school_id, 'library.see');
  RETURN COALESCE((
    WITH has AS MATERIALIZED (
      SELECT COALESCE(o.student_id, o.staff_id) AS reader, count(*) FILTER (WHERE o.ended_on IS NULL) AS out, count(*) FILTER (WHERE o.ended_on IS NULL AND o.due_on < library_today()) AS late,
             min(o.due_on) FILTER (WHERE o.ended_on IS NULL) AS next, count(*) AS lent
      FROM library_loans o WHERE o.school_id = p_school_id AND o.is_staff = COALESCE(p_staff, false) GROUP BY 1
    ), readers AS (
      SELECT s.id, library_reader_name(s.first_name, s.last_name) AS name, s.adm_no, s.level_id, s.stream_id, m.name AS stream, NULL::text AS job
      FROM students s LEFT JOIN streams m ON m.id = s.stream_id WHERE s.school_id = p_school_id AND NOT COALESCE(p_staff, false)
      UNION ALL
      SELECT f.id, library_staff_name(f.full_name), NULL, NULL, NULL, NULL, library_text(f.role)
      FROM staff f WHERE f.school_id = p_school_id AND p_staff
    )
    SELECT jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'adm_no', r.adm_no, 'level_id', r.level_id, 'stream_id', r.stream_id, 'stream', r.stream, 'job', r.job,
        'out', COALESCE(h.out, 0), 'late', COALESCE(h.late, 0), 'next', h.next, 'lent', COALESCE(h.lent, 0))
      ORDER BY library_level_place(r.level_id), r.level_id, r.stream NULLS LAST, lower(r.name), r.id)
    FROM readers r LEFT JOIN has h ON h.reader = r.id
  ), '[]');
END;
$$;
REVOKE ALL ON FUNCTION public.get_library_borrowers(UUID, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_library_borrowers(UUID, BOOLEAN) TO authenticated;

-- =====================================================================
-- 5. For the app, when someone signs in
-- =====================================================================
-- As in 20261225130000. The details of the registration, such as what the school pays for
-- the app and whose account it is, now go to administrators only.

CREATE OR REPLACE FUNCTION public.get_my_access()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_school    school_registrations;
  v_person    staff;
  v_owner     BOOLEAN;
  v_abilities TEXT[];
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

  v_abilities := ARRAY(SELECT a.ability FROM public.my_abilities() a WHERE a.school_id = v_school.id ORDER BY a.ability);
  RETURN jsonb_build_object(
    -- The address, phone number and email of the school are printed on what it gives out.
    'school',    CASE WHEN 'settings' = ANY (v_abilities) THEN to_jsonb(v_school) ELSE jsonb_build_object(
                   'id', v_school.id, 'school_name', v_school.school_name, 'school_type', v_school.school_type, 'departments', v_school.departments, 'plan', v_school.plan,
                   'school_code', v_school.school_code, 'county', v_school.county, 'sub_county', v_school.sub_county, 'address', v_school.address, 'phone', v_school.phone, 'email', v_school.email) END,
    'person',    CASE WHEN v_person.id IS NOT NULL THEN jsonb_build_object('id', v_person.id, 'full_name', v_person.full_name, 'email', v_person.email) END,
    'roles',     to_jsonb(CASE WHEN v_owner THEN ARRAY['admin'] ELSE v_person.app_roles END),
    'abilities', to_jsonb(v_abilities),
    'classes',   COALESCE((SELECT jsonb_agg(jsonb_build_object('level_id', c.level_id, 'stream_id', c.stream_id, 'subject_id', c.subject_id)
                                            ORDER BY c.level_id, c.subject_id, c.stream_id)
                           FROM public.my_classes() c WHERE c.school_id = v_school.id), '[]'::jsonb)
  );
END;
$$;
REVOKE ALL ON FUNCTION public.get_my_access() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_access() TO authenticated;

NOTIFY pgrst, 'reload schema';
