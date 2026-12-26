// Bringing in a list of learners from an Excel or CSV file: Import on the Learners page.
// readList() reads the file, checkRows() says what is wrong with it, and rowsToSave() is what
// goes to the database. The library for Excel files is large, so it comes only when needed.

import { dayOf } from './format';
import { numberKey } from './learners';
import { GRADE_NAME_TO_CODE, LEVELS } from './schoolLevels';

const EVERY_CLASS = Object.values(LEVELS).flat(); // also those this school does not teach

/* ---- What people type, and what it means ---- */

// Each gives the value, or null when it cannot be understood. Empty in, empty out.

const ROMAN = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10, xi: 11, xii: 12 };

function classNumber(text) {
  const digits = text.match(/\d{1,2}/);
  return digits ? Number(digits[0]) : ROMAN[text.replace(/[^IVX]/g, '').toLowerCase()] || null;
}

// "G10", "g 10", "Grade10", "STD 4", "Class 5", "7", "Grade II", "F3", "Form III", "PP 2", "Pre Primary 1"
export function classOf(text, classes = EVERY_CLASS) {
  const typed = text.trim();
  if (!typed) return '';
  const exact = classes.find((name) => name.toLowerCase() === typed.toLowerCase());
  if (exact) return exact;
  const upper = typed.toUpperCase().replace(/[._-]/g, ' ').trim();
  const number = classNumber(upper);
  const kind = /^P\s*P/.test(upper) || /PRE/.test(upper) ? 'PP' : /FORM/.test(upper) || /^F\s*(\d|[IVX])/.test(upper) ? 'Form ' : 'Grade ';
  return classes.find((name) => name === kind + number) || null;
}

// "Grade 8 East" and "10A" have the stream in them: what comes after the number.
const afterClass = (text) => text.trim().match(/^\D*\d{1,2}\s*(.*)$/)?.[1] || '';

const pick = (text, names) => {
  const key = (name) => name.toLowerCase().replace(/\s+/g, '');
  return text.trim() ? names.find((name) => key(name) === key(text)) || null : '';
};

export function genderIn(text) {
  const typed = text.trim().toLowerCase();
  if (!typed) return '';
  return ['m', 'male', 'boy', 'b'].includes(typed) ? 'M' : ['f', 'female', 'girl', 'g'].includes(typed) ? 'F' : null;
}

function boardingIn(text) {
  const typed = text.trim().toLowerCase();
  if (!typed) return '';
  return /^(b|resid)/.test(typed) ? 'boarder' : /^d/.test(typed) ? 'day' : null;
}

// "2010-07-15", or the day first, as in Kenya: "15/7/2010", "15.07.10"
export function dayIn(text) {
  const typed = text.trim();
  if (!typed) return '';
  const iso = typed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const local = typed.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$/);
  if (!iso && !local) return null;
  const [year, month, day] = (iso ? iso.slice(1) : [local[3].padStart(4, '20'), local[2], local[1]]).map(Number);
  const date = new Date(year, month - 1, day);
  const isReal = date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  return isReal && dayOf(date) < dayOf() ? dayOf(date) : null;
}

/* ---- The headings ---- */

