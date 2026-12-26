-- Roles and departments: who may do what.
--
-- Until now a person had one job, and a school had one admin. From here on
--   - a person can hold several roles, and gets what each of them gives;
--   - a role gives a level in each department: nothing, look, work in it, or full
--     control. A school can change that for itself;
--   - a school can have more than one administrator;
--   - a school switches departments on and off. What is off is closed for everyone;
--   - a class teacher sees all the marks of their class, not only their own subjects.
--
-- Everything is worked out in one place, my_abilities(), once for each request. Before,
-- the database asked "is this the admin of the school?" again for every single row.
--
-- It also takes away what nobody needs: changing payments, invoices and other money
-- records past the app, registers of other classes, and rows that point at a learner or
-- a person of another school.
--
-- ORDER. Run 20261225100000, 20261225110000 and 20261225120000 first. The version of the
-- app that is live today goes on working with this, so it can run before the new version
-- is released. The new version needs it.
--
-- Safe to run again. After running an older migration again, run this one again too.
-- To take it back: supabase/undo/20261225130000_roles_and_departments.sql.

-- =====================================================================
-- 0. Keep what is there now, so that it can be put back
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.access_before_roles (
  kind       TEXT NOT NULL,          -- 'rule', 'photo rule' or 'function'
  name       TEXT NOT NULL,
  definition TEXT NOT NULL,          -- the command that makes it again
  saved_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.access_before_roles ENABLE ROW LEVEL SECURITY; -- without rules: nobody
REVOKE ALL ON public.access_before_roles FROM anon, authenticated;

INSERT INTO public.access_before_roles (kind, name, definition)
SELECT x.kind, x.name, x.definition
FROM (
  SELECT CASE schemaname WHEN 'storage' THEN 'photo rule' ELSE 'rule' END AS kind,
         tablename || ': ' || policyname AS name,
         format('CREATE POLICY %I ON %I.%I AS %s FOR %s TO %s%s%s', policyname, schemaname, tablename, permissive, cmd,
           (SELECT string_agg(CASE r WHEN 'public' THEN 'PUBLIC' ELSE quote_ident(r) END, ', ') FROM unnest(roles) AS r),
           ' USING (' || qual || ')', ' WITH CHECK (' || with_check || ')') AS definition
  FROM pg_policies
  WHERE schemaname = 'public'
     OR (schemaname = 'storage' AND tablename = 'objects' AND COALESCE(qual, '') || COALESCE(with_check, '') LIKE '%student-photos%')
  UNION ALL
  SELECT 'function', p.proname, pg_get_functiondef(p.oid)
  FROM pg_proc p
  WHERE p.pronamespace = 'public'::regnamespace
    AND p.proname IN ('is_school_admin', 'is_finance_staff', 'is_finance_reader', 'is_payroll_staff', 'user_in_school', 'current_teacher_staff_id')
) x
WHERE NOT EXISTS (SELECT 1 FROM public.access_before_roles); -- only the first time

-- =====================================================================
-- 1. The departments of a school
-- =====================================================================
-- People and Settings are always there. The others are in this list when they are on.
-- As a start it is what the app shows today: Finance for everyone, and Academics for
-- whoever chose "Examinations" at registration.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'school_registrations' AND column_name = 'departments'
  ) THEN RETURN; END IF;

  ALTER TABLE school_registrations ADD COLUMN departments TEXT[] NOT NULL DEFAULT '{academics,finance}';
  UPDATE school_registrations SET departments = '{finance}'
  WHERE activated_modules::text NOT LIKE '%Examinations%' OR activated_modules IS NULL;
END;
$$;

-- =====================================================================
-- 2. What a role gives
-- =====================================================================
-- An ability is a thing that the access rules and the app ask for. It starts with the
-- name of its department. A new module adds its own rows here, in its own migration.

CREATE TABLE IF NOT EXISTS public.access_levels (
  department TEXT NOT NULL,
  level      TEXT NOT NULL,
  abilities  TEXT[] NOT NULL,
  PRIMARY KEY (department, level)
);

