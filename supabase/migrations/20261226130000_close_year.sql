-- Closing a year, locking the books, and the audit log: what was wrong in the database.
--
--   fee_audit_row()        fiscal_locks has no column "id", and this function asked for it. So
--                          every lock was refused, and with it every closing of a year:
--                          nobody has been able to close one until now
--   gl_journals_fiscal_lock()  the closing entry itself may be on the last day of a year whose
--                          books are locked. All others are refused as before
--   close_fiscal_year()    a year that was opened again can be closed again. A year that is not
--                          over, or that is before one that is closed, cannot be closed
--   reopen_fiscal_year()   looks at the closings that count, not at those that were taken back
--   set_fiscal_lock()      not for a day that is still to come: the school could not record
--                          anything until then
--   fee_audit_logs         entries by hand, money moved between accounts and closings are in it
--                          now. What is in it about salaries is only for those who may see
--                          payroll: an auditor could read everyone's salary there
--
-- No figure changes. Safe to run again. Run it after 20261226120000.

-- =====================================================================
-- 1. The audit log
-- =====================================================================

CREATE OR REPLACE FUNCTION public.fee_audit_row()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_old JSONB := CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN to_jsonb(OLD) END;
  v_new JSONB := CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN to_jsonb(NEW) END;
  v_row JSONB := COALESCE(v_new, v_old);
BEGIN
  INSERT INTO fee_audit_logs (school_id, actor_id, action, entity, entity_id, before, after)
  VALUES (
    (v_row ->> 'school_id')::uuid, auth.uid(), lower(TG_OP), TG_TABLE_NAME,
    COALESCE(v_row ->> 'id', v_row ->> 'school_id')::uuid, v_old, v_new
  );
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS gl_journals_audit ON gl_journals;
CREATE TRIGGER gl_journals_audit
  AFTER INSERT ON gl_journals
  FOR EACH ROW WHEN (NEW.source_type IN ('manual', 'bank_transfer', 'year_close', 'year_close_reversal'))
  EXECUTE FUNCTION public.fee_audit_row();

DROP POLICY IF EXISTS fee_audit_logs_read ON fee_audit_logs;
CREATE POLICY fee_audit_logs_read ON fee_audit_logs FOR SELECT TO authenticated USING (
  school_id IN (SELECT public.my_schools('finance.audit'))
  AND (entity NOT IN ('staff_payroll_profiles', 'payroll_runs', 'payslips', 'payslip_lines', 'statutory_payments')
       OR school_id IN (SELECT public.my_schools('finance.payroll')))
);

-- =====================================================================
-- 2. The lock
-- =====================================================================

-- Only the two functions below make an entry of these kinds.
CREATE OR REPLACE FUNCTION public.gl_journals_fiscal_lock()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_lock DATE;
BEGIN
  IF NEW.source_type IN ('year_close', 'year_close_reversal') THEN RETURN NEW; END IF;
  SELECT locked_through INTO v_lock FROM fiscal_locks WHERE school_id = NEW.school_id;
  IF v_lock IS NOT NULL AND NEW.entry_date <= v_lock THEN
    RAISE EXCEPTION 'The books are locked up to %, and this is dated %',
      to_char(v_lock, 'FMDD FMMonth YYYY'), to_char(NEW.entry_date, 'FMDD FMMonth YYYY');
  END IF;
  RETURN NEW;
END;
$$;

-- The day of the last closing that counts: one that was not taken back. before: only those
-- before this day.
CREATE OR REPLACE FUNCTION public.last_year_close(p_school_id UUID, p_before DATE DEFAULT NULL)
RETURNS DATE
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT max(c.entry_date) FROM gl_journals c
  WHERE c.school_id = p_school_id AND c.source_type = 'year_close'
    AND (p_before IS NULL OR c.entry_date < p_before)
    AND NOT EXISTS (SELECT 1 FROM gl_journals r
                    WHERE r.school_id = p_school_id AND r.source_type = 'year_close_reversal' AND r.source_id = c.id);
$$;

