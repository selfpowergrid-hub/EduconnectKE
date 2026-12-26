// What Payroll prints: payslips, the register of a month, and the tax card (P9) of a year. Each
// opens in a window of its own, and gives false when the browser did not let that window open.

import { safe } from './printPeople';

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const fmt = (n) => Number(n || 0).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function openPrintDoc(title, bodyHtml, page = '') {
  const w = window.open('', '_blank');
  if (!w) return false;
  w.document.write(`<!doctype html><html><head><title>${safe(title)}</title><style>
    body { font-family: Arial, sans-serif; font-size: 12.5px; color: #111; margin: 32px; }
    h2 { margin: 0; } .sub { color: #555; margin: 2px 0 18px; font-size: 11px; }
    .tag { float: right; text-align: right; font-family: 'Courier New', monospace; font-weight: bold; }
    table { width: 100%; border-collapse: collapse; margin: 10px 0 16px; }
    th, td { border: 1px solid #bbb; padding: 5px 8px; text-align: left; }
    th { background: #f0f0f0; font-size: 10.5px; text-transform: uppercase; }
    .num { text-align: right; font-family: 'Courier New', monospace; }
    .meta td { border: none; padding: 3px 0; }
    .meta .k { color: #555; width: 140px; }
    .conf { color: #C0392B; font-size: 10px; font-weight: bold; letter-spacing: 0.08em; }
    @media print { .noprint { display: none; } }${page}
  </style></head><body>${bodyHtml}
    <div class="noprint" style="margin-top:24px;text-align:center;">
      <button onclick="window.print()" style="padding:8px 22px;">Print</button>
    </div>
  </body></html>`);
  w.document.close();
  w.focus();
  return true;
}

export function printPayslip({ school, run, slip, lines }) {
  const monthLabel = `${MONTHS[run.month - 1]} ${run.year}`;
  const section = (kind, title) => {
    const rows = lines.filter(l => l.kind === kind);
    if (!rows.length) return '';
    return `<tr><td colspan="2" style="background:#f7f7f7;font-weight:bold;font-size:10.5px;text-transform:uppercase">${title}</td></tr>`
      + rows.map(l => `<tr><td>${l.label}</td><td class="num">${fmt(l.amount)}</td></tr>`).join('');
  };
  return openPrintDoc(`Payslip ${slip.staff_name} ${monthLabel}`, `
    <div class="tag">PAYSLIP<br/>${monthLabel}<br/><span class="conf">CONFIDENTIAL</span></div>
    <h2>${safe(school.schoolName || 'School')}</h2>
    <p class="sub">Generated ${new Date().toLocaleString()} · LogiQ-Taaluma</p>
    <table class="meta">
      <tr><td class="k">Employee</td><td><strong>${safe(slip.staff_name)}</strong></td></tr>
      <tr><td class="k">KRA PIN</td><td>${safe(slip.kra_pin || '—')}</td></tr>
      <tr><td class="k">Period</td><td>${monthLabel}</td></tr>
    </table>
    <table>
      ${section('earning', 'Earnings')}
      <tr><td style="font-weight:bold">Gross pay</td><td class="num" style="font-weight:bold">${fmt(slip.gross_pay)}</td></tr>
      ${section('deduction', 'Deductions')}
      <tr><td style="font-weight:bold">Total deductions</td><td class="num" style="font-weight:bold">${fmt(Number(slip.gross_pay) - Number(slip.net_pay))}</td></tr>
      <tr><td style="font-weight:bold;font-size:14px">NET PAY</td><td class="num" style="font-weight:bold;font-size:14px">KES ${fmt(slip.net_pay)}</td></tr>
      ${section('employer', 'Employer contributions (not deducted from pay)')}
    </table>`);
}

