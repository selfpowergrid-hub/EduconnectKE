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
REVOKE ALL ON FUNCTION public.ask_for_backup() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ask_for_backup() TO authenticated;

-- ---- Sending to the online database ----
--
-- supabase/migrations/20270127100000_school_copies.sql is the other side, and functions/online.js carries
-- what is made here to it. It goes in rounds: one round is everything that changed since the last one, as it
-- was at one moment.

-- What changed, in order. A line for each change, never the same line twice: a line that somebody else writes
-- while a round is made is not in that round, and stays for the next one.
CREATE TABLE IF NOT EXISTS school_computer.changed (
  seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tab text NOT NULL,
  key jsonb NOT NULL
);
-- One line: how far the online copy is.
CREATE TABLE IF NOT EXISTS school_computer.online (
  one boolean PRIMARY KEY DEFAULT true CHECK (one),
  key text, new_key text,                 -- the second one while it is being joined
  connected_at timestamptz,
  done_number integer NOT NULL DEFAULT 0, -- the last round that is there
  complete boolean NOT NULL DEFAULT false,
  sent_at timestamptz,                    -- everything up to this moment is there
  tried_at timestamptz, problem text,
  behind integer, behind_complete boolean, -- the online side had another last round than this computer
  send_again text[] NOT NULL DEFAULT '{}', -- tables that go as a whole with the next round
  refused jsonb NOT NULL DEFAULT '[]',
  compare jsonb,                          -- what both sides should have after the last round, until it is compared
  compared_at timestamptz, differences jsonb NOT NULL DEFAULT '[]', money jsonb NOT NULL DEFAULT '[]',
  photos text                             -- the photos that are there, as one short text
);
-- The round that is on its way.
CREATE TABLE IF NOT EXISTS school_computer.round (
  one boolean PRIMARY KEY DEFAULT true CHECK (one),
  id uuid NOT NULL DEFAULT gen_random_uuid(), number integer NOT NULL, first boolean NOT NULL, at timestamptz NOT NULL,
  parts integer NOT NULL, sent integer NOT NULL DEFAULT 0, tabs text[] NOT NULL, again text[] NOT NULL, compare jsonb
);
CREATE TABLE IF NOT EXISTS school_computer.round_parts (part integer PRIMARY KEY, body jsonb NOT NULL);

CREATE OR REPLACE FUNCTION school_computer.note_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_old jsonb;
  v_new jsonb;
BEGIN
  IF TG_OP <> 'INSERT' THEN v_old := (SELECT jsonb_object_agg(k, to_jsonb(OLD) -> k) FROM unnest(TG_ARGV[1:]) AS k); END IF;
  IF TG_OP <> 'DELETE' THEN v_new := (SELECT jsonb_object_agg(k, to_jsonb(NEW) -> k) FROM unnest(TG_ARGV[1:]) AS k); END IF;
  INSERT INTO school_computer.changed (tab, key) SELECT TG_ARGV[0], x FROM (VALUES (v_old), (v_new)) AS w(x) WHERE x IS NOT NULL GROUP BY x;
  RETURN NULL;
END $$;

-- On every table that is sent, also those that came with an update.
DO $$
DECLARE
  v_one record;
BEGIN
  FOR v_one IN SELECT * FROM school_copies.tables() LOOP
    IF v_one.keys IS NULL THEN RAISE EXCEPTION 'The table % has no key, so its changes cannot be sent', v_one.tab; END IF;
    EXECUTE format('CREATE OR REPLACE TRIGGER z_note_change AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION school_computer.note_change(%L, %s)',
      v_one.tab, v_one.tab, (SELECT string_agg(quote_literal(k), ', ') FROM unnest(v_one.keys) AS k));
  END LOOP;
END $$;
CREATE OR REPLACE TRIGGER z_note_change AFTER INSERT OR DELETE ON auth.users FOR EACH ROW EXECUTE FUNCTION school_computer.note_change('@sign-ins', 'id');
CREATE OR REPLACE TRIGGER z_note_change_2 AFTER UPDATE ON auth.users FOR EACH ROW
  WHEN ((OLD.email, OLD.encrypted_password, OLD.banned_until, OLD.raw_user_meta_data) IS DISTINCT FROM (NEW.email, NEW.encrypted_password, NEW.banned_until, NEW.raw_user_meta_data))
  EXECUTE FUNCTION school_computer.note_change('@sign-ins', 'id');

