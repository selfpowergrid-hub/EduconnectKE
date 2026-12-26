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

// The same with several sheets: [{ name, rows }]. widths: of the columns, in letters.
export async function saveSheets({ name, sheets, widths }) {
  const XLSX = await import('xlsx');
  const book = XLSX.utils.book_new();
  sheets.forEach((one) => {
    const sheet = XLSX.utils.aoa_to_sheet(one.rows);
    sheet['!cols'] = widths.map((wch) => ({ wch }));
    XLSX.utils.book_append_sheet(book, sheet, one.name.slice(0, 31));
  });
  XLSX.writeFile(book, `${name.replace(/[^\w -]/g, '').trim().replace(/[ -]+/g, '-')}.xlsx`);
}
