// How long things in the store last, what to order, and the requests to order. No database here: the print
// check reads this file. The rules are in supabase/migrations/20270122100000.

import { longDate, TERMS } from './format';
import { boxesOf, givenNow } from './issues';
import { amountInWords, inUnits, isGone, isLow, quantityOf, round } from './stores';

/* ---- How long it lasts ---- */

export const isKnown = (item) => item.days !== null && item.days !== undefined; // how long it lasts
export const termInWords = (term) => TERMS[term.term - 1];

export function lastsInWords(item) {
  if (item.quantity === 0) return 'Nothing left';
  if (!isKnown(item)) return '';
  return item.days === 0 ? 'Less than a day' : item.until ? longDate(item.until) : 'More than a year';
}
// '40 kg a day'. What is used little is said by the week, or for four weeks.
export function rateInWords(item) {
  if (!item.a_day) return '';
  const [n, time] = item.a_day >= 1 ? [item.a_day, 'a day'] : item.a_day * 7 >= 1 ? [item.a_day * 7, 'a week'] : [item.a_day * 28, 'in four weeks'];
  return `${inUnits(Math.max(round(n, n < 10 ? 1 : 0), 0.1), item.unit)} ${time}`;
}

// It is used up before the last day of the term, though there is something of it now.
export const isShort = (item, term) => !!term && item.is_active && item.is_counted && item.quantity > 0 && isKnown(item) && (item.days === 0 || (!!item.until && item.until < term.ends_on));
export const isWanting = (item) => isLow(item) || isGone(item);
export const isWaitedFor = (item) => item.coming > 0 || item.asked > 0; // someone did something about it

// The most urgent first: nothing left, then by how long it lasts, then those of which that is not known.
export const byNeed = (a, b) => (a.quantity > 0) - (b.quantity > 0) || (a.days ?? 1e6) - (b.days ?? 1e6) || a.name.localeCompare(b.name);
export const waitedInWords = (item) => [item.coming > 0 && `${amountInWords(item, item.coming)} on the way`, item.asked > 0 && `${amountInWords(item, item.asked)} asked for`].filter(Boolean).join(', ');

/* ---- How much to order ---- */

// For how long it should be enough. Days of the holidays are not counted.
export const spansOf = (term) => [
  ...(term ? [{ id: 'term', name: `Until the end of ${termInWords(term)}, ${longDate(term.ends_on)}`, words: `the time until the end of ${termInWords(term)}, ${longDate(term.ends_on)}`, days: term.day_count }] : []),
  { id: '2', name: 'Two weeks of school', words: 'two weeks of school', days: 14 }, { id: '4', name: 'Four weeks of school', words: 'four weeks of school', days: 28 }, { id: '13', name: 'A whole term', words: 'a whole term', days: 91 },
];
export const spanFor = (term) => (term && term.day_count >= 14 ? 'term' : '4');

// What is missing for so many days, rounded up to full packs, or to whole ones. Null: what is used is not
// known. 0: there is enough.
export function missingFor(item, days) {
  if (!item.a_day) return null;
  const n = item.a_day * days - (item.quantity || 0) - (item.coming || 0) - (item.asked || 0);
  const size = item.pack_size || 1;
  return n <= 0 ? 0 : round(Math.ceil(round(n / size, 6)) * size);
}
// What that would cost at the last price. Null: nothing is missing, or the price is not known.
export const aboutMissing = (item, days) => (missingFor(item, days) > 0 && item.price !== null ? round((item.price / (item.pack_size || 1)) * missingFor(item, days), 2) : null);

/* ---- The boxes ---- */

// A line of the window: { packs, loose, isTyped }. isTyped: someone typed over what the app says.
export const askedBoxes = (item, days) => { const n = missingFor(item, days); return { packs: '', loose: '', isTyped: false, ...(n > 0 && boxesOf(item, n)) }; };
export function wrongInAsked(line, item) {
  const wrong = {};
  if (item.pack && line.packs.trim() && !(quantityOf(line.packs) >= 0)) wrong.packs = 'Type a number.';
  if (line.loose.trim() && !(quantityOf(line.loose) >= 0)) wrong.loose = 'Type a number.';
  if (!Object.keys(wrong).length && !(givenNow(line, item) > 0)) wrong[item.pack ? 'packs' : 'loose'] = 'Type how much.';
  return wrong;
}

/* ---- A request ---- */

export const REQUEST = {
  waiting: { name: 'Waits for an order', tone: 'warn' }, part: { name: 'Part is ordered', tone: 'info' }, ordered: { name: 'Ordered', tone: 'info' }, done: { name: 'All came', tone: 'good' }, closed: { name: 'Not ordered', tone: 'neutral' }, void: { name: 'Taken back', tone: 'bad' },
};
export const isWaiting = (request) => ['waiting', 'part'].includes(request.state);
export const askedOf = (line) => amountInWords(line, line.quantity);
export function askedInWords(lines, most = 2) {
  const some = lines.slice(0, most).map((line) => `${line.name}, ${askedOf(line)}`).join('; ');
  return lines.length > most ? `${some}; and ${lines.length - most} more` : some;
}
// What it cost the last time, for one pack or one of its unit, and what all of it would cost now.
export const lastPrice = (line) => (line.price === null || line.price === undefined ? null : round(line.price * (line.pack_size || 1), 2));
export const aboutCost = (line) => (line.price === null || line.price === undefined ? null : round(line.price * line.quantity, 2));
export const aboutCosts = (lines) => ({ cost: round(lines.reduce((sum, line) => sum + (aboutCost(line) || 0), 0), 2), unpriced: lines.filter((line) => aboutCost(line) === null).length });
// What became of a line.
export function cameOf(line) {
  if (line.state === 'waiting') return { tone: 'warn', words: 'Waits' };
  if (line.state !== 'ordered') return { tone: 'neutral', words: 'Not ordered' };
  if (!(line.accepted > 0)) return { tone: 'info', words: 'On its way' };
  return line.to_come > 0 ? { tone: 'info', words: `${amountInWords(line, line.accepted)} came` } : { tone: 'good', words: 'It came' };
}
export const leftThen = (line) => (line.left_then === null ? 'not counted' : amountInWords(line, line.left_then));
