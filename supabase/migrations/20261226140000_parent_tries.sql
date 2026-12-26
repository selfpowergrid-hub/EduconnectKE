-- A limit on wrong tries at the parent portal.
--
-- Parents have no password: a phone number and an admission number are enough. Until now
-- anyone could try as many as they liked, one after the other.
--
--   parent_tries        the wrong tries of the last day. Nobody can read it, only the server
--   start_parent_try()  called by the server function parent-portal before it looks. Writes the
--                       try down and gives its number, or null when there were too many. When
--                       the details are right, the server function takes the try away again
--
-- The limits, for wrong tries only:
--   one phone number      10 in 15 minutes and 40 in a day
--   one admission number  20 in 15 minutes
--
-- Safe to run again. The server function also works before this has run, without a limit.

CREATE TABLE IF NOT EXISTS parent_tries (
  id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  school_id UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  phone     TEXT NOT NULL,   -- as normalize_phone() writes it
  adm_no    TEXT NOT NULL,   -- in capitals
  tried_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS parent_tries_school_idx ON parent_tries (school_id, tried_at);

-- Row security without a policy, and no rights: closed to everyone who comes with a browser.
ALTER TABLE parent_tries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON parent_tries FROM PUBLIC, anon, authenticated;
GRANT ALL ON parent_tries TO service_role;

CREATE OR REPLACE FUNCTION public.start_parent_try(p_school_id UUID, p_phone TEXT, p_adm_no TEXT)
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_adm  TEXT := upper(trim(p_adm_no));
  v_soon TIMESTAMPTZ := now() - interval '15 minutes';
  v_id   BIGINT;
BEGIN
  -- One at a time for each school: a hundred tries at once would otherwise all count none.
  PERFORM pg_advisory_xact_lock(hashtextextended('parent_tries ' || p_school_id, 0));

  DELETE FROM parent_tries WHERE tried_at < now() - interval '1 day';

  IF (SELECT count(*) FILTER (WHERE t.phone = p_phone AND t.tried_at > v_soon) >= 10
          OR count(*) FILTER (WHERE t.phone = p_phone) >= 40
          OR count(*) FILTER (WHERE t.adm_no = v_adm AND t.tried_at > v_soon) >= 20
      FROM parent_tries t WHERE t.school_id = p_school_id) THEN
    RETURN NULL;
  END IF;

  INSERT INTO parent_tries (school_id, phone, adm_no) VALUES (p_school_id, p_phone, v_adm) RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.start_parent_try(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.start_parent_try(UUID, TEXT, TEXT) TO service_role;
