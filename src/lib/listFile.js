// Reads a list from an Excel or CSV file that someone made in their own way: which column is
// what is found from the headings. Used for learners (studentImport.js) and books
// (bookImport.js). The library for Excel files is large, so it comes only when needed.
//
// A column
//   key       its name in the app
//   heading   how it is in the empty list that the app gives
//   name      how the app calls it when it says what it found
//   words     how schools write it, in small letters and without spaces or signs
//   not       a heading like this is about something else, although one of the words is in it

// Which column of the file is what: { adm_no: 1, name: 2 }. A heading that is written as we
// know it goes first. After that, one that has the word in it, and the longest word wins. A
// short heading such as "No" (1, 2, 3...) is not a part of "Adm No".
export function columnsIn(headings, columns) {
  const typed = headings.map((heading) => String(heading ?? '').toLowerCase().replace(/[^a-z0-9]/g, ''));
  const found = {};
  const taken = new Set();
  const take = (key, at) => { if (at >= 0 && !(key in found) && !taken.has(at)) { found[key] = at; taken.add(at); } };
  columns.forEach(({ key, words }) => take(key, typed.findIndex((heading, at) => !taken.has(at) && words.includes(heading))));
  typed.flatMap((heading, at) => columns.flatMap(({ key, words, not }) => words
    .filter((word) => word.length > 2 && heading.includes(word) && !not?.test(heading))
    .map((word) => ({ key, at, length: word.length }))))
    .sort((a, b) => b.length - a.length || a.at - b.at)
    .forEach(({ key, at }) => take(key, at));
  return found;
}

// Many lists have the name of the school above the headings.
const HEADINGS_WITHIN = 15;

// Gives { rows: [{ line, adm_no, name, ... }], columns: [{ key, name, heading }], unused, missing }.
// line: the number of the row in the file. missing: what it cannot do without.
//   sheet   the name of the sheet to read, if there is one. Otherwise the first
//   dates   the columns with a day in them
//   isRow   whether a line is one of the list, not an empty one
export async function readFileList(file, { columns, needed, sheet: wanted, dates = [], isRow }) {
  const XLSX = await import('xlsx');
  // raw: a CSV file as it is typed. Otherwise 0712... loses its 0, and 3/4 becomes 4 March.
  const book = XLSX.read(await file.arrayBuffer(), { type: 'array', raw: true });
  const sheet = book.Sheets[book.SheetNames.find((name) => name.toLowerCase() === wanted) || book.SheetNames[0]];
  const lines = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: false, blankrows: true });
  const firstLine = XLSX.utils.decode_range(sheet['!ref'] || 'A1').s;
  const options = lines.slice(0, HEADINGS_WITHIN).map((line, at) => ({ at, found: columnsIn(line, columns) }));
  const best = options.reduce((a, b) => {
    const score = ({ found }) => needed.filter((key) => key in found).length * 100 + Object.keys(found).length;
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
    dates.forEach((key) => { if (row[key]) row[key] = dayCell(at, best.found[key], row[key]); });
    return { line: firstLine.r + at + 1, ...row };
  }).filter(isRow);

  const headings = (lines[best.at] || []).map((heading) => String(heading ?? '').trim());
  return {
    rows,
    columns: columns.filter(({ key }) => key in best.found).map(({ key, name }) => ({ key, name, heading: headings[best.found[key]] })),
    unused: headings.filter((heading, at) => heading && !Object.values(best.found).includes(at)),
    missing: columns.filter(({ key }) => needed.includes(key) && !(key in best.found)).map(({ name }) => name.toLowerCase()),
  };
}
