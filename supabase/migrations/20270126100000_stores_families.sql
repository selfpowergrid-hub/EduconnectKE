-- Stores, step 8: the store and the fees of a family.
--
--   store_items.family_price   what a family pays for one, such as a school sweater. Only a proposal: see below
--   store_charges              something that a learner got from the store and that the family pays for. The store asks
--                              for it, and only Finance puts it on the invoice, leaves it off, or takes it off again.
--                              As for lost books and sports kit, and through the same functions
--   store_deliveries           can come from the family of a learner, in place of fees: maize, beans, firewood. The store
--                              writes down what came. Finance says what it is worth, and it is then a payment of fees
--                              with a receipt. Or Finance says why it does not count
--   fee_payments               can be paid in goods: method 'goods', with the account that is charged for them
--
-- Goods are no money. Such a payment never comes into cash, M-PESA or a bank. In the books it is an expense, such as food,
-- against what the learner owed: as if the school had been paid and had bought the food with it. Until now a fee was
-- always paid in money: fee_ledger_on_payment() and gl_bridge_fee_entry() know the difference now.
--
-- What the goods are worth in the stock is what Finance counted for them. So the cost of food stays right.
--
-- A delivery that was counted as fees cannot be taken back before its receipt is made void. When that receipt is made
-- void, the delivery waits for Finance again. A voucher can be taken back at any time: what was charged then shows in
-- Finance as something to take off.
--
-- Safe to run again. Run it after 20270125100000. Run it again after an earlier step of Stores, 20260703140000 or
-- 20260707000000 was run again: they bring back older versions of the functions here.

-- =====================================================================
-- 1. The tables
-- =====================================================================

ALTER TABLE public.store_items ADD COLUMN IF NOT EXISTS family_price NUMERIC(12, 2) CHECK (family_price > 0); -- for one unit, not for a pack

