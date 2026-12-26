// The textbook report of a year: for every class and subject the learners, the books there are,
// and how many were given out, came back and were lost. The database counts them, or keeps them
// when the year is closed (supabase/migrations/20261228100000_library_years.sql). Here they are
// put in order, added up, and get their remarks: for the page, for paper and for Excel.

import { subjectKey } from './bookImport';
import { className, count, money, subjectName } from './format';
import { bookClasses, books, isSchoolBook } from './library';

/* ---- In which order ---- */

// The order of most school reports. A school can choose its own in Library settings.
const USUAL = ['Mathematics', 'English', 'Kiswahili', 'Biology', 'Chemistry', 'Physics', 'Business Studies', 'History', 'Geography', 'CRE', 'IRE', 'HRE', 'Computer Studies', 'Agriculture'].map(subjectKey);
const placeIn = (keys, key) => { const at = keys.indexOf(key); return at < 0 ? keys.findIndex((one) => key.startsWith(one)) : at; }; // "history" is in front of "historygovernment" too
const last = (at) => (at < 0 ? 999 : at);

// Compares two lines, or two names of subjects. order: the names as the school wants them, or null.
export function subjectOrder(order) {
  const own = (order || []).map(subjectKey).filter(Boolean);
  const places = new Map();
  const place = (name) => {
    if (!places.has(name)) places.set(name, [last(placeIn(own, subjectKey(name))), last(placeIn(USUAL, subjectKey(name)))]);
    return places.get(name);
  };
  return (a, b) => {
    const [[ownA, usualA], [ownB, usualB]] = [place(a.subject ?? a), place(b.subject ?? b)];
    return ownA - ownB || usualA - usualB || (a.subject ?? a).localeCompare(b.subject ?? b) || (b.kind || '').localeCompare(a.kind || ''); // textbooks before set books
  };
}

const FORMS = bookClasses(null);
export const byForm = (a, b) => FORMS.indexOf(a.level_id ?? a) - FORMS.indexOf(b.level_id ?? b) || (a.stream || '').localeCompare(b.stream || '');

/* ---- Names ---- */

// "Biology", or "English, set books"
export const lineName = ({ subject, kind }) => `${subjectName(subject) || 'No subject'}${kind === 'set_book' ? ', set books' : ''}`;
const keyOf = ({ level_id, stream, kind, subject }) => [level_id, stream, kind, (subject || '').toLowerCase()].join('|');

/* ---- Adding up ---- */

const FIGURES = ['issued', 'returned', 'lost'];
const isKnown = (value) => value !== null && value !== undefined;
// The sum of what is known. Nothing known at all: null.
const sumOf = (rows, key) => { const some = rows.map((row) => row[key]).filter(isKnown); return some.length ? some.reduce((a, b) => a + b, 0) : null; };
const outOf = ({ issued, returned, lost }) => (isKnown(issued) && (isKnown(returned) || isKnown(lost)) ? issued - (returned || 0) - (lost || 0) : null);

// How much of the books came back: "91.1%". It is 100% only when all of them did.
export function shareBack({ issued, returned }) {
  if (!(issued > 0) || !isKnown(returned)) return '–';
  return `${(returned >= issued ? 100 : Math.min(99.9, Math.round((returned / issued) * 1000) / 10)).toFixed(1)}%`;
}
export const shareLost = ({ issued, lost }) => (issued > 0 && isKnown(lost) ? (lost / issued) * 100 : null);

// Several classes together. The books of a form are in each of its streams, but they are the same
// books: they count once, with the highest number where the streams differ. A book for two forms
// counts in both when one of them is asked for, and once for the whole school.
export function together(classes) {
  const isOneForm = new Set(classes.map((one) => one.level_id)).size === 1;
  const received = new Map();
  classes.flatMap((one) => one.lines).forEach((line) => {
    const id = [line.level_id, line.kind, line.subject.toLowerCase()].join('|');
    const [books, ministry] = isOneForm ? [line.received, line.ministry] : [line.once ?? line.received, line.once_ministry ?? line.ministry];
    const was = received.get(id);
    if (isKnown(books) && !(was?.received >= books)) received.set(id, { received: books, ministry });
  });
  const lines = classes.flatMap((one) => one.lines);
  const sum = { learners: sumOf(classes, 'learners'), received: sumOf([...received.values()], 'received'), ministry: sumOf([...received.values()], 'ministry'), ...Object.fromEntries(FIGURES.map((key) => [key, sumOf(lines, key)])) };
  return { ...sum, out: outOf(sum) };
}

