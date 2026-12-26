// What the database does with fees, for the made-up school: supabase/migrations/20260703110000
// (invoices), …120000 and 20260704100000 (payments), …130000 (discounts and bursaries), and
// 20261226110000 (what is billed, making and cancelling invoices, extra charges).

import { feeBalances, feeFacts } from '../../src/lib/feeSums.js';

const refuse = (message) => { throw Object.assign(new Error(message), { code: 'P0001' }); };
const cents = (amount) => Math.round(Number(amount) * 100) / 100;
const trim = (text) => String(text ?? '').trim() || null;
const AT_ONCE = 20; // the database makes as many as it can in 4 seconds, and then says that there are more
const BANDS = { pp: ['pp1', 'pp2'], lower_pri: ['g1', 'g2', 'g3'], upper_pri: ['g4', 'g5', 'g6'], jss: ['g7', 'g8', 'g9'] };

export function createMoney(tables, access) {
  const by = (name, id, what) => tables[name].find((row) => row.id === id) || refuse(`${what} not found`);
  const allow = (person, what) => { if (!access.can(person, 'finance.edit')) refuse(`Not authorized to ${what} for this school`); };
  const reasonFor = (text, what) => { if ((trim(text) || '').length < 3) refuse(`A ${what} reason is required`); return trim(text); };
  const isActive = ({ payment_id, adjustment_id, bursary_id }) => [['fee_payments', payment_id], ['fee_adjustments', adjustment_id], ['fee_bursary_awards', bursary_id]]
    .some(([name, id]) => id && tables[name].find((row) => row.id === id)?.status === 'active');
  const total = (rows) => rows.reduce((sum, row) => sum + Number(row.amount), 0);
  const itemsOf = (invoice) => tables.fee_invoice_items.filter((item) => item.invoice_id === invoice.id);
  const openOf = (item) => cents(item.amount - total(tables.fee_payment_allocations.filter((row) => row.invoice_item_id === item.id && isActive(row))));
  const priority = (item) => tables.voteheads.find((one) => one.id === item.votehead_id)?.priority ?? 999;
  const inOrder = (items) => [...items].sort((a, b) => priority(a) - priority(b));
  const billsOf = (learnerId) => tables.fee_invoices.filter((one) => one.student_id === learnerId && one.status !== 'cancelled').sort((a, b) => a.year - b.year || a.term - b.term);
  const next = (name, column, year) => tables[name].filter((row) => row[column]?.includes(`-${year}-`)).length + 1;
  const put = (name, row) => { const added = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...row }; tables[name].push(added); return added; };

  const refresh = (learnerId) => billsOf(learnerId).forEach((invoice) => {
    const open = total(itemsOf(invoice).map((item) => ({ amount: openOf(item) })));
    invoice.status = open <= 0 ? 'paid' : open < invoice.total ? 'partially_paid' : 'issued';
  });
  // Shares out what one source still has over some lines.
  const share = (source, items, amount) => {
    let left = amount;
    items.forEach((item) => {
      const gives = cents(Math.min(left, openOf(item)));
      if (gives <= 0) return;
      put('fee_payment_allocations', { school_id: item.school_id, payment_id: null, adjustment_id: null, bursary_id: null, ...source, invoice_id: item.invoice_id, invoice_item_id: item.id, amount: gives });
      left = cents(left - gives);
    });
    return amount - left;
  };
  // allocate_student_payments: bursaries first, then payments, the oldest invoice first.
  const allocate = (learnerId) => {
    const lines = () => billsOf(learnerId).flatMap((invoice) => inOrder(itemsOf(invoice)));
    let used = 0;
    [['bursary_id', 'fee_bursary_awards', 'created_at'], ['payment_id', 'fee_payments', 'paid_at']].forEach(([key, name, when]) => {
      tables[name].filter((row) => row.student_id === learnerId && row.status === 'active').sort((a, b) => (a[when] < b[when] ? -1 : 1)).forEach((row) => {
        const left = cents(row.amount - total(tables.fee_payment_allocations.filter((one) => one[key] === row.id)));
        if (left > 0) used += share({ [key]: row.id }, lines(), left);
      });
    });
    refresh(learnerId);
    return used;
  };
  const cancel = (name, what, title) => (args, person) => {
    const [idKey] = Object.keys(args);
    const reason = reasonFor(args.p_reason, 'void');
    const row = by(name, args[idKey], title);
    allow(person, what);
    if (row.status === 'voided') refuse(`${title} is already voided`);
    Object.assign(row, { status: 'voided', void_reason: reason, voided_at: new Date().toISOString() });
    if (name === 'fee_payments') tables.fee_receipts.filter((one) => one.payment_id === row.id).forEach((one) => { one.is_void = true; });
    refresh(row.student_id);
    return { ok: true };
  };

  // What is billed is worked out as in the app: that the real database makes the same of it is
  // checked on a real Postgres (docs/app-redesign-plan.md, Phase 6).
  const ofYear = (name, year) => tables[name].filter((row) => row.year === year);
  const openingOf = (learnerId, year) => ofYear('student_opening_balances', year).filter((row) => row.student_id === learnerId);
  function amounts(year) {
    const facts = feeFacts({
      structures: ofYear('fee_structures', year), voteheads: tables.voteheads, settings: tables.fee_settings[0], categories: tables.fee_categories, studentCharges: ofYear('student_votehead_charges', year),
      studentCategories: ofYear('student_fee_categories', year), openingBalances: ofYear('student_opening_balances', year),
    });
    const [all, fees] = [facts, { ...facts, openingBalances: facts.openingBalances.map((row) => ({ ...row, amount: 0 })) }].map(feeBalances);
    return (learner, term) => {
      const ordinary = new Map(fees.effectiveRowsFor(learner).map((row) => [row.votehead_id, row[`t${term}`]]));
      return all.effectiveRowsFor(learner).flatMap((row) => {
        const fee = ordinary.get(row.votehead_id) || 0;
        return [{ votehead_id: row.votehead_id, amount: cents(row[`t${term}`] - fee), isOpening: true }, { votehead_id: row.votehead_id, amount: fee }];
      });
    };
  }

  const receiptFrom = {}; // year -> the number that Finance settings says
  const nextReceipt = (year) => Math.max(receiptFrom[year] || 1, ...tables.fee_receipts.filter((row) => row.receipt_no?.startsWith(`RCT-${year}-`)).map((row) => Number(row.receipt_no.slice(-6)) + 1));

  // For the parent portal: what one learner was billed, has paid and still owes in a year.
  function get_student_fee_summary({ p_student_id, p_year }) {
    const learner = by('students', p_student_id, 'Student');
    const own = (name, isGood) => ofYear(name, p_year).filter((row) => row.student_id === learner.id && (!isGood || isGood(row)));
    const latest = (rows, when) => [...rows].sort((a, b) => (a[when] < b[when] ? 1 : -1));
    const isGood = (row) => row.status !== 'voided';
    const extra_items = latest(own('fee_invoices', (one) => one.status !== 'cancelled')
      .flatMap((invoice) => itemsOf(invoice).filter((item) => !item.votehead_id).map((item) => ({ term: invoice.term, label: item.description, amount: item.amount, date: item.created_at }))), 'date');
    const amountOf = amounts(p_year);
    const billed = [1, 2, 3].map((term) => cents(total(amountOf(learner, term)) + total(extra_items.filter((item) => item.term === term))));
    const payments = latest(own('fee_payments', isGood), 'paid_at');
    const concession_items = latest([
      ...own('fee_adjustments', isGood).map((row) => ({ kind: row.kind, label: `${row.kind.replace(/^.|(?<=_)./g, (letter) => letter.toUpperCase())} — ${row.reason}`, amount: row.amount, date: row.created_at })),
      ...own('fee_bursary_awards', isGood).map((row) => ({ kind: 'bursary', label: `Bursary — ${by('fee_sponsors', row.sponsor_id, 'Sponsor').name}${row.reference ? ` (${row.reference})` : ''}`, amount: row.amount, date: row.created_at })),
    ], 'date');
    const [all, paid, concessions, credit] = [cents(billed[0] + billed[1] + billed[2]), total(payments), total(concession_items), total(own('student_opening_credits'))];
    return {
      year: p_year, fee_level: learner.level_id, is_boarder: learner.boarding_status === 'boarder', billed: all, billed_t1: billed[0], billed_t2: billed[1], billed_t3: billed[2],
      extra: total(extra_items), extra_items, credit, paid, concessions, concession_items, balance: cents(all - paid - concessions - credit),
      payments: payments.map(({ id, amount, term, method, reference, paid_at }) => ({ id, amount, term, method, reference, paid_at, receipt_no: tables.fee_receipts.find((row) => row.payment_id === id && !row.is_void)?.receipt_no ?? null })),
    };
  }

  return {
    get_student_fee_summary,
    record_fee_payment: ({ p_school_id, p_student_id, p_amount, p_year, p_method, p_reference, p_payer_name, p_term = null, p_paid_on, p_allocation_mode }, person) => {
      if (!(p_amount > 0)) refuse('Payment amount must be greater than zero');
      allow(person, 'record payments');
      by('students', p_student_id, 'Student');
      const amount = cents(p_amount);
      const payment = put('fee_payments', {
        school_id: p_school_id, student_id: p_student_id, amount, year: p_year, term: p_term, method: trim(p_method), reference: trim(p_reference), payer_name: trim(p_payer_name),
        paid_at: p_paid_on ? `${p_paid_on}T00:00:00.000Z` : new Date().toISOString(), status: 'active', allocation_mode: p_allocation_mode || 'priority', recorded_by: person.id,
      });
      allocate(p_student_id);
      const lines = tables.fee_payment_allocations.filter((row) => row.payment_id === payment.id);
      const receipt_no = `RCT-${p_year}-${String(nextReceipt(p_year)).padStart(6, '0')}`;
      put('fee_receipts', { school_id: p_school_id, payment_id: payment.id, receipt_no, is_void: false, issued_at: new Date().toISOString() });
      return {
        payment_id: payment.id, receipt_no, amount, allocated: total(lines), credit: cents(amount - total(lines)), mode: payment.allocation_mode,
        allocations: lines.map((row) => ({ description: by('fee_invoice_items', row.invoice_item_id).description, invoice_no: by('fee_invoices', row.invoice_id).invoice_no, amount: row.amount })),
      };
    },
    void_fee_payment: cancel('fee_payments', 'void payments', 'Payment'),
    void_fee_adjustment: cancel('fee_adjustments', 'void discounts', 'Adjustment'),
    void_fee_bursary: cancel('fee_bursary_awards', 'void bursaries', 'Bursary award'),

    generate_invoices: ({ p_school_id, p_year, p_term, p_fee_level, p_level_id, p_stream_id, p_due_date = null }, person) => {
      if (![1, 2, 3].includes(p_term)) refuse('Term must be 1, 2 or 3');
      allow(person, 'generate invoices');
      const made = { created: 0, skipped_existing: 0, skipped_no_structure: 0, total_billed: 0, credit_applied: 0, more: false };
      const lines = amounts(p_year);
      for (const learner of tables.students.filter((one) => (!p_level_id || one.level_id === p_level_id) && (!p_stream_id || one.stream_id === p_stream_id) && (!p_fee_level || BANDS[p_fee_level]?.includes(one.level_id)))) {
        if (made.created >= AT_ONCE) { made.more = true; break; }
        if (billsOf(learner.id).some((one) => one.year === p_year && one.term === p_term)) { made.skipped_existing++; continue; }
        const items = lines(learner, p_term).filter((one) => one.amount > 0).map(({ votehead_id, amount, isOpening }) => ({
          school_id: p_school_id, votehead_id, amount, is_custom: false, description: `${by('voteheads', votehead_id, 'Votehead').description}${isOpening ? ' (balance from before)' : ''}`,
        }));
        if (!items.length) { made.skipped_no_structure++; continue; }
        const invoice = put('fee_invoices', {
          school_id: p_school_id, student_id: learner.id, invoice_no: `INV-${p_year}-T${p_term}-${String(next('fee_invoices', 'invoice_no', p_year)).padStart(6, '0')}`, year: p_year, term: p_term,
          fee_level: learner.level_id, issue_date: new Date().toISOString().slice(0, 10), due_date: p_due_date, status: 'issued', total: total(items),
        });
        inOrder(items).forEach((item) => put('fee_invoice_items', { ...item, invoice_id: invoice.id }));
        openingOf(learner.id, p_year).filter((row) => !row.term && items.some((item) => item.votehead_id === row.votehead_id)).forEach((row) => { row.term = p_term; });
        made.credit_applied += allocate(learner.id);
        made.created++;
        made.total_billed += invoice.total;
      }
      return made;
    },
    cancel_fee_invoice: ({ p_invoice_id, p_reason }, person) => {
      const reason = reasonFor(p_reason, 'cancellation');
      const invoice = by('fee_invoices', p_invoice_id, 'Invoice');
      allow(person, 'cancel invoices');
      if (invoice.status === 'cancelled') refuse('Invoice is already cancelled');
      const discount = total(tables.fee_adjustments.filter((row) => row.invoice_id === invoice.id && row.status === 'active'));
      if (discount) refuse(`KES ${discount.toLocaleString('en-KE', { minimumFractionDigits: 2 })} is taken off on this invoice. Void that discount first, then cancel the invoice.`);
      const freed = tables.fee_payment_allocations.filter((row) => row.invoice_id === invoice.id && isActive(row));
      tables.fee_payment_allocations = tables.fee_payment_allocations.filter((row) => !freed.includes(row));
      Object.assign(invoice, { status: 'cancelled', cancel_reason: reason, cancelled_at: new Date().toISOString() });
      openingOf(invoice.student_id, invoice.year).filter((row) => row.term === invoice.term).forEach((row) => { row.term = null; });
      allocate(invoice.student_id);
      return { ok: true, moved: total(freed) };
    },
    add_invoice_item: ({ p_invoice_id, p_description, p_amount }, person) => {
      if (!trim(p_description)) refuse('A description is required');
      if (!(p_amount > 0)) refuse('Amount must be greater than zero');
      const invoice = by('fee_invoices', p_invoice_id, 'Invoice');
      allow(person, 'modify invoices');
      if (invoice.status === 'cancelled') refuse('Cannot add charges to a cancelled invoice');
      put('fee_invoice_items', { school_id: invoice.school_id, invoice_id: invoice.id, votehead_id: null, description: trim(p_description), amount: cents(p_amount), is_custom: true });
      invoice.total = cents(invoice.total + p_amount);
      allocate(invoice.student_id);
      return { ok: true };
    },
    get_next_receipt_no: ({ p_year }) => nextReceipt(p_year),
    set_receipt_counter: ({ p_year, p_next_no }, person) => {
      allow(person, 'change receipt numbering');
      if (!(p_next_no >= 1)) refuse('The next receipt number must be 1 or higher');
      if (p_next_no < nextReceipt(p_year)) refuse(`Receipt numbering can only move FORWARD: ${nextReceipt(p_year) - 1} receipts already issued this year, so the next number must be at least ${nextReceipt(p_year)}`);
      receiptFrom[p_year] = p_next_no;
      return { ok: true, next_no: p_next_no };
    },

    apply_fee_adjustment: ({ p_invoice_id, p_kind, p_calc, p_value, p_reason }, person) => {
      if (!['discount', 'waiver', 'credit_note'].includes(p_kind)) refuse('Kind must be discount, waiver or credit_note');
      if (!(p_value > 0)) refuse('Value must be greater than zero');
      if (p_calc === 'percentage' && p_value > 100) refuse('Percentage cannot exceed 100');
      if ((trim(p_reason) || '').length < 3) refuse('A reason is required');
      const invoice = by('fee_invoices', p_invoice_id, 'Invoice');
      if (invoice.status === 'cancelled') refuse('Invoice is cancelled');
      allow(person, 'adjust invoices');
      const items = inOrder(itemsOf(invoice));
      const amount = Math.min(p_calc === 'percentage' ? cents(total(items) * p_value / 100) : cents(p_value), cents(items.reduce((sum, item) => sum + openOf(item), 0)));
      if (amount <= 0) refuse('Nothing outstanding on the targeted lines');
      const made = put('fee_adjustments', { school_id: invoice.school_id, student_id: invoice.student_id, invoice_id: invoice.id, kind: p_kind, calc: p_calc, value: p_value, amount, year: invoice.year, status: 'active', reason: trim(p_reason) });
      share({ adjustment_id: made.id }, items, amount);
      refresh(invoice.student_id);
      return { ok: true, adjustment_id: made.id, amount };
    },
    award_fee_bursary: ({ p_school_id, p_student_id, p_sponsor_id, p_year, p_amount, p_term = null, p_reference }, person) => {
      if (!(p_amount > 0)) refuse('Bursary amount must be greater than zero');
      allow(person, 'award bursaries');
      by('students', p_student_id, 'Student');
      by('fee_sponsors', p_sponsor_id, 'Sponsor');
      const made = put('fee_bursary_awards', { school_id: p_school_id, student_id: p_student_id, sponsor_id: p_sponsor_id, year: p_year, term: p_term, amount: cents(p_amount), status: 'active', reference: trim(p_reference) });
      allocate(p_student_id);
      const allocated = total(tables.fee_payment_allocations.filter((row) => row.bursary_id === made.id));
      return { ok: true, bursary_id: made.id, allocated, unapplied: cents(p_amount - allocated) };
    },
  };
}