// heading: how it is in the empty list that the app gives. words: how schools write it, in
// small letters and without spaces or signs.
const COLUMNS = [
  { key: 'adm_no', heading: 'Adm No', name: 'Admission number', words: ['admno', 'adm', 'admission', 'admissionno', 'admissionnumber', 'regno', 'reg', 'regnumber', 'indexno'] },
  { key: 'name', heading: 'Full Name', name: 'Full name', words: ['fullname', 'name', 'names', 'studentname', 'studentnames', 'student', 'pupilname', 'pupil', 'learnername', 'learner'] },
  { key: 'class', heading: 'Grade', name: 'Class', words: ['grade', 'gradeform', 'form', 'class', 'level', 'classform', 'gradelevel', 'standard'] },
  { key: 'stream', heading: 'Stream', name: 'Stream', words: ['stream', 'streams', 'classstream', 'streamname'] },
  { key: 'gender', heading: 'Gender', name: 'Gender', words: ['gender', 'sex'] },
  { key: 'phone', heading: 'Parent Phone', name: 'Phone of a parent', words: ['parentphone', 'guardianphone', 'phone', 'phoneno', 'phonenumber', 'mobile', 'mobileno', 'contact', 'contactno', 'telephone', 'parentcontact', 'guardiancontact', 'parentno'] },
  { key: 'boarding', heading: 'Boarding', name: 'Boarding', words: ['boarding', 'boarder', 'boardingstatus', 'residence', 'resident', 'dayboarder', 'dayorboarding', 'accommodation'] },
  { key: 'dorm', heading: 'Dorm', name: 'Dorm', words: ['dorm', 'dormitory', 'house', 'hostel', 'cubicle'] },
  { key: 'upi_number', heading: 'UPI', name: 'UPI number', words: ['upi', 'upino', 'upinumber', 'nemis', 'nemisno', 'nemisnumber', 'kemis', 'kemisno', 'maisha', 'maishanamba', 'maishanumber'] },
  { key: 'birth_cert_no', heading: 'Birth Cert No', name: 'Birth certificate', words: ['birthcert', 'birthcertno', 'birthcertificate', 'birthcertificateno', 'birthcertificatenumber', 'birthentryno', 'bcertno'] },
  { key: 'date_of_birth', heading: 'Date of Birth', name: 'Date of birth', words: ['dob', 'dateofbirth', 'birthdate', 'born', 'dateborn'] },
  { key: 'nationality', heading: 'Nationality', name: 'Nationality', words: ['nationality', 'citizenship', 'citizen'] },
  { key: 'special_needs', heading: 'Special Needs', name: 'Special needs', words: ['specialneeds', 'specialneed', 'sne', 'disability', 'disabilities'] },
  { key: 'kcpe_score', heading: 'KCPE', name: 'KCPE score', words: ['kcpe', 'kcpescore', 'kcpemarks', 'entrymarks', 'entryscore', 'baseline', 'baselinescore'] },
];
const NEEDED = ['adm_no', 'name'];

// Which column of the file is what: { adm_no: 1, name: 2 }. A heading that is written as we
// know it goes first. After that, one that has the word in it, and the longest word wins. A
// short heading such as "No" (1, 2, 3...) is not a part of "Adm No".
function columnsIn(headings) {
  const typed = headings.map((heading) => String(heading ?? '').toLowerCase().replace(/[^a-z0-9]/g, ''));
  const found = {};
  const taken = new Set();
  const take = (key, at) => { if (at >= 0 && !(key in found) && !taken.has(at)) { found[key] = at; taken.add(at); } };
  COLUMNS.forEach(({ key, words }) => take(key, typed.findIndex((heading, at) => !taken.has(at) && words.includes(heading))));
  typed.flatMap((heading, at) => COLUMNS.flatMap(({ key, words }) => words
    .filter((word) => word.length > 2 && heading.includes(word) && (key === 'phone' || !/parent|guardian|father|mother/.test(heading)))
    .map((word) => ({ key, at, length: word.length }))))
    .sort((a, b) => b.length - a.length || a.at - b.at)
    .forEach(({ key, at }) => take(key, at));
  return found;
}

/* ---- The file ---- */

// Many lists have the name of the school above the headings.
const HEADINGS_WITHIN = 15;

