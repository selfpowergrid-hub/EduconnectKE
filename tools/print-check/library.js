// The library of the made-up school, and what the database works out from it: as in
// supabase/migrations/20261226150000_library.sql, 20261227100000_library_loans.sql,
// 20261228100000_library_years.sql, 20261229100000_library_follow_up.sql,
// 20261230100000_library_lending.sql and 20261231100000_library_count.sql. Only the functions that read are here, for the printouts. Changing something is tried on a real database.

import { finder } from '../../src/lib/library.js';
import { className, dayOf } from '../../src/lib/format.js';
import { byClass } from '../../src/lib/schoolLevels.js';
import { figuresOf } from '../../src/lib/stockCount.js';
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
const LOST = [
  // title, who had it, lost on, then what was decided: how, day, amount, why. The two of Chemistry are those of LEFT
  [3, '1009', '2026-04-09'], [3, '1010', '2026-04-09', 'charged', '2026-04-28', 800],
  [6, '1006', '2026-06-08'], [6, '1013', '2026-06-15', 'excused', '2026-06-22', null, 'Burnt in the dormitory'], [1, '1007', '2026-06-29', 'to_charge', '2026-07-06', 720],
];
const LENT = [
  // title, which copy, a learner or the place of someone in the list of staff, lent on, due on, back on
  [8, 1, '1003', '2026-03-10', '2026-03-24', '2026-03-31'], [8, 1, '1014', '2026-05-12', '2026-05-26', '2026-05-22'], [8, 1, '1002', '2026-06-20', '2026-07-04'], [8, 2, '1016', '2026-07-08', '2026-07-22'],
  [7, 1, '1002', '2026-04-28', '2026-05-12', '2026-05-12'], [7, 1, '1007', '2026-06-26', '2026-07-10'], [7, 2, 2, '2026-07-10', '2026-07-17'],
  [5, 1, 1, '2026-02-09', null], [5, 2, 4, '2026-02-09', null],
];
// Stock counts. One is going on, and nothing is changed by it. In the other the stock was left as it
// was, so that every other paper stays the same.
const COUNTS = [
  // name, started, finished, remark, and its titles:
  //   [title, how many were typed in or null, books that were seen: the place of each among its copies, remark]
  //   finished: [title, should be there, were there, missing, remark]
  ['All books, July 2026', '2026-07-13', null, null, [
    [1, null, []], [2, 56, []], [3, null, [2, 3, 4, 6, 10, 12, 13, 14, 15, 16, 17, 18, 19, 20], 'The rest is in the laboratory. To be counted on Friday'], [4, 71, []],
    [5, null, [3]], [6, null, [1, 4, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 29]], [7, null, []], [8, null, [1]],
  ]],
  ['Textbooks for Biology, April 2026', '2026-04-20', '2026-04-22', 'Counted by class, in the order of the shelves.', [[1, 92, 90, 2, 'Two are with the laboratory'], [2, 55, 55, 0], [3, 34, null, 0]]],
];
const SHARES = [[1, '1012', '1008', '2026-02-10']]; // title, who, with whom, since

// Reports of earlier years, as brought in from Excel: the class, its learners, and for each subject
// the books received, given out, returned and lost. The second Biology of 2025 does not add up.
const SUBJECTS = ['Mathematics', 'English', 'Biology', 'Chemistry'];
const YEARS = [
  [2025, [
    ['f3', 'East', 34, [[80, 34, 30, 2], [76, 34, 33, 0], [70, 30, 27, 1], [64, 28, 20, 5]]], ['f3', 'West', 36, [[80, 36, 31, 3], [76, 36, 34, 1], [70, 29, 28, 3], [64, 30, 27, 2]]],
    ['f4', '', 41, [[45, 41, 41, 0], [43, 41, 40, 1], [40, 38, 35, 2], [40, 37, null, null]]],
  ]],
  [2024, [['f3', '', 62, [[66, 62, 55, 4], [70, 62, 60, 2], [60, 51, 47, 4], [58, 49, 40, 8]]], ['f4', '', 38, [[42, 38, 36, 2], [40, 38, 38, 0], [40, 35, 33, 1], [38, 35, 31, 2]]]]],
];
const REMARKS = [
  // year, class, stream, kind, subject, text
  [2026, 'f3', 'East', 'textbook', 'BIOLOGY', 'More are on order from the Ministry'], [2026, 'f3', 'East', 'roll', '', 'Two learners joined in May.'],
  [2026, '', '', '', '', 'Books were given out in the second week of February.'], [2025, 'f4', '', 'textbook', 'Chemistry', 'The list of the returned books was lost'],
];

