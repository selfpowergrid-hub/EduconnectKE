// Bringing in the textbook reports of earlier years from the Excel file of the school: Bring in
// on the page Textbook report. A sheet for each year, and in it a block for every class: its
// roll, its subjects, its total. reportRows() in textbookReport.js writes the same layout.
//
// The figures are kept as they are written. A total that is not the sum of its lines, and a line
// that cannot be read, are said and not corrected.

import { subjectIn } from './bookImport';
import { className, money } from './format';
import { columnsIn } from './listFile';

const TOLD = /check|notyet|outstanding|balance|percent/; // headings that name other columns, such as "Check: issued - returned - lost"
const COLUMNS = [
  { key: 'place', words: ['class', 'form', 'grade', 'classstream', 'formstream'], not: /roll|total/ },
  { key: 'subject', words: ['subject', 'subjects', 'learningarea', 'learningareas'] },
  { key: 'learners', words: ['noofstudents', 'numberofstudents', 'nooflearners', 'numberoflearners', 'students', 'learners', 'enrolment', 'roll'], not: /issued|given|returned|lost|received|book/ },
  { key: 'received', words: ['received', 'supplied', 'instock', 'available'], not: TOLD },
  { key: 'issued', words: ['issued', 'givenout', 'given', 'distributed'], not: TOLD },
  { key: 'returned', words: ['returned', 'cameback', 'collected'], not: TOLD },
  { key: 'lost', words: ['lost', 'missing', 'notreturned'], not: TOLD },
  { key: 'told', words: ['checkissuedreturnedlost', 'notyetreturned', 'check', 'outstanding', 'balance'] },
  { key: 'remark', words: ['remarks', 'remark', 'comments', 'comment'] },
];
const NEEDED = ['place', 'subject', 'issued', 'returned', 'lost'];
const NUMBERS = ['learners', 'received', 'issued', 'returned', 'lost'];
const HEADINGS_WITHIN = 25;

const clean = (cell) => String(cell ?? '').replace(/\s+/g, ' ').trim();

// "1,200" -> 1200. Nothing: null. "-" and "nil" are how people write 0. Not a number of books: NaN.
export function figureIn(text) {
  const typed = clean(text).replace(/,(?=\d{3}\b)/g, '');
  if (!typed) return null;
  if (/^([-–—]+|nil|none)$/i.test(typed)) return 0;
  return /^\d{1,7}(\.0+)?$/.test(typed) ? Number(typed) : NaN;
}

// "F1E", "Form 1 East", "3 East" or "Grade 10 - N" -> { level_id: 'f1', stream: 'E' }. Not a class: null.
export function classAt(text) {
  const [, kind = '', digits, rest] = clean(text).match(/^(pre-?primary|pp|form|f|grade|gr|g|class|std|standard)?[ .-]*(\d{1,2})(?!\d)\s*[-–./:]*\s*(.*)$/i) || [];
  if (!digits) return null;
  const number = Number(digits);
  const letter = kind[0]?.toLowerCase();
  const level = letter === 'p' ? 'pp' : letter === 'f' ? 'f' : 'gcs'.includes(letter || '-') ? 'g' : number < 5 ? 'f' : 'g'; // a lone "3" is a form: schools with only grades write the word
  const most = { pp: 2, f: 4, g: 12 }[level];
  const stream = clean(rest.replace(/^\((.*)\)$/, '$1'));
  return number >= 1 && number <= most && stream.length <= 40 ? { level_id: `${level}${number}`, stream } : null;
}

const sum = (lines, key) => lines.reduce((all, line) => all + (line[key] || 0), 0);