/* ---- Remarks ---- */

// What the app says about a line by itself. isFile: the figures were brought in as they were
// written, and only those can be wrong.
function notesOf(line, isFile) {
  const { issued, returned, lost, out, worn_out, found, again, shared, received } = line;
  return [
    out < 0 && `Does not add up: ${money(issued)} given out, ${money(returned || 0)} returned, ${money(lost || 0)} lost.`,
    issued > 0 && !isKnown(out) && 'Returned and lost were not filled in.',
    worn_out > 0 && `${money(worn_out)} of those returned ${worn_out === 1 ? 'is' : 'are'} worn out.`,
    found > 0 && `${money(found)} ${found === 1 ? 'was' : 'were'} lost and found again.`,
    shared > 0 && `${count(shared, 'learner')} shared a book.`,
    again > 0 && `${books(again)} went to a second learner.`,
    !isFile && issued - (again || 0) > received && 'Some of these books belong to another class.',
  ].filter(Boolean);
}

// A line that someone explained in their own words needs no second explanation of the same.
const remarkOf = (typed, notes) => [typed && (/[.!?]$/.test(typed) ? typed : `${typed}.`), ...notes.filter((note) => !typed?.includes(note) && !(note.startsWith('Does not add up') && /not add up/i.test(typed || '')) && !(note.startsWith('Returned and lost') && /not filled in/i.test(typed || '')))].filter(Boolean).join(' ');

/* ---- The report ---- */

// What get_library_year() gives, ready to show.
//   classes  [{ id, level_id, stream, name, learners, note, lines, sum }]
//            a line: { id, name, subject, kind, learners, received, issued, returned, lost, out,
//            typed: what someone wrote, remark: that and what the app says itself, isOff }
//   notes    of the whole year
//   off      how many lines do not add up
//   isShort  subjects are left out, because the library has no book for them: needRows() names them
export function readReport(data) {
  const isFile = data.state === 'file';
  const said = new Map(data.remarks.map((one) => [keyOf(one), one.text]));
  const own = new Map();
  data.lines.filter((one) => one.kind !== 'roll').forEach((one) => { const key = `${one.level_id}|${one.stream}`; own.set(key, [...(own.get(key) || []), one]); });
  let isShort = false;
  const classes = data.lines.filter((one) => one.kind === 'roll').map((roll) => {
    const lines = (own.get(`${roll.level_id}|${roll.stream}`) || []).map((line) => {
      const typed = said.get(keyOf(line)) || '';
      const full = { ...line, id: keyOf(line), name: lineName(line), out: outOf(line), typed };
      return { ...full, remark: remarkOf(typed, notesOf(full, isFile)), isOff: full.out < 0 };
    });
    const shown = isFile ? lines : lines.filter((line) => line.received || line.issued || line.typed).sort(subjectOrder(data.order));
    isShort ||= shown.length < lines.length;
    const sum = { learners: roll.learners, received: sumOf(shown, 'received'), ...Object.fromEntries(FIGURES.map((key) => [key, sumOf(shown, key)])) };
    return { id: `${roll.level_id} ${roll.stream}`, level_id: roll.level_id, stream: roll.stream, name: className(roll.level_id, roll.stream) || 'No class', learners: roll.learners, note: said.get(keyOf(roll)) || '', lines: shown, sum: { ...sum, out: outOf(sum) } };
  });
  if (!isFile) classes.sort(byForm);
  return {
    ...data, classes, isShort, notes: said.get('|||') || '', off: classes.flatMap((one) => one.lines).filter((line) => line.isOff).length,
  };
}

// Which classes someone wants to see: '' for all, 'f3' for a form, 'f3 East' for one class.
export const classesIn = (report, place) => (place ? report.classes.filter((one) => one.level_id === place || one.id === place) : report.classes);

