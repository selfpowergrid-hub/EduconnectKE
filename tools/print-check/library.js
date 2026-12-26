// The library of the made-up school, and what the database works out from it: as in
// supabase/migrations/20261226150000_library.sql. Only the functions that read are here, for
// the printouts. Adding books is tried on a real database.

import { uuid } from './school.js';

const refuse = (message, code = '42501') => { throw Object.assign(new Error(message), { code }); };
const count = (rows, test) => rows.filter(test).length;
const isHere = (copy) => copy.state === 'in' || copy.state === 'out';

const TITLES = [
  // name, kind, subject, classes, author, publisher, ISBN, shelf, price
  ['Sample Biology, Book 3', 'textbook', 'BIOLOGY', ['f3'], 'A. Mwangi', 'Example Press', '9780306406157', 'A1', 720],
  ['Sample Biology, Book 4', 'textbook', 'BIOLOGY', ['f4'], 'A. Mwangi', 'Example Press', '', 'A1', 740],
  ['Sample Chemistry for Forms 3 and 4', 'textbook', 'CHEMISTRY', ['f3', 'f4'], 'B. Otieno', 'Example Press', '', 'A2', 810],
  ['Sample Mathematics, Grade 10', 'textbook', 'MATHEMATICS', ['g10'], 'C. Wafula & D. Njeri', 'Lakeside Books', '', 'A3', 690],
  ['Sample Mathematics, Grade 10: teacher’s guide', 'guide', 'MATHEMATICS', ['g10'], 'C. Wafula & D. Njeri', 'Lakeside Books', '', 'A3', null],
  ['The River Between Two Hills', 'set_book', 'ENGLISH', ['f3', 'f4'], 'E. Kamau', 'Lakeside Books', '', 'B1', 480],
  ['A Dictionary for Schools <new>', 'reference', 'Encyclopaedia and dictionary', [], '', 'Example Press', '', 'R1', 1250],
  ['The Lost Bicycle', 'library', 'Fiction', [], 'F. Achieng', '', '', 'C4', 350],
];
const DELIVERIES = [
  // number, day, source, before the app, from whom, delivery note, [[title, how many, price]], void
  ['BR-2026-0001', '2026-01-12', 'unknown', true, null, null, [[1, 60, null], [3, 45, null], [8, 2, null]]],
  ['BR-2026-0002', '2026-02-03', 'ministry', false, 'Sample County Transporters', 'DN 4471', [[1, 40, null], [2, 55, null], [4, 80, null], [5, 3, null]]],
  ['BR-2026-0003', '2026-02-20', 'bought', false, 'Bookshop & Sons', 'INV-88', [[6, 30, 460], [7, 2, 1250]]],
  ['BR-2026-0004', '2026-03-02', 'given', false, 'Old students', null, [[8, 5, 350]], 'Typed twice'],
];
const LEFT = [
  // title, how many, what happened, day, why
  [1, 4, 'worn_out', '2026-03-16', 'Pages missing'], [3, 2, 'lost', '2026-04-09', 'Not returned in Term 1'], [6, 3, 'sent_away', '2026-05-22', 'Lent for good to a school nearby'],
];

