-- Sports, step 1: the sports of a school, its squads, who is in them, and what parents agreed to.
--
--   sports               a sport that the school plays
--   sport_squads         a team of one sport: girls, boys or both, and from what day of birth
--   sport_squad_coaches  who coaches a squad
--   sport_squad_members  who is in a squad, from when until when
--   sport_consents       what a parent agreed to, for one learner and one year
--   sport_settings       the words of the consent form
--
-- The tables can only be read, and only by who sees all of Sports. Everything else goes through
-- the functions below, which look who asks: a coach gets the squads that they coach.
--
-- Nothing is deleted. A learner who is taken out of a squad keeps the days they were in it.
--
-- The department is off for every school, until an administrator switches it on in Settings,
-- Departments. New schools can tick it when they register.
--
-- Safe to run again. Run it after 20261231100000. Run it again after 20261225130000 or
-- 20261226150000 were run again: they clear the usual levels of the new roles.

-- =====================================================================
-- 1. The department: who may do what
-- =====================================================================

INSERT INTO public.access_levels (department, level, abilities) VALUES
  -- own: the squads that they coach. see: every squad and athlete. edit: squads, athletes and
  -- consent. setup: the list of sports, and who coaches which squad
  ('sports', 'none', '{}'),
  ('sports', 'own',  '{sports.own}'),
  ('sports', 'view', '{sports.own,sports.see}'),
  ('sports', 'work', '{sports.own,sports.see,sports.edit}'),
  ('sports', 'full', '{sports.own,sports.see,sports.edit,sports.setup}')
ON CONFLICT (department, level) DO NOTHING;

-- Rows that are there already are left: step 2 gives more to some of them.
INSERT INTO public.role_levels (role, department, level)
SELECT r, d, CASE WHEN d <> 'sports' THEN 'none' WHEN r = 'sports_head' THEN 'full' ELSE 'own' END
FROM unnest(ARRAY['sports_head', 'coach']) AS r CROSS JOIN unnest(ARRAY['people', 'academics', 'finance', 'library', 'sports']) AS d
ON CONFLICT DO NOTHING;
INSERT INTO public.role_levels (role, department, level) VALUES
  ('secretary', 'sports', 'none'), ('exams_officer', 'sports', 'none'), ('teacher', 'sports', 'none'),
  ('bursar', 'sports', 'none'), ('accountant', 'sports', 'none'), ('auditor', 'sports', 'none'), ('librarian', 'sports', 'none')
ON CONFLICT DO NOTHING;

-- =====================================================================
-- 2. The tables
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.sport_settings (
  school_id     UUID PRIMARY KEY REFERENCES school_registrations(id) ON DELETE CASCADE,
  consent_words TEXT                                  -- what the consent form says. NULL: the words of the app
);

CREATE TABLE IF NOT EXISTS public.sports (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  name       TEXT NOT NULL CHECK (name <> ''),
  is_active  BOOLEAN NOT NULL DEFAULT true,           -- false: not played now, but its past stays
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID
);
CREATE UNIQUE INDEX IF NOT EXISTS sports_name ON public.sports (school_id, lower(name));

CREATE TABLE IF NOT EXISTS public.sport_squads (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  sport_id   UUID NOT NULL REFERENCES sports(id),
  name       TEXT NOT NULL CHECK (name <> ''),        -- 'Under 17', 'First team'
  gender     TEXT NOT NULL DEFAULT 'mixed' CHECK (gender IN ('boys', 'girls', 'mixed')),
  born_from  DATE,                                    -- only who was born on or after this day may compete
  is_active  BOOLEAN NOT NULL DEFAULT true,           -- false: it no longer plays, but its past stays
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID
);
CREATE UNIQUE INDEX IF NOT EXISTS sport_squads_name ON public.sport_squads (school_id, sport_id, lower(name), gender);

CREATE TABLE IF NOT EXISTS public.sport_squad_coaches (
  squad_id  UUID NOT NULL REFERENCES sport_squads(id) ON DELETE CASCADE,
  staff_id  UUID NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  school_id UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  is_main   BOOLEAN NOT NULL DEFAULT false,
  PRIMARY KEY (squad_id, staff_id)
);
CREATE INDEX IF NOT EXISTS sport_squad_coaches_staff ON public.sport_squad_coaches (staff_id);