INSERT INTO public.access_levels (department, level, abilities) VALUES
  -- see: learners, guardians and staff. edit: learners and guardians. setup: staff,
  -- streams, dorms, and removing a learner
  ('people',    'none',  '{}'),
  ('people',    'view',  '{people.see}'),
  ('people',    'work',  '{people.see,people.edit}'),
  ('people',    'full',  '{people.see,people.edit,people.setup}'),
  -- own: the classes and subjects given to them. see: every class. edit: marks and
  -- registers of every class. setup: exams, subjects, grading, and who teaches what
  ('academics', 'none',  '{}'),
  ('academics', 'own',   '{academics.own}'),
  ('academics', 'view',  '{academics.own,academics.see}'),
  ('academics', 'work',  '{academics.own,academics.see,academics.edit}'),
  ('academics', 'full',  '{academics.own,academics.see,academics.edit,academics.setup}'),
  -- see: everything but salaries. edit: payments, invoices, bills. payroll: salaries.
  -- audit: who changed what
  ('finance',   'none',  '{}'),
  ('finance',   'view',  '{finance.see}'),
  ('finance',   'check', '{finance.see,finance.audit}'),
  ('finance',   'work',  '{finance.see,finance.edit}'),
  ('finance',   'full',  '{finance.see,finance.edit,finance.payroll}'),
  -- the school's details, its departments, and who may do what: administrators only
  ('settings',  'none',  '{}'),
  ('settings',  'full',  '{settings}')
ON CONFLICT (department, level) DO UPDATE SET abilities = EXCLUDED.abilities;

-- The level of each role. school_id NULL: in every school that did not change it.
-- The role "admin" is not in here: it always has everything.
CREATE TABLE IF NOT EXISTS public.role_levels (
  school_id  UUID REFERENCES school_registrations(id) ON DELETE CASCADE,
  role       TEXT NOT NULL,
  department TEXT NOT NULL,
  level      TEXT NOT NULL,
  FOREIGN KEY (department, level) REFERENCES public.access_levels(department, level)
);
CREATE UNIQUE INDEX IF NOT EXISTS role_levels_one
  ON public.role_levels (COALESCE(school_id, '00000000-0000-0000-0000-000000000000'), role, department);

DELETE FROM public.role_levels WHERE school_id IS NULL AND department IN ('people', 'academics', 'finance') AND role <> 'librarian'; -- the Library has its own
INSERT INTO public.role_levels (role, department, level) VALUES
  ('secretary',     'people', 'work'), ('secretary',     'academics', 'none'), ('secretary',     'finance', 'none'),
  ('exams_officer', 'people', 'view'), ('exams_officer', 'academics', 'full'), ('exams_officer', 'finance', 'none'),
  ('teacher',       'people', 'none'), ('teacher',       'academics', 'own'),  ('teacher',       'finance', 'none'),
  ('bursar',        'people', 'none'), ('bursar',        'academics', 'none'), ('bursar',        'finance', 'full'),
  ('accountant',    'people', 'none'), ('accountant',    'academics', 'none'), ('accountant',    'finance', 'work'),
  ('auditor',       'people', 'none'), ('auditor',       'academics', 'none'), ('auditor',       'finance', 'check');

ALTER TABLE public.access_levels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_levels   ENABLE ROW LEVEL SECURITY;

-- =====================================================================
-- 3. The roles of a person
-- =====================================================================
-- In staff.app_roles. Only people with a sign-in have roles; without a role a sign-in
-- opens nothing. Everyone keeps the job they have now.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'staff' AND column_name = 'app_roles'
  ) THEN RETURN; END IF;

  ALTER TABLE staff ADD COLUMN app_roles TEXT[] NOT NULL DEFAULT '{}';
  UPDATE staff SET app_roles = ARRAY[app_role] WHERE auth_user_id IS NOT NULL;
END;
$$;

-- =====================================================================
-- 4. What the person who asks may do
-- =====================================================================
-- These are called by the access rules, as (SELECT my_schools('...')): that way the
-- database works them out once for each request and not for each row.

-- Every school and ability of whoever is signed in.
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

-- The schools where they may do at least one of these.
CREATE OR REPLACE FUNCTION public.my_schools(VARIADIC p_abilities TEXT[])
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
ROWS 1
AS $$
  SELECT DISTINCT a.school_id FROM public.my_abilities() a WHERE a.ability = ANY (p_abilities)
$$;

-- The classes given to them. Without a stream: the whole grade. Without a subject: they
-- are its class teacher, and see all its subjects.
CREATE OR REPLACE FUNCTION public.my_classes()
RETURNS TABLE (school_id UUID, level_id TEXT, stream_id UUID, subject_id UUID)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
ROWS 10
AS $$
  SELECT t.school_id, t.level_id, t.stream_id, t.subject_id
  FROM staff st
  JOIN teacher_assignments t ON t.teacher_staff_id = st.id AND t.school_id = st.school_id
  WHERE st.auth_user_id = auth.uid() AND st.school_id IN (SELECT public.my_schools('academics.own'))
  UNION
  SELECT c.school_id, c.level_id, c.stream_id, NULL::uuid
  FROM staff st
  JOIN class_teachers c ON c.staff_id = st.id AND c.school_id = st.school_id
  WHERE st.auth_user_id = auth.uid() AND st.school_id IN (SELECT public.my_schools('academics.own'))
$$;

