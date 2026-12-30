-- The registers of learners and staff are for People, and exams and grades for Academics.
--
-- Until now everyone with a sign-in could read every row of the staff list, with phone
-- numbers and email addresses, and every exam and grade. Finance and teachers could read a
-- learner's whole record, with the birth certificate and special needs. The app did not show
-- that, but the database gave it to whoever asked.
--
-- From here on each module gets what it needs from learner_cards and staff_cards
-- (20270108100000), and the tables themselves are for:
--   students, staff, dorms                        People (and one's own row in staff)
--   exams, grading_systems, aggregation_policies,
--   report_comments, class_teachers               Academics
--   school_registrations                          administrators, and whoever registered
-- Streams, subjects, and the name and logo of the school stay open to everyone of the school:
-- every module prints them.
--
-- ORDER. Run it AFTER the new version of the app is released, and when nobody has the older
-- one open any more: that one reads the tables, and would show empty lists to teachers and to
-- Finance. It deletes nothing.
--
-- Safe to run again. After running 20261225130000 again, run this one again too.
-- To take it back: supabase/undo/20270109100000_registers_closed.sql.

DO $$
BEGIN
  IF to_regclass('public.learner_cards') IS NULL OR to_regclass('public.staff_cards') IS NULL THEN
    RAISE EXCEPTION 'Run 20270108100000_modules_per_person.sql first';
  END IF;
END;
$$;

-- =====================================================================
-- 1. Rules and checks that looked into the staff list
-- =====================================================================
-- They ask whether a person belongs to the school. They did it with the eyes of the person
-- who asks, and a bursar no longer sees the list.

CREATE OR REPLACE FUNCTION public.is_staff_of(p_staff_id UUID, p_school_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM staff WHERE id = p_staff_id AND school_id = p_school_id AND p_school_id IN (SELECT public.my_schools('academics.setup', 'finance.payroll', 'people.see'))) $$;
REVOKE ALL ON FUNCTION public.is_staff_of(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_staff_of(UUID, UUID) TO authenticated;

DROP POLICY IF EXISTS class_teachers_add ON class_teachers;
CREATE POLICY class_teachers_add ON class_teachers FOR INSERT TO authenticated
  WITH CHECK (school_id IN (SELECT public.my_schools('academics.setup')) AND public.is_staff_of(staff_id, school_id));
DROP POLICY IF EXISTS class_teachers_change ON class_teachers;
CREATE POLICY class_teachers_change ON class_teachers FOR UPDATE TO authenticated
  USING (school_id IN (SELECT public.my_schools('academics.setup')))
  WITH CHECK (school_id IN (SELECT public.my_schools('academics.setup')) AND public.is_staff_of(staff_id, school_id));

DROP POLICY IF EXISTS teacher_assignments_add ON teacher_assignments;
CREATE POLICY teacher_assignments_add ON teacher_assignments FOR INSERT TO authenticated
  WITH CHECK (school_id IN (SELECT public.my_schools('academics.setup')) AND public.is_staff_of(teacher_staff_id, school_id));

DROP POLICY IF EXISTS staff_payroll_profiles_add ON staff_payroll_profiles;
CREATE POLICY staff_payroll_profiles_add ON staff_payroll_profiles FOR INSERT TO authenticated
  WITH CHECK (school_id IN (SELECT public.my_schools('finance.payroll')) AND public.is_staff_of(staff_id, school_id));
DROP POLICY IF EXISTS staff_payroll_profiles_change ON staff_payroll_profiles;
CREATE POLICY staff_payroll_profiles_change ON staff_payroll_profiles FOR UPDATE TO authenticated
  USING (school_id IN (SELECT public.my_schools('finance.payroll')))
  WITH CHECK (school_id IN (SELECT public.my_schools('finance.payroll')) AND public.is_staff_of(staff_id, school_id));

ALTER FUNCTION public.staff_payroll_profiles_guard() SECURITY DEFINER SET search_path = public;

-- =====================================================================
-- 2. Who may read what
-- =====================================================================

DROP POLICY IF EXISTS students_read ON students;
CREATE POLICY students_read ON students FOR SELECT TO authenticated
  USING (school_id IN (SELECT public.my_schools('people.see')));

-- One's own row stays: the rule staff_read_own. Settings gives people their sign-in.
DROP POLICY IF EXISTS staff_read ON staff;
CREATE POLICY staff_read ON staff FOR SELECT TO authenticated
  USING (school_id IN (SELECT public.my_schools('people.see', 'settings')));

DROP POLICY IF EXISTS dorms_read ON dorms;
CREATE POLICY dorms_read ON dorms FOR SELECT TO authenticated
  USING (school_id IN (SELECT public.my_schools('people.see')));

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['exams', 'grading_systems', 'aggregation_policies', 'report_comments', 'class_teachers'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_read', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (school_id IN (SELECT public.my_schools(%L)))', t || '_read', t, 'academics.own');
  END LOOP;
END;
$$;

-- What the others need of it, get_my_access() gives them.
DROP POLICY IF EXISTS school_registrations_read ON school_registrations;
CREATE POLICY school_registrations_read ON school_registrations FOR SELECT TO authenticated USING (
  user_id = (SELECT auth.uid()) OR lower(email) = lower((SELECT auth.jwt() ->> 'email'))
  OR id IN (SELECT public.my_schools('settings'))
);

NOTIFY pgrst, 'reload schema';
