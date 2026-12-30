-- Sports, step 7: kit and money. What the department holds, who has it, what was lost, and what
-- of it a family pays. And the fee of a sport for a term.
--
--   sport_kit          a kind of kit, such as "Rugby jersey, blue"
--   sport_kit_moves    every change in how many the school holds
--   sport_kit_loans    what someone got: a learner, or a member of staff. When it was lost, also
--                      what was decided about it
--   sport_fees         what a sport costs for a term
--   sport_fee_charges  who was charged it, and who does not pay
--
-- How many are held is the sum of the moves; how many are out, the sum of what has not come back.
-- Neither is kept, so they cannot disagree.
--
-- Lost kit is charged as lost library books are: Sports asks for it, and only Finance puts it on
-- the invoice or takes it off. A sport fee is a matter of Finance alone.
--
-- Safe to run again. Run it after 20270106100000.

-- =====================================================================
-- 1. The tables
-- =====================================================================

CREATE TABLE IF NOT EXISTS public.sport_kit (
  id         UUID PRIMARY KEY,                        -- made by the app
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  sport_id   UUID REFERENCES sports(id),              -- NULL: for every sport
  name       TEXT NOT NULL CHECK (name <> '' AND length(name) <= 80),
  price      NUMERIC(10, 2) CHECK (price > 0),        -- of a new one, to say what a lost one costs
  place      TEXT CHECK (length(place) <= 80),        -- where it is kept
  is_active  BOOLEAN NOT NULL DEFAULT true,           -- false: not used any more, but its past stays
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID
);
CREATE UNIQUE INDEX IF NOT EXISTS sport_kit_name ON public.sport_kit (school_id, COALESCE(sport_id, '00000000-0000-0000-0000-000000000000'), lower(name));

CREATE TABLE IF NOT EXISTS public.sport_kit_loans (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id   UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  kit_id      UUID NOT NULL REFERENCES sport_kit(id),
  student_id  UUID REFERENCES students(id) ON DELETE SET NULL, -- a learner who is taken off the register still has it
  staff_id    UUID REFERENCES staff(id) ON DELETE SET NULL,
  is_staff    BOOLEAN NOT NULL,
  holder_name TEXT NOT NULL,                          -- as it was on that day
  holder_no   TEXT,
  squad_id    UUID REFERENCES sport_squads(id),       -- for which squad
  quantity    INT NOT NULL CHECK (quantity BETWEEN 1 AND 1000),
  number      TEXT CHECK (number <> '' AND length(number) <= 20), -- what is written on it, such as the number of a jersey
  given_on    DATE NOT NULL,
  due_on      DATE CHECK (due_on >= given_on),        -- NULL: no day was said
  note        TEXT CHECK (length(note) <= 200),
  given_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  given_by    UUID,
  batch_id    UUID NOT NULL,                          -- what was given in one go
  -- How it ended. When only some of it came back, that part gets a line of its own.
  ended_on    DATE CHECK (ended_on >= given_on),      -- NULL: they still have it
  ended_how   TEXT CHECK (ended_how IN ('returned', 'worn_out', 'lost')),
  ended_by    UUID,
  end_batch   UUID,
  found_on    DATE CHECK (found_on >= ended_on),      -- it was lost, and is here again
  -- What was decided about it. Only when it was lost, or came back worn out.
  outcome     TEXT CHECK (outcome IN ('replaced', 'to_charge', 'charged', 'sent_back', 'paid', 'excused')),
  decided_on  DATE,
  amount      NUMERIC(10, 2) CHECK (amount > 0),      -- for all of the line
  reason      TEXT CHECK (length(reason) <= 200),
  asked_by    UUID,                                   -- who asked for the charge
  decided_by  UUID,
  decided_at  TIMESTAMPTZ,
  decision_batch UUID,
  invoice_id  UUID REFERENCES fee_invoices(id) ON DELETE SET NULL,
  item_id     UUID REFERENCES fee_invoice_items(id) ON DELETE SET NULL,
  CONSTRAINT sport_kit_loans_number CHECK (number IS NULL OR quantity = 1),
  CONSTRAINT sport_kit_loans_holder CHECK (num_nonnulls(student_id, staff_id) <= 1),
  CONSTRAINT sport_kit_loans_end CHECK ((ended_on IS NULL) = (ended_how IS NULL)),
  CONSTRAINT sport_kit_loans_found CHECK (found_on IS NULL OR ended_how = 'lost'),
  CONSTRAINT sport_kit_loans_outcome CHECK (outcome IS NULL OR ended_how IN ('lost', 'worn_out')),
  CONSTRAINT sport_kit_loans_amount CHECK (amount IS NOT NULL OR outcome IS NULL OR outcome NOT IN ('to_charge', 'charged', 'paid'))
);
CREATE INDEX IF NOT EXISTS sport_kit_loans_out ON public.sport_kit_loans (school_id) WHERE ended_on IS NULL;
CREATE INDEX IF NOT EXISTS sport_kit_loans_lost ON public.sport_kit_loans (school_id, ended_on) WHERE ended_how IN ('lost', 'worn_out');
CREATE INDEX IF NOT EXISTS sport_kit_loans_kit ON public.sport_kit_loans (kit_id);
CREATE INDEX IF NOT EXISTS sport_kit_loans_student ON public.sport_kit_loans (student_id);
CREATE INDEX IF NOT EXISTS sport_kit_loans_staff ON public.sport_kit_loans (staff_id);
CREATE INDEX IF NOT EXISTS sport_kit_loans_batch ON public.sport_kit_loans (batch_id);
CREATE INDEX IF NOT EXISTS sport_kit_loans_end_batch ON public.sport_kit_loans (end_batch) WHERE end_batch IS NOT NULL;
CREATE INDEX IF NOT EXISTS sport_kit_loans_decision ON public.sport_kit_loans (decision_batch) WHERE decision_batch IS NOT NULL;
CREATE INDEX IF NOT EXISTS sport_kit_loans_invoice ON public.sport_kit_loans (invoice_id) WHERE invoice_id IS NOT NULL;
-- One jersey number 10 is out only once.
CREATE UNIQUE INDEX IF NOT EXISTS sport_kit_loans_number_out ON public.sport_kit_loans (kit_id, lower(number)) WHERE ended_on IS NULL AND number IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.sport_kit_moves (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  kit_id     UUID NOT NULL REFERENCES sport_kit(id) ON DELETE CASCADE,
  day        DATE NOT NULL,
  -- start: there when the list was made. counted: the store was counted. thrown: worn out in the store
  -- lost, worn_out, found, replaced: from what someone had
  kind       TEXT NOT NULL CHECK (kind IN ('start', 'bought', 'donated', 'counted', 'thrown', 'lost', 'worn_out', 'found', 'replaced')),
  change     INT NOT NULL,
  note       TEXT CHECK (length(note) <= 200),
  loan_id    UUID REFERENCES sport_kit_loans(id) ON DELETE CASCADE,
  batch_id   UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  created_by UUID
);
CREATE INDEX IF NOT EXISTS sport_kit_moves_kit ON public.sport_kit_moves (kit_id);
CREATE INDEX IF NOT EXISTS sport_kit_moves_loan ON public.sport_kit_moves (loan_id) WHERE loan_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS sport_kit_moves_batch ON public.sport_kit_moves (batch_id);

CREATE TABLE IF NOT EXISTS public.sport_fees (
  id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  sport_id  UUID NOT NULL REFERENCES sports(id),
  year      INT NOT NULL CHECK (year BETWEEN 2000 AND 2100), -- the year and term of the invoices
  term      INT NOT NULL CHECK (term BETWEEN 1 AND 3),
  amount    NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
  set_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  set_by    UUID,
  UNIQUE (sport_id, year, term)
);

