-- The online copy of a school that keeps its records on its own computer (docs/offline-plan.md, step 4).
--
-- The school computer writes down what changed, and sends it when there is internet. This is the side that
-- takes it in, through the server function school-copy:
--   links    which school has a computer of its own, and how far its copy is
--   codes    an administrator makes one online and types it in on the school computer. That joins the two
--   parts    what has come of a round that is not complete yet. Nothing of it shows before the last part is
--            there, and then all of it at once
--   people   which sign-ins came from which school computer
--
-- A school computer has the same functions, for the list of tables and for comparing. It has no links, so
-- nothing else of this is used there.
--
-- A later migration with a new table for the schools ends with SELECT school_copies.guard_tables(); and its
-- table needs school_id and a primary key. Rows for all schools, as in payroll_rates, get a fixed id.

CREATE SCHEMA IF NOT EXISTS school_copies;
REVOKE ALL ON SCHEMA school_copies FROM PUBLIC;

CREATE TABLE IF NOT EXISTS school_copies.links (
  school_id    uuid PRIMARY KEY,
  key_hash     text NOT NULL UNIQUE,
  version      text,
  connected_at timestamptz NOT NULL DEFAULT now(),
  seen_at      timestamptz,
  last_number  integer NOT NULL DEFAULT 0,
  last_round   uuid,
  first_round  uuid,         -- the round that the first copy comes in
  filled_at    timestamptz,  -- when the first copy was complete
  figures_at   timestamptz,  -- everything up to this moment is here
  refused      jsonb NOT NULL DEFAULT '[]',
  compared_at  timestamptz,
  differences  jsonb NOT NULL DEFAULT '[]',
  money        jsonb NOT NULL DEFAULT '[]'
);
CREATE TABLE IF NOT EXISTS school_copies.codes (
  code_hash text PRIMARY KEY,
  school_id uuid NOT NULL,
  made_by   uuid,
  made_at   timestamptz NOT NULL DEFAULT now(),
  used_at   timestamptz,
  used_with text
);
CREATE TABLE IF NOT EXISTS school_copies.parts (
  school_id uuid NOT NULL,
  round     uuid NOT NULL,
  part      integer NOT NULL,
  body      jsonb,
  PRIMARY KEY (school_id, round, part)
);
CREATE TABLE IF NOT EXISTS school_copies.people (
  user_id   uuid PRIMARY KEY,
  school_id uuid NOT NULL
);
CREATE INDEX IF NOT EXISTS people_school ON school_copies.people (school_id);
ALTER TABLE school_copies.links ENABLE ROW LEVEL SECURITY;
ALTER TABLE school_copies.codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE school_copies.parts ENABLE ROW LEVEL SECURITY;
ALTER TABLE school_copies.people ENABLE ROW LEVEL SECURITY;

-- ---- What is sent ----