CREATE TABLE IF NOT EXISTS public.sport_squad_members (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  squad_id   UUID NOT NULL REFERENCES sport_squads(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  position   TEXT,                                    -- 'Goalkeeper', '100 m and 200 m'
  joined_on  DATE NOT NULL,
  left_on    DATE CHECK (left_on >= joined_on),       -- NULL: in the squad now
  batch_id   UUID NOT NULL,                           -- what was added in one go
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID,
  left_by    UUID
);
CREATE UNIQUE INDEX IF NOT EXISTS sport_squad_members_now ON public.sport_squad_members (squad_id, student_id) WHERE left_on IS NULL;
CREATE INDEX IF NOT EXISTS sport_squad_members_student ON public.sport_squad_members (student_id);
CREATE INDEX IF NOT EXISTS sport_squad_members_school ON public.sport_squad_members (school_id);

CREATE TABLE IF NOT EXISTS public.sport_consents (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id   UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  student_id  UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  year        INT NOT NULL CHECK (year BETWEEN 2000 AND 2100),
  may_play    BOOLEAN NOT NULL,
  may_travel  BOOLEAN NOT NULL,
  may_photo   BOOLEAN NOT NULL,
  given_by    TEXT NOT NULL CHECK (given_by <> ''),   -- the parent or guardian who signed
  given_on    DATE NOT NULL,
  note        TEXT,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  recorded_by UUID,
  UNIQUE (school_id, student_id, year)
);

-- Who may read them straight. Coaches get theirs from the functions. Nobody has a rule to change them.
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['sport_settings', 'sports', 'sport_squads', 'sport_squad_coaches', 'sport_squad_members', 'sport_consents'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_read', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (school_id IN (SELECT public.my_schools(''sports.see'')))', t || '_read', t);
  END LOOP;
END;
$$;

-- In the audit log: every change. The names of the sport, the squad and the coach are written
-- into the line, so that it can be read by whoever may read the log, and stays right when a
-- squad is renamed.
CREATE OR REPLACE FUNCTION public.sport_audit_row()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_old   JSONB := CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END;
  v_new   JSONB := CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END;
  v_row   JSONB := COALESCE(v_new, v_old);
  v_names JSONB := '{}';
  v_drop  TEXT[] := '{}';
BEGIN
  -- When a whole school is removed, there is no log left for this.
  IF v_old IS NOT DISTINCT FROM v_new OR NOT EXISTS (SELECT 1 FROM school_registrations WHERE id = (v_row ->> 'school_id')::uuid) THEN RETURN NULL; END IF;
  IF TG_TABLE_NAME = 'sport_squads' THEN
    v_names := jsonb_build_object('sport', (SELECT name FROM sports WHERE id = (v_row ->> 'sport_id')::uuid));
    v_drop := '{sport_id}';
  ELSIF TG_TABLE_NAME IN ('sport_squad_members', 'sport_squad_coaches') THEN
    v_names := jsonb_build_object('squad', (SELECT p.name || ', ' || q.name || CASE q.gender WHEN 'mixed' THEN '' ELSE ' ' || q.gender END
      FROM sport_squads q JOIN sports p ON p.id = q.sport_id WHERE q.id = (v_row ->> 'squad_id')::uuid));
    v_drop := '{squad_id}';
    IF TG_TABLE_NAME = 'sport_squad_coaches' THEN
      v_names := v_names || jsonb_build_object('coach', (SELECT full_name FROM staff WHERE id = (v_row ->> 'staff_id')::uuid));
      v_drop := '{squad_id,staff_id}';
    END IF;
  ELSIF TG_TABLE_NAME = 'sport_consents' THEN
    v_drop := '{recorded_at,recorded_by}'; -- the log says itself who did it, and when
  END IF;
  INSERT INTO fee_audit_logs (school_id, actor_id, action, entity, entity_id, before, after)
  VALUES ((v_row ->> 'school_id')::uuid, auth.uid(), lower(TG_OP), TG_TABLE_NAME, COALESCE(v_row ->> 'id', v_row ->> 'squad_id', v_row ->> 'school_id')::uuid,
    (v_old - v_drop) || v_names, (v_new - v_drop) || v_names);
  RETURN NULL;
END;
$$;

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['sport_settings', 'sports', 'sport_squads', 'sport_squad_coaches', 'sport_squad_members', 'sport_consents'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', t || '_audit', t);
    EXECUTE format('CREATE TRIGGER %I AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.sport_audit_row()', t || '_audit', t);
  END LOOP;
END;
$$;

-- =====================================================================
-- 3. What the functions share. Nobody can call these from outside
-- =====================================================================

-- Today in Kenya. The clock of the server is three hours behind.
CREATE OR REPLACE FUNCTION public.sport_today()
RETURNS DATE LANGUAGE sql STABLE SET search_path = public
AS $$ SELECT (now() AT TIME ZONE 'Africa/Nairobi')::date $$;

-- What someone typed, without spaces around it or too many in it. Nothing typed: null.
CREATE OR REPLACE FUNCTION public.sport_text(p_text TEXT)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT NULLIF(btrim(regexp_replace(p_text, '\s+', ' ', 'g')), '') $$;

-- 'M', 'F' or null, however it was typed.
CREATE OR REPLACE FUNCTION public.sport_gender(p_text TEXT)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT CASE upper(left(btrim(p_text), 1)) WHEN 'M' THEN 'M' WHEN 'B' THEN 'M' WHEN 'F' THEN 'F' WHEN 'G' THEN 'F' END $$;

CREATE OR REPLACE FUNCTION public.sport_name(p_first TEXT, p_last TEXT)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT btrim(concat_ws(' ', p_first, p_last)) $$;

CREATE OR REPLACE FUNCTION public.sport_has(p_school_id UUID, p_ability TEXT)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.my_schools(p_ability) s WHERE s = p_school_id) $$;

CREATE OR REPLACE FUNCTION public.sport_check(p_school_id UUID, p_ability TEXT)
RETURNS VOID
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_school_id IS NULL OR NOT sport_has(p_school_id, p_ability) THEN
    RAISE EXCEPTION 'You may not do this in Sports of this school' USING ERRCODE = '42501';
  END IF;
END;
$$;

-- The squads that they coach.
CREATE OR REPLACE FUNCTION public.sport_my_squads()
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
ROWS 5
AS $$
  SELECT c.squad_id
  FROM staff st
  JOIN sport_squad_coaches c ON c.staff_id = st.id AND c.school_id = st.school_id
  WHERE st.auth_user_id = auth.uid() AND st.school_id IN (SELECT public.my_schools('sports.own'))
$$;

-- The squads of a school that they may see: all of them, or those that they coach.
CREATE OR REPLACE FUNCTION public.sport_seen(p_school_id UUID)
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT q.id FROM sport_squads q
  WHERE q.school_id = p_school_id AND (public.sport_has(p_school_id, 'sports.see') OR q.id IN (SELECT public.sport_my_squads()))
$$;

-- Stops unless they may change this squad: they work in all of Sports, or they coach it.
CREATE OR REPLACE FUNCTION public.sport_check_squad(p_school_id UUID, p_squad_id UUID)
RETURNS VOID
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  IF NOT EXISTS (SELECT 1 FROM sport_squads WHERE id = p_squad_id AND school_id = p_school_id) THEN
    RAISE EXCEPTION 'This squad was not found' USING ERRCODE = '42501';
  END IF;
  IF NOT sport_has(p_school_id, 'sports.edit') AND NOT EXISTS (SELECT 1 FROM sport_my_squads() s WHERE s = p_squad_id) THEN
    RAISE EXCEPTION 'You may only change the squads that you coach' USING ERRCODE = '42501';
  END IF;
END;
$$;

-- What a parent agreed to for a year, or null. p_signer: with the name of who signed. That is a
-- parent's name, so it is only for who records consent. The note is for coaches too: it may be
-- about the child's health.
CREATE OR REPLACE FUNCTION public.sport_consent(p_school_id UUID, p_student_id UUID, p_year INT, p_signer BOOLEAN)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object('year', c.year, 'may_play', c.may_play, 'may_travel', c.may_travel, 'may_photo', c.may_photo,
    'given_by', CASE WHEN p_signer THEN c.given_by END, 'given_on', c.given_on, 'note', c.note)
  FROM sport_consents c WHERE c.school_id = p_school_id AND c.student_id = p_student_id AND c.year = p_year
$$;

-- The squads that a learner is in now, among these.
CREATE OR REPLACE FUNCTION public.sport_squads_of(p_student_id UUID, p_squads UUID[])
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(jsonb_agg(jsonb_build_object('id', q.id, 'member_id', m.id, 'sport_id', p.id, 'sport', p.name, 'name', q.name, 'gender', q.gender,
    'position', m.position, 'joined_on', m.joined_on) ORDER BY lower(p.name), lower(q.name)), '[]')
  FROM sport_squad_members m JOIN sport_squads q ON q.id = m.squad_id JOIN sports p ON p.id = q.sport_id
  WHERE m.student_id = p_student_id AND m.left_on IS NULL AND q.is_active AND m.squad_id = ANY (p_squads)
$$;

-- The name of the main guardian of a learner.
CREATE OR REPLACE FUNCTION public.sport_guardian(p_student_id UUID)
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT sport_text(COALESCE(
    (SELECT g.full_name FROM student_guardians g WHERE g.student_id = p_student_id ORDER BY g.is_primary DESC NULLS LAST, g.full_name LIMIT 1),
    (SELECT s.parent_name FROM students s WHERE s.id = p_student_id)))
$$;

-- =====================================================================
-- 4. What the pages read
-- =====================================================================

-- The sports, the squads that they may see, and what still has to be done for p_year.
CREATE OR REPLACE FUNCTION public.get_sports_overview(p_school_id UUID, p_year INT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_seen UUID[];
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  v_seen := ARRAY(SELECT sport_seen(p_school_id));
  RETURN (
    WITH now_in AS (
      SELECT m.squad_id, m.student_id, s.date_of_birth, q.is_active,
        EXISTS (SELECT 1 FROM sport_consents c WHERE c.school_id = p_school_id AND c.student_id = m.student_id AND c.year = p_year AND c.may_play) AS may_play
      FROM sport_squad_members m
      JOIN sport_squads q ON q.id = m.squad_id
      JOIN students s ON s.id = m.student_id AND s.school_id = p_school_id AND COALESCE(s.status, 'Active') = 'Active'
      WHERE m.left_on IS NULL AND m.squad_id = ANY (v_seen)
    )
    SELECT jsonb_build_object(
      'sports', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'is_active', p.is_active,
                   'squads', (SELECT count(*) FROM sport_squads q WHERE q.sport_id = p.id AND q.is_active)) ORDER BY lower(p.name)), '[]')
                 FROM sports p WHERE p.school_id = p_school_id),
      'squads', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', q.id, 'sport_id', q.sport_id, 'sport', p.name, 'name', q.name, 'gender', q.gender,
                   'born_from', q.born_from, 'is_active', q.is_active, 'mine', q.id IN (SELECT sport_my_squads()),
                   'members', (SELECT count(*) FROM now_in n WHERE n.squad_id = q.id),
                   'without_consent', (SELECT count(*) FROM now_in n WHERE n.squad_id = q.id AND NOT n.may_play),
                   'coaches', (SELECT COALESCE(jsonb_agg(jsonb_build_object('staff_id', c.staff_id, 'name', st.full_name, 'is_main', c.is_main) ORDER BY c.is_main DESC, lower(st.full_name)), '[]')
                               FROM sport_squad_coaches c JOIN staff st ON st.id = c.staff_id WHERE c.squad_id = q.id)
                 ) ORDER BY lower(p.name), lower(q.name), q.gender), '[]')
                 FROM sport_squads q JOIN sports p ON p.id = q.sport_id WHERE q.id = ANY (v_seen)),
      'athletes', (SELECT count(DISTINCT student_id) FROM now_in WHERE is_active),
      'without_consent', (SELECT count(DISTINCT student_id) FROM now_in WHERE is_active AND NOT may_play),
      'without_birth_date', (SELECT count(DISTINCT student_id) FROM now_in WHERE is_active AND date_of_birth IS NULL)
    )
  );
