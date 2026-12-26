-- URGENT. Closes three ways in for people from outside a school.
--
-- 1. The fee ledger. Anybody could add entries to the ledger of any school,
--    without signing in: the function that writes them could be called from
--    outside and did not look at who asked. It takes the key that every browser
--    gets, and the id of the school, which another open function gave to anyone
--    who typed the school's code.
-- 2. Someone else's name. Anybody can make a sign-in of their own. With it they
--    could register a school under the email address of another person, such as
--    a teacher. That teacher would then land in the wrong school.
-- 3. The photos of learners. With the rules from 20260528000003, anybody could
--    list all of them, and everyone with any sign-in could replace or delete
--    them, also those of another school.
--
-- Run it now. It does not need the other new migrations, and it works with the
-- version of the app that is live today: that version never calls these functions
-- from the browser, and it registers a school under the person's own address.
-- Safe to run again. After 20261225130000 has been run, run that one again too.
--
-- At the end it says what was done. In the SQL editor of Supabase that is the table
-- under the editor.

-- =====================================================================
-- 1. Functions that only the database and the server use
-- =====================================================================
-- Other functions in the database still call them, with the rights of the owner.

REVOKE ALL ON FUNCTION public.fee_ledger_pair(UUID, UUID, DATE, TEXT, TEXT, NUMERIC, UUID, TEXT, UUID, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_fee_allocation_mode(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.pocket_money_balance(UUID)    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.student_fee_category(UUID)    FROM PUBLIC, anon, authenticated;

-- The server functions look a school up by its code.
REVOKE ALL ON FUNCTION public.resolve_school_by_code(TEXT)  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.is_login_code_available(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_school_by_code(TEXT)  TO service_role;
GRANT EXECUTE ON FUNCTION public.is_login_code_available(TEXT) TO service_role;

-- =====================================================================
-- 2. A school belongs to whoever registers it
-- =====================================================================

DROP POLICY IF EXISTS school_registrations_self_insert ON school_registrations;
CREATE POLICY school_registrations_self_insert ON school_registrations
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND lower(email) = lower(auth.jwt() ->> 'email'));

-- The same when it is changed later: only the person it belongs to can put it on
-- another address, and only on their own.
CREATE OR REPLACE FUNCTION public.school_registrations_keep_owner()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  -- Nobody is signed in: it is the server or the SQL editor, and they may.
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;

  IF NEW.email IS NOT DISTINCT FROM OLD.email AND NEW.user_id IS NOT DISTINCT FROM OLD.user_id THEN RETURN NEW; END IF;

  IF (OLD.user_id = auth.uid() OR lower(OLD.email) = lower(auth.jwt() ->> 'email')) IS NOT TRUE THEN
    RAISE EXCEPTION 'Only the person who registered this school can change its sign-in' USING ERRCODE = '42501';
  END IF;
  IF (NEW.email IS DISTINCT FROM OLD.email AND lower(NEW.email) IS DISTINCT FROM lower(auth.jwt() ->> 'email'))
     OR (NEW.user_id IS DISTINCT FROM OLD.user_id AND NEW.user_id IS DISTINCT FROM auth.uid()) THEN
    RAISE EXCEPTION 'A school can only be put on your own sign-in' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS school_registrations_keep_owner ON school_registrations;
CREATE TRIGGER school_registrations_keep_owner
  BEFORE UPDATE ON school_registrations
  FOR EACH ROW EXECUTE FUNCTION public.school_registrations_keep_owner();

-- =====================================================================
-- 3. The photos of learners
-- =====================================================================
-- They lie at <id of the school>/<id of the learner>.webp. Only the school's
-- admin may add, replace or delete them, as in the app. Pages still show them,
-- because the bucket is public: whoever has the address of a photo can open it,
-- but nobody can ask for the list of addresses any more.

DO $$
DECLARE
  r RECORD;
  v_open TEXT;
BEGIN
  PERFORM set_config('close_open_access.photos', 'Closed for outsiders', false);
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
    USING (
      bucket_id = 'student-photos'
      AND split_part(name, '/', 1) IN (SELECT s.id::text FROM public.school_registrations s WHERE public.is_school_admin(s.id))
    )
    WITH CHECK (
      bucket_id = 'student-photos'
      AND split_part(name, '/', 1) IN (SELECT s.id::text FROM public.school_registrations s WHERE public.is_school_admin(s.id))
    );

  -- A rule for all buckets would still let people in.
  SELECT string_agg('"' || policyname || '"', ', ') INTO v_open FROM pg_policies
  WHERE schemaname = 'storage' AND tablename = 'objects' AND permissive = 'PERMISSIVE'
    AND COALESCE(qual, '') || COALESCE(with_check, '') NOT LIKE '%bucket_id%';
  IF v_open IS NOT NULL THEN
    PERFORM set_config('close_open_access.photos', 'NOT CLOSED YET. Look under Storage, Policies, at ' || v_open
      || ': it is for every bucket, so for the photos of learners too', false);
  END IF;
EXCEPTION WHEN insufficient_privilege THEN
  -- Nothing in this part was changed then.
  PERFORM set_config('close_open_access.photos', 'NOT CLOSED YET. This has to be done by hand: see "Photos of learners" in docs/app-redesign-plan.md ('
    || SQLERRM || ')', false);
END;
$$;

NOTIFY pgrst, 'reload schema';

SELECT 'Fee ledger, school codes, pocket money' AS what, 'Closed for outsiders' AS result
UNION ALL SELECT 'Registering a school', 'Only under one''s own address'
UNION ALL SELECT 'Photos of learners', current_setting('close_open_access.photos');
