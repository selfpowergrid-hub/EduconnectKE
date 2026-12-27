// Bringing in a list of books from an Excel or CSV file: Import on the Titles page. readBooks()
// reads the file, checkBooks() says what is wrong with it and which titles are there already,
// and deliveriesOf() is what goes to the database.

import { amountOf } from './feeWork';
import { className, dayOf } from './format';
import { bookClasses, CONDITIONS, isbnIn, isSchoolBook, KINDS, SOURCES_TO_CHOOSE, subjectsFor, wholeIn } from './library';
import { readFileList } from './listFile';
import { classOf } from './studentImport';

/* ---- What people type, and what it means ---- */

const plain = (text) => (text || '').toLowerCase().replace(/[^a-z0-9]/g, '');

// Each gives the key, '' for nothing typed, or null when it cannot be understood.
export function kindIn(text) {
  const typed = plain(text);
  if (!typed) return '';
  if (/guide|teacher/.test(typed)) return 'guide';
  if (/setbook|settext|fasihi|literature/.test(typed)) return 'set_book';
  if (/referen|dictionar|atlas|encyclop|kamusi/.test(typed)) return 'reference';
  if (/library|story|novel|fiction|reader|general|supplement/.test(typed)) return 'library';
  return /text|course|learner|student|pupil/.test(typed) ? 'textbook' : null;
}

export function sourceIn(text) {
  const typed = plain(text);
  if (!typed) return '';
  if (/^(moe|gok|kicd|tsc|gov)|ministry|government|capitation|fdse|state/.test(typed)) return 'ministry';
  if (/bought|buy|purchase|school|supplier|bookshop|pta|bom/.test(typed)) return 'bought';
  if (/donat|gift|given|ngo|sponsor|wellwish|foundation|parent/.test(typed)) return 'given';
  return /unknown|notknown|notsure/.test(typed) ? 'unknown' : null;
}

export function conditionIn(text) {
  const typed = plain(text);
  if (!typed) return '';
  return /^new/.test(typed) ? 'new' : /worn|old|poor|torn|bad|fair/.test(typed) ? 'worn' : /good|used|ok/.test(typed) ? 'good' : null;
}

// "Form 3", "F3 & F4", "Form 3/4", "3 and 4" after a Form, "Grade 7-9". Gives codes in the order
// of the school, or null when a part of it is no class.
const FORMS = ['Form 1', 'Form 2', 'Form 3', 'Form 4'];
export function classesIn(text, schoolType) {
  const typed = (text || '').trim();
  if (!typed || /^(all|every|general|any)/i.test(typed)) return [];
  const names = [...new Set([...['pp1', 'pp2', ...Array.from({ length: 12 }, (_, i) => `g${i + 1}`)].map((code) => className(code)), ...FORMS])];
  const order = bookClasses(null);
  const found = new Set();
  let kind = '';
  for (const part of typed.split(/\s*(?:,|;|\/|&|\+|\band\b)\s*/i).filter(Boolean)) {
    const [from, to, ...more] = part.split(/\s*(?:-|–|\bto\b)\s*/i).filter(Boolean);
    if (more.length || !from) return null;
    // "3/4" after "Form 3" is Form 4; a lone "3" is of the kind that the school has.
    const read = (one) => { const full = /^\d+$/.test(one) || /^[ivx]+$/i.test(one) ? `${kind || (bookClasses(schoolType).includes('g1') ? 'Grade' : Number(one) > 4 ? 'Grade' : 'Form')} ${one}` : one; return classOf(full, names); };
    const first = read(from);
    if (!first) return null;
    kind = first.startsWith('PP') ? 'PP' : first.split(' ')[0];
    const last = to ? read(to) : first;
    if (!last) return null;
    const codes = [first, last].map((name) => order.find((code) => className(code) === name));
    const [a, b] = codes.map((code) => order.indexOf(code));
    if (a < 0 || b < a || codes[0][0] !== codes[1][0]) return null;
    order.slice(a, b + 1).filter((code) => code[0] === codes[0][0]).forEach((code) => found.add(code));
  }
  return order.filter((code) => found.has(code));
}

