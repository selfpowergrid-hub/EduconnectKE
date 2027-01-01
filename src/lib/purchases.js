import { amountOf } from './feeWork';
import { inUnits, many, packInWords } from './stores';

// The lines of a bill and of an order: how many, at what price, and what it costs together.

export const newLine = (values) => ({ id: crypto.randomUUID(), head: '', description: '', quantity: '1', price: '', amount: '', item: '', of: null, asked: null, ...values });
export const isEmptyLine = (line) => !line.head && !line.description.trim() && !line.price.trim() && !line.amount.trim();

// "1,200.5", with up to three decimals: 2.125 kg. Not a number, or none: NaN.
const quantityOf = (text) => { const typed = String(text).replace(/[,\s]/g, ''); return /^(\d+(\.\d{1,3})?|\.\d{1,3})$/.test(typed) && Number(typed) > 0 ? Number(typed) : NaN; };
const exact = (n) => Math.round((n + Number.EPSILON) * 1000) / 1000;
const cents = (amount) => Math.round((amount + Number.EPSILON) * 100) / 100;

/* ---- What a line is in the store ---- */

// An item can be bought in its packs or in its units: 'id pack' or 'id unit'.
export const itemChoices = (items) => items.flatMap((item) => [...(item.pack ? [{ value: `${item.id} pack`, label: `${item.name}, ${packInWords(item)}` }] : []), { value: `${item.id} unit`, label: item.pack ? `${item.name}, by the ${item.unit}` : `${item.name}, ${many(item.unit)}` }]);
// { item, size, word }: how many units are in one of the line, and what one is called.
export function storeOf(line, items) {
  const [id, by] = (line.item || '').split(' ');
  const item = id && items.find((one) => one.id === id);
  return item ? { item, size: by === 'pack' ? item.pack_size : 1, word: by === 'pack' ? item.pack : item.unit } : null;
}
// Someone chooses the item: it says what the line is, and what it was booked on before.
export function chooseItem(line, value, items, hasHead) {
  const next = { ...line, item: value };
  const [was, now] = [storeOf(line, items), storeOf(next, items)];
  const named = (one) => (one.item.pack && one.size === one.item.pack_size ? `${one.item.name}, ${packInWords(one.item)}` : one.item.name);
  if (!now) return next;
  return { ...next, ...((!line.description.trim() || (was && line.description === named(was))) && { description: named(now) }), ...(hasHead(now.item.head) && { head: now.item.head }) };
}

// Someone types in a line. From how many and the price comes the amount. Whoever types the
// amount leaves the price open: it follows from the amount when it is saved.
export function changeLine(line, values) {
  const next = { ...line, ...values };
  if ('amount' in values) return { ...next, price: '' };
  if (!('quantity' in values || 'price' in values)) return next;
  const [quantity, price] = [quantityOf(next.quantity), amountOf(next.price)];
  if (price === null) return next;
  return { ...next, amount: quantity > 0 && price >= 0 ? String(cents(quantity * price)) : '' };
}

export const totalOf = (lines) => cents(lines.reduce((sum, line) => sum + (amountOf(line.amount) || 0), 0));

// What is to be saved, and what is wrong: { line id: { head, description, quantity, amount } }.
// A line that is empty is left out. One that is half filled in is not: it says what is missing.
export function readLines(lines, { needsHead, items: things = [] }) {
  const wrong = {};
  const items = lines.filter((line, i) => i === 0 || !isEmptyLine(line)).map((line) => {
    const [quantity, amount, price] = [quantityOf(line.quantity), amountOf(line.amount), amountOf(line.price)];
    const found = {};
    const store = storeOf(line, things);
    if (needsHead && !line.head) found.head = 'Choose what it is';
    if (!line.description.trim()) found.description = 'Say what it is';
    if (!(quantity > 0)) found.quantity = 'A number, such as 2';
    if (!(amount > 0)) found.amount = 'Type the amount';
    if (Object.keys(found).length) wrong[line.id] = found;
    return { gl_account_id: line.head || null, description: line.description.trim(), quantity, unit_cost: price ?? cents(amount / quantity), amount, ...(store && { store_item_id: store.item.id, store_size: store.size, store_word: store.word }), ...(line.of && { order_item_id: line.of.id }), ...(line.asked && { request_line_id: line.asked }) };
  });
  return { items, wrong };
}

/* ---- A bill for an order ---- */