CREATE OR REPLACE FUNCTION school_copies.is_logged_online(p_entity text, p_row jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
  SELECT p_entity = 'transport_alerts' OR (p_entity = 'transport_absences' AND p_row ->> 'told_by' IS NOT NULL)
$$;

-- Every table of a school, but for those whose home is online: the trips of the buses, and what parents do.
--   keys  the columns that name a row
--   cols  what is sent. Not what the database works out itself, and not what belongs to the online side:
--         the plan and the codes of the school, and whether a family has used its bus code
--   mine  which rows belong to the school $1, for the table as t
CREATE OR REPLACE FUNCTION school_copies.tables() RETURNS TABLE (tab text, keys text[], cols text[], mine text)
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH each AS (
    SELECT c.oid, c.relname::text AS tab,
      ARRAY(SELECT a.attname::text FROM pg_catalog.pg_attribute a WHERE a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped AND a.attgenerated = '' ORDER BY a.attnum) AS cols,
      (SELECT ARRAY(SELECT a.attname::text FROM unnest(i.indkey::int2[]) WITH ORDINALITY AS k(n, place) JOIN pg_catalog.pg_attribute a ON a.attrelid = c.oid AND a.attnum = k.n ORDER BY k.place)
       FROM pg_catalog.pg_index i WHERE i.indrelid = c.oid AND i.indisprimary) AS keys
    FROM pg_catalog.pg_class c
    WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
      AND c.relname NOT IN ('parent_tries', 'transport_alerts', 'transport_trips', 'transport_trip_events', 'transport_trip_learners', 'transport_trip_points', 'transport_trip_stops')
  )
  SELECT e.tab,
    CASE e.tab WHEN 'role_levels' THEN ARRAY['school_id', 'role', 'department'] ELSE e.keys END,
    ARRAY(SELECT x FROM unnest(e.cols) WITH ORDINALITY AS c(x, n)
          WHERE NOT (e.tab = 'school_registrations' AND x IN ('plan', 'plan_expires_at', 'subscription_cost', 'school_code', 'login_code'))
            AND NOT (e.tab = 'transport_parent_codes' AND x IN ('used_at', 'wrong', 'wrong_since'))
          ORDER BY n),
    CASE e.tab
      WHEN 'school_registrations' THEN 't.id = $1'
      WHEN 'marks' THEN 'EXISTS (SELECT 1 FROM public.students s WHERE s.id = t.student_id AND s.school_id = $1)'
      WHEN 'transport_absences' THEN 't.school_id = $1 AND t.told_by IS NULL' -- the others were typed by a parent
      -- The same for what the log says about that, and about the alerts of the buses.
      WHEN 'fee_audit_logs' THEN 't.school_id = $1 AND NOT school_copies.is_logged_online(t.entity, COALESCE(t.after, t.before))'
      ELSE 't.school_id = $1'
    END
  FROM each e
  WHERE 'school_id' = ANY (e.cols) OR e.tab IN ('school_registrations', 'marks')
  ORDER BY e.tab
$$;

-- t.a = k.a AND t.b = k.b
CREATE OR REPLACE FUNCTION school_copies.same_row(p_keys text[]) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT string_agg(format('t.%1$I = k.%1$I', x), ' AND ') FROM unnest(p_keys) AS x
$$;

-- How many rows each table has, and one sum over everything in them. Two tables with the same rows give the
-- same, whatever order they are in. p_tabs: [{ tab, cols }], and '@sign-ins' and '@photos'.
CREATE OR REPLACE FUNCTION school_copies.fingerprints(p_school uuid, p_tabs jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SET search_path = '' SET timezone = 'UTC' AS $$
DECLARE
  v_one  record;
  v_from text;
  v_row  text;
  v_n    bigint;
  v_sum  numeric;
  v_all  jsonb := '[]';
BEGIN
  FOR v_one IN
    SELECT w ->> 'tab' AS tab, ARRAY(SELECT jsonb_array_elements_text(w -> 'cols')) AS cols, t.mine
    FROM jsonb_array_elements(p_tabs) AS w LEFT JOIN school_copies.tables() t ON t.tab = w ->> 'tab'
  LOOP
    IF v_one.tab = '@sign-ins' THEN
      v_from := 'auth.users t WHERE t.id IN (SELECT s.auth_user_id FROM public.staff s WHERE s.school_id = $1 UNION SELECT r.user_id FROM public.school_registrations r WHERE r.id = $1)';
      v_row := 'jsonb_build_object(''id'', t.id)'; -- an address that could not be sent is said by itself: refused
    ELSIF v_one.tab = '@photos' THEN
      v_from := 'storage.objects t WHERE t.bucket_id = ''student-photos'' AND split_part(t.name, ''/'', 1) = $1::text';
      v_row := 'jsonb_build_object(''name'', t.name, ''size'', t.metadata -> ''size'')';
    ELSIF v_one.mine IS NULL THEN
      RAISE EXCEPTION 'There is no table % here', v_one.tab USING ERRCODE = '42P01';
    ELSE
      v_from := format('public.%I t WHERE %s', v_one.tab, v_one.mine);
      v_row := format('to_jsonb(t) - %L::text[]', ARRAY(
        SELECT a.attname::text FROM pg_catalog.pg_attribute a
        WHERE a.attrelid = format('public.%I', v_one.tab)::regclass AND a.attnum > 0 AND NOT a.attisdropped AND a.attname <> ALL (v_one.cols)));
    END IF;
    EXECUTE format('SELECT count(*), COALESCE(sum((''x'' || left(md5((%s)::text), 15))::bit(60)::bigint::numeric), 0) FROM %s', v_row, v_from) INTO v_n, v_sum USING p_school;
    v_all := v_all || jsonb_build_object('tab', v_one.tab, 'cols', to_jsonb(v_one.cols), 'rows', v_n, 'sum', v_sum::text);
  END LOOP;
  RETURN v_all;
END $$;

-- The totals that a bursar knows.
CREATE OR REPLACE FUNCTION school_copies.money(p_school uuid) RETURNS jsonb LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT jsonb_agg(jsonb_build_object('what', w.what, 'amount', COALESCE(w.amount, 0)) ORDER BY w.n) FROM (VALUES
    (1, 'Fees billed', (SELECT sum(total) FROM public.fee_invoices WHERE school_id = p_school AND status <> 'cancelled')),
    (2, 'Fees received', (SELECT sum(amount) FROM public.fee_payments WHERE school_id = p_school AND status = 'active')),
    (3, 'Discounts and waivers', (SELECT sum(amount) FROM public.fee_adjustments WHERE school_id = p_school AND status = 'active')),
    (4, 'Paid to suppliers', (SELECT sum(amount) FROM public.supplier_payments WHERE school_id = p_school AND status = 'active')),
    (5, 'Other payments', (SELECT sum(amount) FROM public.expense_vouchers WHERE school_id = p_school AND status = 'active')),
    (6, 'Pocket money kept', (SELECT sum(CASE kind WHEN 'deposit' THEN amount ELSE -amount END) FROM public.pocket_money_txns WHERE school_id = p_school AND status = 'active'))
  ) AS w(n, what, amount)
$$;

-- ---- Online, a school with its own computer can only look ----

CREATE OR REPLACE FUNCTION public.is_copied_school(p_school uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM school_copies.links l WHERE l.school_id = p_school)
$$;
REVOKE ALL ON FUNCTION public.is_copied_school(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_copied_school(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION school_copies.only_at_school() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_row    record;
  v_school uuid;
BEGIN
  IF TG_OP = 'DELETE' THEN v_row := OLD; ELSE v_row := NEW; END IF;
  -- Nobody is asking through the app: the SQL editor, or a timer of the database.
  IF COALESCE(current_setting('request.jwt.claims', true), '') = '' THEN RETURN v_row; END IF;

  IF TG_TABLE_NAME = 'marks' THEN
    SELECT s.school_id INTO v_school FROM public.students s WHERE s.id = v_row.student_id;
  ELSIF TG_TABLE_NAME = 'school_registrations' THEN
    v_school := v_row.id;
  ELSE
    v_school := v_row.school_id;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM school_copies.links l WHERE l.school_id = v_school) THEN RETURN v_row; END IF;

  -- What parents do stays online.
  IF TG_TABLE_NAME = 'transport_absences' THEN
    IF v_row.told_by IS NOT NULL THEN RETURN v_row; END IF;
  ELSIF TG_TABLE_NAME = 'fee_audit_logs' THEN
    IF school_copies.is_logged_online(v_row.entity, COALESCE(v_row.after, v_row.before)) THEN RETURN v_row; END IF;
  ELSIF TG_TABLE_NAME = 'transport_parent_codes' AND TG_OP = 'UPDATE' THEN
    IF NEW.code = OLD.code AND NEW.student_id = OLD.student_id THEN RETURN v_row; END IF;
  END IF;
  RAISE EXCEPTION 'This school keeps its records on its own computer, and what you see here is a copy. Change it at the school';
END $$;

CREATE OR REPLACE FUNCTION school_copies.guard_tables() RETURNS void LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_tab text;
BEGIN
  FOR v_tab IN SELECT t.tab FROM school_copies.tables() t
    WHERE NOT EXISTS (SELECT 1 FROM pg_catalog.pg_trigger g WHERE g.tgrelid = format('public.%I', t.tab)::regclass AND g.tgname = 'a_only_at_school')
  LOOP
    EXECUTE format('CREATE TRIGGER a_only_at_school BEFORE INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION school_copies.only_at_school()', v_tab);
  END LOOP;
END $$;
SELECT school_copies.guard_tables();

-- As it was (20261225130000), and two things for a school with its own computer. Nobody has the abilities to
-- change something, so the app does not offer it. And only the sign-in that came from the school runs it: a
-- school computer sends any email address that was typed there, also one that is of somebody else online.
CREATE OR REPLACE FUNCTION public.my_abilities() RETURNS TABLE(school_id uuid, ability text)
    LANGUAGE sql STABLE SECURITY DEFINER ROWS 15
    SET search_path TO 'public'
    AS $$
  WITH job AS (
    -- Whoever registered the school runs it.
    SELECT s.id AS school, s.departments, 'admin'::text AS role, NULL::uuid AS person
    FROM school_registrations s
    WHERE s.user_id = auth.uid()
       OR (lower(s.email) = lower(auth.jwt() ->> 'email') AND NOT EXISTS (SELECT 1 FROM school_copies.links k WHERE k.school_id = s.id))
    UNION
    SELECT s.id, s.departments, r.role, st.id
    FROM staff st
    JOIN school_registrations s ON s.id = st.school_id
    CROSS JOIN LATERAL unnest(st.app_roles) AS r(role)
    WHERE st.auth_user_id = auth.uid()
  )
  SELECT DISTINCT job.school, given.ability
  FROM job
  JOIN access_levels l ON l.department IN ('people', 'settings') OR l.department = ANY (job.departments)
  CROSS JOIN LATERAL unnest(l.abilities) AS given(ability)
  WHERE (job.role = 'admin'
     OR l.level = COALESCE(
          (SELECT o.level FROM staff_levels o WHERE o.staff_id = job.person AND o.school_id = job.school AND o.department = l.department),
          (
            SELECT r.level FROM role_levels r
            WHERE r.role = job.role AND r.department = l.department AND (r.school_id = job.school OR r.school_id IS NULL)
            ORDER BY r.school_id NULLS LAST -- what the school chose itself comes first
            LIMIT 1
          )
        ))
    AND (given.ability !~ '\.(edit|setup)$' OR NOT EXISTS (SELECT 1 FROM school_copies.links k WHERE k.school_id = job.school))
  UNION
  -- Anyone with a role is part of the school: its name, streams and subjects.
  SELECT job.school, 'member' FROM job
$$;

DROP POLICY IF EXISTS school_registrations_read ON public.school_registrations;
CREATE POLICY school_registrations_read ON public.school_registrations FOR SELECT TO authenticated USING (
  user_id = (SELECT auth.uid())
  OR (lower(email) = lower((SELECT auth.jwt() ->> 'email')) AND NOT public.is_copied_school(id))
  OR id IN (SELECT public.my_schools('settings'))
);

-- As it was, with "copy" for a school with its own computer: from when the figures are.
CREATE OR REPLACE FUNCTION public.get_my_access() RETURNS jsonb
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'public'
    AS $$
DECLARE
  v_school    school_registrations;
  v_person    staff;
  v_owner     BOOLEAN;
  v_abilities TEXT[];
BEGIN
  IF auth.uid() IS NULL THEN RETURN NULL; END IF;

  SELECT * INTO v_school FROM school_registrations s
  WHERE s.user_id = auth.uid()
     OR (lower(s.email) = lower(auth.jwt() ->> 'email') AND NOT EXISTS (SELECT 1 FROM school_copies.links k WHERE k.school_id = s.id))
  ORDER BY (s.user_id = auth.uid()) DESC NULLS LAST, s.created_at LIMIT 1;
  v_owner := FOUND;

  SELECT * INTO v_person FROM staff st
  WHERE st.auth_user_id = auth.uid() AND (NOT v_owner OR st.school_id = v_school.id) LIMIT 1;
  IF NOT v_owner THEN
    SELECT * INTO v_school FROM school_registrations s WHERE s.id = v_person.school_id;
    IF NOT FOUND THEN RETURN NULL; END IF;
    -- Their sign-in was taken away.
    IF v_person.app_roles = '{}' THEN
      RETURN jsonb_build_object('school', jsonb_build_object('id', v_school.id, 'school_name', v_school.school_name), 'roles', '[]'::jsonb, 'abilities', '[]'::jsonb);
    END IF;
  END IF;

  v_abilities := ARRAY(SELECT a.ability FROM public.my_abilities() a WHERE a.school_id = v_school.id ORDER BY a.ability);
  RETURN jsonb_build_object(
    -- The address, phone number and email of the school are printed on what it gives out.
    'school',    CASE WHEN 'settings' = ANY (v_abilities) THEN to_jsonb(v_school) ELSE jsonb_build_object(
                   'id', v_school.id, 'school_name', v_school.school_name, 'school_type', v_school.school_type, 'departments', v_school.departments, 'plan', v_school.plan,
                   'school_code', v_school.school_code, 'county', v_school.county, 'sub_county', v_school.sub_county, 'address', v_school.address, 'phone', v_school.phone, 'email', v_school.email) END,
    'person',    CASE WHEN v_person.id IS NOT NULL THEN jsonb_build_object('id', v_person.id, 'full_name', v_person.full_name, 'email', v_person.email) END,
    'roles',     to_jsonb(CASE WHEN v_owner THEN ARRAY['admin'] ELSE v_person.app_roles END),
    'abilities', to_jsonb(v_abilities),
    'classes',   COALESCE((SELECT jsonb_agg(jsonb_build_object('level_id', c.level_id, 'stream_id', c.stream_id, 'subject_id', c.subject_id)
                                            ORDER BY c.level_id, c.subject_id, c.stream_id)
                           FROM public.my_classes() c WHERE c.school_id = v_school.id), '[]'::jsonb),
    'copy',      (SELECT jsonb_build_object('complete', l.filled_at IS NOT NULL, 'figures_at', l.figures_at) FROM school_copies.links l WHERE l.school_id = v_school.id)
  );
END;
$$;

-- For the page of the parents: from when its figures are. Empty for a school that works online.
CREATE OR REPLACE FUNCTION public.school_copy_time(p_school uuid) RETURNS timestamptz LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT l.figures_at FROM school_copies.links l WHERE l.school_id = p_school
$$;

-- ---- Joining a school computer ----

-- The tables that an online school may have rows in before it is joined: what the app made when the school
-- registered, and what the page Getting started asks. The school computer has its own of these.
CREATE OR REPLACE FUNCTION school_copies.in_use(p_school uuid) RETURNS text LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
  v_one   record;
  v_found boolean;
BEGIN
  FOR v_one IN SELECT * FROM school_copies.tables() t
    WHERE t.tab NOT IN ('school_registrations', 'school_information', 'school_terms', 'fee_categories', 'bank_accounts', 'gl_accounts', 'voteheads', 'fee_settings',
                        'library_settings', 'sport_settings', 'store_settings', 'transport_settings', 'role_levels', 'grading_systems', 'aggregation_policies', 'streams', 'subjects',
                        'store_kinds', 'store_asset_kinds', 'store_rooms', 'store_places', 'sports', 'help_requests', 'fee_audit_logs')
  LOOP
    EXECUTE format('SELECT EXISTS (SELECT 1 FROM public.%I t WHERE %s)', v_one.tab, v_one.mine) INTO v_found USING p_school;
    IF v_found THEN RETURN v_one.tab; END IF;
  END LOOP;
  RETURN NULL;
END $$;

-- Everything of a school, before the first copy. Only with the triggers off.
CREATE OR REPLACE FUNCTION school_copies.empty_school(p_school uuid, p_with_registration boolean) RETURNS void LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_one record;
BEGIN
  FOR v_one IN SELECT * FROM school_copies.tables() t WHERE p_with_registration OR t.tab <> 'school_registrations' ORDER BY t.tab <> 'marks' LOOP
    EXECUTE format('DELETE FROM public.%I t WHERE %s', v_one.tab, v_one.mine) USING p_school;
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.make_school_computer_code() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_school uuid := (SELECT s FROM public.my_schools('settings') s LIMIT 1);
  v_letters constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- none that look alike
  v_chance  bytea := sha256(uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid()));
  v_code    text;
BEGIN
  IF v_school IS NULL THEN RAISE EXCEPTION 'Only an administrator can do this' USING ERRCODE = '42501'; END IF;
  IF NOT EXISTS (SELECT 1 FROM school_copies.links l WHERE l.school_id = v_school) AND school_copies.in_use(v_school) IS NOT NULL THEN
    RAISE EXCEPTION 'Your school already keeps records online. Ask the office of the app to move them to your own computer';
  END IF;
  v_code := (SELECT string_agg(substr(v_letters, get_byte(v_chance, n) % 32 + 1, 1) || CASE WHEN n IN (3, 7) THEN '-' ELSE '' END, '' ORDER BY n) FROM generate_series(0, 11) AS n);
  DELETE FROM school_copies.codes c WHERE c.school_id = v_school AND c.used_at IS NULL;
  INSERT INTO school_copies.codes (code_hash, school_id, made_by) VALUES (encode(sha256(convert_to(replace(v_code, '-', ''), 'UTF8')), 'hex'), v_school, auth.uid());
  RETURN jsonb_build_object('code', v_code, 'until', now() + interval '1 day');
END $$;

-- For an administrator online: how the copy stands.
CREATE OR REPLACE FUNCTION public.get_school_copy() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_school uuid := (SELECT s FROM public.my_schools('settings') s LIMIT 1);
BEGIN
  IF v_school IS NULL THEN RAISE EXCEPTION 'Only an administrator can look at this' USING ERRCODE = '42501'; END IF;
  RETURN jsonb_build_object(
    'now', now(),
    'in_use', NOT EXISTS (SELECT 1 FROM school_copies.links l WHERE l.school_id = v_school) AND school_copies.in_use(v_school) IS NOT NULL,
    'link', (SELECT jsonb_build_object('connected_at', l.connected_at, 'seen_at', l.seen_at, 'complete', l.filled_at IS NOT NULL, 'figures_at', l.figures_at, 'version', l.version,
               'refused', l.refused, 'compared_at', l.compared_at, 'differences', l.differences, 'money', l.money)
             FROM school_copies.links l WHERE l.school_id = v_school)
  );
END $$;

-- The school computer comes with the code. It chose its key itself, so that it may ask again when the
-- answer was lost on the way.
CREATE OR REPLACE FUNCTION public.copy_connect(p_code text, p_key text, p_school uuid, p_version text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET statement_timeout = '60s' AS $$
DECLARE
  v_code  school_copies.codes;
  v_hash  text := encode(sha256(convert_to(p_key, 'UTF8')), 'hex');
  v_old   public.school_registrations;
BEGIN
  SELECT * INTO v_code FROM school_copies.codes c
  WHERE c.code_hash = encode(sha256(convert_to(upper(regexp_replace(p_code, '[^A-Za-z0-9]', '', 'g')), 'UTF8')), 'hex') AND c.made_at > now() - interval '1 day' FOR UPDATE;
  IF NOT FOUND OR (v_code.used_at IS NOT NULL AND v_code.used_with <> v_hash) OR length(p_key) < 40 THEN
    RAISE EXCEPTION 'This code is not right, was used already, or is older than a day. Make a new one online';
  END IF;

  IF v_code.used_at IS NULL THEN
    IF EXISTS (SELECT 1 FROM school_copies.links l WHERE l.school_id = v_code.school_id) THEN
      -- The same school again, with a computer that has no key any more.
      IF v_code.school_id <> p_school THEN RAISE EXCEPTION 'The school of this code has another school computer already'; END IF;
      UPDATE school_copies.links SET key_hash = v_hash, version = p_version, seen_at = now() WHERE school_id = p_school;
    ELSE
      IF school_copies.in_use(v_code.school_id) IS NOT NULL OR EXISTS (SELECT 1 FROM public.school_registrations r WHERE r.id = p_school) THEN
        RAISE EXCEPTION 'This school already keeps records online. Ask the office of the app to move them to this computer';
      END IF;
      SELECT * INTO STRICT v_old FROM public.school_registrations r WHERE r.id = v_code.school_id FOR UPDATE;

      -- The school as it is on its computer takes the place of the empty one online, with the same plan and codes.
      SET LOCAL session_replication_role = replica;
      PERFORM school_copies.empty_school(v_old.id, true);
      INSERT INTO public.school_registrations SELECT (jsonb_populate_record(v_old, jsonb_build_object('id', p_school, 'user_id', NULL))).*;
      SET LOCAL session_replication_role = origin;
      INSERT INTO school_copies.links (school_id, key_hash, version, seen_at) VALUES (p_school, v_hash, p_version, now());
      -- Whoever registered it signs in as at school from now on. Not when they have another school here as well.
      DELETE FROM auth.users u WHERE u.id = v_old.user_id
        AND NOT EXISTS (SELECT 1 FROM public.staff s WHERE s.auth_user_id = u.id)
        AND NOT EXISTS (SELECT 1 FROM public.school_registrations r WHERE r.id <> p_school AND (r.user_id = u.id OR lower(r.email) = lower(u.email)));
    END IF;
    UPDATE school_copies.codes SET used_at = now(), used_with = v_hash WHERE code_hash = v_code.code_hash;
  END IF;
  RETURN (SELECT jsonb_build_object('school_code', r.school_code, 'login_code', r.login_code) FROM public.school_registrations r WHERE r.id = p_school);
END $$;

-- ---- Taking in what a school computer sends ----

-- Its sign-ins: [{ id, email, password, banned_until, about }], or { id, gone } when one was removed. An
-- address that somebody else has online is not taken over. Then the person is here without a way to sign in.
CREATE OR REPLACE FUNCTION school_copies.put_people(p_school uuid, p_people jsonb) RETURNS void LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_one    record;
  v_old    record;
  v_taken  boolean;
  v_email  text;
  v_refused jsonb;
BEGIN
  IF jsonb_array_length(COALESCE(p_people, '[]')) = 0 THEN RETURN; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_people) AS w JOIN auth.users u ON u.id = (w ->> 'id')::uuid
             WHERE NOT EXISTS (SELECT 1 FROM school_copies.people p WHERE p.user_id = u.id AND p.school_id = p_school)) THEN
    RAISE EXCEPTION 'A sign-in of this round belongs to somebody else';
  END IF;
  SELECT COALESCE(jsonb_agg(r), '[]') INTO v_refused FROM school_copies.links l, jsonb_array_elements(l.refused) AS r
  WHERE l.school_id = p_school AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(p_people) AS w WHERE w ->> 'id' = r ->> 'id');

  -- Two people may have swapped their addresses. So those that change are free first.
  UPDATE auth.users u SET email = NULL FROM jsonb_array_elements(p_people) AS w
  WHERE u.id = (w ->> 'id')::uuid AND lower(u.email) IS DISTINCT FROM lower(w ->> 'email');

  FOR v_one IN SELECT (w ->> 'id')::uuid AS id, lower(w ->> 'email') AS email, w ->> 'password' AS password, (w ->> 'banned_until')::timestamptz AS banned,
                      w -> 'about' AS about, COALESCE((w ->> 'gone')::boolean, false) AS gone
               FROM jsonb_array_elements(p_people) AS w
  LOOP
    v_email := CASE WHEN NOT v_one.gone THEN NULLIF(v_one.email, '') END;
    v_taken := v_email IS NOT NULL AND (
      EXISTS (SELECT 1 FROM auth.users u WHERE lower(u.email) = v_email AND u.id <> v_one.id)
      OR EXISTS (SELECT 1 FROM public.school_registrations r WHERE lower(r.email) = v_email AND r.id <> p_school));
    IF v_taken THEN
      v_refused := v_refused || jsonb_build_object('id', v_one.id, 'email', v_email);
      v_email := NULL;
    END IF;

    SELECT u.email, u.encrypted_password AS password INTO v_old FROM auth.users u WHERE u.id = v_one.id;
    IF NOT FOUND THEN
      INSERT INTO auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, banned_until,
                              confirmation_token, recovery_token, email_change_token_new, email_change)
      VALUES ('00000000-0000-0000-0000-000000000000', v_one.id, 'authenticated', 'authenticated', v_email, CASE WHEN v_email IS NOT NULL THEN v_one.password ELSE '' END, now(),
              '{"provider": "email", "providers": ["email"]}', COALESCE(v_one.about, '{}'), now(), now(), v_one.banned, '', '', '', '');
      INSERT INTO school_copies.people (user_id, school_id) VALUES (v_one.id, p_school);
    ELSE
      UPDATE auth.users SET email = v_email, encrypted_password = CASE WHEN v_email IS NOT NULL THEN v_one.password ELSE '' END, banned_until = v_one.banned,
        raw_user_meta_data = COALESCE(v_one.about, raw_user_meta_data), updated_at = now() WHERE id = v_one.id;
      -- With a new password, or without a sign-in, they are signed out everywhere.
      IF v_email IS NULL OR v_one.banned > now() OR v_old.password IS DISTINCT FROM v_one.password THEN DELETE FROM auth.sessions WHERE user_id = v_one.id; END IF;
    END IF;
    DELETE FROM auth.identities WHERE user_id = v_one.id AND (v_email IS NULL OR identity_data ->> 'email' IS DISTINCT FROM v_email);
    IF v_email IS NOT NULL AND NOT EXISTS (SELECT 1 FROM auth.identities WHERE user_id = v_one.id) THEN
      INSERT INTO auth.identities (id, provider_id, user_id, identity_data, provider, created_at, updated_at)
      VALUES (gen_random_uuid(), v_one.id::text, v_one.id, jsonb_build_object('sub', v_one.id, 'email', v_email, 'email_verified', true, 'phone_verified', false), 'email', now(), now());
    END IF;
  END LOOP;
  UPDATE school_copies.links SET refused = v_refused WHERE school_id = p_school;
