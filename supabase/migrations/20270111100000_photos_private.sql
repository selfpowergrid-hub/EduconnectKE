-- The photos of learners are no longer open to whoever has the address.
--
-- It makes the storage folder student-photos private. The old addresses stop working. A copy can
-- stay with the browser that opened it, and for a while with the network that delivers the files.
--
-- ORDER. Run it AFTER 20270110100000, and after the new version of the app and of the server
-- function parent-portal are released. A page of the older version that is still open shows the
-- first letters of a name instead of the photo, until it is loaded again.
--
-- It deletes nothing. Safe to run again.
-- To take it back: supabase/undo/20270111100000_photos_private.sql.

DO $$
BEGIN
  PERFORM set_config('photos_private.result', 'There are no stored files here', false);
  IF to_regclass('storage.buckets') IS NULL THEN RETURN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'student-photos to look at') THEN
    RAISE EXCEPTION 'Run 20270110100000_who_opens_photos.sql first';
  END IF;
  UPDATE storage.buckets SET public = false WHERE id = 'student-photos';
  -- An update that the rules of the folders stop changes no row, and says nothing.
  PERFORM set_config('photos_private.result', CASE WHEN EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'student-photos' AND NOT public) THEN 'Private'
    ELSE 'NOT CLOSED. Do it by hand: in the dashboard, under Storage, edit student-photos and switch off "Public bucket"' END, false);
EXCEPTION WHEN insufficient_privilege THEN
  PERFORM set_config('photos_private.result', 'NOT CLOSED. Do it by hand: in the dashboard, under Storage, edit student-photos and switch off "Public bucket" (' || SQLERRM || ')', false);
END;
$$;

SELECT 'Photos of learners' AS what, current_setting('photos_private.result') AS result;