function fill(tables, { school_id, librarian }) {
  const at = (day) => `${day}T11:00:00+03:00`;
  tables.library_settings = [{ school_id, number_prefix: 'LIB-', next_number: 318, subject_order: null, loan_days: 14, loan_limit: null, staff_days: null }];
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
  Object.assign(tables, { learner_subjects: [], library_loans: [], library_sharers: [], library_losses: [], library_years: [], library_year_lines: [], library_remarks: [], library_counts: [], library_count_lines: [], library_count_copies: [] });
  if (!tables.students.length || !tables.staff.length) return; // ?empty=students, ?empty=staff: nobody has a book
  LOANS.forEach(([title, level_id, given_on, who, [back, ended_on] = []], i) => {
    const free = tables.library_copies.filter((copy) => copy.title_id === uuid('lbt', title) && copy.state === 'in');
    who.forEach((adm_no, n) => {
      const student = learner(adm_no);
      const isBack = adm_no === back;
      tables.library_loans.push({
        id: uuid('lbo', tables.library_loans.length + 1), school_id, title_id: free[n].title_id, copy_id: free[n].id, student_id: student.id, staff_id: null, is_staff: false, due_on: null, renewals: 0, reader_name: nameOf(student), reader_no: adm_no, level_id, stream: streamOf(tables, student)?.name || null,
        given_on, year: Number(given_on.slice(0, 4)), given_batch: uuid('lbg', i + 1), given_at: at(given_on), given_by: librarian,
        ended_on: isBack ? ended_on : null, ended_how: isBack ? 'returned' : null, ended_batch: isBack ? uuid('lbe', i + 1) : null, ended_at: isBack ? at(ended_on) : null, ended_by: isBack ? librarian : null, found_on: null,
      });
      if (!isBack) free[n].state = 'out';
    });
  });
  // The charge is not on the invoice itself, so that the papers of Finance stay as they are.
  LOST.forEach(([title, who, ended_on, outcome, day, amount = null, note = null], i) => {
    const student = learner(who);
    let loan = tables.library_loans.find((one) => one.title_id === uuid('lbt', title) && one.student_id === student.id);
    if (!loan) {
      const gone = tables.library_copies.find((copy) => copy.title_id === uuid('lbt', title) && copy.state === 'lost' && !tables.library_loans.some((one) => one.copy_id === copy.id));
      const other = tables.library_loans.find((one) => one.title_id === gone.title_id);
      loan = { ...other, id: uuid('lbo', tables.library_loans.length + 1), copy_id: gone.id, student_id: student.id, reader_name: nameOf(student), reader_no: who, stream: streamOf(tables, student)?.name || null };
      tables.library_loans.push(loan);
    } else {
      const copy = tables.library_copies.find((one) => one.id === loan.copy_id);
      copy.state = 'lost';
      move(copy, ended_on, 'lost', -1, uuid('lbw', i + 1));
    }
    Object.assign(loan, { ended_on, ended_how: 'lost', ended_batch: uuid('lbw', i + 1), ended_at: at(ended_on), ended_by: librarian });
    if (outcome) {
      const invoice = outcome === 'charged' ? tables.fee_invoices.find((one) => one.student_id === student.id && one.year === 2026 && one.term === 1) : null;
      tables.library_losses.push({ id: uuid('lbq', i + 1), school_id, loan_id: loan.id, outcome, day, amount, note, receipt_id: null, invoice_id: invoice?.id || null, item_id: null, batch_id: uuid('lbw', i + 1), set_at: at(day), set_by: librarian, asked_at: at(day), asked_by: librarian });
    }
  });
  // Library books, for some days. A book that staff keep has no day.
  LENT.forEach(([title, nth, who, given_on, due_on, ended_on = null], i) => {
    const copy = tables.library_copies.filter((one) => one.title_id === uuid('lbt', title))[nth - 1];
    const staff = typeof who === 'number' ? tables.staff[who] : null;
    const student = staff ? null : learner(who);
    tables.library_loans.push({
      id: uuid('lbo', tables.library_loans.length + 1), school_id, title_id: copy.title_id, copy_id: copy.id, student_id: student?.id || null, staff_id: staff?.id || null, is_staff: !!staff, due_on, renewals: 0,
      reader_name: staff ? staff.full_name : nameOf(student), reader_no: staff ? null : who, level_id: student?.level_id || null, stream: (student && streamOf(tables, student)?.name) || null, given_on, year: Number(given_on.slice(0, 4)), given_batch: uuid('lbd', i + 1), given_at: at(given_on), given_by: librarian,
      ended_on, ended_how: ended_on && 'returned', ended_batch: ended_on && uuid('lbd', i + 101), ended_at: ended_on && at(ended_on), ended_by: ended_on && librarian, found_on: null,
    });
    if (!ended_on) copy.state = 'out';
  });
  SHARES.forEach(([title, who, other, since], i) => tables.library_sharers.push({
    id: uuid('lbs', i + 1), school_id, loan_id: tables.library_loans.find((one) => one.title_id === uuid('lbt', title) && one.reader_no === other).id, student_id: learner(who).id, since, until: null, batch_id: uuid('lbg', title), set_by: librarian,
  }));
  COUNTS.forEach(([name, started, finished, note, titles], i) => {
    const one = { id: uuid('lba', i + 1), school_id, name, started_at: at(started), started_by: librarian, finished_at: finished && at(finished), finished_by: finished && tables.school_registrations[0].user_id, note };
    tables.library_counts.push(one);
    titles.forEach(([title, many, second, third, fourth]) => {
      const line = { count_id: one.id, title_id: uuid('lbt', title), quantity: many, note: third || null, is_left: false };
      if (finished) Object.assign(line, { quantity: second, expected: many, counted: second, missing: third, found: 0, back: 0, extra: 0, note: fourth || null, is_left: third > 0 });
      else {
        const copies = tables.library_copies.filter((copy) => copy.title_id === line.title_id);
        second.forEach((nth) => tables.library_count_copies.push({ count_id: one.id, title_id: line.title_id, copy_id: copies[nth - 1].id }));
      }
      tables.library_count_lines.push(line);
    });
  });
  YEARS.forEach(([year, classes], i) => {
    const kept = { id: uuid('lby', i + 1), school_id, year, origin: 'file', file_name: 'sample reports.xlsx', made_at: at('2026-01-20'), made_by: librarian };
    const line = (row) => tables.library_year_lines.push({ id: uuid('lbz', tables.library_year_lines.length + 1), school_id, year_id: kept.id, kind: 'textbook', subject: '', learners: null, received: null, ministry: null, once: null, once_ministry: null, issued: null, returned: null, lost: null, worn_out: null, found: null, again: null, shared: null, ...row });
    tables.library_years.push(kept);
    classes.forEach(([level_id, stream, learners, figures]) => {
      line({ level_id, stream, kind: 'roll', learners });
      figures.forEach(([received, issued, returned, lost], n) => line({ level_id, stream, subject: SUBJECTS[n], received, ministry: received, issued, returned, lost }));
    });
  });
  REMARKS.forEach(([year, level_id, stream, kind, subject, text], i) => tables.library_remarks.push({ id: uuid('lbk', i + 1), school_id, year, level_id, stream, kind, subject, text }));
}

