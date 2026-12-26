-- Suppliers, payroll and bank accounts: what was wrong or missing in the database.
--
--   payroll_rates             the NSSF limit from February 2026 (108,000, before it was
--                             72,000). PAYE, SHIF and Housing Levy are the same
--   supplier_invoices         one bill for one order. While the bill was a draft, the order
--                             could be billed a second time
--   use_supplier_credit()     new: money that was paid ahead to a supplier goes to their
--                             open bills, the oldest first. Only for the triggers here.
--                             Nobody can call it
--   void_supplier_payment()   the same as before, and then uses what else was paid ahead
--   save_bank_account()       new: add or change a bank, M-PESA or cash account, with its own
--                             account in the ledger. Until now the app had no way to do that
--
-- Payrolls that are approved stay as they are. A draft is worked out with the new limit when
-- someone presses "Work it out again".
--
-- At the end, what was paid ahead before is used for the bills that are open now. What the
-- school owes a supplier in all stays the same, and nothing is posted to the ledger.
--
-- Safe to run again. Run it after 20261225130000.

-- =====================================================================
-- 1. NSSF from February 2026
-- =====================================================================

-- NSSF Act 2013, the fourth year: 6% from the employee and 6% from the school, on pay up to
-- 108,000 a month. At most 6,480 each.
INSERT INTO payroll_rates (effective_from, rates, notes)
SELECT '2026-02-01', jsonb_set(rates, '{nssf,upper_limit}', '108000'),
       'As from February 2025, and NSSF Act 2013 year-4 upper limit 108,000.'
FROM payroll_rates WHERE effective_from = '2025-02-01'
ON CONFLICT (effective_from) DO NOTHING;

-- =====================================================================
-- 2. One bill for one order
-- =====================================================================

CREATE OR REPLACE FUNCTION public.supplier_invoices_one_per_order()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order TEXT;
  v_bill  TEXT;
BEGIN
  IF NEW.purchase_order_id IS NULL THEN RETURN NEW; END IF;
  SELECT lpo_no INTO v_order FROM purchase_orders WHERE id = NEW.purchase_order_id FOR UPDATE; -- one at a time
  SELECT bill_no INTO v_bill FROM supplier_invoices
  WHERE purchase_order_id = NEW.purchase_order_id AND status <> 'void' AND id <> NEW.id LIMIT 1;
  IF v_bill IS NOT NULL THEN
    RAISE EXCEPTION '% has a bill already: %', v_order, v_bill;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS supplier_invoices_one_per_order ON supplier_invoices;
CREATE TRIGGER supplier_invoices_one_per_order
  BEFORE INSERT ON supplier_invoices
  FOR EACH ROW EXECUTE FUNCTION public.supplier_invoices_one_per_order();

-- =====================================================================
-- 3. Money that was paid ahead to a supplier
-- =====================================================================

CREATE OR REPLACE FUNCTION public.use_supplier_credit(p_supplier_id UUID)
RETURNS NUMERIC
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_pay  RECORD;
  v_bill RECORD;
  v_left NUMERIC;
  v_take NUMERIC;
  v_used NUMERIC := 0;
BEGIN
  PERFORM 1 FROM suppliers WHERE id = p_supplier_id FOR UPDATE; -- one at a time

  FOR v_pay IN
    SELECT p.id, p.school_id, p.amount - COALESCE((SELECT SUM(a.amount) FROM supplier_payment_allocations a WHERE a.payment_id = p.id), 0) AS ahead
    FROM supplier_payments p
    WHERE p.supplier_id = p_supplier_id AND p.status = 'active'
    ORDER BY p.paid_at, p.created_at, p.id
  LOOP
    v_left := v_pay.ahead;
    CONTINUE WHEN v_left <= 0;
    FOR v_bill IN
      SELECT i.id, i.total - COALESCE((SELECT SUM(a.amount) FROM supplier_payment_allocations a WHERE a.invoice_id = i.id), 0) AS open
      FROM supplier_invoices i
      WHERE i.supplier_id = p_supplier_id AND i.status IN ('posted', 'part_paid')
      ORDER BY i.bill_date, i.created_at, i.id
    LOOP
      EXIT WHEN v_left <= 0;
      v_take := LEAST(v_left, v_bill.open);
      CONTINUE WHEN v_take <= 0;
      INSERT INTO supplier_payment_allocations (school_id, payment_id, invoice_id, amount)
      VALUES (v_pay.school_id, v_pay.id, v_bill.id, v_take)
      ON CONFLICT (payment_id, invoice_id) DO UPDATE SET amount = supplier_payment_allocations.amount + EXCLUDED.amount;
      v_left := v_left - v_take;
      v_used := v_used + v_take;
    END LOOP;
  END LOOP;
  RETURN v_used;
