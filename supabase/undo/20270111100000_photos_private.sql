-- Takes back 20270111100000_photos_private.sql: whoever has the address of a photo can open it
-- again, without a sign-in. Needed when the older version of the app has to come back.
--
-- Not a migration. Run it by hand in the SQL editor.

UPDATE storage.buckets SET public = true WHERE id = 'student-photos';