// One sheet. names: the subjects of the school.   Not a report: null
function readSheet(rows, name, names) {
  const options = rows.slice(0, HEADINGS_WITHIN).map((row, at) => ({ at, found: columnsIn(row, COLUMNS) }));
  const head = options.filter(({ found }) => NEEDED.every((key) => key in found)).sort((a, b) => Object.keys(b.found).length - Object.keys(a.found).length || a.at - b.at)[0];
  if (!head) return null;
  const { found } = head;
  const yearOf = (text) => Number(clean(text).match(/(?:^|\D)(20\d\d)(?!\d)/)?.[1]) || null;
  const above = rows.slice(0, head.at).flat().map(clean);
  const year = yearOf(name) || yearOf(above.find((text) => /report/i.test(text) && yearOf(text))) || yearOf(above.find(yearOf));
  const isMinistry = /moe|ministry|\bgok\b/i.test(clean(rows[head.at][found.received]));

  const classes = [];
  const written = new Set(); // the lines so far, as they are in the file
  const notes = [];
  const problems = [];
  let part = 'classes'; // then 'summary', and 'notes'
  let current = null;
  const say = (at, text) => problems.push({ line: at + 1, text });
  const checkTotal = (at, about, lines, told) => ['issued', 'returned', 'lost'].forEach((key) => {
    const real = sum(lines, key);
    if (Number.isFinite(told[key]) && told[key] !== real) say(at, `${about}: the file has ${money(told[key])} ${key}, but its lines add up to ${money(real)}. The lines count.`);
  });

  rows.slice(head.at + 1).forEach((row, i) => {
    const at = head.at + 1 + i;
    const text = (key) => (key in found ? clean(row[found[key]]) : '');
    const [place, subject] = [text('place'), text('subject')];
    const first = row.map(clean).find(Boolean);
    const isTotal = [place, subject].some((one) => /^(grand |sub ?)?total/i.test(one));
    if (!first) return;
    if (part === 'notes') { notes.push(first.replace(/^\d+[.)]\s*/, '')); return; }
    if (/^summary\b/i.test(first)) { part = 'summary'; current = null; return; }
    if (/^notes\s*:?$/i.test(first)) { part = 'notes'; return; }
    const values = Object.fromEntries(NUMBERS.map((key) => [key, figureIn(text(key))]));
    if (part === 'summary') {
      if (isTotal) checkTotal(at, 'Total of the summary', classes.flatMap((one) => one.lines), values);
      return;
    }
    if (/^note\s*:/i.test(first)) { if (current) current.note = [current.note, first.replace(/^note\s*:\s*/i, '')].filter(Boolean).join('\n'); return; }
    if (isTotal) { if (current) checkTotal(at, `Total of ${className(current.level_id, current.stream)}`, current.lines, values); return; }

    const wanted = place && classAt(place);
    if (wanted && !(current?.level_id === wanted.level_id && current.stream === wanted.stream)) {
      const again = classes.find((one) => one.level_id === wanted.level_id && one.stream.toLowerCase() === wanted.stream.toLowerCase());
      if (again) say(at, `${className(wanted.level_id, wanted.stream)} is there a second time. Its lines are added to the first.`);
      current = again || { ...wanted, learners: null, note: '', lines: [] };
      if (!again) classes.push(current);
    } else if (place && !wanted && subject) say(at, `“${place}” is not a class that the app knows, so this line counts for ${current ? className(current.level_id, current.stream) : 'none'}.`);
    if (!subject && !NUMBERS.some((key) => values[key] !== null)) { if (!wanted) say(at, `“${first.slice(0, 60)}” was not understood.`); return; }
    if (!current) { say(at, `“${(subject || first).slice(0, 60)}” stands above the first class, so it was left out.`); return; }
    NUMBERS.filter((key) => Number.isNaN(values[key])).forEach((key) => { say(at, `“${text(key)}” is not a number of ${key === 'learners' ? 'learners' : 'books'}, so it was left empty.`); values[key] = null; });
    if (/\broll\b|enrol/i.test(subject) || !subject) { current.learners = values.learners ?? values.received ?? current.learners; return; }

    const isSet = /set ?books?/i.test(subject);
    const typed = isSet ? clean(subject.replace(/[,(–-]*\s*set ?books?\s*\)?/i, ' ')) || subject : subject;
    const kind = isSet && typed !== subject ? 'set_book' : 'textbook';
    const known = subjectIn(typed, names) || typed;
    const id = [current.level_id, current.stream, kind, typed].join('|').toLowerCase();
    const isTaken = current.lines.some((line) => line.kind === kind && line.subject.toLowerCase() === known.toLowerCase()); // "History" and "Government" of a school that has only one of them
    if (written.has(id) || (isTaken && known.toLowerCase() === typed.toLowerCase())) { say(at, `${typed} is there twice in ${className(current.level_id, current.stream)}. The second line was left out.`); return; }
    written.add(id);
    current.lines.push({ level_id: current.level_id, stream: current.stream, kind, subject: isTaken ? typed : known, ...values, ministry: isMinistry ? values.received : null, remark: text('remark') });
  });
  const full = classes.filter((one) => one.lines.length || one.learners !== null);
  return full.length ? { year, sheet: name, classes: full, notes: notes.join('\n'), problems } : null;
}

// Gives { years: [{ year, sheet, classes, notes, problems: [{ line, text }] }], unused: [the sheets
// that are not such a report] }, the earliest year first.
export async function readYearFile(file, { subjects }) {
  const XLSX = await import('xlsx');
  const book = XLSX.read(await file.arrayBuffer(), { type: 'array', raw: true });
  const sheets = book.SheetNames.map((name) => ({ name, report: readSheet(XLSX.utils.sheet_to_json(book.Sheets[name], { header: 1, defval: '', raw: true, blankrows: true }), name, subjects) }));
  return { years: sheets.map((one) => one.report).filter(Boolean).sort((a, b) => (a.year || 0) - (b.year || 0)), unused: sheets.filter((one) => !one.report).map((one) => one.name) };
}

// What bring_in_library_years() wants of a year. isReplaced: it was brought in before.
export const yearToSend = ({ year, notes, classes }, isReplaced) => ({
  year, notes, replace: isReplaced,
  lines: classes.flatMap(({ level_id, stream, learners, note, lines }) => [{ level_id, stream, kind: 'roll', learners, remark: note }, ...lines]),
});

// The same year as get_library_year() would give it, so that the page can show it before it is saved.
export const yearToShow = ({ year, notes, classes }) => ({
  year, state: 'file', order: null,
  lines: yearToSend({ year, notes, classes }).lines.map((line) => ({ subject: '', ...line })),
  remarks: [{ level_id: '', stream: '', kind: '', subject: '', text: notes }, ...classes.flatMap(({ level_id, stream, note, lines }) => [{ level_id, stream, kind: 'roll', subject: '', text: note }, ...lines.map((line) => ({ level_id, stream, kind: line.kind, subject: line.subject, text: line.remark }))])].filter((one) => one.text),
});

// The subjects in the order of the file: of the class that has most of them.
export const orderIn = (years) => [...years.flatMap((one) => one.classes)].sort((a, b) => b.lines.length - a.lines.length)[0]?.lines.filter((line) => line.kind === 'textbook').map((line) => line.subject) || [];