END;
$$;

-- One squad with its members. Null: there is none, or it is not one of theirs.
CREATE OR REPLACE FUNCTION public.get_sports_squad(p_school_id UUID, p_squad_id UUID, p_year INT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_edit BOOLEAN;
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  IF NOT EXISTS (SELECT 1 FROM sport_seen(p_school_id) s WHERE s = p_squad_id) THEN RETURN NULL; END IF;
  v_edit := sport_has(p_school_id, 'sports.edit');
  RETURN (
    SELECT jsonb_build_object('id', q.id, 'sport_id', q.sport_id, 'sport', p.name, 'name', q.name, 'gender', q.gender, 'born_from', q.born_from, 'is_active', q.is_active,
      'may_work', v_edit OR q.id IN (SELECT sport_my_squads()),
      'coaches', (SELECT COALESCE(jsonb_agg(jsonb_build_object('staff_id', c.staff_id, 'name', st.full_name, 'is_main', c.is_main) ORDER BY c.is_main DESC, lower(st.full_name)), '[]')
                  FROM sport_squad_coaches c JOIN staff st ON st.id = c.staff_id WHERE c.squad_id = q.id),
      'members', (SELECT COALESCE(jsonb_agg(jsonb_build_object('member_id', m.id, 'student_id', s.id, 'adm_no', s.adm_no, 'name', sport_name(s.first_name, s.last_name),
                    'gender', sport_gender(s.gender), 'level_id', s.level_id, 'stream', t.name, 'date_of_birth', s.date_of_birth, 'upi_number', s.upi_number,
                    'birth_cert_no', s.birth_cert_no, 'photo_path', s.photo_path, 'position', m.position, 'joined_on', m.joined_on,
                    'consent', sport_consent(p_school_id, s.id, p_year, v_edit)) ORDER BY lower(sport_name(s.first_name, s.last_name)), s.adm_no), '[]')
                  FROM sport_squad_members m
                  JOIN students s ON s.id = m.student_id AND s.school_id = p_school_id AND COALESCE(s.status, 'Active') = 'Active'
                  LEFT JOIN streams t ON t.id = s.stream_id
                  WHERE m.squad_id = q.id AND m.left_on IS NULL))
    FROM sport_squads q JOIN sports p ON p.id = q.sport_id WHERE q.id = p_squad_id
  );
END;
$$;

-- Everyone who is in a squad that they may see. The guardian is there for who records consent.
CREATE OR REPLACE FUNCTION public.get_sports_athletes(p_school_id UUID, p_year INT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_seen      UUID[];
  v_guardians BOOLEAN;
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  v_seen := ARRAY(SELECT q.id FROM sport_squads q WHERE q.is_active AND q.id IN (SELECT sport_seen(p_school_id)));
  v_guardians := sport_has(p_school_id, 'sports.edit');
  RETURN (
    SELECT COALESCE(jsonb_agg(jsonb_build_object('student_id', s.id, 'adm_no', s.adm_no, 'name', sport_name(s.first_name, s.last_name), 'gender', sport_gender(s.gender),
      'level_id', s.level_id, 'stream', t.name, 'date_of_birth', s.date_of_birth, 'guardian', CASE WHEN v_guardians THEN sport_guardian(s.id) END,
      'consent', sport_consent(p_school_id, s.id, p_year, v_guardians), 'squads', sport_squads_of(s.id, v_seen)) ORDER BY lower(sport_name(s.first_name, s.last_name)), s.adm_no), '[]')
    FROM students s LEFT JOIN streams t ON t.id = s.stream_id
    WHERE s.school_id = p_school_id AND COALESCE(s.status, 'Active') = 'Active'
      AND EXISTS (SELECT 1 FROM sport_squad_members m WHERE m.student_id = s.id AND m.left_on IS NULL AND m.squad_id = ANY (v_seen))
  );
END;
$$;

-- One learner in Sports: their squads and what was agreed to. A coach gets those in their squads.
CREATE OR REPLACE FUNCTION public.get_sports_athlete(p_school_id UUID, p_student_id UUID, p_year INT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_seen UUID[];
  v_edit BOOLEAN;
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  IF NOT EXISTS (SELECT 1 FROM students WHERE id = p_student_id AND school_id = p_school_id) THEN RETURN NULL; END IF;
  v_seen := ARRAY(SELECT sport_seen(p_school_id));
  v_edit := sport_has(p_school_id, 'sports.edit');
  IF NOT sport_has(p_school_id, 'sports.see')
     AND NOT EXISTS (SELECT 1 FROM sport_squad_members m WHERE m.student_id = p_student_id AND m.left_on IS NULL AND m.squad_id = ANY (v_seen)) THEN
    RETURN NULL;
  END IF;
  RETURN (
    SELECT jsonb_build_object('student_id', s.id, 'adm_no', s.adm_no, 'name', sport_name(s.first_name, s.last_name), 'gender', sport_gender(s.gender),
      'level_id', s.level_id, 'stream', t.name, 'date_of_birth', s.date_of_birth, 'upi_number', s.upi_number, 'birth_cert_no', s.birth_cert_no,
      'photo_path', s.photo_path, 'status', s.status,
      'squads', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', q.id, 'member_id', m.id, 'sport', p.name, 'name', q.name, 'gender', q.gender, 'position', m.position,
                   'joined_on', m.joined_on, 'left_on', m.left_on, 'may_work', v_edit OR q.id IN (SELECT sport_my_squads()))
                   ORDER BY m.left_on DESC NULLS FIRST, lower(p.name), lower(q.name), m.joined_on), '[]')
                 FROM sport_squad_members m JOIN sport_squads q ON q.id = m.squad_id JOIN sports p ON p.id = q.sport_id
                 WHERE m.student_id = s.id AND m.squad_id = ANY (v_seen) AND (q.is_active OR m.left_on IS NOT NULL)),
      'consent', sport_consent(p_school_id, s.id, p_year, v_edit),
      'consents', (SELECT COALESCE(jsonb_agg(sport_consent(p_school_id, s.id, c.year, v_edit) ORDER BY c.year DESC), '[]') FROM sport_consents c WHERE c.school_id = p_school_id AND c.student_id = s.id),
      'guardians', CASE WHEN v_edit THEN (SELECT COALESCE(jsonb_agg(jsonb_build_object('name', g.full_name, 'relationship', g.relationship, 'phone', g.phone)
                     ORDER BY g.is_primary DESC NULLS LAST, g.full_name), '[]') FROM student_guardians g WHERE g.student_id = s.id) END,
      'parent', CASE WHEN v_edit THEN jsonb_build_object('name', s.parent_name, 'phone', s.parent_phone) END)
    FROM students s LEFT JOIN streams t ON t.id = s.stream_id WHERE s.id = p_student_id
  );
