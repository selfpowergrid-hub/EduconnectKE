// What goes out: the boxes to give something out, and a voucher in words. No database here: the print
// check reads this file. The rules are in supabase/migrations/20270121100000.

import { amountOf } from './feeWork';
import { className, kes, longDate } from './format';
import { amountInWords, inPacks, many, quantityOf, round } from './stores';

export const TAKERS = ['Kitchen', 'Boarding', 'Laboratory', 'Office', 'Cleaning', 'Workshop']; // before a school has named its own
export const KINDS_OF_TAKER = { staff: 'A member of staff', class: 'A class', learner: 'A learner', bus: 'A bus', sports: 'Sports' };

/* ---- A voucher that is there ---- */

export const isBack = (one) => one.to_kind === 'supplier'; // it went back to the supplier
// 'Kitchen', 'Grade 7 East', 'Sports'. Also for a line of the ledger.
export const toOf = (one) => (one.to_kind === 'class' ? className(one.level_id, one.to) : one.to_kind === 'sports' ? 'Sports' : one.to || (isBack(one) ? 'The supplier' : ''));
export const toInWords = (one) => (isBack(one) ? `Back to ${one.to || 'the supplier'}` : toOf(one));
// Where a line of the ledger went: to someone, or nowhere.
export const wentTo = (line) => (line.issue_id ? toInWords(line) : line.quantity >= 0 ? '' : line.kind === 'write_off' ? 'Written off' : line.kind === 'count' ? 'Missing in the count' : '');
export const givenOf = (line) => amountInWords(line, line.quantity);
// 'Maize 1 bag, Beans 20 kg and 1 more'
export function givenInWords(lines, most = 2) {
  const some = lines.slice(0, most).map((line) => `${line.name} ${givenOf(line)}`);
  return lines.length > most ? `${some.join(', ')} and ${lines.length - most} more` : some.join(', ');
}
// What the lines cost: { cost, unpriced }. unpriced: how many have no known price, and are not in it.
export const costsOf = (lines) => ({ cost: round(lines.reduce((sum, line) => sum + (line.cost || 0), 0), 2), unpriced: lines.filter((line) => line.cost === null).length });

/* ---- What the family of a learner pays for ---- */

// How it stands with it. The store asks, and Finance decides.
export const CHARGES = {
  to_charge: { name: 'Finance has to charge it', tone: 'info' },
  charged: { name: 'On the invoice', tone: 'good' },
  paid: { name: 'Paid', tone: 'good' },
  sent_back: { name: 'Finance does not charge it', tone: 'warn' },
};
export const moreOfCharge = ({ state, reason, invoice_no: invoice, day }) => (state === 'charged' ? [invoice, longDate(day)].filter(Boolean).join(', ') : reason || '');
export const payableIn = (lines) => round(lines.reduce((sum, line) => sum + (line.charge?.amount || 0), 0), 2);
// What goods in place of fees count for.
export const FEE_STATES = { waiting: { name: 'Waits for Finance', tone: 'info' }, counted: { name: 'Counted as fees', tone: 'good' }, declined: { name: 'Does not count as fees', tone: 'warn' } };
export const feesInWords = (fees) => ({ waiting: 'Finance has to say what it is worth', counted: `${kes(fees.amount || 0)}, receipt ${fees.receipt_no}`, declined: `It does not count: ${fees.reason}` })[fees.state] || '';

/* ---- Giving out ---- */

// pays: what the family pays for it. Until someone types there, it follows from the price of the item.
export const newGiven = (values) => ({ id: crypto.randomUUID(), item: '', packs: '', loose: '', kit: '', pays: '', isPaysTyped: false, ...values });
const text = (n) => (n ? String(n) : '');
export const boxesOf = (item, n) => { const { packs, loose } = inPacks(item, n); return { packs: text(packs), loose: text(loose) }; };

export const givenNow = (line, item) => round((item?.pack ? quantityOf(line.packs) || 0 : 0) * (item?.pack_size || 1) + (quantityOf(line.loose) || 0));
export const paysFor = (line, item) => (line.isPaysTyped ? line.pays : item?.family_price && givenNow(line, item) > 0 ? String(round(item.family_price * givenNow(line, item), 2)) : '');
export const isPaysWrong = (text) => { const amount = amountOf(text); return amount !== null && !(amount >= 0 && amount <= 1000000); };
export const isEmptyGiven = (line) => !line.item && !line.packs.trim() && !line.loose.trim();
// What is left of the item after all lines that have it. Below zero: there is not that much.
export const leftAfter = (item, lines) => round(item.quantity - lines.filter((one) => one.item === item.id).reduce((sum, one) => sum + givenNow(one, item), 0));