REVOKE ALL ON FUNCTION public.last_year_close(UUID, DATE) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.set_fiscal_lock(p_school_id UUID, p_locked_through DATE)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_last_close DATE;
BEGIN
  IF NOT public.is_school_admin(p_school_id) THEN
    RAISE EXCEPTION 'Only an administrator can lock the books';
  END IF;
  IF p_locked_through > (now() AT TIME ZONE 'Africa/Nairobi')::date THEN
    RAISE EXCEPTION '% is still to come', to_char(p_locked_through, 'FMDD FMMonth YYYY');
  END IF;

  v_last_close := public.last_year_close(p_school_id);
  IF v_last_close IS NOT NULL AND (p_locked_through IS NULL OR p_locked_through < v_last_close) THEN
    RAISE EXCEPTION 'The year % is closed, so the books stay locked up to its end. Open that year again first', extract(year FROM v_last_close);
  END IF;

  IF p_locked_through IS NULL THEN
    DELETE FROM fiscal_locks WHERE school_id = p_school_id;
  ELSE
    INSERT INTO fiscal_locks (school_id, locked_through, set_by)
    VALUES (p_school_id, p_locked_through, auth.uid())
    ON CONFLICT (school_id)
    DO UPDATE SET locked_through = p_locked_through, set_by = auth.uid(), set_at = now();
  END IF;

  RETURN jsonb_build_object('ok', true, 'locked_through', p_locked_through);
END;
$$;

REVOKE ALL ON FUNCTION public.set_fiscal_lock(UUID, DATE) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_fiscal_lock(UUID, DATE) TO authenticated;

-- =====================================================================
-- 3. Closing a year, and opening it again
-- =====================================================================

CREATE OR REPLACE FUNCTION public.close_fiscal_year(p_school_id UUID, p_year INT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_year_end DATE := make_date(p_year, 12, 31);
  v_last     DATE;
  v_fund     UUID;
  v_no       INT;
  v_jid      UUID;
  v_surplus  NUMERIC := 0;   -- more than 0: the school earned more than it spent
  v_lines    INT := 0;
  v_accounts UUID[];
  v_balances NUMERIC[];
BEGIN
  IF NOT public.is_school_admin(p_school_id) THEN
    RAISE EXCEPTION 'Only an administrator can close a year';
  END IF;
  IF v_year_end >= (now() AT TIME ZONE 'Africa/Nairobi')::date THEN
    RAISE EXCEPTION 'The year % is not over yet', p_year;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('close ' || p_school_id)); -- one at a time
  v_last := public.last_year_close(p_school_id);
  IF v_last = v_year_end THEN
    RAISE EXCEPTION 'The year % is closed already', p_year;
  ELSIF v_last > v_year_end THEN
    RAISE EXCEPTION 'The year % after it is closed already', extract(year FROM v_last);
  END IF;

  SELECT id INTO v_fund FROM gl_accounts
  WHERE school_id = p_school_id AND sys_key = 'ACCUMULATED_FUND';
  IF v_fund IS NULL THEN
    RAISE EXCEPTION 'The account "Accumulated Fund" is missing from the list of accounts';
  END IF;

  -- Every income and expense account to nothing, as at the end of the year. Years that are
  -- closed are at nothing already, so everything until that day is right.
  SELECT array_agg(c.id), array_agg(c.bal), count(*), COALESCE(-sum(c.bal), 0)
  INTO v_accounts, v_balances, v_lines, v_surplus
  FROM (
    SELECT a.id, round(sum(l.debit - l.credit), 2) AS bal
    FROM gl_accounts a
    JOIN gl_journal_lines l ON l.account_id = a.id
    JOIN gl_journals j      ON j.id = l.journal_id
    WHERE a.school_id = p_school_id AND a.type IN ('income', 'expense') AND j.entry_date <= v_year_end
    GROUP BY a.id
    HAVING round(sum(l.debit - l.credit), 2) <> 0
  ) c;

  -- Also when there is nothing to move: this entry is how the year is known to be closed.
  v_no := public.next_fee_doc_no(p_school_id, 'JRN', p_year);
  INSERT INTO gl_journals (school_id, journal_no, entry_date, source_type, memo, posted_by)
  VALUES (p_school_id, 'JRN-' || p_year || '-' || lpad(v_no::TEXT, 6, '0'),
          v_year_end, 'year_close', 'Year-end close ' || p_year, auth.uid())
  RETURNING id INTO v_jid;
  INSERT INTO gl_journal_lines (school_id, journal_id, account_id, debit, credit, narration)
  SELECT p_school_id, v_jid, a.id, greatest(-c.bal, 0), greatest(c.bal, 0), 'Close ' || p_year || ' — ' || a.name
  FROM unnest(v_accounts, v_balances) AS c (id, bal) JOIN gl_accounts a ON a.id = c.id;
  IF v_surplus <> 0 THEN
    INSERT INTO gl_journal_lines (school_id, journal_id, account_id, debit, credit, narration)
    VALUES (p_school_id, v_jid, v_fund, greatest(-v_surplus, 0), greatest(v_surplus, 0),
            CASE WHEN v_surplus > 0 THEN 'Surplus for ' || p_year || ' to Accumulated Fund'
                 ELSE 'Deficit for ' || p_year || ' from Accumulated Fund' END);
  END IF;

  -- A lock that is later stays.
  INSERT INTO fiscal_locks (school_id, locked_through, set_by)
  VALUES (p_school_id, v_year_end, auth.uid())
  ON CONFLICT (school_id)
  DO UPDATE SET locked_through = greatest(fiscal_locks.locked_through, v_year_end), set_by = auth.uid(), set_at = now();

  RETURN jsonb_build_object('ok', true, 'year', p_year, 'surplus', v_surplus, 'accounts_closed', v_lines);
