// The library of the made-up school, and what the database works out from it: as in
// supabase/migrations/20261226150000_library.sql and 20261227100000_library_loans.sql. Only the
// functions that read are here, for the printouts. Changing something is tried on a real database.

import { finder } from '../../src/lib/library.js';
import { className } from '../../src/lib/format.js';
import { uuid } from './school.js';

const refuse = (message, code = '42501') => { throw Object.assign(new Error(message), { code }); };
const count = (rows, test) => rows.filter(test).length;
const isHere = (copy) => copy.state === 'in' || copy.state === 'out';

const nameOf = (student) => [student.first_name, student.last_name].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
const streamOf = (tables, student) => tables.streams.find((one) => one.id === student.stream_id);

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
const LOANS = [
  // title, class, day, admission numbers, and which of them brought it back, on which day
  [1, 'f3', '2026-02-10', ['1002', '1008', '1005', '1007', '1003'], ['1003', '2026-05-11']],
  [3, 'f3', '2026-02-10', ['1002', '1006', '1001', '1005', '1014', '1007', '1013', '1003', '1011']],
  [4, 'g10', '2026-02-11', ['1015', '1016', '1017', '1018', '1019', '1020']],
  [6, 'f3', '2026-02-24', ['1002', '1008', '1006', '1001', '1012', '1005', '1014', '1007', '1004', '1013', '1003', '1011', '1009']],
];
const SHARES = [[1, '1012', '1008', '2026-02-10']]; // title, who, with whom, since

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
  const learner = (adm_no) => tables.students.find((one) => one.adm_no === adm_no);
  Object.assign(tables, { learner_subjects: [], library_loans: [], library_sharers: [] });
  LOANS.forEach(([title, level_id, given_on, who, [back, ended_on] = []], i) => {
    const free = tables.library_copies.filter((copy) => copy.title_id === uuid('lbt', title) && copy.state === 'in');
    who.forEach((adm_no, n) => {
      const student = learner(adm_no);
      const isBack = adm_no === back;
      tables.library_loans.push({
        id: uuid('lbo', tables.library_loans.length + 1), school_id, title_id: free[n].title_id, copy_id: free[n].id, student_id: student.id, reader_name: nameOf(student), reader_no: adm_no, level_id, stream: streamOf(tables, student)?.name || null,
        given_on, year: Number(given_on.slice(0, 4)), given_batch: uuid('lbg', i + 1), given_at: at(given_on), given_by: librarian,
        ended_on: isBack ? ended_on : null, ended_how: isBack ? 'returned' : null, ended_batch: isBack ? uuid('lbe', i + 1) : null, ended_at: isBack ? at(ended_on) : null, ended_by: isBack ? librarian : null, found_on: null,
      });
      if (!isBack) free[n].state = 'out';
    });
  });
  SHARES.forEach(([title, who, other, since], i) => tables.library_sharers.push({
    id: uuid('lbs', i + 1), school_id, loan_id: tables.library_loans.find((one) => one.title_id === uuid('lbt', title) && one.reader_no === other).id, student_id: learner(who).id, since, until: null, batch_id: uuid('lbg', title), set_by: librarian,
  }));
}