// The subject as the school writes it: "Maths", "CRE" and "Business" are found too.
// names: those of the classes that the book is for, so that "History" is one of them only.
const SHORT = { maths: 'mathematics', math: 'mathematics', eng: 'english', kisw: 'kiswahili', swahili: 'kiswahili', bio: 'biology', chem: 'chemistry', phy: 'physics', phys: 'physics', geo: 'geography', geog: 'geography', hist: 'history', bst: 'businessstudies', bs: 'businessstudies', busstudies: 'businessstudies', business: 'businessstudies', agri: 'agriculture', agric: 'agriculture', comp: 'computerstudies', computer: 'computerstudies', compstudies: 'computerstudies', cre: 'christianreligiouseducation', ire: 'islamicreligiouseducation', hre: 'hindureligiouseducation', pe: 'physicaleducation', csl: 'communityservicelearning', lit: 'literatureinenglish', fasihi: 'fasihiyakiswahili' };
// Two names for the same subject give the same key: "CRE" and "Christian Religious Education".
export const subjectKey = (text) => { const typed = plain((text || '').replace(/\band\b/gi, '')); return SHORT[typed] || typed; };
export function subjectIn(text, names) {
  const typed = plain(text);
  if (!typed) return '';
  const wanted = subjectKey(text);
  const find = (test) => { const some = names.filter((name) => test(plain(name))); return some.length === 1 ? some[0] : null; };
  return find((name) => name === typed) || find((name) => subjectKey(name) === wanted) || (wanted.length > 2 && find((name) => subjectKey(name).startsWith(wanted) || (name.length > 3 && wanted.startsWith(name)))) || null;
}

/* ---- The headings ---- */

const COLUMNS = [
  { key: 'name', heading: 'Title', name: 'Title', words: ['title', 'booktitle', 'titleofbook', 'titleofthebook', 'nameofbook', 'bookname', 'book', 'textbook', 'name', 'titles'], not: /number|no$|quantity|author|publisher|total|received|bought|pupil|learner|student|parent|school|supplier/ },
  { key: 'kind', heading: 'Kind', name: 'Kind', words: ['kind', 'type', 'category', 'booktype', 'kindofbook', 'typeofbook'] },
  { key: 'subject', heading: 'Subject', name: 'Subject', words: ['subject', 'subjects', 'learningarea', 'section'] },
  { key: 'classes', heading: 'Class', name: 'Class', words: ['class', 'classes', 'form', 'grade', 'level', 'forms', 'formgrade', 'classform'] },
  { key: 'author', heading: 'Author', name: 'Author', words: ['author', 'authors', 'writer', 'writtenby'] },
  { key: 'publisher', heading: 'Publisher', name: 'Publisher', words: ['publisher', 'publishers', 'publishedby'] },
  { key: 'edition', heading: 'Edition', name: 'Edition', words: ['edition', 'ed'] },
  { key: 'published_year', heading: 'Year', name: 'Year', words: ['year', 'yearofpublication', 'publicationyear', 'yearpublished', 'pubyear'] },
  { key: 'isbn', heading: 'ISBN', name: 'ISBN', words: ['isbn', 'isbnno', 'isbnnumber'] },
  { key: 'call_number', heading: 'Call Number', name: 'Call number', words: ['callnumber', 'callno', 'classno', 'dewey', 'deweyno', 'ddc', 'classification'] },
  { key: 'shelf', heading: 'Shelf', name: 'Shelf', words: ['shelf', 'shelfno', 'location', 'rack'] },
  { key: 'price', heading: 'Price', name: 'Price', words: ['price', 'unitprice', 'cost', 'unitcost', 'priceofone', 'pricekes', 'pricekshs', 'priceksh'], not: /total|amount/ },
  { key: 'quantity', heading: 'How many', name: 'How many', words: ['howmany', 'quantity', 'qty', 'copies', 'noofcopies', 'numberofcopies', 'noofbooks', 'numberofbooks', 'books', 'stock', 'instock', 'available', 'total', 'received', 'count'] },
  { key: 'source', heading: 'Where from', name: 'Where from', words: ['wherefrom', 'source', 'from', 'suppliedby', 'supplier', 'sourceoffunds', 'donor'] },
  { key: 'condition', heading: 'Condition', name: 'Condition', words: ['condition', 'howitis', 'bookcondition'] },
  { key: 'first', heading: 'First Number', name: 'First number', words: ['firstnumber', 'firstno', 'accession', 'accessionno', 'accessionnumber', 'accno', 'accessno', 'bookno', 'booknumber', 'serialfrom', 'startnumber'] },
];

export async function readBooks(file) {
  const found = await readFileList(file, { columns: COLUMNS, needed: ['name'], sheet: 'books', isRow: (row) => (row.name || (row.isbn && row.quantity)) && !/^(sub|grand)?\s*-?totals?\b/i.test(row.name) });
  // Under the heading FORM, a 3 is Form 3, also in a school that has a Grade 3.
  const isForm = /form/i.test(found.columns.find(({ key }) => key === 'classes')?.heading);
  return { ...found, rows: found.rows.map((row) => ({ ...row, ...(isForm && /^\d|^[iv]+\b/i.test(row.classes) && { classes: `Form ${row.classes}` }), id: crypto.randomUUID() })) };
}