// Gives { rows: [{ line, adm_no, name, ... }], columns: { name: 'NAME OF LEARNER' }, unused, missing }.
// line: the number of the row in the file. missing: what it cannot do without.
export async function readList(file) {
  const XLSX = await import('xlsx');
  // raw: a CSV file as it is typed. Otherwise 0712... loses its 0, and 3/4 becomes 4 March.
  const book = XLSX.read(await file.arrayBuffer(), { type: 'array', raw: true });
  const sheet = book.Sheets[book.SheetNames.find((name) => name.toLowerCase() === 'students') || book.SheetNames[0]];
  const lines = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: false, blankrows: true });
  const firstLine = XLSX.utils.decode_range(sheet['!ref'] || 'A1').s;
  const options = lines.slice(0, HEADINGS_WITHIN).map((line, at) => ({ at, found: columnsIn(line) }));
  const best = options.reduce((a, b) => {
    const score = ({ found }) => NEEDED.filter((key) => key in found).length * 100 + Object.keys(found).length;
    return score(b) > score(a) ? b : a;
  }, options[0] || { at: 0, found: {} });

  // A cell that Excel knows as a date holds a number, and its text may have the month first.
  const is1904 = !!book.Workbook?.WBProps?.date1904;
  const dayCell = (at, column, text) => {
    const cell = sheet[XLSX.utils.encode_cell({ r: firstLine.r + at, c: firstLine.c + column })];
    if (cell?.t !== 'n' || cell.v < 10000) return text;
    const { y, m, d } = XLSX.SSF.parse_date_code(cell.v, { date1904: is1904 });
    return [y, m, d].map((n) => String(n).padStart(2, '0')).join('-');
  };

  const rows = lines.map((line, at) => ({ line, at })).slice(best.at + 1).map(({ line, at }) => {
    const row = Object.fromEntries(Object.entries(best.found).map(([key, column]) => [key, String(line[column] ?? '').trim()]));
    if (row.date_of_birth) row.date_of_birth = dayCell(at, best.found.date_of_birth, row.date_of_birth);
    return { line: firstLine.r + at + 1, ...row };
  }).filter((row) => row.adm_no || row.name); // a line that has only a class is one to fill in

  const headings = (lines[best.at] || []).map((heading) => String(heading ?? '').trim());
  return {
    rows,
    columns: COLUMNS.filter(({ key }) => key in best.found).map(({ key, name }) => ({ key, name, heading: headings[best.found[key]] })),
    unused: headings.filter((heading, at) => heading && !Object.values(best.found).includes(at)),
    missing: COLUMNS.filter(({ key }) => NEEDED.includes(key) && !(key in best.found)).map(({ name }) => name.toLowerCase()),
  };
}

/* ---- The check ---- */

// usual: { class, stream, gender } for the rows that do not say it. classes: the ones that the
// school teaches. streams, dorms: their names. taken: a Set of the numbers in use, as numberKey.
// Gives each row what will be saved, with
//   wrong  why it cannot be saved
//   notes  what is left out, or read in another way than one might expect
export function checkRows(rows, { usual, classes, streams, dorms, taken }) {
  const seen = new Map();
  return rows.map((row) => {
    const text = (key) => row[key] || '';
    const wrong = [];
    const notes = [];
    const number = numberKey(text('adm_no'));

    if (!number) wrong.push('No admission number');
    else if (seen.has(number)) wrong.push(`Admission number ${row.adm_no} is also in row ${seen.get(number)}`);
    else if (taken.has(number)) wrong.push(`Admission number ${row.adm_no} is on the register already`);
    if (number && !seen.has(number)) seen.set(number, row.line);
    if (!text('name')) wrong.push('No name');

    const ofClass = classOf(text('class'), classes);
    if (ofClass === null) {
      const known = classOf(text('class'));
      wrong.push(known ? `The school does not teach ${known}` : `"${row.class}" is not a class`);
    } else if (!ofClass && !usual.class) wrong.push('No class');

    const rest = ofClass ? afterClass(text('class')) : '';
    const stream = pick(text('stream'), streams) || pick(rest, streams) || (text('stream') ? null : '');
    if (rest && !pick(rest, streams)) notes.push(`"${row.class}" is read as ${ofClass}`);
    if (stream === null) {
      if (streams.length) wrong.push(`There is no stream called ${row.stream}`);
      else notes.push(`Stream ${row.stream} is left out: the school has no streams`);
    } else if (!stream && !usual.stream && streams.length) notes.push('No stream');

    const gender = genderIn(text('gender'));
    if (gender === null) wrong.push(`"${row.gender}" is not a gender. Write M or F`);

    const dorm = pick(text('dorm'), dorms);
    if (dorm === null) wrong.push(`There is no dorm called ${row.dorm}`);
    const boarding = boardingIn(text('boarding'));
    if (boarding === null) notes.push(`Boarding "${row.boarding}" is not clear, so ${dorm ? 'boarder, because of the dorm' : 'day learner'}`);
    else if (dorm && boarding === 'day') notes.push('Boarder, because there is a dorm');

    const born = dayIn(text('date_of_birth'));
    if (born === null) notes.push(`Date of birth "${row.date_of_birth}" is left out. Write it as 15/07/2010`);
    const isScore = /^\d+$/.test(text('kcpe_score')) && Number(row.kcpe_score) <= 500;
    if (text('kcpe_score') && !isScore) notes.push(`KCPE "${row.kcpe_score}" is left out: it is not a score out of 500`);

    return {
      line: row.line, adm_no: text('adm_no'), name: text('name').replace(/\s+/g, ' '), class: ofClass || usual.class || '', stream: stream || usual.stream || '',
      gender: gender || usual.gender || null, phone: text('phone'), boarding: dorm || boarding === 'boarder' ? 'boarder' : 'day', dorm: dorm || '',
      upi_number: text('upi_number'), birth_cert_no: text('birth_cert_no'), date_of_birth: born || null, nationality: text('nationality'),
      special_needs: text('special_needs'), kcpe_score: isScore ? Number(row.kcpe_score) : null, wrong, notes,
    };
  });
}