export function createLibrary(tables, access) {
  const [school] = tables.school_registrations;
  const person = tables.staff.find((one) => one.app_role === 'bursar'); // who is the librarian here, see main.jsx
  if (!tables.library_titles) fill(tables, { school_id: school.id, librarian: person.auth_user_id });
  const may = (who) => { if (!access.can(who, 'library.see')) refuse('You may not do this in the Library of this school'); };
  const sees = (read) => (args, who) => { may(who); return read(args); };
  const staffName = (id) => id && (tables.staff.find((one) => one.auth_user_id === id)?.full_name || 'The administrator');
  const receiptOf = (copy) => tables.library_receipts.find((one) => one.id === copy.receipt_id);
  const copyOf = new Map();
  const copyFor = (move) => { if (!copyOf.has(move.copy_id)) copyOf.set(move.copy_id, tables.library_copies.find((one) => one.id === move.copy_id)); return copyOf.get(move.copy_id); };
  const copy = (id) => tables.library_copies.find((one) => one.id === id);
  const title = (id) => tables.library_titles.find((one) => one.id === id);
  const open = (test) => tables.library_loans.filter((one) => !one.ended_on && test(one));
  const readerOf = (loan) => ({ student_id: loan.student_id, name: loan.reader_name, adm_no: loan.reader_no, level_id: loan.level_id, stream: loan.stream, given_on: loan.given_on });
  const sharesOf = (test) => tables.library_sharers.filter((one) => !one.until).map((share) => ({ share, loan: tables.library_loans.find((one) => one.id === share.loan_id) })).filter(({ share, loan }) => !loan.ended_on && test(share, loan))
    .map(({ share, loan }) => ({ id: share.id, student_id: share.student_id, title_id: loan.title_id, title: title(loan.title_id).name, loan_id: loan.id, number: copy(loan.copy_id).number, with_id: loan.student_id, with_name: loan.reader_name, since: share.since }));
  const isChoice = (subject) => ['Optional', 'Elective'].includes(subject.type);
  const without = (row, ...keys) => Object.fromEntries(Object.entries(row).filter(([key]) => !keys.includes(key)));

  return {
    get_library_classes: sees(() => {
      const classes = new Map();
      tables.students.forEach((student) => {
        const key = `${student.level_id} ${student.stream_id}`;
        const row = classes.get(key) || { level_id: student.level_id, stream_id: student.stream_id, stream: streamOf(tables, student)?.name || null, learners: 0, readers: 0, books: 0, old: 0, without: 0 };
        const many = open((one) => one.student_id === student.id).length;
        Object.assign(row, { learners: row.learners + 1, readers: row.readers + (many > 0), books: row.books + many, without: row.without + !many });
        classes.set(key, row);
      });
      return [...classes.values()];
    }),
    get_library_class: sees(({ p_level_id, p_stream_id, p_year }) => {
      const students = tables.students.filter((one) => one.level_id === p_level_id && (!p_stream_id || one.stream_id === p_stream_id));
      const ids = new Set(students.map((one) => one.id));
      const subjects = tables.subjects.filter((one) => one.level_category === p_level_id);
      const chosen = new Set(subjects.filter(isChoice).map((one) => one.id));
      const marked = new Map(tables.marks.filter((one) => ids.has(one.student_id) && chosen.has(one.subject_id) && one.year === p_year).map((one) => [`${one.student_id} ${one.subject_id}`, { student_id: one.student_id, subject_id: one.subject_id }]));
      return {
        learners: students.map((one) => ({ id: one.id, name: nameOf(one), adm_no: one.adm_no, stream: streamOf(tables, one)?.name || null })).sort((a, b) => a.name.localeCompare(b.name)),
        loans: open((one) => ids.has(one.student_id)).map((one) => ({ id: one.id, student_id: one.student_id, title_id: one.title_id, number: copy(one.copy_id).number, given_on: one.given_on, batch_id: one.given_batch })),
        shares: sharesOf((share, loan) => ids.has(share.student_id) || ids.has(loan.student_id)),
        subjects: subjects.map((one) => ({ id: one.id, name: one.name, is_choice: isChoice(one) })).sort((a, b) => a.is_choice - b.is_choice || a.name.localeCompare(b.name)),
        takes: tables.learner_subjects.filter((one) => ids.has(one.student_id) && one.year === p_year).map(({ student_id, subject_id, takes }) => ({ student_id, subject_id, takes })),
        likely: [...marked.values()],
        shelf: Object.fromEntries(tables.library_titles.filter((one) => ['textbook', 'set_book'].includes(one.kind) && (!one.level_ids.length || one.level_ids.includes(p_level_id)))
          .map((one) => [one.id, tables.library_copies.filter((book) => book.title_id === one.id && book.state === 'in').map((book) => book.number)]).filter(([, numbers]) => numbers.length)),
      };
    }),
    get_library_reader: sees(({ p_student_id }) => {
      const student = tables.students.find((one) => one.id === p_student_id);
      return student ? {
        id: student.id, name: nameOf(student), adm_no: student.adm_no, level_id: student.level_id, stream_id: student.stream_id, stream: streamOf(tables, student)?.name || null, shares: sharesOf((share) => share.student_id === student.id),
        loans: tables.library_loans.filter((one) => one.student_id === student.id).map((one) => ({
          id: one.id, title_id: one.title_id, title: title(one.title_id).name, copy_id: one.copy_id, number: copy(one.copy_id).number, given_on: one.given_on, level_id: one.level_id, stream: one.stream, given_by: staffName(one.given_by), ended_on: one.ended_on, ended_how: one.ended_how, ended_by: staffName(one.ended_by), found_on: one.found_on,
          sharers: sharesOf((share, loan) => loan.id === one.id).map((share) => ({ id: share.id, student_id: share.student_id, name: nameOf(tables.students.find((other) => other.id === share.student_id)) })),
        })).sort((a, b) => !!a.ended_on - !!b.ended_on || (a.given_on < b.given_on ? 1 : -1)),
      } : null;
    }),
    get_library_copy: sees(({ p_copy_id }) => tables.library_loans.filter((one) => one.copy_id === p_copy_id).map((one) => ({ id: one.id, ...readerOf(one), given_at: one.given_at, ended_on: one.ended_on, ended_how: one.ended_how, found_on: one.found_on })).reverse()),
    get_library_readers: sees(({ p_title_id }) => Object.fromEntries(open((one) => one.title_id === p_title_id).map((one) => [one.copy_id, readerOf(one)]))),
    find_in_library: sees(({ p_text }) => {
      const words = p_text.toLowerCase().split(/\s+/).filter(Boolean);
      return {
        books: words.length !== 1 ? [] : finder(tables.library_copies)(p_text.trim()).slice(0, 8).map((book) => {
          const [loan] = open((one) => one.copy_id === book.id);
          return { copy_id: book.id, number: book.number, state: book.state, title_id: book.title_id, title: title(book.title_id).name, loan_id: loan?.id || null, ...(loan && readerOf(loan)) };
        }),
        learners: tables.students.filter((one) => words.length && words.every((word) => `${nameOf(one)} ${one.adm_no}`.toLowerCase().includes(word))).slice(0, 12)
          .map((one) => ({ id: one.id, name: nameOf(one), adm_no: one.adm_no, level_id: one.level_id, stream_id: one.stream_id, stream: streamOf(tables, one)?.name || null, books: open((loan) => loan.student_id === one.id).length })),
      };
    }),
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
        const row = groups.get(id) || { id, day: move.day, at: move.created_at, kind: move.kind, quantity: 0, change: 0, numbers: [], reason: move.reason, who: staffName(move.created_by), receipt_id: receipt.id || null, receipt_no: receipt.receipt_no || null, source: receipt.source || null, is_opening: receipt.is_opening ?? null, from_whom: receipt.from_whom || null };
        row.quantity += 1;
        row.change += move.change;
        row.numbers.push(copyFor(move).number);
        groups.set(id, row);
      });
      const own = tables.library_loans.filter((one) => one.title_id === p_title_id);
      [...own.map((one) => ['given', one.given_batch, one.given_on, one.given_at, one.given_by, one]), ...own.filter((one) => one.ended_how === 'returned').map((one) => ['returned', one.ended_batch, one.ended_on, one.ended_at, one.ended_by, one])].forEach(([kind, batch, day, when, who, loan]) => {
        const reason = className(loan.level_id, loan.stream);
        const id = batch + kind + reason;
        const row = groups.get(id) || { id, day, at: when, kind, quantity: 0, change: 0, numbers: [], reason, who: staffName(who), receipt_id: null, receipt_no: null, source: null, is_opening: null, from_whom: null };
        row.quantity += 1;
        row.numbers.push(copy(loan.copy_id).number);
        groups.set(id, row);
      });
      return [...groups.values()].map((row) => ({ ...row, numbers: row.quantity <= 12 ? row.numbers : null })).sort((a, b) => (a.day < b.day ? 1 : -1));
    }),
    get_library_receipts: sees(() => tables.library_receipts.map((receipt) => ({
      ...without(receipt, 'school_id', 'created_by', 'voided_by'), who: staffName(receipt.created_by), voided_by_name: staffName(receipt.voided_by),
      lines: tables.library_receipt_lines.filter((one) => one.receipt_id === receipt.id).map((one) => ({ id: one.id, title_id: one.title_id, quantity: one.quantity, price: one.price, condition: one.condition, first: one.first_number, last: one.last_number })),
    })).sort((a, b) => (a.received_on < b.received_on ? 1 : -1))),
    get_library_stock: sees(({ p_from, p_to }) => tables.library_titles.map((title) => {
      const moves = tables.library_moves.filter((one) => one.title_id === title.id && one.day <= p_to).map((move) => { const receipt = receiptOf(copyFor(move)); return { ...move, source: receipt.source, isBefore: move.day < p_from || (receipt.is_opening && move.kind === 'received') }; });
      const sum = (test) => moves.filter(test).reduce((total, one) => total + one.change, 0);
      const now = (...kinds) => count(moves, (one) => !one.isBefore && kinds.includes(one.kind));
      return !moves.length ? null : {
        title_id: title.id, opening: sum((one) => one.isBefore), received: now('received'), back: now('found', 'corrected'), lost: now('lost'), worn_out: now('worn_out'), sent_away: now('sent_away'), missing: now('missing'), closing: sum(() => true),
        out: count(tables.library_loans, (one) => one.title_id === title.id && one.given_on <= p_to && (!one.ended_on || one.ended_on > p_to)),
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
