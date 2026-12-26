import { useState } from 'react';
import { FileSpreadsheet, Printer } from 'lucide-react';
import { saveExcel } from '../../lib/excel';
import { printTable } from '../../lib/printBooks';
import { Button, useToast } from '../../ui';

const exact = (value) => value.toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Print and Excel, for a report that is one table.
//   sheet  () => { title, name, headings, rows, write }. Amounts are numbers there, and null is
//          empty. write: how a number stands on paper, when it is not 12,500.00
//          onPrint: () => did the window open, for a report that has a paper of its own
//          onExcel: saves the file, for one that has a layout of its own
export default function SheetButtons({ school, sheet, disabled }) {
  const say = useToast();
  const [busy, setBusy] = useState(false);
  const print = () => {
    const { title, headings, rows, write = exact, onPrint = () => printTable({ school, title, headings, rows: rows.map((row) => row.map((value) => (typeof value === 'number' ? write(value) : value))) }) } = sheet();
    if (!onPrint()) say('The browser did not open the window to print. Allow pop-up windows for this page, then press Print again.', 'bad');
  };
  const excel = async () => {
    setBusy(true);
    const { name, headings, rows, onExcel = () => saveExcel({ name, sheet: name, headings, rows }) } = sheet();
    try {
      await onExcel();
    } catch (error) {
      console.error('The Excel file was not made:', error);
      say('The Excel file was not made. Check your internet connection, then try again.', 'bad');
    }
    setBusy(false);
  };
  return <><Button icon={FileSpreadsheet} disabled={disabled} busy={busy} onClick={excel}>Excel</Button><Button icon={Printer} disabled={disabled} onClick={print}>Print</Button></>;
}
