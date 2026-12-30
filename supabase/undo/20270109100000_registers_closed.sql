-- Takes back 20270109100000_registers_closed.sql: the tables are open again to whom they were
-- open before it. Needed when the older version of the app has to come back.
--
-- Not a migration. Run it by hand in the SQL editor. Nothing is lost. The rules that ask
-- is_staff_of() stay: they mean the same as before.

DROP POLICY IF EXISTS students_read ON students;
CREATE POLICY students_read ON students FOR SELECT TO authenticated USING (
  school_id IN (SELECT public.my_schools('people.see', 'academics.see', 'finance.see'))
  OR id IN (SELECT public.learners_in_my_classes())
);

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['staff', 'dorms', 'exams', 'grading_systems', 'aggregation_policies', 'report_comments', 'class_teachers'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_read', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (school_id IN (SELECT public.my_schools(%L)))', t || '_read', t, 'member');
  END LOOP;
END;
$$;

DROP POLICY IF EXISTS school_registrations_read ON school_registrations;
CREATE POLICY school_registrations_read ON school_registrations FOR SELECT TO authenticated USING (
  user_id = (SELECT auth.uid()) OR lower(email) = lower((SELECT auth.jwt() ->> 'email'))
  OR id IN (SELECT public.my_schools('member'))
);

NOTIFY pgrst, 'reload schema';
