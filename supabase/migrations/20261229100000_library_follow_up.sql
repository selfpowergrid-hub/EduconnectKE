-- The Library, part 4: what is still missing. Books that have not come back, books that were lost
-- and what was done about them, and whether a learner is clear.
--
-- Plan: docs/library-module-plan.md.
--
--   library_losses   what was decided about a book that a learner or someone of the staff lost, or
--                    brought back so damaged that nobody can use it. A lost book without a row here is one that
--                    nobody has decided about yet
--
-- What can be decided:
--   found      it is here again. It is back in the stock, and the learner who lost it is clear
--   replaced   they brought a new copy. It comes into the stock with a number of its own
--   to_charge  the family pays. It waits for someone in Finance, who puts it on the invoice. Only
--              learners have one
--   charged    it is on an invoice, as a line of its own
--   sent_back  Finance did not charge it, and says why. It is to be decided again
--   paid       the money is there in another way, such as cash in a school without Finance here
--   excused    nobody pays, with the reason
--
-- Who may do it: "Work in it" in the Library: found, replaced, and to ask for a charge. "Full
-- control": excused. Only who may work in Finance can charge, send back or take a charge off.
--
-- A charge follows the invoice. When the invoice is cancelled, the book waits to be charged again.
-- When a charged book is found, Finance sees that the charge is to be taken off.
--
-- The guardian's phone number is given to who works in the Library, and only for a learner who
-- still has a book or has lost one.
--
-- Safe to run again. Run it after 20261228100000. When one of the first three parts is run
-- again, this one need not be.

-- =====================================================================
-- 1. The table
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.library_losses (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  loan_id    UUID NOT NULL UNIQUE REFERENCES library_loans(id) ON DELETE CASCADE,
  outcome    TEXT NOT NULL CHECK (outcome IN ('replaced', 'to_charge', 'charged', 'sent_back', 'paid', 'excused')), -- found: library_loans.found_on
  day        DATE NOT NULL,
  amount     NUMERIC(10, 2) CHECK (amount > 0),
  note       TEXT,
  receipt_id UUID REFERENCES library_receipts(id),                      -- replaced: how the new copy came in
  invoice_id UUID REFERENCES fee_invoices(id) ON DELETE SET NULL,       -- charged: where
  item_id    UUID REFERENCES fee_invoice_items(id) ON DELETE SET NULL,
  asked_by   UUID,                                                      -- who asked for the charge
  set_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  set_by     UUID,
  batch_id   UUID NOT NULL,                                             -- what was sent in one go
  CONSTRAINT library_losses_amount CHECK (amount IS NOT NULL OR outcome NOT IN ('to_charge', 'charged', 'paid'))
);
CREATE INDEX IF NOT EXISTS library_losses_school ON public.library_losses (school_id, outcome);
CREATE INDEX IF NOT EXISTS library_losses_batch ON public.library_losses (batch_id);
CREATE INDEX IF NOT EXISTS library_losses_invoice ON public.library_losses (invoice_id) WHERE invoice_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS library_losses_receipt ON public.library_losses (receipt_id) WHERE receipt_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS library_loans_lost ON public.library_loans (school_id, ended_on) WHERE ended_how IN ('lost', 'worn_out');

ALTER TABLE public.library_losses ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.library_losses FROM anon, authenticated;
GRANT SELECT ON public.library_losses TO authenticated;
DROP POLICY IF EXISTS library_losses_read ON public.library_losses;
CREATE POLICY library_losses_read ON public.library_losses FOR SELECT TO authenticated USING (school_id IN (SELECT public.my_schools('library.see', 'finance.see')));

-- A new copy that a learner brought is no gift and was not bought by the school.
ALTER TABLE public.library_receipts DROP CONSTRAINT IF EXISTS library_receipts_source_check;
ALTER TABLE public.library_receipts ADD CONSTRAINT library_receipts_source_check CHECK (source IN ('ministry', 'bought', 'given', 'unknown', 'replaced'));

-- =====================================================================
-- 2. What the functions share. Nobody can call these from outside
-- =====================================================================

-- How it stands with a book that was lost, or came back worn out.
--   open         lost, and nobody has decided yet
--   charge_back  charged, but it was found: the charge is to be taken off
--   worn_out     came back worn out, and nothing was said about it. That needs no decision
--   the others are as in library_losses
CREATE OR REPLACE FUNCTION public.library_loss_state(p_how TEXT, p_found DATE, p_outcome TEXT)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = public
AS $$
  SELECT CASE WHEN p_found IS NOT NULL OR p_how = 'returned' THEN CASE WHEN p_outcome = 'charged' THEN 'charge_back' ELSE 'found' END
              WHEN p_outcome = 'sent_back' THEN 'open' WHEN p_outcome IS NOT NULL THEN p_outcome
              WHEN p_how = 'lost' THEN 'open' ELSE 'worn_out' END
$$;

-- Whether a lost book can be charged in this app at all.
CREATE OR REPLACE FUNCTION public.library_can_charge(p_school_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM school_registrations WHERE id = p_school_id AND departments @> ARRAY['library', 'finance']) $$;

-- Who may say what.
CREATE OR REPLACE FUNCTION public.library_check_loss(p_school_id UUID, p_how TEXT)
RETURNS VOID LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  PERFORM library_check(p_school_id, CASE WHEN p_how IN ('charged', 'sent_back') OR (p_how = 'paid' AND library_can_charge(p_school_id)) THEN 'finance.edit'
                                          WHEN p_how IN ('excused', 'paid') THEN 'library.setup' ELSE 'library.edit' END);
END;
$$;