// What stands above the books that were there. sum: together().
export const receivedHeading = (sum) => (sum.received > 0 && sum.ministry === sum.received ? 'Textbooks received from MoE' : 'Textbooks received');
// And below the report, when not all of them came from the Ministry.
export function whereFrom(sum) {
  if (!(sum.received > 0) || !isKnown(sum.ministry) || sum.ministry === sum.received) return '';
  return `Of the ${books(sum.received)}, ${sum.ministry ? money(sum.ministry) : 'none'} ${sum.ministry === 1 ? 'is' : 'are'} recorded as received from the Ministry of Education.`;
}

// What became of the books that were still out when a year was closed.
export function sinceThen({ since }) {
  if (!since) return '';
  const { returned, lost, out, found } = since;
  const parts = [returned && `${money(returned)} came back`, lost && `${money(lost)} ${lost === 1 ? 'is' : 'are'} lost`, out && `${money(out)} ${out === 1 ? 'is' : 'are'} still out`].filter(Boolean);
  const all = returned + lost + out;
  return [all && (returned || lost) && `Of the ${books(all)} that ${all === 1 ? 'was' : 'were'} still out then, ${parts.join(', ')}.`, found && `${books(found)} that ${found === 1 ? 'was' : 'were'} lost ${found === 1 ? 'is' : 'are'} there again.`].filter(Boolean).join(' ');
}

/* ---- Year by year ---- */

const lineId = (line) => `${subjectKey(line.subject)}|${line.kind}`;

// What can be chosen above it: { levels, subjects: [{ id, name }] }
export function choicesOf(years, order) {
  const lines = years.flatMap((one) => one.lines);
  const subjects = new Map(lines.filter((line) => line.kind !== 'roll' && (line.received || line.issued)).map((line) => [lineId(line), line]));
  return { levels: [...new Set(lines.map((line) => line.level_id).filter(Boolean))].sort(byForm), subjects: [...subjects].sort(([, a], [, b]) => subjectOrder(order)(a, b)).map(([id, line]) => ({ id, name: lineName(line) })) };
}

// The totals of every year, the latest first. years: get_library_years()
//   level, subject  only these. '' is all
export function yearRows(years, { level = '', subject = '' } = {}) {
  return years.map(({ year, state, lines }) => {
    const inForm = lines.filter((line) => !level || line.level_id === level);
    const rolls = inForm.filter((line) => line.kind === 'roll');
    const some = inForm.filter((line) => line.kind !== 'roll' && (!subject || lineId(line) === subject));
    // In a report from Excel nothing is filled in for a subject that the whole class takes.
    const takers = some.map((line) => line.learners ?? (state === 'file' ? rolls.find((roll) => roll.level_id === line.level_id)?.learners : null));
    const sum = Object.fromEntries(FIGURES.map((key) => [key, sumOf(some, key)]));
    return {
      id: year, year, state, isThere: some.some((line) => line.issued || (subject && line.received)), classes: sumOf(rolls, 'classes') || 0,
      learners: !subject ? sumOf(rolls, 'learners') : takers.length && takers.every(isKnown) ? takers.reduce((a, b) => a + b, 0) : null,
      received: sumOf(some, level ? 'received' : 'once'), ...sum, out: outOf(sum),
    };
  }).filter((row) => row.isThere);
}

