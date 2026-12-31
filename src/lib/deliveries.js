// What came in: the boxes to take in a delivery, and a delivery in words. No database here: the print
// check reads this file. The rules are in supabase/migrations/20270120100000.

import { amountOf } from './feeWork';
import { longDate } from './format';
import { amountInWords, figure, inPacks, inUnits, quantityOf, round } from './stores';

export const NOT_KEPT = 'none'; // in place of an item: it came, but it is not kept in the store
export const COMMITTEE = 3; // a chairperson and at least two others, in the Ministry's manual

/* ---- A delivery that is there ---- */

const inUnitsOf = (line, n) => (line.item_id ? amountInWords(line, n) : figure(n));
export const deliveredOf = (line) => inUnitsOf(line, line.delivered);
export const rejectedOf = (line) => inUnitsOf(line, line.rejected);
export const acceptedOf = (line) => inUnitsOf(line, round(line.delivered - line.rejected));
// As it stood on the order: '10 bags'.
export const orderedOf = (line) => (line.ordered === null || line.ordered === undefined ? '' : line.word ? inUnits(line.ordered, line.word) : figure(line.ordered));
// What one pack cost, or one unit of what comes in no pack. null: not known.
export const priceOf = (line) => { const n = line.delivered - line.rejected; return line.cost === null || !(n > 0) ? null : round((line.cost / n) * (line.pack_size || 1), 2); };
export const costOf = (lines) => round(lines.reduce((sum, line) => sum + (line.cost || 0), 0), 2);
// 'Maize 5 bags, Beans 2 bags and 1 more'
export function linesInWords(lines, most = 2) {
  const some = lines.slice(0, most).map((line) => `${line.name} ${line.delivered > line.rejected ? acceptedOf(line) : 'rejected'}`);
  return lines.length > most ? `${some.join(', ')} and ${lines.length - most} more` : some.join(', ');
}
// The same for Finance, which gets only what was accepted: '13 July 2026, delivery note 12, Maize 5 bags'
export const goodsInWords = ({ day, note_no: note, lines }) => [longDate(day), note && `delivery note ${note}`, linesInWords(lines.map((line) => ({ ...line, delivered: line.accepted, rejected: 0 })), 3)].filter(Boolean).join(', ');
export const toComeOf = (line) => (line.word ? inUnits(line.to_come, line.word) : figure(line.to_come));

/* ---- Taking one in ---- */

const EMPTY = { order: null, item: '', name: '', size: '', packs: '', loose: '', isBad: false, badPacks: '', badLoose: '', reason: '', price: '', isPriced: false, expires_on: '', before: '' };
const text = (n) => (n ? String(n) : '');
export const newTaken = (values) => ({ id: crypto.randomUUID(), ...EMPTY, ...values });

// What one of the order is called, when it is this much of the item.
export const wordFor = (item, size) => (size === 1 ? item.unit : item.pack && size === item.pack_size ? item.pack : 'pack');
// How much of the item is in one of the order. It is known once the order says what it is in the store.
export const isKnown = (line) => !!line.order?.item_id && line.order.item_id === line.item;
export const sizeOf = (line) => (isKnown(line) ? line.order.size : quantityOf(line.size));
// The price on the order, for one pack of the item.
const orderPrice = (line, item) => { const size = sizeOf(line); return line.order.price > 0 && size > 0 ? String(round((line.order.price / size) * (item.pack_size || 1), 2)) : ''; };

// The lines of an order, with room for what came of each.
export const takenOf = (order, items) => order.lines.filter((line) => line.to_come > 0).map((line) => {
  const item = items.find((one) => one.id === line.item_id);
  const taken = newTaken({ order: line, item: line.item_id || (line.accepted > 0 ? NOT_KEPT : '') });
  return item ? { ...taken, price: orderPrice(taken, item) } : taken;
});

// Someone types in a line.
export function changeTaken(line, values, items) {
  const next = { ...line, ...values, ...('price' in values && { isPriced: true }) };
  const item = items.find((one) => one.id === next.item);
  if ('item' in values && item) Object.assign(next, { size: next.order ? text(item.pack_size || 1) : '', ...(!item.expires && { expires_on: '' }), ...(!item.pack && { packs: '', badPacks: '' }) });
  if ('item' in values && !item) Object.assign(next, { packs: '', badPacks: '', price: '', before: '', expires_on: '' });
  if (('item' in values || 'size' in values) && item && next.order && !next.isPriced) next.price = orderPrice(next, item);
  if (!next.isBad) Object.assign(next, { badPacks: '', badLoose: '', reason: '' });
  return next;
}

// The boxes for all that was still to come.
export function allOf(line, item) {
  if (!item) return { loose: String(line.order.to_come) };
  const { packs, loose } = inPacks(item, round(line.order.to_come * (sizeOf(line) || 0)));
  return { packs: text(packs), loose: text(loose) };
}