export function createLibrary(tables, access) {
  const [school] = tables.school_registrations;
  const person = tables.staff.find((one) => one.app_role === 'bursar'); // who is the librarian here, see main.jsx. Nobody with ?empty=staff
  if (!tables.library_titles) fill(tables, { school_id: school.id, librarian: person?.auth_user_id || null });
  const may = (who) => { if (!access.can(who, 'library.see')) refuse('You may not do this in the Library of this school'); };
  const sees = (read) => (args, who) => { may(who); return read(args); };
  const staffName = (id) => id && (tables.staff.find((one) => one.auth_user_id === id)?.full_name || 'The administrator');
  const receiptOf = (copy) => tables.library_receipts.find((one) => one.id === copy.receipt_id);
  const copyOf = new Map();
  const copyFor = (move) => { if (!copyOf.has(move.copy_id)) copyOf.set(move.copy_id, tables.library_copies.find((one) => one.id === move.copy_id)); return copyOf.get(move.copy_id); };
  const copy = (id) => tables.library_copies.find((one) => one.id === id);
  const title = (id) => tables.library_titles.find((one) => one.id === id);
  const open = (test) => tables.library_loans.filter((one) => !one.ended_on && test(one));
  const readerOf = (loan) => ({ student_id: loan.student_id, staff_id: loan.staff_id, is_staff: loan.is_staff, name: loan.reader_name, adm_no: loan.reader_no, level_id: loan.level_id, stream: loan.stream, given_on: loan.given_on, due_on: loan.due_on });
  const isText = (loan) => ['textbook', 'set_book'].includes(title(loan.title_id).kind);
  const isLate = (loan, today) => !!loan.due_on && loan.due_on < today;
  const sharesOf = (test) => tables.library_sharers.filter((one) => !one.until).map((share) => ({ share, loan: tables.library_loans.find((one) => one.id === share.loan_id) })).filter(({ share, loan }) => !loan.ended_on && test(share, loan))
    .map(({ share, loan }) => ({ id: share.id, student_id: share.student_id, title_id: loan.title_id, title: title(loan.title_id).name, loan_id: loan.id, number: copy(loan.copy_id).number, with_id: loan.student_id, with_name: loan.reader_name, since: share.since }));
  const isChoice = (subject) => ['Optional', 'Elective'].includes(subject.type);
  const sum = (rows, key) => (rows.some((one) => one[key] !== null) ? rows.reduce((total, one) => total + (one[key] || 0), 0) : null);
  const key = (subject) => (subject || '').toLowerCase();
  const isGiven = (one) => ['textbook', 'set_book'].includes(one.kind);
  const thisYear = Number(LOANS[0][2].slice(0, 4));
  // What someone said, or else their marks: as library_takers().
  const takesIt = (student, subject_id) => tables.learner_subjects.find((one) => one.student_id === student.id && one.subject_id === subject_id)?.takes ?? tables.marks.some((one) => one.student_id === student.id && one.subject_id === subject_id && one.year === thisYear);
  // The lines of a year: kept, or counted now. As library_count_year(), for a year in which every
  // learner is still in the same class and every loan is of that class.
  const linesOf = (year) => {
    const kept = tables.library_years.find((one) => one.year === year);
    if (kept) return tables.library_year_lines.filter((one) => one.year_id === kept.id).map((one) => without(one, 'id', 'school_id', 'year_id'));
    if (year !== thisYear) return [];
    const none = { learners: null, received: null, ministry: null, once: null, once_ministry: null, issued: null, returned: null, lost: null, worn_out: null, found: null, again: null, shared: null };
    const classes = new Map(tables.students.map((one) => [`${one.level_id} ${one.stream_id}`, { level_id: one.level_id, stream: streamOf(tables, one)?.name || '', stream_id: one.stream_id }]));
    return [...classes.values()].sort((a, b) => (a.level_id + a.stream < b.level_id + b.stream ? -1 : 1)).flatMap(({ level_id, stream, stream_id }) => {
      const students = tables.students.filter((one) => one.level_id === level_id && one.stream_id === stream_id);
      const taught = tables.subjects.filter((one) => one.level_category === level_id);
      const titles = tables.library_titles.filter((one) => isGiven(one) && one.level_ids.includes(level_id));
      const lines = new Map([...taught.map((one) => ({ kind: 'textbook', subject: one.name })), ...titles].map((one) => [`${one.kind} ${key(one.subject)}`, { kind: one.kind, subject: one.subject }]));
      return [{ level_id, stream, kind: 'roll', subject: '', ...none, learners: students.length }, ...[...lines.values()].map(({ kind, subject }) => {
        const some = titles.filter((one) => one.kind === kind && key(one.subject) === key(subject));
        const copies = (rows) => tables.library_copies.filter((book) => rows.some((one) => one.id === book.title_id));
        const loans = tables.library_loans.filter((one) => some.some((other) => other.id === one.title_id) && one.level_id === level_id && (one.stream || '') === stream);
        const isMinistry = (book) => receiptOf(book).source === 'ministry';
        const once = some.filter((one) => one.level_ids[0] === level_id); // a book for two forms counts in the first
        const lesson = taught.find((one) => key(one.name) === key(subject));
        const takes = lesson && isChoice(lesson) ? students.filter((one) => takesIt(one, lesson.id)) : [];
        return {
          level_id, stream, kind, subject, ...none, learners: !lesson ? null : !isChoice(lesson) ? students.length : takes.length || null,
          received: copies(some).length, ministry: count(copies(some), isMinistry), once: copies(once).length, once_ministry: count(copies(once), isMinistry),
          issued: loans.length, returned: count(loans, (one) => one.ended_how === 'returned'), lost: count(loans, (one) => one.ended_how === 'lost'), worn_out: 0, found: 0, again: 0, shared: count(tables.library_sharers, (one) => loans.some((loan) => loan.id === one.loan_id)),
        };
      })];
    });
  };
  const allYears = () => [thisYear, ...tables.library_years.map((one) => one.year)];
  const inForms = (lines) => {
    const groups = new Map();
    lines.forEach((one) => { const id = `${one.level_id} ${one.kind} ${key(one.subject)}`; groups.set(id, [...(groups.get(id) || []), one]); });
    return [...groups.values()].map((rows) => ({
      level_id: rows[0].level_id, kind: rows[0].kind, subject: rows[0].subject, ...Object.fromEntries(['learners', 'issued', 'returned', 'lost'].map((one) => [one, sum(rows, one)])),
      received: rows[0].received, once: rows[0].once ?? rows[0].received, classes: count(rows, (one) => one.kind === 'roll'), unknown: count(rows, (one) => one.issued > 0 && one.returned === null && one.lost === null),
    }));
  };
  // Whom to call, for those who work in the library: as library_contact().
  const contactOf = (student) => {
    const [first] = tables.student_guardians.filter((one) => one.student_id === student.id && one.phone).sort((a, b) => !!b.is_primary - !!a.is_primary);
    return first ? { name: first.full_name, phone: first.phone } : null;
  };
  // The lost and worn out books, each with what became of it: as library_loss_rows().
  const lossesOf = (test) => tables.library_loans.filter((one) => ['lost', 'worn_out'].includes(one.ended_how) && test(one)).map((loan) => {
    const student = tables.students.find((one) => one.id === loan.student_id);
    const loss = tables.library_losses.find((one) => one.loan_id === loan.id);
    const { name, subject, price } = title(loan.title_id);
    return {
      id: loan.id, state: loan.found_on ? (loss?.outcome === 'charged' ? 'charge_back' : 'found') : loss?.outcome || (loan.ended_how === 'lost' ? 'open' : 'worn_out'), student_id: student.id, name: nameOf(student), adm_no: student.adm_no,
      level_id: student.level_id, stream_id: student.stream_id, stream: streamOf(tables, student)?.name || null, then_level_id: loan.level_id, then_stream: loan.stream,
      title_id: loan.title_id, title: name, subject, number: copy(loan.copy_id).number, price, given_on: loan.given_on, ended_on: loan.ended_on, how: loan.ended_how, said_by: staffName(loan.ended_by), found_on: loan.found_on,
      outcome: loss?.outcome || null, day: loss?.day || null, amount: loss?.amount ?? null, note: loss?.note || null, by: staffName(loss?.set_by) || null, asked_by: staffName(loss?.asked_by) || null,
      receipt_id: null, receipt_no: null, new_number: null, invoice_id: loss?.invoice_id || null, invoice_no: tables.fee_invoices.find((one) => one.id === loss?.invoice_id)?.invoice_no || null,
    };
  }).sort((a, b) => (a.ended_on < b.ended_on) - (a.ended_on > b.ended_on) || a.name.localeCompare(b.name) || a.title.localeCompare(b.title));
  const isUnsettled = (loss) => ['open', 'to_charge'].includes(loss.state);
  const mayCall = (who) => access.can(who, 'library.edit');
  // Loans with their reader and their book: as library_desk_rows().
  const deskRows = (test, who) => tables.library_loans.filter(test).map((loan) => {
    const student = tables.students.find((one) => one.id === loan.student_id);
    const { name, subject, kind, price } = title(loan.title_id);
    return {
      id: loan.id, is_staff: loan.is_staff, student_id: loan.student_id, staff_id: loan.staff_id, name: loan.reader_name, adm_no: loan.reader_no, job: tables.staff.find((one) => one.id === loan.staff_id)?.role || null, level_id: loan.level_id, stream_id: student?.stream_id || null, stream: loan.stream,
      title_id: loan.title_id, title: name, subject, kind, number: copy(loan.copy_id).number, price, given_on: loan.given_on, given_at: loan.given_at, due_on: loan.due_on, renewals: loan.renewals, ended_on: loan.ended_on, ended_how: loan.ended_how, ended_at: loan.ended_at,
      contact: mayCall(who) && student && !loan.ended_on && isLate(loan, dayOf()) ? contactOf(student) : null,
    };
  }).sort((a, b) => ((a.due_on || '9') < (b.due_on || '9') ? -1 : 1));
  const loansOf = (test) => tables.library_loans.filter(test).map((one) => ({
    id: one.id, title_id: one.title_id, title: title(one.title_id).name, kind: title(one.title_id).kind, copy_id: one.copy_id, number: copy(one.copy_id).number, given_on: one.given_on, due_on: one.due_on, renewals: one.renewals, level_id: one.level_id, stream: one.stream, given_by: staffName(one.given_by), ended_on: one.ended_on, ended_how: one.ended_how, ended_by: staffName(one.ended_by), found_on: one.found_on,
    sharers: sharesOf((share, loan) => loan.id === one.id).map((share) => ({ id: share.id, student_id: share.student_id, name: nameOf(tables.students.find((other) => other.id === share.student_id)) })),
  })).sort((a, b) => !!a.ended_on - !!b.ended_on || (a.given_on < b.given_on ? 1 : -1));
  // The titles of a count with their books and figures: as library_count_rows() and _books(), for a
  // count during which nothing else happens.
  const countLines = (one) => tables.library_count_lines.filter((line) => line.count_id === one.id).map((line) => {
    const seen = new Set(tables.library_count_copies.filter((row) => row.count_id === one.id && row.title_id === line.title_id).map((row) => row.copy_id));
    const said = { title_id: line.title_id, quantity: line.quantity, typed_by: line.quantity === null ? null : staffName(one.started_by), note: line.note, is_left: line.is_left };
    if (one.finished_at) return { line: { ...said, seen: 0, ...Object.fromEntries(['expected', 'counted', 'missing', 'found', 'back', 'extra'].map((key) => [key, line[key]])) } };
    const copies = tables.library_copies.filter((book) => book.title_id === line.title_id);
    const letters = copies.map((book) => (seen.has(book.id) ? (book.state === 'in' ? 'H' : book.state === 'out' ? 'B' : 'F') : book.state === 'in' ? 'm' : book.state === 'out' ? 'o' : 'l'));
    const figures = figuresOf({ ...line, is_typed: false }, letters);
    return { line: { ...said, ...without(figures, 'isTurned') }, books: { title_id: line.title_id, numbers: copies.map((book) => book.number), states: letters.join('') }, special: copies.filter((_, i) => 'BF'.includes(letters[i])) };
  });
  const countOf = (one) => ({ id: one.id, name: one.name, started_at: one.started_at, started_by: staffName(one.started_by), finished_at: one.finished_at, finished_by: staffName(one.finished_by) });
  const seesMoney = (read) => (args, who) => { if (!access.can(who, 'finance.see')) refuse('You may not do this in the Library of this school'); return read(args); };
  const without = (row, ...keys) => Object.fromEntries(Object.entries(row).filter(([key]) => !keys.includes(key)));

  return {
    get_library_classes: sees(() => {
      const classes = new Map();
      tables.students.forEach((student) => {
        const key = `${student.level_id} ${student.stream_id}`;
        const row = classes.get(key) || { level_id: student.level_id, stream_id: student.stream_id, stream: streamOf(tables, student)?.name || null, learners: 0, readers: 0, books: 0, old: 0, late: 0, without: 0 };
        const own = open((one) => one.student_id === student.id);
        const many = own.length;
        Object.assign(row, { learners: row.learners + 1, readers: row.readers + (many > 0), books: row.books + many, late: row.late + count(own, (one) => isLate(one, dayOf())), without: row.without + !own.some(isText) });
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
        loans: open((one) => ids.has(one.student_id)).map((one) => ({ id: one.id, student_id: one.student_id, title_id: one.title_id, number: copy(one.copy_id).number, given_on: one.given_on, due_on: one.due_on, batch_id: one.given_batch })),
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
        loans: loansOf((one) => one.student_id === student.id),
      } : null;
    }),
    get_library_staff: sees(({ p_staff_id }) => {
      const person = tables.staff.find((one) => one.id === p_staff_id);
      return person ? { id: person.id, name: person.full_name, job: person.role, is_staff: true, loans: loansOf((one) => one.staff_id === person.id), shares: [], lost: [] } : null;
    }),
    get_library_desk: (args, who) => {
      if (!mayCall(who)) refuse('You may not do this in the Library of this school');
      const today = dayOf();
      return {
        late: deskRows((one) => !one.ended_on && isLate(one, today), who), today: deskRows((one) => (one.due_on || one.is_staff) && [one.given_on, one.ended_on].includes(today), who), lent: open((one) => one.due_on).length,
        loan_days: tables.library_settings[0].loan_days, loan_limit: tables.library_settings[0].loan_limit, staff_days: tables.library_settings[0].staff_days,
      };
    },
    get_library_lent: ({ p_show }, who) => {
      may(who);
      return deskRows((one) => !one.ended_on && (p_show === 'staff' ? one.is_staff : one.due_on && (p_show === 'lent' || isLate(one, dayOf()))), who);
    },
    get_library_reading: sees(({ p_from, p_to }) => {
      const lent = tables.library_loans.filter((one) => one.given_on >= p_from && one.given_on <= p_to && ['library', 'reference'].includes(title(one.title_id).kind));
      const some = (rows, key) => [...new Set(rows.map((one) => one[key]).filter(Boolean))];
      const own = lent.filter((one) => !one.is_staff);
      const back = lent.filter((one) => one.ended_how === 'returned');
      const classes = new Map(tables.students.map((one) => [`${one.level_id} ${one.stream_id}`, { level_id: one.level_id, stream: streamOf(tables, one)?.name || null, stream_id: one.stream_id }]));
      return {
        titles: some(lent, 'title_id').map((id) => { const rows = lent.filter((one) => one.title_id === id); return { title_id: id, times: rows.length, learners: some(rows, 'student_id').length, staff: count(rows, (one) => one.is_staff) }; }),
        classes: [...classes.values()].map(({ level_id, stream, stream_id }) => { const rows = own.filter((one) => one.level_id === level_id && one.stream === stream); return { level_id, stream, learners: count(tables.students, (one) => one.level_id === level_id && one.stream_id === stream_id), readers: some(rows, 'student_id').length, times: rows.length }; }).sort(byClass),
        readers: some(own, 'student_id').map((id) => { const rows = own.filter((one) => one.student_id === id); return { student_id: id, name: rows[0].reader_name, adm_no: rows[0].reader_no, level_id: rows[0].level_id, stream: rows[0].stream, times: rows.length }; }).sort((a, b) => b.times - a.times || a.name.localeCompare(b.name)),
        staff: { times: lent.length - own.length, readers: some(lent, 'staff_id').length }, back: back.length, back_late: count(back, (one) => one.ended_on > one.due_on),
      };
    }),
    get_library_standing: (args, who) => {
      may(who);
      const { p_level_id, p_stream_id, p_student_id, p_only } = args;
      return tables.students.filter((one) => (!p_level_id || one.level_id === p_level_id) && (!p_stream_id || one.stream_id === p_stream_id) && (!p_student_id || one.id === p_student_id)).map((student) => {
        const out = open((one) => one.student_id === student.id && (p_only !== 'old' || (!one.due_on && one.year < thisYear)) && (p_only !== 'late' || isLate(one, dayOf()))).map((one) => ({ id: one.id, title_id: one.title_id, title: title(one.title_id).name, number: copy(one.copy_id).number, given_on: one.given_on, due_on: one.due_on })).sort((a, b) => a.title.localeCompare(b.title));
        const lost = lossesOf((one) => one.student_id === student.id);
        return {
          id: student.id, name: nameOf(student), adm_no: student.adm_no, level_id: student.level_id, stream_id: student.stream_id, stream: streamOf(tables, student)?.name || null,
          contact: mayCall(who) && (out.length || lost.some(isUnsettled)) ? contactOf(student) : null, out, lost,
        };
      }).filter((one) => !p_only || one.out.length).sort((a, b) => byClass(a, b) || a.name.localeCompare(b.name));
    },
    get_library_losses: (args, who) => {
      may(who);
      return lossesOf(() => true).filter((one) => isUnsettled(one) || one.state === 'charge_back' || Number(one.ended_on.slice(0, 4)) === args.p_year)
        .map((one) => (mayCall(who) && isUnsettled(one) ? { ...one, contact: contactOf(tables.students.find((other) => other.id === one.student_id)) } : one));
    },
    get_library_follow_up: sees(({ p_today }) => {
      const out = open(() => true);
      const old = out.filter((one) => !one.is_staff && !one.due_on && one.year < Number(p_today.slice(0, 4)));
      const late = out.filter((one) => isLate(one, p_today));
      const losses = lossesOf(() => true);
      const undecided = losses.filter((one) => one.state === 'open');
      const readers = (rows) => new Set(rows.map((one) => one.student_id).filter(Boolean)).size;
      return {
        out: out.length, readers: readers(out), old: old.length, old_readers: readers(old), staff: count(out, (one) => one.is_staff), lent: count(out, (one) => one.due_on), late: late.length, late_readers: new Set(late.map((one) => one.student_id || one.staff_id)).size, open: undecided.length, worth: undecided.reduce((total, one) => total + (one.price || 0), 0),
        to_charge: count(losses, (one) => one.state === 'to_charge'), back: count(losses, (one) => one.state === 'charge_back'), lost: count(losses, (one) => one.how === 'lost' && !one.found_on && one.ended_on.startsWith(p_today.slice(0, 4))),
        given: count(tables.library_loans, (one) => one.given_on === p_today), returned: count(tables.library_loans, (one) => one.ended_on === p_today && one.ended_how !== 'lost'),
      };
    }),
    get_library_charges: seesMoney(() => {
      const term = 2;
      return {
        year: thisYear, term, rows: lossesOf(() => true).filter((one) => ['to_charge', 'charge_back', 'charged'].includes(one.state)).map((one) => {
          const invoice = one.state === 'to_charge' && tables.fee_invoices.find((other) => other.student_id === one.student_id && other.year === thisYear && other.term === term && other.status !== 'cancelled');
          return { ...one, invoice: invoice ? { id: invoice.id, invoice_no: invoice.invoice_no } : null };
        }).sort((a, b) => (a.day < b.day ? 1 : -1)),
      };
    }),
    get_library_charge_figures: seesMoney(() => {
      const asked = lossesOf(() => true).filter((one) => one.state === 'to_charge');
      return { to_charge: asked.length, amount: asked.reduce((total, one) => total + one.amount, 0), back: 0 };
    }),
    get_library_copy: sees(({ p_copy_id }) => tables.library_loans.filter((one) => one.copy_id === p_copy_id).map((one) => ({ id: one.id, ...readerOf(one), given_at: one.given_at, ended_on: one.ended_on, ended_how: one.ended_how, found_on: one.found_on })).reverse()),
    get_library_readers: sees(({ p_title_id }) => Object.fromEntries(open((one) => one.title_id === p_title_id).map((one) => [one.copy_id, readerOf(one)]))),
    get_library_borrowers: sees(({ p_staff }) => {
      const people = p_staff ? tables.staff.map((one) => ({ id: one.id, name: one.full_name, adm_no: null, level_id: null, stream_id: null, stream: null, job: one.role }))
        : tables.students.map((one) => ({ id: one.id, name: nameOf(one), adm_no: one.adm_no, level_id: one.level_id, stream_id: one.stream_id, stream: streamOf(tables, one)?.name || null, job: null }));
      return people.map((one) => {
        const all = tables.library_loans.filter((loan) => (p_staff ? loan.staff_id : loan.student_id) === one.id);
        const now = all.filter((loan) => !loan.ended_on);
        return { ...one, out: now.length, late: count(now, (loan) => isLate(loan, dayOf())), next: now.map((loan) => loan.due_on).filter(Boolean).sort()[0] || null, lent: all.length };
      }).sort((a, b) => (a.level_id || '').localeCompare(b.level_id || '') || (a.stream || '').localeCompare(b.stream || '') || a.name.localeCompare(b.name));
    }),
    find_in_library: sees(({ p_text }) => {
      const words = p_text.toLowerCase().split(/\s+/).filter(Boolean);
      return {
        books: words.length !== 1 ? [] : finder(tables.library_copies)(p_text.trim()).slice(0, 8).map((book) => {
          const [loan] = open((one) => one.copy_id === book.id);
          return { copy_id: book.id, number: book.number, state: book.state, title_id: book.title_id, title: title(book.title_id).name, kind: title(book.title_id).kind, loan_id: loan?.id || null, is_staff: false, ...(loan && readerOf(loan)) };
        }),
        learners: tables.students.filter((one) => words.length && words.every((word) => `${nameOf(one)} ${one.adm_no}`.toLowerCase().includes(word))).slice(0, 12)
          .map((one) => ({ id: one.id, name: nameOf(one), adm_no: one.adm_no, level_id: one.level_id, stream_id: one.stream_id, stream: streamOf(tables, one)?.name || null, books: open((loan) => loan.student_id === one.id).length })),
        staff: tables.staff.filter((one) => words.length && words.every((word) => one.full_name.toLowerCase().includes(word))).slice(0, 8).map((one) => ({ id: one.id, name: one.full_name, job: one.role, books: open((loan) => loan.staff_id === one.id).length })),
      };
    }),
    get_library_counts: sees(() => tables.library_counts.map((one) => {
      const lines = countLines(one).map(({ line }) => line);
      const all = (key) => lines.reduce((total, line) => total + (line[key] || 0), 0);
      return { ...countOf(one), title_ids: one.finished_at ? null : lines.map((line) => line.title_id), titles: lines.length, done: count(lines, (line) => line.counted !== null), to_count: count(lines, (line) => line.counted === null && line.expected > 0), ...Object.fromEntries(['expected', 'counted', 'missing', 'found', 'back', 'extra'].map((key) => [key, all(key)])) };
    })),
    get_library_count: sees(({ p_count_id }) => {
      const one = tables.library_counts.find((row) => row.id === p_count_id);
      if (!one) return null;
      const lines = countLines(one);
      return {
        ...countOf(one), note: one.note, people: [staffName(one.started_by)], lines: lines.map(({ line }) => line), books: one.finished_at ? null : lines.map(({ books }) => books),
        special: lines.flatMap(({ special = [] }) => special).map((book) => {
          const [loan] = open((row) => row.copy_id === book.id);
          const left = tables.library_moves.findLast((row) => row.copy_id === book.id && row.change < 0);
          return { number: book.number, title_id: book.title_id, status: loan ? 'back' : 'found', ...(loan ? readerOf(loan) : { name: null, adm_no: null, level_id: null, stream: null, is_staff: false, given_on: null }), kind: loan ? null : left.kind, day: loan ? null : left.day };
        }),
      };
    }),
    get_library_counted: sees(({ p_title_id }) => tables.library_count_lines.filter((line) => line.title_id === p_title_id && line.counted !== null && line.counted !== undefined).map((line) => {
      const one = tables.library_counts.find((row) => row.id === line.count_id);
      return { id: one.id, name: one.name, at: one.finished_at, day: one.finished_at.slice(0, 10), who: staffName(one.finished_by), expected: line.expected, counted: line.counted };
    })),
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
        const reason = loan.is_staff ? 'Staff' : className(loan.level_id, loan.stream);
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
    get_library_year: sees(({ p_year }) => {
      const kept = tables.library_years.find((one) => one.year === p_year);
      return {
        year: p_year, state: kept?.origin || 'open', id: kept?.id || null, at: kept?.made_at || null, by: staffName(kept?.made_by) || null, file: kept?.file_name || null, lines: linesOf(p_year), earlier: [], since: null, own: kept ? 0 : null,
        remarks: tables.library_remarks.filter((one) => one.year === p_year).map((one) => without(one, 'id', 'school_id', 'year')),
        years: allYears().map((year) => { const one = tables.library_years.find((other) => other.year === year); const lines = linesOf(year); return { year, state: one?.origin || 'open', id: one?.id || null, at: one?.made_at || null, issued: sum(lines, 'issued'), returned: sum(lines, 'returned'), lost: sum(lines, 'lost') }; }),
        order: null,
      };
    }),
    get_library_years: sees(() => allYears().map((year) => ({ year, state: tables.library_years.find((one) => one.year === year)?.origin || 'open', lines: inForms(linesOf(year)) }))),
    get_library_needs: sees(() => {
      const lines = linesOf(thisYear).filter((one) => one.kind !== 'roll');
      return inForms(lines).map(({ level_id, kind, subject, learners }) => ({ level_id, kind, subject, learners: learners || 0, open: 0, taught: tables.subjects.some((one) => one.level_category === level_id && key(one.name) === key(subject)), unknown: count(lines, (one) => one.level_id === level_id && one.kind === kind && key(one.subject) === key(subject) && one.learners === null) }));
    }),
    get_library_open_years: sees(() => []),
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
