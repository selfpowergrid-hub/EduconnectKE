// Opening balances from an Excel or CSV file: an admission number and an amount in each row.
// The library for Excel files is large, so it comes only when needed.

import { numberKey } from './learners';

const NUMBER = [/adm/, /\breg/, /index/];
const BALANCE = [/balance/, /\bbal\b/, /arrears/, /owed/, /owing/, /amount/, /\bfees?\b/];

const isSome = (cell) => String(cell ?? '').trim() !== '';
const isLike = (cell, words) => words.some((word) => word.test(String(cell ?? '').toLowerCase()));
// The first word in the list that a heading has wins: "Balance" before "Total fees".
const columnFor = (headings, words) => { for (const word of words) { const at = headings.findIndex((one) => isLike(one, [word])); if (at >= 0) return at; } return -1; };

// "KES 12,500" -> 12500. In brackets, with a minus or with CR after it: paid ahead, so below 0.
// null: no amount in it.
export function balanceIn(cell) {
  const text = String(cell ?? '').trim();
  const digits = text.replace(/[^0-9.]/g, '');
  if (!/\d/.test(digits) || /[a-z]/i.test(text.replace(/kes|ksh?s?\.?|\bcr\b|\bdr\b/gi, ''))) return null;
  const amount = Number(digits);
  if (!Number.isFinite(amount)) return null;
  return /^\(.*\)$|^[^\d]*-|-$|\bcr\b/i.test(text) ? -amount || 0 : amount;
}

// The sheets of a file. Each has its headings, its rows, and the two columns as far as they
// can be told. The best one comes first.
export async function readSheets(file) {
  const XLSX = await import('xlsx');
  const book = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  return book.SheetNames.map((name) => {
    const lines = XLSX.utils.sheet_to_json(book.Sheets[name], { header: 1, defval: '', raw: false });
    // There may be a title above the headings.
    let at = lines.slice(0, 25).findIndex((line) => line.some((cell) => isLike(cell, NUMBER)) && line.some((cell) => isLike(cell, BALANCE)));
    const isSure = at >= 0;
    if (!isSure) at = lines.findIndex((line) => line.some(isSome));
    const headings = (lines[at] || []).map((cell, i) => String(cell).trim() || `Column ${i + 1}`);
    return { name, headings, rows: at < 0 ? [] : lines.slice(at + 1).filter((line) => line.some(isSome)), number: columnFor(headings, NUMBER), balance: columnFor(headings, BALANCE), isSure };
  }).filter((sheet) => sheet.rows.length).sort((a, b) => b.isSure - a.isSure || b.rows.length - a.rows.length);
}

// Which learner each row is about.
//   found    [{ learner, amount }]      unknown, twice, unclear: admission numbers
export function matchBalances({ rows }, { number, balance }, learners) {
  const plain = (key) => key.replace(/^0+(?=.)/, ''); // Excel drops the zeros in front of 0045
  const byNumber = new Map();
  learners.forEach((one) => byNumber.set(plain(numberKey(one.adm_no)), one));
  learners.forEach((one) => byNumber.set(numberKey(one.adm_no), one)); // as it is written comes first
  const lines = rows.map((row) => ({ typed: String(row[number] ?? '').trim(), amount: balanceIn(row[balance]) })).filter((line) => line.typed)
    .map((line) => ({ ...line, learner: byNumber.get(numberKey(line.typed)) || byNumber.get(plain(numberKey(line.typed))) }));
  const times = new Map();
  lines.forEach(({ learner }) => learner && times.set(learner.id, (times.get(learner.id) || 0) + 1));
  const isTwice = (line) => line.learner && times.get(line.learner.id) > 1;
  return {
    found: lines.filter((line) => line.learner && line.amount !== null && !isTwice(line)),
    unknown: lines.filter((line) => !line.learner).map((line) => line.typed),
    twice: [...new Set(lines.filter(isTwice).map((line) => line.learner.adm_no))],
    unclear: lines.filter((line) => line.learner && line.amount === null && !isTwice(line)).map((line) => line.typed),
  };
}