-- Every learner of the schools where they may do this.
CREATE OR REPLACE FUNCTION public.learners_where(p_ability TEXT)
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT s.id FROM students s WHERE s.school_id IN (SELECT public.my_schools(p_ability))
$$;

-- The learners in their classes. p_led: only where they are the class teacher.
CREATE OR REPLACE FUNCTION public.learners_in_my_classes(p_led BOOLEAN DEFAULT false)
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
ROWS 100
AS $$
  SELECT DISTINCT s.id
  FROM public.my_classes() c
  JOIN students s ON s.school_id = c.school_id AND s.level_id = c.level_id AND (c.stream_id IS NULL OR c.stream_id = s.stream_id)
  WHERE NOT p_led OR c.subject_id IS NULL
$$;

-- The places where they enter marks: a learner, and a subject that they teach them.
CREATE OR REPLACE FUNCTION public.my_mark_places()
RETURNS TABLE (student_id UUID, subject_id UUID)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
ROWS 200
AS $$
  SELECT DISTINCT s.id, c.subject_id
  FROM public.my_classes() c
  JOIN students s ON s.school_id = c.school_id AND s.level_id = c.level_id AND (c.stream_id IS NULL OR c.stream_id = s.stream_id)
  WHERE c.subject_id IS NOT NULL
$$;

