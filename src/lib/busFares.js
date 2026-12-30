// Fares of the school bus: how a rider stands with the fare of a term. No database here: the print
// check reads this file. The rules are in supabase/migrations/20270116100000.

import { className, count, kes, longDate } from './format';
import { total } from './library';

export const AT_ONCE = 300; // as many as charge_transport_fares() takes
export const termKey = ({ year, term }) => `${year}-${term}`;
export const termInWords = ({ year, term }) => `Term ${term} of ${year}`;
const at = ({ year, term }) => year * 3 + term;

// The terms to choose from: three back and three ahead, and the one that is open.
export const termsAround = (data) => [data.now.year - 1, data.now.year, data.now.year + 1].flatMap((year) => [1, 2, 3].map((term) => ({ year, term })))
  .filter((one) => Math.abs(at(one) - at(data.now)) <= 3 || termKey(one) === termKey(data));

export const isCharged = (one) => one.outcome === 'charged';
export const isWaiting = (one) => !one.outcome && one.is_riding;
export const left = (one) => (isCharged(one) ? Math.max(0, Number(one.amount) - Number(one.paid)) : 0);
// Everything is there to charge the fare as it is, and they do not pay for transport elsewhere.
export const isReady = (one) => isWaiting(one) && one.fare !== null && !!one.invoice_no && !one.twice;
// Why the fare cannot go on an invoice yet, or ''.
export const missing = (one) => (!isWaiting(one) ? '' : one.why_not === 'no_stop' ? 'No stop' : one.why_not === 'no_price' ? 'No price' : !one.invoice_no ? 'No invoice' : '');

// { label, tone, note } for the list.
export function standing(one) {
  if (one.outcome === 'excused') return { label: 'Does not pay', tone: 'neutral', note: one.reason || '' };
  if (!isCharged(one)) {
    const why = missing(one);
    if (why) return { label: why, tone: 'bad', note: { 'No stop': 'Transport has to say where they get on and off', 'No price': 'Their stop has no price in this term', 'No invoice': 'The invoice of this term is not made yet' }[why] };
    if (one.twice) return { label: 'Pays already', tone: 'warn', note: `${kes(one.twice.amount)} for “${one.twice.what}” on ${one.invoice_no}` };
    return { label: 'Not charged', tone: 'warn', note: '' };
  }
  const open = left(one);
  const note = [open > 0 && Number(one.paid) > 0 && `${kes(open)} to go`, one.day && `charged on ${longDate(one.day)}`, one.reason].filter(Boolean).join(', ');
  return open <= 0 ? { label: 'Paid', tone: 'good', note } : Number(one.paid) > 0 ? { label: 'Paid in part', tone: 'info', note } : { label: 'Not paid', tone: 'warn', note };
}

// How they ride now, when that is not what they were charged for.
export const changeInWords = (one) => (one.changed === 'gone' ? 'No longer on the bus' : one.changed ? `Now ${one.what}${one.fare === null ? ', without a price' : `, ${kes(one.fare)}`}` : '');

export const together = (rows) => ({ charged: total(rows.filter(isCharged), (one) => Number(one.amount)), paid: total(rows.filter(isCharged), (one) => Number(one.paid)), open: total(rows, left) });
export function sumInWords(rows) {
  const many = rows.filter(isCharged);
  const { charged, open } = together(rows);
  return many.length ? `${count(many.length, 'learner')} charged, ${kes(charged)} in all. ${open > 0 ? `${kes(open)} of it is still to be paid.` : 'All of it is paid.'}` : 'Nobody is charged yet.';
}

export const fareSheet = (rows, data, bus) => ({
  title: `Bus fares, ${bus ? `${bus}, ` : ''}${termInWords(data)}`, name: `Bus fares ${termKey(data)}`, headings: ['Name', 'Adm. no.', 'Class', 'Bus', 'How they ride', 'How it stands', 'Charged', 'Paid', 'Still to pay'],
  rows: [
    ...rows.map((one) => [one.name, one.adm_no, className(one.level_id, one.stream), one.bus || '', (isCharged(one) ? one.was_what : one.what) || '', standing(one).label, isCharged(one) ? Number(one.amount) : null, isCharged(one) ? Number(one.paid) : null, isCharged(one) ? left(one) : null]),
    ['Together', '', '', '', '', '', together(rows).charged, together(rows).paid, together(rows).open],
  ],
});

/* ---- The prices ---- */

const text = (amount) => (amount === null || amount === undefined ? '' : String(Number(amount)));
export const priceForm = (routes) => Object.fromEntries(routes.flatMap((route) => route.stops).map((stop) => [stop.id, { one_way: text(stop.one_way), both_ways: text(stop.both_ways) }]));
// Only the empty boxes are filled, so nothing that someone typed is lost.
export const filledFrom = (form, prices) => Object.fromEntries(Object.entries(form).map(([id, one]) => [id, { one_way: one.one_way || text(prices[id]?.one_way), both_ways: one.both_ways || text(prices[id]?.both_ways) }]));
export function filledDown(form, stops) {
  const first = (key) => stops.map((stop) => form[stop.id][key]).find((value) => value.trim()) || '';
  return { ...form, ...Object.fromEntries(stops.map(({ id }) => [id, { one_way: form[id].one_way || first('one_way'), both_ways: form[id].both_ways || first('both_ways') }])) };
}
