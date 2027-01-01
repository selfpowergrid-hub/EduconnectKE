// Counting the stock again, writing off what is spoilt or gone, and handing the store over. No database here:
// the print check reads this file. The rules are in supabase/migrations/20270123100000.

import { amountOf } from './feeWork';
import { count, kes, longDate } from './format';
import { givenInWords } from './issues';
import { amountInWords, isEmptyStart, quantityOf, round, startForm, WHY } from './stores';

/* ---- A count ---- */

export const COUNT = { counting: { name: 'Being counted', tone: 'info' }, waiting: { name: 'Waits to be finished', tone: 'warn' }, done: { name: 'Finished', tone: 'good' }, void: { name: 'Taken back', tone: 'bad' } };
export const isOpen = (one) => ['counting', 'waiting'].includes(one.state);
export const whatOf = (one) => (one.kind && one.place ? `${one.kind} in ${one.place}` : one.kind || one.place || 'everything'); // what is counted
export const countName = (one) => `Count of ${whatOf(one)}`;
export const progressOf = (one) => `${one.counted} of ${count(one.items, 'item')} counted`;

export const isCounted = (line) => line.counted !== null;
export const isDifferent = (line) => !!line.differs; // not known yet: no
// '2 bags missing', '3 kg too many', 'Agrees'
export function differsInWords(line) {
  if (line.differs === null) return '–';
  return line.differs === 0 ? 'Agrees' : `${amountInWords(line, Math.abs(line.differs))} ${line.differs < 0 ? 'missing' : 'more'}`;
}
export const toneOf = (line) => (line.differs < 0 ? 'bad' : line.differs > 0 ? 'info' : 'good');
export const missingCost = (line) => (line.differs < 0 ? line.cost : null);
export const moreCost = (line) => (line.differs > 0 ? line.cost : null);
// What the lines come to: { differ, short, over, unpriced }. unpriced: how many of them have no known price.
export function sumsOf(lines) {
  const some = lines.filter(isDifferent);
  const sum = (of) => round(some.reduce((all, line) => all + (of(line) || 0), 0), 2);
  return { differ: some.length, short: sum(missingCost), over: sum(moreCost), unpriced: some.filter((line) => line.cost === null).length };
}
// '3 items differ: KES 400.00 missing, KES 50.00 more'. Of a count, or of sumsOf().
export function differenceInWords({ differ, short, over, unpriced }) {
  if (!differ) return 'Nothing differs';
  const worth = [short > 0 && `${kes(short)} missing`, over > 0 && `${kes(over)} more`].filter(Boolean).join(', ');
  return `${count(differ, 'item differs', 'items differ')}${worth ? `: ${worth}` : ''}${unpriced ? `${worth ? ', ' : ': '}${unpriced === differ ? 'the price is not known' : `${unpriced} without a known price`}` : ''}`;
}

/* ---- The boxes ---- */

export const countBoxes = (line) => { const { packs, loose } = startForm(line, isCounted(line) ? { quantity: line.counted, cost: null } : null); return { packs, loose }; };
export const isEmptyBoxes = (form) => isEmptyStart(form);
// null: nothing is typed. NaN is caught by wrongInBoxes().
export const countedIn = (line, form) => (isEmptyBoxes(form) ? null : round((line.pack ? quantityOf(form.packs) || 0 : 0) * (line.pack_size || 1) + (quantityOf(form.loose) || 0)));
export function wrongInBoxes(form, { isNeeded } = {}) {
  const wrong = {};
  if (form.packs.trim() && !(quantityOf(form.packs) >= 0)) wrong.packs = 'Type a number.';
  if (form.loose.trim() && !(quantityOf(form.loose) >= 0)) wrong.loose = 'Type a number.';
  if (isNeeded && isEmptyBoxes(form)) wrong.loose = 'Type how much there is, or 0.';
  return wrong;
}
// Someone typed something that is not saved yet.
export const isTouched = (line, form) => !!form && (Object.keys(wrongInBoxes(form)).length > 0 || countedIn(line, form) !== line.counted);

