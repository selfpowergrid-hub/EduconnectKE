-- Student photos: store the binary in Supabase Storage and a short path on the row.
-- Files live at: student-photos/<school_id>/<student_id>.webp
-- Client-side resize + WebP keeps each file ~25-40 KB regardless of source camera.

ALTER TABLE students ADD COLUMN IF NOT EXISTS photo_path TEXT;

-- =================================================================
-- IMPORTANT: Run the steps below in the Supabase dashboard, not here.
-- The Storage bucket and its policies are configured through the
-- Storage UI / API, not through plain table SQL.
-- =================================================================
--
-- 1. Dashboard → Storage → New bucket
--    Name:   student-photos
--    Public: YES (so <img src> works without signed URLs; paths use
--            the student's UUID which is unguessable anyway)
--
-- 2. Dashboard → Storage → student-photos → Policies → New policy
--    Run the policies below in the SQL editor *as a single block*:

/*
-- The rules that stood here let any signed-in person of any school replace or delete a
-- photo. 20261225120000_close_open_access.sql and 20261225130000_roles_and_departments.sql
-- take them away and make the right one. By hand: "Photos of learners" in
-- docs/app-redesign-plan.md.
*/
