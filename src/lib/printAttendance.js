import { BW_FILTER, printCellFont } from '../components/PrintSizer';

// The element with what is printed: a part of pages/AttendancePaper.jsx.
export const PAPER = 'attendance-print';

// Prints what is in the element PAPER.
export function printAttendance({ schoolName, label, className, settings: { scale, font, bw } }) {
  const cellFont = printCellFont(font, 11);
  const win = window.open('', '_blank');
  win.document.write(`<html><head><title>${label}</title><style>
      body{font-family:Arial,sans-serif;font-size:12px;padding:16px;color:#111;zoom:${scale / 100}${bw ? `;filter:${BW_FILTER}` : ''}}
      h1{font-size:18px;margin:0 0 2px}.sub{color:#555;margin-bottom:14px}
      table{width:100%;border-collapse:collapse}th,td{border:1px solid #333;padding:${cellFont <= 8 ? '2px 4px' : '5px 8px'};font-size:${cellFont}px}th{background:#eee;text-align:left}
      button{display:none}
      @media print{@page{margin:12mm}}
    </style></head><body>
      <h1>${(schoolName || '').toUpperCase()}</h1>
      <div class="sub">${label} · ${className}</div>
      ${document.getElementById(PAPER).innerHTML}
    </body></html>`);
  win.document.close();
  setTimeout(() => win.print(), 400);
}