-- Whom to call: { name, phone }, or nothing.
CREATE OR REPLACE FUNCTION public.library_contact(p_student_id UUID)
RETURNS JSONB LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT jsonb_build_object('name', c.name, 'phone', c.phone) FROM (
    SELECT 1 AS place, COALESCE(g.is_primary, false) AS is_first, library_text(g.full_name) AS name, library_text(g.phone) AS phone FROM student_guardians g WHERE g.student_id = p_student_id
    UNION ALL
    SELECT 2, false, library_text(s.parent_name), library_text(s.parent_phone) FROM students s WHERE s.id = p_student_id
  ) c WHERE c.phone IS NOT NULL ORDER BY c.place, c.is_first DESC LIMIT 1
$$;

-- The books that were lost, or came back worn out, each with what became of it.
--   p_reader_ids  of these learners or staff, all of them. Or none, and then:
--   p_year        those of this year, and every one that is not settled
DROP FUNCTION IF EXISTS public.library_loss_rows(UUID, UUID[], INT);
CREATE FUNCTION public.library_loss_rows(p_school_id UUID, p_reader_ids UUID[], p_year INT)
RETURNS TABLE (loan_id UUID, student_id UUID, state TEXT, line JSONB)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT x.id, x.student_id, x.state, jsonb_build_object(
    'id', x.id, 'state', x.state, 'student_id', x.student_id, 'staff_id', x.staff_id, 'is_staff', x.is_staff, 'adm_no', COALESCE(s.adm_no, x.reader_no),
    'name', CASE WHEN s.id IS NOT NULL THEN library_reader_name(s.first_name, s.last_name) WHEN f.id IS NOT NULL THEN library_staff_name(f.full_name) ELSE x.reader_name END,
    'level_id', s.level_id, 'stream_id', s.stream_id, 'stream', m.name, 'then_level_id', x.level_id, 'then_stream', x.stream, -- the class now, and that of the day they got it
    'title_id', x.title_id, 'title', t.name, 'subject', t.subject, 'number', c.number, 'price', t.price, 'given_on', x.given_on, 'ended_on', x.ended_on, 'how', x.ended_how, 'said_by', library_name(p_school_id, x.ended_by),
    'found_on', x.found_on, 'outcome', x.outcome, 'day', x.day, 'amount', x.amount, 'note', x.note, 'by', library_name(p_school_id, x.set_by), 'asked_by', library_name(p_school_id, x.asked_by),
    'receipt_id', x.receipt_id, 'receipt_no', r.receipt_no, 'new_number', (SELECT n.number FROM library_copies n WHERE n.receipt_id = x.receipt_id LIMIT 1), 'invoice_id', x.invoice_id, 'invoice_no', i.invoice_no)
  FROM (
    SELECT o.id, o.student_id, o.staff_id, o.is_staff, o.title_id, o.copy_id, o.reader_name, o.reader_no, o.level_id, o.stream, o.given_on, o.ended_on, o.ended_how, o.ended_by, o.found_on,
           l.outcome, l.day, l.amount, l.note, l.set_by, l.asked_by, l.receipt_id, l.invoice_id, library_loss_state(o.ended_how, o.found_on, l.outcome) AS state
    FROM library_loans o LEFT JOIN library_losses l ON l.loan_id = o.id
    WHERE o.school_id = p_school_id AND (o.ended_how IN ('lost', 'worn_out') OR l.id IS NOT NULL) AND (p_reader_ids IS NULL OR o.student_id = ANY (p_reader_ids) OR o.staff_id = ANY (p_reader_ids))
  ) x
  JOIN library_titles t ON t.id = x.title_id JOIN library_copies c ON c.id = x.copy_id
  LEFT JOIN students s ON s.id = x.student_id LEFT JOIN streams m ON m.id = s.stream_id LEFT JOIN staff f ON f.id = x.staff_id
  LEFT JOIN library_receipts r ON r.id = x.receipt_id LEFT JOIN fee_invoices i ON i.id = x.invoice_id
  WHERE p_reader_ids IS NOT NULL OR x.state IN ('open', 'to_charge', 'charge_back') OR EXTRACT(YEAR FROM x.ended_on) = p_year
$$;

-- =====================================================================
-- 3. What follows from something else
-- =====================================================================

-- It was not lost after all, or it is here again.
CREATE OR REPLACE FUNCTION public.library_loss_follows()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_outcome TEXT := (SELECT outcome FROM library_losses WHERE loan_id = NEW.id);
BEGIN
  IF v_outcome IS NULL THEN RETURN NULL; END IF;
  IF NEW.ended_how IS NULL AND v_outcome IN ('replaced', 'charged', 'paid') THEN
    RAISE EXCEPTION 'Book % of % was % since then. Undo that first, on the page Lost books', (SELECT number FROM library_copies WHERE id = NEW.copy_id), NEW.reader_name,
      CASE v_outcome WHEN 'replaced' THEN 'replaced' WHEN 'charged' THEN 'charged' ELSE 'paid for' END;
  END IF;
  -- Nobody has to charge it any more. What was charged stays, until Finance takes it off.
  IF NEW.ended_how IS NULL OR v_outcome IN ('to_charge', 'sent_back') THEN DELETE FROM library_losses WHERE loan_id = NEW.id; END IF;
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS library_loss_follows ON public.library_loans;
CREATE TRIGGER library_loss_follows AFTER UPDATE ON public.library_loans
  FOR EACH ROW WHEN (OLD.ended_how IN ('lost', 'worn_out') AND (OLD.ended_how IS DISTINCT FROM NEW.ended_how OR OLD.found_on IS DISTINCT FROM NEW.found_on)) EXECUTE FUNCTION public.library_loss_follows();

-- The new copy never came: its delivery was taken back.
CREATE OR REPLACE FUNCTION public.library_loss_receipt_void()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$ BEGIN DELETE FROM library_losses WHERE receipt_id = NEW.id; RETURN NULL; END; $$;
DROP TRIGGER IF EXISTS library_loss_receipt_void ON public.library_receipts;
CREATE TRIGGER library_loss_receipt_void AFTER UPDATE ON public.library_receipts
  FOR EACH ROW WHEN (NEW.source = 'replaced' AND NEW.is_void AND NOT OLD.is_void) EXECUTE FUNCTION public.library_loss_receipt_void();