-- As long as there is no online copy, nobody needs the lines. The first round has everything anyway.
GRANT USAGE ON SCHEMA school_computer TO postgres;
GRANT SELECT ON school_computer.changed, school_computer.online TO postgres;
GRANT DELETE ON school_computer.changed TO postgres;
SET ROLE postgres;
SELECT cron.schedule('online-tidy', '15 22 * * *', 'DELETE FROM school_computer.changed WHERE NOT EXISTS (SELECT 1 FROM school_computer.online WHERE connected_at IS NOT NULL)');
RESET ROLE;

CREATE OR REPLACE FUNCTION school_computer.photos_now() RETURNS text LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT count(*) || ' ' || COALESCE(md5(string_agg(o.name || ' ' || COALESCE(o.metadata ->> 'size', ''), '|' ORDER BY o.name)), '') FROM storage.objects o WHERE o.bucket_id = 'student-photos'
$$;

-- What both sides should have, of everything that is sent.
CREATE OR REPLACE FUNCTION school_computer.all_fingerprints(p_photos boolean) RETURNS jsonb LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT jsonb_build_object(
    'tables', school_copies.fingerprints(r.id, (SELECT jsonb_agg(jsonb_build_object('tab', t.tab, 'cols', t.cols) ORDER BY t.tab) FROM school_copies.tables() t)
                || '[{"tab": "@sign-ins", "cols": []}]' || CASE WHEN p_photos THEN '[{"tab": "@photos", "cols": []}]' ELSE '[]' END::jsonb),
    'money', school_copies.money(r.id))
  FROM public.school_registrations r LIMIT 1
$$;

-- For functions/online.js: what there is to do. The comparing is due every night, or at the first chance after it.
CREATE OR REPLACE FUNCTION public.sending_state() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_on  school_computer.online;
  v_due boolean;
BEGIN
  SELECT * INTO v_on FROM school_computer.online;
  IF v_on.connected_at IS NULL THEN RETURN jsonb_build_object('connected', false); END IF;
  v_due := v_on.compared_at IS NULL OR v_on.compared_at < now() - interval '26 hours'
    OR (v_on.compared_at < now() - interval '12 hours' AND extract(hour FROM now() AT TIME ZONE 'Africa/Nairobi') >= 22);
  RETURN jsonb_build_object(
    'connected', true, 'key', v_on.key, 'behind', v_on.behind, 'compare_due', v_due, 'to_compare', v_on.compare IS NOT NULL,
    'photos_due', v_on.complete AND v_on.photos IS DISTINCT FROM school_computer.photos_now(),
    'round_due', NOT v_on.complete OR v_on.send_again <> '{}' OR v_due OR v_on.sent_at < now() - interval '10 minutes' OR EXISTS (SELECT 1 FROM school_computer.changed),
    'round', (SELECT to_jsonb(r) - '{one,tabs,again,compare}'::text[] FROM school_computer.round r));
END $$;

