// The things in the store, in words and in the boxes of a form. No database here: the print check
// reads this file. The rules are in supabase/migrations/20270119100000.

import { amountOf } from './feeWork';
import { count, dayAfter, kes, longDate } from './format';

// What to choose from before a school has named its own. Any other word can be typed.
export const KINDS = ['Food', 'Stationery', 'Cleaning', 'Laboratory', 'Boarding', 'Uniform', 'Sport', 'Tools', 'Spares'];
export const UNITS = ['kg', 'litre', 'piece', 'packet', 'pair', 'roll', 'ream', 'bottle', 'tin', 'metre', 'set', 'dozen'];
export const PACKS = ['bag', 'box', 'carton', 'bale', 'crate', 'packet', 'tin', 'jerrycan', 'drum', 'bundle', 'ream', 'dozen'];
export const PLACES = ['Food store', 'General store'];
export const SOURCES = { supplier: 'From a supplier', bought: 'Bought with petty cash', farm: 'From the school farm', given: 'A gift', fees: 'From a family, instead of fees' }; // where a delivery comes from
export const WHY = { spoilt: 'Spoilt', expired: 'Expired', broken: 'Broken or worn out', lost: 'Lost', stolen: 'Stolen', unneeded: 'Not needed any more' }; // why it is written off
export const SOON = 30; // days before something expires, as in get_store_figures()

/* ---- Quantities ---- */

export const round = (n, places = 3) => Math.round((n + Number.EPSILON) * 10 ** places) / 10 ** places;

// 1110 -> '1,110', 0.5 -> '0.5'
export const figure = (n) => Number(n).toLocaleString('en-KE', { maximumFractionDigits: 3 });

// 'bag' -> 'bags', 'box' -> 'boxes', but 'kg' and 'dozen' stay as they are, and so does what someone
// typed as many: 'pieces'.
const SAME = /^(dozen|gross|.{1,2})$|s$/i;
export function many(word) {
  if (SAME.test(word) && !/ss$/i.test(word)) return word;
  if (/(ss|x|ch|sh|z)$/i.test(word)) return `${word}es`;
  if (/loaf$/i.test(word)) return word.replace(/f$/i, 'ves');
  return /[^aeiou]y$/i.test(word) ? `${word.slice(0, -1)}ies` : `${word}s`;
}
export const inUnits = (n, word) => `${figure(n)} ${Number(n) === 1 ? word : many(word)}`;

// How many full packs there are of a quantity, and what is loose: { packs: 12, loose: 30 }
export function inPacks(item, quantity) {
  if (!item.pack) return { packs: 0, loose: quantity };
  const packs = Math.floor(round(quantity / item.pack_size, 6));
  return { packs, loose: round(quantity - packs * item.pack_size) };
}
// 1110 kg of maize -> '12 bags and 30 kg'
export function amountInWords(item, quantity) {
  const { packs, loose } = inPacks(item, quantity);
  return [packs > 0 && inUnits(packs, item.pack), (loose > 0 || !packs) && inUnits(loose, item.unit)].filter(Boolean).join(' and ');
}
// 'bag of 90 kg', or '' when it comes in no pack.
export const packInWords = (item) => (item.pack ? `${item.pack} of ${inUnits(item.pack_size, item.unit)}` : '');
export const measureOf = (item) => item.pack || item.unit; // what a price is for

// What someone typed: '1,110' -> 1110. Nothing: null. Not a quantity, or more than three decimals: NaN.
export function quantityOf(text) {
  const typed = String(text ?? '').replace(/[,\s]/g, '');
  return typed === '' ? null : /^(\d+(\.\d{1,3})?|\.\d{1,3})$/.test(typed) ? Number(typed) : NaN;
}

/* ---- An item ---- */

// Without a level at which to order, it is low when it lasts for less than a week.
export const isLow = (item) => item.is_active && item.is_counted && (item.low_at === null ? (item.days ?? 7) < 7 : item.quantity <= item.low_at);
export const isGone = (item) => item.is_active && item.is_counted && item.quantity === 0;
export const isExpiring = (item, today) => item.is_active && item.quantity > 0 && !!item.expires_on && item.expires_on <= dayAfter(today, SOON);
export const isUncounted = (item) => item.is_active && !item.is_counted;
export const expiryInWords = (day, today) => `${day < today ? 'Expired on' : 'Expires on'} ${longDate(day)}`;

// What should be said about it, the worst first: [{ tone, words }]
export const signsOf = (item, today) => [
  !item.is_active && { tone: 'neutral', words: 'No longer used' },
  isUncounted(item) && { tone: 'info', words: 'Not counted yet' },
  isGone(item) ? { tone: 'bad', words: 'Nothing left' } : isLow(item) && { tone: 'warn', words: 'Running low' },
  isExpiring(item, today) && { tone: item.expires_on < today ? 'bad' : 'warn', words: expiryInWords(item.expires_on, today) },
].filter(Boolean);

// What a list of items is worth: { value, unpriced }. unpriced: how many have no price, so that they are
// not in it.
export function worthOf(items) {
  const there = items.filter((one) => one.is_counted && one.quantity > 0);
  return { value: round(there.reduce((sum, one) => sum + (one.value || 0), 0), 2), unpriced: there.filter((one) => one.value === null).length };
}
export const worthInWords = ({ value, unpriced }) => `Worth ${kes(value)}${unpriced ? `, without ${count(unpriced, 'item')} that ${unpriced === 1 ? 'has' : 'have'} no price` : ''}`;