END;
$$;

-- Who can be added to a squad: every learner whom it takes.
CREATE OR REPLACE FUNCTION public.get_sports_candidates(p_school_id UUID, p_squad_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_gender TEXT;
BEGIN
  PERFORM sport_check_squad(p_school_id, p_squad_id);
  SELECT CASE gender WHEN 'boys' THEN 'M' WHEN 'girls' THEN 'F' END INTO v_gender FROM sport_squads WHERE id = p_squad_id;
  RETURN (
    SELECT COALESCE(jsonb_agg(jsonb_build_object('id', s.id, 'adm_no', s.adm_no, 'name', sport_name(s.first_name, s.last_name), 'gender', sport_gender(s.gender),
      'level_id', s.level_id, 'stream_id', s.stream_id, 'stream', t.name, 'date_of_birth', s.date_of_birth,
      'is_member', EXISTS (SELECT 1 FROM sport_squad_members m WHERE m.squad_id = p_squad_id AND m.student_id = s.id AND m.left_on IS NULL))
      ORDER BY lower(sport_name(s.first_name, s.last_name)), s.adm_no), '[]')
    FROM students s LEFT JOIN streams t ON t.id = s.stream_id
    WHERE s.school_id = p_school_id AND COALESCE(s.status, 'Active') = 'Active'
      AND (v_gender IS NULL OR COALESCE(sport_gender(s.gender), v_gender) = v_gender)
  );
END;
$$;

-- The staff, to choose coaches from. can_open: their sign-in opens their squads.
CREATE OR REPLACE FUNCTION public.get_sports_staff(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM sport_check(p_school_id, 'sports.setup');
  RETURN (
    SELECT COALESCE(jsonb_agg(jsonb_build_object('id', st.id, 'name', st.full_name, 'job', st.role, 'can_open', EXISTS (
        SELECT 1 FROM unnest(st.app_roles) AS r(role)
        WHERE r.role = 'admin' OR 'sports.own' = ANY (COALESCE((SELECT a.abilities FROM role_levels l JOIN access_levels a ON a.department = l.department AND a.level = l.level
                                            WHERE l.role = r.role AND l.department = 'sports' AND (l.school_id = p_school_id OR l.school_id IS NULL)
                                            ORDER BY l.school_id NULLS LAST LIMIT 1), '{}'))))
      ORDER BY lower(st.full_name)), '[]')
    FROM staff st WHERE st.school_id = p_school_id
  );
END;
$$;

-- The words of the consent form. Null: the school did not change them.
CREATE OR REPLACE FUNCTION public.get_sports_consent_words(p_school_id UUID)
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  RETURN (SELECT consent_words FROM sport_settings WHERE school_id = p_school_id);
END;
$$;

-- For the search window: athletes, by any part of their name or admission number.
CREATE OR REPLACE FUNCTION public.find_in_sports(p_school_id UUID, p_text TEXT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_text  TEXT := lower(sport_text(p_text));
  v_seen  UUID[];
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  IF v_text IS NULL OR length(v_text) < 2 THEN RETURN '[]'; END IF;
  v_seen := ARRAY(SELECT q.id FROM sport_squads q WHERE q.is_active AND q.id IN (SELECT sport_seen(p_school_id)));
  RETURN (
    SELECT COALESCE(jsonb_agg(x.found ORDER BY x.name), '[]') FROM (
      SELECT lower(sport_name(s.first_name, s.last_name)) AS name, jsonb_build_object('student_id', s.id, 'name', sport_name(s.first_name, s.last_name), 'adm_no', s.adm_no,
        'level_id', s.level_id, 'stream', t.name, 'squads', sport_squads_of(s.id, v_seen)) AS found
      FROM students s LEFT JOIN streams t ON t.id = s.stream_id
      WHERE s.school_id = p_school_id AND COALESCE(s.status, 'Active') = 'Active'
        AND EXISTS (SELECT 1 FROM sport_squad_members m WHERE m.student_id = s.id AND m.left_on IS NULL AND m.squad_id = ANY (v_seen))
        AND (SELECT bool_and(strpos(lower(concat_ws(' ', s.first_name, s.last_name, s.adm_no)), w) > 0) FROM unnest(string_to_array(v_text, ' ')) AS w)
      ORDER BY 1 LIMIT 6
    ) x
  );
END;
$$;

-- =====================================================================
-- 5. What changes things
-- =====================================================================

-- Adds sports from the list. One that was stopped comes back.
CREATE OR REPLACE FUNCTION public.save_sports(p_school_id UUID, p_names TEXT[])
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_n INT;
BEGIN
  PERFORM sport_check(p_school_id, 'sports.setup');
  IF COALESCE(array_length(p_names, 1), 0) = 0 THEN RAISE EXCEPTION 'Choose at least one sport'; END IF;
  IF array_length(p_names, 1) > 60 THEN RAISE EXCEPTION 'That is more than 60 sports'; END IF;
  IF EXISTS (SELECT 1 FROM unnest(p_names) AS n WHERE sport_text(n) IS NULL OR length(sport_text(n)) > 60) THEN
    RAISE EXCEPTION 'Every sport needs a name, of 60 letters at most';
  END IF;
  WITH wanted AS (
    SELECT DISTINCT ON (lower(sport_text(n))) sport_text(n) AS name FROM unnest(p_names) AS n ORDER BY lower(sport_text(n))
  ), again AS (
    UPDATE sports p SET is_active = true FROM wanted w WHERE p.school_id = p_school_id AND lower(p.name) = lower(w.name) AND NOT p.is_active RETURNING 1
  ), added AS (
    INSERT INTO sports (school_id, name, created_by) SELECT p_school_id, w.name, auth.uid() FROM wanted w
    ON CONFLICT (school_id, (lower(name))) DO NOTHING RETURNING 1
  )
  SELECT (SELECT count(*) FROM again) + (SELECT count(*) FROM added) INTO v_n;
  RETURN v_n;
END;
$$;

-- Renames a sport, or stops or brings back one.
CREATE OR REPLACE FUNCTION public.save_sport(p_school_id UUID, p_id UUID, p_name TEXT, p_is_active BOOLEAN)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name TEXT := sport_text(p_name);
  v_n    INT;
BEGIN
  PERFORM sport_check(p_school_id, 'sports.setup');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  IF v_name IS NULL THEN RAISE EXCEPTION 'The sport needs a name'; END IF;
  IF length(v_name) > 60 THEN RAISE EXCEPTION 'A name of 60 letters at most'; END IF;
  IF EXISTS (SELECT 1 FROM sports WHERE id = p_id AND school_id <> p_school_id) THEN RAISE EXCEPTION 'This sport was not found' USING ERRCODE = '42501'; END IF;
  IF NOT COALESCE(p_is_active, true) THEN
    SELECT count(*) INTO v_n FROM sport_squads WHERE sport_id = p_id AND is_active;
    IF v_n > 0 THEN
      RAISE EXCEPTION '%', format('%s has %s that still %s. Stop %s first', v_name, CASE v_n WHEN 1 THEN 'a squad' ELSE v_n || ' squads' END,
        CASE v_n WHEN 1 THEN 'plays' ELSE 'play' END, CASE v_n WHEN 1 THEN 'it' ELSE 'them' END);
    END IF;
  END IF;
  INSERT INTO sports (id, school_id, name, is_active, created_by) VALUES (p_id, p_school_id, v_name, COALESCE(p_is_active, true), auth.uid())
  ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, is_active = EXCLUDED.is_active;
  RETURN p_id;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'There is a sport called "%" already', v_name;
END;
$$;

-- Adds a squad, or changes it.  p_values: { sport_id, name, gender, born_from, is_active }
CREATE OR REPLACE FUNCTION public.save_sport_squad(p_school_id UUID, p_id UUID, p_values JSONB)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name   TEXT := sport_text(p_values ->> 'name');
  v_gender TEXT := COALESCE(p_values ->> 'gender', 'mixed');
  v_born   DATE := NULLIF(p_values ->> 'born_from', '')::date;
  v_active BOOLEAN := COALESCE((p_values ->> 'is_active')::boolean, true);
  v_sport  sports;
  v_n      INT;
BEGIN
  PERFORM sport_check(p_school_id, 'sports.edit');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  IF EXISTS (SELECT 1 FROM sport_squads WHERE id = p_id AND school_id <> p_school_id) THEN RAISE EXCEPTION 'This squad was not found' USING ERRCODE = '42501'; END IF;
  PERFORM 1 FROM sport_squads WHERE id = p_id FOR UPDATE; -- nobody is added while it changes
  SELECT * INTO v_sport FROM sports WHERE id = (p_values ->> 'sport_id')::uuid AND school_id = p_school_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Choose a sport'; END IF;
  IF v_active AND NOT v_sport.is_active THEN RAISE EXCEPTION '% is not played now. Bring it back in Sports settings first', v_sport.name; END IF;
  IF v_name IS NULL THEN RAISE EXCEPTION 'The squad needs a name, such as "Under 17"'; END IF;
  IF length(v_name) > 60 THEN RAISE EXCEPTION 'A name of 60 letters at most'; END IF;
  IF v_gender NOT IN ('boys', 'girls', 'mixed') THEN RAISE EXCEPTION 'Choose girls, boys or both'; END IF;
  IF v_born IS NOT NULL AND NOT v_born BETWEEN DATE '1950-01-01' AND sport_today() THEN RAISE EXCEPTION 'Look at the day of birth again'; END IF;
  IF v_gender <> 'mixed' THEN
    SELECT count(*) INTO v_n FROM sport_squad_members m JOIN students s ON s.id = m.student_id
    WHERE m.squad_id = p_id AND m.left_on IS NULL AND sport_gender(s.gender) = CASE v_gender WHEN 'girls' THEN 'M' ELSE 'F' END;
    IF v_n > 0 THEN
      RAISE EXCEPTION '%', format('%s of its members %s. Take %s out first', v_n,
        CASE WHEN v_gender = 'girls' THEN CASE v_n WHEN 1 THEN 'is a boy' ELSE 'are boys' END ELSE CASE v_n WHEN 1 THEN 'is a girl' ELSE 'are girls' END END,
        CASE v_n WHEN 1 THEN 'that one' ELSE 'them' END);
    END IF;
  END IF;
  INSERT INTO sport_squads (id, school_id, sport_id, name, gender, born_from, is_active, created_by)
  VALUES (p_id, p_school_id, v_sport.id, v_name, v_gender, v_born, v_active, auth.uid())
  ON CONFLICT (id) DO UPDATE SET sport_id = EXCLUDED.sport_id, name = EXCLUDED.name, gender = EXCLUDED.gender, born_from = EXCLUDED.born_from, is_active = EXCLUDED.is_active;
  RETURN p_id;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'There is a % squad "%" for % already', v_sport.name, v_name, CASE v_gender WHEN 'mixed' THEN 'boys and girls' ELSE v_gender END;
END;
$$;

-- Who coaches a squad: all of them at once.  p_coaches: [{ staff_id, is_main }]
CREATE OR REPLACE FUNCTION public.set_sport_coaches(p_school_id UUID, p_squad_id UUID, p_coaches JSONB)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_list JSONB := CASE WHEN jsonb_typeof(p_coaches) = 'array' THEN p_coaches ELSE '[]' END;
BEGIN
  PERFORM sport_check(p_school_id, 'sports.setup');
  PERFORM 1 FROM sport_squads WHERE id = p_squad_id AND school_id = p_school_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'This squad was not found' USING ERRCODE = '42501'; END IF;
  IF jsonb_array_length(v_list) > 10 THEN RAISE EXCEPTION 'That is more than 10 coaches'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_to_recordset(v_list) AS c(staff_id UUID) WHERE NOT EXISTS (SELECT 1 FROM staff st WHERE st.id = c.staff_id AND st.school_id = p_school_id)) THEN
    RAISE EXCEPTION 'One of them is not on the staff list';
  END IF;
  IF (SELECT count(*) FROM jsonb_to_recordset(v_list) AS c(is_main BOOLEAN) WHERE c.is_main) > 1 THEN RAISE EXCEPTION 'Only one can be the main coach'; END IF;
  DELETE FROM sport_squad_coaches WHERE squad_id = p_squad_id AND staff_id NOT IN (SELECT c.staff_id FROM jsonb_to_recordset(v_list) AS c(staff_id UUID) WHERE c.staff_id IS NOT NULL);
  INSERT INTO sport_squad_coaches (squad_id, staff_id, school_id, is_main)
  SELECT DISTINCT ON (c.staff_id) p_squad_id, c.staff_id, p_school_id, COALESCE(c.is_main, false)
  FROM jsonb_to_recordset(v_list) AS c(staff_id UUID, is_main BOOLEAN) ORDER BY c.staff_id, c.is_main DESC NULLS LAST
  ON CONFLICT (squad_id, staff_id) DO UPDATE SET is_main = EXCLUDED.is_main;
END;
$$;

-- Learners join a squad. p_batch_id is made by the app: asked again, nothing is added twice.
CREATE OR REPLACE FUNCTION public.add_sport_members(p_school_id UUID, p_batch_id UUID, p_squad_id UUID, p_student_ids UUID[], p_day DATE)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_squad sport_squads;
  v_ids   UUID[] := ARRAY(SELECT DISTINCT x FROM unnest(p_student_ids) AS x WHERE x IS NOT NULL);
  v_done  INT;
  v_other TEXT;
BEGIN
  PERFORM sport_check_squad(p_school_id, p_squad_id);
  IF p_batch_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  SELECT * INTO v_squad FROM sport_squads WHERE id = p_squad_id FOR UPDATE; -- one at a time
  SELECT count(*) INTO v_done FROM sport_squad_members WHERE squad_id = p_squad_id AND batch_id = p_batch_id;
  IF v_done = 0 THEN
    IF NOT v_squad.is_active THEN RAISE EXCEPTION 'This squad no longer plays'; END IF;
    IF p_day IS NULL OR NOT p_day BETWEEN DATE '2000-01-01' AND sport_today() THEN RAISE EXCEPTION 'Look at the day again'; END IF;
    IF cardinality(v_ids) = 0 THEN RAISE EXCEPTION 'Choose at least one learner'; END IF;
    IF cardinality(v_ids) > 300 THEN RAISE EXCEPTION 'That is more than 300 learners. Add them in parts'; END IF;
    IF (SELECT count(*) FROM students WHERE id = ANY (v_ids) AND school_id = p_school_id AND COALESCE(status, 'Active') = 'Active') <> cardinality(v_ids) THEN
      RAISE EXCEPTION 'One of the learners was not found. Open the page again' USING HINT = 'changed';
    END IF;
    IF v_squad.gender <> 'mixed' THEN
      SELECT sport_name(first_name, last_name) INTO v_other FROM students
      WHERE id = ANY (v_ids) AND sport_gender(gender) = CASE v_squad.gender WHEN 'girls' THEN 'M' ELSE 'F' END LIMIT 1;
      IF v_other IS NOT NULL THEN RAISE EXCEPTION 'This squad is for %, and % is not one of them', v_squad.gender, v_other; END IF;
    END IF;
    INSERT INTO sport_squad_members (school_id, squad_id, student_id, joined_on, batch_id, created_by)
    SELECT p_school_id, p_squad_id, x, p_day, p_batch_id, auth.uid() FROM unnest(v_ids) AS x
    ON CONFLICT (squad_id, student_id) WHERE left_on IS NULL DO NOTHING;
    GET DIAGNOSTICS v_done = ROW_COUNT;
  END IF;
  RETURN jsonb_build_object('added', v_done);
END;
$$;

-- The position or event of a member.
CREATE OR REPLACE FUNCTION public.set_sport_position(p_school_id UUID, p_member_id UUID, p_position TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_squad UUID;
BEGIN
  SELECT squad_id INTO v_squad FROM sport_squad_members WHERE id = p_member_id AND school_id = p_school_id FOR UPDATE;
  PERFORM sport_check_squad(p_school_id, v_squad);
  IF length(sport_text(p_position)) > 80 THEN RAISE EXCEPTION 'Keep it short: 80 letters at most'; END IF;
  UPDATE sport_squad_members SET position = sport_text(p_position) WHERE id = p_member_id;
END;
$$;

-- Learners leave a squad. What they did in it stays.
CREATE OR REPLACE FUNCTION public.remove_sport_members(p_school_id UUID, p_squad_id UUID, p_member_ids UUID[], p_day DATE)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_n INT;
BEGIN
  PERFORM sport_check_squad(p_school_id, p_squad_id);
  IF p_day IS NULL OR NOT p_day BETWEEN DATE '2000-01-01' AND sport_today() THEN RAISE EXCEPTION 'Look at the day again'; END IF;
  UPDATE sport_squad_members SET left_on = greatest(p_day, joined_on), left_by = auth.uid()
  WHERE squad_id = p_squad_id AND id = ANY (p_member_ids) AND left_on IS NULL;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  RETURN v_n;
END;
$$;

-- What parents agreed to, from the forms that they signed.
--   p_rows  [{ student_id, may_play, may_travel, may_photo, given_by, note }]
CREATE OR REPLACE FUNCTION public.record_sport_consent(p_school_id UUID, p_year INT, p_given_on DATE, p_rows JSONB)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rows JSONB := CASE WHEN jsonb_typeof(p_rows) = 'array' THEN p_rows ELSE '[]' END;
BEGIN
  PERFORM sport_check(p_school_id, 'sports.edit');
  IF p_year IS NULL OR p_year NOT BETWEEN 2000 AND 2100 THEN RAISE EXCEPTION 'Choose the year'; END IF;
  IF p_given_on IS NULL OR NOT p_given_on BETWEEN DATE '2000-01-01' AND sport_today() THEN RAISE EXCEPTION 'Look at the day they signed again'; END IF;
  IF jsonb_array_length(v_rows) = 0 THEN RAISE EXCEPTION 'Choose at least one learner'; END IF;
  IF jsonb_array_length(v_rows) > 300 THEN RAISE EXCEPTION 'That is more than 300 learners. Record them in parts'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_to_recordset(v_rows) AS r(student_id UUID) WHERE NOT EXISTS (SELECT 1 FROM students s WHERE s.id = r.student_id AND s.school_id = p_school_id)) THEN
    RAISE EXCEPTION 'One of the learners was not found. Open the page again';
  END IF;
  IF (SELECT count(DISTINCT r.student_id) < count(*) FROM jsonb_to_recordset(v_rows) AS r(student_id UUID)) THEN RAISE EXCEPTION 'One of the learners is there twice'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_to_recordset(v_rows) AS r(given_by TEXT) WHERE sport_text(r.given_by) IS NULL) THEN RAISE EXCEPTION 'Say who signed for each learner'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_to_recordset(v_rows) AS r(may_play BOOLEAN, may_travel BOOLEAN, may_photo BOOLEAN) WHERE r.may_play IS NULL OR r.may_travel IS NULL OR r.may_photo IS NULL) THEN
    RAISE EXCEPTION 'Say yes or no to each question';
  END IF;
  INSERT INTO sport_consents AS c (school_id, student_id, year, may_play, may_travel, may_photo, given_by, given_on, note, recorded_by)
  SELECT p_school_id, r.student_id, p_year, r.may_play, r.may_travel, r.may_photo, sport_text(r.given_by), p_given_on, sport_text(r.note), auth.uid()
  FROM jsonb_to_recordset(v_rows) AS r(student_id UUID, may_play BOOLEAN, may_travel BOOLEAN, may_photo BOOLEAN, given_by TEXT, note TEXT)
  ORDER BY r.student_id
  ON CONFLICT (school_id, student_id, year) DO UPDATE SET may_play = EXCLUDED.may_play, may_travel = EXCLUDED.may_travel, may_photo = EXCLUDED.may_photo,
    given_by = EXCLUDED.given_by, given_on = EXCLUDED.given_on, note = EXCLUDED.note, recorded_at = now(), recorded_by = auth.uid()
  WHERE (c.may_play, c.may_travel, c.may_photo, c.given_by, c.given_on, c.note) IS DISTINCT FROM (EXCLUDED.may_play, EXCLUDED.may_travel, EXCLUDED.may_photo, EXCLUDED.given_by, EXCLUDED.given_on, EXCLUDED.note);
  RETURN jsonb_array_length(v_rows);
END;
$$;

-- The words of the consent form. Empty: the words of the app.
CREATE OR REPLACE FUNCTION public.save_sport_settings(p_school_id UUID, p_consent_words TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM sport_check(p_school_id, 'sports.setup');
  IF length(p_consent_words) > 2000 THEN RAISE EXCEPTION 'Keep it to 2,000 letters, so that the form stays on one page'; END IF;
  INSERT INTO sport_settings (school_id, consent_words) VALUES (p_school_id, NULLIF(btrim(p_consent_words), ''))
  ON CONFLICT (school_id) DO UPDATE SET consent_words = EXCLUDED.consent_words;
END;
$$;

-- =====================================================================
-- 6. Who may call what
-- =====================================================================

DO $$
DECLARE
  f RECORD;
BEGIN
  -- "sport" or "sports" as a word of its own, so that nothing about transport is touched.
  FOR f IN SELECT p.oid::regprocedure AS name, p.proname FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname ~ '(^|_)sports?(_|$)' LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.name);
    -- The names that begin with sport_ are parts of the others.
    IF f.proname NOT LIKE 'sport\_%' THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f.name); END IF;
  END LOOP;
END;
$$;

NOTIFY pgrst, 'reload schema';