/* ---- Writing off ---- */

export const HOW = { destroyed: 'It is destroyed or thrown away', sold: 'It is sold', given: 'It is given away', gone: 'Nothing is left of it' };
export const OFF = { waiting: { name: 'Waits for a yes', tone: 'warn' }, done: { name: 'Written off', tone: 'neutral' }, void: { name: 'Taken back', tone: 'bad' } };
export const isLost = (why) => why === 'lost' || why === 'stolen'; // then there is nothing to sell or to throw away
// A line of the asset register says its number.
export const offInWords = (one) => givenInWords(one.lines.map((line) => (line.asset_no ? { ...line, name: `${line.name}, ${line.asset_no}:` } : line)));
export const whyInWords = (one) => WHY[one.why];
// 'It is sold to a farmer, for KES 1,500.00, receipt R 7'
export const howInWords = (one) => [`${HOW[one.how]}${one.to_whom ? ` to ${one.to_whom}` : ''}`, one.got !== null && `for ${kes(one.got)}`, one.receipt_no && `receipt ${one.receipt_no}`].filter(Boolean).join(', ');
export const valueInWords = (one) => (one.valued_at === null ? one.valued_by || '' : [kes(one.valued_at), one.valued_by].filter(Boolean).join(', by '));
export const namesIn = (text) => [...new Set(text.split(/[,;\n]/).map((name) => name.trim()).filter(Boolean))];

export function wrongInOff(form, today) {
  const isWrong = (key) => { const n = amountOf(form[key]); return n !== null && !(n >= 0); };
  const isOut = ['sold', 'given'].includes(form.how) && !isLost(form.why);
  return {
    ...(!form.why && { why: 'Say why.' }),
    ...(form.why && !isLost(form.why) && !form.how && { how: 'Say what happens to it.' }),
    ...(!(form.day && form.day <= today) && { day: 'Today, or an earlier day.' }),
    ...(isOut && isWrong('valued_at') && { valued_at: 'Such as 1500' }),
    ...(isOut && form.how === 'sold' && isWrong('got') && { got: 'Such as 1500' }),
  };
}
// For save_store_write_off(). What does not belong to what was chosen stays behind.
export function offRow(form) {
  const how = isLost(form.why) ? 'gone' : form.how;
  const isOut = how === 'sold' || how === 'given';
  return {
    day: form.day, why: form.why, how, to_whom: isOut ? form.to_whom : null, valued_at: isOut ? amountOf(form.valued_at) : null, valued_by: isOut ? form.valued_by : null,
    got: how === 'sold' ? amountOf(form.got) : null, receipt_no: how === 'sold' ? form.receipt_no : null, decided_by: namesIn(form.decided_by), note: form.note,
  };
}

/* ---- Handing the store over ---- */

// What is not finished on the day that someone else takes over the keys.
//   figures of get_store_figures(), requests of get_store_requests()
//   more     what is not finished elsewhere, such as in the asset register
export const openMatters = ({ items, figures, orders, requests, more = [] }) => [
  ...more,
  ...orders.map((one) => `Order ${one.lpo_no} of ${longDate(one.day)} with ${one.supplier} is still to come, or a part of it.`),
  ...requests.map((one) => `${one.req_no} of ${longDate(one.day)} waits for an order: ${givenInWords(one.lines.filter((line) => line.state === 'waiting'), 3)}.`),
  ...figures.counts.map((one) => `${one.count_no}, the count of ${whatOf(one)}, ${one.is_handed_in ? 'waits to be finished' : `is not finished: ${progressOf(one)}`}.`),
  ...(figures.write_offs.length ? [`${figures.write_offs.map((one) => one.off_no).join(', ')} ${figures.write_offs.length === 1 ? 'waits' : 'wait'} for a yes, so what is written off there is still in the list.`] : []),
  ...(items.some((one) => one.is_active && !one.is_counted) ? [`Never counted: ${items.filter((one) => one.is_active && !one.is_counted).map((one) => one.name).join(', ')}.`] : []),
];
