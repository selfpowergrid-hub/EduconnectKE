-- Takes back 20270110100000_who_opens_photos.sql: only whoever may change learners can ask for
-- the address of a photo, as before it.
--
-- Not a migration. Run it by hand in the SQL editor. First make the folder public again with
-- supabase/undo/20270111100000_photos_private.sql, or everyone else sees no photos. No photo is lost.

DO $$
BEGIN
  IF to_regclass('storage.buckets') IS NULL THEN RETURN; END IF;
  IF EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'student-photos' AND NOT public) THEN
    RAISE EXCEPTION 'The folder is private. Run supabase/undo/20270111100000_photos_private.sql first';
  END IF;
  DROP POLICY IF EXISTS "student-photos to look at" ON storage.objects;
END;
$$;

DROP FUNCTION IF EXISTS public.my_photos();

NOTIFY pgrst, 'reload schema';