-- The online side said how far it is. When that is not where this computer thinks it is, one of the two was
-- put back from a backup, or a second computer sends as well. Then nothing is sent before an administrator
-- has looked.
CREATE OR REPLACE FUNCTION public.sending_hello(p_last_number integer, p_last_round uuid, p_complete boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_on    school_computer.online;
  v_round school_computer.round;
BEGIN
  SELECT * INTO v_on FROM school_computer.online FOR UPDATE;
  SELECT * INTO v_round FROM school_computer.round;
  IF v_round.id = p_last_round THEN
    PERFORM public.sending_done(v_round.id, NULL);
  ELSIF p_last_number = v_on.done_number AND p_complete = v_on.complete THEN
    UPDATE school_computer.online SET behind = NULL, behind_complete = NULL WHERE one;
  ELSE
    -- What was on its way, and how the tables compare, has to be found out again.
    UPDATE school_computer.online SET behind = p_last_number, behind_complete = p_complete, compare = NULL,
      send_again = ARRAY(SELECT DISTINCT unnest(send_again || COALESCE(v_round.tabs, '{}'))),
      compared_at = CASE WHEN behind IS NOT DISTINCT FROM p_last_number THEN compared_at END,
      differences = CASE WHEN behind IS NOT DISTINCT FROM p_last_number THEN differences ELSE '[]' END
    WHERE one;
    DELETE FROM school_computer.round WHERE one;
    DELETE FROM school_computer.round_parts WHERE true;
  END IF;
  UPDATE school_computer.online SET tried_at = now() WHERE one;
  RETURN public.sending_state();
END $$;

-- Makes the next round. Everything in it is from one moment: PostgREST starts this in a transaction that sees
-- only that.
CREATE OR REPLACE FUNCTION public.sending_make_round() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET timezone = 'UTC'
  SET default_transaction_isolation = 'repeatable read' SET statement_timeout = '30min' AS $$
DECLARE
  v_big    constant integer := 1500000; -- letters in one part, before it is made smaller
  v_on     school_computer.online;
  v_school uuid := (SELECT id FROM public.school_registrations LIMIT 1);
  v_one    record;
  v_skip   text[];
  v_whole  boolean;
  v_due    boolean := (public.sending_state() ->> 'compare_due')::boolean;
BEGIN
  IF current_setting('transaction_isolation') <> 'repeatable read' THEN RAISE EXCEPTION 'A round has to be from one moment'; END IF;
  SELECT * INTO v_on FROM school_computer.online FOR UPDATE;
  IF v_on.connected_at IS NULL OR v_on.behind IS NOT NULL OR EXISTS (SELECT 1 FROM school_computer.round) THEN RETURN public.sending_state(); END IF;

  CREATE TEMP TABLE pieces (n serial, tab text, size bigint, body jsonb) ON COMMIT DROP;
  CREATE TEMP TABLE keys ON COMMIT DROP AS SELECT DISTINCT c.tab, c.key FROM school_computer.changed c;

  v_whole := NOT v_on.complete OR '@sign-ins' = ANY (v_on.send_again);
  INSERT INTO pg_temp.pieces (tab, size, body)
  SELECT '@sign-ins', 0, jsonb_build_object('people', jsonb_agg(CASE WHEN u.id IS NULL THEN jsonb_build_object('id', w.id, 'gone', true)
    ELSE jsonb_build_object('id', u.id, 'email', u.email, 'password', u.encrypted_password, 'banned_until', u.banned_until, 'about', u.raw_user_meta_data) END))
  FROM (SELECT (k.key ->> 'id')::uuid AS id FROM pg_temp.keys k WHERE k.tab = '@sign-ins' UNION SELECT a.id FROM auth.users a WHERE v_whole) w LEFT JOIN auth.users u ON u.id = w.id
  HAVING count(*) > 0;

  FOR v_one IN SELECT * FROM school_copies.tables() t ORDER BY t.tab = 'marks', t.tab LOOP
    v_whole := NOT v_on.complete OR v_one.tab = ANY (v_on.send_again);
    CONTINUE WHEN NOT v_whole AND NOT EXISTS (SELECT 1 FROM pg_temp.keys k WHERE k.tab = v_one.tab);
    v_skip := ARRAY(SELECT a.attname::text FROM pg_catalog.pg_attribute a WHERE a.attrelid = format('public.%I', v_one.tab)::regclass AND a.attnum > 0 AND NOT a.attisdropped AND a.attname <> ALL (v_one.cols));
    IF v_whole THEN
      EXECUTE format($q$
        INSERT INTO pg_temp.pieces (tab, size, body)
        SELECT $2, sum(w.size), jsonb_build_object('tab', $2, 'cols', $3, 'rows', jsonb_agg(w.r))
        FROM (SELECT x.r, x.size, sum(x.size) OVER (ROWS UNBOUNDED PRECEDING) / $5 AS bin
              FROM (SELECT y.r, octet_length(y.r::text) AS size FROM (SELECT to_jsonb(t) - $4 AS r FROM public.%I t WHERE %s) y) x) w
        GROUP BY w.bin ORDER BY w.bin$q$, v_one.tab, v_one.mine) USING v_school, v_one.tab, v_one.cols, v_skip, v_big;
      -- The online side empties the table first, also when nothing is left here. Before the first copy they
      -- are all empty, but for the line of the school itself.
      IF v_on.complete OR v_one.tab = 'school_registrations' THEN
        INSERT INTO pg_temp.pieces (tab, size, body) VALUES (v_one.tab, 0, jsonb_build_object('tab', v_one.tab, 'cols', v_one.cols, 'whole', true, 'rows', '[]'::jsonb));
      END IF;
    ELSE
      EXECUTE format($q$
        INSERT INTO pg_temp.pieces (tab, size, body)
        SELECT $2, octet_length(w.keys::text) + octet_length(w.rows::text), jsonb_build_object('tab', $2, 'cols', $3, 'keys', w.keys, 'rows', w.rows)
        FROM (SELECT c.keys, COALESCE((SELECT jsonb_agg(to_jsonb(t) - $4) FROM public.%I t JOIN jsonb_populate_recordset(NULL::public.%1$I, c.keys) k ON %s WHERE %s), '[]') AS rows
              FROM (SELECT jsonb_agg(n.key) AS keys FROM (SELECT k.key, (row_number() OVER () - 1) / 1000 AS bin FROM pg_temp.keys k WHERE k.tab = $2) n GROUP BY n.bin) c) w$q$,
        v_one.tab, school_copies.same_row(v_one.keys), v_one.mine) USING v_school, v_one.tab, v_one.cols, v_skip;
    END IF;
  END LOOP;

  INSERT INTO school_computer.round_parts (part, body)
  SELECT dense_rank() OVER (ORDER BY w.bin) - 1, w.body FROM (
    SELECT p.bin, jsonb_build_object('people', COALESCE((jsonb_agg(p.body -> 'people') FILTER (WHERE p.tab = '@sign-ins')) -> 0, '[]'), 'tables', COALESCE(jsonb_agg(p.body ORDER BY p.n) FILTER (WHERE p.tab <> '@sign-ins'), '[]')) AS body
    FROM (SELECT q.*, floor(sum(q.size) OVER (ORDER BY q.n) / v_big) AS bin FROM pg_temp.pieces q) p GROUP BY p.bin) w;
  IF NOT FOUND THEN INSERT INTO school_computer.round_parts VALUES (0, '{"people": [], "tables": []}'); END IF; -- nothing changed: that is news too

  INSERT INTO school_computer.round (number, first, at, parts, tabs, again, compare)
  SELECT v_on.done_number + 1, NOT v_on.complete, now(), (SELECT count(*) FROM school_computer.round_parts), ARRAY(SELECT DISTINCT p.tab FROM pg_temp.pieces p), v_on.send_again,
    CASE WHEN v_due THEN school_computer.all_fingerprints(v_on.complete AND v_on.photos IS NOT DISTINCT FROM school_computer.photos_now()) END;
  UPDATE school_computer.online SET compare = NULL WHERE one;
  DELETE FROM school_computer.changed WHERE true;
  RETURN public.sending_state();
END $$;

CREATE OR REPLACE FUNCTION public.sending_part(p_part integer) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p.body FROM school_computer.round_parts p WHERE p.part = p_part
$$;
CREATE OR REPLACE FUNCTION public.sending_part_sent(p_round uuid, p_sent integer) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  UPDATE school_computer.round SET sent = p_sent WHERE id = p_round;
  UPDATE school_computer.online SET tried_at = now(), problem = NULL WHERE one;
$$;

-- The round is there. Empty when that was found out later: p_refused, the sign-ins that were not taken.
CREATE OR REPLACE FUNCTION public.sending_done(p_round uuid, p_refused jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_round school_computer.round;
BEGIN
  DELETE FROM school_computer.round WHERE id = p_round RETURNING * INTO v_round;
  IF NOT FOUND THEN RETURN; END IF;
  DELETE FROM school_computer.round_parts WHERE true;
  UPDATE school_computer.online SET done_number = v_round.number, complete = true, sent_at = v_round.at, problem = NULL, tried_at = now(), behind = NULL, behind_complete = NULL,
    send_again = ARRAY(SELECT x FROM unnest(send_again) AS x WHERE x <> ALL (v_round.again)), refused = COALESCE(p_refused, refused), compare = v_round.compare
  WHERE one;
END $$;

-- What both sides should have: after the last round, or as it is now when the online side is somewhere else.
CREATE OR REPLACE FUNCTION public.sending_to_compare() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
  SET default_transaction_isolation = 'repeatable read' SET statement_timeout = '30min' AS $$
BEGIN
  RETURN (SELECT CASE WHEN o.behind IS NULL THEN o.compare ELSE school_computer.all_fingerprints(true) END FROM school_computer.online o);
END $$;
CREATE OR REPLACE FUNCTION public.sending_compared(p_answer jsonb) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  UPDATE school_computer.online SET compare = NULL, compared_at = now(), differences = p_answer -> 'differences', money = p_answer -> 'money' WHERE one;
$$;
CREATE OR REPLACE FUNCTION public.sending_photos() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object('sum', school_computer.photos_now(), 'all', COALESCE(jsonb_agg(jsonb_build_object('name', o.name, 'size', o.metadata -> 'size')), '[]')) FROM storage.objects o WHERE o.bucket_id = 'student-photos'
$$;
CREATE OR REPLACE FUNCTION public.sending_photos_done(p_sum text) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  UPDATE school_computer.online SET photos = p_sum WHERE one;
$$;
CREATE OR REPLACE FUNCTION public.sending_problem(p_problem text) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  UPDATE school_computer.online SET problem = left(p_problem, 500), tried_at = now() WHERE one;
$$;

-- Joining. The key is made here and kept before anything is asked, so that a lost answer does no harm.
CREATE OR REPLACE FUNCTION public.sending_new_key() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_key text;
BEGIN
  INSERT INTO school_computer.online DEFAULT VALUES ON CONFLICT DO NOTHING;
  UPDATE school_computer.online SET new_key = COALESCE(new_key, encode(sha256(uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid())), 'hex')) WHERE one RETURNING new_key INTO v_key;
  RETURN jsonb_build_object('key', v_key, 'school', (SELECT id FROM public.school_registrations LIMIT 1));
END $$;
CREATE OR REPLACE FUNCTION public.sending_connected(p_school_code text, p_login_code text) RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  UPDATE school_computer.online SET key = new_key, new_key = NULL, connected_at = now(), problem = NULL WHERE new_key IS NOT NULL;
  UPDATE public.school_registrations SET school_code = p_school_code, login_code = p_login_code WHERE true;
$$;

-- The button "Make the online copy the same". Only an administrator decides that, after seeing what differs.
CREATE OR REPLACE FUNCTION public.send_online_again() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_on school_computer.online;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.my_schools('settings')) THEN RAISE EXCEPTION 'Only an administrator can do this' USING ERRCODE = '42501'; END IF;
  SELECT * INTO v_on FROM school_computer.online FOR UPDATE;
  IF v_on.connected_at IS NULL OR v_on.compared_at IS NULL THEN RAISE EXCEPTION 'Both sides have not been compared yet'; END IF;
  UPDATE school_computer.online SET done_number = COALESCE(behind, done_number), complete = COALESCE(behind_complete, complete), behind = NULL, behind_complete = NULL,
    send_again = ARRAY(SELECT DISTINCT x FROM unnest(send_again || ARRAY(SELECT d ->> 'tab' FROM jsonb_array_elements(differences) AS d)) AS x WHERE x <> '@photos'),
    photos = CASE WHEN differences @> '[{"tab": "@photos"}]' THEN NULL ELSE photos END,
    compared_at = NULL
  WHERE one;