REVOKE ALL ON FUNCTION public.my_abilities()                  FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.my_schools(TEXT[])              FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.my_classes()                    FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.learners_where(TEXT)            FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.learners_in_my_classes(BOOLEAN) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.my_mark_places()                FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_abilities()                  TO authenticated;
GRANT EXECUTE ON FUNCTION public.my_schools(TEXT[])              TO authenticated;
GRANT EXECUTE ON FUNCTION public.my_classes()                    TO authenticated;
GRANT EXECUTE ON FUNCTION public.learners_where(TEXT)            TO authenticated;
GRANT EXECUTE ON FUNCTION public.learners_in_my_classes(BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.my_mark_places()                TO authenticated;

-- The older questions, which some fifty functions for money, reports and payroll ask.
-- They now get their answer from the same place.

CREATE OR REPLACE FUNCTION public.is_school_admin(p_school_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.my_schools('settings') s WHERE s = p_school_id) $$;

CREATE OR REPLACE FUNCTION public.is_finance_staff(p_school_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.my_schools('finance.edit') s WHERE s = p_school_id) $$;

CREATE OR REPLACE FUNCTION public.is_finance_reader(p_school_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.my_schools('finance.see') s WHERE s = p_school_id) $$;

CREATE OR REPLACE FUNCTION public.is_payroll_staff(p_school_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.my_schools('finance.payroll') s WHERE s = p_school_id) $$;

CREATE OR REPLACE FUNCTION public.user_in_school(p_school_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.my_schools('member') s WHERE s = p_school_id) $$;

CREATE OR REPLACE FUNCTION public.current_teacher_staff_id()
RETURNS UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT id FROM staff WHERE auth_user_id = auth.uid() AND app_roles <> '{}' LIMIT 1 $$;

-- =====================================================================
-- 5. Giving and taking away roles
-- =====================================================================

-- Looks after the roles of a person, whoever changes the row and how.
CREATE OR REPLACE FUNCTION public.staff_access()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_old  TEXT[] := COALESCE(OLD.app_roles, '{}'); -- OLD is empty for a new person
  v_role TEXT;
BEGIN
  -- The version of the app from before this change knows one job for each person, app_role,
  -- and writes only that.
  IF NEW.app_roles = v_old AND NEW.auth_user_id IS NOT NULL
     AND (OLD.auth_user_id IS NULL OR NEW.app_role IS DISTINCT FROM OLD.app_role) THEN
    NEW.app_roles := ARRAY[NEW.app_role];
  END IF;

  IF NEW.auth_user_id IS NULL THEN NEW.app_roles := '{}'; END IF;
  NEW.app_roles := ARRAY(SELECT DISTINCT r FROM unnest(NEW.app_roles) AS r WHERE r IS NOT NULL ORDER BY r);
  FOREACH v_role IN ARRAY NEW.app_roles LOOP
    IF v_role <> 'admin' AND NOT EXISTS (SELECT 1 FROM role_levels WHERE school_id IS NULL AND role = v_role) THEN
      RAISE EXCEPTION 'There is no role called %', v_role;
    END IF;
  END LOOP;

  -- Whoever has the email address of a school is its administrator. So nobody may be given a
  -- sign-in with the address of another school.
  IF NEW.auth_user_id IS DISTINCT FROM OLD.auth_user_id AND EXISTS (
    SELECT 1 FROM auth.users u JOIN school_registrations s ON lower(s.email) = lower(u.email)
    WHERE u.id = NEW.auth_user_id AND s.id <> NEW.school_id
  ) THEN
    RAISE EXCEPTION 'This email address belongs to another school' USING ERRCODE = '42501';
  END IF;

  -- When nobody is signed in, it is the server or the SQL editor.
  IF auth.uid() IS NOT NULL THEN
    IF NEW.auth_user_id IS DISTINCT FROM OLD.auth_user_id THEN
      RAISE EXCEPTION 'Only the server can connect a person to a sign-in' USING ERRCODE = '42501';
    END IF;
    IF NEW.app_roles <> v_old THEN
      IF NOT public.is_school_admin(NEW.school_id) THEN
        RAISE EXCEPTION 'Only an administrator can change what someone may do' USING ERRCODE = '42501';
      END IF;
      IF NEW.auth_user_id = auth.uid() THEN
        RAISE EXCEPTION 'You cannot change your own roles. Another administrator can' USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  -- For that same older version: the nearest job that it knows.
  NEW.app_role := COALESCE((
    SELECT known.role FROM unnest(ARRAY['bursar', 'accountant', 'auditor', 'exams_officer', 'teacher']) WITH ORDINALITY AS known(role, n)
    WHERE known.role = ANY (NEW.app_roles) ORDER BY known.n LIMIT 1
  ), CASE WHEN NEW.auth_user_id IS NULL THEN NEW.app_role END, 'teacher');
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS staff_access ON staff;
CREATE TRIGGER staff_access BEFORE INSERT OR UPDATE ON staff
  FOR EACH ROW EXECUTE FUNCTION public.staff_access();

-- What a role gives in this school. The usual level: back to what every school has.
CREATE OR REPLACE FUNCTION public.set_role_level(p_school_id UUID, p_role TEXT, p_department TEXT, p_level TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_usual TEXT;
BEGIN
  IF NOT public.is_school_admin(p_school_id) THEN
    RAISE EXCEPTION 'Only an administrator can change what a role may do' USING ERRCODE = '42501';
  END IF;
  SELECT level INTO v_usual FROM role_levels WHERE school_id IS NULL AND role = p_role AND department = p_department;
  IF v_usual IS NULL OR NOT EXISTS (SELECT 1 FROM access_levels WHERE department = p_department AND level = p_level) THEN
    RAISE EXCEPTION 'This cannot be chosen: % in %, %', p_role, p_department, p_level;
  END IF;

  IF p_level = v_usual THEN
    DELETE FROM role_levels WHERE school_id = p_school_id AND role = p_role AND department = p_department;
    RETURN;
  END IF;
  UPDATE role_levels SET level = p_level WHERE school_id = p_school_id AND role = p_role AND department = p_department;
  IF NOT FOUND THEN
    INSERT INTO role_levels (school_id, role, department, level) VALUES (p_school_id, p_role, p_department, p_level);
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.set_role_level(UUID, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_role_level(UUID, TEXT, TEXT, TEXT) TO authenticated;

-- Who changed that, and when: in the audit log.
CREATE OR REPLACE FUNCTION public.log_access_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_old JSONB := to_jsonb(OLD);
  v_new JSONB := to_jsonb(NEW);
  v_keep TEXT[] := CASE TG_TABLE_NAME WHEN 'staff' THEN ARRAY['full_name', 'app_roles']
                                      WHEN 'role_levels' THEN ARRAY['role', 'department', 'level']
                                      ELSE ARRAY['departments'] END;
  v_school UUID := (COALESCE(v_new, v_old) ->> CASE TG_TABLE_NAME WHEN 'school_registrations' THEN 'id' ELSE 'school_id' END)::uuid;
BEGIN
  -- When a whole school is removed, its own levels go with it. There is no log left for that.
  IF NOT EXISTS (SELECT 1 FROM school_registrations WHERE id = v_school) THEN RETURN NULL; END IF;

  INSERT INTO fee_audit_logs (school_id, actor_id, action, entity, entity_id, before, after)
  VALUES (
    v_school, auth.uid(), lower(TG_OP),
    CASE TG_TABLE_NAME WHEN 'staff' THEN 'staff_roles' WHEN 'role_levels' THEN 'role_levels' ELSE 'departments' END,
    COALESCE(v_new ->> 'id', v_old ->> 'id')::uuid,
    (SELECT jsonb_object_agg(k, v) FROM jsonb_each(v_old) AS e(k, v) WHERE k = ANY (v_keep)),
    (SELECT jsonb_object_agg(k, v) FROM jsonb_each(v_new) AS e(k, v) WHERE k = ANY (v_keep))
  );
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS staff_access_log ON staff;
CREATE TRIGGER staff_access_log AFTER UPDATE ON staff
  FOR EACH ROW WHEN (OLD.app_roles IS DISTINCT FROM NEW.app_roles) EXECUTE FUNCTION public.log_access_change();
DROP TRIGGER IF EXISTS departments_log ON school_registrations;
CREATE TRIGGER departments_log AFTER UPDATE ON school_registrations
  FOR EACH ROW WHEN (OLD.departments IS DISTINCT FROM NEW.departments) EXECUTE FUNCTION public.log_access_change();
DROP TRIGGER IF EXISTS role_levels_log ON public.role_levels;
CREATE TRIGGER role_levels_log AFTER INSERT OR UPDATE ON public.role_levels
  FOR EACH ROW WHEN (NEW.school_id IS NOT NULL) EXECUTE FUNCTION public.log_access_change();
DROP TRIGGER IF EXISTS role_levels_log_delete ON public.role_levels;
CREATE TRIGGER role_levels_log_delete AFTER DELETE ON public.role_levels
  FOR EACH ROW WHEN (OLD.school_id IS NOT NULL) EXECUTE FUNCTION public.log_access_change();

-- =====================================================================
-- 6. For the app
-- =====================================================================

-- Everything the app needs to know when someone signs in: their school, their roles, what
-- they may do there, and their classes. NULL: they are in no school.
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
REVOKE ALL ON FUNCTION public.get_my_access() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_access() TO authenticated;

-- The address each person signs in with, which can be another one than on the staff list,
-- and when they last did.
CREATE OR REPLACE FUNCTION public.get_sign_ins(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_school_admin(p_school_id) THEN
    RAISE EXCEPTION 'Only an administrator can see the sign-ins' USING ERRCODE = '42501';
  END IF;
  RETURN COALESCE((
    SELECT jsonb_agg(jsonb_build_object('staff_id', st.id, 'email', u.email, 'last', u.last_sign_in_at))
    FROM staff st JOIN auth.users u ON u.id = st.auth_user_id
    WHERE st.school_id = p_school_id
  ), '[]'::jsonb);
END;
$$;
REVOKE ALL ON FUNCTION public.get_sign_ins(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_sign_ins(UUID) TO authenticated;

-- "Back to the normal fees" also clears the category that some learners still have from
-- before categories went by year. Finance staff may not change learners, so for a bursar
-- that part was left out without a word.
CREATE OR REPLACE FUNCTION public.clear_old_fee_category(p_school_id UUID, p_student_ids UUID[])
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_finance_staff(p_school_id) THEN
    RAISE EXCEPTION 'Not authorized to change fee categories for this school' USING ERRCODE = '42501';
  END IF;
  UPDATE students SET fee_category_id = NULL
  WHERE school_id = p_school_id AND id = ANY (p_student_ids) AND fee_category_id IS NOT NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.clear_old_fee_category(UUID, UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.clear_old_fee_category(UUID, UUID[]) TO authenticated;

-- =====================================================================
-- 7. The access rules
-- =====================================================================
-- For every table of the app: who may read it, and who may change it directly. Money
-- records such as payments and invoices are not changed directly by anyone. The app does
-- that through functions, which check what they are asked and keep the books in step.

DO $$
DECLARE
  r RECORD;
  v_read  TEXT;
  v_write TEXT;
BEGIN
  CREATE TEMP TABLE new_rules (tbl TEXT, can_read TEXT, can_write TEXT, extra TEXT, verbs TEXT) ON COMMIT DROP;
  INSERT INTO new_rules VALUES
    -- table                       who may read it        who may change it     what must also be true     how
    ('exams',                        'member',              'academics.setup',    NULL,                      'add change remove'),
    ('subjects',                     'member',              'academics.setup',    NULL,                      'add change remove'),
    ('grading_systems',              'member',              'academics.setup',    NULL,                      'add change remove'),
    ('aggregation_policies',         'member',              'academics.setup',    NULL,                      'add change remove'),
    ('report_comments',              'member',              'academics.setup',    NULL,                      'add change remove'),
    ('class_teachers',               'member',              'academics.setup',    'staff_id',                'add change remove'),
    ('streams',                      'member',              'people.setup',       NULL,                      'add change remove'),
    ('dorms',                        'member',              'people.setup',       NULL,                      'add change remove'),
    ('staff',                        'member',              'people.setup',       NULL,                      'add change'),
    ('school_information',           'member',              'settings',           NULL,                      'add change'),
    ('student_guardians',            'people.see',          'people.edit',        'student_id',              'add change remove'),

    ('voteheads',                    'finance.see',         'finance.edit',       NULL,                      'add change remove'),
    ('fee_structures',               'finance.see',         'finance.edit',       NULL,                      'add change remove'),
    ('fee_categories',               'finance.see',         'finance.edit',       NULL,                      'add change remove'),
    ('fee_settings',                 'finance.see',         'finance.edit',       NULL,                      'add change remove'),
    ('fee_sponsors',                 'finance.see',         'finance.edit',       NULL,                      'add change remove'),
    ('gl_accounts',                  'finance.see',         'finance.edit',       NULL,                      'add change remove'),
    ('suppliers',                    'finance.see',         'finance.edit',       NULL,                      'add change remove'),
    ('student_fee_categories',       'finance.see',         'finance.edit',       'student_id',              'add change remove'),
    ('student_votehead_charges',     'finance.see',         'finance.edit',       'student_id',              'add change remove'),
    ('student_opening_balances',     'finance.see',         'finance.edit',       'student_id',              'add change remove'),
    ('student_opening_credits',      'finance.see',         'finance.edit',       'student_id',              'add change remove'),

    ('bank_accounts',                'finance.see',         NULL,                 NULL,                      ''),
    ('expense_vouchers',             'finance.see',         NULL,                 NULL,                      ''),
    ('fee_adjustments',              'finance.see',         NULL,                 NULL,                      ''),
    ('fee_bursary_awards',           'finance.see',         NULL,                 NULL,                      ''),
    ('fee_invoice_items',            'finance.see',         NULL,                 NULL,                      ''),
    ('fee_invoices',                 'finance.see',         NULL,                 NULL,                      ''),
    ('fee_ledger_entries',           'finance.see',         NULL,                 NULL,                      ''),
    ('fee_payment_allocations',      'finance.see',         NULL,                 NULL,                      ''),
    ('fee_payments',                 'finance.see',         NULL,                 NULL,                      ''),
    ('fee_receipts',                 'finance.see',         NULL,                 NULL,                      ''),
    ('fiscal_locks',                 'finance.see',         NULL,                 NULL,                      ''),
    ('gl_journals',                  'finance.see',         NULL,                 NULL,                      ''),
    ('gl_journal_lines',             'finance.see',         NULL,                 NULL,                      ''),
    ('pocket_money_txns',            'finance.see',         NULL,                 NULL,                      ''),
    ('purchase_orders',              'finance.see',         NULL,                 NULL,                      ''),
    ('purchase_order_items',         'finance.see',         NULL,                 NULL,                      ''),
    ('supplier_invoices',            'finance.see',         NULL,                 NULL,                      ''),
    ('supplier_invoice_items',       'finance.see',         NULL,                 NULL,                      ''),
    ('supplier_payments',            'finance.see',         NULL,                 NULL,                      ''),
    ('supplier_payment_allocations', 'finance.see',         NULL,                 NULL,                      ''),
    ('fee_audit_logs',               'finance.audit',       NULL,                 NULL,                      ''),

    ('staff_payroll_profiles',       'finance.payroll',     'finance.payroll',    'staff_id',                'add change'),
    ('payroll_runs',                 'finance.payroll',     NULL,                 NULL,                      ''),
    ('payslips',                     'finance.payroll',     NULL,                 NULL,                      ''),
    ('payslip_lines',                'finance.payroll',     NULL,                 NULL,                      ''),
    ('statutory_payments',           'finance.payroll',     NULL,                 NULL,                      ''),

    -- These have rules of their own, further down.
    ('students',             NULL, NULL, NULL, ''), ('marks',                NULL, NULL, NULL, ''),
    ('attendance_records',   NULL, NULL, NULL, ''), ('teacher_assignments',  NULL, NULL, NULL, ''),
    ('school_registrations', NULL, NULL, NULL, ''), ('help_requests',        NULL, NULL, NULL, ''),
    ('payroll_rates',        NULL, NULL, NULL, ''), ('fee_doc_counters',     NULL, NULL, NULL, ''),
    ('access_levels',        NULL, NULL, NULL, ''), ('role_levels',          NULL, NULL, NULL, '');

  FOR r IN SELECT n.tbl FROM new_rules n WHERE to_regclass('public.' || n.tbl) IS NULL LOOP
    RAISE EXCEPTION 'The table % is not there. Run the older migrations first, then this one again', r.tbl;
  END LOOP;

  -- All that is there goes, also what was once made by hand: one rule too many is enough
  -- to let someone in.
  FOR r IN SELECT p.tablename, p.policyname FROM pg_policies p JOIN new_rules n ON n.tbl = p.tablename WHERE p.schemaname = 'public' LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', r.policyname, r.tablename);
  END LOOP;

  FOR r IN SELECT * FROM new_rules LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', r.tbl);
    CONTINUE WHEN r.can_read IS NULL;
    v_read := format('school_id IN (SELECT public.my_schools(%L))', r.can_read);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (%s)', r.tbl || '_read', r.tbl, v_read);
    CONTINUE WHEN r.can_write IS NULL;

    v_write := format('school_id IN (SELECT public.my_schools(%L))', r.can_write);
    IF r.verbs LIKE '%remove%' THEN
      EXECUTE format('CREATE POLICY %I ON public.%I FOR DELETE TO authenticated USING (%s)', r.tbl || '_remove', r.tbl, v_write);
    END IF;
    IF r.verbs LIKE '%change%' THEN v_read := v_write; END IF; -- which rows they may change
    -- A row about a learner or a person: of this same school.
    IF r.extra = 'student_id' THEN
      v_write := v_write || format(' AND student_id IN (SELECT public.learners_where(%L))', r.can_write);
    ELSIF r.extra = 'staff_id' THEN
      v_write := v_write || format(' AND EXISTS (SELECT 1 FROM public.staff st WHERE st.id = %I.staff_id AND st.school_id = %1$I.school_id)', r.tbl);
    END IF;
    EXECUTE format('CREATE POLICY %I ON public.%I FOR INSERT TO authenticated WITH CHECK (%s)', r.tbl || '_add', r.tbl, v_write);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated USING (%s) WITH CHECK (%s)', r.tbl || '_change', r.tbl, v_read, v_write);
  END LOOP;
END;
$$;

-- Learners. A teacher sees those in their own classes.
CREATE POLICY students_read ON students FOR SELECT TO authenticated USING (
  school_id IN (SELECT public.my_schools('people.see', 'academics.see', 'finance.see'))
  OR id IN (SELECT public.learners_in_my_classes())
);
CREATE POLICY students_add ON students FOR INSERT TO authenticated
  WITH CHECK (school_id IN (SELECT public.my_schools('people.edit')));
CREATE POLICY students_change ON students FOR UPDATE TO authenticated
  USING (school_id IN (SELECT public.my_schools('people.edit')))
  WITH CHECK (school_id IN (SELECT public.my_schools('people.edit')));
CREATE POLICY students_remove ON students FOR DELETE TO authenticated
  USING (school_id IN (SELECT public.my_schools('people.setup')));

-- Marks. A class teacher sees all the subjects of the class, and changes only their own.
CREATE POLICY marks_read ON marks FOR SELECT TO authenticated USING (
  student_id IN (SELECT public.learners_where('academics.see'))
  OR student_id IN (SELECT public.learners_in_my_classes(true))
  OR (student_id, subject_id) IN (SELECT p.student_id, p.subject_id FROM public.my_mark_places() p)
);
CREATE POLICY marks_add ON marks FOR INSERT TO authenticated WITH CHECK (
  student_id IN (SELECT public.learners_where('academics.edit'))
  OR (student_id, subject_id) IN (SELECT p.student_id, p.subject_id FROM public.my_mark_places() p)
);
CREATE POLICY marks_change ON marks FOR UPDATE TO authenticated USING (
  student_id IN (SELECT public.learners_where('academics.edit'))
  OR (student_id, subject_id) IN (SELECT p.student_id, p.subject_id FROM public.my_mark_places() p)
) WITH CHECK (
  student_id IN (SELECT public.learners_where('academics.edit'))
  OR (student_id, subject_id) IN (SELECT p.student_id, p.subject_id FROM public.my_mark_places() p)
);
CREATE POLICY marks_remove ON marks FOR DELETE TO authenticated USING (
  student_id IN (SELECT public.learners_where('academics.edit'))
  OR (student_id, subject_id) IN (SELECT p.student_id, p.subject_id FROM public.my_mark_places() p)
);

-- Registers. Everyone on the staff could read and change those of the whole school.
CREATE POLICY attendance_read ON attendance_records FOR SELECT TO authenticated USING (
  school_id IN (SELECT public.my_schools('academics.see'))
  OR student_id IN (SELECT public.learners_in_my_classes())
);
CREATE POLICY attendance_add ON attendance_records FOR INSERT TO authenticated WITH CHECK (
  school_id IN (SELECT public.my_schools('academics.own'))
  AND (student_id IN (SELECT public.learners_where('academics.edit')) OR student_id IN (SELECT public.learners_in_my_classes()))
);
CREATE POLICY attendance_change ON attendance_records FOR UPDATE TO authenticated USING (
  student_id IN (SELECT public.learners_where('academics.edit')) OR student_id IN (SELECT public.learners_in_my_classes())
) WITH CHECK (
  school_id IN (SELECT public.my_schools('academics.own'))
  AND (student_id IN (SELECT public.learners_where('academics.edit')) OR student_id IN (SELECT public.learners_in_my_classes()))
);

-- Who teaches what. A teacher sees their own.
CREATE POLICY teacher_assignments_read ON teacher_assignments FOR SELECT TO authenticated USING (
  school_id IN (SELECT public.my_schools('academics.see'))
  OR teacher_staff_id = (SELECT public.current_teacher_staff_id())
);
CREATE POLICY teacher_assignments_add ON teacher_assignments FOR INSERT TO authenticated WITH CHECK (
  school_id IN (SELECT public.my_schools('academics.setup'))
  AND EXISTS (SELECT 1 FROM staff st WHERE st.id = teacher_staff_id AND st.school_id = teacher_assignments.school_id)
);
CREATE POLICY teacher_assignments_remove ON teacher_assignments FOR DELETE TO authenticated
  USING (school_id IN (SELECT public.my_schools('academics.setup')));

-- One's own row, also for someone who has no role any more.
CREATE POLICY staff_read_own ON staff FOR SELECT TO authenticated USING (auth_user_id = (SELECT auth.uid()));

-- The school itself. While it is being registered, it is not among my_schools() yet.
CREATE POLICY school_registrations_read ON school_registrations FOR SELECT TO authenticated USING (
  user_id = (SELECT auth.uid()) OR lower(email) = lower((SELECT auth.jwt() ->> 'email'))
  OR id IN (SELECT public.my_schools('member'))
);
CREATE POLICY school_registrations_self_insert ON school_registrations FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) AND lower(email) = lower((SELECT auth.jwt() ->> 'email')));
CREATE POLICY school_registrations_change ON school_registrations FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()) OR id IN (SELECT public.my_schools('settings')))
  WITH CHECK (user_id = (SELECT auth.uid()) OR id IN (SELECT public.my_schools('settings')));

CREATE POLICY help_requests_own ON help_requests FOR ALL TO authenticated
  USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));

