// What the pages about money going out print, apart from payroll: payment vouchers, orders,
// petty cash vouchers, and any list as a plain table. Each opens in a window of its own, and
// gives false when the browser did not let that window open.

import { safe } from './printPeople';

const fmt = (n) => Number(n || 0).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// bills: what the payment was for. ahead: what is left of it for the next bill.
export function printVoucher({ school, payment, supplier, bank, bills, ahead = 0 }) {
  const w = window.open('', '_blank');
  if (!w) return false;
  const rows = bills.map(a =>
    `<tr><td>${a.bill_no}${[a.order_no, ...(a.notes || [])].filter(Boolean).map((no) => `<div class="sub" style="margin:0">${safe(no)}</div>`).join('')}</td><td>${a.bill_date || ''}</td><td class="num">${fmt(a.amount)}</td></tr>`).join('')
    + (ahead > 0.005 ? `<tr><td colspan="2">Paid ahead, for the next bill</td><td class="num">${fmt(ahead)}</td></tr>` : '');
  w.document.write(`<!doctype html><html><head><title>${payment.voucher_no}</title><style>
    body { font-family: Arial, sans-serif; font-size: 12.5px; color: #111; margin: 32px; }
    h2 { margin: 0; } .sub { color: #555; margin: 2px 0 18px; font-size: 11px; }
    .vno { float: right; text-align: right; font-family: 'Courier New', monospace; font-weight: bold; }
    table { width: 100%; border-collapse: collapse; margin: 10px 0 16px; }
    th, td { border: 1px solid #bbb; padding: 6px 9px; text-align: left; }
    th { background: #f0f0f0; font-size: 10.5px; text-transform: uppercase; }
    .num { text-align: right; font-family: 'Courier New', monospace; }
    .meta td { border: none; padding: 3px 0; }
    .meta .k { color: #555; width: 130px; }
    .sig { display: flex; gap: 30px; margin-top: 44px; }
    .sig div { flex: 1; border-top: 1px solid #333; padding-top: 5px; font-size: 11px; color: #333; }
    @media print { .noprint { display: none; } }
  </style></head><body>
    <div class="vno">PAYMENT VOUCHER<br/>${payment.voucher_no}${payment.status === 'voided' ? '<br/><span style="color:#C0392B">*** VOID ***</span>' : ''}</div>
    <h2>${safe(school.schoolName || 'School')}</h2>
    <p class="sub">Generated ${new Date().toLocaleString()} · LogiQ-Taaluma</p>
    <table class="meta">
      <tr><td class="k">Paid to</td><td><strong>${safe(supplier)}</strong></td></tr>
      <tr><td class="k">Date</td><td>${payment.paid_at}</td></tr>
      <tr><td class="k">Paid from</td><td>${safe(bank)}</td></tr>
      <tr><td class="k">Reference</td><td>${safe(payment.reference || '—')}</td></tr>
      <tr><td class="k">Memo</td><td>${safe(payment.memo || '—')}</td></tr>
      <tr><td class="k">Amount</td><td style="font-size:16px;font-weight:bold;font-family:'Courier New',monospace;">KES ${fmt(payment.amount)}</td></tr>
    </table>
    ${rows ? `<table><thead><tr><th>Settles bill</th><th>Bill date</th><th style="text-align:right">Amount</th></tr></thead><tbody>${rows}</tbody></table>` : ''}
    <div class="sig">
      <div>Prepared by (name, sign, date)</div>
      <div>Approved by (name, sign, date)</div>
      <div>Received by (name, sign, date)</div>
    </div>
    <div class="noprint" style="margin-top:24px;text-align:center;">
      <button onclick="window.print()" style="padding:8px 22px;">Print</button>
    </div>
  </body></html>`);
  w.document.close();
  w.focus();
  return true;
}

// items: its lines. supplier: { name, phone }
export function printOrder({ school, order: po, supplier, items }) {
  const w = window.open('', '_blank');
  if (!w) return false;
  const rows = items.map(it =>
    `<tr><td>${safe(it.description)}</td><td class="num">${Number(it.quantity)}</td><td class="num">${fmt(it.unit_cost)}</td><td class="num">${fmt(it.amount)}</td></tr>`).join('');
  w.document.write(`<!doctype html><html><head><title>${po.lpo_no}</title><style>
    body { font-family: Arial, sans-serif; font-size: 12.5px; color: #111; margin: 32px; }
    h2 { margin: 0; } .sub { color: #555; margin: 2px 0 18px; font-size: 11px; }
    .vno { float: right; text-align: right; font-family: 'Courier New', monospace; font-weight: bold; }
    table { width: 100%; border-collapse: collapse; margin: 10px 0 16px; }
    th, td { border: 1px solid #bbb; padding: 6px 9px; text-align: left; }
    th { background: #f0f0f0; font-size: 10.5px; text-transform: uppercase; }
    .num { text-align: right; font-family: 'Courier New', monospace; }
    .meta td { border: none; padding: 3px 0; }
    .meta .k { color: #555; width: 130px; }
    .sig { display: flex; gap: 30px; margin-top: 44px; }
    .sig div { flex: 1; border-top: 1px solid #333; padding-top: 5px; font-size: 11px; color: #333; }
    @media print { .noprint { display: none; } }
  </style></head><body>
    <div class="vno">LOCAL PURCHASE ORDER<br/>${po.lpo_no}${po.status === 'cancelled' ? '<br/><span style="color:#C0392B">*** CANCELLED ***</span>' : ''}</div>
    <h2>${safe(school.schoolName || 'School')}</h2>
    <p class="sub">Generated ${new Date().toLocaleString()} · LogiQ-Taaluma</p>
    <table class="meta">
      <tr><td class="k">To (supplier)</td><td><strong>${safe(supplier?.name)}</strong></td></tr>
      <tr><td class="k">Phone</td><td>${safe(supplier?.phone || '—')}</td></tr>
      <tr><td class="k">Order date</td><td>${po.order_date}</td></tr>${po.egp_no ? `
      <tr><td class="k">e-GP number</td><td>${safe(po.egp_no)}</td></tr>` : ''}
      <tr><td class="k">Memo</td><td>${safe(po.memo || '—')}</td></tr>
    </table>
    <table><thead><tr><th>Description</th><th style="text-align:right">Qty</th><th style="text-align:right">Unit cost</th><th style="text-align:right">Amount</th></tr></thead>
    <tbody>${rows}
      <tr><td colspan="3" style="font-weight:bold">Total</td><td class="num" style="font-weight:bold">${fmt(po.total)}</td></tr>
    </tbody></table>
    <p style="font-size:11px;color:#555">Please supply the goods/services above and attach this LPO number to your invoice. This order has no cash value until invoiced and approved.</p>
    <div class="sig">
      <div>Prepared by (name, sign, date)</div>
      <div>Approved by (name, sign, date)</div>
      <div>Supplier acknowledgement</div>
    </div>
    <div class="noprint" style="margin-top:24px;text-align:center;">
      <button onclick="window.print()" style="padding:8px 22px;">Print</button>
    </div>
  </body></html>`);
  w.document.close();
  w.focus();
  return true;
}