END;
$$;

REVOKE ALL ON FUNCTION public.close_fiscal_year(UUID, INT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.close_fiscal_year(UUID, INT) TO authenticated;

CREATE OR REPLACE FUNCTION public.reopen_fiscal_year(p_school_id UUID, p_year INT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_year_end DATE := make_date(p_year, 12, 31);
  v_last     DATE;
  v_before   DATE;
  v_close    gl_journals%ROWTYPE;
  v_no       INT;
  v_jid      UUID;
BEGIN
  IF NOT public.is_school_admin(p_school_id) THEN
    RAISE EXCEPTION 'Only an administrator can open a year again';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('close ' || p_school_id)); -- one at a time
  v_last := public.last_year_close(p_school_id);
  IF v_last IS NULL OR v_last < v_year_end THEN
    RAISE EXCEPTION 'The year % is not closed', p_year;
  ELSIF v_last > v_year_end THEN
    RAISE EXCEPTION 'The year % after it is closed too. Open that one first', extract(year FROM v_last);
  END IF;
  SELECT * INTO v_close FROM gl_journals c
  WHERE c.school_id = p_school_id AND c.source_type = 'year_close' AND c.entry_date = v_year_end
    AND NOT EXISTS (SELECT 1 FROM gl_journals r
                    WHERE r.school_id = p_school_id AND r.source_type = 'year_close_reversal' AND r.source_id = c.id);

  v_no := public.next_fee_doc_no(p_school_id, 'JRN', p_year);
  INSERT INTO gl_journals (school_id, journal_no, entry_date, source_type, source_id, memo, posted_by)
  VALUES (p_school_id, 'JRN-' || p_year || '-' || lpad(v_no::TEXT, 6, '0'),
          v_year_end, 'year_close_reversal', v_close.id,
          'Reopen ' || p_year || ' — reversal of ' || v_close.journal_no, auth.uid())
  RETURNING id INTO v_jid;
  INSERT INTO gl_journal_lines (school_id, journal_id, account_id, debit, credit, narration)
  SELECT school_id, v_jid, account_id, credit, debit,   -- the two sides change places
         'Reopen ' || p_year || ' — ' || COALESCE(narration, '')
  FROM gl_journal_lines WHERE journal_id = v_close.id;

  -- The lock goes back to the end of the year before, if that is closed.
  v_before := public.last_year_close(p_school_id, v_year_end);
  IF v_before IS NULL THEN
    DELETE FROM fiscal_locks WHERE school_id = p_school_id;
  ELSE
    UPDATE fiscal_locks SET locked_through = v_before, set_by = auth.uid(), set_at = now()
    WHERE school_id = p_school_id;
  END IF;

  RETURN jsonb_build_object('ok', true, 'year', p_year, 'locked_through', v_before);
END;
$$;

REVOKE ALL ON FUNCTION public.reopen_fiscal_year(UUID, INT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reopen_fiscal_year(UUID, INT) TO authenticated;