CREATE TABLE IF NOT EXISTS public.sport_fee_charges (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id  UUID NOT NULL REFERENCES school_registrations(id) ON DELETE CASCADE,
  sport_id   UUID NOT NULL REFERENCES sports(id),
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  year       INT NOT NULL CHECK (year BETWEEN 2000 AND 2100),
  term       INT NOT NULL CHECK (term BETWEEN 1 AND 3),
  outcome    TEXT NOT NULL CHECK (outcome IN ('charged', 'excused')),
  amount     NUMERIC(10, 2) CHECK (amount > 0),
  reason     TEXT CHECK (length(reason) <= 200),      -- why they do not pay
  invoice_id UUID REFERENCES fee_invoices(id) ON DELETE SET NULL,
  item_id    UUID REFERENCES fee_invoice_items(id) ON DELETE SET NULL,
  day        DATE NOT NULL,
  set_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  set_by     UUID,
  batch_id   UUID NOT NULL,
  UNIQUE (sport_id, student_id, year, term),          -- nobody pays the same fee twice
  CHECK ((outcome = 'charged') = (amount IS NOT NULL)),
  CHECK (outcome = 'charged' OR reason IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS sport_fee_charges_school ON public.sport_fee_charges (school_id, year, term);
CREATE INDEX IF NOT EXISTS sport_fee_charges_student ON public.sport_fee_charges (student_id);
CREATE INDEX IF NOT EXISTS sport_fee_charges_batch ON public.sport_fee_charges (batch_id);
CREATE INDEX IF NOT EXISTS sport_fee_charges_invoice ON public.sport_fee_charges (invoice_id) WHERE invoice_id IS NOT NULL;

-- Who may read them straight. Nobody has a rule to change them.
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['sport_kit', 'sport_kit_loans', 'sport_kit_moves', 'sport_fees', 'sport_fee_charges'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_read', t);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (school_id IN (SELECT public.my_schools(%L)))',
      t || '_read', t, CASE WHEN t LIKE 'sport_fee%' THEN 'finance.see' ELSE 'sports.see' END);
  END LOOP;
END;
$$;

-- =====================================================================
-- 2. What the functions share. Nobody can call these from outside
-- =====================================================================

-- Whether anything of Sports can be charged in this app.
CREATE OR REPLACE FUNCTION public.sport_can_charge(p_school_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM school_registrations WHERE id = p_school_id AND departments @> ARRAY['sports', 'finance']) $$;

-- Stops unless they may work with the money of Sports.
CREATE OR REPLACE FUNCTION public.sport_check_money(p_school_id UUID, p_ability TEXT)
RETURNS VOID LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF p_school_id IS NULL OR NOT sport_has(p_school_id, p_ability) THEN RAISE EXCEPTION 'You may not do this in Finance of this school' USING ERRCODE = '42501'; END IF;
  IF NOT sport_can_charge(p_school_id) THEN RAISE EXCEPTION 'This school does not use Sports in the app' USING ERRCODE = '42501'; END IF;
END;
$$;

-- Who may decide what about lost kit.
CREATE OR REPLACE FUNCTION public.sport_check_loss(p_school_id UUID, p_how TEXT)
RETURNS VOID LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF p_how IN ('charged', 'sent_back') OR (p_how = 'paid' AND sport_can_charge(p_school_id)) THEN PERFORM sport_check_money(p_school_id, 'finance.edit');
  ELSE PERFORM sport_check(p_school_id, CASE WHEN p_how IN ('excused', 'paid') THEN 'sports.setup' ELSE 'sports.edit' END); END IF;
END;
$$;

-- How it stands with what was lost, or came back worn out.
--   open         lost, and nobody has decided yet
--   charge_back  charged, but it was found: the charge is to be taken off
--   worn_out     came back worn out, and nothing was said about it. That needs no decision
--   the others are as in sport_kit_loans.outcome
CREATE OR REPLACE FUNCTION public.sport_loss_state(p_how TEXT, p_found DATE, p_outcome TEXT)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = public
AS $$
  SELECT CASE WHEN p_found IS NOT NULL THEN CASE WHEN p_outcome = 'charged' THEN 'charge_back' ELSE 'found' END
              WHEN p_outcome = 'sent_back' THEN 'open' WHEN p_outcome IS NOT NULL THEN p_outcome
              WHEN p_how = 'lost' THEN 'open' ELSE 'worn_out' END
$$;

-- How many the school holds, and how many of them are in the store.
CREATE OR REPLACE FUNCTION public.sport_kit_held(p_kit_id UUID)
RETURNS INT LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT COALESCE(sum(change), 0)::int FROM sport_kit_moves WHERE kit_id = p_kit_id $$;

CREATE OR REPLACE FUNCTION public.sport_kit_in(p_kit_id UUID)
RETURNS INT LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT sport_kit_held(p_kit_id) - COALESCE((SELECT sum(quantity) FROM sport_kit_loans WHERE kit_id = p_kit_id AND ended_on IS NULL), 0)::int $$;

-- Locks these kinds of kit, always in the same order, so that two people never wait for each other.
CREATE OR REPLACE FUNCTION public.sport_lock_kit(p_school_id UUID, p_kit UUID[])
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$ BEGIN PERFORM 1 FROM sport_kit WHERE school_id = p_school_id AND id = ANY (p_kit) ORDER BY id FOR UPDATE; END; $$;

-- "Rugby jersey, blue", "3 x Football", "Rugby jersey, blue (10)".
CREATE OR REPLACE FUNCTION public.sport_kit_words(p_name TEXT, p_quantity INT, p_number TEXT)
RETURNS TEXT LANGUAGE sql IMMUTABLE SET search_path = public
AS $$ SELECT CASE WHEN p_quantity > 1 THEN p_quantity || ' x ' ELSE '' END || p_name || CASE WHEN p_number IS NULL THEN '' ELSE ', number ' || p_number END $$;

-- The day of something that was done: not after today.
CREATE OR REPLACE FUNCTION public.sport_check_day(p_day DATE)
RETURNS VOID LANGUAGE plpgsql STABLE SET search_path = public
AS $$ BEGIN IF p_day IS NULL OR NOT p_day BETWEEN DATE '2000-01-01' AND sport_today() THEN RAISE EXCEPTION 'Look at the day again. It cannot be after today'; END IF; END; $$;

-- Lines of what someone has or had, by their ids. When it was lost, with what was decided. All in
-- one go: asked one by one, the page of a big school took seconds.
CREATE OR REPLACE FUNCTION public.sport_loan_rows(p_school_id UUID, p_ids UUID[])
RETURNS TABLE (id UUID, line JSONB)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT l.id, jsonb_build_object('id', l.id, 'kit_id', l.kit_id, 'kit', k.name, 'sport', p.name, 'price', k.price,
      'student_id', l.student_id, 'staff_id', l.staff_id, 'is_staff', l.is_staff, 'name', COALESCE(NULLIF(sport_name(s.first_name, s.last_name), ''), f.full_name, l.holder_name), 'adm_no', COALESCE(s.adm_no, l.holder_no),
      'level_id', s.level_id, 'stream', t.name,
      -- a learner who left, or somebody who is not on the register any more
      'at_school', CASE WHEN l.is_staff THEN f.id IS NOT NULL ELSE COALESCE(s.id IS NOT NULL AND COALESCE(s.status, 'Active') = 'Active', false) END,
      'squad_id', l.squad_id, 'squad', q.words,
      'quantity', l.quantity, 'number', l.number, 'given_on', l.given_on, 'due_on', l.due_on, 'note', l.note)
    || CASE WHEN l.ended_on IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('ended_on', l.ended_on, 'how', l.ended_how) END
    || CASE WHEN l.ended_how IS NULL OR l.ended_how = 'returned' THEN '{}'::jsonb ELSE jsonb_build_object('state', sport_loss_state(l.ended_how, l.found_on, l.outcome), 'found_on', l.found_on,
      'outcome', l.outcome, 'day', l.decided_on, 'amount', l.amount, 'reason', l.reason, 'invoice_no', i.invoice_no,
      'asked_by', (SELECT w.full_name FROM staff w WHERE w.auth_user_id = l.asked_by AND w.school_id = l.school_id LIMIT 1), 'by', (SELECT w.full_name FROM staff w WHERE w.auth_user_id = l.decided_by AND w.school_id = l.school_id LIMIT 1)) END
  FROM sport_kit_loans l JOIN sport_kit k ON k.id = l.kit_id LEFT JOIN sports p ON p.id = k.sport_id
  LEFT JOIN students s ON s.id = l.student_id LEFT JOIN streams t ON t.id = s.stream_id LEFT JOIN staff f ON f.id = l.staff_id LEFT JOIN fee_invoices i ON i.id = l.invoice_id
  LEFT JOIN (SELECT n.id, sport_squad_words(n.id) AS words FROM sport_squads n WHERE n.school_id = p_school_id OFFSET 0) q ON q.id = l.squad_id
  WHERE l.school_id = p_school_id AND l.id = ANY (p_ids)
$$;

-- The term in which the school makes invoices now.
CREATE OR REPLACE FUNCTION public.sport_fee_term(p_school_id UUID)
RETURNS TABLE (year INT, term INT) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT COALESCE(f.working_year, EXTRACT(YEAR FROM d.today)::int), COALESCE(f.current_term, LEAST(3, (EXTRACT(MONTH FROM d.today)::int + 3) / 4))
  FROM (SELECT sport_today() AS today) d LEFT JOIN fee_settings f ON f.school_id = p_school_id
$$;

-- The invoice of a learner for a term, or null.
CREATE OR REPLACE FUNCTION public.sport_invoice(p_school_id UUID, p_student_id UUID, p_year INT, p_term INT)
RETURNS UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT i.id FROM fee_invoices i WHERE i.student_id = p_student_id AND i.school_id = p_school_id AND i.year = p_year AND i.term = p_term AND i.status <> 'cancelled' LIMIT 1 $$;

-- A line more on an invoice. The one who calls it then lets the money of the learner be shared out.
CREATE OR REPLACE FUNCTION public.sport_invoice_line(p_school_id UUID, p_invoice_id UUID, p_what TEXT, p_amount NUMERIC)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_item UUID;
BEGIN
  INSERT INTO fee_invoice_items (school_id, invoice_id, votehead_id, description, amount, is_custom, created_at)
  VALUES (p_school_id, p_invoice_id, NULL, p_what, p_amount, true, clock_timestamp()) RETURNING id INTO v_item;
  UPDATE fee_invoices SET total = total + p_amount WHERE id = p_invoice_id;
  RETURN v_item;
END;
$$;

-- That line goes again. The entry in the books is reversed today, and what was paid for it goes to
-- what else the learner owes, or waits for the next invoice.
CREATE OR REPLACE FUNCTION public.sport_invoice_line_off(p_school_id UUID, p_invoice_id UUID, p_item_id UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_invoice fee_invoices;
  v_item    fee_invoice_items;
BEGIN
  SELECT * INTO v_invoice FROM fee_invoices WHERE id = p_invoice_id AND school_id = p_school_id FOR UPDATE;
  SELECT * INTO v_item FROM fee_invoice_items WHERE id = p_item_id AND invoice_id = p_invoice_id;
  IF v_item.id IS NULL OR v_invoice.status = 'cancelled' THEN RETURN; END IF;
  IF EXISTS (SELECT 1 FROM fee_payment_allocations a JOIN fee_adjustments d ON d.id = a.adjustment_id WHERE a.invoice_item_id = v_item.id AND d.status = 'active') THEN
    RAISE EXCEPTION 'A discount was given on this charge. Void the discount on % first, in Discounts and bursaries', v_invoice.invoice_no;
  END IF;
  DELETE FROM fee_invoice_items WHERE id = v_item.id; -- with it goes which money was used for it. The money stays
  UPDATE fee_invoices SET total = greatest(0, total - v_item.amount) WHERE id = v_invoice.id;
  PERFORM fee_ledger_pair(p_school_id, v_invoice.student_id, sport_today(), 'FEE_INCOME', 'AR', v_item.amount, NULL, 'invoice_item_off', v_item.id, v_invoice.invoice_no || ' · Taken off: ' || v_item.description);
  PERFORM allocate_student_payments(v_invoice.student_id);
END;
$$;

-- An invoice was cancelled, and with it what stood on it. The new invoice does not have it: lost kit
-- waits for Finance again, and so does the fee of the sport.
CREATE OR REPLACE FUNCTION public.sport_invoice_gone()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  UPDATE sport_kit_loans SET outcome = CASE WHEN found_on IS NULL THEN 'to_charge' END, amount = CASE WHEN found_on IS NULL THEN amount END, decided_on = CASE WHEN found_on IS NULL THEN decided_on END,
    invoice_id = NULL, item_id = NULL, decided_at = now(), decided_by = auth.uid(), decision_batch = NULL
  WHERE invoice_id = NEW.id AND outcome = 'charged';
  DELETE FROM sport_fee_charges WHERE invoice_id = NEW.id AND outcome = 'charged';
  RETURN NULL;
END;
$$;
DROP TRIGGER IF EXISTS sport_invoice_gone ON public.fee_invoices;
CREATE TRIGGER sport_invoice_gone AFTER UPDATE ON public.fee_invoices
  FOR EACH ROW WHEN (OLD.status <> 'cancelled' AND NEW.status = 'cancelled') EXECUTE FUNCTION public.sport_invoice_gone();

-- =====================================================================
-- 3. What the pages of Sports read
-- =====================================================================

-- Everything about kit:
--   kit     each kind: { id, name, sport_id, sport, price, place, is_active, held, out }
--   out     what someone has: sport_loan_rows(), and playing: whether they are still in a squad of its sport
--   lost    lost or worn out this year, and what is not settled of any year
--   sports, squads   to choose from. can_charge: whether Finance can put it on an invoice
CREATE OR REPLACE FUNCTION public.get_sports_kit(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM sport_check(p_school_id, 'sports.see');
  RETURN jsonb_build_object(
    'kit', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'sport_id', k.sport_id, 'sport', p.name, 'price', k.price, 'place', k.place, 'is_active', k.is_active,
              'held', COALESCE(h.n, 0), 'out', COALESCE(o.n, 0)) ORDER BY lower(p.name) NULLS LAST, lower(k.name)), '[]')
            FROM sport_kit k LEFT JOIN sports p ON p.id = k.sport_id
            LEFT JOIN (SELECT kit_id, sum(change)::int AS n FROM sport_kit_moves WHERE school_id = p_school_id GROUP BY 1) h ON h.kit_id = k.id
            LEFT JOIN (SELECT kit_id, sum(quantity)::int AS n FROM sport_kit_loans WHERE school_id = p_school_id AND ended_on IS NULL GROUP BY 1) o ON o.kit_id = k.id
            WHERE k.school_id = p_school_id),
    'out', (SELECT COALESCE(jsonb_agg(x.line || jsonb_build_object('playing', x.playing) ORDER BY lower(x.line ->> 'name'), x.line ->> 'adm_no', lower(x.line ->> 'kit'), length(x.line ->> 'number'), x.line ->> 'number', x.id), '[]')
            FROM (SELECT l.id, r.line, l.is_staff OR EXISTS (SELECT 1 FROM sport_squad_members m JOIN sport_squads q ON q.id = m.squad_id WHERE m.student_id = l.student_id AND m.left_on IS NULL AND q.is_active AND (k.sport_id IS NULL OR q.sport_id = k.sport_id)) AS playing
                  FROM sport_loan_rows(p_school_id, ARRAY(SELECT n.id FROM sport_kit_loans n WHERE n.school_id = p_school_id AND n.ended_on IS NULL)) r JOIN sport_kit_loans l ON l.id = r.id JOIN sport_kit k ON k.id = l.kit_id) x),
    'lost', (SELECT COALESCE(jsonb_agg(r.line ORDER BY r.line ->> 'ended_on' DESC, r.id), '[]')
             FROM sport_loan_rows(p_school_id, ARRAY(SELECT l.id FROM sport_kit_loans l WHERE l.school_id = p_school_id AND l.ended_how IN ('lost', 'worn_out')
               AND (l.ended_on >= date_trunc('year', sport_today())::date OR sport_loss_state(l.ended_how, l.found_on, l.outcome) IN ('open', 'to_charge', 'charge_back')))) r),
    'sports', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', id, 'name', name) ORDER BY lower(name)), '[]') FROM sports WHERE school_id = p_school_id AND is_active),
    'squads', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', q.id, 'sport_id', q.sport_id, 'name', sport_squad_words(q.id)) ORDER BY lower(sport_squad_words(q.id))), '[]') FROM sport_squads q WHERE q.school_id = p_school_id AND q.is_active),
    'can_charge', sport_can_charge(p_school_id));
