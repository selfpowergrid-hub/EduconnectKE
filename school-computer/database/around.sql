-- What a school computer needs besides its tables: the folder of the photos and who opens it (as in
-- supabase/migrations/20270111100000_photos_private.sql), the timers of Transport, and that there is one
-- school. Runs after start.sql, as supabase_admin.

INSERT INTO storage.buckets (id, name, public) VALUES ('student-photos', 'student-photos', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "student-photos by the school" ON storage.objects;
CREATE POLICY "student-photos by the school" ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'student-photos' AND split_part(name, '/', 1) IN (SELECT s::text FROM public.my_schools('people.edit') s))
  WITH CHECK (bucket_id = 'student-photos' AND split_part(name, '/', 1) IN (SELECT s::text FROM public.my_schools('people.edit') s));

DROP POLICY IF EXISTS "student-photos to look at" ON storage.objects;
CREATE POLICY "student-photos to look at" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'student-photos' AND name IN (SELECT public.my_photos()));

CREATE EXTENSION IF NOT EXISTS pg_cron;
SET ROLE postgres;
SELECT cron.schedule('transport-watch', '* * * * *', 'SELECT public.transport_watch()');
SELECT cron.schedule('transport-tidy', '30 22 * * *', $cron$SELECT public.transport_tidy(); DELETE FROM cron.job_run_details WHERE end_time < now() - interval '7 days'$cron$);
RESET ROLE;

-- This computer is the home of one school. Online, anyone who signs in may add theirs.
CREATE OR REPLACE FUNCTION school_computer.one_school() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('school_computer.one_school'));
  IF EXISTS (SELECT 1 FROM public.school_registrations) THEN
    RAISE EXCEPTION 'This computer already has its school. Ask its administrator to put you on the staff list';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION school_computer.one_school() FROM PUBLIC;
DROP TRIGGER IF EXISTS a_one_school ON public.school_registrations;
CREATE TRIGGER a_one_school BEFORE INSERT ON public.school_registrations FOR EACH ROW EXECUTE FUNCTION school_computer.one_school();

-- How long one question to the database may take. Online the limits are 8 and 3 seconds; a small or an
-- old computer that has just been switched on may need longer, and only the school is waiting for it.
ALTER ROLE authenticator SET statement_timeout = '5min';
ALTER ROLE authenticated SET statement_timeout = '60s';
ALTER ROLE anon SET statement_timeout = '30s';