END $$;

-- The name of a row, from its columns.
CREATE OR REPLACE FUNCTION school_copies.name_of(p_row jsonb, p_keys text[]) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT jsonb_object_agg(k, p_row -> k)::text FROM unnest(p_keys) AS k
$$;

-- The parts of one round go into the tables. Each part: { people, tables: [{ tab, cols, whole, keys, rows }] }
--   keys   the rows that changed. They go out, and come in as they are now. One that was removed has no row
--   whole  everything of this table goes out first
-- The triggers are off: what they would write, such as the ledger line of a payment, comes along as well.
CREATE OR REPLACE FUNCTION school_copies.apply(p_school uuid, p_round uuid, p_part integer DEFAULT NULL) RETURNS void LANGUAGE plpgsql SET search_path = '' SET timezone = 'UTC' AS $$
DECLARE
  v_one   record;
  v_cols  text;
  v_n     bigint;
  v_kept  jsonb := '{}'; -- { table: { row: its columns that the school computer does not send } }
  v_some  jsonb;
  v_rows  jsonb;
BEGIN
  PERFORM school_copies.put_people(p_school, (SELECT jsonb_agg(w) FROM school_copies.parts p, jsonb_array_elements(p.body -> 'people') AS w
                                              WHERE p.school_id = p_school AND p.round = p_round AND (p_part IS NULL OR p.part = p_part)));
  SET LOCAL session_replication_role = replica;

  -- Everything goes out before anything comes in. So two rows can swap a name or a number that must be unique.
  FOR v_one IN
    SELECT w ->> 'tab' AS tab, COALESCE((w ->> 'whole')::boolean, false) AS whole, w -> 'keys' AS rows, t.keys, t.cols AS known, t.mine,
      ARRAY(SELECT jsonb_array_elements_text(w -> 'cols')) AS cols,
      ARRAY(SELECT a.attname::text FROM pg_catalog.pg_attribute a WHERE a.attrelid = to_regclass(format('public.%I', w ->> 'tab')) AND a.attnum > 0 AND NOT a.attisdropped AND a.attgenerated = ''
              AND NOT w -> 'cols' ? a.attname::text) AS kept
    FROM school_copies.parts p CROSS JOIN LATERAL jsonb_array_elements(p.body -> 'tables') AS w LEFT JOIN school_copies.tables() t ON t.tab = w ->> 'tab'
    WHERE p.school_id = p_school AND p.round = p_round AND (p_part IS NULL OR p.part = p_part)
    ORDER BY w ->> 'tab' <> 'marks', p.part -- a mark is known by its learner, who may go out too
  LOOP
    IF v_one.keys IS NULL OR NOT v_one.cols <@ v_one.known THEN
      RAISE EXCEPTION 'The school computer has another version of the app: %', v_one.tab USING ERRCODE = '42P01';
    END IF;
    IF v_one.kept <> '{}' THEN
      EXECUTE format('SELECT jsonb_object_agg(school_copies.name_of(to_jsonb(t), $3), (SELECT jsonb_object_agg(c, to_jsonb(t) -> c) FROM unnest($4) AS c)) FROM public.%I t WHERE %s AND ($5 OR EXISTS (SELECT 1 FROM jsonb_populate_recordset(NULL::public.%1$I, $2) k WHERE %3$s))',
        v_one.tab, v_one.mine, school_copies.same_row(v_one.keys)) INTO v_some USING p_school, COALESCE(v_one.rows, '[]'), v_one.keys, v_one.kept, v_one.whole;
      v_kept := jsonb_set(v_kept, ARRAY[v_one.tab], COALESCE(v_kept -> v_one.tab, '{}') || COALESCE(v_some, '{}'));
    END IF;
    IF v_one.whole THEN
      EXECUTE format('DELETE FROM public.%I t WHERE %s', v_one.tab, v_one.mine) USING p_school;
    ELSIF v_one.rows IS NOT NULL THEN
      EXECUTE format('DELETE FROM public.%I t USING jsonb_populate_recordset(NULL::public.%1$I, $2) k WHERE %s AND %s', v_one.tab, school_copies.same_row(v_one.keys), v_one.mine) USING p_school, v_one.rows;
    END IF;
  END LOOP;

  FOR v_one IN
    SELECT w ->> 'tab' AS tab, w -> 'rows' AS rows, t.keys, t.mine, ARRAY(SELECT jsonb_array_elements_text(w -> 'cols')) AS cols
    FROM school_copies.parts p CROSS JOIN LATERAL jsonb_array_elements(p.body -> 'tables') AS w JOIN school_copies.tables() t ON t.tab = w ->> 'tab'
    WHERE p.school_id = p_school AND p.round = p_round AND (p_part IS NULL OR p.part = p_part) AND jsonb_array_length(w -> 'rows') > 0
    ORDER BY w ->> 'tab' = 'marks', p.part
  LOOP
    v_rows := v_one.rows;
    FOR i IN 0..1 LOOP
      v_cols := (SELECT string_agg(format('%I', c), ', ') FROM unnest(v_one.cols) AS c);
      IF i = 0 THEN
        -- First those that were here already, with what the school computer does not send.
        v_some := v_kept -> v_one.tab;
        CONTINUE WHEN COALESCE(v_some, '{}') = '{}';
        SELECT jsonb_agg(r || (v_some -> school_copies.name_of(r, v_one.keys))) FILTER (WHERE v_some ? school_copies.name_of(r, v_one.keys)),
               jsonb_agg(r) FILTER (WHERE NOT v_some ? school_copies.name_of(r, v_one.keys)) INTO v_some, v_rows FROM jsonb_array_elements(v_one.rows) AS r;
        CONTINUE WHEN v_some IS NULL;
        v_cols := v_cols || (SELECT string_agg(format(', %I', c), '') FROM jsonb_object_keys(v_some -> 0) AS c WHERE c <> ALL (v_one.cols));
      ELSE
        v_some := v_rows;
        CONTINUE WHEN v_some IS NULL;
      END IF;
      EXECUTE format('INSERT INTO public.%I (%s) SELECT %2$s FROM jsonb_populate_recordset(NULL::public.%1$I, $1)', v_one.tab, v_cols) USING v_some;
      -- A key opens one school. So every row has to be of that one.
      EXECUTE format('SELECT count(*) FROM public.%I t JOIN jsonb_populate_recordset(NULL::public.%1$I, $2) k ON %s WHERE %s', v_one.tab, school_copies.same_row(v_one.keys), v_one.mine) INTO v_n USING p_school, v_some;
      IF v_n <> jsonb_array_length(v_some) THEN RAISE EXCEPTION 'A row of % does not belong to this school', v_one.tab USING ERRCODE = '42501'; END IF;
    END LOOP;
  END LOOP;

  IF EXISTS (SELECT 1 FROM public.staff s WHERE s.school_id = p_school AND s.auth_user_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM school_copies.people p WHERE p.user_id = s.auth_user_id AND p.school_id = p_school))
     OR EXISTS (SELECT 1 FROM public.school_registrations r WHERE r.id = p_school AND r.user_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM school_copies.people p WHERE p.user_id = r.user_id AND p.school_id = p_school)) THEN
    RAISE EXCEPTION 'A sign-in of this round belongs to somebody else' USING ERRCODE = '42501';
  END IF;
  SET LOCAL session_replication_role = origin;
