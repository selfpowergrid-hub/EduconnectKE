import { useMemo, useState } from 'react';
import { sum } from '../modules/finance/amounts';
import { feeLines, feePayments, receiptOf } from './feeBalance';
import { supabase } from './supabase';
import { answer, answers, useLoad } from './useLoad';

// The figures of the fee reports: what was put on the invoices of a year, and what is paid of
// it. Fees that are on no invoice yet do not count here; Fee balances has those too. The
// database works out the same for Home and the overview, in get_fee_position() and
// get_fee_overview() (migration 20261226110000): change one, change both.

export const TERM_NUMBERS = [1, 2, 3];
const add = (amounts) => sum(Object.values(amounts || {}), Number);
const isActive = (row) => row.status === 'active';
const byLearner = (rows, of) => { const all = new Map(); rows.forEach((row) => all.set(row.student_id, (all.get(row.student_id) || 0) + of(row))); return all; };

// What each learner was billed, has paid and still owes, term by term. What was paid before
// the year goes to the oldest term first.
//   people   [{ id, learner, terms: { 1: { billed, cash, off, before, owed }, … }, received, ahead }]
//            off: discounts and bursaries. ahead: paid, and not needed for an invoice yet
//   lines    of the invoices that stand (feeLines)
export function reportFacts({ learners, lines, payments, credits, adjustments, bursaries }) {
  const standing = lines.filter((line) => line.status !== 'cancelled');
  const isStanding = new Set(standing.map((line) => line.invoice_id));
  const known = new Map(learners.map((one) => [one.id, one]));
  const received = byLearner(payments.filter(isActive), (row) => Number(row.amount));
  const given = byLearner([...adjustments.filter((row) => isActive(row) && isStanding.has(row.invoice_id)), ...bursaries.filter(isActive)], (row) => Number(row.amount));
  const before = byLearner(credits, (row) => Number(row.amount));
  const people = new Map();
  const person = (id) => {
    if (!people.has(id)) people.set(id, { id, learner: known.get(id), terms: Object.fromEntries(TERM_NUMBERS.map((term) => [term, { billed: 0, cash: 0, off: 0, before: 0, owed: 0 }])) });
    return people.get(id);
  };
  standing.forEach((line) => {
    const row = person(line.student_id).terms[line.term];
    row.billed += add(line.billed);
    row.cash += add(line.cash);
    row.off += add(line.concessions);
  });
  [received, given, before].forEach((all) => all.forEach((_, id) => person(id)));
  people.forEach((one) => {
    let left = before.get(one.id) || 0;
    TERM_NUMBERS.forEach((term) => {
      const row = one.terms[term];
      const open = row.billed - row.cash - row.off;
      row.before = Math.min(Math.max(open, 0), left);
      row.owed = open - row.before;
      left -= row.before;
    });
    const [cash, off] = ['cash', 'off'].map((key) => sum(TERM_NUMBERS, (term) => one.terms[term][key]));
    one.received = received.get(one.id) || 0;
    one.waiting = Math.max(0, one.received - cash); // money that no invoice has asked for yet
    one.ahead = left + one.waiting + Math.max(0, (given.get(one.id) || 0) - off);
  });
  return { people: [...people.values()], standing };
}

// The figures of a learner for one term, or with null for the whole year.
export function figuresOf(one, term) {
  const rows = term ? [one.terms[term]] : TERM_NUMBERS.map((each) => one.terms[each]);
  const [billed, cash, off, before, owed] = ['billed', 'cash', 'off', 'before', 'owed'].map((key) => sum(rows, (row) => row[key]));
  return { billed, cash, off, before, settled: cash + off + before, owed: Math.max(0, owed) };
}

// The same for several learners together.
export function together(people, term) {
  const rows = people.map((one) => figuresOf(one, term));
  return Object.fromEntries(['billed', 'cash', 'off', 'before', 'settled', 'owed'].map((key) => [key, sum(rows, (row) => row[key])]));
}

// What was charged and paid for each votehead. "custom" is what was added to invoices by hand.
export function byVotehead(standing, voteheads, term) {
  const all = new Map();
  standing.filter((line) => !term || Number(line.term) === term).forEach((line) => [['billed', 'billed'], ['cash', 'cash'], ['off', 'concessions']].forEach(([key, from]) => {
    Object.entries(line[from] || {}).forEach(([id, amount]) => {
      if (!all.has(id)) all.set(id, { id, billed: 0, cash: 0, off: 0 });
      all.get(id)[key] += Number(amount);
    });
  }));
  return [...all.values()].map((row) => {
    const votehead = voteheads.find((one) => one.id === row.id);
    return { ...row, code: votehead?.code || '', name: votehead?.description || 'Other charges', owed: row.billed - row.cash - row.off };
  }).sort((a, b) => b.billed - a.billed);
}

const PAYMENT = 'id, student_id, amount, year, method, reference, paid_at, status, recorded_by, fee_receipts(receipt_no)';

export function useFeeReports(schoolId) {
  const thisYear = new Date().getFullYear();
  const [chosen, setYear] = useState(null); // null: the working year of the school, from Finance settings
  const [got, setGot] = useState(null);
  const load = useLoad(`${schoolId} ${chosen || 'working year'}`, async () => {
    const table = (name, columns) => supabase.from(name).select(columns).eq('school_id', schoolId);
    const year = chosen || (await answer(table('fee_settings', 'working_year').maybeSingle()))?.working_year || thisYear;
    const found = await answers({
      learners: table('learner_cards', 'id, adm_no, first_name, last_name, level_id, stream_id, parent_name, parent_phone'),
      streams: table('streams', 'id, name').order('name'),
      lines: feeLines(schoolId, year),
      payments: feePayments(schoolId, year),
      credits: table('student_opening_credits', 'student_id, amount').eq('year', year),
      voteheads: table('voteheads', 'id, code, description'),
      staff: table('staff_cards', 'id, auth_user_id, full_name').not('auth_user_id', 'is', null),
      adjustments: table('fee_adjustments', 'id, student_id, invoice_id, amount, kind, reason, status').eq('year', year),
      bursaries: table('fee_bursary_awards', 'id, student_id, amount, reference, status, term, fee_sponsors(name)').eq('year', year),
    });
    return { year, ...Object.fromEntries(Object.entries(found).map(([name, rows]) => [name, rows || []])) };
  }, setGot);
  const book = useMemo(() => {
    if (!got) return null;
    const learners = new Map(got.learners.map((one) => [one.id, one]));
    const streams = new Map(got.streams.map((one) => [one.id, one.name]));
    const names = new Map(got.staff.map((one) => [one.auth_user_id, one.full_name]));
    return {
      ...got, ...reportFacts(got), students: got.learners,
      learner: (id) => learners.get(id), streamOf: (learner) => streams.get(learner?.stream_id),
      receiptNo: (payment) => receiptOf(payment)?.receipt_no, recordedBy: (payment) => names.get(payment.recorded_by) || 'Admin',
    };
  }, [got]);
  return {
    learners: [], students: [], streams: [], ...book, schoolId, load, setYear, year: chosen || got?.year || thisYear, isReady: !!book && load.status === 'ready',
    // The payments of some days, whatever year they are for: a parent may pay for the next one.
    paidBetween: async (from, to) => (await answer(supabase.from('fee_payments').select(PAYMENT).eq('school_id', schoolId)
      .gte('paid_at', new Date(`${from}T00:00`).toISOString()).lte('paid_at', new Date(`${to}T23:59:59.999`).toISOString()))
      || []).sort((a, b) => (a.paid_at < b.paid_at) - (a.paid_at > b.paid_at)),
  };
}
