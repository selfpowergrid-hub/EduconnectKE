-- Who may open the photo of a learner.
--
-- The photos are in the storage folder student-photos. It is public: whoever has the address of
-- a photo can open it, without a sign-in, for as long as the photo is there. The next migration,
-- 20270111100000, closes the folder. From then on the app asks for an address that works for an
-- hour, and the database decides here who gets one: whoever may see that learner anyway.
--
--   People, Academics, Finance, Sports     every learner of the school
--   a teacher                              the learners in their classes
--   a coach                                the athletes in their squads, and on their team lists
--
-- Who may add, change and remove a photo stays as it was: whoever may change learners.
--
-- ORDER. Run this one BEFORE the new version of the app and of the server function parent-portal
-- are released. It only adds, and the version of today goes on working with it.
--
-- Safe to run again. After running 20261225130000 again, run this one again too: that one takes
-- away every rule for the photos.
-- To take it back: supabase/undo/20270110100000_who_opens_photos.sql.

-- The photos that they may open. A file that belongs to no learner is for nobody.
-- It is a list, so that one request for a whole class works this out once, not for each photo.
CREATE OR REPLACE FUNCTION public.my_photos()
RETURNS SETOF TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT s.photo_path FROM students s
  WHERE s.photo_path <> ''
    AND (s.school_id IN (SELECT public.my_schools('people.see', 'academics.see', 'finance.see', 'sports.see'))
      OR s.id IN (SELECT public.learners_in_my_classes())
      OR s.id IN (SELECT m.student_id FROM sport_squad_members m
                  WHERE m.left_on IS NULL AND m.squad_id IN (SELECT public.sport_my_squads()))
      OR s.id IN (SELECT e.student_id FROM sport_entries e JOIN sport_fixtures f ON f.id = e.fixture_id
                  WHERE f.squad_id IN (SELECT public.sport_my_squads())))
$$;
REVOKE ALL ON FUNCTION public.my_photos() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_photos() TO authenticated;

DO $$
BEGIN
  IF to_regclass('storage.objects') IS NULL THEN RETURN; END IF;
  DROP POLICY IF EXISTS "student-photos to look at" ON storage.objects;
  CREATE POLICY "student-photos to look at" ON storage.objects
    FOR SELECT TO authenticated
    USING (bucket_id = 'student-photos' AND name IN (SELECT public.my_photos()));
EXCEPTION WHEN insufficient_privilege THEN
  RAISE WARNING 'The rule for the photos could not be made from here (%). Do it by hand: "Photos of learners" in docs/app-redesign-plan.md says how.', SQLERRM;
END;
$$;

NOTIFY pgrst, 'reload schema';

SELECT 'Who may open a photo' AS what,
       CASE WHEN to_regclass('storage.objects') IS NULL THEN 'There are no stored files here'
            WHEN EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'student-photos to look at')
            THEN 'Done: whoever may see that learner'
            ELSE 'NOT DONE: do it by hand, see "Photos of learners" in docs/app-redesign-plan.md' END AS result;