// Which subject loses most: a row for each subject, with the share that was lost in every year.
//   { years: [2026, 2025], rows: [{ id, name, shares: { 2026: 7.2 }, of: { 2026: { issued, lost } } }], worst: { 2026: id } }
export function lossRows(years, { level = '', order = null } = {}) {
  const shown = yearRows(years, { level }).filter((row) => isKnown(row.lost)).map((row) => row.year);
  const subjects = new Map();
  years.filter((one) => shown.includes(one.year)).forEach(({ year, lines }) => lines.filter((line) => line.kind !== 'roll' && line.issued > 0 && (!level || line.level_id === level)).forEach((line) => {
    const row = subjects.get(lineId(line)) || { id: lineId(line), name: lineName(line), subject: line.subject, kind: line.kind, of: {} };
    const was = row.of[year] || { issued: 0, lost: null };
    row.of[year] = { issued: was.issued + line.issued, lost: isKnown(line.lost) ? (was.lost || 0) + line.lost : was.lost };
    subjects.set(row.id, row);
  }));
  const rows = [...subjects.values()].sort(subjectOrder(order)).map((row) => ({ ...row, shares: Object.fromEntries(Object.entries(row.of).map(([year, one]) => [year, shareLost(one)])) }));
  const worst = Object.fromEntries(shown.map((year) => { const most = Math.max(...rows.map((row) => row.shares[year] || 0)); return [year, most > 0 ? rows.find((row) => row.shares[year] === most)?.id : null]; }));
  return { years: shown, rows, worst };
}

/* ---- Books and learners ---- */

// For each subject, how many learners take it, how many books there are, and what is missing.
//   needs   get_library_needs()
//   titles  get_library_titles(): their stock, on the shelf and with learners
//
// The forms that use the same book are one row: 100 books for Forms 3 and 4 are enough for 60 and
// 40 learners. Every set book is a row of its own, because each learner needs each of them. With
// two textbooks for a subject nobody can tell whether a learner needs both: then up to one of
// each is not called too many.
//   rows     [{ id, levels, name, titles, learners, unknown, open, books, missing, over }]
//            unknown: classes where nobody has said who takes the subject. missing and over are
//            null then. open: learners of whom no choice is known. They are not counted, so more
//            can be missing, and over is null. isStrange: the class has no subject of that name
//   without  subjects without a title: [{ level_id, names }]
//   open     the same learners for each form: [{ level_id, learners }]
export function needRows(needs, titles, { order = null } = {}) {
  const compare = subjectOrder(order);
  const taught = [...new Set(needs.map((one) => one.level_id))];
  const need = new Map(needs.map((one) => [`${one.level_id}|${one.kind}|${subjectKey(one.subject)}`, one]));
  const all = titles.filter((one) => isSchoolBook(one) && one.kind !== 'guide' && (one.stock > 0 || one.is_active));
  const row = (some, levels) => {
    const [{ subject, kind }] = some;
    const asked = levels.filter((level) => taught.includes(level)).map((level) => need.get(`${level}|${kind}|${subjectKey(subject)}`) || need.get(`${level}|textbook|${subjectKey(subject)}`)).filter(Boolean);
    const learners = asked.reduce((sum, one) => sum + one.learners, 0);
    const unknown = asked.reduce((sum, one) => sum + one.unknown, 0);
    const open = asked.reduce((sum, one) => sum + one.open, 0);
    const stock = some.reduce((sum, one) => sum + one.stock, 0);
    return {
      id: `${kind} ${some[0].id}`, levels: [...levels].sort(byForm), subject: subject || '', kind, name: lineName({ subject, kind }), titles: some, learners, unknown, open, isStrange: asked.some((one) => !one.taught), books: stock,
      missing: unknown ? null : Math.max(0, learners - stock), over: unknown || open ? null : Math.max(0, stock - learners * some.length),
    };
  };
  const levelsOf = (one) => (one.level_ids.length ? one.level_ids : taught);
  const rows = all.filter((one) => one.kind === 'set_book').map((one) => row([one], levelsOf(one)));
  const bySubject = new Map();
  all.filter((one) => one.kind === 'textbook').forEach((one) => { const key = subjectKey(one.subject); bySubject.set(key, [...(bySubject.get(key) || []), one]); });
  bySubject.forEach((some) => {
    // Titles that share a form belong together.
    let groups = [];
    some.forEach((one) => {
      const levels = new Set(levelsOf(one));
      const near = groups.filter((group) => [...group.levels].some((level) => levels.has(level)));
      groups = [...groups.filter((group) => !near.includes(group)), { titles: [...near.flatMap((group) => group.titles), one], levels: new Set([...near.flatMap((group) => [...group.levels]), ...levels]) }];
    });
    groups.forEach((group) => rows.push(row(group.titles, [...group.levels])));
  });
  const has = new Set(rows.filter((one) => one.kind === 'textbook').flatMap((one) => one.levels.map((level) => `${level}|${subjectKey(one.subject)}`)));
  const without = new Map();
  needs.filter((one) => one.kind === 'textbook' && one.subject && (one.learners || one.unknown) && !has.has(`${one.level_id}|${subjectKey(one.subject)}`)).forEach((one) => without.set(one.level_id, [...(without.get(one.level_id) || []), subjectName(one.subject)]));
  return {
    rows: rows.sort((a, b) => FORMS.indexOf(a.levels[0]) - FORMS.indexOf(b.levels[0]) || a.levels.length - b.levels.length || compare(a, b) || a.titles[0].name.localeCompare(b.titles[0].name)),
    without: [...without].sort(([a], [b]) => byForm(a, b)).map(([level_id, names]) => ({ level_id, names: names.sort(compare) })),
    open: [...new Map(needs.filter((one) => one.open && !one.unknown && has.has(`${one.level_id}|${subjectKey(one.subject)}`)).map((one) => [one.level_id, one.open]))].sort(([a], [b]) => byForm(a, b)).map(([level_id, learners]) => ({ level_id, learners })),
  };
}