// The lines of an order, for a bill that comes from it: what was accepted and is on no bill yet, or
// else what was not billed yet.
//   items       the lines of the order. done: { line id: { billed } }, from get_goods_of()
//   deliveries  those that this bill is for
export function linesOf(items, { done = {}, deliveries = [], head = () => '' } = {}) {
  const came = (item) => deliveries.flatMap((one) => one.lines).filter((line) => line.order_item_id === item.id).reduce((sum, line) => sum + line.accepted, 0) / Number(item.store_size || 1);
  const isPart = deliveries.length > 0;
  const lines = items.map((item) => ({ item, n: exact(isPart ? came(item) : Number(item.quantity) - (done[item.id]?.billed || 0)) })).filter(({ n }) => n > 0);
  return lines.map(({ item, n }) => newLine({
    of: item, head: item.gl_account_id || head(item) || '', description: item.description, quantity: String(n), price: String(Number(item.unit_cost)), amount: String(n === Number(item.quantity) ? Number(item.amount) : cents(n * Number(item.unit_cost))),
  }));
}
// The lines of deliveries without an order, for the bill that charges for them.
export const linesFrom = (deliveries, items) => deliveries.flatMap((one) => one.lines).filter((line) => line.accepted > 0).map((line) => {
  const item = items.find((one) => one.id === line.item_id);
  const isPacks = item?.pack && exact(line.accepted / item.pack_size) === line.accepted / item.pack_size;
  const n = isPacks ? line.accepted / item.pack_size : line.accepted;
  const typed = newLine({ quantity: String(n), description: line.name, ...(line.cost > 0 && { price: String(cents(line.cost / n)), amount: String(line.cost) }) });
  return item ? chooseItem({ ...typed, description: '' }, `${item.id} ${isPacks ? 'pack' : 'unit'}`, items, (head) => !!head) : typed;
});

// The lines of an order for what a request of the store still waits for, at the price of the last time. In
// full packs where it comes out even.
export const linesAsked = (request, items) => request.lines.map((line) => {
  const item = items.find((one) => one.id === line.item_id);
  const isPacks = !!item?.pack && exact(line.quantity / item.pack_size) === line.quantity / item.pack_size;
  const [n, price] = [isPacks ? line.quantity / item.pack_size : line.quantity, line.price === null ? 0 : cents(line.price * (isPacks ? item.pack_size : 1))];
  const typed = newLine({ asked: line.id, quantity: String(n), description: item ? '' : line.name, ...(price > 0 && { price: String(price), amount: String(cents(price * n)) }) });
  return item ? chooseItem(typed, `${item.id} ${isPacks ? 'pack' : 'unit'}`, items, (head) => !!head) : typed;
});

// Whether all of the order is billed with these lines.
export const isAllBilled = (lines, items, done = {}) => items.every((item) => (done[item.id]?.billed || 0) + lines.filter((line) => line.of?.id === item.id).reduce((sum, line) => sum + (quantityOf(line.quantity) || 0), 0) >= Number(item.quantity) - 0.0005);

// Where the bill and the goods differ: ['Maize: 10 bags on the bill, 9 bags accepted']. Only what is an
// item of the store is compared.
export function besideGoods(lines, deliveries, items) {
  const all = new Map();
  const add = (item, key, n) => { const one = all.get(item.id) || { item, billed: 0, accepted: 0 }; one[key] = exact(one[key] + n); all.set(item.id, one); };
  lines.forEach((line) => {
    const store = line.of?.store_item_id ? { item: items.find((one) => one.id === line.of.store_item_id), size: Number(line.of.store_size) } : storeOf(line, items);
    if (store?.item) add(store.item, 'billed', (quantityOf(line.quantity) || 0) * store.size);
  });
  deliveries.flatMap((one) => one.lines).forEach((line) => { const item = items.find((one) => one.id === line.item_id); if (item) add(item, 'accepted', line.accepted); });
  const inWords = (item, n) => (item.pack && n > 0 && exact(n / item.pack_size) * item.pack_size === n ? inUnits(n / item.pack_size, item.pack) : inUnits(n, item.unit));
  return [...all.values()].filter((one) => Math.abs(one.billed - one.accepted) > 0.0005).map(({ item, billed, accepted }) => ({ id: item.id, isShort: accepted < billed, words: `${item.name}: ${inWords(item, billed)} on the bill, ${inWords(item, accepted)} accepted` }));
}