END;
$$;
REVOKE ALL ON FUNCTION public.use_supplier_credit(UUID) FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.supplier_invoices_use_credit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.use_supplier_credit(NEW.supplier_id);
  RETURN NEW;
END;
$$;

-- By its name it comes after supplier_invoices_post_gl: first the bill is in the ledger.
DROP TRIGGER IF EXISTS supplier_invoices_use_credit ON supplier_invoices;
CREATE TRIGGER supplier_invoices_use_credit
  AFTER UPDATE ON supplier_invoices
  FOR EACH ROW WHEN (OLD.status = 'draft' AND NEW.status = 'posted')
  EXECUTE FUNCTION public.supplier_invoices_use_credit();

CREATE OR REPLACE FUNCTION public.void_supplier_payment(p_school_id UUID, p_payment_id UUID, p_reason TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_supplier UUID;
BEGIN
  IF NOT public.is_school_admin(p_school_id)
     AND NOT public.is_finance_staff(p_school_id) THEN
    RAISE EXCEPTION 'Not authorized to void supplier payments';
  END IF;

  -- First it leaves the bills, whose status follows. Then it is void, and a trigger posts the
  -- opposite entry to the ledger.
  DELETE FROM supplier_payment_allocations
  WHERE payment_id = p_payment_id AND school_id = p_school_id;

  UPDATE supplier_payments SET status = 'voided', void_reason = p_reason
  WHERE id = p_payment_id AND school_id = p_school_id AND status = 'active'
  RETURNING supplier_id INTO v_supplier;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment not found (or already void)';
  END IF;

  PERFORM public.use_supplier_credit(v_supplier);
  RETURN jsonb_build_object('ok', true);
END;
$$;
REVOKE ALL ON FUNCTION public.void_supplier_payment(UUID, UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.void_supplier_payment(UUID, UUID, TEXT) TO authenticated;

-- =====================================================================
-- 4. Bank, M-PESA and cash accounts
-- =====================================================================

-- p_id is made in the browser, so that saving twice makes one account. p_is_default: fees that
-- are paid this way go to this account, and no longer to the one that had them.
CREATE OR REPLACE FUNCTION public.save_bank_account(
  p_school_id  UUID,
  p_id         UUID,
  p_name       TEXT,
  p_kind       TEXT,
  p_bank_name  TEXT DEFAULT NULL,
  p_branch     TEXT DEFAULT NULL,
  p_account_no TEXT DEFAULT NULL,
  p_is_default BOOLEAN DEFAULT false,
  p_is_active  BOOLEAN DEFAULT true
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_name    TEXT := NULLIF(trim(COALESCE(p_name, '')), '');
  v_old     bank_accounts%ROWTYPE;
  v_new     bank_accounts%ROWTYPE;
  v_code    INT;
  v_ledger  UUID;
  v_balance NUMERIC;
  v_default BOOLEAN;
BEGIN
  IF NOT public.is_finance_staff(p_school_id) THEN
    RAISE EXCEPTION 'Not authorized to change the accounts of this school' USING ERRCODE = '42501';
  END IF;
  IF v_name IS NULL THEN RAISE EXCEPTION 'The account needs a name'; END IF;
  IF p_kind IS NULL OR p_kind NOT IN ('bank', 'mpesa', 'petty_cash') THEN RAISE EXCEPTION 'Unknown kind of account'; END IF;

  PERFORM pg_advisory_xact_lock(hashtext('bank_accounts' || p_school_id::TEXT));
  SELECT * INTO v_old FROM bank_accounts WHERE id = p_id;
  IF v_old.id IS NOT NULL AND v_old.school_id <> p_school_id THEN
    RAISE EXCEPTION 'Unknown account for this school';
  END IF;
  IF EXISTS (SELECT 1 FROM bank_accounts WHERE school_id = p_school_id AND lower(name) = lower(v_name) AND id IS DISTINCT FROM p_id) THEN
    RAISE EXCEPTION 'There is an account named % already', v_name;
  END IF;

  -- There is always one account for each way to pay.
  v_default := COALESCE(p_is_default, false) OR NOT EXISTS (
    SELECT 1 FROM bank_accounts WHERE school_id = p_school_id AND kind = p_kind AND is_default AND id IS DISTINCT FROM p_id);

  IF v_old.id IS NOT NULL THEN
    IF p_kind <> v_old.kind THEN RAISE EXCEPTION 'The kind of an account cannot change'; END IF;
    IF NOT COALESCE(p_is_active, true) THEN
      IF v_default THEN RAISE EXCEPTION 'Fees go to this account. Let them go to another one first'; END IF;
      SELECT COALESCE(SUM(debit - credit), 0) INTO v_balance FROM gl_journal_lines WHERE account_id = v_old.gl_account_id;
      IF v_balance <> 0 THEN
        RAISE EXCEPTION 'There is still KES % in this account. Move it to another one first', to_char(v_balance, 'FM999,999,999,990.00');
      END IF;
    END IF;
  ELSE
    -- The next free number after 1010, so that it stands with the other money in the ledger.
    SELECT n INTO v_code FROM generate_series(1011, 1099) n
    WHERE NOT EXISTS (SELECT 1 FROM gl_accounts WHERE school_id = p_school_id AND code = n::TEXT) ORDER BY n LIMIT 1;
    IF v_code IS NULL THEN RAISE EXCEPTION 'No number between 1011 and 1099 is free for this account in the ledger'; END IF;
    INSERT INTO gl_accounts (school_id, code, name, type, subtype, is_system)
    VALUES (p_school_id, v_code::TEXT, v_name, 'asset', CASE p_kind WHEN 'petty_cash' THEN 'cash' ELSE p_kind END, false)
    RETURNING id INTO v_ledger;
  END IF;

  IF v_default THEN
    UPDATE bank_accounts SET is_default = false
    WHERE school_id = p_school_id AND kind = p_kind AND is_default AND id IS DISTINCT FROM p_id;
  END IF;

  INSERT INTO bank_accounts (id, school_id, name, kind, bank_name, branch, account_no, gl_account_id, is_default, is_active)
  VALUES (p_id, p_school_id, v_name, p_kind, NULLIF(trim(p_bank_name), ''), NULLIF(trim(p_branch), ''), NULLIF(trim(p_account_no), ''),
          COALESCE(v_old.gl_account_id, v_ledger), v_default, COALESCE(p_is_active, true))
  ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name, bank_name = EXCLUDED.bank_name, branch = EXCLUDED.branch, account_no = EXCLUDED.account_no,
    is_default = EXCLUDED.is_default, is_active = EXCLUDED.is_active
  RETURNING * INTO v_new;

  -- Its account in the ledger has the same name, unless the app came with that one.
  UPDATE gl_accounts SET name = v_name WHERE id = v_new.gl_account_id AND NOT is_system AND name <> v_name;
  RETURN to_jsonb(v_new);
END;
$$;
REVOKE ALL ON FUNCTION public.save_bank_account(UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_bank_account(UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN, BOOLEAN) TO authenticated;

-- =====================================================================
-- 5. What was paid ahead until now
-- =====================================================================

DO $$
DECLARE v_supplier UUID;
BEGIN
  FOR v_supplier IN
    SELECT DISTINCT p.supplier_id FROM supplier_payments p
    WHERE p.status = 'active'
      AND p.amount > COALESCE((SELECT SUM(a.amount) FROM supplier_payment_allocations a WHERE a.payment_id = p.id), 0)
  LOOP
    PERFORM public.use_supplier_credit(v_supplier);
  END LOOP;
END;
$$;

NOTIFY pgrst, 'reload schema';
