// A stock count, as the pages use it: what stands on each line, what differs, and what was counted on
// this device and is not sent yet. What counting means is decided in the database
// (supabase/migrations/20261231100000_library_count.sql). When a count is finished its figures are
// used, not these. No connection is opened here: tools/print-check works with this file too.

import { className, count, inWords, longDate } from './format';
import { bookClasses, books, KINDS, MOVES, total } from './library';

/* ---- One title ---- */

// The letters of get_library_count(), one for each book. In capitals: it was seen.
//   m missing, f fresh (came in while counting), o out, l left the stock
//   H here,    B here, and someone has it,        F here, and had left the stock
const SEEN = { m: 'H', f: 'H', o: 'B', l: 'F' };
const NOT_SEEN = { H: 'm', B: 'o', F: 'l' };
export const isSeen = (letter) => letter in NOT_SEEN;
// own: what was counted here since the figures came: Map of number -> seen or not
const letterNow = (letter, here) => (here === undefined ? letter : here ? SEEN[letter] || letter : NOT_SEEN[letter] || letter);

// How a title stands: the same figures as library_count_rows() in the database.
//   line     of get_library_count().   letters  of its books, as they are now
// isTurned: the amount counts no more, or again. Then other books may have come in since it was
// counted, and only the database knows which.
export function figuresOf(line, letters) {
  const n = {};
  letters.forEach((letter) => { n[letter] = (n[letter] || 0) + 1; });
  const [here, back, found, unseen] = ['H', 'B', 'F', 'm'].map((letter) => n[letter] || 0);
  const seen = here + back + found;
  // An amount that someone typed counts until more books than that were seen by their numbers.
  const isTyped = line.quantity !== null && line.quantity >= seen;
  const expected = isTyped && line.is_typed ? line.expected : here + unseen;
  const counted = isTyped ? line.quantity : seen || null;
  const there = counted - back - found;
  return {
    seen, is_typed: isTyped, isTurned: isTyped !== line.is_typed, expected, counted, found, back,
    missing: isTyped ? Math.max(0, expected - there) : seen ? unseen : 0,
    extra: isTyped ? Math.max(0, there - expected) : 0,
  };
}

// The lines of a count that is open, each with its title, its books and its figures.
export function openRows(answer, own, titleOf) {
  const booksOf = new Map(answer.books.map((one) => [one.title_id, one]));
  return answer.lines.map((line) => {
    const { numbers = [], states = '' } = booksOf.get(line.title_id) || {};
    const letters = numbers.map((number, i) => letterNow(states[i], own.get(number)));
    return { ...line, ...figuresOf(line, letters), id: line.title_id, title: titleOf(line.title_id), numbers, letters };
  }).filter((row) => row.title);
}
export const isCounted = (row) => row.counted !== null;
export const isToCount = (row) => row.counted === null && row.expected > 0;
export const hasDifference = (row) => isCounted(row) && row.missing + row.found + row.back + row.extra > 0;

const KEYS = ['expected', 'counted', 'missing', 'found', 'back', 'extra'];
export const sumOf = (rows) => Object.fromEntries(KEYS.map((key) => [key, total(rows, (row) => row[key] || 0)]));
// What is really changed when the count is confirmed: not where the stock was left as it is.
export const worthOf = (rows) => total(rows, (row) => row.missing * (row.title.price || 0));

/* ---- Words ---- */

// What differs, each as [tone, words]. A title without a difference: none.
export const differencesOf = (row) => [
  row.missing > 0 && ['bad', `${row.missing} missing`], row.found > 0 && ['good', `${row.found} here again`],
  row.back > 0 && ['info', `${row.back} to take back`], row.extra > 0 && ['warn', `${row.extra} too many`],
].filter(Boolean);
// When the count is over: "to take back" has happened, unless the stock was left as it was.
export const differencesThen = (row) => differencesOf(row).map(([tone, words]) => [tone, row.is_left ? words : words.replace('to take back', 'taken back')]);

// What is special about a book that was seen: "with Faith Wanjiru, 1023, Form 3 East".
export const aboutSpecial = (one) => (!one ? '' : one.status === 'back' ? `with ${[one.name, ...(one.is_staff ? ['staff'] : [one.adm_no, className(one.level_id, one.stream)])].filter(Boolean).join(', ')}` : `${(MOVES[one.kind] || 'left').toLowerCase()}${one.day ? ` on ${longDate(one.day)}` : ''}`);

const lower = (text) => text[0].toLowerCase() + text.slice(1);
// "Textbooks and set books of Form 3, July 2026"
export function nameFor({ kinds, level, subject, shelf, all }) {
  const what = kinds.length === all ? 'All books' : inWords(kinds.map((kind, i) => (i ? lower(KINDS[kind].many) : KINDS[kind].many)), 5);
  const month = new Date().toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  return `${[what, subject && `for ${subject}`, level && `of ${className(level)}`, shelf && `on shelf ${shelf}`].filter(Boolean).join(' ')}, ${month}`.slice(0, 80);
}
export const progressOf = (one) => `${one.counted.toLocaleString('en-KE')} of ${books(one.expected)}`;
// Within a sentence: "by the administrator".
export const inside = (name) => name.replace(/^The administrator$/, 'the administrator');
const by = (name) => (name ? ` by ${inside(name)}` : '');
export const sinceWhen = (one) => (one.finished_at ? `Finished ${longDate(one.finished_at)}${by(one.finished_by)}` : `Started ${longDate(one.started_at)}${by(one.started_by)}`);
// What there is to say about a line in the report, as sentences.
export const remarksOf = (row) => [row.note, row.is_left && hasDifference(row) && 'The stock was left as it was.', row.counted === null && 'Not counted.'].filter(Boolean)
  .map((text, i, all) => (i < all.length - 1 && !/[.!?]$/.test(text) ? `${text}.` : text)).join(' ');
export const inTitles = (n) => count(n, 'title');

/* ---- The order of the titles ---- */

// How they stand in the lists: by class and subject, or in the order of the shelves.
export function ordersFor(schoolType) {
  const classes = bookClasses(schoolType);
  const kinds = Object.keys(KINDS);
  const place = ({ title }) => Math.min(99, ...title.level_ids.map((code) => classes.indexOf(code)));
  const byClass = (a, b) => kinds.indexOf(a.title.kind) - kinds.indexOf(b.title.kind) || place(a) - place(b) || (a.title.subject || '').localeCompare(b.title.subject || '') || a.title.name.localeCompare(b.title.name);
  const byShelf = (a, b) => !a.title.shelf - !b.title.shelf || (a.title.shelf || '').localeCompare(b.title.shelf || '', undefined, { numeric: true }) || byClass(a, b);
  return { class: byClass, shelf: byShelf };
}

/* ---- What waits on this device ---- */

// Books that were counted and are not sent yet: { number: { here, at } }. They stay on the device
// until the database has them, so nothing is lost without a connection or when the page is closed.
const keyOf = (id) => `library_count_${id}`;
export function waitingIn(id) {
  try { return JSON.parse(localStorage.getItem(keyOf(id))) || {}; } catch { return {}; }
}
export function keepWaiting(id, all) {
  if (Object.keys(all).length) localStorage.setItem(keyOf(id), JSON.stringify(all)); else localStorage.removeItem(keyOf(id));
}