END $$;

CREATE OR REPLACE FUNCTION school_copies.link_of(p_key text) RETURNS school_copies.links LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT l FROM school_copies.links l WHERE l.key_hash = encode(sha256(convert_to(p_key, 'UTF8')), 'hex')
$$;

-- "Hello, how far are you?" Empty when this key opens nothing.
CREATE OR REPLACE FUNCTION public.copy_hello(p_key text, p_version text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_link school_copies.links := school_copies.link_of(p_key);
BEGIN
  IF v_link.school_id IS NULL THEN RETURN NULL; END IF;
  UPDATE school_copies.links SET seen_at = now(), version = COALESCE(p_version, version) WHERE school_id = v_link.school_id;
  RETURN jsonb_build_object('school_id', v_link.school_id, 'last_number', v_link.last_number, 'last_round', v_link.last_round, 'complete', v_link.filled_at IS NOT NULL,
    'have', (SELECT COALESCE(jsonb_object_agg(w.round, w.parts), '{}') FROM (SELECT p.round, jsonb_agg(p.part ORDER BY p.part) AS parts FROM school_copies.parts p WHERE p.school_id = v_link.school_id GROUP BY p.round) w));
END $$;

-- One part of a round. With the last one the round counts. The answer: { ok, done } or { behind: the number of
-- the last round }, when this is not the one that comes next.
CREATE OR REPLACE FUNCTION public.copy_part(p_key text, p_round uuid, p_number integer, p_part integer, p_parts integer, p_first boolean, p_at timestamptz, p_body jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET statement_timeout = '5min' AS $$
DECLARE
  v_link school_copies.links := school_copies.link_of(p_key);
BEGIN
  IF v_link.school_id IS NULL THEN RETURN NULL; END IF;
  SELECT * INTO v_link FROM school_copies.links l WHERE l.school_id = v_link.school_id FOR UPDATE;
  IF v_link.last_round = p_round THEN RETURN jsonb_build_object('ok', true, 'done', true, 'refused', v_link.refused); END IF;
  IF p_number <> v_link.last_number + 1 OR p_first <> (v_link.filled_at IS NULL) OR p_part NOT BETWEEN 0 AND p_parts - 1 THEN
    RETURN jsonb_build_object('behind', v_link.last_number, 'complete', v_link.filled_at IS NOT NULL);
  END IF;

  DELETE FROM school_copies.parts p WHERE p.school_id = v_link.school_id AND p.round <> p_round;
  IF NOT EXISTS (SELECT 1 FROM school_copies.parts p WHERE p.school_id = v_link.school_id AND p.round = p_round AND p.part = p_part) THEN
    -- Nobody uses the copy before the first one is complete, and that one is large. So it goes in part by part.
    IF p_first AND v_link.first_round IS DISTINCT FROM p_round THEN
      SET LOCAL session_replication_role = replica;
      PERFORM school_copies.empty_school(v_link.school_id, false);
      SET LOCAL session_replication_role = origin;
      UPDATE school_copies.links SET first_round = p_round WHERE school_id = v_link.school_id;
    END IF;
    INSERT INTO school_copies.parts (school_id, round, part, body) VALUES (v_link.school_id, p_round, p_part, p_body);
    IF p_first THEN
      PERFORM school_copies.apply(v_link.school_id, p_round, p_part);
      UPDATE school_copies.parts SET body = NULL WHERE school_id = v_link.school_id AND round = p_round AND part = p_part;
    END IF;
  END IF;

  IF (SELECT count(*) FROM school_copies.parts p WHERE p.school_id = v_link.school_id AND p.round = p_round) < p_parts THEN
    RETURN jsonb_build_object('ok', true, 'done', false);
  END IF;
  IF NOT p_first THEN PERFORM school_copies.apply(v_link.school_id, p_round); END IF;
  DELETE FROM school_copies.parts p WHERE p.school_id = v_link.school_id;
  UPDATE school_copies.links SET last_number = p_number, last_round = p_round, filled_at = COALESCE(filled_at, now()), figures_at = LEAST(p_at, now()), seen_at = now()
  WHERE school_id = v_link.school_id RETURNING * INTO v_link;
  RETURN jsonb_build_object('ok', true, 'done', true, 'refused', v_link.refused);
END $$;

-- Are both sides the same? The school computer says what it has, this says what is different here.
CREATE OR REPLACE FUNCTION public.copy_compare(p_key text, p_tables jsonb, p_money jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET statement_timeout = '5min' AS $$
DECLARE
  v_link  school_copies.links := school_copies.link_of(p_key);
  v_diff  jsonb;
  v_money jsonb;
BEGIN
  IF v_link.school_id IS NULL THEN RETURN NULL; END IF;
  SELECT COALESCE(jsonb_agg(jsonb_build_object('tab', a ->> 'tab', 'school', (a ->> 'rows')::bigint, 'online', (b ->> 'rows')::bigint) ORDER BY a ->> 'tab'), '[]') INTO v_diff
  FROM jsonb_array_elements(p_tables) AS a
  JOIN jsonb_array_elements(school_copies.fingerprints(v_link.school_id, p_tables)) AS b ON b ->> 'tab' = a ->> 'tab'
  WHERE a ->> 'rows' <> b ->> 'rows' OR a ->> 'sum' <> b ->> 'sum';
  SELECT jsonb_agg(jsonb_build_object('what', o ->> 'what', 'school', s -> 'amount', 'online', o -> 'amount') ORDER BY n) INTO v_money
  FROM jsonb_array_elements(school_copies.money(v_link.school_id)) WITH ORDINALITY AS w(o, n) LEFT JOIN jsonb_array_elements(p_money) AS s ON s ->> 'what' = o ->> 'what';
  UPDATE school_copies.links SET compared_at = now(), differences = v_diff, money = v_money WHERE school_id = v_link.school_id;
  RETURN jsonb_build_object('differences', v_diff, 'money', v_money);
END $$;

-- Which photos are missing here, and which are too many. p_all: [{ name, size, lost }]. lost: the school cannot
-- read it any more, so what is here stays.
CREATE OR REPLACE FUNCTION public.copy_photos(p_key text, p_all jsonb) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_link school_copies.links := school_copies.link_of(p_key);
BEGIN
  IF v_link.school_id IS NULL THEN RETURN NULL; END IF;
  RETURN (
    WITH there AS (SELECT w ->> 'name' AS name, w ->> 'size' AS size, COALESCE((w ->> 'lost')::boolean, false) AS lost FROM jsonb_array_elements(p_all) AS w WHERE split_part(w ->> 'name', '/', 1) = v_link.school_id::text AND w ->> 'name' !~ '(^|/)\.\.?(/|$)'),
         here AS (SELECT o.name, o.metadata ->> 'size' AS size FROM storage.objects o WHERE o.bucket_id = 'student-photos' AND split_part(o.name, '/', 1) = v_link.school_id::text)
    SELECT jsonb_build_object(
      'missing', (SELECT COALESCE(jsonb_agg(t.name ORDER BY t.name), '[]') FROM there t WHERE NOT t.lost AND NOT EXISTS (SELECT 1 FROM here h WHERE h.name = t.name AND h.size IS NOT DISTINCT FROM t.size)),
      'extra', (SELECT COALESCE(jsonb_agg(h.name ORDER BY h.name), '[]') FROM here h WHERE NOT EXISTS (SELECT 1 FROM there t WHERE t.name = h.name)))
  );
END $$;

-- ---- Who may ask what ----

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA school_copies FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.copy_connect(text, text, uuid, text), public.copy_hello(text, text), public.copy_part(text, uuid, integer, integer, integer, boolean, timestamptz, jsonb),
  public.copy_compare(text, jsonb, jsonb), public.copy_photos(text, jsonb), public.school_copy_time(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.copy_connect(text, text, uuid, text), public.copy_hello(text, text), public.copy_part(text, uuid, integer, integer, integer, boolean, timestamptz, jsonb),
  public.copy_compare(text, jsonb, jsonb), public.copy_photos(text, jsonb), public.school_copy_time(uuid) TO service_role;
REVOKE ALL ON FUNCTION public.make_school_computer_code(), public.get_school_copy() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.make_school_computer_code(), public.get_school_copy() TO authenticated;

NOTIFY pgrst, 'reload schema';