// head: the account in the ledger that it is booked on
export function printPettyVoucher({ school, voucher: v, head, bank }) {
  const w = window.open('', '_blank');
  if (!w) return false;
  w.document.write(`<!doctype html><html><head><title>${v.voucher_no}</title><style>
    body { font-family: Arial, sans-serif; font-size: 12.5px; color: #111; margin: 32px; }
    h2 { margin: 0; } .sub { color: #555; margin: 2px 0 18px; font-size: 11px; }
    .vno { float: right; text-align: right; font-family: 'Courier New', monospace; font-weight: bold; }
    table { width: 100%; border-collapse: collapse; margin: 10px 0 16px; }
    .meta td { border: none; padding: 4px 0; }
    .meta .k { color: #555; width: 140px; }
    .sig { display: flex; gap: 30px; margin-top: 44px; }
    .sig div { flex: 1; border-top: 1px solid #333; padding-top: 5px; font-size: 11px; color: #333; }
    @media print { .noprint { display: none; } }
  </style></head><body>
    <div class="vno">PETTY CASH VOUCHER<br/>${v.voucher_no}${v.status === 'voided' ? '<br/><span style="color:#C0392B">*** VOID ***</span>' : ''}</div>
    <h2>${safe(school.schoolName || 'School')}</h2>
    <p class="sub">Generated ${new Date().toLocaleString()} · LogiQ-Taaluma</p>
    <table class="meta">
      <tr><td class="k">Paid to</td><td><strong>${safe(v.payee)}</strong></td></tr>
      <tr><td class="k">Date</td><td>${v.expense_date}</td></tr>
      <tr><td class="k">For</td><td>${safe(v.description)}</td></tr>
      <tr><td class="k">Expense head</td><td>${head ? `${head.code} — ${safe(head.name)}` : ''}</td></tr>
      <tr><td class="k">Paid from</td><td>${safe(bank)}</td></tr>
      <tr><td class="k">Amount</td><td style="font-size:16px;font-weight:bold;font-family:'Courier New',monospace;">KES ${fmt(v.amount)}</td></tr>
    </table>
    <div class="sig">
      <div>Prepared by (name, sign, date)</div>
      <div>Approved by (name, sign, date)</div>
      <div>Received by (name, sign, date)</div>
    </div>
    <div class="noprint" style="margin-top:24px;text-align:center;">
      <button onclick="window.print()" style="padding:8px 22px;">Print</button>
    </div>
  </body></html>`);
  w.document.close();
  w.focus();
  return true;
}

// rows: lists of values, in the order of the headings. A figure is text such as "12,500.00", and
// then it stands on the right.
export function printTable({ school, title, headings, rows }) {
  const w = window.open('', '_blank');
  if (!w) return false;
  const head = headings.map(h => `<th>${h}</th>`).join('');
  const body = rows.map(r => `<tr>${r.map((c, i) => `<td class="${i > 0 && /^[\d,.()-]+$/.test(String(c)) ? 'num' : ''}">${safe(c)}</td>`).join('')}</tr>`).join('');
  w.document.write(`<!doctype html><html><head><title>${safe(title)}</title><style>
    body { font-family: Arial, sans-serif; font-size: 12px; color: #111; margin: 24px; }
    h2 { margin: 0 0 2px; } .sub { color: #555; margin: 0 0 14px; font-size: 11px; }
    table { width: 100%; border-collapse: collapse; }
    th, td { border: 1px solid #bbb; padding: 5px 8px; text-align: left; }
    th { background: #f0f0f0; font-size: 10.5px; text-transform: uppercase; }
    .num { text-align: right; font-family: 'Courier New', monospace; }
    @media print { .noprint { display: none; } }
  </style></head><body>
    <h2>${safe(school.schoolName || 'School')}</h2>
    <p class="sub">${safe(title)} · generated ${new Date().toLocaleString()} · LogiQ-Taaluma</p>
    <table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>
    <div class="noprint" style="margin-top:16px;text-align:center;">
      <button onclick="window.print()" style="padding:8px 22px;">Print</button>
    </div>
  </body></html>`);
  w.document.close();
  w.focus();
  return true;
}
