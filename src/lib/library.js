// What the Library calls things, and the rules for what someone types there. What the
// database knows about books is in supabase/migrations: 20261226150000_library.sql, and
// 20261227100000_library_loans.sql for who has them. For books that are missing, see followUp.js,
// and for counting them stockCount.js.

import { defaultSubjectsFor } from '../data/schoolDefaults';
import { className, count, inWords, subjectName } from './format';
import { gradeCodesForSchool } from './schoolLevels';

/* ---- Words ---- */

// The kinds of books. isSchool: it belongs to a subject and to classes. The others stand in a
// section of the library, such as Fiction.
export const KINDS = {
  textbook: { name: 'Textbook', many: 'Textbooks', about: 'Given to a class for the year', isSchool: true },
  set_book: { name: 'Set book', many: 'Set books', about: 'A novel, play or story that a class reads for its exam', isSchool: true },
  guide: { name: 'Teacher’s guide', many: 'Teacher’s guides', about: 'For the teacher of the subject', isSchool: true },
  library: { name: 'Library book', many: 'Library books', about: 'Lent to one reader at a time' },
  reference: { name: 'Reference book', many: 'Reference books', about: 'Read in the library, such as a dictionary' },
};
export const isSchoolBook = (title) => !!KINDS[title.kind]?.isSchool;

// Where books are from, as someone chooses it. The app itself adds one more: a new copy that a
// learner brought in place of the book they lost.
export const SOURCES_TO_CHOOSE = { ministry: 'Ministry of Education', bought: 'Bought by the school', given: 'Donated', unknown: 'Not known' };
export const SOURCES = { ...SOURCES_TO_CHOOSE, replaced: 'In place of a lost book' };
export const CONDITIONS = { new: 'New', good: 'Good', worn: 'Worn' };
export const STATES = {
  in: { name: 'On the shelf', tone: 'good' }, out: { name: 'With someone', tone: 'info' }, lost: { name: 'Lost', tone: 'bad' }, missing: { name: 'Missing', tone: 'bad' }, gone: { name: 'Taken out', tone: 'neutral' },
};
// Why books leave for good, as someone chooses it.
export const REASONS = {
  worn_out: { name: 'Worn out', note: 'Torn or too old to use', why: 'What is wrong with them', example: 'Such as pages missing' },
  lost: { name: 'Lost', note: 'Nobody can find them', why: 'What happened', example: 'Such as not returned in 2025' },
  sent_away: { name: 'Given away', note: 'To another school, or back to the sub-county office', why: 'To whom', example: 'Such as the sub-county office' },
};
// How a book comes back from a learner. did: "3 books came back".
export const ENDS = { returned: { name: 'Returned', did: 'came back' }, lost: { name: 'Lost', did: 'lost' }, worn_out: { name: 'Worn out', did: 'worn out' } };
export const MOVES = { given: 'Given out', returned: 'Came back', received: 'Came in', found: 'Found again', corrected: 'Put back', lost: 'Lost', worn_out: 'Worn out', sent_away: 'Given away', missing: 'Missing in a stock count' };

const SECTIONS = ['Biography', 'Encyclopaedia and dictionary', 'Fiction', 'History and travel', 'Languages', 'Magazines', 'Poetry and drama', 'Religion', 'Revision and past papers', 'Science and technology', 'Story books', 'Swahili fiction'];

/* ---- Classes and subjects ---- */

// The classes that a book can be for. Form 1 and Form 2 are no longer taught, but their books
// are still on many shelves.
export const bookClasses = (schoolType) => gradeCodesForSchool(schoolType).flatMap((code) => (code === 'f3' ? ['f1', 'f2', 'f3'] : [code]));

// ['f3', 'f4'] -> "Form 3 and Form 4"
export const classesOf = (title, order = null) => inWords([...title.level_ids].sort((a, b) => (order ? order.indexOf(a) - order.indexOf(b) : 0)).map((code) => className(code)), 6);

// "Biology, Form 3", or "Fiction"
export const placeOf = (title) => [subjectName(title.subject), classesOf(title)].filter(Boolean).join(', ');

const key = (text) => (text || '').trim().toLowerCase();
const unique = (names) => [...new Map(names.filter(Boolean).map((name) => [key(name), name])).values()].sort((a, b) => a.localeCompare(b));

// What can be chosen as the subject of a book. subjects: rows of the table, of every class.
// For a school that has not set up its subjects, the usual ones. A textbook has to have the
// same name for its subject as the marks have, so that the two can be put together.
export function subjectsFor(title, { subjects, titles }) {
  if (!isSchoolBook(title)) return unique([...titles.filter((one) => !isSchoolBook(one)).map((one) => one.subject), ...SECTIONS]);
  const taught = (code) => {
    const level = code.replace(/^f[12]$/, 'f3'); // as in Form 3
    const own = subjects.filter((row) => row.level_category === level).map((row) => row.name);
    return own.length ? own : defaultSubjectsFor(level).map((one) => one.name.toUpperCase());
  };
  const levels = title.level_ids.length ? title.level_ids : [...new Set(subjects.map((row) => row.level_category))];
  return unique([title.subject, ...levels.flatMap(taught)]);
}