// isSports: the line can be a kind of kit there, which is counted in whole pieces.
export function wrongInGiven(line, item, lines, isSports) {
  const isNumber = (one) => !one.trim() || quantityOf(one) >= 0;
  const found = {
    ...(!item && { item: 'Choose the item.' }),
    ...(!isNumber(line.packs) && { packs: 'Type a number.' }), ...(!isNumber(line.loose) && { loose: 'Type a number.' }),
  };
  if (!item || found.packs || found.loose) return found;
  const now = givenNow(line, item);
  if (!(now > 0)) return { loose: 'Type how much.' };
  if (leftAfter(item, lines) < 0) return { loose: `There is only ${amountInWords(item, item.quantity)}.` };
  return isSports && line.kit && !Number.isInteger(now) ? { loose: 'Kit is counted in whole pieces.' } : {};
}

// The lines of another voucher, to type it again or to give the same again. What is not used any more is
// left out.
export const againOf = (issue, items) => issue.lines.flatMap((line) => { const item = items.find((one) => one.id === line.item_id && one.is_active && one.is_counted); return item ? [newGiven({ item: item.id, kit: line.kit_id || '', ...boxesOf(item, line.quantity), ...(line.charge && { pays: String(line.charge.amount), isPaysTyped: true }) })] : []; });

// For save_store_issue(). mayPay: the family of a learner can pay for it.
export const givenRow = (line, item, isSports, mayPay) => ({ item_id: item.id, quantity: givenNow(line, item), kit_id: isSports && line.kit ? line.kit : null, ...(mayPay && { pays: amountOf(paysFor(line, item)) || null }) });

/* ---- Back to the supplier ---- */

// How much of a line of a delivery can still go back.
export const canGoBack = (line) => (line.item_id ? round(line.delivered - line.rejected - (line.sent_back || 0)) : 0);
export const allBack = (line) => boxesOf(line, canGoBack(line));
export function wrongInBack(form, line) {
  if ([form.packs, form.loose].some((one) => one.trim() && !(quantityOf(one) >= 0))) return 'Type a number.';
  return givenNow(form, line) > canGoBack(line) ? `Only ${amountInWords(line, canGoBack(line))} can go back.` : '';
}

/* ---- Reports ---- */

// By who got it, or by item, the costliest first: [{ id, name, cost, unpriced, vouchers, ... }]
//   rows  the lines, each with the { issue } that it is of
export function gathered(rows, by) {
  const groups = new Map();
  rows.forEach((row) => {
    const id = by === 'item' ? row.item_id : `${row.issue.to_kind} ${toOf(row.issue)}`;
    if (!groups.has(id)) groups.set(id, { id, name: by === 'item' ? row.name : toOf(row.issue), row, rows: [] });
    groups.get(id).rows.push(row);
  });
  return [...groups.values()].map((one) => ({ ...one, ...costsOf(one.rows), vouchers: new Set(one.rows.map((row) => row.issue.id)).size, quantity: round(one.rows.reduce((sum, row) => sum + row.quantity, 0)) }))
    .sort((a, b) => b.cost - a.cost || a.name.localeCompare(b.name));
}

// The times to choose from: the last 30 days, then month by month. [{ id, name, from, to }]
export function monthsOf(today, dayAfter, most = 24) {
  const [year, month] = today.split('-').map(Number);
  const list = Array.from({ length: most }, (_, i) => {
    const [y, m] = [year + Math.floor((month - 1 - i) / 12), ((month - 1 - i) % 12 + 12) % 12 + 1];
    const id = `${y}-${String(m).padStart(2, '0')}`;
    return { id, name: new Date(`${id}-01T00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }), from: `${id}-01`, to: `${id}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}` };
  });
  return [{ id: 'days', name: 'The last 30 days', from: dayAfter(today, -29), to: today }, ...list];
}

export const loosely = (item) => (item.pack ? `Loose ${many(item.unit)}` : `How many ${many(item.unit)}`);
export const issueInWords = (one) => `${one.siv_no}, ${longDate(one.day)}`;