function fill(tables, { school_id, librarian }) {
  const at = (day) => `${day}T11:00:00+03:00`;
  tables.library_settings = [{ school_id, number_prefix: 'LIB-', next_number: 318 }];
  tables.library_titles = TITLES.map(([name, kind, subject, level_ids, author, publisher, isbn, shelf, price], i) => ({
    id: uuid('lbt', i + 1), school_id, kind, name, subject, level_ids, author: author || null, publisher: publisher || null, edition: null, published_year: null,
    isbn: isbn || null, call_number: null, shelf, price, notes: null, is_active: true, created_at: at('2026-01-12'), created_by: librarian,
  }));
  Object.assign(tables, { library_receipts: [], library_receipt_lines: [], library_copies: [], library_moves: [] });
  const move = (copy, day, kind, change, batch_id, reason = null) => tables.library_moves.push({
    id: uuid('lbm', tables.library_moves.length + 1), school_id, title_id: copy.title_id, copy_id: copy.id, batch_id, day, kind, change, reason, created_at: at(day), created_by: librarian,
  });
  let next = 1;
  DELIVERIES.forEach(([receipt_no, received_on, source, is_opening, from_whom, reference, lines, void_reason = null], i) => {
    const receipt = { id: uuid('lbr', i + 1), school_id, receipt_no, received_on, source, is_opening, from_whom, reference, note: null, is_void: !!void_reason, void_reason, voided_at: void_reason && at(received_on), voided_by: void_reason && librarian, created_at: at(received_on), created_by: librarian };
    tables.library_receipts.push(receipt);
    lines.forEach(([title, quantity, price], position) => {
      const numbers = Array.from({ length: quantity }, (_, n) => `LIB-${String(next + n).padStart(5, '0')}`);
      next += quantity;
      const title_id = uuid('lbt', title);
      const condition = is_opening ? 'good' : 'new';
      tables.library_receipt_lines.push({ id: uuid('lbl', tables.library_receipt_lines.length + 1), school_id, receipt_id: receipt.id, title_id, position: position + 1, quantity, price, condition, first_number: numbers[0], last_number: numbers.at(-1) });
      if (void_reason) return;
      numbers.forEach((number) => {
        const copy = { id: uuid('lbc', tables.library_copies.length + 1), school_id, title_id, receipt_id: receipt.id, number, is_marked: is_opening, condition, state: 'in' };
        tables.library_copies.push(copy);
        move(copy, received_on, 'received', 1, receipt.id);
      });
    });
  });
  LEFT.forEach(([title, many, kind, day, reason], i) => tables.library_copies.filter((copy) => copy.title_id === uuid('lbt', title)).slice(0, many).forEach((copy) => {
    copy.state = kind === 'lost' ? 'lost' : 'gone';
    move(copy, day, kind, -1, uuid('lbx', i + 1), reason);
  }));
}