CREATE TABLE IF NOT EXISTS public.store_charges (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  line_id    UUID NOT NULL UNIQUE REFERENCES store_issue_lines(id) ON DELETE CASCADE,
  outcome    TEXT NOT NULL DEFAULT 'to_charge' CHECK (outcome IN ('to_charge', 'charged', 'paid', 'sent_back')),
  amount     NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  reason     TEXT,                                         -- of Finance: why it is not charged, or how it was paid
  asked_by   UUID,
  decided_on DATE NOT NULL,                                -- to_charge: the day on which it was asked for
  decided_by UUID,
  batch_id   UUID,                                         -- of charge_store_goods() and settle_store_goods()
  invoice_id UUID REFERENCES fee_invoices(id) ON DELETE SET NULL,
  item_id    UUID REFERENCES fee_invoice_items(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS store_charges_school ON public.store_charges (school_id, outcome);
CREATE INDEX IF NOT EXISTS store_charges_batch ON public.store_charges (batch_id) WHERE batch_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS store_charges_invoice ON public.store_charges (invoice_id) WHERE invoice_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS store_charges_item ON public.store_charges (item_id) WHERE item_id IS NOT NULL;

ALTER TABLE public.fee_payments ADD COLUMN IF NOT EXISTS goods_account_id UUID REFERENCES gl_accounts(id);
ALTER TABLE public.fee_payments DROP CONSTRAINT IF EXISTS fee_payments_goods;
ALTER TABLE public.fee_payments ADD CONSTRAINT fee_payments_goods CHECK ((lower(COALESCE(method, '')) = 'goods') = (goods_account_id IS NOT NULL)) NOT VALID;
CREATE INDEX IF NOT EXISTS fee_payments_goods_account ON public.fee_payments (goods_account_id) WHERE goods_account_id IS NOT NULL;

-- from_name is the name of the learner on that day. It stays when they are gone.
ALTER TABLE public.store_deliveries
  ADD COLUMN IF NOT EXISTS student_id     UUID REFERENCES students(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS payment_id     UUID REFERENCES fee_payments(id) ON DELETE SET NULL, -- what it counted as
  ADD COLUMN IF NOT EXISTS fee_reason     TEXT,                                                -- why it does not count
  ADD COLUMN IF NOT EXISTS fee_decided_on DATE,
  ADD COLUMN IF NOT EXISTS fee_decided_by UUID;
ALTER TABLE public.store_deliveries DROP CONSTRAINT IF EXISTS store_deliveries_source_check;
ALTER TABLE public.store_deliveries ADD CONSTRAINT store_deliveries_source_check CHECK (source IN ('supplier', 'bought', 'farm', 'given', 'fees'));
ALTER TABLE public.store_deliveries DROP CONSTRAINT IF EXISTS store_deliveries_fees;
ALTER TABLE public.store_deliveries ADD CONSTRAINT store_deliveries_fees CHECK ((source = 'fees' OR (student_id IS NULL AND payment_id IS NULL AND fee_reason IS NULL)) AND (payment_id IS NULL OR (fee_reason IS NULL AND voided_at IS NULL)));
CREATE INDEX IF NOT EXISTS store_deliveries_student ON public.store_deliveries (student_id) WHERE student_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS store_deliveries_payment ON public.store_deliveries (payment_id) WHERE payment_id IS NOT NULL;

ALTER TABLE public.store_charges ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.store_charges FROM anon, authenticated;
GRANT SELECT ON public.store_charges TO authenticated;
DROP POLICY IF EXISTS store_charges_read ON public.store_charges;
CREATE POLICY store_charges_read ON public.store_charges FOR SELECT TO authenticated USING (school_id IN (SELECT public.my_schools('stores.see')));
DROP TRIGGER IF EXISTS store_charges_audit ON public.store_charges;
CREATE TRIGGER store_charges_audit AFTER INSERT OR UPDATE OR DELETE ON public.store_charges FOR EACH ROW EXECUTE FUNCTION public.store_audit_row();

-- As in step 7, and with what a charge is for, and the receipt of goods that counted as fees.
CREATE OR REPLACE FUNCTION public.store_named(p_row JSONB)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN (SELECT CASE WHEN p_row IS NULL THEN NULL ELSE (p_row - ARRAY['kind_id', 'place_id', 'item_id', 'seq', 'order_id', 'bill_id', 'delivery_id', 'delivery_line_id', 'order_item_id', 'issue_id', 'request_id', 'count_id', 'write_off_id', 'count_line_id', 'write_off_line_id', 'issue_line_id', 'taker_id', 'staff_id', 'student_id', 'bus_id', 'stream_id', 'kit_id', 'meal_id', 'asset_id', 'asset_kind_id', 'room_id', 'asset_check_id', 'line_id', 'payment_id'])
    || CASE WHEN p_row ? 'kind_id' THEN jsonb_build_object('store_kind', (SELECT name FROM store_kinds WHERE id = (p_row ->> 'kind_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'place_id' THEN jsonb_build_object('store_place', (SELECT name FROM store_places WHERE id = (p_row ->> 'place_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'asset_kind_id' THEN jsonb_build_object('store_kind', (SELECT name FROM store_asset_kinds WHERE id = (p_row ->> 'asset_kind_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'room_id' THEN jsonb_build_object('store_room', (SELECT name FROM store_rooms WHERE id = (p_row ->> 'room_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ->> 'asset_id' IS NOT NULL THEN jsonb_build_object('asset', (SELECT name || ', ' || asset_no FROM store_assets WHERE id = (p_row ->> 'asset_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'asset_check_id' THEN jsonb_build_object('asset_check', (SELECT check_no FROM store_asset_checks WHERE id = (p_row ->> 'asset_check_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'item_id' THEN COALESCE((SELECT jsonb_build_object('item', name, 'unit', unit) FROM store_items WHERE id = (p_row ->> 'item_id')::uuid), '{}') ELSE '{}' END
    || CASE WHEN p_row ? 'order_id' THEN jsonb_build_object('for_order', (SELECT lpo_no FROM purchase_orders WHERE id = (p_row ->> 'order_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'bill_id' THEN jsonb_build_object('for_bill', (SELECT bill_no FROM supplier_invoices WHERE id = (p_row ->> 'bill_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'delivery_id' THEN jsonb_build_object('delivery', (SELECT grn_no FROM store_deliveries WHERE id = (p_row ->> 'delivery_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'issue_id' THEN jsonb_build_object('voucher', (SELECT siv_no FROM store_issues WHERE id = (p_row ->> 'issue_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'meal_id' THEN jsonb_build_object('meal', COALESCE((SELECT store_meal_name(time, name) FROM store_meals WHERE id = (p_row ->> 'meal_id')::uuid), store_meal_name(p_row ->> 'time', p_row ->> 'name'))) ELSE '{}' END
    || CASE WHEN p_row ? 'request_id' THEN jsonb_build_object('request', (SELECT req_no FROM store_requests WHERE id = (p_row ->> 'request_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'count_id' THEN jsonb_build_object('stock_count', (SELECT count_no FROM store_counts WHERE id = (p_row ->> 'count_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ? 'write_off_id' THEN jsonb_build_object('write_off', (SELECT off_no FROM store_write_offs WHERE id = (p_row ->> 'write_off_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ->> 'count_line_id' IS NOT NULL THEN jsonb_build_object('stock_count', (SELECT c.count_no FROM store_count_lines l JOIN store_counts c ON c.id = l.count_id WHERE l.id = (p_row ->> 'count_line_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ->> 'write_off_line_id' IS NOT NULL THEN jsonb_build_object('write_off', (SELECT w.off_no FROM store_write_off_lines l JOIN store_write_offs w ON w.id = l.write_off_id WHERE l.id = (p_row ->> 'write_off_line_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ->> 'issue_line_id' IS NOT NULL THEN jsonb_build_object('voucher', (SELECT s.siv_no FROM store_issue_lines l JOIN store_issues s ON s.id = l.issue_id WHERE l.id = (p_row ->> 'issue_line_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ->> 'line_id' IS NOT NULL THEN COALESCE((SELECT jsonb_build_object('voucher', s.siv_no, 'to_name', s.to_name, 'item', i.name, 'unit', l.unit) FROM store_issue_lines l JOIN store_issues s ON s.id = l.issue_id JOIN store_items i ON i.id = l.item_id WHERE l.id = (p_row ->> 'line_id')::uuid), '{}') ELSE '{}' END
    || CASE WHEN p_row ->> 'payment_id' IS NOT NULL THEN jsonb_build_object('for_receipt', (SELECT receipt_no FROM fee_receipts WHERE payment_id = (p_row ->> 'payment_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ->> 'taker_id' IS NOT NULL THEN jsonb_build_object('to_name', (SELECT name FROM store_takers WHERE id = (p_row ->> 'taker_id')::uuid)) ELSE '{}' END
    || CASE WHEN p_row ->> 'kit_id' IS NOT NULL THEN jsonb_build_object('to_kit', (SELECT name FROM sport_kit WHERE id = (p_row ->> 'kit_id')::uuid)) ELSE '{}' END END);
END;
$$;

-- =====================================================================
-- 2. The parts of the functions below
-- =====================================================================

-- The same words as in the app: 2 bags, 3 boxes, 90 kg.
CREATE OR REPLACE FUNCTION public.store_units(p_n NUMERIC, p_word TEXT)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = public
AS $$
  SELECT store_figure(p_n) || ' ' || CASE
    WHEN p_n = 1 OR p_word ~* '^(dozen|gross|.{1,2})$' OR (p_word ~* 's$' AND p_word !~* 'ss$') THEN p_word
    WHEN p_word ~* '(ss|x|ch|sh|z)$' THEN p_word || 'es'
    WHEN p_word ~* 'loaf$' THEN left(p_word, -1) || 'ves'
    WHEN p_word ~* '[^aeiou]y$' THEN left(p_word, -1) || 'ies'
    ELSE p_word || 's' END
$$;
-- 1110 kg of maize: 12 bags and 30 kg
CREATE OR REPLACE FUNCTION public.store_amount(p_n NUMERIC, p_unit TEXT, p_pack TEXT, p_size NUMERIC)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = public
AS $$
  SELECT CASE WHEN p_unit IS NULL THEN store_figure(p_n) WHEN p_pack IS NULL OR p_n < p_size THEN store_units(p_n, p_unit)
    ELSE store_units(trunc(p_n / p_size), p_pack) || CASE WHEN p_n % p_size > 0 THEN ' and ' || store_units(p_n % p_size, p_unit) ELSE '' END END
$$;

CREATE OR REPLACE FUNCTION public.store_can_charge(p_school_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM school_registrations WHERE id = p_school_id AND departments @> ARRAY['stores', 'finance']) $$;

CREATE OR REPLACE FUNCTION public.store_check_money(p_school_id UUID, p_ability TEXT)
RETURNS VOID LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF p_school_id IS NULL OR NOT store_has(p_school_id, p_ability) THEN RAISE EXCEPTION 'You may not do this in Finance of this school' USING ERRCODE = '42501'; END IF;
  IF NOT store_can_charge(p_school_id) THEN RAISE EXCEPTION 'This school does not use Stores in the app' USING ERRCODE = '42501'; END IF;
END;
$$;

-- How it stands with a charge. charge_back: the goods came back, and it is still on the invoice.
CREATE OR REPLACE FUNCTION public.store_charge_state(p_outcome TEXT, p_is_void BOOLEAN)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT CASE WHEN p_outcome = 'charged' AND p_is_void THEN 'charge_back' ELSE p_outcome END $$;

-- How it stands with goods in place of fees. NULL: they are something else, or nothing of them was accepted.
CREATE OR REPLACE FUNCTION public.store_fee_state(p_delivery store_deliveries)
RETURNS TEXT LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT CASE WHEN p_delivery.source <> 'fees' OR p_delivery.voided_at IS NOT NULL THEN NULL WHEN p_delivery.payment_id IS NOT NULL THEN 'counted' WHEN p_delivery.fee_reason IS NOT NULL THEN 'declined'
    WHEN EXISTS (SELECT 1 FROM store_delivery_lines l WHERE l.delivery_id = p_delivery.id AND l.delivered > l.rejected) THEN 'waiting' END
$$;

-- An invoice was cancelled: what was on it waits to be charged again, unless its goods are back.
CREATE OR REPLACE FUNCTION public.store_invoice_gone()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  DELETE FROM store_charges c USING store_issue_lines l, store_issues s WHERE c.invoice_id = NEW.id AND c.outcome = 'charged' AND l.id = c.line_id AND s.id = l.issue_id AND s.voided_at IS NOT NULL;
  UPDATE store_charges SET outcome = 'to_charge', invoice_id = NULL, item_id = NULL, batch_id = NULL, decided_on = store_today(), decided_by = auth.uid() WHERE invoice_id = NEW.id AND outcome = 'charged';
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS store_invoice_gone ON public.fee_invoices;
CREATE TRIGGER store_invoice_gone AFTER UPDATE ON public.fee_invoices
  FOR EACH ROW WHEN (OLD.status <> 'cancelled' AND NEW.status = 'cancelled') EXECUTE FUNCTION public.store_invoice_gone();

-- The receipt for goods was made void: they wait for Finance again.
CREATE OR REPLACE FUNCTION public.store_goods_payment_void()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  UPDATE store_deliveries SET payment_id = NULL, fee_decided_on = store_today(), fee_decided_by = auth.uid() WHERE payment_id = NEW.id;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS store_goods_payment_void ON public.fee_payments;
CREATE TRIGGER store_goods_payment_void AFTER UPDATE ON public.fee_payments
  FOR EACH ROW WHEN (OLD.status = 'active' AND NEW.status = 'voided' AND NEW.goods_account_id IS NOT NULL) EXECUTE FUNCTION public.store_goods_payment_void();

-- =====================================================================
-- 3. The books: goods are no money
-- =====================================================================

-- As in 20260707000000. Goods come into no account of money.
CREATE OR REPLACE FUNCTION public.fee_payments_default_bank_account()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.bank_account_id IS NULL AND NEW.goods_account_id IS NULL THEN
    SELECT b.id INTO NEW.bank_account_id
    FROM bank_accounts b
    WHERE b.school_id = NEW.school_id
      AND b.kind = public.bank_kind_for_method(NEW.method)
      AND b.is_active
    ORDER BY b.is_default DESC, b.created_at
    LIMIT 1;
  END IF;
  RETURN NEW;
END;
$$;

-- As in 20260703140000. Goods have an account of their own in the fee books.
CREATE OR REPLACE FUNCTION public.fee_ledger_on_payment()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'active' THEN
    PERFORM public.fee_ledger_pair(
      NEW.school_id, NEW.student_id, NEW.paid_at::date,
      CASE WHEN NEW.goods_account_id IS NULL THEN 'CASH' ELSE 'GOODS' END, 'AR', NEW.amount, NULL,
      'payment', NEW.id,
      COALESCE(upper(NEW.method), 'PAYMENT') || COALESCE(' ' || NEW.reference, ''));
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.fee_ledger_on_payment_void()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.fee_ledger_pair(
    NEW.school_id, NEW.student_id, current_date,
    'AR', CASE WHEN NEW.goods_account_id IS NULL THEN 'CASH' ELSE 'GOODS' END, NEW.amount, NULL,
    'payment_void', NEW.id,
    'Void: ' || COALESCE(NEW.void_reason, ''));
  RETURN NEW;
END;
$$;

-- As in 20260707000000. For goods: the account that Finance chose, such as food.
CREATE OR REPLACE FUNCTION public.gl_bridge_fee_entry(e fee_ledger_entries)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_jid    UUID;
  v_key    TEXT;
  v_method TEXT;
  v_acct   UUID;
  v_year   INT := EXTRACT(YEAR FROM e.entry_date)::INT;
  v_no     INT;
BEGIN
  -- Resolve the GL account for this fee-ledger leg.
  v_key := CASE e.account
    WHEN 'AR'         THEN 'FEES_RECEIVABLE'
    WHEN 'FEE_INCOME' THEN 'FEE_INCOME'
    WHEN 'CONCESSION' THEN 'CONCESSIONS'
    WHEN 'BURSARY'    THEN 'CONCESSIONS'
    ELSE NULL
  END;

  IF e.account = 'GOODS' THEN
    SELECT goods_account_id INTO v_acct FROM fee_payments WHERE id = e.source_id;
  END IF;

  IF e.account = 'CASH' THEN
    -- Prefer the account the payment was recorded against.
    IF e.source_type IN ('payment', 'payment_void') THEN
      SELECT b.gl_account_id, lower(COALESCE(p.method, ''))
        INTO v_acct, v_method
      FROM fee_payments p
      LEFT JOIN bank_accounts b ON b.id = p.bank_account_id
      WHERE p.id = e.source_id;
    END IF;
    IF v_acct IS NULL THEN
      v_key := CASE
        WHEN v_method LIKE '%pesa%' THEN 'MPESA'
        WHEN v_method = 'cash'      THEN 'CASH_HAND'
        ELSE 'BANK_MAIN'
      END;
    ELSE
      v_key := NULL;  -- already resolved directly
    END IF;
  END IF;

  IF v_acct IS NULL THEN
    IF v_key IS NULL THEN RETURN; END IF;
    SELECT id INTO v_acct FROM gl_accounts
    WHERE school_id = e.school_id AND sys_key = v_key;
    IF v_acct IS NULL THEN RETURN; END IF;
  END IF;

  -- Find (or open) the journal for this fee transaction group.
  SELECT id INTO v_jid FROM gl_journals
  WHERE school_id = e.school_id AND source_type = 'fees' AND source_id = e.txn_group;
  IF v_jid IS NULL THEN
    v_no := public.next_fee_doc_no(e.school_id, 'JRN', v_year);
    INSERT INTO gl_journals (school_id, journal_no, entry_date, source_type, source_id, memo, posted_by)
    VALUES (e.school_id, 'JRN-' || v_year || '-' || lpad(v_no::TEXT, 6, '0'),
            e.entry_date, 'fees', e.txn_group, e.narration, e.created_by)
    RETURNING id INTO v_jid;
  END IF;

  INSERT INTO gl_journal_lines (school_id, journal_id, account_id, debit, credit,
                                student_id, votehead_id, fee_ledger_id, narration)
  VALUES (e.school_id, v_jid, v_acct, e.debit, e.credit,
          e.student_id, e.votehead_id, e.id, e.narration)
  ON CONFLICT (fee_ledger_id) WHERE fee_ledger_id IS NOT NULL DO NOTHING;
END;
$$;

-- =====================================================================
-- 4. The store
-- =====================================================================

-- As in step 1, and with what a family pays for one. A list from Excel does not have it: then it stays as it is.
CREATE OR REPLACE FUNCTION public.save_store_items(p_school_id UUID, p_rows JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rows    JSONB := CASE WHEN jsonb_typeof(p_rows) = 'array' THEN p_rows ELSE '[]' END;
  v_name    TEXT;
  v_was     store_items;
  v_item    store_items;
  v_changed INT := 0;
  v_differs BOOLEAN;
  r         RECORD;
BEGIN
  PERFORM store_check(p_school_id, 'stores.edit');
  IF jsonb_array_length(v_rows) = 0 THEN RAISE EXCEPTION 'There is nothing to save'; END IF;
  IF jsonb_array_length(v_rows) > 500 THEN RAISE EXCEPTION 'That is more than 500 items. Save them in parts'; END IF;

  -- In the order of the ids, so that two people who save the same ones do not wait for each other.
  FOR r IN
    SELECT x.id, store_text(x.name) AS name, store_text(x.kind) AS kind, store_text(x.place) AS place, store_text(x.unit) AS unit, store_text(x.pack) AS pack, round(x.pack_size, 3) AS pack_size,
      round(x.low_at, 3) AS low_at, COALESCE(x.expires, false) AS expires, store_text(x.note) AS note, CASE WHEN jsonb_typeof(x.start) = 'object' THEN x.start END AS start,
      round(x.family_price, 2) AS family_price, y.line ? 'family_price' AS has_price
    FROM jsonb_array_elements(v_rows) AS y(line), jsonb_to_record(y.line) AS x(id UUID, name TEXT, kind TEXT, place TEXT, unit TEXT, pack TEXT, pack_size NUMERIC, low_at NUMERIC, expires BOOLEAN, note TEXT, start JSONB, family_price NUMERIC)
    ORDER BY x.id
  LOOP
    v_name := r.name;
    IF r.id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
    IF v_name IS NULL THEN RAISE EXCEPTION 'Every item needs a name'; END IF;
    IF r.kind IS NULL THEN RAISE EXCEPTION 'Say what kind of thing % is', v_name; END IF;
    IF r.unit IS NULL THEN RAISE EXCEPTION 'Say what % is counted in, such as kg or pieces', v_name; END IF;
    IF length(v_name) > 80 OR length(r.kind) > 40 OR length(r.place) > 60 OR length(r.unit) > 20 OR length(r.pack) > 20 OR length(r.note) > 300 THEN RAISE EXCEPTION 'Keep what you write about % shorter', left(v_name, 80); END IF;
    IF (r.pack IS NULL) <> (r.pack_size IS NULL) THEN RAISE EXCEPTION 'Say both how % comes and how much is in one', v_name; END IF;
    IF r.pack_size <= 0 OR r.pack_size >= 1e6 THEN RAISE EXCEPTION 'Type how many % are in one % of %', r.unit, r.pack, v_name; END IF;
    IF r.low_at < 0 OR r.low_at >= 1e9 THEN RAISE EXCEPTION 'The level at which to order % is not right', v_name; END IF;

    IF r.family_price <= 0 OR r.family_price > 1000000 THEN RAISE EXCEPTION 'Look at what a family pays for %', v_name; END IF;

    v_was := NULL;
    SELECT * INTO v_was FROM store_items WHERE id = r.id FOR UPDATE;
    IF v_was.id IS NOT NULL AND v_was.school_id <> p_school_id THEN RAISE EXCEPTION 'This item was not found' USING ERRCODE = '42501'; END IF;
    IF v_was.id IS NOT NULL AND v_was.unit <> r.unit AND EXISTS (SELECT 1 FROM store_moves WHERE item_id = r.id) AND NOT store_has(p_school_id, 'stores.setup') THEN
      RAISE EXCEPTION '% was counted in %. Only someone with full control in Stores can change that', v_name, v_was.unit USING ERRCODE = '42501';
    END IF;
    INSERT INTO store_items (id, school_id, name, kind_id, place_id, unit, pack, pack_size, low_at, expires, note, family_price, created_by)
    VALUES (r.id, p_school_id, v_name, store_kind_of(p_school_id, r.kind), store_place_of(p_school_id, r.place), r.unit, r.pack, r.pack_size, r.low_at, r.expires, r.note, r.family_price, auth.uid())
    ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, kind_id = EXCLUDED.kind_id, place_id = EXCLUDED.place_id, unit = EXCLUDED.unit, pack = EXCLUDED.pack, pack_size = EXCLUDED.pack_size,
      low_at = EXCLUDED.low_at, expires = EXCLUDED.expires, note = EXCLUDED.note, family_price = CASE WHEN r.has_price THEN EXCLUDED.family_price ELSE store_items.family_price END
      WHERE store_items.school_id = p_school_id
    RETURNING * INTO v_item;
    IF v_item.id IS NULL THEN RAISE EXCEPTION 'This item was not found' USING ERRCODE = '42501'; END IF;
    v_differs := v_was IS DISTINCT FROM v_item;
    IF r.start IS NOT NULL AND store_put_start(v_item, NULLIF(r.start ->> 'day', '')::date, NULLIF(r.start ->> 'quantity', '')::numeric, NULLIF(r.start ->> 'cost', '')::numeric, NULLIF(r.start ->> 'expires_on', '')::date) THEN
      v_differs := true;
    END IF;
    IF v_differs THEN v_changed := v_changed + 1; END IF;
  END LOOP;
  RETURN jsonb_build_object('changed', v_changed);
EXCEPTION WHEN unique_violation THEN
  IF EXISTS (SELECT 1 FROM store_items WHERE school_id = p_school_id AND lower(name) = lower(v_name) AND NOT is_active) THEN
    RAISE EXCEPTION 'There is an item called "%" that is no longer used. Take that one into use again', v_name;
  END IF;
  RAISE EXCEPTION 'There is an item called "%" already', v_name;
END;
$$;

-- As in step 5, and with what a family pays for one.
CREATE OR REPLACE FUNCTION public.get_store_items(p_school_id UUID, p_day DATE DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_day    DATE := COALESCE(p_day, store_today());
  v_is_now BOOLEAN := COALESCE(p_day, store_today()) = store_today();
BEGIN
  PERFORM store_check(p_school_id, 'stores.see');
  RETURN jsonb_build_object(
    'items', (
      WITH coming AS MATERIALIZED (
        SELECT o.store_item_id AS item, sum(l.to_come * COALESCE(o.store_size, 1)) AS n FROM store_order_lines(p_school_id) l JOIN purchase_order_items o ON o.id = l.order_item_id WHERE v_is_now AND o.store_item_id IS NOT NULL AND l.to_come > 0 GROUP BY 1
      ), asked AS MATERIALIZED (
        SELECT l.item_id AS item, sum(l.quantity) AS n FROM store_asked(p_school_id) a JOIN store_request_lines l ON l.id = a.line WHERE v_is_now AND a.state = 'waiting' GROUP BY 1
      ), used AS MATERIALIZED (SELECT * FROM store_use(p_school_id) WHERE v_is_now)
      SELECT COALESCE(jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'kind', k.name, 'place', p.name, 'unit', i.unit, 'pack', i.pack, 'pack_size', i.pack_size, 'low_at', i.low_at,
        'expires', i.expires, 'note', i.note, 'family_price', i.family_price, 'is_active', i.is_active, 'is_counted', l.item_id IS NOT NULL, 'quantity', l.quantity, 'value', l.value, 'expires_on', l.expires_on, 'price', round(c.price * COALESCE(i.pack_size, 1), 2),
        'counted_on', (SELECT max(m.day) FROM store_moves m WHERE m.item_id = i.id AND m.kind IN ('start', 'count') AND m.day <= v_day),
        'last_day', (SELECT max(m.day) FROM store_moves m WHERE m.item_id = i.id AND m.day <= v_day),
        'a_day', u.a_day, 'weeks', u.weeks, 'days', u.days, 'until', u.until, 'coming', COALESCE(g.n, 0), 'asked', COALESCE(q.n, 0), 'brought_by', c.brought_by) ORDER BY lower(i.name)), '[]')
      FROM store_items i JOIN store_kinds k ON k.id = i.kind_id LEFT JOIN store_places p ON p.id = i.place_id
      LEFT JOIN store_left(p_school_id, v_day) l ON l.item_id = i.id
      LEFT JOIN store_last_prices(p_school_id, v_day) c ON c.item_id = i.id
      LEFT JOIN used u ON u.item_id = i.id LEFT JOIN coming g ON g.item = i.id LEFT JOIN asked q ON q.item = i.id
      WHERE i.school_id = p_school_id),
    'kinds', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'items', (SELECT count(*) FROM store_items i WHERE i.kind_id = k.id)) ORDER BY lower(k.name)), '[]') FROM store_kinds k WHERE k.school_id = p_school_id),
    'places', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'items', (SELECT count(*) FROM store_items i WHERE i.place_id = p.id)) ORDER BY lower(p.name)), '[]') FROM store_places p WHERE p.school_id = p_school_id),
    'term', store_term(p_school_id), 'has_terms', EXISTS (SELECT 1 FROM school_terms WHERE school_id = p_school_id AND year = extract(year FROM store_today()))
  );
END;
$$;

-- As in step 6, and with what the family pays for a line.
CREATE OR REPLACE FUNCTION public.get_store_issues(p_school_id UUID, p_from DATE DEFAULT NULL, p_to DATE DEFAULT NULL, p_id UUID DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_full  BOOLEAN := store_has(p_school_id, 'stores.setup');
  v_edit  BOOLEAN := store_has(p_school_id, 'stores.edit');
  v_items UUID[];
BEGIN
  PERFORM store_check(p_school_id, 'stores.see');
  SELECT array_agg(DISTINCT l.item_id) INTO v_items FROM store_issues s JOIN store_issue_lines l ON l.issue_id = s.id
  WHERE s.school_id = p_school_id AND (p_id IS NULL OR s.id = p_id) AND (p_from IS NULL OR s.day >= p_from) AND (p_to IS NULL OR s.day <= p_to);
  RETURN (
    WITH people AS (
      SELECT DISTINCT ON (st.auth_user_id) st.auth_user_id, st.full_name FROM staff st WHERE st.school_id = p_school_id AND st.auth_user_id IS NOT NULL ORDER BY st.auth_user_id
    ), chosen AS (
      SELECT s.* FROM store_issues s WHERE s.school_id = p_school_id AND (p_id IS NULL OR s.id = p_id) AND (p_from IS NULL OR s.day >= p_from) AND (p_to IS NULL OR s.day <= p_to)
    ), lines AS (
      SELECT l.issue_id, jsonb_agg(jsonb_build_object('id', l.id, 'item_id', l.item_id, 'name', i.name, 'kind', k.name, 'unit', l.unit, 'pack', l.pack, 'pack_size', l.pack_size, 'quantity', l.quantity, 'cost', c.cost, 'kit_id', l.kit_id, 'kit', y.name, 'delivery_line_id', l.delivery_line_id, 'charge', CASE WHEN h.id IS NOT NULL THEN jsonb_build_object('state', h.outcome, 'amount', h.amount, 'reason', h.reason, 'day', h.decided_on, 'invoice_no', v.invoice_no) END) ORDER BY l.place) AS lines
      FROM store_issue_lines l JOIN chosen s ON s.id = l.issue_id JOIN store_items i ON i.id = l.item_id JOIN store_kinds k ON k.id = i.kind_id LEFT JOIN sport_kit y ON y.id = l.kit_id LEFT JOIN store_issue_costs(p_school_id, COALESCE(v_items, '{}')) c ON c.line = l.id LEFT JOIN store_charges h ON h.line_id = l.id LEFT JOIN fee_invoices v ON v.id = h.invoice_id
      GROUP BY l.issue_id
    )
    SELECT COALESCE(jsonb_agg(jsonb_build_object('id', s.id, 'siv_no', s.siv_no, 'day', s.day, 'to_kind', s.to_kind, 'to', store_to_name(s), 'taker_id', s.taker_id, 'staff_id', s.staff_id, 'level_id', s.level_id, 'stream_id', s.stream_id, 'student_id', s.student_id, 'bus_id', s.bus_id,
      'delivery_id', s.delivery_id, 'grn_no', d.grn_no, 'lpo_no', o.lpo_no, 'taken_by', s.taken_by, 'what_for', s.what_for, 'book_no', s.book_no, 'by', w.full_name, 'created_at', s.created_at, 'is_void', s.voided_at IS NOT NULL, 'void_reason', s.void_reason,
      'may_void', s.voided_at IS NULL AND (v_full OR (v_edit AND store_is_mine_today(s.created_by, s.created_at))), 'may_ask', v_edit AND s.to_kind = 'learner' AND s.student_id IS NOT NULL AND s.voided_at IS NULL AND store_can_charge(p_school_id), 'lines', l.lines,
      'meals', (SELECT COALESCE(jsonb_agg(jsonb_build_object('day', v.day, 'time', v.time, 'name', v.name, 'people', v.people, 'expected', v.expected, 'is_more', v.is_more) ORDER BY store_meal_order(v.time), lower(v.name)), '[]') FROM store_servings v WHERE v.issue_id = s.id)) ORDER BY s.day DESC, s.created_at DESC), '[]')
    FROM chosen s JOIN lines l ON l.issue_id = s.id LEFT JOIN store_deliveries d ON d.id = s.delivery_id LEFT JOIN purchase_orders o ON o.id = d.order_id LEFT JOIN people w ON w.auth_user_id = s.created_by
  );
END;
$$;

-- As in step 3, and with what the family pays for it, and what Finance did about that.
CREATE OR REPLACE FUNCTION public.get_store_learner(p_school_id UUID, p_student_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM store_check(p_school_id, 'stores.see');
  RETURN (
    SELECT COALESCE(jsonb_agg(jsonb_build_object('id', l.id, 'issue_id', s.id, 'siv_no', s.siv_no, 'day', s.day, 'name', i.name, 'unit', l.unit, 'pack', l.pack, 'pack_size', l.pack_size, 'quantity', l.quantity, 'what_for', s.what_for, 'charge', CASE WHEN c.id IS NOT NULL THEN jsonb_build_object('state', c.outcome, 'amount', c.amount, 'reason', c.reason, 'day', c.decided_on, 'invoice_no', v.invoice_no) END) ORDER BY s.day DESC, s.created_at DESC, l.place), '[]')
    FROM store_issues s JOIN store_issue_lines l ON l.issue_id = s.id JOIN store_items i ON i.id = l.item_id LEFT JOIN store_charges c ON c.line_id = l.id LEFT JOIN fee_invoices v ON v.id = c.invoice_id
    WHERE s.school_id = p_school_id AND s.student_id = p_student_id AND s.voided_at IS NULL
  );
END;
$$;

-- What the family of a learner brought in place of fees.
CREATE OR REPLACE FUNCTION public.get_store_brought(p_school_id UUID, p_student_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM store_check(p_school_id, 'stores.see');
  RETURN (
    SELECT COALESCE(jsonb_agg(jsonb_build_object('id', d.id, 'grn_no', d.grn_no, 'day', d.day, 'state', store_fee_state(d), 'reason', d.fee_reason, 'amount', p.amount, 'receipt_no', r.receipt_no,
      'what', (SELECT string_agg(COALESCE(i.name, l.description) || ', ' || store_amount(l.delivered - l.rejected, l.unit, l.pack, l.pack_size), '; ' ORDER BY l.place) FROM store_delivery_lines l LEFT JOIN store_items i ON i.id = l.item_id WHERE l.delivery_id = d.id AND l.delivered > l.rejected)) ORDER BY d.day DESC, d.created_at DESC), '[]')
    FROM store_deliveries d LEFT JOIN fee_payments p ON p.id = d.payment_id LEFT JOIN fee_receipts r ON r.payment_id = p.id
    WHERE d.school_id = p_school_id AND d.student_id = p_student_id AND store_fee_state(d) IS NOT NULL
  );
END;
$$;

-- As in step 3. What a learner gets can be paid by the family: then the store asks Finance to charge it.
CREATE OR REPLACE FUNCTION public.save_store_issue(p_school_id UUID, p_id UUID, p_issue JSONB, p_lines JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_lines    JSONB := CASE WHEN jsonb_typeof(p_lines) = 'array' THEN p_lines ELSE '[]' END;
  v_was      store_issues;
  v_item     store_items;
  v_start    DATE;
  v_delivery store_deliveries;
  v_line     store_delivery_lines;
  v_left     NUMERIC;
  v_day      DATE := NULLIF(p_issue ->> 'day', '')::date;
  v_kind     TEXT := COALESCE(p_issue ->> 'to_kind', '');
  v_why      TEXT := store_text(p_issue ->> 'what_for');
  v_level    TEXT := CASE WHEN p_issue ->> 'to_kind' = 'class' THEN NULLIF(p_issue ->> 'level_id', '') END;
  v_taker    UUID;
  v_staff    UUID;
  v_stream   UUID;
  v_student  UUID;
  v_bus      UUID;
  v_name     TEXT;
  v_no       TEXT;
  v_id       UUID;
  r          RECORD;
BEGIN
  PERFORM store_check(p_school_id, 'stores.edit');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('store_issue' || p_id::text, 0)); -- sent twice at once
  SELECT * INTO v_was FROM store_issues WHERE id = p_id;
  IF v_was.id IS NOT NULL THEN
    IF v_was.school_id <> p_school_id THEN RAISE EXCEPTION 'This voucher was not found' USING ERRCODE = '42501'; END IF;
    RETURN jsonb_build_object('id', v_was.id, 'siv_no', v_was.siv_no);
  END IF;

  IF v_day IS NULL OR v_day > store_today() OR v_day < store_today() - 400 THEN RAISE EXCEPTION 'Choose the day on which it went out: today, or in the last year'; END IF;
  IF jsonb_array_length(v_lines) = 0 THEN RAISE EXCEPTION 'Type what goes out'; END IF;
  IF jsonb_array_length(v_lines) > 200 THEN RAISE EXCEPTION 'That is more than 200 lines. Save them in parts'; END IF;
  IF length(v_why) > 200 OR length(store_text(p_issue ->> 'taken_by')) > 100 OR length(store_text(p_issue ->> 'book_no')) > 40 THEN RAISE EXCEPTION 'Keep what you write shorter'; END IF;

  -- Who gets it.
  IF v_kind = 'place' THEN
    v_name := store_text(p_issue ->> 'to');
    IF v_name IS NULL THEN RAISE EXCEPTION 'Say who gets it'; END IF;
    IF length(v_name) > 40 THEN RAISE EXCEPTION 'That name is too long'; END IF;
    v_taker := store_taker_of(p_school_id, v_name);
    v_name := NULL;
  ELSIF v_kind = 'staff' THEN
    SELECT id, full_name INTO v_staff, v_name FROM staff WHERE id = NULLIF(p_issue ->> 'staff_id', '')::uuid AND school_id = p_school_id;
    IF v_staff IS NULL THEN RAISE EXCEPTION 'Choose who gets it'; END IF;
  ELSIF v_kind = 'class' THEN
    IF NULLIF(p_issue ->> 'stream_id', '') IS NOT NULL THEN
      SELECT id, name INTO v_stream, v_name FROM streams WHERE id = (p_issue ->> 'stream_id')::uuid AND school_id = p_school_id;
      IF v_stream IS NULL THEN RAISE EXCEPTION 'This class was not found. Open the page again' USING HINT = 'changed'; END IF;
    END IF;
    IF v_level IS NULL OR NOT EXISTS (SELECT 1 FROM students WHERE school_id = p_school_id AND level_id = v_level AND (v_stream IS NULL OR stream_id = v_stream)) THEN RAISE EXCEPTION 'Choose the class'; END IF;
  ELSIF v_kind = 'learner' THEN
    SELECT id, store_text(concat_ws(' ', first_name, last_name)) INTO v_student, v_name FROM students WHERE id = NULLIF(p_issue ->> 'student_id', '')::uuid AND school_id = p_school_id;
    IF v_student IS NULL THEN RAISE EXCEPTION 'Choose the learner'; END IF;
  ELSIF v_kind = 'bus' THEN
    SELECT id, name INTO v_bus, v_name FROM transport_buses WHERE id = NULLIF(p_issue ->> 'bus_id', '')::uuid AND school_id = p_school_id;
    IF v_bus IS NULL THEN RAISE EXCEPTION 'Choose the bus'; END IF;
  ELSIF v_kind = 'sports' THEN
    IF NOT store_uses(p_school_id, 'sports') THEN RAISE EXCEPTION 'This school does not use Sports in the app'; END IF;
  ELSIF v_kind = 'supplier' THEN
    SELECT * INTO v_delivery FROM store_deliveries WHERE id = NULLIF(p_issue ->> 'delivery_id', '')::uuid AND school_id = p_school_id FOR UPDATE; -- one at a time
    IF v_delivery.id IS NULL OR v_delivery.voided_at IS NOT NULL THEN RAISE EXCEPTION 'This delivery was not found, or it was taken back' USING HINT = 'changed'; END IF;
    IF v_delivery.source NOT IN ('supplier', 'bought') THEN RAISE EXCEPTION '% was not bought, so it does not go back', v_delivery.grn_no; END IF;
    IF v_day < v_delivery.day THEN RAISE EXCEPTION '% only came on %', v_delivery.grn_no, to_char(v_delivery.day, 'FMDD FMMonth YYYY'); END IF;
    IF v_why IS NULL THEN RAISE EXCEPTION 'Say why it goes back'; END IF;
  ELSE
    RAISE EXCEPTION 'Say who gets it';
  END IF;

  -- The items and the kit, always in the same order, so that two people do not wait for each other. From
  -- here on nobody else can give out the same.
  PERFORM 1 FROM store_items WHERE school_id = p_school_id AND id IN (SELECT NULLIF(l ->> 'item_id', '')::uuid FROM jsonb_array_elements(v_lines) l) ORDER BY id FOR UPDATE;
  IF v_kind = 'sports' THEN PERFORM sport_lock_kit(p_school_id, ARRAY(SELECT NULLIF(l ->> 'kit_id', '')::uuid FROM jsonb_array_elements(v_lines) l)); END IF;

  v_no := 'SIV-' || EXTRACT(YEAR FROM v_day)::int || '-' || lpad(public.next_fee_doc_no(p_school_id, 'SIV', EXTRACT(YEAR FROM v_day)::int)::text, 6, '0');
  INSERT INTO store_issues (id, school_id, siv_no, day, to_kind, taker_id, staff_id, level_id, stream_id, student_id, bus_id, delivery_id, to_name, taken_by, what_for, book_no, created_by)
  VALUES (p_id, p_school_id, v_no, v_day, v_kind, v_taker, v_staff, v_level, v_stream, v_student, v_bus, v_delivery.id, v_name, store_text(p_issue ->> 'taken_by'), v_why, store_text(p_issue ->> 'book_no'), auth.uid());

  FOR r IN
    SELECT l.n, x.item_id, round(x.quantity, 3) AS quantity, CASE WHEN v_kind = 'sports' THEN x.kit_id END AS kit_id, CASE WHEN v_kind = 'supplier' THEN x.delivery_line_id END AS delivery_line_id, CASE WHEN v_kind = 'learner' THEN round(x.pays, 2) END AS pays
    FROM jsonb_array_elements(v_lines) WITH ORDINALITY AS l(line, n), jsonb_to_record(l.line) AS x(item_id UUID, quantity NUMERIC, kit_id UUID, delivery_line_id UUID, pays NUMERIC)
    ORDER BY l.n
  LOOP
    SELECT * INTO v_item FROM store_items WHERE id = r.item_id AND school_id = p_school_id;
    IF v_item.id IS NULL THEN RAISE EXCEPTION 'One of the items was not found. Open the page again' USING HINT = 'changed'; END IF;
    IF r.quantity IS NULL OR r.quantity <= 0 OR r.quantity >= 1e9 THEN RAISE EXCEPTION 'Type how much % goes out', v_item.name; END IF;
    SELECT day INTO v_start FROM store_moves WHERE item_id = v_item.id AND kind = 'start';
    IF v_start IS NULL THEN RAISE EXCEPTION '% is not counted yet. Count it first', v_item.name; END IF;
    IF v_start > v_day THEN RAISE EXCEPTION '% was counted on %. What went out before that day is not in that count', v_item.name, to_char(v_start, 'FMDD FMMonth YYYY'); END IF;

    IF v_kind = 'supplier' THEN
      SELECT * INTO v_line FROM store_delivery_lines WHERE id = r.delivery_line_id AND delivery_id = v_delivery.id AND item_id = v_item.id;
      IF v_line.id IS NULL THEN RAISE EXCEPTION '% did not come with %', v_item.name, v_delivery.grn_no USING HINT = 'changed'; END IF;
      SELECT v_line.delivered - v_line.rejected - COALESCE(sum(b.quantity), 0) INTO v_left FROM store_issue_lines b JOIN store_issues s ON s.id = b.issue_id WHERE b.delivery_line_id = v_line.id AND s.voided_at IS NULL;
      IF r.quantity > v_left THEN RAISE EXCEPTION 'Of % only % % came with % and did not go back yet', v_item.name, store_figure(v_left), v_item.unit, v_delivery.grn_no; END IF;
    END IF;
    IF r.kit_id IS NOT NULL THEN
      IF NOT EXISTS (SELECT 1 FROM sport_kit WHERE id = r.kit_id AND school_id = p_school_id) THEN RAISE EXCEPTION 'This kit was not found in Sports. Open the page again' USING HINT = 'changed'; END IF;
      IF r.quantity <> trunc(r.quantity) OR r.quantity > 10000 THEN RAISE EXCEPTION 'Kit is counted in whole pieces. Look at % again', v_item.name; END IF;
    END IF;

    IF r.pays IS NOT NULL THEN
      IF NOT store_can_charge(p_school_id) THEN RAISE EXCEPTION 'This school does not use Finance in the app, so nobody could charge it'; END IF;
      IF NOT r.pays BETWEEN 0.01 AND 1000000 THEN RAISE EXCEPTION 'Look at what the family pays for %', v_item.name; END IF;
    END IF;

    INSERT INTO store_issue_lines (school_id, issue_id, place, item_id, delivery_line_id, kit_id, unit, pack, pack_size, quantity)
    VALUES (p_school_id, p_id, r.n, v_item.id, r.delivery_line_id, r.kit_id, v_item.unit, v_item.pack, v_item.pack_size, r.quantity)
    RETURNING id INTO v_id;
    INSERT INTO store_moves (school_id, item_id, day, kind, quantity, issue_line_id, created_by) VALUES (p_school_id, v_item.id, v_day, 'issue', -r.quantity, v_id, auth.uid());
    IF r.pays IS NOT NULL THEN INSERT INTO store_charges (school_id, line_id, amount, asked_by, decided_on, decided_by) VALUES (p_school_id, v_id, r.pays, auth.uid(), store_today(), auth.uid()); END IF;
    IF r.kit_id IS NOT NULL THEN
      INSERT INTO sport_kit_moves (school_id, kit_id, day, kind, change, note, batch_id, created_by) VALUES (p_school_id, r.kit_id, v_day, 'bought', r.quantity::int, 'From the store, ' || v_no, v_id, auth.uid());
    END IF;
  END LOOP;

  FOR r IN SELECT DISTINCT item_id FROM store_issue_lines WHERE issue_id = p_id LOOP PERFORM store_check_stock(r.item_id); END LOOP;
  RETURN jsonb_build_object('id', p_id, 'siv_no', v_no);
END;
$$;

-- Afterwards: what the family pays is changed, added, or asked for again. Not when it is on an invoice.
--   p_lines  [{ line_id, amount }]. Without an amount the family pays nothing for it
CREATE OR REPLACE FUNCTION public.ask_store_charges(p_school_id UUID, p_issue_id UUID, p_lines JSONB)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_lines JSONB := CASE WHEN jsonb_typeof(p_lines) = 'array' THEN p_lines ELSE '[]' END;
  v_issue store_issues;
  v_name  TEXT;
  v_was   store_charges;
  r       RECORD;
BEGIN
  PERFORM store_check(p_school_id, 'stores.edit');
  SELECT * INTO v_issue FROM store_issues WHERE id = p_issue_id AND school_id = p_school_id FOR UPDATE;
  IF v_issue.id IS NULL THEN RAISE EXCEPTION 'This voucher was not found' USING ERRCODE = '42501'; END IF;
  IF v_issue.voided_at IS NOT NULL THEN RAISE EXCEPTION '% was taken back in the meantime', v_issue.siv_no USING HINT = 'changed'; END IF;
  IF v_issue.to_kind <> 'learner' THEN RAISE EXCEPTION 'Only what a learner got can be charged to fees'; END IF;
  IF NOT store_can_charge(p_school_id) THEN RAISE EXCEPTION 'This school does not use Finance in the app, so nobody could charge it'; END IF;
  IF v_issue.student_id IS NULL THEN RAISE EXCEPTION '% is no longer on the register, so this cannot be charged', v_issue.to_name; END IF;
  FOR r IN SELECT x.line_id, round(x.amount, 2) AS amount FROM jsonb_to_recordset(v_lines) AS x(line_id UUID, amount NUMERIC) ORDER BY x.line_id LOOP
    SELECT i.name INTO v_name FROM store_issue_lines l JOIN store_items i ON i.id = l.item_id WHERE l.id = r.line_id AND l.issue_id = p_issue_id;
    IF v_name IS NULL THEN RAISE EXCEPTION 'A line is not on this voucher' USING HINT = 'changed'; END IF;
    IF r.amount IS NOT NULL AND NOT r.amount BETWEEN 0.01 AND 1000000 THEN RAISE EXCEPTION 'Look at what the family pays for %', v_name; END IF;
    SELECT * INTO v_was FROM store_charges WHERE line_id = r.line_id FOR UPDATE;
    IF v_was.outcome = 'charged' THEN
      CONTINUE WHEN v_was.amount = r.amount;
      RAISE EXCEPTION '% is on an invoice already. Only Finance can take it off', v_name USING HINT = 'changed';
    END IF;
    IF r.amount IS NULL THEN DELETE FROM store_charges WHERE line_id = r.line_id;
    ELSE
      INSERT INTO store_charges (school_id, line_id, amount, asked_by, decided_on, decided_by) VALUES (p_school_id, r.line_id, r.amount, auth.uid(), store_today(), auth.uid())
      ON CONFLICT (line_id) DO UPDATE SET outcome = 'to_charge', amount = EXCLUDED.amount, reason = NULL, asked_by = EXCLUDED.asked_by, decided_on = EXCLUDED.decided_on, decided_by = EXCLUDED.decided_by, batch_id = NULL
        WHERE (store_charges.outcome, store_charges.amount) IS DISTINCT FROM ('to_charge', EXCLUDED.amount);
    END IF;
  END LOOP;
END;
$$;

-- As in step 3. What was not charged yet is not charged any more.
CREATE OR REPLACE FUNCTION public.void_store_issue(p_school_id UUID, p_id UUID, p_reason TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_was store_issues;
  v_in  INT;
  r     RECORD;
BEGIN
  PERFORM store_check(p_school_id, 'stores.edit');
  SELECT * INTO v_was FROM store_issues WHERE id = p_id AND school_id = p_school_id FOR UPDATE;
  IF v_was.id IS NULL THEN RAISE EXCEPTION 'This voucher was not found' USING ERRCODE = '42501'; END IF;
  IF v_was.voided_at IS NOT NULL THEN RETURN; END IF;
  IF NOT (store_has(p_school_id, 'stores.setup') OR store_is_mine_today(v_was.created_by, v_was.created_at)) THEN RAISE EXCEPTION 'Only someone with full control in Stores can take back a voucher of an earlier day, or of someone else' USING ERRCODE = '42501'; END IF;
  IF store_text(p_reason) IS NULL THEN RAISE EXCEPTION 'Say why it is taken back'; END IF;
  PERFORM 1 FROM store_items WHERE id IN (SELECT item_id FROM store_issue_lines WHERE issue_id = p_id) ORDER BY id FOR UPDATE;

  -- Sports has that many fewer again, when they are still in its own store.
  IF v_was.to_kind = 'sports' THEN
    PERFORM sport_lock_kit(p_school_id, ARRAY(SELECT kit_id FROM store_issue_lines WHERE issue_id = p_id AND kit_id IS NOT NULL));
    FOR r IN SELECT m.kit_id, k.name, sum(m.change)::int AS n FROM sport_kit_moves m JOIN sport_kit k ON k.id = m.kit_id WHERE m.school_id = p_school_id AND m.batch_id IN (SELECT id FROM store_issue_lines WHERE issue_id = p_id) GROUP BY 1, 2 LOOP
      v_in := sport_kit_in(r.kit_id);
      IF v_in < r.n THEN RAISE EXCEPTION 'Sports has only % left of the % of this voucher: %. The others have to come back to Sports first', v_in, r.n, r.name; END IF;
    END LOOP;
    DELETE FROM sport_kit_moves WHERE school_id = p_school_id AND batch_id IN (SELECT id FROM store_issue_lines WHERE issue_id = p_id);
  END IF;
  PERFORM store_lock_charges(p_school_id, (SELECT jsonb_agg(jsonb_build_object('line_id', id)) FROM store_issue_lines WHERE issue_id = p_id));
  DELETE FROM store_charges c USING store_issue_lines l WHERE c.line_id = l.id AND l.issue_id = p_id AND c.outcome IN ('to_charge', 'sent_back');
  DELETE FROM store_moves m USING store_issue_lines l WHERE m.issue_line_id = l.id AND l.issue_id = p_id;
  UPDATE store_issues SET voided_at = now(), void_reason = left(store_text(p_reason), 300), voided_by = auth.uid() WHERE id = p_id;
END;
$$;

-- As in step 3, and with how it stands with goods in place of fees.
CREATE OR REPLACE FUNCTION public.get_store_deliveries(p_school_id UUID, p_from DATE DEFAULT NULL, p_to DATE DEFAULT NULL, p_id UUID DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_full BOOLEAN := store_has(p_school_id, 'stores.setup'); -- asked once, not for every line
  v_edit BOOLEAN := store_has(p_school_id, 'stores.edit');
BEGIN
  PERFORM store_check(p_school_id, 'stores.see');
  RETURN (
    WITH people AS (
      SELECT DISTINCT ON (st.auth_user_id) st.auth_user_id, st.full_name FROM staff st WHERE st.school_id = p_school_id AND st.auth_user_id IS NOT NULL ORDER BY st.auth_user_id
    ), chosen AS (
      SELECT d.* FROM store_deliveries d WHERE d.school_id = p_school_id AND (p_id IS NULL OR d.id = p_id) AND (p_from IS NULL OR d.day >= p_from) AND (p_to IS NULL OR d.day <= p_to)
    ), lines AS (
      SELECT l.delivery_id, jsonb_agg(jsonb_build_object('id', l.id, 'item_id', l.item_id, 'name', COALESCE(i.name, l.description), 'kind', k.name, 'unit', l.unit, 'pack', l.pack, 'pack_size', l.pack_size, 'delivered', l.delivered, 'rejected', l.rejected, 'sent_back', COALESCE(b.n, 0),
        'reason', l.reason, 'cost', CASE WHEN m.id IS NULL THEN l.cost ELSE m.cost END, 'expires_on', l.expires_on, 'order_item_id', l.order_item_id, 'ordered', o.quantity, 'size', o.store_size, 'word', o.store_word) ORDER BY l.place) AS lines
      FROM store_delivery_lines l JOIN chosen d ON d.id = l.delivery_id LEFT JOIN store_items i ON i.id = l.item_id LEFT JOIN store_kinds k ON k.id = i.kind_id LEFT JOIN purchase_order_items o ON o.id = l.order_item_id LEFT JOIN store_moves m ON m.delivery_line_id = l.id LEFT JOIN store_sent_back(p_school_id) b ON b.line = l.id
      GROUP BY l.delivery_id
    )
    SELECT COALESCE(jsonb_agg(jsonb_build_object('id', d.id, 'grn_no', d.grn_no, 'day', d.day, 'source', d.source, 'from', COALESCE(s.name, d.from_name), 'supplier_id', d.supplier_id, 'order_id', d.order_id, 'lpo_no', o.lpo_no,
      'note_no', d.note_no, 'inspected_by', d.inspected_by, 'note', d.note, 'by', w.full_name, 'created_at', d.created_at, 'is_void', d.voided_at IS NOT NULL, 'void_reason', d.void_reason, 'is_billed', d.bill_id IS NOT NULL, 'student_id', d.student_id,
      'fees', CASE WHEN d.source = 'fees' THEN jsonb_build_object('state', store_fee_state((SELECT x FROM store_deliveries x WHERE x.id = d.id)), 'reason', d.fee_reason, 'day', d.fee_decided_on, 'amount', y.amount, 'receipt_no', r.receipt_no) END,
      'may_void', d.voided_at IS NULL AND (v_full OR (v_edit AND store_is_mine_today(d.created_by, d.created_at))), 'lines', l.lines) ORDER BY d.day DESC, d.created_at DESC), '[]')
    FROM chosen d JOIN lines l ON l.delivery_id = d.id LEFT JOIN suppliers s ON s.id = d.supplier_id LEFT JOIN purchase_orders o ON o.id = d.order_id LEFT JOIN people w ON w.auth_user_id = d.created_by LEFT JOIN fee_payments y ON y.id = d.payment_id LEFT JOIN fee_receipts r ON r.payment_id = y.id
  );
END;
$$;

-- As in step 2. It can come from the family of a learner, in place of fees.
CREATE OR REPLACE FUNCTION public.save_store_delivery(p_school_id UUID, p_id UUID, p_delivery JSONB, p_lines JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_lines  JSONB := CASE WHEN jsonb_typeof(p_lines) = 'array' THEN p_lines ELSE '[]' END;
  v_was    store_deliveries;
  v_order  purchase_orders;
  v_line   purchase_order_items;
  v_item   store_items;
  v_start  store_moves;
  v_day    DATE := NULLIF(p_delivery ->> 'day', '')::date;
  v_source TEXT := p_delivery ->> 'source';
  v_student UUID;
  v_who    TEXT;
  v_from   UUID := NULLIF(p_delivery ->> 'supplier_id', '')::uuid;
  v_no     TEXT;
  v_name   TEXT;
  v_bill   UUID;
  v_id     UUID;
  r        RECORD;
BEGIN
  PERFORM store_check(p_school_id, 'stores.edit');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('store_delivery' || p_id::text, 0)); -- sent twice at once
  SELECT * INTO v_was FROM store_deliveries WHERE id = p_id;
  IF v_was.id IS NOT NULL THEN
    IF v_was.school_id <> p_school_id THEN RAISE EXCEPTION 'This delivery was not found' USING ERRCODE = '42501'; END IF;
    RETURN jsonb_build_object('id', v_was.id, 'grn_no', v_was.grn_no);
  END IF;

  IF v_day IS NULL OR v_day > store_today() OR v_day < store_today() - 400 THEN RAISE EXCEPTION 'Choose the day on which it came: today, or in the last year'; END IF;
  IF COALESCE(v_source, '') NOT IN ('supplier', 'bought', 'farm', 'given', 'fees') THEN RAISE EXCEPTION 'Say where it comes from'; END IF;
  IF jsonb_array_length(v_lines) = 0 THEN RAISE EXCEPTION 'Type what came'; END IF;
  IF jsonb_array_length(v_lines) > 200 THEN RAISE EXCEPTION 'That is more than 200 lines. Save them in parts'; END IF;
  IF length(p_delivery ->> 'from_name') > 120 OR length(p_delivery ->> 'note_no') > 60 OR length(p_delivery ->> 'note') > 500 THEN RAISE EXCEPTION 'Keep what you write shorter'; END IF;

  IF NULLIF(p_delivery ->> 'order_id', '') IS NOT NULL THEN
    SELECT * INTO v_order FROM purchase_orders WHERE id = (p_delivery ->> 'order_id')::uuid AND school_id = p_school_id FOR UPDATE; -- one delivery at a time
    IF v_order.id IS NULL OR v_order.status = 'cancelled' THEN RAISE EXCEPTION 'This order was cancelled, or it was not found' USING HINT = 'changed'; END IF;
    v_source := 'supplier';
    v_from := v_order.supplier_id;
    IF v_day < v_order.order_date THEN RAISE EXCEPTION '% was only made on %', v_order.lpo_no, to_char(v_order.order_date, 'FMDD FMMonth YYYY'); END IF;
  END IF;
  IF v_source <> 'supplier' THEN v_from := NULL; END IF;
  IF v_from IS NOT NULL AND NOT EXISTS (SELECT 1 FROM suppliers WHERE id = v_from AND school_id = p_school_id) THEN RAISE EXCEPTION 'This supplier was not found. Open the page again' USING HINT = 'changed'; END IF;
  IF v_source = 'fees' THEN
    SELECT id, store_text(concat_ws(' ', first_name, last_name)) INTO v_student, v_who FROM students WHERE id = NULLIF(p_delivery ->> 'student_id', '')::uuid AND school_id = p_school_id;
    IF v_student IS NULL THEN RAISE EXCEPTION 'Choose the learner whose family brought it'; END IF;
    IF NOT store_can_charge(p_school_id) THEN RAISE EXCEPTION 'This school does not use Finance in the app, so it cannot count as fees'; END IF;
  ELSIF v_source <> 'farm' AND v_from IS NULL AND store_text(p_delivery ->> 'from_name') IS NULL THEN RAISE EXCEPTION 'Say who it comes from'; END IF;

  -- The items, always in the same order, so that two people do not wait for each other.
  PERFORM 1 FROM store_items WHERE school_id = p_school_id AND id IN (SELECT NULLIF(l ->> 'item_id', '')::uuid FROM jsonb_array_elements(v_lines) l) ORDER BY id FOR UPDATE;

  v_no := 'GRN-' || EXTRACT(YEAR FROM v_day)::int || '-' || lpad(public.next_fee_doc_no(p_school_id, 'GRN', EXTRACT(YEAR FROM v_day)::int)::text, 6, '0');
  INSERT INTO store_deliveries (id, school_id, grn_no, day, source, supplier_id, order_id, student_id, from_name, note_no, inspected_by, note, created_by)
  VALUES (p_id, p_school_id, v_no, v_day, v_source, v_from, v_order.id, v_student, CASE WHEN v_student IS NOT NULL THEN v_who WHEN v_from IS NULL THEN store_text(p_delivery ->> 'from_name') END, store_text(p_delivery ->> 'note_no'),
    ARRAY(SELECT DISTINCT ON (min(n)) left(store_text(name), 100) FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(p_delivery -> 'inspected_by') = 'array' THEN p_delivery -> 'inspected_by' ELSE '[]' END) WITH ORDINALITY AS x(name, n) WHERE store_text(name) IS NOT NULL GROUP BY store_text(name) ORDER BY min(n) LIMIT 12),
    store_text(p_delivery ->> 'note'), auth.uid());

  FOR r IN
    SELECT l.n, x.item_id, x.order_item_id, store_text(x.description) AS description, round(x.delivered, 3) AS delivered, round(COALESCE(x.rejected, 0), 3) AS rejected, store_text(x.reason) AS reason, round(x.cost, 2) AS cost, x.expires_on, x.before, x.size, store_text(x.word) AS word
    FROM jsonb_array_elements(v_lines) WITH ORDINALITY AS l(line, n),
      jsonb_to_record(l.line) AS x(item_id UUID, order_item_id UUID, description TEXT, delivered NUMERIC, rejected NUMERIC, reason TEXT, cost NUMERIC, expires_on DATE, before NUMERIC, size NUMERIC, word TEXT)
    ORDER BY l.n
  LOOP
    v_line := NULL;
    v_item := NULL;
    IF r.order_item_id IS NOT NULL THEN
      SELECT * INTO v_line FROM purchase_order_items WHERE id = r.order_item_id AND po_id = v_order.id;
      IF v_line.id IS NULL THEN RAISE EXCEPTION 'A line is not on this order' USING HINT = 'changed'; END IF;
    END IF;
    IF r.item_id IS NOT NULL THEN
      SELECT * INTO v_item FROM store_items WHERE id = r.item_id AND school_id = p_school_id;
      IF v_item.id IS NULL THEN RAISE EXCEPTION 'One of the items was not found. Open the page again' USING HINT = 'changed'; END IF;
      IF NOT v_item.is_active THEN RAISE EXCEPTION '% is no longer used. Take it into use again first', v_item.name; END IF;
    END IF;
    v_name := COALESCE(v_item.name, r.description, v_line.description);
    IF v_name IS NULL THEN RAISE EXCEPTION 'Say what came'; END IF;
    IF r.delivered IS NULL OR r.delivered <= 0 OR r.delivered >= 1e9 THEN RAISE EXCEPTION 'Type how much % came', v_name; END IF;
    IF r.rejected < 0 OR r.rejected > r.delivered THEN RAISE EXCEPTION 'More % was rejected than came', v_name; END IF;
    IF r.rejected > 0 AND r.reason IS NULL THEN RAISE EXCEPTION 'Say why % was rejected', v_name; END IF;
    IF r.cost < 0 OR r.cost >= 1e11 THEN RAISE EXCEPTION 'The price of % is not right', v_name; END IF;
    IF length(r.reason) > 200 OR length(v_name) > 300 THEN RAISE EXCEPTION 'Keep what you write about % shorter', left(v_name, 80); END IF;

    -- What a line of the order is in the store can be put right until something of it was accepted.
    IF v_line.id IS NOT NULL AND v_line.store_item_id IS DISTINCT FROM v_item.id THEN
      IF EXISTS (SELECT 1 FROM store_delivery_lines l JOIN store_deliveries d ON d.id = l.delivery_id WHERE l.order_item_id = v_line.id AND l.delivered > l.rejected AND d.voided_at IS NULL) THEN
        RAISE EXCEPTION '% was taken in as something else before. Open the page again', v_line.description USING HINT = 'changed';
      END IF;
      IF v_item.id IS NOT NULL AND (r.size IS NULL OR r.size <= 0) THEN RAISE EXCEPTION 'Say how much % is in one of the order', v_item.name; END IF;
      UPDATE purchase_order_items SET store_item_id = v_item.id, store_size = CASE WHEN v_item.id IS NOT NULL THEN round(r.size, 3) END, store_word = CASE WHEN v_item.id IS NOT NULL THEN COALESCE(r.word, v_item.unit) END WHERE id = v_line.id;
    END IF;

    INSERT INTO store_delivery_lines (school_id, delivery_id, place, item_id, order_item_id, description, unit, pack, pack_size, delivered, rejected, reason, cost, expires_on)
    VALUES (p_school_id, p_id, r.n, v_item.id, v_line.id, CASE WHEN v_item.id IS NULL THEN v_name END, v_item.unit, v_item.pack, v_item.pack_size, r.delivered, r.rejected, CASE WHEN r.rejected > 0 THEN r.reason END,
      CASE WHEN r.delivered > r.rejected THEN r.cost END, CASE WHEN v_item.expires THEN r.expires_on END)
    RETURNING id INTO v_id;
    CONTINUE WHEN v_item.id IS NULL OR r.delivered = r.rejected;

    SELECT * INTO v_start FROM store_moves WHERE item_id = v_item.id AND kind = 'start';
    IF v_start.id IS NULL THEN
      IF r.before IS NULL THEN RAISE EXCEPTION 'Say how much % there was before this came', v_item.name; END IF;
      PERFORM store_put_start(v_item, v_day, r.before, NULL, NULL);
    ELSIF v_start.day > v_day THEN
      RAISE EXCEPTION '% was counted on %. What came before that day is in that count', v_item.name, to_char(v_start.day, 'FMDD FMMonth YYYY');
    END IF;
    INSERT INTO store_moves (school_id, item_id, day, kind, quantity, cost, expires_on, delivery_line_id, created_by)
    VALUES (p_school_id, v_item.id, v_day, 'delivery', r.delivered - r.rejected, r.cost, CASE WHEN v_item.expires THEN r.expires_on END, v_id, auth.uid());
  END LOOP;

  -- The bill came first: this is what it was waiting for.
  IF v_order.id IS NOT NULL THEN
    SELECT i.id INTO v_bill FROM supplier_invoices i JOIN store_goods_of_bills(p_school_id) g ON g.bill_id = i.id
    WHERE i.purchase_order_id = v_order.id AND i.status <> 'void' AND g.goods <> 'in' ORDER BY i.bill_date, i.created_at, i.id LIMIT 1;
    IF v_bill IS NOT NULL THEN
      UPDATE store_deliveries SET bill_id = v_bill WHERE id = p_id;
      PERFORM store_price_deliveries(v_bill);
    END IF;
  END IF;
  RETURN jsonb_build_object('id', p_id, 'grn_no', v_no);
END;
$$;

-- As in step 3. Goods that counted as fees: first the receipt is made void.
CREATE OR REPLACE FUNCTION public.void_store_delivery(p_school_id UUID, p_id UUID, p_reason TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_was   store_deliveries;
  v_items UUID[];
  v_item  UUID;
BEGIN
  PERFORM store_check(p_school_id, 'stores.edit');
  SELECT * INTO v_was FROM store_deliveries WHERE id = p_id AND school_id = p_school_id FOR UPDATE;
  IF v_was.id IS NULL THEN RAISE EXCEPTION 'This delivery was not found' USING ERRCODE = '42501'; END IF;
  IF v_was.voided_at IS NOT NULL THEN RETURN; END IF;
  IF NOT (store_has(p_school_id, 'stores.setup') OR store_is_mine_today(v_was.created_by, v_was.created_at)) THEN RAISE EXCEPTION 'Only someone with full control in Stores can take back a delivery of an earlier day, or of someone else' USING ERRCODE = '42501'; END IF;
  IF store_text(p_reason) IS NULL THEN RAISE EXCEPTION 'Say why it is taken back'; END IF;
  IF v_was.bill_id IS NOT NULL THEN RAISE EXCEPTION '% is on a bill in Finance. They have to take it off that bill first', v_was.grn_no; END IF;
  IF v_was.payment_id IS NOT NULL THEN RAISE EXCEPTION '% counts as fees, on receipt %. In Finance, that payment has to be made void first', v_was.grn_no, (SELECT receipt_no FROM fee_receipts WHERE payment_id = v_was.payment_id); END IF;
  IF EXISTS (SELECT 1 FROM store_issues WHERE delivery_id = p_id AND voided_at IS NULL) THEN
    RAISE EXCEPTION 'Some of % went back to the supplier: %. Take that voucher back first', v_was.grn_no, (SELECT string_agg(siv_no, ', ' ORDER BY siv_no) FROM store_issues WHERE delivery_id = p_id AND voided_at IS NULL);
  END IF;
  SELECT array_agg(DISTINCT m.item_id) INTO v_items FROM store_moves m JOIN store_delivery_lines l ON l.id = m.delivery_line_id WHERE l.delivery_id = p_id;
  PERFORM 1 FROM store_items WHERE id = ANY (v_items) ORDER BY id FOR UPDATE;
  DELETE FROM store_moves m USING store_delivery_lines l WHERE m.delivery_line_id = l.id AND l.delivery_id = p_id;
  UPDATE store_deliveries SET voided_at = now(), void_reason = left(store_text(p_reason), 300), voided_by = auth.uid() WHERE id = p_id;
  FOREACH v_item IN ARRAY COALESCE(v_items, '{}') LOOP PERFORM store_check_stock(v_item); END LOOP;
END;
$$;

-- =====================================================================
-- 5. Finance: what the store asks to be charged
-- =====================================================================

CREATE OR REPLACE FUNCTION public.get_store_charges(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_term RECORD;
BEGIN
  PERFORM store_check_money(p_school_id, 'finance.see');
  SELECT * INTO v_term FROM sport_fee_term(p_school_id);
  RETURN jsonb_build_object('year', v_term.year, 'term', v_term.term, 'rows', (
    WITH people AS (
      SELECT DISTINCT ON (st.auth_user_id) st.auth_user_id, st.full_name FROM staff st WHERE st.school_id = p_school_id AND st.auth_user_id IS NOT NULL ORDER BY st.auth_user_id
    )
    SELECT COALESCE(jsonb_agg(jsonb_build_object('id', c.line_id, 'state', store_charge_state(c.outcome, s.voided_at IS NOT NULL), 'name', COALESCE(store_text(concat_ws(' ', u.first_name, u.last_name)), s.to_name), 'adm_no', u.adm_no, 'level_id', u.level_id, 'stream', t.name,
      'title', i.name || ', ' || store_amount(l.quantity, l.unit, l.pack, l.pack_size), 'siv_no', s.siv_no, 'given_on', s.day, 'amount', c.amount, 'note', c.reason, 'day', c.decided_on, 'asked_by', a.full_name, 'by', w.full_name, 'back_on', (s.voided_at AT TIME ZONE 'Africa/Nairobi')::date,
      'invoice_no', v.invoice_no, 'invoice', CASE WHEN c.outcome = 'to_charge' THEN (SELECT jsonb_build_object('id', n.id, 'invoice_no', n.invoice_no) FROM fee_invoices n WHERE n.id = sport_invoice(p_school_id, s.student_id, v_term.year, v_term.term)) END)
      ORDER BY c.decided_on DESC, s.to_name, s.created_at, l.place), '[]')
    FROM store_charges c JOIN store_issue_lines l ON l.id = c.line_id JOIN store_issues s ON s.id = l.issue_id JOIN store_items i ON i.id = l.item_id
      LEFT JOIN students u ON u.id = s.student_id LEFT JOIN streams t ON t.id = u.stream_id LEFT JOIN fee_invoices v ON v.id = c.invoice_id LEFT JOIN people a ON a.auth_user_id = c.asked_by LEFT JOIN people w ON w.auth_user_id = c.decided_by
    WHERE c.school_id = p_school_id AND (c.outcome = 'to_charge' OR (c.outcome = 'charged' AND (s.voided_at IS NOT NULL OR c.decided_on >= date_trunc('year', store_today())::date)))));
END;
$$;

-- For the start page of Finance.
CREATE OR REPLACE FUNCTION public.get_store_charge_figures(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM store_check_money(p_school_id, 'finance.see');
  RETURN (
    SELECT jsonb_build_object('to_charge', count(*) FILTER (WHERE c.outcome = 'to_charge'), 'amount', COALESCE(sum(c.amount) FILTER (WHERE c.outcome = 'to_charge'), 0), 'back', count(*) FILTER (WHERE c.outcome = 'charged' AND s.voided_at IS NOT NULL),
      'goods', (SELECT count(*) FROM store_deliveries d WHERE d.school_id = p_school_id AND d.source = 'fees' AND store_fee_state(d) = 'waiting'))
    FROM store_charges c JOIN store_issue_lines l ON l.id = c.line_id JOIN store_issues s ON s.id = l.issue_id WHERE c.school_id = p_school_id
  );
END;
$$;

-- Puts things on the invoices of this term: [{ line_id, amount }].
CREATE OR REPLACE FUNCTION public.charge_store_goods(p_school_id UUID, p_id UUID, p_lines JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_lines JSONB := CASE WHEN jsonb_typeof(p_lines) = 'array' THEN p_lines ELSE '[]' END;
  v_many  INT;
  v_term  RECORD;
  v_item  UUID;
  x       RECORD;
BEGIN
  PERFORM store_check_money(p_school_id, 'finance.edit');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  PERFORM store_lock_charges(p_school_id, v_lines);
  SELECT count(*) INTO v_many FROM store_charges WHERE batch_id = p_id AND school_id = p_school_id;
  IF v_many = 0 THEN
    PERFORM store_check_charges(v_lines, true);
    SELECT * INTO v_term FROM sport_fee_term(p_school_id);
    PERFORM 1 FROM fee_invoices i WHERE i.school_id = p_school_id AND i.year = v_term.year AND i.term = v_term.term AND i.status <> 'cancelled'
      AND i.student_id IN (SELECT s.student_id FROM store_issues s JOIN store_issue_lines l ON l.issue_id = s.id JOIN jsonb_to_recordset(v_lines) AS n(line_id UUID) ON n.line_id = l.id) ORDER BY i.id FOR UPDATE;
    SELECT c.outcome, s.voided_at, s.to_name INTO x
    FROM jsonb_to_recordset(v_lines) AS n(line_id UUID) LEFT JOIN store_charges c ON c.line_id = n.line_id AND c.school_id = p_school_id LEFT JOIN store_issue_lines l ON l.id = c.line_id LEFT JOIN store_issues s ON s.id = l.issue_id
    WHERE c.outcome IS DISTINCT FROM 'to_charge' OR sport_invoice(p_school_id, s.student_id, v_term.year, v_term.term) IS NULL
    ORDER BY (c.outcome IS DISTINCT FROM 'to_charge') DESC, s.to_name LIMIT 1;
    IF FOUND THEN
      RAISE EXCEPTION '%', CASE WHEN x.outcome IS DISTINCT FROM 'to_charge' THEN 'Something was decided about one of them in the meantime. Look at the list again'
        ELSE format('%s has no invoice for Term %s of %s. Make it first', x.to_name, v_term.term, v_term.year) END USING HINT = 'changed';
    END IF;
    FOR x IN
      SELECT c.line_id, sport_invoice(p_school_id, s.student_id, v_term.year, v_term.term) AS invoice_id, round(n.amount, 2) AS amount, 'From the store: ' || i.name || CASE WHEN l.quantity = 1 THEN '' ELSE ', ' || store_amount(l.quantity, l.unit, l.pack, l.pack_size) END AS what
      FROM jsonb_to_recordset(v_lines) AS n(line_id UUID, amount NUMERIC) JOIN store_charges c ON c.line_id = n.line_id JOIN store_issue_lines l ON l.id = c.line_id JOIN store_issues s ON s.id = l.issue_id JOIN store_items i ON i.id = l.item_id ORDER BY 2, s.day, s.created_at, l.place
    LOOP
      v_item := sport_invoice_line(p_school_id, x.invoice_id, x.what, x.amount);
      UPDATE store_charges SET outcome = 'charged', amount = x.amount, reason = NULL, decided_on = store_today(), decided_by = auth.uid(), batch_id = p_id, invoice_id = x.invoice_id, item_id = v_item WHERE line_id = x.line_id;
    END LOOP;
    -- Money that was waiting is used for it, and an invoice that was paid is not any more.
    PERFORM allocate_student_payments(o.student_id) FROM (SELECT DISTINCT s.student_id FROM store_issues s JOIN store_issue_lines l ON l.issue_id = s.id JOIN jsonb_to_recordset(v_lines) AS n(line_id UUID) ON n.line_id = l.id) o;
    v_many := jsonb_array_length(v_lines);
  END IF;
  RETURN jsonb_build_object('done', v_many, 'invoices', (SELECT count(DISTINCT invoice_id) FROM store_charges WHERE batch_id = p_id AND school_id = p_school_id));
END;
$$;

-- Something is not charged: it goes back to the store with the reason (sent_back), or it is paid already, in
-- another way than on the invoice (paid).
CREATE OR REPLACE FUNCTION public.settle_store_goods(p_school_id UUID, p_id UUID, p_how TEXT, p_lines JSONB, p_day DATE, p_note TEXT)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_lines JSONB := CASE WHEN jsonb_typeof(p_lines) = 'array' THEN p_lines ELSE '[]' END;
  v_note  TEXT := store_text(p_note);
  v_many  INT;
BEGIN
  PERFORM store_check_money(p_school_id, 'finance.edit');
  IF COALESCE(p_how, '') NOT IN ('sent_back', 'paid') THEN RAISE EXCEPTION 'Choose what happens about it'; END IF;
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  PERFORM store_lock_charges(p_school_id, v_lines);
  SELECT count(*) INTO v_many FROM store_charges WHERE batch_id = p_id AND school_id = p_school_id;
  IF v_many > 0 THEN RETURN v_many; END IF;
  PERFORM store_check_charges(v_lines, p_how = 'paid');
  IF p_day IS NULL OR p_day > store_today() OR p_day < store_today() - 400 THEN RAISE EXCEPTION 'Look at the day again. It cannot be after today'; END IF;
  IF v_note IS NULL THEN RAISE EXCEPTION '%', CASE p_how WHEN 'paid' THEN 'Say how it was paid, such as the number of the receipt' ELSE 'Say why' END; END IF;
  IF length(v_note) > 200 THEN RAISE EXCEPTION 'Keep it to 200 letters'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_to_recordset(v_lines) AS n(line_id UUID) LEFT JOIN store_charges c ON c.line_id = n.line_id AND c.school_id = p_school_id WHERE c.outcome IS DISTINCT FROM 'to_charge') THEN
    RAISE EXCEPTION 'Something was decided about it in the meantime. Look at the list again' USING HINT = 'changed';
  END IF;
  UPDATE store_charges c SET outcome = p_how, amount = CASE p_how WHEN 'paid' THEN round(n.amount, 2) ELSE c.amount END, reason = v_note, decided_on = p_day, decided_by = auth.uid(), batch_id = p_id
  FROM jsonb_to_recordset(v_lines) AS n(line_id UUID, amount NUMERIC) WHERE c.line_id = n.line_id;
  RETURN jsonb_array_length(v_lines);
END;
$$;

-- Always in the same order, so that two people do not wait for each other.
CREATE OR REPLACE FUNCTION public.store_lock_charges(p_school_id UUID, p_lines JSONB)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$ BEGIN PERFORM 1 FROM store_charges WHERE school_id = p_school_id AND line_id IN (SELECT n.line_id FROM jsonb_to_recordset(p_lines) AS n(line_id UUID)) ORDER BY id FOR UPDATE; END; $$;

CREATE OR REPLACE FUNCTION public.store_check_charges(p_lines JSONB, p_has_amount BOOLEAN)
RETURNS VOID LANGUAGE plpgsql IMMUTABLE SET search_path = public
AS $$
BEGIN
  IF jsonb_array_length(p_lines) = 0 THEN RAISE EXCEPTION 'Choose at least one line'; END IF;
  IF jsonb_array_length(p_lines) > 200 THEN RAISE EXCEPTION 'That is more than 200 lines. Do it in parts'; END IF;
  IF (SELECT count(DISTINCT n.line_id) < count(*) FROM jsonb_to_recordset(p_lines) AS n(line_id UUID)) THEN RAISE EXCEPTION 'One of the lines is there twice'; END IF;
  IF p_has_amount AND EXISTS (SELECT 1 FROM jsonb_to_recordset(p_lines) AS n(amount NUMERIC) WHERE NOT COALESCE(round(n.amount, 2) BETWEEN 0.01 AND 1000000, false)) THEN RAISE EXCEPTION 'Every line needs an amount'; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.take_off_store_charge(p_school_id UUID, p_line_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_charge store_charges;
  v_gone   BOOLEAN;
BEGIN
  PERFORM store_check_money(p_school_id, 'finance.edit');
  SELECT * INTO v_charge FROM store_charges WHERE line_id = p_line_id AND school_id = p_school_id FOR UPDATE;
  IF v_charge.id IS NULL THEN RAISE EXCEPTION 'This was not found. Look at the list again' USING HINT = 'changed'; END IF;
  IF v_charge.outcome <> 'charged' THEN RETURN; END IF;
  PERFORM sport_invoice_line_off(p_school_id, v_charge.invoice_id, v_charge.item_id);
  SELECT s.voided_at IS NOT NULL INTO v_gone FROM store_issue_lines l JOIN store_issues s ON s.id = l.issue_id WHERE l.id = p_line_id;
  IF v_gone THEN DELETE FROM store_charges WHERE id = v_charge.id;
  ELSE UPDATE store_charges SET outcome = 'to_charge', invoice_id = NULL, item_id = NULL, batch_id = NULL, decided_on = store_today(), decided_by = auth.uid() WHERE id = v_charge.id; END IF;
END;
$$;

-- =====================================================================
-- 6. Finance: goods in place of fees
-- =====================================================================

-- What families brought: all that waits, and what was decided this year. last: what the school paid for one unit of it
-- the last time that it bought it. head: the account where such things were booked before.
CREATE OR REPLACE FUNCTION public.get_store_fee_goods(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_term RECORD;
BEGIN
  PERFORM store_check_money(p_school_id, 'finance.see');
  SELECT * INTO v_term FROM sport_fee_term(p_school_id);
  RETURN jsonb_build_object('year', v_term.year, 'term', v_term.term,
    'accounts', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', a.id, 'code', a.code, 'name', a.name) ORDER BY a.code), '[]') FROM gl_accounts a WHERE a.school_id = p_school_id AND a.type = 'expense' AND a.is_active AND a.sys_key IS NULL),
    'rows', (
      WITH people AS (
        SELECT DISTINCT ON (st.auth_user_id) st.auth_user_id, st.full_name FROM staff st WHERE st.school_id = p_school_id AND st.auth_user_id IS NOT NULL ORDER BY st.auth_user_id
      ), chosen AS (
        SELECT d.*, store_fee_state(d) AS state FROM store_deliveries d WHERE d.school_id = p_school_id AND d.source = 'fees' AND d.voided_at IS NULL AND (d.payment_id IS NULL AND d.fee_reason IS NULL OR d.fee_decided_on >= date_trunc('year', store_today())::date)
      ), bought AS (
        SELECT DISTINCT ON (m.item_id) m.item_id, m.cost / m.quantity AS price FROM store_moves m JOIN store_delivery_lines l ON l.id = m.delivery_line_id JOIN store_deliveries d ON d.id = l.delivery_id
        WHERE m.school_id = p_school_id AND m.cost > 0 AND d.source IN ('supplier', 'bought') ORDER BY m.item_id, m.day DESC, m.seq DESC
      ), booked AS (
        SELECT COALESCE(l.store_item_id, o.store_item_id) AS item, l.gl_account_id AS head, l.created_at FROM supplier_invoice_items l LEFT JOIN purchase_order_items o ON o.id = l.order_item_id WHERE l.school_id = p_school_id AND COALESCE(l.store_item_id, o.store_item_id) IS NOT NULL
        UNION ALL SELECT l.item_id, p.goods_account_id, p.created_at FROM fee_payments p JOIN store_deliveries d ON d.payment_id = p.id JOIN store_delivery_lines l ON l.delivery_id = d.id WHERE p.school_id = p_school_id AND p.goods_account_id IS NOT NULL AND l.item_id IS NOT NULL
      ), heads AS (
        SELECT b.item, i.kind_id, b.head, b.created_at FROM booked b JOIN store_items i ON i.id = b.item JOIN gl_accounts a ON a.id = b.head AND a.type = 'expense' AND a.is_active AND a.sys_key IS NULL
      )
      SELECT COALESCE(jsonb_agg(jsonb_build_object('id', d.id, 'grn_no', d.grn_no, 'day', d.day, 'note_no', d.note_no, 'note', d.note, 'by', w.full_name, 'state', d.state, 'student_id', d.student_id, 'name', COALESCE(store_text(concat_ws(' ', s.first_name, s.last_name)), d.from_name), 'adm_no', s.adm_no, 'level_id', s.level_id, 'stream', t.name,
        'reason', d.fee_reason, 'decided_on', d.fee_decided_on, 'decided_by', x.full_name, 'payment_id', p.id, 'payment_year', p.year, 'amount', p.amount, 'receipt_no', r.receipt_no, 'account', g.name,
        'head', COALESCE((SELECT h.head FROM store_delivery_lines l JOIN heads h ON h.item = l.item_id WHERE l.delivery_id = d.id ORDER BY l.place, h.created_at DESC LIMIT 1),
          (SELECT h.head FROM store_delivery_lines l JOIN store_items i ON i.id = l.item_id JOIN heads h ON h.kind_id = i.kind_id WHERE l.delivery_id = d.id ORDER BY l.place, h.created_at DESC LIMIT 1)),
        'lines', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', l.id, 'name', COALESCE(i.name, l.description), 'unit', l.unit, 'pack', l.pack, 'pack_size', l.pack_size, 'quantity', l.delivered - l.rejected, 'cost', l.cost, 'last', round(b.price * COALESCE(l.pack_size, 1), 2)) ORDER BY l.place), '[]')
          FROM store_delivery_lines l LEFT JOIN store_items i ON i.id = l.item_id LEFT JOIN bought b ON b.item_id = l.item_id WHERE l.delivery_id = d.id AND l.delivered > l.rejected)) ORDER BY d.day DESC, d.created_at DESC), '[]')
      FROM chosen d LEFT JOIN students s ON s.id = d.student_id LEFT JOIN streams t ON t.id = s.stream_id LEFT JOIN people w ON w.auth_user_id = d.created_by LEFT JOIN people x ON x.auth_user_id = d.fee_decided_by
        LEFT JOIN fee_payments p ON p.id = d.payment_id LEFT JOIN fee_receipts r ON r.payment_id = p.id LEFT JOIN gl_accounts g ON g.id = p.goods_account_id
      WHERE d.state IS NOT NULL));
END;
$$;

-- What came counts as a payment of fees, for this term.
--   p_id          of the payment, made by the app. Saving twice then makes one
--   p_lines       [{ line_id, amount }]: what each thing that was accepted is worth. 0: nothing for it
--   p_account_id  the account in the books that is charged for them, such as food
CREATE OR REPLACE FUNCTION public.count_store_goods(p_school_id UUID, p_id UUID, p_delivery_id UUID, p_lines JSONB, p_account_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_lines    JSONB := CASE WHEN jsonb_typeof(p_lines) = 'array' THEN p_lines ELSE '[]' END;
  v_delivery store_deliveries;
  v_was      fee_payments;
  v_term     RECORD;
  v_sum      NUMERIC;
  v_what     TEXT;
  v_no       TEXT;
BEGIN
  PERFORM store_check_money(p_school_id, 'finance.edit');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  SELECT * INTO v_delivery FROM store_deliveries WHERE id = p_delivery_id AND school_id = p_school_id FOR UPDATE;
  SELECT * INTO v_was FROM fee_payments WHERE id = p_id;
  IF v_was.id IS NOT NULL THEN
    IF v_was.school_id <> p_school_id THEN RAISE EXCEPTION 'This payment was not found' USING ERRCODE = '42501'; END IF;
    RETURN jsonb_build_object('payment_id', v_was.id, 'amount', v_was.amount, 'receipt_no', (SELECT receipt_no FROM fee_receipts WHERE payment_id = v_was.id));
  END IF;
  IF v_delivery.id IS NULL OR COALESCE(store_fee_state(v_delivery), 'counted') = 'counted' THEN RAISE EXCEPTION 'Something was decided about it in the meantime. Look at the list again' USING HINT = 'changed'; END IF;
  IF v_delivery.student_id IS NULL THEN RAISE EXCEPTION '% is no longer on the register, so this cannot count as fees', v_delivery.from_name; END IF;
  IF (SELECT count(DISTINCT n.line_id) <> count(*) OR count(*) <> (SELECT count(*) FROM store_delivery_lines l WHERE l.delivery_id = p_delivery_id AND l.delivered > l.rejected) FROM jsonb_to_recordset(v_lines) AS n(line_id UUID))
    OR EXISTS (SELECT 1 FROM jsonb_to_recordset(v_lines) AS n(line_id UUID) WHERE NOT EXISTS (SELECT 1 FROM store_delivery_lines l WHERE l.id = n.line_id AND l.delivery_id = p_delivery_id AND l.delivered > l.rejected)) THEN
    RAISE EXCEPTION 'Say of everything that came what it is worth' USING HINT = 'changed';
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_to_recordset(v_lines) AS n(amount NUMERIC) WHERE NOT COALESCE(round(n.amount, 2) BETWEEN 0 AND 10000000, false)) THEN RAISE EXCEPTION 'Every line needs an amount'; END IF;
  SELECT sum(round(n.amount, 2)) INTO v_sum FROM jsonb_to_recordset(v_lines) AS n(amount NUMERIC);
  IF v_sum <= 0 THEN RAISE EXCEPTION 'When it is worth nothing, say why it does not count'; END IF;
  IF NOT EXISTS (SELECT 1 FROM gl_accounts WHERE id = p_account_id AND school_id = p_school_id AND type = 'expense' AND is_active AND sys_key IS NULL) THEN RAISE EXCEPTION 'Choose the account that is charged for it, such as food'; END IF;

  -- What it is worth in the stock.
  UPDATE store_delivery_lines l SET cost = round(n.amount, 2) FROM jsonb_to_recordset(v_lines) AS n(line_id UUID, amount NUMERIC) WHERE l.id = n.line_id AND l.cost IS DISTINCT FROM round(n.amount, 2);
  UPDATE store_moves m SET cost = round(n.amount, 2) FROM jsonb_to_recordset(v_lines) AS n(line_id UUID, amount NUMERIC) WHERE m.delivery_line_id = n.line_id AND m.cost IS DISTINCT FROM round(n.amount, 2);

  SELECT * INTO v_term FROM sport_fee_term(p_school_id);
  SELECT string_agg(COALESCE(i.name, l.description) || ', ' || store_amount(l.delivered - l.rejected, l.unit, l.pack, l.pack_size), '; ' ORDER BY l.place) INTO v_what
  FROM store_delivery_lines l LEFT JOIN store_items i ON i.id = l.item_id WHERE l.delivery_id = p_delivery_id AND l.delivered > l.rejected;
  -- As record_fee_payment(). It was paid on the day it came, unless that is in an earlier year: those books may be closed.
  INSERT INTO fee_payments (id, school_id, student_id, amount, year, term, method, reference, narration, paid_at, status, allocation_mode, recorded_by, goods_account_id)
  VALUES (p_id, p_school_id, v_delivery.student_id, v_sum, v_term.year, v_term.term, 'goods', v_delivery.grn_no, left(v_what, 1000),
    CASE WHEN v_delivery.day = store_today() OR v_delivery.day < date_trunc('year', store_today())::date THEN now() ELSE v_delivery.day::timestamptz END, 'active', get_fee_allocation_mode(p_school_id), auth.uid(), p_account_id);
  PERFORM allocate_student_payments(v_delivery.student_id);
  v_no := format('RCT-%s-%s', v_term.year, lpad(next_fee_doc_no(p_school_id, 'RCT', v_term.year)::text, 6, '0'));
  INSERT INTO fee_receipts (school_id, payment_id, receipt_no, issued_by) VALUES (p_school_id, p_id, v_no, auth.uid());
  UPDATE store_deliveries SET payment_id = p_id, fee_reason = NULL, fee_decided_on = store_today(), fee_decided_by = auth.uid() WHERE id = p_delivery_id;
  RETURN jsonb_build_object('payment_id', p_id, 'amount', v_sum, 'receipt_no', v_no);
END;
$$;

-- What came does not count as fees, and why. The store sees it. It can still be counted later.
CREATE OR REPLACE FUNCTION public.decline_store_goods(p_school_id UUID, p_delivery_id UUID, p_reason TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_delivery store_deliveries;
  v_reason   TEXT := store_text(p_reason);
BEGIN
  PERFORM store_check_money(p_school_id, 'finance.edit');
  SELECT * INTO v_delivery FROM store_deliveries WHERE id = p_delivery_id AND school_id = p_school_id FOR UPDATE;
  IF v_delivery.id IS NULL OR COALESCE(store_fee_state(v_delivery), 'counted') = 'counted' THEN RAISE EXCEPTION 'Something was decided about it in the meantime. Look at the list again' USING HINT = 'changed'; END IF;
  IF v_reason IS NULL THEN RAISE EXCEPTION 'Say why'; END IF;
  IF length(v_reason) > 200 THEN RAISE EXCEPTION 'Keep it to 200 letters'; END IF;
  UPDATE store_deliveries SET fee_reason = v_reason, fee_decided_on = store_today(), fee_decided_by = auth.uid() WHERE id = p_delivery_id AND fee_reason IS DISTINCT FROM v_reason;
END;
$$;

-- =====================================================================
-- 7. Who may call what
-- =====================================================================

DO $$
DECLARE
  f RECORD;
BEGIN
  FOR f IN SELECT p.oid::regprocedure AS name, p.proname FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname ~ '(^|_)stores?(_|$)' LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.name);
    -- The names that begin with store_ are parts of the others.
    IF f.proname NOT LIKE 'store\_%' THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f.name); END IF;
  END LOOP;
END;
$$;

NOTIFY pgrst, 'reload schema';