export function printRegister({ school, run, slips }) {
  const monthLabel = `${MONTHS[run.month - 1]} ${run.year}`;
  const t = slips.reduce((a, p) => ({
    gross: a.gross + Number(p.gross_pay), nssf: a.nssf + Number(p.nssf_employee),
    shif: a.shif + Number(p.shif), hl: a.hl + Number(p.housing_levy_employee),
    paye: a.paye + Number(p.paye), net: a.net + Number(p.net_pay),
  }), { gross: 0, nssf: 0, shif: 0, hl: 0, paye: 0, net: 0 });
  const rows = slips.map((p, i) =>
    `<tr><td>${i + 1}</td><td>${safe(p.staff_name)}</td><td>${safe(p.kra_pin)}</td>
     <td class="num">${fmt(p.gross_pay)}</td><td class="num">${fmt(p.nssf_employee)}</td>
     <td class="num">${fmt(p.shif)}</td><td class="num">${fmt(p.housing_levy_employee)}</td>
     <td class="num">${fmt(p.paye)}</td><td class="num">${fmt(p.net_pay)}</td><td></td></tr>`).join('');
  return openPrintDoc(`Payroll register ${monthLabel}`, `
    <div class="tag">PAYROLL REGISTER<br/>${monthLabel}<br/><span class="conf">CONFIDENTIAL</span></div>
    <h2>${safe(school.schoolName || 'School')}</h2>
    <p class="sub">Muster roll · ${slips.length} employees · generated ${new Date().toLocaleString()} · LogiQ-Taaluma</p>
    <table>
      <thead><tr><th>#</th><th>Employee</th><th>KRA PIN</th><th style="text-align:right">Gross</th>
      <th style="text-align:right">NSSF</th><th style="text-align:right">SHIF</th><th style="text-align:right">Levy</th>
      <th style="text-align:right">PAYE</th><th style="text-align:right">Net pay</th><th>Sign</th></tr></thead>
      <tbody>${rows}
      <tr><td colspan="3" style="font-weight:bold">TOTALS</td>
      <td class="num" style="font-weight:bold">${fmt(t.gross)}</td><td class="num" style="font-weight:bold">${fmt(t.nssf)}</td>
      <td class="num" style="font-weight:bold">${fmt(t.shif)}</td><td class="num" style="font-weight:bold">${fmt(t.hl)}</td>
      <td class="num" style="font-weight:bold">${fmt(t.paye)}</td><td class="num" style="font-weight:bold">${fmt(t.net)}</td><td></td></tr>
      </tbody></table>
    <div style="display:flex;gap:30px;margin-top:40px;">
      <div style="flex:1;border-top:1px solid #333;padding-top:5px;font-size:11px;">Prepared by (name, sign, date)</div>
      <div style="flex:1;border-top:1px solid #333;padding-top:5px;font-size:11px;">Approved by (name, sign, date)</div>
    </div>`);
}

// Taxable pay is the gross without the pension, SHIF and Housing Levy, so all three are there.
export function printP9({ school, p9 }) {
  const t = (p9.months || []).reduce((a, m) => ({
    gross: a.gross + Number(m.gross), pension: a.pension + Number(m.pension), shif: a.shif + Number(m.shif), levy: a.levy + Number(m.housing_levy),
    taxable: a.taxable + Number(m.taxable), charged: a.charged + Number(m.tax_charged),
    relief: a.relief + Number(m.relief), paye: a.paye + Number(m.paye),
  }), { gross: 0, pension: 0, shif: 0, levy: 0, taxable: 0, charged: 0, relief: 0, paye: 0 });
  const rows = (p9.months || []).map(m =>
    `<tr><td>${MONTHS[m.month - 1]}</td><td class="num">${fmt(m.basic)}</td><td class="num">${fmt(m.benefits)}</td>
     <td class="num">${fmt(m.gross)}</td><td class="num">${fmt(m.pension)}</td><td class="num">${fmt(m.shif)}</td><td class="num">${fmt(m.housing_levy)}</td><td class="num">${fmt(m.taxable)}</td>
     <td class="num">${fmt(m.tax_charged)}</td><td class="num">${fmt(m.relief)}</td><td class="num">${fmt(m.paye)}</td></tr>`).join('');
  return openPrintDoc(`P9 ${p9.staff_name} ${p9.year}`, `
    <div class="tag">TAX DEDUCTION CARD (P9)<br/>YEAR ${p9.year}</div>
    <h2>${safe(school.schoolName || 'School')}</h2>
    <p class="sub">Employer's certificate of pay and tax · generated ${new Date().toLocaleString()} · LogiQ-Taaluma</p>
    <table class="meta">
      <tr><td class="k">Employee</td><td><strong>${safe(p9.staff_name)}</strong></td></tr>
      <tr><td class="k">Employee KRA PIN</td><td>${safe(p9.kra_pin || '—')}</td></tr>
    </table>
    <table>
      <thead><tr><th>Month</th><th style="text-align:right">Basic</th><th style="text-align:right">Benefits</th>
      <th style="text-align:right">Gross</th><th style="text-align:right">Pension (NSSF)</th>
      <th style="text-align:right">SHIF</th><th style="text-align:right">Housing Levy</th>
      <th style="text-align:right">Taxable pay</th><th style="text-align:right">Tax charged</th>
      <th style="text-align:right">Relief</th><th style="text-align:right">PAYE deducted</th></tr></thead>
      <tbody>${rows}
      <tr><td style="font-weight:bold">TOTALS</td><td></td><td></td>
      <td class="num" style="font-weight:bold">${fmt(t.gross)}</td><td class="num" style="font-weight:bold">${fmt(t.pension)}</td>
      <td class="num" style="font-weight:bold">${fmt(t.shif)}</td><td class="num" style="font-weight:bold">${fmt(t.levy)}</td>
      <td class="num" style="font-weight:bold">${fmt(t.taxable)}</td><td class="num" style="font-weight:bold">${fmt(t.charged)}</td>
      <td class="num" style="font-weight:bold">${fmt(t.relief)}</td><td class="num" style="font-weight:bold">${fmt(t.paye)}</td></tr>
      </tbody></table>
    <p style="font-size:10.5px;color:#555">To be given to the employee for their annual ITR filing. Figures are drawn from approved payroll runs only.</p>`, '\n    @page { size: A4 landscape; margin: 12mm; }');
}
