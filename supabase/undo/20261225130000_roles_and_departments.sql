-- Takes back 20261225130000_roles_and_departments.sql: the access rules are again what
-- they were before it.
--
-- Not a migration. Run it by hand in the SQL editor, and only when something is wrong
-- that cannot wait. The version of the app from before roles and departments works with
-- it; the new version does not.
--
-- What is lost:
--   - second roles. Everyone keeps the one job that the older version knows
--     (staff.app_role); secretaries and extra administrators become teachers without a
--     class, which opens almost nothing;
--   - which departments were on, and what a school changed about its roles.
--   It is all still in the audit log.
-- Whoever had their sign-in taken away stays out: the sign-in is disconnected.

DO $$
DECLARE
  r RECORD;
BEGIN
  IF to_regclass('public.access_before_roles') IS NULL OR NOT EXISTS (SELECT 1 FROM public.access_before_roles WHERE kind = 'rule') THEN
    RAISE EXCEPTION 'Nothing to take back: the rules from before were not saved here';
  END IF;

  DROP TRIGGER IF EXISTS staff_access           ON public.staff;
  DROP TRIGGER IF EXISTS staff_access_log       ON public.staff;
  DROP TRIGGER IF EXISTS departments_log        ON public.school_registrations;
  UPDATE public.staff SET auth_user_id = NULL WHERE app_roles = '{}' AND auth_user_id IS NOT NULL;

  -- The rules, off and on again.
  FOR r IN
    SELECT p.tablename, p.policyname FROM pg_policies p
    WHERE p.schemaname = 'public'
      AND (p.tablename IN (SELECT split_part(b.name, ': ', 1) FROM public.access_before_roles b WHERE b.kind = 'rule')
           OR COALESCE(p.qual, '') || COALESCE(p.with_check, '') ~ 'my_schools|my_mark_places|learners_where|learners_in_my_classes')
  LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', r.policyname, r.tablename);
  END LOOP;
  FOR r IN SELECT definition FROM public.access_before_roles WHERE kind IN ('function', 'rule') ORDER BY kind LOOP
    EXECUTE r.definition;
  END LOOP;

  -- The photos.
  BEGIN
    IF EXISTS (SELECT 1 FROM public.access_before_roles WHERE kind = 'photo rule') THEN
      DROP POLICY IF EXISTS "student-photos by the school" ON storage.objects;
      FOR r IN SELECT definition FROM public.access_before_roles WHERE kind = 'photo rule' LOOP
        EXECUTE r.definition;
      END LOOP;
    END IF;
  EXCEPTION WHEN insufficient_privilege THEN
    IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND policyname = 'student-photos by the school' AND qual LIKE '%my_schools%') THEN
      RAISE EXCEPTION 'The rules for the photos cannot be changed from here (%). Remove the rule "student-photos by the school" by hand first (Storage, Policies), then run this again', SQLERRM;
    END IF;
    RAISE WARNING 'The rules for the photos could not be put back from here (%). "Photos of learners" in docs/app-redesign-plan.md says how to do it by hand.', SQLERRM;
  END;
END;
$$;

DROP FUNCTION IF EXISTS public.get_my_access();
DROP FUNCTION IF EXISTS public.get_sign_ins(UUID);
DROP FUNCTION IF EXISTS public.set_role_level(UUID, TEXT, TEXT, TEXT);
DROP FUNCTION IF EXISTS public.clear_old_fee_category(UUID, UUID[]);
DROP TABLE    IF EXISTS public.role_levels;
DROP TABLE    IF EXISTS public.access_levels;
DROP FUNCTION IF EXISTS public.staff_access();
DROP FUNCTION IF EXISTS public.log_access_change();
DROP FUNCTION IF EXISTS public.my_mark_places();
DROP FUNCTION IF EXISTS public.learners_in_my_classes(BOOLEAN);
DROP FUNCTION IF EXISTS public.learners_where(TEXT);
DROP FUNCTION IF EXISTS public.my_classes();
DROP FUNCTION IF EXISTS public.my_schools(TEXT[]);
DROP FUNCTION IF EXISTS public.my_abilities();
ALTER TABLE public.staff                DROP COLUMN IF EXISTS app_roles;
ALTER TABLE public.school_registrations DROP COLUMN IF EXISTS departments;
DROP TABLE    IF EXISTS public.access_before_roles;

NOTIFY pgrst, 'reload schema';

SELECT 'The access rules are again what they were before roles and departments' AS result;