-- An invoice was cancelled, and with it the charge on it. The new invoice does not have it, so the
-- book waits for Finance again.
CREATE OR REPLACE FUNCTION public.library_loss_invoice_gone()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  DELETE FROM library_losses l USING library_loans o WHERE l.invoice_id = NEW.id AND o.id = l.loan_id AND (o.found_on IS NOT NULL OR o.ended_how = 'returned');
  UPDATE library_losses SET outcome = 'to_charge', invoice_id = NULL, item_id = NULL, set_at = now(), set_by = auth.uid(), batch_id = gen_random_uuid() WHERE invoice_id = NEW.id AND outcome = 'charged';
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS library_loss_invoice_gone ON public.fee_invoices;
CREATE TRIGGER library_loss_invoice_gone AFTER UPDATE ON public.fee_invoices
  FOR EACH ROW WHEN (OLD.status <> 'cancelled' AND NEW.status = 'cancelled') EXECUTE FUNCTION public.library_loss_invoice_gone();

-- In the audit log, with the book and the learner in words.
CREATE OR REPLACE FUNCTION public.library_audit_loss()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_old  JSONB := CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) END;
  v_new  JSONB := CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) END;
  v_book JSONB := (SELECT jsonb_build_object('title', t.name, 'number', c.number, 'reader_name', o.reader_name) FROM library_loans o JOIN library_copies c ON c.id = o.copy_id JOIN library_titles t ON t.id = o.title_id
                   WHERE o.id = (COALESCE(v_new, v_old) ->> 'loan_id')::uuid);
BEGIN
  -- When a whole school is removed, there is no log left for this.
  IF v_book IS NULL OR v_old IS NOT DISTINCT FROM v_new OR NOT EXISTS (SELECT 1 FROM school_registrations WHERE id = (COALESCE(v_new, v_old) ->> 'school_id')::uuid) THEN RETURN NULL; END IF;
  INSERT INTO fee_audit_logs (school_id, actor_id, action, entity, entity_id, before, after)
  VALUES ((COALESCE(v_new, v_old) ->> 'school_id')::uuid, auth.uid(), lower(TG_OP), TG_TABLE_NAME, (COALESCE(v_new, v_old) ->> 'id')::uuid, v_old || v_book, v_new || v_book);
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS library_losses_audit ON public.library_losses;
CREATE TRIGGER library_losses_audit AFTER INSERT OR UPDATE OR DELETE ON public.library_losses
  FOR EACH ROW EXECUTE FUNCTION public.library_audit_loss();

-- =====================================================================
-- 4. Deciding about a lost book
-- =====================================================================