const add = (item, packs, loose) => round((item?.pack ? quantityOf(packs) || 0 : 0) * (item?.pack_size || 1) + (quantityOf(loose) || 0));
// How much came and what it cost, in the unit of the item: { delivered, rejected, accepted, cost }
export function sumOfTaken(line, item) {
  const [delivered, rejected, price] = [add(item, line.packs, line.loose), line.isBad ? add(item, line.badPacks, line.badLoose) : 0, amountOf(line.price)];
  const accepted = round(delivered - rejected);
  return { delivered, rejected, accepted, cost: item && price >= 0 && price !== null && accepted > 0 ? round((price * accepted) / (item.pack_size || 1), 2) : null };
}
export const isEmptyTaken = (line) => ![line.packs, line.loose, line.badPacks, line.badLoose, line.name].some((one) => one.trim()) && (!!line.order || !line.item);

// How it stands beside the order, in the measure of the order: more or less than was still to come.
export function besideOrder(line, item) {
  if (!line.order) return null;
  const size = item ? sizeOf(line) : 1;
  if (!(size > 0)) return null;
  const more = round(sumOfTaken(line, item).accepted / size - line.order.to_come);
  const word = !item ? '' : isKnown(line) ? line.order.word : wordFor(item, size);
  return { more, inWords: word ? inUnits(Math.abs(more), word) : figure(Math.abs(more)) };
}

export function wrongInTaken(line, item) {
  const isNumber = (one) => !one.trim() || quantityOf(one) >= 0;
  const { delivered, rejected } = sumOfTaken(line, item);
  const price = amountOf(line.price);
  const found = {
    ...(!line.item && { item: 'Choose what it is in the store.' }),
    ...(line.item === NOT_KEPT && !line.order && !line.name.trim() && { name: 'Say what it is.' }),
    ...(item && line.order && !isKnown(line) && !(quantityOf(line.size) > 0) && { size: 'Type a number, such as 90.' }),
    ...(!isNumber(line.packs) && { packs: 'Type a number.' }), ...(!isNumber(line.loose) && { loose: 'Type a number.' }),
    ...(line.isBad && !isNumber(line.badPacks) && { badPacks: 'Type a number.' }), ...(line.isBad && !isNumber(line.badLoose) && { badLoose: 'Type a number.' }),
    ...(price !== null && !(price >= 0) && { price: 'Such as 4500' }),
    ...(item && !item.is_counted && !(line.before.trim() && quantityOf(line.before) >= 0) && delivered > rejected && { before: 'Type a number, or 0.' }),
  };
  if (!found.loose && !found.packs && !(delivered > 0)) found.loose = 'Type how much came.';
  if (line.isBad && !found.badLoose && !found.badPacks) {
    if (!(rejected > 0)) found.badLoose = 'Type how much.';
    else if (rejected > delivered) found.badLoose = 'That is more than came.';
    if (!line.reason.trim()) found.reason = 'Say why.';
  }
  return found;
}

// For save_store_delivery().
export function takenRow(line, item) {
  const { delivered, rejected, cost } = sumOfTaken(line, item);
  const size = item && line.order && !isKnown(line) ? quantityOf(line.size) : null;
  return {
    item_id: item?.id || null, order_item_id: line.order?.id || null, description: item ? null : line.name.trim() || line.order?.description, delivered, rejected, reason: rejected ? line.reason.trim() : null, cost,
    expires_on: line.expires_on || null, before: item && !item.is_counted ? quantityOf(line.before) : null, size, word: size ? wordFor(item, size) : null,
  };
}

// A delivery that was taken back, to be typed again: everything stands there, and only what was wrong
// is changed.
export const againOf = (delivery, order, items) => delivery.lines.map((line) => {
  const [item, on] = [items.find((one) => one.id === line.item_id), order?.lines.find((one) => one.id === line.order_item_id)];
  const boxes = (n) => { if (!line.item_id || !item) return ['', text(n)]; const { packs, loose } = inPacks(item, n); return [text(packs), text(loose)]; };
  const [[packs, loose], [badPacks, badLoose], price] = [boxes(line.delivered), boxes(line.rejected), priceOf(line)];
  return newTaken({
    order: on || null, item: line.item_id ? item?.id || '' : NOT_KEPT, name: line.item_id || on ? '' : line.name, packs, loose, isBad: line.rejected > 0, badPacks, badLoose, reason: line.reason || '', price: price === null ? '' : String(price), isPriced: true, expires_on: line.expires_on || '',
    size: on && item ? text(line.size || item.pack_size || 1) : '',
  });
});

// Who looked at it: the names that are ticked, and those that were typed, with a comma between them.
export const inspectorsOf = ({ present, others }) => [...new Set([...present, ...others.split(/[,;\n]/)].map((one) => one.trim()).filter(Boolean))];
export const committeeOf = (settings) => [settings.chair, ...settings.members].filter(Boolean);
export const inspectedInWords = (names) => (names.length ? names.join(', ') : 'nobody was named');