/* ---- What someone types ---- */

// The number on the back of a book, as 10 or 13 digits. The last one is worked out from the
// others, so that a slip of the finger shows. Nothing typed: ''. Not an ISBN: null.
export function isbnIn(text) {
  const typed = String(text ?? '').replace(/[\s-]/g, '').toUpperCase();
  if (!typed) return '';
  const sum = (weight) => [...typed].reduce((total, digit, i) => total + (digit === 'X' ? 10 : Number(digit)) * weight(i), 0);
  if (/^\d{9}[\dX]$/.test(typed)) return sum((i) => 10 - i) % 11 === 0 ? typed : null;
  return /^\d{13}$/.test(typed) && sum((i) => (i % 2 ? 3 : 1)) % 10 === 0 ? typed : null;
}

// "1,200" -> 1200. Nothing: null. Not a whole number: NaN.
export function wholeIn(text) {
  const typed = String(text ?? '').replace(/[,\s]/g, '');
  return typed === '' ? null : /^\d{1,6}$/.test(typed) ? Number(typed) : NaN;
}

// "15-18" -> ['15', '16', '17', '18']. LIB-20 has a line of its own, so it is only "in between"
// when both sides end with digits and begin the same.
function between(part) {
  const [, before, from, again, to] = part.match(/^(.*?)(\d+)-(.*?)(\d+)$/) || [];
  const [first, last] = [Number(from), Number(to)];
  if (!to || (again && again !== before) || last < first || last - first > 2000) return [part];
  return Array.from({ length: last - first + 1 }, (_, i) => `${before}${String(first + i).padStart(from.length, '0')}`);
}

// To look for books by number: finder(copies)('12') gives the copies that fit. Zeros in front may
// be left out, and so may what stands before the number: 12 finds LIB-00012. More than one:
// it is not clear which one is meant.
export function finder(copies) {
  const plain = (number) => number.toUpperCase().replace(/(^|[^0-9])0+(?=\d)/g, '$1');
  const group = (keyOf) => copies.reduce((all, copy) => { const one = keyOf(copy.number); if (all.has(one)) all.get(one).push(copy); else all.set(one, [copy]); return all; }, new Map());
  const exact = group((number) => number.toUpperCase());
  const byPlain = group(plain);
  const byEnd = group((number) => plain(number.match(/\d*$/)[0]));
  return (number) => exact.get(number.toUpperCase()) || byPlain.get(plain(number)) || (/^\d+$/.test(number) && byEnd.get(plain(number))) || [];
}

// "12, 15-18 LIB-20": the copies with these numbers. A line between two of them means all in
// between.   found, unknown, unclear
export function copiesIn(text, copies) {
  const find = finder(copies);
  const isThere = new Set(copies.map((copy) => copy.number.toUpperCase()));
  const out = { found: new Map(), unknown: [], unclear: [] };
  const numbers = text.split(/[\s,;]+/).filter(Boolean).flatMap((part) => (isThere.has(part.toUpperCase()) ? [part] : between(part)));
  numbers.forEach((number) => {
    const some = find(number);
    if (some.length === 1) out.found.set(some[0].id, some[0]);
    else (some.length ? out.unclear : out.unknown).push(number);
  });
  return { ...out, found: [...out.found.values()] };
}

/* ---- Sentences ---- */

export const books = (n) => count(n, 'book');
// "LIB-00012 to LIB-00061", or one number
export const span = (first, last) => (first === last ? first : `${first} to ${last}`);
// ['LIB-1', 'LIB-2', 'LIB-3', 'LIB-9'] -> ['LIB-1 to LIB-3', 'LIB-9']. They stand in their order.
export function runs(numbers) {
  const groups = [];
  let last = {};
  numbers.forEach((number) => {
    const [, before, digits] = number.match(/^(.*?)(\d*)$/);
    const isNext = digits && before === last.before && Number(digits) === last.value + 1 && (digits.length === last.length || !digits.startsWith('0'));
    if (isNext) groups.at(-1).push(number); else groups.push([number]);
    last = { before, value: Number(digits), length: digits.length };
  });
  return groups.flatMap((group) => (group.length > 2 ? span(group[0], group.at(-1)) : group));
}
export const total = (rows, of) => rows.reduce((sum, row) => sum + of(row), 0);
export const byNumber = (a, b) => a.number.length - b.number.length || (a.number < b.number ? -1 : 1);

// What someone looks for in a list of titles.
export const textOf = (title) => [title.name, title.author, title.isbn, subjectName(title.subject), classesOf(title), title.call_number, title.shelf, title.publisher].join(' ');
