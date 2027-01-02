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

-- ---- The backups, and what the page "This computer" shows ----

CREATE TABLE IF NOT EXISTS school_computer.backups (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  asked_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  ended_at timestamptz,
  state text NOT NULL DEFAULT 'asked' CHECK (state IN ('asked', 'running', 'done', 'failed')),
  drive text,      -- the USB drive that it is on; empty: only on this computer
  megabytes integer,
  about text,      -- how many learners and payments are in it
  problem text
);
-- One line: what the computer said about itself in the last minute.
CREATE TABLE IF NOT EXISTS school_computer.facts (
  one boolean PRIMARY KEY DEFAULT true CHECK (one),
  drive text, version text, room integer, disk_locked boolean, put_back timestamptz, seen_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON school_computer.backups, school_computer.facts TO postgres;

CREATE OR REPLACE FUNCTION public.get_school_computer() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.my_schools('settings')) THEN
    RAISE EXCEPTION 'Only an administrator can look at this' USING ERRCODE = '42501';
  END IF;
  RETURN jsonb_build_object(
    'now', now(),
    'facts', (SELECT to_jsonb(f) - 'one' FROM school_computer.facts f),
    'last', (SELECT to_jsonb(b) FROM school_computer.backups b WHERE b.state = 'done' ORDER BY b.id DESC LIMIT 1),
    'last_on_drive', (SELECT to_jsonb(b) FROM school_computer.backups b WHERE b.state = 'done' AND b.drive IS NOT NULL ORDER BY b.id DESC LIMIT 1),
    'backups', (SELECT COALESCE(jsonb_agg(to_jsonb(b) ORDER BY b.id DESC), '[]') FROM (SELECT * FROM school_computer.backups ORDER BY id DESC LIMIT 14) b)
  );
END $$;

-- The button "Make a backup now". The computer looks once a minute whether someone pressed it.
CREATE OR REPLACE FUNCTION public.ask_for_backup() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.my_schools('settings')) THEN
    RAISE EXCEPTION 'Only an administrator can do this' USING ERRCODE = '42501';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('school_computer.backups'));
  IF NOT EXISTS (SELECT 1 FROM school_computer.backups WHERE state IN ('asked', 'running')) THEN
    INSERT INTO school_computer.backups DEFAULT VALUES;
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.get_school_computer(), public.ask_for_backup() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_school_computer(), public.ask_for_backup() TO authenticated;
