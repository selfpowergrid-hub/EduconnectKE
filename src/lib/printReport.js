import { BW_FILTER, printCellFont } from '../components/PrintSizer';

// The usual size of the text in the tables of a report. isWide: the paper lies on its side.
export const REPORT_CELL = (isWide) => (isWide ? 8 : 11);
const safe = (text) => String(text ?? '').replaceAll('<', '&lt;'); // what someone typed is no HTML

// Prints what is in an element out of sight, with its letterhead: the reports of Analysis, and
// with isList those of School reports. from: the id of the element. title: of the document.
export function printReport({ from, title, isWide = false, isList = false, settings: { scale, font, bw } }) {
  const cell = printCellFont(font, REPORT_CELL(isWide));
  const padding = isList ? (cell <= 8 ? '2px 4px' : '5px 8px') : cell <= 7 ? '1px 2px' : isWide ? '3px 4px' : '5px 8px';
  const win = window.open('', '_blank');
  win.document.write(`<html><head><title>${safe(title)}</title><style>
      body{font-family:Arial,sans-serif;font-size:${isWide ? '9' : '12'}px;padding:${isList ? 16 : 10}px;color:#111;zoom:${scale / 100}${bw ? `;filter:${BW_FILTER}` : ''}}
      table{width:100%;border-collapse:collapse;margin-bottom:14px}
      th,td{border:1px solid #333;padding:${padding};font-size:${cell}px}
      th{background:#eee;text-align:left}
      img{max-width:80px;max-height:80px}
      @media print{@page{${isList ? '' : `size:${isWide ? 'landscape' : 'portrait'};`}margin:${isList ? 12 : 8}mm}}
    </style></head><body>
      ${document.getElementById(from).innerHTML}
    </body></html>`);
  win.document.close();
  setTimeout(() => win.print(), 400);
}