// The names to choose from: those of the school first, then the usual ones that it does not have.
export const namesOf = (own, usual) => [...own, ...usual.filter((name) => !own.some((one) => one.toLowerCase() === name.toLowerCase()))];
export const usedWords = (items, key) => [...new Set(items.map((one) => one[key]).filter(Boolean))].sort((a, b) => a.localeCompare(b));

/* ---- The boxes ---- */

const typed = (n) => (n === null || n === undefined ? '' : String(n));
export const itemForm = (item) => ({
  name: item?.name || '', kind: item?.kind || '', place: item?.place || '', unit: item?.unit || '', pack: item?.pack || '', pack_size: typed(item?.pack_size), low_at: typed(item?.low_at),
  expires: !!item?.expires, note: item?.note || '', family_price: typed(item?.family_price),
});
export function wrongInItem(form) {
  const [size, low] = [quantityOf(form.pack_size), quantityOf(form.low_at)];
  return {
    ...(!form.name.trim() && { name: 'Type what it is.' }),
    ...(!form.kind.trim() && { kind: 'Choose the kind.' }),
    ...(!form.unit.trim() && { unit: 'Choose what it is counted in.' }),
    ...(form.pack.trim() && !(size > 0) && { pack_size: 'Type a number, such as 90.' }),
    ...(low !== null && !(low >= 0) && { low_at: 'Type a number, or leave it empty.' }),
    ...(amountOf(form.family_price) !== null && !(amountOf(form.family_price) > 0) && { family_price: 'Type an amount, or leave it empty.' }),
  };
}
// For save_store_items().
export const itemRow = (id, form, start) => ({
  id, name: form.name, kind: form.kind, place: form.place, unit: form.unit, pack: form.pack.trim() || null, pack_size: form.pack.trim() ? quantityOf(form.pack_size) : null,
  low_at: quantityOf(form.low_at), expires: form.expires, note: form.note, family_price: amountOf(form.family_price), ...(start && { start }),
});

// The boxes for what there is on the first day. was: a line of the ledger to put right.
export function startForm(item, was) {
  if (!was) return { packs: '', loose: '', price: '', expires_on: '' };
  const { packs, loose } = inPacks(item, was.quantity);
  return {
    packs: packs ? String(packs) : '', loose: loose || !packs ? String(loose) : '', expires_on: was.expires_on || '',
    price: was.cost === null || !was.quantity ? '' : String(round((was.cost / was.quantity) * (item.pack_size || 1), 2)),
  };
}
export const isEmptyStart = (form) => !form.packs.trim() && !form.loose.trim();
export function wrongInStart(form, { isNeeded } = {}) {
  const price = amountOf(form.price);
  return {
    ...(isNeeded && isEmptyStart(form) && { loose: 'Type how much there is, or 0.' }),
    ...(form.packs.trim() && !(quantityOf(form.packs) >= 0) && { packs: 'Type a number.' }),
    ...(form.loose.trim() && !(quantityOf(form.loose) >= 0) && { loose: 'Type a number.' }),
    ...(price !== null && !(price >= 0) && { price: 'Such as 4500' }),
  };
}
// { quantity, cost, expires_on } of what is typed. cost: of all of it together, null when no price is
// typed. was: the line as it is now. While its price is not typed over, the exact cost stays.
export function startOf(item, form, was) {
  const quantity = round((item.pack ? quantityOf(form.packs) || 0 : 0) * (item.pack_size || 1) + (quantityOf(form.loose) || 0));
  const price = amountOf(form.price);
  const isAsWas = was && was.cost !== null && was.quantity === quantity && form.price === startForm(item, was).price;
  return { quantity, cost: isAsWas ? was.cost : price === null || !quantity ? null : round((price * quantity) / (item.pack_size || 1), 2), expires_on: form.expires_on || null };
}

/* ---- The ledger ---- */

export const MOVES = { start: 'Counted at the start', delivery: 'Came in', issue: 'Given out', count: 'Counted again', write_off: 'Written off' };
// The side of the ledger that a line is on. A count that agrees is on neither of them.
export const isIn = (line) => line.quantity > 0 || line.kind === 'start';
export const isOut = (line) => line.quantity < 0;
// What is written beside a line. A delivery: its number, and who brought it. What went out: its voucher.
export const remarkOf = (line) => (line.kind === 'issue' ? [line.paper, line.what_for, line.book_no && `page ${line.book_no}`] : line.kind === 'count' ? [line.paper, `${figure(line.counted)} counted`, line.what_for] : line.kind === 'write_off' ? [line.paper, WHY[line.why]?.toLowerCase(), line.what_for] : [line.paper ? [line.paper, line.from || SOURCES[line.source]].join(', ') : MOVES[line.kind], line.expires_on && `expires ${longDate(line.expires_on)}`]).filter(Boolean).join(', ');
export const unitCost = (line) => (line.cost === null || !line.quantity ? null : round(line.cost / Math.abs(line.quantity), 2));