-- The same for every school: the rates of PAYE, NSSF and SHIF, and what the levels mean.
CREATE POLICY payroll_rates_read ON payroll_rates FOR SELECT TO authenticated USING (true);
CREATE POLICY access_levels_read ON public.access_levels FOR SELECT TO authenticated USING (true);
CREATE POLICY role_levels_read ON public.role_levels FOR SELECT TO authenticated
  USING (school_id IS NULL OR school_id IN (SELECT public.my_schools('settings')));

-- fee_doc_counters has no rule: only the functions that number receipts use it.

-- =====================================================================
-- 8. The photos of learners
-- =====================================================================
-- Everyone who may change learners, no longer only the admin.

DO $$
DECLARE
  r RECORD;
BEGIN
  IF to_regclass('storage.objects') IS NULL THEN RETURN; END IF;
  FOR r IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND COALESCE(qual, '') || COALESCE(with_check, '') LIKE '%student-photos%'
  LOOP
    EXECUTE format('DROP POLICY %I ON storage.objects', r.policyname);
  END LOOP;
  CREATE POLICY "student-photos by the school" ON storage.objects
    FOR ALL TO authenticated
    USING (bucket_id = 'student-photos' AND split_part(name, '/', 1) IN (SELECT s::text FROM public.my_schools('people.edit') AS s))
    WITH CHECK (bucket_id = 'student-photos' AND split_part(name, '/', 1) IN (SELECT s::text FROM public.my_schools('people.edit') AS s));
