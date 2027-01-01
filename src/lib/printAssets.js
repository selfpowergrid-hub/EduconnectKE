// What the asset register prints: the register, the list of one room, the sheet to check with and what a check found.
// No database here: the print check reads this file.

import { assetsInWords, assetSums, CHECK, checkName, CONDITIONS, foundInWords, FROM, gotInWords, grouped, isLooked, isOdd, placeInWords, resultInWords, stateBefore, stateFound, stateInWords, valueOf } from './assets';
import { count } from './format';
import { day as fullDay, printList, shortDay } from './printLibrary';
import { safe } from './printPeople';

// The last row has the total, and no price of its own.
const totalOf = (rows) => ({ sum: 'Everything together', quantity: '', price: null, total: assetSums(rows).value });
const together = (one) => (one.sum ? one.total : valueOf(one));
const named = (one) => [one.serial && `serial ${one.serial}`, one.holder].filter(Boolean).join(', ');
// What the Ministry asks of a register: the number, what it is, the day, the price, how many and how it is.
const registerColumns = (by) => [
  { label: 'Number', is: 'code', value: (one) => one.asset_no },
  { label: 'What it is', value: (one) => one.name, under: named },
  { label: by === 'kind' ? 'Room' : 'Kind', value: (one) => (by === 'kind' ? one.room || '' : one.kind), isSpare: true },
  { label: 'Came on', is: 'code', value: (one) => shortDay(one.got_on), isSpare: true },
  { label: 'How it came', value: gotInWords, isSpare: true },
  { label: 'How many', is: 'share', value: (one) => String(one.quantity) },
  { label: 'Condition', value: stateInWords },
  { label: 'Price of one', is: 'num', value: (one) => one.price },
  { label: 'Together (KES)', is: 'num', value: together },
];
const registerRows = (rows, by) => grouped(rows, by).flatMap(([name, some]) => [{ group: name, note: count(assetSums(some).things, 'thing') }, ...some]);

//   by      'room' or 'kind': what stands together
//   isRoom  it is the list of one room, to hang up there: then whoever answers for the room signs it
export const printRegister = ({ school, logo, rows, title, about, by, isRoom }) => printList({
  school, logo, corner: 'Asset register', title: `${title}, ${fullDay(new Date().toLocaleDateString('en-CA'))}`, about, isWide: !isRoom, isCounted: true, isLong: rows.length > 30,
  columns: registerColumns(by).filter((one) => !isRoom || !['Room', 'How it came'].includes(one.label)), rows: registerRows(rows, by), all: totalOf(rows),
  sign: isRoom ? ['Who answers for the room (name, sign, date)', 'Storekeeper (name, sign, date)'] : ['Storekeeper (name, sign, date)', 'Head of the school (name, sign, date)'],
});

export const registerSheet = (rows) => ({
  name: 'Asset register', headings: ['Number', 'What it is', 'Kind', 'Room', 'Who answers for it', 'How many', 'Condition', 'Broken', 'Missing', 'Price of one', 'Together (KES)', 'Came on', 'How it came', 'From whom', 'Receipt or delivery note', 'Serial number', 'Last checked', 'Note'],
  rows: rows.map((one) => [one.asset_no, one.name, one.kind, one.room || '', one.holder || '', one.quantity, one.quantity ? CONDITIONS[one.condition] || '' : 'Written off', one.broken, one.missing, one.price, valueOf(one), one.got_on || '', FROM[one.source] || '', one.from_whom || '', one.paper_no || '', one.serial || '', one.checked_on || '', one.note || '']),
});

// The sheet to take along, room by room. rows: the lines of a check
export const printAssetSheet = ({ school, logo, rows, title, about }) => printList({
  school, logo, corner: 'Asset register', title, about, isCounted: true, isLong: rows.length > 20,
  columns: [
    { label: 'Number', is: 'code', value: (line) => line.asset_no }, { label: 'What it is', value: (line) => line.name, under: named }, { label: 'On the list', is: 'share', value: (line) => String(line.quantity), under: stateBefore },
    { label: 'Found', is: 'space', value: () => '' }, { label: 'Good, fair, poor', is: 'space', value: () => '' }, { label: 'Broken', is: 'space', value: () => '' }, { label: 'Remarks', is: 'space', value: () => '' },
  ],
  rows: [...new Set(rows.map(placeInWords))].flatMap((room) => { const some = rows.filter((line) => placeInWords(line) === room); return [{ group: room, note: count(some.length, 'line') }, ...some]; }),
  sign: ['Checked by (name, sign, date)', 'Together with (name, sign, date)'],
});

