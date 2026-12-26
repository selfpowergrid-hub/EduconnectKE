import { BW_FILTER, printCellFont } from '../components/PrintSizer';
import { className } from './format';

// The element with what is printed: a part of pages/MarksheetPaper.jsx.
export const PAPER = 'marksheet-print';
export const cellSize = (kind) => (kind === 'broadsheet' ? 8 : 11);

const safe = (text) => String(text ?? '').replaceAll('<', '&lt;'); // what someone typed is no HTML

// Prints what is in the element PAPER. kind: 'broadsheet', 'marks' or 'grades'. note: a line
// under the title, or nothing.
export function printMarksheet({ kind, level, stream, term, year, exam, school, info, note, settings: { scale, font, bw } }) {
  const isBroad = kind === 'broadsheet';
  const what = safe(exam?.name || 'Overall average').toUpperCase();
  const title = isBroad ? `EXAM RESULTS ${className(level).toUpperCase()} — ${what}` : `${what} MARKSHEET${kind === 'grades' ? ' (GRADES)' : ''}`;
  const cellFont = printCellFont(font, cellSize(kind));
  const cellPad = isBroad ? (cellFont <= 7 ? '1px 2px' : '2px 3px') : (cellFont <= 9 ? '3px' : '5px');
  const now = new Date();
  const win = window.open('', '_blank');
  win.document.write(`<html><head><title>Exam Marksheet</title>
      <style>
        @page { size: landscape; margin: 8mm; }
        body { font-family: Arial, sans-serif; font-size: 11px; color: #000; zoom: ${scale / 100}; ${bw ? `filter: ${BW_FILTER};` : ''} }
        .header { text-align: center; margin-bottom: 14px; }
        .school-name { font-size: 20px; font-weight: bold; margin: 5px 0; }
        .report-title { font-size: 16px; font-weight: bold; margin: 8px 0; text-decoration: underline; }
        .meta-info { display: flex; justify-content: space-between; margin-bottom: 10px; font-weight: bold; }
        table { width: 100%; border-collapse: collapse; }
        th, td { border: 1px solid #000; padding: ${cellPad}; text-align: center; font-size: ${cellFont}px; }
        th { background: #f0f0f0; }
        .text-left { text-align: left; }
        .bold { font-weight: bold; }
      </style>
    </head><body>
      <div class="header">
        ${info?.logo_url ? `<img src="${info.logo_url}" style="height:60px; object-fit:contain;" />` : ''}
        <div class="school-name">${safe(school.schoolName).toUpperCase()}</div>
        <div class="report-title">${title}</div>
        ${note ? `<div style="font-weight:bold;font-size:12px;margin-top:4px">${safe(note)}</div>` : ''}
      </div>
      <div class="meta-info">
        <div>CLASS: ${className(level)} ${safe(stream || 'All Streams')}</div>
        <div>TERM: ${term}</div>
        <div>YEAR: ${year}</div>
      </div>
      ${document.getElementById(PAPER).innerHTML}
      ${isBroad ? `<div style="margin-top:10px;font-size:9px;color:#555">${now.toLocaleDateString()} ${now.toLocaleTimeString()}</div>` : ''}
    </body></html>`);
  win.document.close();
  setTimeout(() => win.print(), 500);
}
