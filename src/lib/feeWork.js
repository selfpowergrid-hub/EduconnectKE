// What the fee pages do: read an amount, share out a payment, and save what was changed.
// What a learner owes is worked out in feeBalance.js.

import { inWords } from './format';
import { get } from './saving';
import { supabase } from './supabase';

const CENT = 0.005; // less than this is nothing
export const TERM_KEYS = ['t1', 't2', 't3'];
export const METHODS = { mpesa: 'M-PESA', cash: 'Cash', bank: 'Bank', cheque: 'Cheque' }; // what someone can choose
export const PAID_BY = { ...METHODS, goods: 'Goods' }; // and food in place of fees, which comes over the store

// "12,500", "KES 12 500" -> 12500. Nothing typed: null. Not an amount: NaN.
export function amountOf(text) {
  const typed = String(text ?? '').replace(/kes|ksh?s?\.?|[,\s]/gi, '');
  return typed === '' ? null : /^-?\d+(\.\d{1,2})?$|^-?\.\d{1,2}$/.test(typed) ? Number(typed) : NaN;
}
export const isAmount = (text) => amountOf(text) > 0;

/* ---- Fee categories ---- */

// How the fees of a learner are worked out this year: their special category with its terms,
// or the ordinary fees.
export function categoryOf(learner, { categories, studentCategories }, isBoarder) {
  const given = studentCategories.find((row) => row.student_id === learner.id && (row.t1 || row.t2 || row.t3));
  const category = categories.find((one) => one.id === (given?.category_id || learner.fee_category_id));
  if (!category) return { id: null, name: isBoarder ? 'Boarder' : 'Day Scholar', terms: null };
  return { id: category.id, name: category.name, terms: given ? [1, 2, 3].filter((term) => given[`t${term}`]) : null };
}

// The terms in which the fee structure of a category charges something.
export const termsOfCategory = (id, { structures }) => [1, 2, 3].filter((term) => structures.some((row) => row.category_id === id && Number(row[`t${term}`]) > 0));
export const termsInWords = (terms) => (terms.length === 3 ? 'the whole year' : terms.length ? inWords(terms.map((term) => `Term ${term}`)) : 'no term');

/* ---- A payment, shared out over what is owed ---- */

// What each votehead of each term gets of an amount. "priority": the oldest term first, then
// in the order of the voteheads. "percentage": each its part.
//   rows  [{ id, label, term, isInvoiced, open, gets }]      ahead: what is left for next year
export function sharePayment(amount, mode, breakdown, voteheads) {
  const rows = [1, 2, 3].flatMap((term) => breakdown.terms[term].rows.filter((row) => row.balance > CENT).map((row) => ({
    id: `${term} ${row.vhId}`, label: `${row.code} ${row.description}`.trim(), term, isInvoiced: breakdown.terms[term].isReal,
    open: row.balance, priority: voteheads[row.vhId]?.priority ?? 999, gets: 0,
  }))).sort((a, b) => a.term - b.term || a.priority - b.priority);
  let left = amount;
  if (mode === 'percentage') {
    const open = rows.reduce((sum, row) => sum + row.open, 0);
    rows.forEach((row) => { row.gets = Math.min(row.open, Math.floor((amount * row.open / open) * 100) / 100); });
    left = amount - rows.reduce((sum, row) => sum + row.gets, 0);
  }
  rows.forEach((row) => { // with percentage: only what rounding left over
    if (left <= CENT) return;
    const more = Math.min(row.open - row.gets, left);
    row.gets += more;
    left -= more;
  });
  const used = rows.reduce((sum, row) => sum + row.gets, 0);
  return { rows, used, ahead: Math.max(0, amount - used) };
}

// The database ties a payment only to invoices. What it leaves over (credit) is meant for the
// terms without one yet, and the receipt says so.
export function beyondInvoices(credit, rows) {
  let left = credit;
  const coming = [];
  rows.filter((row) => !row.isInvoiced && row.gets > CENT).forEach((row) => {
    const amount = Math.min(row.gets, left);
    if (amount <= CENT) return;
    coming.push({ description: row.label, term: row.term, amount });
    left -= amount;
  });
  return { coming, ahead: Math.max(0, left) };
}

/* ---- Money is sent once ---- */

// When the line drops while something is saved, nobody knows whether the database has it. If
// the person then presses Save again, a payment could be recorded twice. So the app looks
// first: when it is there, that is the answer, and when it is not, it is sent.
//   send   saves it, and gives the answer
//   find   looks for it: what it finds, or nothing
//   isOpen whether an earlier try ended like that
// Throws what the database says, or an error with isOpen when it is still not known.
export async function sendOnce({ send, find, isOpen }) {
  const look = async () => {
    try {
      return await find();
    } catch (cause) {
      throw Object.assign(new Error('The connection dropped, so the app does not know yet whether this was saved. Press Save again when you are back online. It looks first, and never saves it twice.', { cause }), { isOpen: true });
    }
  };
  const before = isOpen && await look();
  if (before) return { found: before };
  try {
    return { answer: await send() };
  } catch (error) {
    if (error.code) throw error; // the database did answer: it was not saved
    console.error('No answer while saving:', error);
    const after = await look();
    if (after) return { found: after };
    throw Object.assign(new Error('This is not saved. Check your internet connection, then press Save again. The app looks first, and never saves it twice.', { cause: error }), { isOpen: true });
  }
}

