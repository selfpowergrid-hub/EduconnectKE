import { amountOf } from './feeWork';

// The lines of a bill and of an order: how many, at what price, and what it costs together.

export const newLine = (values) => ({ id: crypto.randomUUID(), head: '', description: '', quantity: '1', price: '', amount: '', ...values });
export const isEmptyLine = (line) => !line.head && !line.description.trim() && !line.price.trim() && !line.amount.trim();

// "1,200.5", with up to three decimals: 2.125 kg. Not a number, or none: NaN.
const quantityOf = (text) => { const typed = String(text).replace(/[,\s]/g, ''); return /^(\d+(\.\d{1,3})?|\.\d{1,3})$/.test(typed) && Number(typed) > 0 ? Number(typed) : NaN; };
const cents = (amount) => Math.round((amount + Number.EPSILON) * 100) / 100;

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
export function readLines(lines, { needsHead }) {
  const wrong = {};
  const items = lines.filter((line, i) => i === 0 || !isEmptyLine(line)).map((line) => {
    const [quantity, amount, price] = [quantityOf(line.quantity), amountOf(line.amount), amountOf(line.price)];
    const found = {};
    if (needsHead && !line.head) found.head = 'Choose what it is';
    if (!line.description.trim()) found.description = 'Say what it is';
    if (!(quantity > 0)) found.quantity = 'A number, such as 2';
    if (!(amount > 0)) found.amount = 'Type the amount';
    if (Object.keys(found).length) wrong[line.id] = found;
    return { gl_account_id: line.head || null, description: line.description.trim(), quantity, unit_cost: price ?? cents(amount / quantity), amount };
  });
  return { items, wrong };
}

// The lines of an order, for the bill that comes from it.
export const linesOf = (items) => items.map((item) => newLine({
  head: item.gl_account_id || '', description: item.description, quantity: String(Number(item.quantity)), price: String(Number(item.unit_cost)), amount: String(Number(item.amount)),
}));