// streams, dorms: with their ids.
export const rowsToSave = (rows, { schoolId, streams, dorms }) => rows.map((row) => ({
  school_id: schoolId, adm_no: row.adm_no, first_name: row.name, last_name: '', gender: row.gender, level_id: GRADE_NAME_TO_CODE[row.class],
  stream_id: streams.find((one) => one.name === row.stream)?.id || null, boarding_status: row.boarding, dorm_id: dorms.find((one) => one.name === row.dorm)?.id || null,
  parent_phone: row.phone || null, upi_number: row.upi_number || null, birth_cert_no: row.birth_cert_no || null, date_of_birth: row.date_of_birth,
  nationality: row.nationality || 'Kenyan', special_needs: row.special_needs || null, kcpe_score: row.kcpe_score, status: 'Active',
}));

/* ---- An empty list to fill in ---- */

export async function saveEmptyList({ schoolName, classes, streams, dorms }) {
  const XLSX = await import('xlsx');
  const book = XLSX.utils.book_new();
  const list = XLSX.utils.aoa_to_sheet([COLUMNS.map(({ heading }) => heading)]);
  list['!cols'] = COLUMNS.map(({ key }) => ({ wch: { name: 32, special_needs: 20 }[key] || 14 }));
  XLSX.utils.book_append_sheet(book, list, 'Students');
  const help = XLSX.utils.aoa_to_sheet([
    [`${schoolName}: a list of learners to bring in`], [],
    ['Fill in the sheet "Students", one row for each learner. Then choose this file in Learners, Import from Excel.'],
    ['Only the admission number and the full name are needed. The class can be chosen for the whole list in the app.'], [],
    ['Adm No', 'As on the register of the school. Each number once.', '2026/001'],
    ['Full Name', 'The whole name in one box.', 'Sample Learner Name'],
    ['Grade', `One of: ${classes.join(', ')}`, classes[0]],
    ['Stream', streams.length ? `One of: ${streams.join(', ')}` : 'Leave it empty: the school has no streams in the app.', streams[0] || ''],
    ['Gender', 'M or F.', 'F'],
    ['Parent Phone', 'The number of a parent. It also opens the parent portal.', '0700 555 000'],
    ['Boarding', 'Day or Boarder. Empty means Day.', 'Day'],
    ['Dorm', dorms.length ? `For boarders. One of: ${dorms.join(', ')}` : 'Leave it empty: the school has no dorms in the app.', ''],
    ['UPI', 'The UPI number or Maisha Namba.', ''],
    ['Birth Cert No', 'The number of the birth certificate.', ''],
    ['Date of Birth', 'The day first, then the month.', '15/07/2010'],
    ['Nationality', 'Empty means Kenyan.', ''],
    ['Special Needs', 'Leave it empty when there are none.', ''],
    ['KCPE', 'The score out of 500.', '350'],
  ]);
  help['!cols'] = [{ wch: 16 }, { wch: 70 }, { wch: 20 }];
  XLSX.utils.book_append_sheet(book, help, 'How to fill it in');
  XLSX.writeFile(book, 'Learners-to-bring-in.xlsx');
}