END;
$$;

-- What happened to one kind of kit, the latest first: moves of the stock, and who had it. At most
-- 200 of each.
CREATE OR REPLACE FUNCTION public.get_sports_kit_past(p_school_id UUID, p_kit_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM sport_check(p_school_id, 'sports.see');
  IF NOT EXISTS (SELECT 1 FROM sport_kit WHERE id = p_kit_id AND school_id = p_school_id) THEN RETURN NULL; END IF;
  RETURN jsonb_build_object(
    'moves', (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', x.id, 'day', x.day, 'kind', x.kind, 'change', x.change, 'note', x.note, 'whose', x.holder_name, 'by', (SELECT w.full_name FROM staff w WHERE w.auth_user_id = x.created_by AND w.school_id = p_school_id LIMIT 1)) ORDER BY x.created_at DESC), '[]')
              FROM (SELECT m.*, l.holder_name FROM sport_kit_moves m LEFT JOIN sport_kit_loans l ON l.id = m.loan_id WHERE m.kit_id = p_kit_id AND m.school_id = p_school_id ORDER BY m.created_at DESC LIMIT 200) x),
    'loans', (SELECT COALESCE(jsonb_agg(r.line ORDER BY l.ended_on DESC, l.given_at DESC, l.id), '[]')
              FROM sport_loan_rows(p_school_id, ARRAY(SELECT n.id FROM sport_kit_loans n WHERE n.kit_id = p_kit_id AND n.school_id = p_school_id AND n.ended_on IS NOT NULL ORDER BY n.ended_on DESC, n.given_at DESC LIMIT 200)) r JOIN sport_kit_loans l ON l.id = r.id));
END;
$$;

-- What one learner has, and what they lost that is not settled. A coach gets that of the athletes
-- whom they coach. Null: not theirs to see.
CREATE OR REPLACE FUNCTION public.get_sports_kit_of(p_school_id UUID, p_student_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM sport_check(p_school_id, 'sports.own');
  IF NOT EXISTS (SELECT 1 FROM students WHERE id = p_student_id AND school_id = p_school_id) OR NOT (sport_has(p_school_id, 'sports.see') OR sport_sees_athlete(p_school_id, p_student_id)) THEN RETURN NULL; END IF;
  RETURN jsonb_build_object(
    'out', (SELECT COALESCE(jsonb_agg(r.line ORDER BY r.line ->> 'given_on' DESC, r.id), '[]') FROM sport_loan_rows(p_school_id, ARRAY(SELECT l.id FROM sport_kit_loans l WHERE l.student_id = p_student_id AND l.school_id = p_school_id AND l.ended_on IS NULL)) r),
    'lost', (SELECT COALESCE(jsonb_agg(r.line ORDER BY r.line ->> 'ended_on' DESC, r.id), '[]') FROM sport_loan_rows(p_school_id, ARRAY(SELECT l.id FROM sport_kit_loans l WHERE l.student_id = p_student_id AND l.school_id = p_school_id
             AND l.ended_how IN ('lost', 'worn_out') AND sport_loss_state(l.ended_how, l.found_on, l.outcome) IN ('open', 'to_charge'))) r));
END;
$$;

-- The staff, to give kit to: { id, name, job }.
CREATE OR REPLACE FUNCTION public.get_sports_kit_staff(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM sport_check(p_school_id, 'sports.edit');
  RETURN (SELECT COALESCE(jsonb_agg(jsonb_build_object('id', st.id, 'name', st.full_name, 'job', st.role) ORDER BY lower(st.full_name)), '[]') FROM staff st WHERE st.school_id = p_school_id);
END;
$$;

-- For Home and the overview.
--   out      how many pieces are out. late: whose day is over, and late_holders: how many people
--   left     learners who left the school and still have kit
--   open     losses that nobody has decided about
CREATE OR REPLACE FUNCTION public.get_sports_kit_figures(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM sport_check(p_school_id, 'sports.see');
  RETURN (
    SELECT jsonb_build_object('out', COALESCE(sum(l.quantity) FILTER (WHERE l.ended_on IS NULL), 0), 'late', COALESCE(sum(l.quantity) FILTER (WHERE l.ended_on IS NULL AND l.due_on < sport_today()), 0),
      'late_holders', count(DISTINCT COALESCE(l.student_id::text, l.staff_id::text, l.holder_name)) FILTER (WHERE l.ended_on IS NULL AND l.due_on < sport_today()),
      'left', count(DISTINCT COALESCE(l.student_id::text, l.holder_name)) FILTER (WHERE l.ended_on IS NULL AND NOT l.is_staff AND (s.id IS NULL OR COALESCE(s.status, 'Active') <> 'Active')),
      'open', count(*) FILTER (WHERE l.ended_how = 'lost' AND sport_loss_state(l.ended_how, l.found_on, l.outcome) = 'open'))
    FROM sport_kit_loans l LEFT JOIN students s ON s.id = l.student_id
    WHERE l.school_id = p_school_id AND (l.ended_on IS NULL OR l.ended_how = 'lost')
  );
END;
$$;

-- =====================================================================
-- 4. The stock
-- =====================================================================

-- A kind of kit: a new one, or its name, sport, price and place.
--   p_values  { name, sport_id, price, place, is_active, start }. start: how many there are now, for a new one
CREATE OR REPLACE FUNCTION public.save_sport_kit(p_school_id UUID, p_id UUID, p_values JSONB)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_kit    sport_kit;
  v_name   TEXT := sport_text(p_values ->> 'name');
  v_place  TEXT := sport_text(p_values ->> 'place');
  v_sport  UUID := NULLIF(p_values ->> 'sport_id', '')::uuid;
  v_price  NUMERIC := round(NULLIF(p_values ->> 'price', '')::numeric, 2);
  v_active BOOLEAN := COALESCE((p_values ->> 'is_active')::boolean, true);
  v_start  INT := COALESCE(NULLIF(p_values ->> 'start', '')::int, 0);
BEGIN
  PERFORM sport_check(p_school_id, 'sports.edit');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  SELECT * INTO v_kit FROM sport_kit WHERE id = p_id FOR UPDATE;
  IF v_kit.id IS NOT NULL AND v_kit.school_id <> p_school_id THEN RAISE EXCEPTION 'This kit was not found' USING ERRCODE = '42501'; END IF;
  IF v_name IS NULL THEN RAISE EXCEPTION 'Type what it is'; END IF;
  IF length(v_name) > 80 OR length(v_place) > 80 THEN RAISE EXCEPTION 'Keep the name and the place to 80 letters each'; END IF;
  IF v_price IS NOT NULL AND NOT v_price BETWEEN 0.01 AND 1000000 THEN RAISE EXCEPTION 'Look at the price again'; END IF;
  IF NOT v_start BETWEEN 0 AND 10000 THEN RAISE EXCEPTION 'Look at how many there are again'; END IF;
  IF v_sport IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sports WHERE id = v_sport AND school_id = p_school_id AND (is_active OR id = v_kit.sport_id)) THEN RAISE EXCEPTION 'This sport was not found. Open the page again' USING HINT = 'changed'; END IF;
  IF EXISTS (SELECT 1 FROM sport_kit WHERE school_id = p_school_id AND sport_id IS NOT DISTINCT FROM v_sport AND lower(name) = lower(v_name) AND id <> p_id) THEN
    RAISE EXCEPTION '% is in the list already', v_name;
  END IF;
  IF v_kit.id IS NOT NULL AND NOT v_active AND EXISTS (SELECT 1 FROM sport_kit_loans WHERE kit_id = p_id AND ended_on IS NULL) THEN RAISE EXCEPTION 'Someone still has % of these. Take them back first', (SELECT sum(quantity) FROM sport_kit_loans WHERE kit_id = p_id AND ended_on IS NULL); END IF;
  IF v_kit.id IS NOT NULL THEN
    UPDATE sport_kit SET name = v_name, sport_id = v_sport, price = v_price, place = v_place, is_active = v_active WHERE id = p_id;
  ELSE
    INSERT INTO sport_kit (id, school_id, sport_id, name, price, place, created_by) VALUES (p_id, p_school_id, v_sport, v_name, v_price, v_place, auth.uid());
    IF v_start > 0 THEN INSERT INTO sport_kit_moves (school_id, kit_id, day, kind, change, batch_id, created_by) VALUES (p_school_id, p_id, sport_today(), 'start', v_start, p_id, auth.uid()); END IF;
  END IF;
  RETURN p_id;
END;
$$;

-- More came in, some were thrown away, or the store was counted. It gives how many are in the store.
--   p_kind    'bought', 'donated', 'thrown', or 'counted': then p_number is how many are in the store
CREATE OR REPLACE FUNCTION public.change_sport_kit_stock(p_school_id UUID, p_id UUID, p_kit_id UUID, p_kind TEXT, p_number INT, p_day DATE, p_note TEXT)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_in   INT;
  v_note TEXT := sport_text(p_note);
BEGIN
  PERFORM sport_check(p_school_id, 'sports.edit');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  PERFORM sport_lock_kit(p_school_id, ARRAY[p_kit_id]);
  IF NOT EXISTS (SELECT 1 FROM sport_kit WHERE id = p_kit_id AND school_id = p_school_id) THEN RAISE EXCEPTION 'This kit was not found' USING ERRCODE = '42501'; END IF;
  v_in := sport_kit_in(p_kit_id);
  IF EXISTS (SELECT 1 FROM sport_kit_moves WHERE batch_id = p_id AND kit_id = p_kit_id) THEN RETURN v_in; END IF;
  IF COALESCE(p_kind, '') NOT IN ('bought', 'donated', 'thrown', 'counted') THEN RAISE EXCEPTION 'Say what happened'; END IF;
  IF p_number IS NULL OR p_number > 10000 OR p_number < 0 OR (p_number = 0 AND p_kind <> 'counted') THEN RAISE EXCEPTION 'Type how many'; END IF;
  IF length(v_note) > 200 THEN RAISE EXCEPTION 'Keep the note to 200 letters'; END IF;
  PERFORM sport_check_day(p_day);
  IF p_kind = 'thrown' AND p_number > v_in THEN RAISE EXCEPTION 'Only % in the store', CASE v_in WHEN 1 THEN '1 is' ELSE v_in || ' are' END USING HINT = 'changed'; END IF;
  INSERT INTO sport_kit_moves (school_id, kit_id, day, kind, change, note, batch_id, created_by)
  VALUES (p_school_id, p_kit_id, p_day, p_kind, CASE p_kind WHEN 'thrown' THEN -p_number WHEN 'counted' THEN p_number - v_in ELSE p_number END, v_note, p_id, auth.uid());
  RETURN sport_kit_in(p_kit_id);
END;
$$;

-- =====================================================================
-- 5. Giving out, and taking back
-- =====================================================================

-- One kind of kit goes to one person or more. All of it, or nothing.
--   p_values  { kit_id, squad_id, given_on, due_on, note }
--   p_lines   [{ student_id or staff_id, quantity, number }]
-- It gives how many pieces.
CREATE OR REPLACE FUNCTION public.give_sport_kit(p_school_id UUID, p_id UUID, p_values JSONB, p_lines JSONB)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_kit   sport_kit;
  v_lines JSONB := CASE WHEN jsonb_typeof(p_lines) = 'array' THEN p_lines ELSE '[]' END;
  v_squad UUID := NULLIF(p_values ->> 'squad_id', '')::uuid;
  v_day   DATE := NULLIF(p_values ->> 'given_on', '')::date;
  v_due   DATE := NULLIF(p_values ->> 'due_on', '')::date;
  v_note  TEXT := sport_text(p_values ->> 'note');
  v_many  INT;
  v_in    INT;
  x       RECORD;
BEGIN
  PERFORM sport_check(p_school_id, 'sports.edit');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  SELECT * INTO v_kit FROM sport_kit WHERE id = NULLIF(p_values ->> 'kit_id', '')::uuid AND school_id = p_school_id FOR UPDATE;
  IF v_kit.id IS NULL THEN RAISE EXCEPTION 'Choose the kit'; END IF;
  -- Sent twice, because the first answer never came: it is done already.
  SELECT sum(quantity) INTO v_many FROM sport_kit_loans WHERE batch_id = p_id AND school_id = p_school_id;
  IF v_many IS NOT NULL THEN RETURN v_many; END IF;

  IF NOT v_kit.is_active THEN RAISE EXCEPTION '% is not used any more', v_kit.name USING HINT = 'changed'; END IF;
  IF jsonb_array_length(v_lines) = 0 THEN RAISE EXCEPTION 'Choose who gets it'; END IF;
  IF jsonb_array_length(v_lines) > 300 THEN RAISE EXCEPTION 'That is more than 300 people. Do it in parts'; END IF;
  PERFORM sport_check_day(v_day);
  IF v_due IS NOT NULL AND NOT v_due BETWEEN v_day AND v_day + 1500 THEN RAISE EXCEPTION 'The day to bring it back is before the day it was given, or far away'; END IF;
  IF length(v_note) > 200 THEN RAISE EXCEPTION 'Keep the note to 200 letters'; END IF;
  IF v_squad IS NOT NULL AND NOT EXISTS (SELECT 1 FROM sport_squads WHERE id = v_squad AND school_id = p_school_id) THEN RAISE EXCEPTION 'This squad was not found. Open the page again' USING HINT = 'changed'; END IF;

  SELECT jsonb_agg(jsonb_build_object('student_id', l.student_id, 'staff_id', l.staff_id, 'quantity', COALESCE(l.quantity, 1), 'number', sport_text(l.number))) INTO v_lines
  FROM jsonb_to_recordset(v_lines) AS l(student_id UUID, staff_id UUID, quantity INT, number TEXT);
  IF EXISTS (SELECT 1 FROM jsonb_to_recordset(v_lines) AS g(student_id UUID, staff_id UUID, quantity INT, number TEXT) WHERE num_nonnulls(student_id, staff_id) <> 1) THEN RAISE EXCEPTION 'Choose who gets it'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_to_recordset(v_lines) AS g(student_id UUID, staff_id UUID, quantity INT, number TEXT) WHERE NOT quantity BETWEEN 1 AND 1000) THEN RAISE EXCEPTION 'Type how many each one gets'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_to_recordset(v_lines) AS g(student_id UUID, staff_id UUID, quantity INT, number TEXT) WHERE length(number) > 20) THEN RAISE EXCEPTION 'Keep each number to 20 letters'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_to_recordset(v_lines) AS g(student_id UUID, staff_id UUID, quantity INT, number TEXT) WHERE number IS NOT NULL AND quantity > 1) THEN RAISE EXCEPTION 'A piece with a number is given one at a time'; END IF;
  IF EXISTS (SELECT 1 FROM jsonb_to_recordset(v_lines) AS g(student_id UUID, staff_id UUID, quantity INT, number TEXT) LEFT JOIN students s ON s.id = g.student_id AND s.school_id = p_school_id AND COALESCE(s.status, 'Active') = 'Active' LEFT JOIN staff f ON f.id = g.staff_id AND f.school_id = p_school_id WHERE s.id IS NULL AND f.id IS NULL) THEN
    RAISE EXCEPTION 'One of them was not found. Open the page again' USING HINT = 'changed';
  END IF;
  SELECT min(number) AS number INTO x FROM jsonb_to_recordset(v_lines) AS g(student_id UUID, staff_id UUID, quantity INT, number TEXT) WHERE number IS NOT NULL GROUP BY lower(number) HAVING count(*) > 1 LIMIT 1;
  IF FOUND THEN RAISE EXCEPTION 'Number % is there twice', x.number; END IF;
  SELECT l.number, l.holder_name INTO x FROM sport_kit_loans l JOIN jsonb_to_recordset(v_lines) AS g(number TEXT) ON lower(g.number) = lower(l.number) WHERE l.kit_id = v_kit.id AND l.ended_on IS NULL ORDER BY length(l.number), l.number LIMIT 1;
  IF FOUND THEN RAISE EXCEPTION 'Number % is with % already', x.number, x.holder_name USING HINT = 'changed'; END IF;
  SELECT sum(quantity) INTO v_many FROM jsonb_to_recordset(v_lines) AS g(student_id UUID, staff_id UUID, quantity INT, number TEXT);
  v_in := sport_kit_in(v_kit.id);
  IF v_many > v_in THEN RAISE EXCEPTION '%', CASE v_in WHEN 0 THEN 'None is in the store' WHEN 1 THEN 'Only 1 is in the store' ELSE format('Only %s are in the store', v_in) END || format(', and this is %s', v_many) USING HINT = 'changed'; END IF;

  INSERT INTO sport_kit_loans (school_id, kit_id, student_id, staff_id, is_staff, holder_name, holder_no, squad_id, quantity, number, given_on, due_on, note, given_by, batch_id)
  SELECT p_school_id, v_kit.id, g.student_id, g.staff_id, g.staff_id IS NOT NULL, COALESCE(NULLIF(sport_name(s.first_name, s.last_name), ''), f.full_name), s.adm_no, v_squad, g.quantity, g.number, v_day, v_due, v_note, auth.uid(), p_id
  FROM jsonb_to_recordset(v_lines) AS g(student_id UUID, staff_id UUID, quantity INT, number TEXT) LEFT JOIN students s ON s.id = g.student_id LEFT JOIN staff f ON f.id = g.staff_id;
  RETURN v_many;
