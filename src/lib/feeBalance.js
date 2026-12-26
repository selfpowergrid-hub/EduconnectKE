// What a learner was charged, has paid and still owes: one calculation for the whole app.
//
// Fee balances and the learner page both use it, so they can never show two figures for
// one learner. Fee lists, statements and receipts are printed from it too: run the print
// check after a change.
//
//   const got = await answers(feeQueries(schoolId, year));       the whole school, or
//   const got = await answers(feeQueries(schoolId, year, id));   one learner
//   const fees = feeBalances(feeFacts(got));
//   fees.balanceFor(learner)
//
// learner: a row of students, with level_id, boarding_status, dorm_id and fee_category_id.

// It is worked out in feeSums.js. This file asks for what that needs.

import { supabase } from './supabase';
import { answer, answers } from './useLoad';

export { feeBalances, feeFacts, isBoarder } from './feeSums';

// What was billed, paid and waived on the invoices of one year, votehead by votehead:
//   [{ invoice_id, student_id, term, status, billed: { votehead: amount }, cash: {…}, concessions: {…} }]
// "custom" is a line without a votehead. What was voided does not count. The database adds
// it up, because a school of 400 learners has some 24,000 of these lines a year.
export async function feeLines(schoolId, year, learnerId = null) {
  const sums = await answer(supabase.rpc('get_fee_lines', { p_school_id: schoolId, p_year: year, p_student_id: learnerId }));
  if (sums) return { data: sums };

  // The database does not have that function yet (migration 20261225110000): the same from
  // the lines themselves, which takes longer. Change one, change both.
  const linesOf = (name, columns) => {
    const lines = supabase.from(name).select(`amount, invoice_id, ${columns}, fee_invoices!inner(student_id, year, term, status)`)
      .eq('school_id', schoolId).eq('fee_invoices.year', year);
    return learnerId ? lines.eq('fee_invoices.student_id', learnerId) : lines;
  };
  const got = await answers({
    billed: linesOf('fee_invoice_items', 'votehead_id'),
    settled: linesOf('fee_payment_allocations', 'payment_id, fee_invoice_items(votehead_id), fee_payments(status), fee_adjustments(status), fee_bursary_awards(status)'),
  });
  const invoices = {};
  const add = ({ invoice_id, amount, fee_invoices: { student_id, term, status } }, kind, votehead) => {
    const invoice = (invoices[invoice_id] ||= { invoice_id, student_id, term, status, billed: {}, cash: {}, concessions: {} });
    invoice[kind][votehead || 'custom'] = (invoice[kind][votehead || 'custom'] || 0) + Number(amount);
  };
  (got.billed || []).forEach(line => add(line, 'billed', line.votehead_id));
  (got.settled || []).forEach(line => {
    if (![line.fee_payments, line.fee_adjustments, line.fee_bursary_awards].some(from => from?.status === 'active')) return;
    add(line, line.payment_id ? 'cash' : 'concessions', line.fee_invoice_items?.votehead_id);
  });
  return { data: Object.values(invoices) };
}

// What was added to invoices by hand, such as a lost book: the lines without a votehead.
async function feeExtras(schoolId, year, learnerId) {
  const lines = supabase.from('fee_invoice_items').select('id, amount, description, created_at, fee_invoices!inner(student_id, year, term, status)')
    .eq('school_id', schoolId).is('votehead_id', null).eq('fee_invoices.year', year).neq('fee_invoices.status', 'cancelled');
  const rows = await answer(learnerId ? lines.eq('fee_invoices.student_id', learnerId) : lines);
  return { data: rows && rows.sort((a, b) => (a.created_at > b.created_at) - (a.created_at < b.created_at)).map(({ fee_invoices: { student_id, term }, ...row }) => ({ ...row, student_id, term })) };
}

// The payments of one year with their receipts, last first. The database takes ten times as
// long when it has to put them in order, so that is done here.
export async function feePayments(schoolId, year, learnerId = null) {
  const query = supabase.from('fee_payments')
    .select('id, student_id, amount, term, method, reference, paid_at, payer_name, status, recorded_by, fee_receipts(receipt_no, is_void, issued_at)')
    .eq('school_id', schoolId).eq('year', year);
  const payments = await answer(learnerId ? query.eq('student_id', learnerId) : query);
  return { data: payments && payments.sort((a, b) => (a.paid_at < b.paid_at) - (a.paid_at > b.paid_at)) };
}

// The receipt of one of these payments.
export const receiptOf = (payment) => [].concat(payment.fee_receipts || [])[0];

const ofLearner = (query, learnerId) => (learnerId ? query.eq('student_id', learnerId) : query);

// Everything about the fees of one year.
export const feeQueries = (schoolId, year, learnerId = null) => ({
  ...balanceQueries(schoolId, year, learnerId),
  invoices: ofLearner(supabase.from('fee_invoices').select('*').eq('school_id', schoolId).eq('year', year), learnerId)
    .order('created_at', { ascending: false }).order('invoice_no'),
  lines: feeLines(schoolId, year, learnerId),
});

// Only what effectiveRowsFor(), paidFor() and balanceFor() need, without the invoices: they
// are most of it.
export function balanceQueries(schoolId, year, learnerId = null) {
  const table = (name, columns = '*') => supabase.from(name).select(columns).eq('school_id', schoolId);
  const ofYear = (name, columns) => table(name, columns).eq('year', year);
  const theirs = (name, columns) => ofLearner(ofYear(name, columns), learnerId);
  return {
    structures: ofYear('fee_structures', 'fee_level, votehead_id, category_id, t1, t2, t3, status'),
    voteheads: table('voteheads', 'id, applies_to, is_active, priority, display_order, code, description'),
    payments: feePayments(schoolId, year, learnerId),
    adjustments: theirs('fee_adjustments').order('created_at', { ascending: false }),
    bursaries: theirs('fee_bursary_awards', '*, fee_sponsors(name)').order('created_at', { ascending: false }),
    settings: supabase.from('fee_settings').select('allocation_mode, working_year, current_term').eq('school_id', schoolId).maybeSingle(),
    categories: table('fee_categories', 'id, name, kind, created_at').order('created_at').order('id'),
    studentCharges: theirs('student_votehead_charges'),
    studentCategories: theirs('student_fee_categories').order('created_at').order('id'),
    openingBalances: theirs('student_opening_balances'),
    openingCredits: theirs('student_opening_credits'),
    extras: feeExtras(schoolId, year, learnerId),
  };
}