-- What happens about these books. All of them, or none.
--   p_how    'found', 'replaced', 'to_charge', 'sent_back', 'paid' or 'excused'
--   p_lines  [{ loan_id, amount, number, condition }]. amount: for to_charge and paid. number: what is
--            written in the new copy, or none: the app gives one. condition: of the new copy
--   p_note   why it is excused or sent back, or how it was paid
-- It gives { done, numbers }: how many, and the numbers of the new copies.
CREATE OR REPLACE FUNCTION public.settle_library_losses(p_school_id UUID, p_id UUID, p_how TEXT, p_lines JSONB, p_day DATE, p_note TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_lines   JSONB := CASE WHEN jsonb_typeof(p_lines) = 'array' THEN p_lines ELSE '[]' END;
  v_note    TEXT := library_text(p_note);
  v_many    INT;
  v_receipt UUID;
  x         RECORD;
BEGIN
  IF COALESCE(p_how, '') NOT IN ('found', 'replaced', 'to_charge', 'sent_back', 'paid', 'excused') THEN RAISE EXCEPTION 'Choose what happens about the book'; END IF;
  PERFORM library_check_loss(p_school_id, p_how);
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;

  -- The numbers first, then the titles, then the books: always in this order, so that two people
  -- never wait for each other.
  IF p_how = 'replaced' THEN
    INSERT INTO library_settings (school_id) VALUES (p_school_id) ON CONFLICT DO NOTHING;
    PERFORM 1 FROM library_settings WHERE school_id = p_school_id FOR UPDATE;
  END IF;
  PERFORM library_lock_titles(p_school_id, ARRAY(SELECT o.title_id FROM library_loans o JOIN jsonb_to_recordset(v_lines) AS l(loan_id UUID) ON l.loan_id = o.id));
  PERFORM 1 FROM library_loans o WHERE o.school_id = p_school_id AND o.id IN (SELECT l.loan_id FROM jsonb_to_recordset(v_lines) AS l(loan_id UUID)) ORDER BY o.id FOR UPDATE;

  -- Sent twice, because the first answer never came: it is done already.
  SELECT (SELECT count(*) FROM library_losses WHERE batch_id = p_id AND school_id = p_school_id) + (SELECT count(*) FROM library_moves WHERE batch_id = p_id AND school_id = p_school_id) INTO v_many;
  IF v_many = 0 THEN
    IF jsonb_array_length(v_lines) = 0 THEN RAISE EXCEPTION 'Choose at least one book'; END IF;
    IF jsonb_array_length(v_lines) > 500 THEN RAISE EXCEPTION 'This is more than 500 books. Do it in parts'; END IF;
    IF (SELECT count(DISTINCT l.loan_id) < count(*) FROM jsonb_to_recordset(v_lines) AS l(loan_id UUID)) THEN RAISE EXCEPTION 'One of the books is there twice'; END IF;
    PERFORM library_day(p_day);
    IF p_how = 'to_charge' AND NOT library_can_charge(p_school_id) THEN RAISE EXCEPTION 'This school does not use Finance in the app, so nobody could charge it'; END IF;
    IF p_how IN ('sent_back', 'excused') AND v_note IS NULL THEN RAISE EXCEPTION 'Say why'; END IF;
    IF p_how = 'paid' AND v_note IS NULL THEN RAISE EXCEPTION 'Say how it was paid, such as the number of the receipt'; END IF;
    IF p_how IN ('to_charge', 'paid') AND EXISTS (SELECT 1 FROM jsonb_to_recordset(v_lines) AS l(amount NUMERIC) WHERE NOT COALESCE(round(l.amount, 2) BETWEEN 0.01 AND 1000000, false)) THEN RAISE EXCEPTION 'Every book needs an amount'; END IF;

    SELECT o.id, o.ended_on, o.student_id, o.is_staff, o.reader_name, c.number INTO x
    FROM jsonb_to_recordset(v_lines) AS l(loan_id UUID)
    LEFT JOIN library_loans o ON o.id = l.loan_id AND o.school_id = p_school_id LEFT JOIN library_copies c ON c.id = o.copy_id LEFT JOIN library_losses d ON d.loan_id = o.id
    WHERE o.id IS NULL OR o.ended_on IS NULL OR o.ended_on > p_day OR (p_how = 'to_charge' AND o.student_id IS NULL)
       OR NOT CASE p_how WHEN 'found' THEN o.ended_how = 'lost' AND o.found_on IS NULL AND c.state = 'lost'
                         WHEN 'sent_back' THEN library_loss_state(o.ended_how, o.found_on, d.outcome) = 'to_charge'
                         ELSE library_loss_state(o.ended_how, o.found_on, d.outcome) IN ('open', 'worn_out', 'to_charge') END
    ORDER BY length(c.number), c.number LIMIT 1;
    IF FOUND THEN
      RAISE EXCEPTION '%', CASE WHEN x.id IS NULL THEN 'One of the books was not found. Open the page again'
        WHEN x.ended_on > p_day THEN format('%s lost book %s on %s, after that day. Choose a later one', x.reader_name, x.number, to_char(x.ended_on, 'FMDD FMMonth YYYY'))
        WHEN p_how = 'to_charge' AND x.is_staff THEN format('%s is no learner and has no invoice, so book %s cannot be charged', x.reader_name, x.number)
        WHEN p_how = 'to_charge' AND x.student_id IS NULL THEN format('%s is no longer on the register, so book %s cannot be charged', x.reader_name, x.number)
        ELSE format('Something was decided about book %s of %s in the meantime', x.number, x.reader_name) END
        USING HINT = CASE WHEN x.ended_on > p_day OR (p_how = 'to_charge' AND x.student_id IS NULL) THEN '' ELSE 'changed' END;
    END IF;

    IF p_how = 'found' THEN
      SELECT c.number INTO x FROM jsonb_to_recordset(v_lines) AS l(loan_id UUID) JOIN library_loans o ON o.id = l.loan_id JOIN library_copies c ON c.id = o.copy_id
      WHERE EXISTS (SELECT 1 FROM library_moves m WHERE m.copy_id = c.id AND m.day > p_day) LIMIT 1;
      IF FOUND THEN RAISE EXCEPTION 'Book % left after that day. Choose a later one', x.number; END IF;
      UPDATE library_copies c SET state = 'in' FROM library_loans o, jsonb_to_recordset(v_lines) AS l(loan_id UUID) WHERE o.id = l.loan_id AND c.id = o.copy_id;
      INSERT INTO library_moves (school_id, title_id, copy_id, batch_id, day, kind, change, reason, created_by)
      SELECT p_school_id, o.title_id, o.copy_id, p_id, p_day, 'found', 1, COALESCE(v_note, 'Lost by ' || library_reader_line(o.reader_name, o.reader_no, o.level_id, o.stream)), auth.uid()
      FROM library_loans o JOIN jsonb_to_recordset(v_lines) AS l(loan_id UUID) ON o.id = l.loan_id;
      UPDATE library_loans o SET found_on = p_day FROM jsonb_to_recordset(v_lines) AS l(loan_id UUID) WHERE o.id = l.loan_id;
    ELSE
      FOR x IN
        SELECT o.id, o.title_id, c.number AS old_number, library_reader_line(o.reader_name, o.reader_no, o.level_id, o.stream) AS reader, round(l.amount, 2) AS amount, library_text(l.number) AS number, l.condition
        FROM jsonb_to_recordset(v_lines) AS l(loan_id UUID, amount NUMERIC, number TEXT, condition TEXT) JOIN library_loans o ON o.id = l.loan_id JOIN library_copies c ON c.id = o.copy_id
      LOOP
        v_receipt := NULL;
        IF p_how = 'replaced' THEN
          v_receipt := gen_random_uuid();
          PERFORM library_put_receipt(p_school_id, v_receipt,
            jsonb_build_object('received_on', p_day, 'source', 'replaced', 'from_whom', x.reader, 'note', concat_ws('. ', 'In place of ' || x.old_number, v_note), 'is_marked', x.number IS NOT NULL),
            jsonb_build_array(jsonb_build_object('title_id', x.title_id, 'quantity', 1, 'condition', CASE WHEN x.condition IN ('new', 'good', 'worn') THEN x.condition ELSE 'new' END, 'first_number', x.number)));
        END IF;
        INSERT INTO library_losses AS d (school_id, loan_id, outcome, day, amount, note, receipt_id, asked_by, set_by, batch_id)
        VALUES (p_school_id, x.id, p_how, p_day, CASE WHEN p_how IN ('to_charge', 'paid') THEN x.amount END, v_note, v_receipt, CASE WHEN p_how = 'to_charge' THEN auth.uid() END, auth.uid(), p_id)
        ON CONFLICT (loan_id) DO UPDATE SET outcome = EXCLUDED.outcome, day = EXCLUDED.day, amount = CASE WHEN p_how = 'sent_back' THEN d.amount ELSE EXCLUDED.amount END, note = EXCLUDED.note, receipt_id = EXCLUDED.receipt_id,
          asked_by = CASE WHEN p_how = 'to_charge' THEN EXCLUDED.asked_by ELSE d.asked_by END, set_at = now(), set_by = EXCLUDED.set_by, batch_id = EXCLUDED.batch_id;
      END LOOP;
    END IF;
    v_many := jsonb_array_length(v_lines);
  END IF;
  RETURN jsonb_build_object('done', v_many, 'numbers', COALESCE((
    SELECT jsonb_agg(c.number ORDER BY length(c.number), c.number) FROM library_losses l JOIN library_copies c ON c.receipt_id = l.receipt_id WHERE l.batch_id = p_id AND l.school_id = p_school_id), '[]'));
END;
$$;

-- It was not found, replaced, excused, paid for or handed to Finance after all. It gives how it
-- stands now, as in library_loss_state().
CREATE OR REPLACE FUNCTION public.undo_library_loss(p_school_id UUID, p_loan_id UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_loan  library_loans;
  v_loss  library_losses;
  v_state TEXT;
  v_copy  library_copies;
  v_move  library_moves;
BEGIN
  PERFORM library_lock_titles(p_school_id, ARRAY(SELECT title_id FROM library_loans WHERE id = p_loan_id));
  SELECT * INTO v_loan FROM library_loans WHERE id = p_loan_id AND school_id = p_school_id FOR UPDATE;
  SELECT * INTO v_loss FROM library_losses WHERE loan_id = p_loan_id AND school_id = p_school_id;
  v_state := library_loss_state(v_loan.ended_how, v_loan.found_on, v_loss.outcome);
  PERFORM library_check_loss(p_school_id, CASE WHEN v_state IN ('charge_back', 'open', 'worn_out') THEN 'found' WHEN v_state = 'charged' THEN 'to_charge' ELSE v_state END);
  IF v_loan.id IS NULL OR v_loan.ended_on IS NULL THEN RAISE EXCEPTION 'This book was not found. Open the page again' USING HINT = 'changed'; END IF;

  SELECT * INTO v_copy FROM library_copies WHERE id = v_loan.copy_id;
  IF v_state IN ('found', 'charge_back') THEN
    SELECT * INTO v_move FROM library_moves WHERE copy_id = v_copy.id ORDER BY created_at DESC LIMIT 1;
    IF v_loan.found_on IS NULL OR v_copy.state <> 'in' OR v_move.kind <> 'found' OR EXISTS (SELECT 1 FROM library_loans n WHERE n.copy_id = v_copy.id AND n.given_at > v_loan.given_at) THEN
      RAISE EXCEPTION 'Something has happened to book % since it was found, so this cannot be undone', v_copy.number;
    END IF;
    DELETE FROM library_moves WHERE id = v_move.id;
    UPDATE library_copies SET state = 'lost' WHERE id = v_copy.id;
    UPDATE library_loans SET found_on = NULL WHERE id = v_loan.id;
  ELSIF v_state = 'replaced' THEN
    SELECT * INTO v_copy FROM library_copies WHERE receipt_id = v_loss.receipt_id FOR UPDATE;
    IF v_copy.state <> 'in' OR EXISTS (SELECT 1 FROM library_moves m WHERE m.copy_id = v_copy.id AND m.kind <> 'received') OR EXISTS (SELECT 1 FROM library_loans n WHERE n.copy_id = v_copy.id) THEN
      RAISE EXCEPTION 'The new copy, %, is in use already, so this cannot be undone', v_copy.number;
    END IF;
    DELETE FROM library_copies WHERE receipt_id = v_loss.receipt_id;
    -- What was decided goes with it: library_loss_receipt_void().
    UPDATE library_receipts SET is_void = true, void_reason = 'The lost book was not replaced after all', voided_at = now(), voided_by = auth.uid() WHERE id = v_loss.receipt_id;
  ELSIF v_state = 'charged' THEN
    RAISE EXCEPTION 'Book % is on an invoice. Only Finance can take it off', v_copy.number;
  ELSE
    DELETE FROM library_losses WHERE loan_id = p_loan_id;
  END IF;
  RETURN (SELECT library_loss_state(o.ended_how, o.found_on, l.outcome) FROM library_loans o LEFT JOIN library_losses l ON l.loan_id = o.id WHERE o.id = p_loan_id);
END;
$$;

-- =====================================================================
-- 5. Finance: putting it on the invoice, and taking it off
-- =====================================================================

-- The term in which the school makes invoices now.
CREATE OR REPLACE FUNCTION public.library_fee_term(p_school_id UUID)
RETURNS TABLE (year INT, term INT) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT COALESCE(f.working_year, EXTRACT(YEAR FROM d.today)::int), COALESCE(f.current_term, LEAST(3, (EXTRACT(MONTH FROM d.today)::int + 3) / 4))
  FROM (SELECT library_today() AS today) d LEFT JOIN fee_settings f ON f.school_id = p_school_id
$$;

-- Each book becomes a line on the invoice of this term of its learner. All of them, or none.
--   p_lines  [{ loan_id, amount }]
-- It gives { done, invoices }.
CREATE OR REPLACE FUNCTION public.charge_library_losses(p_school_id UUID, p_id UUID, p_lines JSONB)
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
  PERFORM library_check_loss(p_school_id, 'charged');
  IF NOT library_can_charge(p_school_id) THEN RAISE EXCEPTION 'This school does not use the Library in the app'; END IF;
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  PERFORM 1 FROM library_loans o WHERE o.school_id = p_school_id AND o.id IN (SELECT l.loan_id FROM jsonb_to_recordset(v_lines) AS l(loan_id UUID)) ORDER BY o.id FOR UPDATE;
  SELECT count(*) INTO v_many FROM library_losses WHERE batch_id = p_id AND school_id = p_school_id;

  IF v_many = 0 THEN
    IF jsonb_array_length(v_lines) = 0 THEN RAISE EXCEPTION 'Choose at least one book'; END IF;
    IF jsonb_array_length(v_lines) > 200 THEN RAISE EXCEPTION 'This is more than 200 books. Charge them in parts'; END IF;
    IF (SELECT count(DISTINCT l.loan_id) < count(*) FROM jsonb_to_recordset(v_lines) AS l(loan_id UUID)) THEN RAISE EXCEPTION 'One of the books is there twice'; END IF;
    IF EXISTS (SELECT 1 FROM jsonb_to_recordset(v_lines) AS l(amount NUMERIC) WHERE NOT COALESCE(round(l.amount, 2) BETWEEN 0.01 AND 1000000, false)) THEN RAISE EXCEPTION 'Every book needs an amount'; END IF;
    SELECT * INTO v_term FROM library_fee_term(p_school_id);
    PERFORM 1 FROM fee_invoices i WHERE i.school_id = p_school_id AND i.year = v_term.year AND i.term = v_term.term AND i.status <> 'cancelled'
      AND i.student_id IN (SELECT o.student_id FROM library_loans o JOIN jsonb_to_recordset(v_lines) AS l(loan_id UUID) ON l.loan_id = o.id) ORDER BY i.id FOR UPDATE;

    SELECT o.reader_name, c.number, i.id AS invoice_id, library_loss_state(o.ended_how, o.found_on, d.outcome) AS state INTO x
    FROM jsonb_to_recordset(v_lines) AS l(loan_id UUID)
    LEFT JOIN library_loans o ON o.id = l.loan_id AND o.school_id = p_school_id LEFT JOIN library_copies c ON c.id = o.copy_id LEFT JOIN library_losses d ON d.loan_id = o.id
    LEFT JOIN fee_invoices i ON i.student_id = o.student_id AND i.school_id = p_school_id AND i.year = v_term.year AND i.term = v_term.term AND i.status <> 'cancelled'
    WHERE d.outcome IS DISTINCT FROM 'to_charge' OR library_loss_state(o.ended_how, o.found_on, d.outcome) <> 'to_charge' OR i.id IS NULL
    ORDER BY (d.outcome IS DISTINCT FROM 'to_charge') DESC, o.reader_name LIMIT 1;
    IF FOUND THEN
      RAISE EXCEPTION '%', CASE WHEN x.number IS NULL THEN 'One of the books was not found. Open the page again'
        WHEN x.state <> 'to_charge' THEN format('Something was decided about book %s of %s in the meantime', x.number, x.reader_name)
        ELSE format('%s has no invoice for Term %s of %s. Make it first', x.reader_name, v_term.term, v_term.year) END USING HINT = 'changed';
    END IF;

    FOR x IN
      SELECT o.id, i.id AS invoice_id, round(l.amount, 2) AS amount, format('%s book: %s (%s)', CASE o.ended_how WHEN 'lost' THEN 'Lost' ELSE 'Damaged' END, t.name, c.number) AS what
      FROM jsonb_to_recordset(v_lines) AS l(loan_id UUID, amount NUMERIC) JOIN library_loans o ON o.id = l.loan_id JOIN library_copies c ON c.id = o.copy_id JOIN library_titles t ON t.id = o.title_id
      JOIN fee_invoices i ON i.student_id = o.student_id AND i.school_id = p_school_id AND i.year = v_term.year AND i.term = v_term.term AND i.status <> 'cancelled'
      ORDER BY i.id, t.name
    LOOP
      INSERT INTO fee_invoice_items (school_id, invoice_id, votehead_id, description, amount, is_custom, created_at)
      VALUES (p_school_id, x.invoice_id, NULL, x.what, x.amount, true, clock_timestamp()) RETURNING id INTO v_item;
      UPDATE fee_invoices SET total = total + x.amount WHERE id = x.invoice_id;
      UPDATE library_losses SET outcome = 'charged', day = library_today(), amount = x.amount, invoice_id = x.invoice_id, item_id = v_item, set_at = now(), set_by = auth.uid(), batch_id = p_id WHERE loan_id = x.id;
    END LOOP;
    -- Money that was waiting is used for it, and an invoice that was paid is not any more.
    PERFORM allocate_student_payments(s.student_id) FROM (SELECT DISTINCT o.student_id FROM library_loans o JOIN jsonb_to_recordset(v_lines) AS l(loan_id UUID) ON l.loan_id = o.id) s;
    v_many := jsonb_array_length(v_lines);
  END IF;
  RETURN jsonb_build_object('done', v_many, 'invoices', (SELECT count(DISTINCT invoice_id) FROM library_losses WHERE batch_id = p_id AND school_id = p_school_id));
END;
$$;

-- The charge goes: the book was found, or should not have been charged. The line is taken off the
-- invoice, the entry in the books is reversed today, and what was paid for it goes to what else the
-- learner owes, or waits for the next invoice.
-- It gives how the book stands now. When someone has done it already, nothing happens.
CREATE OR REPLACE FUNCTION public.take_off_library_charge(p_school_id UUID, p_loan_id UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_loan    library_loans;
  v_loss    library_losses;
  v_invoice fee_invoices;
  v_item    fee_invoice_items;
BEGIN
  PERFORM library_check_loss(p_school_id, 'charged');
  SELECT * INTO v_loan FROM library_loans WHERE id = p_loan_id AND school_id = p_school_id FOR UPDATE;
  IF v_loan.id IS NULL THEN RAISE EXCEPTION 'This book was not found. Open the page again' USING HINT = 'changed'; END IF;
  SELECT * INTO v_loss FROM library_losses WHERE loan_id = p_loan_id;
  IF v_loss.outcome = 'charged' THEN
    SELECT * INTO v_invoice FROM fee_invoices WHERE id = v_loss.invoice_id FOR UPDATE;
    SELECT * INTO v_item FROM fee_invoice_items WHERE id = v_loss.item_id;
    IF v_item.id IS NOT NULL AND v_invoice.status <> 'cancelled' THEN
      IF EXISTS (SELECT 1 FROM fee_payment_allocations a JOIN fee_adjustments d ON d.id = a.adjustment_id WHERE a.invoice_item_id = v_item.id AND d.status = 'active') THEN
        RAISE EXCEPTION 'A discount was given on this charge. Void the discount on % first, in Discounts and bursaries', v_invoice.invoice_no;
      END IF;
      DELETE FROM fee_invoice_items WHERE id = v_item.id; -- with it goes which money was used for it. The money stays
      UPDATE fee_invoices SET total = greatest(0, total - v_item.amount) WHERE id = v_invoice.id;
      PERFORM fee_ledger_pair(p_school_id, v_invoice.student_id, library_today(), 'FEE_INCOME', 'AR', v_item.amount, NULL, 'invoice_item_off', v_item.id, v_invoice.invoice_no || ' · Taken off: ' || v_item.description);
      PERFORM allocate_student_payments(v_invoice.student_id);
    END IF;
    IF v_loan.found_on IS NOT NULL OR v_loan.ended_how = 'returned' THEN DELETE FROM library_losses WHERE id = v_loss.id;
    ELSE UPDATE library_losses SET outcome = 'to_charge', invoice_id = NULL, item_id = NULL, day = library_today(), set_at = now(), set_by = auth.uid(), batch_id = gen_random_uuid() WHERE id = v_loss.id; END IF;
  END IF;
  RETURN (SELECT library_loss_state(o.ended_how, o.found_on, l.outcome) FROM library_loans o LEFT JOIN library_losses l ON l.loan_id = o.id WHERE o.id = p_loan_id);
END;
$$;

-- =====================================================================
-- 6. Looking at it
-- =====================================================================

-- Learners with the books they still have and those they lost: for the list of what is not returned,
-- and to see who is clear.
--   p_level_id, p_stream_id, p_student_id   which learners. None: all of the school
--   p_only   'out': only those who still have a book. 'old': who has a textbook from an earlier
--            year, and only those books. 'late': who has a book that should be back by now, and only
--            those. None: every learner
-- Each: { id, name, adm_no, level_id, stream_id, stream, contact, out: [{ id, title_id, title, number,
-- given_on, due_on }], lost: library_loss_rows() }
CREATE OR REPLACE FUNCTION public.get_library_standing(p_school_id UUID, p_level_id TEXT, p_stream_id UUID, p_student_id UUID, p_only TEXT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_calls BOOLEAN := EXISTS (SELECT 1 FROM my_schools('library.edit') s WHERE s = p_school_id);
  v_ids   UUID[];
BEGIN
  PERFORM library_check(p_school_id, 'library.see');
  v_ids := ARRAY(SELECT s.id FROM students s WHERE s.school_id = p_school_id AND (p_level_id IS NULL OR s.level_id = p_level_id) AND (p_stream_id IS NULL OR s.stream_id = p_stream_id) AND (p_student_id IS NULL OR s.id = p_student_id));
  RETURN COALESCE((
    WITH has AS MATERIALIZED (
      SELECT o.student_id, jsonb_agg(jsonb_build_object('id', o.id, 'title_id', o.title_id, 'title', t.name, 'number', c.number, 'given_on', o.given_on, 'due_on', o.due_on) ORDER BY t.name, c.number) AS books
      FROM library_loans o JOIN library_titles t ON t.id = o.title_id JOIN library_copies c ON c.id = o.copy_id
      WHERE o.school_id = p_school_id AND o.ended_on IS NULL AND o.student_id = ANY (v_ids) AND (p_only IS DISTINCT FROM 'old' OR (o.due_on IS NULL AND o.year < EXTRACT(YEAR FROM library_today())))
        AND (p_only IS DISTINCT FROM 'late' OR o.due_on < library_today())
      GROUP BY 1
    ), lost AS MATERIALIZED (
      SELECT r.student_id, jsonb_agg(r.line ORDER BY r.line ->> 'ended_on' DESC, r.line ->> 'title') AS books, bool_or(r.state IN ('open', 'to_charge')) AS is_open
      FROM library_loss_rows(p_school_id, v_ids, NULL) r GROUP BY 1
    )
    SELECT jsonb_agg(jsonb_build_object('id', s.id, 'name', n.name, 'adm_no', s.adm_no, 'level_id', s.level_id, 'stream_id', s.stream_id, 'stream', m.name,
        'contact', CASE WHEN v_calls AND (h.books IS NOT NULL OR l.is_open) THEN library_contact(s.id) END, 'out', COALESCE(h.books, '[]'), 'lost', COALESCE(l.books, '[]'))
      ORDER BY library_level_place(s.level_id), s.level_id, m.name NULLS LAST, lower(n.name), s.id)
    FROM students s CROSS JOIN LATERAL (SELECT library_reader_name(s.first_name, s.last_name) AS name) n
    LEFT JOIN streams m ON m.id = s.stream_id LEFT JOIN has h ON h.student_id = s.id LEFT JOIN lost l ON l.student_id = s.id
    WHERE s.id = ANY (v_ids) AND (p_only IS NULL OR h.books IS NOT NULL)
  ), '[]');
END;
$$;

-- Every lost or worn out book of a year, and those of any year that are not settled. The latest first.
CREATE OR REPLACE FUNCTION public.get_library_losses(p_school_id UUID, p_year INT)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_calls BOOLEAN := EXISTS (SELECT 1 FROM my_schools('library.edit') s WHERE s = p_school_id);
BEGIN
  PERFORM library_check(p_school_id, 'library.see');
  RETURN COALESCE((
    SELECT jsonb_agg(r.line || CASE WHEN v_calls AND r.state IN ('open', 'to_charge') THEN jsonb_build_object('contact', library_contact(r.student_id)) ELSE '{}' END
      ORDER BY r.line ->> 'ended_on' DESC, r.line ->> 'name', r.line ->> 'title', r.loan_id)
    FROM library_loss_rows(p_school_id, NULL, p_year) r
  ), '[]');
END;
$$;

-- For Home and the overview.
--   out, readers      books that someone has, and how many learners. staff: how many of them are with staff
--   old, old_readers  textbooks from an earlier year that learners still have
--   lent              books with a day to bring them back. late, late_readers: that day is over
--   open, worth       lost books that nobody has decided about, and what those with a price cost
--   to_charge, back   that wait for Finance, and charges that are to be taken off
--   lost              lost this year, and not found again
--   given, returned   today
CREATE OR REPLACE FUNCTION public.get_library_follow_up(p_school_id UUID, p_today DATE)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM library_check(p_school_id, 'library.see');
  RETURN (
    SELECT to_jsonb(o) || to_jsonb(l) || jsonb_build_object(
      'given', (SELECT count(*) FROM library_loans WHERE school_id = p_school_id AND given_on = p_today),
      'returned', (SELECT count(*) FROM library_loans WHERE school_id = p_school_id AND ended_on = p_today AND ended_how <> 'lost'))
    FROM (
      SELECT count(*) AS out, count(DISTINCT q.student_id) AS readers, count(*) FILTER (WHERE q.is_staff) AS staff, count(*) FILTER (WHERE q.is_old) AS old, count(DISTINCT q.student_id) FILTER (WHERE q.is_old) AS old_readers,
             count(q.due_on) AS lent, count(*) FILTER (WHERE q.due_on < p_today) AS late, count(DISTINCT COALESCE(q.student_id, q.staff_id)) FILTER (WHERE q.due_on < p_today) AS late_readers
      FROM (SELECT student_id, staff_id, is_staff, due_on, NOT is_staff AND due_on IS NULL AND year < EXTRACT(YEAR FROM p_today) AS is_old FROM library_loans WHERE school_id = p_school_id AND ended_on IS NULL) q
    ) o, (
      SELECT count(*) FILTER (WHERE x.state = 'open') AS open, COALESCE(sum(x.price) FILTER (WHERE x.state = 'open'), 0) AS worth, count(*) FILTER (WHERE x.state = 'to_charge') AS to_charge, count(*) FILTER (WHERE x.state = 'charge_back') AS back,
             count(*) FILTER (WHERE x.ended_how = 'lost' AND x.found_on IS NULL AND EXTRACT(YEAR FROM x.ended_on) = EXTRACT(YEAR FROM p_today)) AS lost
      FROM (
        SELECT n.ended_how, n.ended_on, n.found_on, t.price, library_loss_state(n.ended_how, n.found_on, d.outcome) AS state
        FROM library_loans n JOIN library_titles t ON t.id = n.title_id LEFT JOIN library_losses d ON d.loan_id = n.id WHERE n.school_id = p_school_id AND (n.ended_how IN ('lost', 'worn_out') OR d.id IS NOT NULL)
      ) x
    ) l
  );
END;
$$;

-- For Finance: { year, term, rows }. The rows are those of library_loss_rows() that are to be charged,
-- that are to be taken off again, and that were charged this year. invoice: the one of this term,
-- { id, invoice_no }, or nothing when it is not made yet.
CREATE OR REPLACE FUNCTION public.get_library_charges(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_term RECORD;
BEGIN
  PERFORM library_check(p_school_id, 'finance.see');
  SELECT * INTO v_term FROM library_fee_term(p_school_id);
  RETURN jsonb_build_object('year', v_term.year, 'term', v_term.term, 'rows', COALESCE((
    SELECT jsonb_agg(r.line || jsonb_build_object('invoice', (
        SELECT jsonb_build_object('id', i.id, 'invoice_no', i.invoice_no) FROM fee_invoices i WHERE r.state = 'to_charge' AND i.student_id = r.student_id AND i.school_id = p_school_id AND i.year = v_term.year AND i.term = v_term.term AND i.status <> 'cancelled'))
      ORDER BY r.line ->> 'day' DESC, r.line ->> 'name', r.line ->> 'title', r.loan_id)
    FROM library_loss_rows(p_school_id, ARRAY(SELECT o.student_id FROM library_losses l JOIN library_loans o ON o.id = l.loan_id WHERE l.school_id = p_school_id AND l.outcome IN ('to_charge', 'charged')), NULL) r
    WHERE r.state IN ('to_charge', 'charge_back') OR (r.state = 'charged' AND (r.line ->> 'day')::date >= date_trunc('year', library_today())::date)
  ), '[]'));
END;
$$;

-- For Home, for who works in Finance: { to_charge, amount, back }.
CREATE OR REPLACE FUNCTION public.get_library_charge_figures(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM library_check(p_school_id, 'finance.see');
  RETURN (
    SELECT jsonb_build_object('to_charge', count(*) FILTER (WHERE x.state = 'to_charge'), 'amount', COALESCE(sum(x.amount) FILTER (WHERE x.state = 'to_charge'), 0), 'back', count(*) FILTER (WHERE x.state = 'charge_back'))
    FROM (SELECT l.amount, library_loss_state(o.ended_how, o.found_on, l.outcome) AS state FROM library_losses l JOIN library_loans o ON o.id = l.loan_id WHERE l.school_id = p_school_id AND l.outcome IN ('to_charge', 'charged')) x
  );
END;
$$;

-- =====================================================================
-- 7. Who may call what
-- =====================================================================

DO $$
DECLARE
  f RECORD;
BEGIN
  FOR f IN SELECT p.oid::regprocedure AS name, p.proname FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname LIKE '%library%' LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f.name);
    -- The names that begin with library_ are parts of the others.
    IF f.proname NOT LIKE 'library\_%' THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO authenticated', f.name); END IF;
  END LOOP;
END;
$$;

NOTIFY pgrst, 'reload schema';
