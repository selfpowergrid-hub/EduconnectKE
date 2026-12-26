// Prints the fee structure of one level, class by class, in a window of its own. Gives false
// when the browser did not let that window open.
//   sheets    from printedSheets() in feeSheets.js
//   info      logo, motto and principal of the school
//   settings  from usePrintSettings()

import { BW_FILTER, printCellFont } from '../components/PrintSizer';
import { TERM_KEYS } from './feeWork';
import { safe } from './printPeople';

const fmt = (n) => Math.round(Number(n) || 0).toLocaleString();
const amounts = (row) => [...TERM_KEYS, 'total'].map((key) => `<td class="num">${fmt(row[key])}</td>`).join('');

const sectionTable = (section) => `
      <h4>${safe(section.name)}${section.inherits ? ' <span class="note">(full bill — includes shared charges)</span>' : ''}</h4>
      <table>
        <thead><tr><th>Code</th><th>Votehead</th><th class="num">Term 1</th><th class="num">Term 2</th><th class="num">Term 3</th><th class="num">Total (KES)</th></tr></thead>
        <tbody>
          ${section.rows.map((row) => `<tr><td>${safe(row.code)}</td><td>${safe(row.description)}</td>${amounts(row)}</tr>`).join('')}
          ${section.totals.map((total) => `<tr class="total"><td></td><td>${total.name || 'TOTAL'}</td>${amounts(total)}</tr>`).join('')}
        </tbody>
      </table>`;

export function printFeeStructure({ school, info, band, year, sheets, settings }) {
  const cell = printCellFont(settings.font, 12);
  const blocks = sheets.map((one) => `
      <h3>${one.label}</h3>
      ${one.sections.length === 0 ? '<p class="empty">No charges priced for this grade yet.</p>' : one.sections.map(sectionTable).join('')}
    `).join('');
  const contact1 = [school.address, [school.subCounty, school.county].filter(Boolean).join(', ')].filter(Boolean).join(' · ');
  const contact2 = [school.phone ? `Tel: ${school.phone}` : '', school.email ? `Email: ${school.email}` : '', info.website || ''].filter(Boolean).join(' · ');
  const w = window.open('', '_blank');
  if (!w) return false;
  w.document.write(`<!doctype html><html><head><title>Fee Structure ${year} — ${band.label}</title><style>
      body { font-family: Arial, sans-serif; font-size: 12px; color: #111; margin: 26px; zoom: ${settings.scale / 100};${settings.bw ? ` filter: ${BW_FILTER};` : ''} }
      .letterhead { display: flex; align-items: center; gap: 18px; justify-content: center; }
      .letterhead img { width: 74px; height: 74px; object-fit: contain; }
      .lh-text { text-align: center; }
      .lh-text h2 { margin: 0; font-size: 20px; letter-spacing: 0.5px; text-transform: uppercase; }
      .lh-line { color: #333; font-size: 11px; margin-top: 2px; }
      .motto { font-style: italic; color: #555; font-size: 11px; margin-top: 3px; }
      .lh-rule { border: none; border-top: 3px double #333; margin: 10px 0 8px; }
      .sub { text-align: center; color: #333; margin: 0 0 16px; font-size: 12px; font-weight: bold; letter-spacing: 1px; }
      .gen { text-align: center; color: #777; margin: -12px 0 16px; font-size: 10px; }
      h3 { margin: 22px 0 4px; font-size: 15px; border-bottom: 2px solid #333; padding-bottom: 3px; }
      h4 { margin: 12px 0 4px; font-size: 12.5px; color: #1A5F9C; }
      .note { font-weight: normal; color: #777; font-size: 10.5px; }
      table { width: 100%; border-collapse: collapse; page-break-inside: avoid; margin-bottom: 4px; }
      th, td { border: 1px solid #bbb; padding: ${cell <= 9 ? '2px 5px' : '5px 8px'}; text-align: left; font-size: ${cell}px; }
      th { background: #f0f0f0; font-size: ${Math.max(8, cell - 2)}px; text-transform: uppercase; }
      .num { text-align: right; font-family: 'Courier New', monospace; }
      .total td { font-weight: bold; background: #fafafa; }
      .empty { color: #777; font-style: italic; font-size: 11.5px; }
      .foot { margin-top: 22px; font-size: 11px; color: #333; }
      @media print { .noprint { display: none; } }
    </style></head><body>
      <div class="letterhead">
        ${info.logo_url ? `<img src="${safe(info.logo_url)}" alt="logo" />` : ''}
        <div class="lh-text">
          <h2>${safe(school.schoolName || 'School')}</h2>
          ${contact1 ? `<div class="lh-line">${safe(contact1)}</div>` : ''}
          ${contact2 ? `<div class="lh-line">${safe(contact2)}</div>` : ''}
          ${info.motto ? `<div class="motto">“${safe(info.motto)}”</div>` : ''}
        </div>
      </div>
      <hr class="lh-rule" />
      <p class="sub">OFFICIAL FEE STRUCTURE — ${year} · ${band.label.toUpperCase()}</p>
      <p class="gen">All categories · generated ${new Date().toLocaleString()}</p>
      ${blocks}
      ${info.principal_name ? `<p class="foot">Authorised by: ______________________ &nbsp; ${safe(info.principal_name)}, Principal</p>` : ''}
      <div class="noprint" style="text-align:center;margin-top:18px;">
        <button onclick="window.print()" style="padding:8px 24px;">Print / Save as PDF</button>
      </div>
    </body></html>`);
  w.document.close();
  w.focus();
  return true;
}