/* ---- In Excel, as the school writes it ---- */

export const WIDTHS = [12, 28, 11, 15, 15, 15, 11, 16, 60];
const HEADINGS = (heading) => ['Class', 'Subject', 'No. of students', heading, 'Textbooks issued to students', 'Textbooks returned by students', 'Textbooks lost', 'Not yet returned', 'Remarks'];

// The whole report as rows: a block for each class with its roll, its subjects and its total, then
// the summary, and the notes. lib/yearImport.js reads the same layout.
//   classes  those of the report that are wanted
export function reportRows({ school, report, classes }) {
  const sum = together(classes);
  const heading = receivedHeading(sum);
  const place = [school.address, school.county && `${school.county} County`].filter(Boolean).join(', ');
  const figures = (one) => [one.received, one.issued, one.returned, one.lost, one.out];
  return [
    [school.schoolName], [place || null], [school.phone || null], [], ['LIBRARY'], [],
    [`LIBRARY REPORT ${report.year}: ${heading.replace('Textbooks received', 'TEXTBOOKS RECEIVED')}, ISSUED TO STUDENTS, RETURNED AND LOST`], [],
    HEADINGS(heading),
    ...classes.flatMap((one) => [
      [one.name, 'Class roll (students)', one.learners],
      ...one.lines.map((line) => [null, line.name, line.learners, ...figures(line), line.remark || null]),
      ...(one.lines.length ? [[`TOTAL ${one.name}`, null, null, ...figures(one.sum)]] : []),
      ...(one.note ? [[`Note: ${one.note.replace(/\s*\n\s*/g, ' ')}`]] : []),
      [],
    ]),
    [`SUMMARY BY CLASS, ${report.year}`],
    ['Class', null, 'Class roll', heading, 'Issued', 'Returned', 'Lost', 'Not yet returned', '% of issued books returned'],
    ...classes.map((one) => [one.name, null, one.learners, ...figures(one.sum), shareBack(one.sum)]),
    ['TOTAL', 'All classes', sum.learners, ...figures(sum), shareBack(sum)],
    [],
    ['Notes:'], ...notesFor({ report, classes, sum }).map((note, i) => [`${i + 1}. ${note}`]),
  ];
}

// What the reader has to know, below the report on paper and in Excel.
export function notesFor({ report, classes, sum }) {
  const forms = new Set(classes.map((one) => one.level_id)).size;
  const text = report.notes.split('\n').map((line) => line.trim().replace(/^\d+[.)]\s*/, '')).filter(Boolean);
  const own = [
    classes.length > forms && 'The books of a form are the same in each of its streams, so the total counts them once.',
    whereFrom(sum),
    report.state === 'open' && `${report.year} is not closed yet, so these figures can still change.`,
    report.state === 'closed' && sinceThen(report),
  ].filter(Boolean);
  return [...text, ...own.filter((note) => !text.includes(note))];
}