/* ---- The check ---- */

// The words of a title, without small signs, so that "Secondary Biology F.3" is found again.
const same = (one) => [one.kind, plain(one.name), plain(one.author), plain(one.edition), one.level_ids.join(' ')].join('|');
const almost = (one) => [plain(one.name), one.level_ids.join(' ')].join('|');

// usual: { kind, source, classes } for the rows that do not say it. list: useTitles.
// subjects: every name that the school has for a subject. Gives each row what will be saved, with
//   id     of the title: the one that is there, or the id of the row for a new one
//   there  the title, when the library has it already
//   wrong  why it cannot be saved.   notes: what is left out, or read in another way
export function checkBooks(rows, { usual, list, subjects, schoolType }) {
  const byIsbn = new Map(list.titles.filter((one) => one.isbn).map((one) => [one.isbn, one]));
  const bySame = new Map(list.titles.map((one) => [same(one), one]));
  const byAlmost = new Map();
  list.titles.forEach((one) => byAlmost.set(almost(one), [...(byAlmost.get(almost(one)) || []), one]));
  const ofClasses = new Map();
  const subjectsOf = (codes) => {
    const key = codes.join();
    if (!ofClasses.has(key)) ofClasses.set(key, subjectsFor({ kind: 'textbook', level_ids: codes }, list));
    return ofClasses.get(key);
  };
  const seen = new Map();
  return rows.map((row) => {
    const text = (key) => (row[key] || '').replace(/\s+/g, ' ').trim();
    const wrong = [];
    const notes = [];

    let kind = kindIn(text('kind'));
    if (kind === null) { notes.push(`Kind “${row.kind}” is not clear, so ${KINDS[usual.kind].name.toLowerCase()}`); kind = ''; }
    kind ||= usual.kind;
    const isSchool = isSchoolBook({ kind });

    const levels = classesIn(text('classes'), schoolType);
    if (levels === null) wrong.push(`“${row.classes}” is not a class`);
    const level_ids = levels?.length ? levels : usual.level ? [usual.level] : [];
    if (levels && isSchool && !level_ids.length) wrong.push('No class');

    let subject = isSchool ? subjectIn(text('subject'), subjectsOf(level_ids)) || subjectIn(text('subject'), subjects) : text('subject');
    if (isSchool && subject === null) { wrong.push(`The school has no subject “${row.subject}”`); subject = ''; } else if (isSchool && !subject) wrong.push('No subject');

    let isbn = isbnIn(text('isbn'));
    if (isbn === null) { notes.push(`ISBN “${row.isbn}” is left out: a digit is wrong or missing`); isbn = ''; }
    let price = amountOf(text('price').replace(/^(kes|kshs?|ksh\.)\.?\s*|\/[=-]*$/gi, ''));
    if (price !== null && !(price >= 0)) { notes.push(`Price “${row.price}” is left out`); price = null; }
    let year = wholeIn(text('published_year'));
    if (year !== null && !(year >= 1800 && year <= Number(dayOf().slice(0, 4)) + 1)) { notes.push(`Year “${row.published_year}” is left out`); year = null; }
    const quantity = wholeIn(text('quantity')) ?? 0;
    if (!(quantity >= 0)) wrong.push(`“${row.quantity}” is not a number of books`);
    else if (quantity > 5000) wrong.push('More than 5,000 books of one title');
    let source = sourceIn(text('source'));
    if (source === null) { notes.push(`“${row.source}” is not clear, so ${SOURCES_TO_CHOOSE[usual.source]}`); source = ''; }
    source ||= usual.source;
    let condition = conditionIn(text('condition'));
    if (condition === null) { notes.push(`Condition “${row.condition}” is read as good`); condition = ''; }
    const first = text('first');
    if (first && quantity > 1 && !/\d$/.test(first)) wrong.push(`Number “${first}” has to end with a digit`);

    const title = { kind, name: text('name'), subject, level_ids, author: text('author'), publisher: text('publisher'), edition: text('edition'), published_year: year, isbn, call_number: text('call_number'), shelf: text('shelf'), price };
    // The same book again: by its ISBN, or by everything that makes a title, or by its name when
    // the file does not say who wrote it.
    const close = byAlmost.get(almost(title)) || [];
    const there = byIsbn.get(isbn) || bySame.get(same(title)) || (!title.author && close.length === 1 ? close[0] : null) || null;
    if (!title.name && !there) wrong.push('No title');
    if (there && !there.is_active) wrong.push('This title is no longer used. Start using it again first');
    const key = there?.id || same(title);
    const before = seen.get(key) || (isbn && seen.get(isbn));
    // Twice in the file, such as once for each delivery: the books are added to the first.
    if (before && !wrong.length) notes.push(`The same title as in row ${before.line}: its books are added there`);
    const id = before?.id || there?.id || row.id;
    const own = { line: row.line, id };
    if (!before && !wrong.length) { seen.set(key, own); if (isbn) seen.set(isbn, own); }
    if (!quantity && !wrong.length) notes.push('No books, only the title');
    return { line: row.line, id, there, isAgain: !!before, title, quantity: quantity || 0, source, condition: condition || 'good', first, wrong, notes };
  });
}