/* ---- Saving ---- */

const me = async () => (await supabase.auth.getSession()).data.session?.user.id || null; // who writes it
const inParts = async (ids, ask) => { for (let i = 0; i < ids.length; i += 100) await get(ask(ids.slice(i, i + 100))); };
const removeRows = (table, ids) => inParts(ids, (some) => supabase.from(table).delete().in('id', some));
const putRows = (table, rows, keys) => inParts(rows, (some) => supabase.from(table).upsert(some, { onConflict: keys }));

// The amounts of one learner. Only what is different from their class is kept: { votehead_id,
// t1, t2, t3, notes }. What is the same again is taken off. before: their rows now.
export async function saveOwnFees({ schoolId, learnerId, year, rows, before }) {
  const userId = await me();
  await putRows('student_votehead_charges', rows.map((row) => ({ ...row, school_id: schoolId, student_id: learnerId, year, created_by: userId })), 'school_id,student_id,votehead_id,year');
  await removeRows('student_votehead_charges', before.filter((old) => !rows.some((row) => row.votehead_id === old.votehead_id)).map((old) => old.id));
}

// Puts learners in a fee category, or with null back to the ordinary fees. The new one goes in
// before the old one goes out: in between, a dropped line leaves both, and saving again puts
// that right.
export async function saveCategory({ schoolId, learnerIds, year, categoryId, terms }) {
  if (categoryId) {
    await putRows('student_fee_categories', learnerIds.map((id) => ({
      school_id: schoolId, student_id: id, category_id: categoryId, year, t1: terms.includes(1), t2: terms.includes(2), t3: terms.includes(3),
    })), 'student_id,category_id,year');
  }
  await inParts(learnerIds, (some) => {
    const old = supabase.from('student_fee_categories').delete().eq('school_id', schoolId).eq('year', year).in('student_id', some);
    return categoryId ? old.neq('category_id', categoryId) : old;
  });
  if (!categoryId) await inParts(learnerIds, (some) => supabase.rpc('clear_old_fee_category', { p_school_id: schoolId, p_student_ids: some }));
}

// Opening balances. changes: [{ learnerId, amount, mode }] for one votehead. Below 0: the
// learner paid ahead. 0: nothing from before.
export async function saveOpening({ schoolId, year, voteheadId, changes, balances, credits }) {
  const userId = await me();
  const base = ({ learnerId }) => ({ school_id: schoolId, student_id: learnerId, year, created_by: userId });
  const owing = changes.filter((one) => one.amount > 0);
  const ahead = changes.filter((one) => one.amount < 0);
  await putRows('student_opening_balances', owing.map((one) => ({ ...base(one), votehead_id: voteheadId, amount: one.amount, mode: one.mode })), 'school_id,student_id,votehead_id,year');
  await putRows('student_opening_credits', ahead.map((one) => ({ ...base(one), amount: -one.amount })), 'school_id,student_id,year');
  const noLonger = (rows, still) => rows.filter((row) => changes.some((one) => one.learnerId === row.student_id) && !still.some((one) => one.learnerId === row.student_id)).map((row) => row.id);
  await removeRows('student_opening_balances', noLonger(balances.filter((row) => row.votehead_id === voteheadId), owing));
  await removeRows('student_opening_credits', noLonger(credits, ahead));
}

/* ---- Invoices ---- */

export const STATUSES = {
  issued: { name: 'Not paid', tone: 'neutral' }, partially_paid: { name: 'Part paid', tone: 'warn' }, paid: { name: 'Paid', tone: 'good' }, cancelled: { name: 'Cancelled', tone: 'bad' },
};

// Worked out from what is settled: the database does not look again after a charge was added.
//   sums  of this invoice, from invoiceSums()
export const statusOf = (invoice, { paid, open }) => (invoice.status === 'cancelled' ? 'cancelled' : open <= CENT ? 'paid' : paid > CENT ? 'partially_paid' : 'issued');

const add = (amounts) => Object.values(amounts || {}).reduce((sum, amount) => sum + Number(amount), 0);
// invoiceSums(lines)(invoice id): what was billed, and what of it is settled: by money, and
// by discounts and bursaries.
export function invoiceSums(lines) {
  const byId = new Map(lines.map((line) => [line.invoice_id, line]));
  return (id) => { const line = byId.get(id); const [billed, cash, off] = [line?.billed, line?.cash, line?.concessions].map(add); return { billed, cash, off, paid: cash + off, open: billed - cash - off }; };
}

/* ---- Discounts and sponsors ---- */

export const KINDS = { discount: 'Discount', waiver: 'Waiver', credit_note: 'Credit note' };
export const SPONSORS = { cdf: 'CDF', county: 'County', ngo: 'Charity or NGO', individual: 'A person', school: 'The school', other: 'Other' };