EXCEPTION WHEN insufficient_privilege THEN
  RAISE WARNING 'The rules for the photos could not be changed from here (%). Do it by hand: "Photos of learners" in docs/app-redesign-plan.md says how.', SQLERRM;
END;
$$;

NOTIFY pgrst, 'reload schema';

-- =====================================================================
-- The result, in words
-- =====================================================================

SELECT 'Photos of learners' AS what,
       CASE WHEN to_regclass('storage.objects') IS NULL THEN 'There are no stored files here'
            WHEN EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND policyname = 'student-photos by the school' AND qual LIKE '%my_schools%')
            THEN 'Done: everyone who may change learners'
            ELSE 'NOT DONE: do it by hand, see "Photos of learners" in docs/app-redesign-plan.md' END AS result
UNION ALL
SELECT 'Tables without access rules',
       COALESCE('LOOK AT THESE: ' || string_agg(c.relname, ', ' ORDER BY c.relname), 'None')
FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p') AND NOT c.relrowsecurity
UNION ALL
SELECT 'Rules that let in visitors',
       COALESCE('LOOK AT THESE: ' || string_agg(DISTINCT p.tablename, ', '), 'None')
FROM pg_policies p WHERE p.schemaname = 'public' AND p.roles && '{public,anon}'
UNION ALL
SELECT 'People with a sign-in', count(*)::text FROM staff WHERE auth_user_id IS NOT NULL
UNION ALL
SELECT 'Schools without Academics, as today', count(*)::text FROM school_registrations WHERE NOT 'academics' = ANY (departments);