/* ---- What goes to the database ---- */

const MOST_BOOKS = 3000;
const MOST_TITLES = 300;

// The rows, put together in deliveries: one for each source, apart for books that have their
// numbers already, and no larger than the database takes in one go. A title that is new is made
// with the first of its books. The ids are made here, once: sending a delivery twice is safe.
export function deliveriesOf(rows) {
  const made = new Set();
  const out = [];
  Object.keys(SOURCES_TO_CHOOSE).flatMap((source) => [[source, true], [source, false]]).forEach(([source, hasNumbers]) => {
    let part = null;
    rows.filter((row) => row.source === source && !!row.first === hasNumbers).forEach((row) => {
      if (!part || part.quantity + row.quantity > MOST_BOOKS || part.rows.length >= MOST_TITLES) { part = { id: crypto.randomUUID(), source, hasNumbers, quantity: 0, rows: [] }; out.push(part); }
      const isNew = !row.there && !made.has(row.id);
      made.add(row.id);
      part.quantity += row.quantity;
      part.rows.push({ ...row.title, id: row.id, is_new: isNew, quantity: row.quantity, unit_price: row.title.price, condition: row.condition, first_number: row.first || null });
    });
  });
  return out;
}

/* ---- An empty list to fill in ---- */

export async function saveEmptyBooks({ schoolName, schoolType, subjects }) {
  const XLSX = await import('xlsx');
  const book = XLSX.utils.book_new();
  const list = XLSX.utils.aoa_to_sheet([COLUMNS.map(({ heading }) => heading)]);
  list['!cols'] = COLUMNS.map(({ key }) => ({ wch: { name: 40, author: 24, publisher: 24, isbn: 18 }[key] || 13 }));
  XLSX.utils.book_append_sheet(book, list, 'Books');
  const classes = bookClasses(schoolType).map((code) => className(code));
  const help = XLSX.utils.aoa_to_sheet([
    [`${schoolName}: a list of books to bring in`], [],
    ['Fill in the sheet "Books", one row for each title. Then choose this file in Library, Titles, Import from Excel.'],
    ['Only the title is needed for a library book. A textbook also needs its subject and its class.'], [],
    ['Title', 'As it is on the cover.', 'Sample Biology for Secondary Schools'],
    ['Kind', `One of: ${Object.values(KINDS).map((kind) => kind.name).join(', ')}`, 'Textbook'],
    ['Subject', `For textbooks one of: ${subjects.join(', ')}. For other books the section, such as Fiction.`, subjects[0] || ''],
    ['Class', `One or more of: ${classes.join(', ')}`, classes.slice(-2).join(', ')],
    ['Author', '', ''], ['Publisher', '', ''], ['Edition', '', '3rd'], ['Year', 'The year it was published.', 2018],
    ['ISBN', 'The digits under the bars on the back. Format the column as text, or Excel makes 9.78E+12 of it.', ''],
    ['Call Number', 'Only if you use a classification such as Dewey.', '823 OGO'],
    ['Shelf', 'Where it stands.', 'B3'],
    ['Price', 'What a new one costs, in shillings.', 650],
    ['How many', 'How many there are. Empty means none yet.', 40],
    ['Where from', `One of: ${Object.values(SOURCES_TO_CHOOSE).join(', ')}`, SOURCES_TO_CHOOSE.ministry],
    ['Condition', `One of: ${Object.values(CONDITIONS).join(', ')}`, 'Good'],
    ['First Number', 'Only when the books have numbers already: the first one. The app counts on from it.', 'BIO-001'],
  ]);
  help['!cols'] = [{ wch: 16 }, { wch: 90 }, { wch: 40 }];
  XLSX.utils.book_append_sheet(book, help, 'How to fill it in');
  XLSX.writeFile(book, 'Books-to-bring-in.xlsx');
}
