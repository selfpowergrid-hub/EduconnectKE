import { useState } from 'react';
import { FileSpreadsheet, Printer } from 'lucide-react';
import { saveExcel } from '../../lib/excel';
import { printTable } from '../../lib/printBooks';
import { Button, useToast } from '../../ui';

const exact = (value) => (typeof value === 'number' ? value.toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : value);

// Print and Excel, for a report that is one table.
//   sheet  () => { title, name, headings, rows }. Amounts are numbers there, and null is empty
export default function SheetButtons({ school, sheet, disabled }) {
  const say = useToast();
  const [busy, setBusy] = useState(false);
  const print = () => {
    const { title, headings, rows } = sheet();
    if (!printTable({ school, title, headings, rows: rows.map((row) => row.map(exact)) })) say('The browser did not open the window to print. Allow pop-up windows for this page, then press Print again.', 'bad');
  };
  const excel = async () => {
    setBusy(true);
    const { name, headings, rows } = sheet();
    try {
      await saveExcel({ name, sheet: name, headings, rows });
    } catch (error) {
      console.error('The Excel file was not made:', error);
      say('The Excel file was not made. Check your internet connection, then try again.', 'bad');
    }
    setBusy(false);
  };
  return <><Button icon={FileSpreadsheet} disabled={disabled} busy={busy} onClick={excel}>Excel</Button><Button icon={Printer} disabled={disabled} onClick={print}>Print</Button></>;
}