const checkColumns = [
  { label: 'Number', is: 'code', value: (line) => line.asset_no }, { label: 'What it is', value: (line) => line.name, under: named }, { label: 'Room', value: (line) => line.room || '', isSpare: true },
  { label: 'On the register', is: 'share', value: (line) => String(line.quantity), under: stateBefore }, { label: 'Found', is: 'share', value: (line) => (isLooked(line) ? String(line.found) : ''), under: stateFound },
  { label: 'Difference', value: foundInWords }, { label: 'Note', value: (line) => line.note || '', isSpare: true },
];
// One check: first what differs, then what nobody looked at, then everything else.
export function printAssetCheck({ school, logo, one }) {
  const parts = [['What differs', one.lines.filter(isOdd)], ['Nobody looked at this', one.lines.filter((line) => !isLooked(line))], ['As on the register', one.lines.filter((line) => isLooked(line) && !isOdd(line))]].filter(([, rows]) => rows.length);
  const left = one.lines_all - one.checked;
  const state = { counting: 'It is not finished.', waiting: 'It is not finished yet, so the register is not changed.', done: one.finished_on && `Finished on ${fullDay(one.finished_on)}${one.finished_by ? ` by ${one.finished_by}` : ''}.`, void: `It was taken back, so it changed nothing. Reason: ${one.void_reason}.` }[one.state];
  return printList({
    school, logo, corner: `${safe(CHECK[one.state].name)}<br>${safe(one.check_no)}${one.state === 'void' ? '<br><span class="void">TAKEN BACK</span>' : ''}`, title: `${checkName(one)}, ${fullDay(one.day)}`, isCounted: true, isLong: one.lines.length > 30,
    about: [one.note && `${one.note}.`, one.checked_by.length ? `Looked at by ${one.checked_by.join(', ')}${one.checked_with ? `, with ${one.checked_with}` : ''}.` : '', `${count(one.checked, 'line')} looked at${left ? `, ${left} not` : ''}.`, `${resultInWords(one)}.`, state].filter(Boolean).join(' '),
    columns: checkColumns, rows: parts.length > 1 ? parts.flatMap(([name, rows]) => [{ group: name, note: count(rows.length, 'line') }, ...rows]) : one.lines,
    sign: ['Storekeeper (name, sign, date)', one.checked_with ? `Together with: ${one.checked_with} (sign, date)` : 'Together with (name, sign, date)', 'Head of the school (name, sign, date)'],
  });
}
export const checkSheet = (one) => ({
  name: 'Yearly check', headings: ['Check', 'Looked at on', 'Number', 'What it is', 'Kind', 'Room', 'Who answers for it', 'On the register', 'Found', 'Difference', 'Condition before', 'Condition now', 'Broken', 'Note'],
  rows: one.lines.map((line) => [one.check_no, line.day || '', line.asset_no, line.name, line.kind, line.room || '', line.holder || '', line.quantity, line.found, line.differs, CONDITIONS[line.was_condition] || '', CONDITIONS[line.condition] || '', isLooked(line) ? line.broken : null, line.note || '']),
});

// For the paper of handing over the store: the register as one more table, with room to write what was found.
export const handoverTable = (rows) => ({
  title: 'On the asset register', about: `${assetsInWords(rows)}.`, isCounted: true, isLong: rows.length > 20,
  columns: [
    { label: 'Number', is: 'code', value: (one) => one.asset_no }, { label: 'What it is', value: (one) => one.name, under: (one) => one.holder || '' }, { label: 'How many', is: 'share', value: (one) => String(one.quantity) }, { label: 'Condition', value: stateInWords },
    { label: 'Found', is: 'space', value: () => '' }, { label: 'Remarks', is: 'space', value: () => '' }, { label: 'Value (KES)', is: 'num', value: together },
  ],
  rows: registerRows(rows, 'room'), all: totalOf(rows),
});