export function createLibrary(tables, access) {
  const [school] = tables.school_registrations;
  const person = tables.staff.find((one) => one.app_role === 'bursar'); // who is the librarian here, see main.jsx
  if (!tables.library_titles) fill(tables, { school_id: school.id, librarian: person.auth_user_id });
  const may = (who) => { if (!access.can(who, 'library.see')) refuse('You may not do this in the Library of this school'); };
  const sees = (read) => (args, who) => { may(who); return read(args); };
  const nameOf = (id) => id && (tables.staff.find((one) => one.auth_user_id === id)?.full_name || 'The administrator');
  const receiptOf = (copy) => tables.library_receipts.find((one) => one.id === copy.receipt_id);
  const copyOf = new Map();
  const copyFor = (move) => { if (!copyOf.has(move.copy_id)) copyOf.set(move.copy_id, tables.library_copies.find((one) => one.id === move.copy_id)); return copyOf.get(move.copy_id); };
  const without = (row, ...keys) => Object.fromEntries(Object.entries(row).filter(([key]) => !keys.includes(key)));

  return {
    get_library_titles: sees(() => tables.library_titles.map((title) => {
      const copies = tables.library_copies.filter((one) => one.title_id === title.id);
      const stock = count(copies, isHere);
      const shelf = count(copies, (one) => one.state === 'in');
      return { ...without(title, 'school_id', 'created_by'), stock, shelf_count: shelf, out: stock - shelf, unmarked: count(copies, (one) => isHere(one) && !one.is_marked), left: copies.length - stock };
    }).sort((a, b) => (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1))),
    get_library_history: sees(({ p_title_id }) => {
      const groups = new Map();
      tables.library_moves.filter((one) => one.title_id === p_title_id).forEach((move) => {
        const id = move.batch_id + move.kind;
        const receipt = move.kind === 'received' ? receiptOf(copyFor(move)) : {};
        const row = groups.get(id) || { id, day: move.day, at: move.created_at, kind: move.kind, quantity: 0, change: 0, numbers: [], reason: move.reason, who: nameOf(move.created_by), receipt_id: receipt.id || null, receipt_no: receipt.receipt_no || null, source: receipt.source || null, is_opening: receipt.is_opening ?? null, from_whom: receipt.from_whom || null };
        row.quantity += 1;
        row.change += move.change;
        row.numbers.push(copyFor(move).number);
        groups.set(id, row);
      });
      return [...groups.values()].map((row) => ({ ...row, numbers: row.quantity <= 12 ? row.numbers : null })).sort((a, b) => (a.day < b.day ? 1 : -1));
    }),
    get_library_receipts: sees(() => tables.library_receipts.map((receipt) => ({
      ...without(receipt, 'school_id', 'created_by', 'voided_by'), who: nameOf(receipt.created_by), voided_by_name: nameOf(receipt.voided_by),
      lines: tables.library_receipt_lines.filter((one) => one.receipt_id === receipt.id).map((one) => ({ id: one.id, title_id: one.title_id, quantity: one.quantity, price: one.price, condition: one.condition, first: one.first_number, last: one.last_number })),
    })).sort((a, b) => (a.received_on < b.received_on ? 1 : -1))),
    get_library_stock: sees(({ p_from, p_to }) => tables.library_titles.map((title) => {
      const moves = tables.library_moves.filter((one) => one.title_id === title.id && one.day <= p_to).map((move) => { const receipt = receiptOf(copyFor(move)); return { ...move, source: receipt.source, isBefore: move.day < p_from || (receipt.is_opening && move.kind === 'received') }; });
      const sum = (test) => moves.filter(test).reduce((total, one) => total + one.change, 0);
      const now = (...kinds) => count(moves, (one) => !one.isBefore && kinds.includes(one.kind));
      return !moves.length ? null : {
        title_id: title.id, opening: sum((one) => one.isBefore), received: now('received'), back: now('found', 'corrected'), lost: now('lost'), worn_out: now('worn_out'), sent_away: now('sent_away'), missing: now('missing'), closing: sum(() => true),
        ...Object.fromEntries(['ministry', 'bought', 'given', 'unknown'].map((source) => [source, sum((one) => one.source === source)])),
      };
    }).filter(Boolean)),
    get_library_register: sees(({ p_from, p_to }) => tables.library_copies.map((copy) => {
      const receipt = receiptOf(copy);
      const line = tables.library_receipt_lines.find((one) => one.receipt_id === receipt.id && one.title_id === copy.title_id);
      const left = isHere(copy) ? null : tables.library_moves.findLast((one) => one.copy_id === copy.id && one.change < 0);
      return receipt.received_on < p_from || receipt.received_on > p_to ? null : [copy.number, copy.title_id, receipt.received_on, receipt.id, line.price, copy.condition, copy.state, left?.day || null, left?.kind || null];
    }).filter(Boolean)),
    get_library_figures: sees(({ p_today }) => {
      const copies = tables.library_copies;
      const used = tables.library_titles.filter((one) => one.is_active);
      const moves = tables.library_moves.filter((one) => one.day >= `${p_today.slice(0, 4)}-01-01` && one.day <= p_today);
      const latest = tables.library_receipts.filter((one) => !one.is_void).sort((a, b) => (a.created_at < b.created_at ? 1 : -1)).slice(0, 3).map((receipt) => {
        const lines = tables.library_receipt_lines.filter((one) => one.receipt_id === receipt.id);
        return { id: receipt.id, at: receipt.created_at, source: receipt.source, is_opening: receipt.is_opening, quantity: lines.reduce((total, one) => total + one.quantity, 0), titles: lines.length, title: tables.library_titles.find((one) => one.id === lines[0].title_id).name };
      });
      return {
        stock: count(copies, isHere), shelf: count(copies, (one) => one.state === 'in'), unmarked: count(copies, (one) => isHere(one) && !one.is_marked), titles: used.length, unpriced: count(used, (one) => one.price === null),
        received: count(moves, (one) => one.kind === 'received' && !receiptOf(copyFor(one)).is_opening), left: count(moves, (one) => one.change < 0) - count(moves, (one) => ['found', 'corrected'].includes(one.kind)), latest,
      };
    }),
  };
}