END $$;

-- What the page "This computer" shows.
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
    'backups', (SELECT COALESCE(jsonb_agg(to_jsonb(b) ORDER BY b.id DESC), '[]') FROM (SELECT * FROM school_computer.backups ORDER BY id DESC LIMIT 14) b),
    'online', (SELECT jsonb_build_object(
        'connected_at', o.connected_at, 'complete', o.complete, 'sent_at', o.sent_at, 'tried_at', o.tried_at, 'problem', o.problem, 'behind', o.behind IS NOT NULL, 'refused', o.refused,
        'compared_at', o.compared_at, 'differences', o.differences, 'money', o.money,
        'waiting', (SELECT count(*) FROM (SELECT DISTINCT c.tab, c.key FROM school_computer.changed c) w),
        'round', (SELECT jsonb_build_object('parts', r.parts, 'sent', r.sent, 'at', r.at) FROM school_computer.round r))
      FROM school_computer.online o WHERE o.connected_at IS NOT NULL)
  );
END $$;

REVOKE ALL ON FUNCTION public.sending_state(), public.sending_hello(integer, uuid, boolean), public.sending_make_round(), public.sending_part(integer), public.sending_part_sent(uuid, integer),
  public.sending_done(uuid, jsonb), public.sending_to_compare(), public.sending_compared(jsonb), public.sending_photos(), public.sending_photos_done(text), public.sending_problem(text),
  public.sending_new_key(), public.sending_connected(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sending_state(), public.sending_hello(integer, uuid, boolean), public.sending_make_round(), public.sending_part(integer), public.sending_part_sent(uuid, integer),
  public.sending_done(uuid, jsonb), public.sending_to_compare(), public.sending_compared(jsonb), public.sending_photos(), public.sending_photos_done(text), public.sending_problem(text),
  public.sending_new_key(), public.sending_connected(text, text) TO service_role;
REVOKE ALL ON FUNCTION public.get_school_computer(), public.send_online_again() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_school_computer(), public.send_online_again() TO authenticated;
