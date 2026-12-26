import { dayOf } from './format';

// Saves rows as an Excel file. The library for it is large, so it comes only when someone
// asks for a file, and that can fail on a bad line: then this throws.
//   rows  lists of values, in the order of the headings
export async function saveExcel({ name, sheet, headings, rows }) {
  const XLSX = await import('xlsx');
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([headings, ...rows]), sheet.slice(0, 31));
  XLSX.writeFile(book, `${name.replace(/[^\w -]/g, '').trim().replace(/[ -]+/g, '-')}-${dayOf()}.xlsx`);
}
