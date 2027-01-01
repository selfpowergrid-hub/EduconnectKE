// Food and other goods that a family brings in place of fees, for Finance. No database here: the print check
// reads this file. The rules are in supabase/migrations/20270126100000_stores_families.sql.
//
// A row is one delivery of get_store_fee_goods(): { name, day, state, lines: [{ name, quantity, cost, last }] }

import { amountOf } from './feeWork';
import { className, count, kes } from './format';
import { total } from './library';
import { printList, shortDay } from './printLibrary';
import { amountInWords, round } from './stores';

export const broughtOf = (line) => (line.unit ? amountInWords(line, line.quantity) : String(line.quantity));
export const broughtInWords = (lines) => lines.map((line) => `${line.name}, ${broughtOf(line)}`).join('; ');
// What a line is worth: as the store wrote it down, or else what the school paid for it the last time. '' when
// neither is known.
export const worthAt = (line) => (line.cost !== null ? line.cost : line.last ? round((line.last * line.quantity) / (line.pack_size || 1), 2) : null);
export const startOfWorth = (lines) => Object.fromEntries(lines.map((line) => [line.id, worthAt(line) === null ? '' : String(worthAt(line))]));
export const isWorthWrong = (text) => !(amountOf(text) >= 0) || amountOf(text) === null || amountOf(text) > 1e7;

const classOf = (one) => className(one.level_id, one.stream) || '';
const counted = (rows) => rows.filter((one) => one.state === 'counted');
export const countedInWords = (rows) => `${count(rows.length, 'delivery', 'deliveries')}, ${kes(total(counted(rows), (one) => one.amount))} counted as fees.`;
export const goodsSheet = (rows) => ({
  name: 'Goods instead of fees', headings: ['Learner', 'Admission number', 'Class', 'Came on', 'Goods received note', 'What', 'Counted as fees', 'Receipt', 'Booked as', 'Why not', 'Decided on', 'By', 'Amount'],
  rows: [...rows.map((one) => [one.name, one.adm_no || '', classOf(one), one.day, one.grn_no, broughtInWords(one.lines), one.state === 'counted' ? 'Yes' : 'No', one.receipt_no || '', one.account || '', one.reason || '', one.decided_on || '', one.decided_by || '', one.amount]), ['Together', ...Array(11).fill(''), total(counted(rows), (one) => one.amount)]],
});
export const printGoods = ({ school, logo, rows, year }) => printList({
  school, logo, corner: 'Finance', title: `Goods instead of fees in ${year}`, isWide: true, isCounted: true, isLong: rows.length > 30, about: countedInWords(rows),
  columns: [
    { label: 'Learner', value: (one) => one.name, under: (one) => [one.adm_no, classOf(one)].filter(Boolean).join(', ') },
    { label: 'Came on', is: 'code', value: (one) => shortDay(one.day), under: (one) => one.grn_no },
    { label: 'What', value: (one) => broughtInWords(one.lines) },
    { label: 'Receipt', is: 'code', value: (one) => one.receipt_no || 'None', under: (one) => one.account || one.reason || '' },
    { label: 'Decided', value: (one) => shortDay(one.decided_on), under: (one) => one.decided_by && `by ${one.decided_by}` },
    { label: 'Amount (KES)', is: 'num', value: (one) => one.amount },
  ],
  rows, all: { sum: 'Together', amount: total(counted(rows), (one) => one.amount) },
  sign: ['Accounts office (name, sign, date)', 'Head of institution (sign, stamp)'],
});