END;
$$;

-- It comes back, or some of it. All of the lines, or nothing.
--   p_lines  [{ loan_id, returned, worn_out, lost }]: how many of each. What is not said stays with them
-- It gives { returned, worn_out, lost }.
CREATE OR REPLACE FUNCTION public.take_back_sport_kit(p_school_id UUID, p_id UUID, p_day DATE, p_lines JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_lines JSONB := CASE WHEN jsonb_typeof(p_lines) = 'array' THEN p_lines ELSE '[]' END;
  v_loan  sport_kit_loans;
  v_left  INT;
  v_id    UUID;
  x       RECORD;
  y       RECORD;
BEGIN
  PERFORM sport_check(p_school_id, 'sports.edit');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  PERFORM sport_lock_kit(p_school_id, ARRAY(SELECT o.kit_id FROM sport_kit_loans o JOIN jsonb_to_recordset(v_lines) AS l(loan_id UUID) ON l.loan_id = o.id));
  IF NOT EXISTS (SELECT 1 FROM sport_kit_loans WHERE end_batch = p_id AND school_id = p_school_id) THEN
    IF jsonb_array_length(v_lines) = 0 THEN RAISE EXCEPTION 'Choose what came back'; END IF;
    IF jsonb_array_length(v_lines) > 300 THEN RAISE EXCEPTION 'That is more than 300 lines. Do it in parts'; END IF;
    IF (SELECT count(DISTINCT l.loan_id) < count(*) FROM jsonb_to_recordset(v_lines) AS l(loan_id UUID)) THEN RAISE EXCEPTION 'One of the lines is there twice'; END IF;
    PERFORM sport_check_day(p_day);
    FOR x IN SELECT l.loan_id, COALESCE(l.returned, 0) AS returned, COALESCE(l.worn_out, 0) AS worn_out, COALESCE(l.lost, 0) AS lost FROM jsonb_to_recordset(v_lines) AS l(loan_id UUID, returned INT, worn_out INT, lost INT) LOOP
      SELECT * INTO v_loan FROM sport_kit_loans WHERE id = x.loan_id AND school_id = p_school_id FOR UPDATE;
      IF v_loan.id IS NULL THEN RAISE EXCEPTION 'One of the lines was not found. Open the page again' USING HINT = 'changed'; END IF;
      IF v_loan.ended_on IS NOT NULL THEN RAISE EXCEPTION 'What % had was taken back in the meantime', v_loan.holder_name USING HINT = 'changed'; END IF;
      IF LEAST(x.returned, x.worn_out, x.lost) < 0 OR x.returned + x.worn_out + x.lost = 0 THEN RAISE EXCEPTION 'Say how many came back from %', v_loan.holder_name; END IF;
      IF x.returned + x.worn_out + x.lost > v_loan.quantity THEN RAISE EXCEPTION '% has only %', v_loan.holder_name, v_loan.quantity USING HINT = 'changed'; END IF;
      IF p_day < v_loan.given_on THEN RAISE EXCEPTION '% got it on %, after that day', v_loan.holder_name, to_char(v_loan.given_on, 'FMDD FMMonth YYYY'); END IF;
      v_left := v_loan.quantity;
      FOR y IN SELECT * FROM (VALUES (1, 'returned', x.returned), (2, 'worn_out', x.worn_out), (3, 'lost', x.lost)) AS w(place, how, n) WHERE n > 0 ORDER BY place LOOP
        IF y.n = v_left THEN -- the rest of it: the line itself ends
          UPDATE sport_kit_loans SET quantity = y.n, ended_on = p_day, ended_how = y.how, ended_by = auth.uid(), end_batch = p_id WHERE id = v_loan.id;
          v_id := v_loan.id;
        ELSE
          INSERT INTO sport_kit_loans (school_id, kit_id, student_id, staff_id, is_staff, holder_name, holder_no, squad_id, quantity, given_on, due_on, note, given_at, given_by, batch_id, ended_on, ended_how, ended_by, end_batch)
          VALUES (p_school_id, v_loan.kit_id, v_loan.student_id, v_loan.staff_id, v_loan.is_staff, v_loan.holder_name, v_loan.holder_no, v_loan.squad_id, y.n, v_loan.given_on, v_loan.due_on, v_loan.note, v_loan.given_at, v_loan.given_by, v_loan.batch_id, p_day, y.how, auth.uid(), p_id)
          RETURNING id INTO v_id;
          UPDATE sport_kit_loans SET quantity = quantity - y.n WHERE id = v_loan.id;
        END IF;
        v_left := v_left - y.n;
        IF y.how <> 'returned' THEN
          INSERT INTO sport_kit_moves (school_id, kit_id, day, kind, change, loan_id, batch_id, created_by) VALUES (p_school_id, v_loan.kit_id, p_day, y.how, -y.n, v_id, p_id, auth.uid());
        END IF;
      END LOOP;
    END LOOP;
  END IF;
  RETURN (SELECT jsonb_build_object('returned', COALESCE(sum(quantity) FILTER (WHERE ended_how = 'returned'), 0), 'worn_out', COALESCE(sum(quantity) FILTER (WHERE ended_how = 'worn_out'), 0), 'lost', COALESCE(sum(quantity) FILTER (WHERE ended_how = 'lost'), 0))
          FROM sport_kit_loans WHERE end_batch = p_id AND school_id = p_school_id);
END;
$$;

-- It did not come back after all: they have it again. Only while nothing else was done with it.
CREATE OR REPLACE FUNCTION public.reopen_sport_kit(p_school_id UUID, p_loan_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_loan sport_kit_loans;
  v_with TEXT;
BEGIN
  PERFORM sport_check(p_school_id, 'sports.edit');
  PERFORM sport_lock_kit(p_school_id, ARRAY(SELECT kit_id FROM sport_kit_loans WHERE id = p_loan_id));
  SELECT * INTO v_loan FROM sport_kit_loans WHERE id = p_loan_id AND school_id = p_school_id FOR UPDATE;
  IF v_loan.id IS NULL THEN RAISE EXCEPTION 'This was not found. Open the page again' USING HINT = 'changed'; END IF;
  IF v_loan.ended_on IS NULL THEN RETURN; END IF; -- done already
  IF v_loan.found_on IS NOT NULL OR COALESCE(v_loan.outcome, 'sent_back') <> 'sent_back' THEN RAISE EXCEPTION 'Something was decided about it since then. Undo that first' USING HINT = 'changed'; END IF;
  IF v_loan.ended_how = 'returned' AND sport_kit_in(v_loan.kit_id) < v_loan.quantity THEN RAISE EXCEPTION 'It was given to someone else since then, so this cannot be undone'; END IF;
  SELECT holder_name INTO v_with FROM sport_kit_loans WHERE kit_id = v_loan.kit_id AND ended_on IS NULL AND lower(number) = lower(v_loan.number);
  IF FOUND THEN RAISE EXCEPTION 'Number % is with % now, so this cannot be undone', v_loan.number, v_with; END IF;
  DELETE FROM sport_kit_moves WHERE loan_id = v_loan.id;
  UPDATE sport_kit_loans SET ended_on = NULL, ended_how = NULL, ended_by = NULL, end_batch = NULL, outcome = NULL, amount = NULL, reason = NULL, asked_by = NULL, decided_on = NULL, decided_by = NULL, decided_at = NULL, decision_batch = NULL WHERE id = v_loan.id;
END;
$$;

-- =====================================================================
-- 6. Deciding about what was lost
-- =====================================================================

-- What happens about these losses. All of them, or none.
--   p_how    'found', 'replaced', 'to_charge', 'sent_back', 'paid' or 'excused'
--   p_lines  [{ loan_id, amount }]. amount: for to_charge and paid, for all of the line
--   p_note   why nobody pays or it is sent back, or how it was paid
CREATE OR REPLACE FUNCTION public.settle_sport_kit(p_school_id UUID, p_id UUID, p_how TEXT, p_lines JSONB, p_day DATE, p_note TEXT)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_lines JSONB := CASE WHEN jsonb_typeof(p_lines) = 'array' THEN p_lines ELSE '[]' END;
  v_note  TEXT := sport_text(p_note);
  v_many  INT;
  x       RECORD;
BEGIN
  IF COALESCE(p_how, '') NOT IN ('found', 'replaced', 'to_charge', 'sent_back', 'paid', 'excused') THEN RAISE EXCEPTION 'Choose what happens about it'; END IF;
  PERFORM sport_check_loss(p_school_id, p_how);
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  PERFORM sport_lock_kit(p_school_id, ARRAY(SELECT o.kit_id FROM sport_kit_loans o JOIN jsonb_to_recordset(v_lines) AS l(loan_id UUID) ON l.loan_id = o.id));
  PERFORM 1 FROM sport_kit_loans WHERE school_id = p_school_id AND id IN (SELECT l.loan_id FROM jsonb_to_recordset(v_lines) AS l(loan_id UUID)) ORDER BY id FOR UPDATE;
  SELECT count(*) INTO v_many FROM sport_kit_loans WHERE decision_batch = p_id AND school_id = p_school_id;
  IF v_many > 0 THEN RETURN v_many; END IF;

  IF jsonb_array_length(v_lines) = 0 THEN RAISE EXCEPTION 'Choose at least one line'; END IF;
  IF jsonb_array_length(v_lines) > 300 THEN RAISE EXCEPTION 'That is more than 300 lines. Do it in parts'; END IF;
  IF (SELECT count(DISTINCT l.loan_id) < count(*) FROM jsonb_to_recordset(v_lines) AS l(loan_id UUID)) THEN RAISE EXCEPTION 'One of the lines is there twice'; END IF;
  PERFORM sport_check_day(p_day);
  IF length(v_note) > 200 THEN RAISE EXCEPTION 'Keep it to 200 letters'; END IF;
  IF p_how = 'to_charge' AND NOT sport_can_charge(p_school_id) THEN RAISE EXCEPTION 'This school does not use Finance in the app, so nobody could charge it'; END IF;
  IF p_how IN ('sent_back', 'excused') AND v_note IS NULL THEN RAISE EXCEPTION 'Say why'; END IF;
  IF p_how = 'paid' AND v_note IS NULL THEN RAISE EXCEPTION 'Say how it was paid, such as the number of the receipt'; END IF;
  IF p_how IN ('to_charge', 'paid') AND EXISTS (SELECT 1 FROM jsonb_to_recordset(v_lines) AS l(amount NUMERIC) WHERE NOT COALESCE(round(l.amount, 2) BETWEEN 0.01 AND 1000000, false)) THEN RAISE EXCEPTION 'Every line needs an amount'; END IF;

  SELECT o.id, o.ended_on, o.student_id, o.is_staff, o.holder_name INTO x
  FROM jsonb_to_recordset(v_lines) AS l(loan_id UUID) LEFT JOIN sport_kit_loans o ON o.id = l.loan_id AND o.school_id = p_school_id
  WHERE o.id IS NULL OR o.ended_on IS NULL OR o.ended_how = 'returned' OR o.ended_on > p_day OR (p_how = 'to_charge' AND o.student_id IS NULL)
     OR NOT CASE p_how WHEN 'found' THEN o.ended_how = 'lost' AND o.found_on IS NULL WHEN 'sent_back' THEN sport_loss_state(o.ended_how, o.found_on, o.outcome) = 'to_charge'
                       ELSE sport_loss_state(o.ended_how, o.found_on, o.outcome) IN ('open', 'worn_out', 'to_charge') END
  LIMIT 1;
  IF FOUND THEN
    RAISE EXCEPTION '%', CASE WHEN x.id IS NULL THEN 'One of the lines was not found. Open the page again'
      WHEN x.ended_on > p_day THEN format('What %s had was lost on %s, after that day. Choose a later one', x.holder_name, to_char(x.ended_on, 'FMDD FMMonth YYYY'))
      WHEN p_how = 'to_charge' AND x.is_staff THEN format('%s is no learner and has no invoice, so this cannot be charged', x.holder_name)
      WHEN p_how = 'to_charge' AND x.student_id IS NULL THEN format('%s is no longer on the register, so this cannot be charged', x.holder_name)
      ELSE format('Something was decided about what %s lost in the meantime', x.holder_name) END
      USING HINT = CASE WHEN x.ended_on > p_day OR (p_how = 'to_charge' AND x.student_id IS NULL) THEN '' ELSE 'changed' END;
  END IF;

  IF p_how IN ('found', 'replaced') THEN
    INSERT INTO sport_kit_moves (school_id, kit_id, day, kind, change, note, loan_id, batch_id, created_by)
    SELECT p_school_id, o.kit_id, p_day, p_how, o.quantity, v_note, o.id, p_id, auth.uid() FROM sport_kit_loans o JOIN jsonb_to_recordset(v_lines) AS l(loan_id UUID) ON l.loan_id = o.id;
  END IF;
  IF p_how = 'found' THEN
    -- Nobody has to charge it any more. What was charged stays, until Finance takes it off.
    UPDATE sport_kit_loans o SET outcome = NULL, amount = NULL, reason = NULL, asked_by = NULL, decided_on = NULL, decided_by = NULL, decided_at = NULL
    FROM jsonb_to_recordset(v_lines) AS l(loan_id UUID) WHERE l.loan_id = o.id AND o.outcome IN ('to_charge', 'sent_back');
    UPDATE sport_kit_loans o SET found_on = p_day, decision_batch = p_id FROM jsonb_to_recordset(v_lines) AS l(loan_id UUID) WHERE l.loan_id = o.id;
  ELSE
    UPDATE sport_kit_loans o SET outcome = p_how, decided_on = p_day, amount = CASE p_how WHEN 'to_charge' THEN round(l.amount, 2) WHEN 'paid' THEN round(l.amount, 2) WHEN 'sent_back' THEN o.amount END, reason = v_note,
      asked_by = CASE p_how WHEN 'to_charge' THEN auth.uid() ELSE o.asked_by END, decided_by = auth.uid(), decided_at = now(), decision_batch = p_id
    FROM jsonb_to_recordset(v_lines) AS l(loan_id UUID, amount NUMERIC) WHERE l.loan_id = o.id;
  END IF;
  RETURN jsonb_array_length(v_lines);
END;
$$;

-- It was not found, replaced, paid for, excused or handed to Finance after all. It gives how it
-- stands now, as in sport_loss_state().
CREATE OR REPLACE FUNCTION public.undo_sport_kit(p_school_id UUID, p_loan_id UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_loan  sport_kit_loans;
  v_state TEXT;
BEGIN
  PERFORM sport_lock_kit(p_school_id, ARRAY(SELECT kit_id FROM sport_kit_loans WHERE id = p_loan_id));
  SELECT * INTO v_loan FROM sport_kit_loans WHERE id = p_loan_id AND school_id = p_school_id FOR UPDATE;
  v_state := CASE WHEN v_loan.ended_how IN ('lost', 'worn_out') THEN sport_loss_state(v_loan.ended_how, v_loan.found_on, v_loan.outcome) END;
  PERFORM sport_check_loss(p_school_id, CASE WHEN v_state IN ('excused', 'paid') THEN v_state ELSE 'found' END);
  IF v_state IS NULL THEN RAISE EXCEPTION 'This was not found. Open the page again' USING HINT = 'changed'; END IF;
  IF v_state = 'charged' THEN RAISE EXCEPTION 'This is on an invoice. Only Finance can take it off' USING HINT = 'changed'; END IF;
  IF v_state IN ('found', 'charge_back', 'replaced') THEN
    IF sport_kit_in(v_loan.kit_id) < v_loan.quantity THEN RAISE EXCEPTION 'It was given to someone since then, so this cannot be undone'; END IF;
    DELETE FROM sport_kit_moves WHERE loan_id = v_loan.id AND kind = CASE v_state WHEN 'replaced' THEN 'replaced' ELSE 'found' END;
  END IF;
  IF v_state IN ('found', 'charge_back') THEN
    UPDATE sport_kit_loans SET found_on = NULL, decision_batch = NULL WHERE id = v_loan.id;
  ELSIF v_loan.outcome IS NOT NULL THEN
    UPDATE sport_kit_loans SET outcome = NULL, amount = NULL, reason = NULL, asked_by = NULL, decided_on = NULL, decided_by = NULL, decided_at = NULL, decision_batch = NULL WHERE id = v_loan.id;
  END IF;
  RETURN (SELECT sport_loss_state(ended_how, found_on, outcome) FROM sport_kit_loans WHERE id = v_loan.id);
END;
$$;

-- =====================================================================
-- 7. Finance: lost kit
-- =====================================================================

-- What Sports asks to be charged, what was charged this year, and what was found after that.
--   { year, term, rows }. Each row: sport_loan_rows(), and invoice: that of the learner for this term
CREATE OR REPLACE FUNCTION public.get_sports_charges(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_term RECORD;
BEGIN
  PERFORM sport_check_money(p_school_id, 'finance.see');
  SELECT * INTO v_term FROM sport_fee_term(p_school_id);
  RETURN jsonb_build_object('year', v_term.year, 'term', v_term.term, 'rows', (
    SELECT COALESCE(jsonb_agg(r.line || jsonb_build_object('invoice', (SELECT jsonb_build_object('id', i.id, 'invoice_no', i.invoice_no) FROM fee_invoices i WHERE l.outcome = 'to_charge' AND i.id = sport_invoice(p_school_id, l.student_id, v_term.year, v_term.term)))
      ORDER BY l.decided_on DESC, lower(l.holder_name), l.id), '[]')
    FROM sport_loan_rows(p_school_id, ARRAY(SELECT n.id FROM sport_kit_loans n
      WHERE n.school_id = p_school_id AND n.outcome IN ('to_charge', 'charged') AND (n.outcome = 'to_charge' OR n.found_on IS NOT NULL OR n.decided_on >= date_trunc('year', sport_today())::date))) r JOIN sport_kit_loans l ON l.id = r.id));
END;
$$;

-- Each loss becomes a line on the invoice of this term of its learner. All of them, or none.
--   p_lines  [{ loan_id, amount }]
CREATE OR REPLACE FUNCTION public.charge_sport_kit(p_school_id UUID, p_id UUID, p_lines JSONB)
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
  PERFORM sport_check_money(p_school_id, 'finance.edit');
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  PERFORM 1 FROM sport_kit_loans WHERE school_id = p_school_id AND id IN (SELECT l.loan_id FROM jsonb_to_recordset(v_lines) AS l(loan_id UUID)) ORDER BY id FOR UPDATE;
  SELECT count(*) INTO v_many FROM sport_kit_loans WHERE decision_batch = p_id AND school_id = p_school_id;
  IF v_many = 0 THEN
    IF jsonb_array_length(v_lines) = 0 THEN RAISE EXCEPTION 'Choose at least one line'; END IF;
    IF jsonb_array_length(v_lines) > 200 THEN RAISE EXCEPTION 'That is more than 200 lines. Charge them in parts'; END IF;
    IF (SELECT count(DISTINCT l.loan_id) < count(*) FROM jsonb_to_recordset(v_lines) AS l(loan_id UUID)) THEN RAISE EXCEPTION 'One of the lines is there twice'; END IF;
    IF EXISTS (SELECT 1 FROM jsonb_to_recordset(v_lines) AS l(amount NUMERIC) WHERE NOT COALESCE(round(l.amount, 2) BETWEEN 0.01 AND 1000000, false)) THEN RAISE EXCEPTION 'Every line needs an amount'; END IF;
    SELECT * INTO v_term FROM sport_fee_term(p_school_id);
    PERFORM 1 FROM fee_invoices i WHERE i.school_id = p_school_id AND i.year = v_term.year AND i.term = v_term.term AND i.status <> 'cancelled'
      AND i.student_id IN (SELECT o.student_id FROM sport_kit_loans o JOIN jsonb_to_recordset(v_lines) AS l(loan_id UUID) ON l.loan_id = o.id) ORDER BY i.id FOR UPDATE;
    SELECT o.id, o.holder_name, sport_loss_state(o.ended_how, o.found_on, o.outcome) AS state INTO x
    FROM jsonb_to_recordset(v_lines) AS l(loan_id UUID) LEFT JOIN sport_kit_loans o ON o.id = l.loan_id AND o.school_id = p_school_id
    WHERE o.outcome IS DISTINCT FROM 'to_charge' OR sport_invoice(p_school_id, o.student_id, v_term.year, v_term.term) IS NULL
    ORDER BY (o.outcome IS DISTINCT FROM 'to_charge') DESC, o.holder_name LIMIT 1;
    IF FOUND THEN
      RAISE EXCEPTION '%', CASE WHEN x.id IS NULL THEN 'One of the lines was not found. Open the page again'
        WHEN x.state <> 'to_charge' THEN format('Something was decided about what %s lost in the meantime', x.holder_name)
        ELSE format('%s has no invoice for Term %s of %s. Make it first', x.holder_name, v_term.term, v_term.year) END USING HINT = 'changed';
    END IF;
    FOR x IN
      SELECT o.id, o.student_id, sport_invoice(p_school_id, o.student_id, v_term.year, v_term.term) AS invoice_id, round(l.amount, 2) AS amount,
        CASE o.ended_how WHEN 'lost' THEN 'Lost' ELSE 'Damaged' END || ' sports kit: ' || sport_kit_words(k.name, o.quantity, o.number) AS what
      FROM jsonb_to_recordset(v_lines) AS l(loan_id UUID, amount NUMERIC) JOIN sport_kit_loans o ON o.id = l.loan_id JOIN sport_kit k ON k.id = o.kit_id ORDER BY 3, k.name, o.id
    LOOP
      v_item := sport_invoice_line(p_school_id, x.invoice_id, x.what, x.amount);
      UPDATE sport_kit_loans SET outcome = 'charged', decided_on = sport_today(), amount = x.amount, invoice_id = x.invoice_id, item_id = v_item, decided_by = auth.uid(), decided_at = now(), decision_batch = p_id WHERE id = x.id;
    END LOOP;
    -- Money that was waiting is used for it, and an invoice that was paid is not any more.
    PERFORM allocate_student_payments(s.student_id) FROM (SELECT DISTINCT o.student_id FROM sport_kit_loans o JOIN jsonb_to_recordset(v_lines) AS l(loan_id UUID) ON l.loan_id = o.id) s;
    v_many := jsonb_array_length(v_lines);
  END IF;
  RETURN jsonb_build_object('done', v_many, 'invoices', (SELECT count(DISTINCT invoice_id) FROM sport_kit_loans WHERE decision_batch = p_id AND school_id = p_school_id));
END;
$$;

-- The charge goes: it was found, or should not have been charged. When someone has done it already,
-- nothing happens. It gives how it stands now.
CREATE OR REPLACE FUNCTION public.take_off_sport_kit_charge(p_school_id UUID, p_loan_id UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_loan sport_kit_loans;
BEGIN
  PERFORM sport_check_money(p_school_id, 'finance.edit');
  SELECT * INTO v_loan FROM sport_kit_loans WHERE id = p_loan_id AND school_id = p_school_id FOR UPDATE;
  IF v_loan.id IS NULL THEN RAISE EXCEPTION 'This was not found. Open the page again' USING HINT = 'changed'; END IF;
  IF v_loan.outcome = 'charged' THEN
    PERFORM sport_invoice_line_off(p_school_id, v_loan.invoice_id, v_loan.item_id);
    UPDATE sport_kit_loans SET outcome = CASE WHEN found_on IS NULL THEN 'to_charge' END, amount = CASE WHEN found_on IS NULL THEN amount END, decided_on = CASE WHEN found_on IS NULL THEN sport_today() END,
      invoice_id = NULL, item_id = NULL, decided_by = auth.uid(), decided_at = now(), decision_batch = NULL WHERE id = v_loan.id;
  END IF;
  RETURN (SELECT sport_loss_state(ended_how, found_on, outcome) FROM sport_kit_loans WHERE id = p_loan_id);
END;
$$;

-- =====================================================================
-- 8. Finance: the fee of a sport for a term
-- =====================================================================

-- { year, term, now: { year, term }, sports: [{ id, name, amount, athletes }] }. Every sport that has
-- someone in a squad, or was charged in that term. p_year, p_term: none is the term of the invoices now.
--   athletes  { student_id, name, adm_no, level_id, stream, squads, invoice, scholarship: who gives it,
--             outcome, amount, reason, day, by, invoice_no }. squads '' : in none of them any more
CREATE OR REPLACE FUNCTION public.get_sports_fees(p_school_id UUID, p_year INT DEFAULT NULL, p_term INT DEFAULT NULL)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now  RECORD;
  v_year INT;
  v_term INT;
BEGIN
  PERFORM sport_check_money(p_school_id, 'finance.see');
  SELECT * INTO v_now FROM sport_fee_term(p_school_id);
  v_year := COALESCE(p_year, v_now.year);
  v_term := COALESCE(p_term, v_now.term);
  PERFORM sport_check_term(v_year, v_term);
  RETURN jsonb_build_object('year', v_year, 'term', v_term, 'now', jsonb_build_object('year', v_now.year, 'term', v_now.term), 'sports', (
    WITH playing AS MATERIALIZED (
      SELECT q.sport_id, m.student_id, string_agg(q.name || CASE q.gender WHEN 'mixed' THEN '' ELSE ' ' || q.gender END, ', ' ORDER BY lower(q.name)) AS squads
      FROM sport_squad_members m JOIN sport_squads q ON q.id = m.squad_id WHERE m.school_id = p_school_id AND m.left_on IS NULL AND q.is_active GROUP BY 1, 2
    ), charged AS MATERIALIZED (
      SELECT * FROM sport_fee_charges WHERE school_id = p_school_id AND year = v_year AND term = v_term
    ), people AS MATERIALIZED (
      SELECT COALESCE(p.sport_id, c.sport_id) AS sport_id, jsonb_agg(jsonb_build_object('student_id', s.id, 'name', sport_name(s.first_name, s.last_name), 'adm_no', s.adm_no, 'level_id', s.level_id, 'stream', t.name, 'squads', COALESCE(p.squads, ''),
          'invoice', i.invoice_no, 'scholarship', (SELECT h.given_by FROM sport_scholarships h WHERE h.student_id = s.id AND h.withdrawn_at IS NULL AND h.from_day <= sport_today() AND (h.until_day IS NULL OR h.until_day >= sport_today()) AND (h.sport_id IS NULL OR h.sport_id = COALESCE(p.sport_id, c.sport_id)) ORDER BY h.from_day DESC LIMIT 1),
          'outcome', c.outcome, 'amount', c.amount, 'reason', c.reason, 'day', c.day, 'by', (SELECT w.full_name FROM staff w WHERE w.auth_user_id = c.set_by AND w.school_id = p_school_id LIMIT 1), 'invoice_no', (SELECT n.invoice_no FROM fee_invoices n WHERE n.id = c.invoice_id))
        ORDER BY lower(sport_name(s.first_name, s.last_name)), s.adm_no) AS athletes
      FROM playing p FULL JOIN charged c ON c.sport_id = p.sport_id AND c.student_id = p.student_id
      JOIN students s ON s.id = COALESCE(p.student_id, c.student_id) AND s.school_id = p_school_id LEFT JOIN streams t ON t.id = s.stream_id
      LEFT JOIN fee_invoices i ON i.id = sport_invoice(p_school_id, s.id, v_year, v_term)
      WHERE c.id IS NOT NULL OR COALESCE(s.status, 'Active') = 'Active'
      GROUP BY 1
    )
    SELECT COALESCE(jsonb_agg(jsonb_build_object('id', x.id, 'name', x.name, 'amount', f.amount, 'athletes', COALESCE(o.athletes, '[]')) ORDER BY lower(x.name)), '[]')
    FROM sports x LEFT JOIN people o ON o.sport_id = x.id LEFT JOIN sport_fees f ON f.sport_id = x.id AND f.year = v_year AND f.term = v_term
    WHERE x.school_id = p_school_id AND (o.sport_id IS NOT NULL OR f.id IS NOT NULL)
  ));
END;
$$;

-- What a sport costs for a term. Null: nothing. What was charged already stays as it is.
CREATE OR REPLACE FUNCTION public.save_sport_fee(p_school_id UUID, p_sport_id UUID, p_year INT, p_term INT, p_amount NUMERIC)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM sport_check_money(p_school_id, 'finance.edit');
  PERFORM sport_check_term(p_year, p_term);
  IF NOT EXISTS (SELECT 1 FROM sports WHERE id = p_sport_id AND school_id = p_school_id) THEN RAISE EXCEPTION 'This sport was not found' USING ERRCODE = '42501'; END IF;
  IF p_amount IS NULL THEN DELETE FROM sport_fees WHERE sport_id = p_sport_id AND year = p_year AND term = p_term; RETURN; END IF;
  IF NOT round(p_amount, 2) BETWEEN 0.01 AND 1000000 THEN RAISE EXCEPTION 'Look at the amount again'; END IF;
  INSERT INTO sport_fees (school_id, sport_id, year, term, amount, set_by) VALUES (p_school_id, p_sport_id, p_year, p_term, round(p_amount, 2), auth.uid())
  ON CONFLICT (sport_id, year, term) DO UPDATE SET amount = EXCLUDED.amount, set_at = now(), set_by = EXCLUDED.set_by WHERE sport_fees.amount <> EXCLUDED.amount;
END;
$$;

-- The fee goes on the invoice of that term of each of these learners. All of them, or none.
--   p_amount  the fee that was on the screen. When it was changed in the meantime, nothing is charged
CREATE OR REPLACE FUNCTION public.charge_sport_fee(p_school_id UUID, p_id UUID, p_sport_id UUID, p_year INT, p_term INT, p_amount NUMERIC, p_student_ids UUID[])
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ids   UUID[] := ARRAY(SELECT DISTINCT x FROM unnest(p_student_ids) AS x WHERE x IS NOT NULL);
  v_sport TEXT;
  v_fee   NUMERIC;
  v_many  INT;
  v_item  UUID;
  x       RECORD;
BEGIN
  PERFORM sport_check_money(p_school_id, 'finance.edit');
  PERFORM sport_check_term(p_year, p_term);
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  SELECT name INTO v_sport FROM sports WHERE id = p_sport_id AND school_id = p_school_id;
  IF v_sport IS NULL THEN RAISE EXCEPTION 'This sport was not found' USING ERRCODE = '42501'; END IF;
  -- One at a time for a sport and a term.
  SELECT amount INTO v_fee FROM sport_fees WHERE sport_id = p_sport_id AND year = p_year AND term = p_term FOR UPDATE;
  SELECT count(*) INTO v_many FROM sport_fee_charges WHERE batch_id = p_id AND school_id = p_school_id;
  IF v_many > 0 THEN RETURN v_many; END IF;
  IF v_fee IS NULL OR v_fee IS DISTINCT FROM round(p_amount, 2) THEN RAISE EXCEPTION 'The fee was changed in the meantime. Look at it again' USING HINT = 'changed'; END IF;
  IF cardinality(v_ids) = 0 THEN RAISE EXCEPTION 'Choose at least one learner'; END IF;
  IF cardinality(v_ids) > 300 THEN RAISE EXCEPTION 'That is more than 300 learners. Charge them in parts'; END IF;
  PERFORM 1 FROM fee_invoices i WHERE i.school_id = p_school_id AND i.student_id = ANY (v_ids) AND i.year = p_year AND i.term = p_term AND i.status <> 'cancelled' ORDER BY i.id FOR UPDATE;
  SELECT s.id, sport_name(s.first_name, s.last_name) AS name, c.outcome, sport_invoice(p_school_id, s.id, p_year, p_term) AS invoice_id,
    EXISTS (SELECT 1 FROM sport_squad_members m JOIN sport_squads q ON q.id = m.squad_id WHERE m.student_id = s.id AND m.left_on IS NULL AND q.is_active AND q.sport_id = p_sport_id) AS playing INTO x
  FROM unnest(v_ids) AS w(id) LEFT JOIN students s ON s.id = w.id AND s.school_id = p_school_id LEFT JOIN sport_fee_charges c ON c.sport_id = p_sport_id AND c.student_id = s.id AND c.year = p_year AND c.term = p_term
  WHERE s.id IS NULL OR c.id IS NOT NULL OR sport_invoice(p_school_id, s.id, p_year, p_term) IS NULL
     OR NOT EXISTS (SELECT 1 FROM sport_squad_members m JOIN sport_squads q ON q.id = m.squad_id WHERE m.student_id = s.id AND m.left_on IS NULL AND q.is_active AND q.sport_id = p_sport_id)
  ORDER BY s.id NULLS FIRST LIMIT 1;
  IF FOUND THEN
    RAISE EXCEPTION '%', CASE WHEN x.id IS NULL THEN 'One of the learners was not found. Open the page again' WHEN x.outcome = 'charged' THEN format('%s was charged in the meantime', x.name)
      WHEN x.outcome = 'excused' THEN format('%s does not pay this fee', x.name) WHEN NOT x.playing THEN format('%s is no longer in a squad of %s', x.name, v_sport)
      ELSE format('%s has no invoice for Term %s of %s. Make it first', x.name, p_term, p_year) END USING HINT = 'changed';
  END IF;
  FOR x IN SELECT w.id, sport_invoice(p_school_id, w.id, p_year, p_term) AS invoice_id FROM unnest(v_ids) AS w(id) ORDER BY 2 LOOP
    v_item := sport_invoice_line(p_school_id, x.invoice_id, 'Sport fee: ' || v_sport, v_fee);
    INSERT INTO sport_fee_charges (school_id, sport_id, student_id, year, term, outcome, amount, invoice_id, item_id, day, set_by, batch_id)
    VALUES (p_school_id, p_sport_id, x.id, p_year, p_term, 'charged', v_fee, x.invoice_id, v_item, sport_today(), auth.uid(), p_id);
  END LOOP;
  PERFORM allocate_student_payments(w.id) FROM unnest(v_ids) AS w(id);
  RETURN cardinality(v_ids);
END;
$$;

-- These learners do not pay it, for a reason. Who does not pay already keeps the first reason.
CREATE OR REPLACE FUNCTION public.excuse_sport_fee(p_school_id UUID, p_id UUID, p_sport_id UUID, p_year INT, p_term INT, p_student_ids UUID[], p_reason TEXT)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ids    UUID[] := ARRAY(SELECT DISTINCT x FROM unnest(p_student_ids) AS x WHERE x IS NOT NULL);
  v_reason TEXT := sport_text(p_reason);
  v_name   TEXT;
BEGIN
  PERFORM sport_check_money(p_school_id, 'finance.edit');
  PERFORM sport_check_term(p_year, p_term);
  IF p_id IS NULL THEN RAISE EXCEPTION 'This needs an id'; END IF;
  IF NOT EXISTS (SELECT 1 FROM sports WHERE id = p_sport_id AND school_id = p_school_id) THEN RAISE EXCEPTION 'This sport was not found' USING ERRCODE = '42501'; END IF;
  IF v_reason IS NULL THEN RAISE EXCEPTION 'Say why they do not pay'; END IF;
  IF length(v_reason) > 200 THEN RAISE EXCEPTION 'Keep it to 200 letters'; END IF;
  IF cardinality(v_ids) = 0 THEN RAISE EXCEPTION 'Choose at least one learner'; END IF;
  IF cardinality(v_ids) > 300 THEN RAISE EXCEPTION 'That is more than 300 learners. Do it in parts'; END IF;
  IF (SELECT count(*) FROM students WHERE id = ANY (v_ids) AND school_id = p_school_id) <> cardinality(v_ids) THEN RAISE EXCEPTION 'One of the learners was not found. Open the page again' USING HINT = 'changed'; END IF;
  PERFORM 1 FROM sport_fees WHERE sport_id = p_sport_id AND year = p_year AND term = p_term FOR UPDATE; -- never while someone charges it
  INSERT INTO sport_fee_charges (school_id, sport_id, student_id, year, term, outcome, reason, day, set_by, batch_id)
  SELECT p_school_id, p_sport_id, x, p_year, p_term, 'excused', v_reason, sport_today(), auth.uid(), p_id FROM unnest(v_ids) AS x
  ON CONFLICT (sport_id, student_id, year, term) DO NOTHING;
  SELECT sport_name(s.first_name, s.last_name) INTO v_name FROM sport_fee_charges c JOIN students s ON s.id = c.student_id
  WHERE c.sport_id = p_sport_id AND c.year = p_year AND c.term = p_term AND c.student_id = ANY (v_ids) AND c.outcome = 'charged' LIMIT 1;
  IF FOUND THEN RAISE EXCEPTION '% was charged in the meantime', v_name USING HINT = 'changed'; END IF;
  RETURN cardinality(v_ids);
END;
$$;

-- The fee is taken off again, or they pay it after all.
CREATE OR REPLACE FUNCTION public.take_off_sport_fee(p_school_id UUID, p_sport_id UUID, p_year INT, p_term INT, p_student_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_charge sport_fee_charges;
BEGIN
  PERFORM sport_check_money(p_school_id, 'finance.edit');
  SELECT * INTO v_charge FROM sport_fee_charges WHERE school_id = p_school_id AND sport_id = p_sport_id AND year = p_year AND term = p_term AND student_id = p_student_id FOR UPDATE;
  IF v_charge.id IS NULL THEN RETURN; END IF; -- done already
  IF v_charge.outcome = 'charged' THEN PERFORM sport_invoice_line_off(p_school_id, v_charge.invoice_id, v_charge.item_id); END IF;
  DELETE FROM sport_fee_charges WHERE id = v_charge.id;
END;
$$;

-- For Home, for who works in Finance.
--   to_charge, amount  lost kit that waits, and what it comes to. back: found after it was charged
--   fees               athletes of a sport with a fee for this term who were not charged it, and have an invoice
CREATE OR REPLACE FUNCTION public.get_sports_charge_figures(p_school_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_term RECORD;
BEGIN
  PERFORM sport_check_money(p_school_id, 'finance.see');
  SELECT * INTO v_term FROM sport_fee_term(p_school_id);
  RETURN (SELECT jsonb_build_object('to_charge', count(*) FILTER (WHERE l.outcome = 'to_charge'), 'amount', COALESCE(sum(l.amount) FILTER (WHERE l.outcome = 'to_charge'), 0), 'back', count(*) FILTER (WHERE l.outcome = 'charged' AND l.found_on IS NOT NULL))
          FROM sport_kit_loans l WHERE l.school_id = p_school_id AND l.outcome IN ('to_charge', 'charged'))
    || jsonb_build_object('term', v_term.term, 'fees', (
      SELECT count(*) FROM (
        SELECT DISTINCT f.sport_id, m.student_id FROM sport_fees f JOIN sport_squads q ON q.sport_id = f.sport_id AND q.is_active JOIN sport_squad_members m ON m.squad_id = q.id AND m.left_on IS NULL
        JOIN students s ON s.id = m.student_id AND COALESCE(s.status, 'Active') = 'Active'
        WHERE f.school_id = p_school_id AND f.year = v_term.year AND f.term = v_term.term
      ) x WHERE NOT EXISTS (SELECT 1 FROM sport_fee_charges c WHERE c.sport_id = x.sport_id AND c.student_id = x.student_id AND c.year = v_term.year AND c.term = v_term.term) AND sport_invoice(p_school_id, x.student_id, v_term.year, v_term.term) IS NOT NULL));
END;
$$;

-- =====================================================================
-- 9. The audit log
-- =====================================================================

-- With the kit, the sport and the squad in words. The names are written into the line, so that it
-- stays right when they change.
CREATE OR REPLACE FUNCTION public.sport_kit_audit_row()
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
  v_drop  TEXT[] := '{sport_id,squad_id,kit_id,loan_id,staff_id,created_by,created_at,given_by,given_at,ended_by,decided_by,decided_at,asked_by,set_by,set_at,batch_id,end_batch,decision_batch,invoice_id,item_id,is_staff}';
BEGIN
  IF v_old IS NOT DISTINCT FROM v_new OR NOT EXISTS (SELECT 1 FROM school_registrations WHERE id = (v_row ->> 'school_id')::uuid) THEN RETURN NULL; END IF;
  IF v_row ? 'sport_id' THEN
    v_old := v_old || jsonb_build_object('sport', (SELECT name FROM sports WHERE id = (v_old ->> 'sport_id')::uuid));
    v_new := v_new || jsonb_build_object('sport', (SELECT name FROM sports WHERE id = (v_new ->> 'sport_id')::uuid));
  END IF;
  IF v_row ? 'kit_id' THEN v_names := jsonb_build_object('kit', (SELECT name FROM sport_kit WHERE id = (v_row ->> 'kit_id')::uuid)); END IF;
  IF v_row ? 'squad_id' THEN v_names := v_names || jsonb_build_object('squad', sport_squad_words((v_row ->> 'squad_id')::uuid)); END IF;
  IF v_row ? 'invoice_id' THEN
    v_old := v_old || jsonb_build_object('invoice_no', (SELECT invoice_no FROM fee_invoices WHERE id = (v_old ->> 'invoice_id')::uuid));
    v_new := v_new || jsonb_build_object('invoice_no', (SELECT invoice_no FROM fee_invoices WHERE id = (v_new ->> 'invoice_id')::uuid));
  END IF;
  v_old := (v_old - v_drop) || v_names;
  v_new := (v_new - v_drop) || v_names;
  IF v_old IS NOT DISTINCT FROM v_new THEN RETURN NULL; END IF; -- only something that nobody reads
  INSERT INTO fee_audit_logs (school_id, actor_id, action, entity, entity_id, before, after)
  VALUES ((v_row ->> 'school_id')::uuid, auth.uid(), lower(TG_OP), TG_TABLE_NAME, (v_row ->> 'id')::uuid, v_old, v_new);
  RETURN NULL;
END;
$$;

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['sport_kit', 'sport_kit_loans', 'sport_kit_moves', 'sport_fees', 'sport_fee_charges'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', t || '_audit', t);
    EXECUTE format('CREATE TRIGGER %I AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.sport_kit_audit_row()', t || '_audit', t);
  END LOOP;
END;
$$;

-- =====================================================================
-- 10. Who may call what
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
