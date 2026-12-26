// What parents print in the parent portal: the receipt of one payment, and the statement of a
// year. Both open in a window of their own. Each gives false when the browser did not let
// that window open.
//
// about: { school, child, fees, year }, as the server function parent-portal gives them.

import { METHODS } from './feeWork';
import { money } from './format';
import { safe } from './printPeople';

// A paper is read long afterwards, so the year is always there.
const day = (at) => (at ? new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '—');
const howPaid = (p) => [METHODS[p.method] || p.method, p.reference].filter(Boolean).join(' · ') || '—';
const classOf = (child) => [child.grade, child.stream].filter(Boolean).join(' ');

// "Write_Off — reason" is how the database puts it.
export const plainLabel = (label) => String(label || '').replace(/_/g, ' ');

function letterhead({ name, address, county, phone, email }) {
  const lines = [[address, county].filter(Boolean).join(', '), [phone && `Tel: ${phone}`, email].filter(Boolean).join(' · ')].filter(Boolean);
  return `<h2>${safe(name || 'School')}</h2>${lines.map((line) => `<p class="sub">${safe(line)}</p>`).join('')}`;
}

function open(title, style, body) {
  const w = window.open('', '_blank');
  if (!w) return false;
  w.document.write(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${safe(title)}</title><style>
      body { font-family: Arial, sans-serif; color: #111; }
      h2 { margin: 0 0 2px; text-align: center; font-size: 18px; }
      .sub { margin: 0; text-align: center; color: #555; font-size: 11px; }
      .foot { margin-top: 16px; font-size: 10.5px; color: #666; text-align: center; }
      .press { margin-top: 14px; text-align: center; }
      .press button { padding: 8px 24px; }
      ${style}
      @media print { .press { display: none; } }
    </style></head><body>${body}
      <div class="press"><button onclick="window.print()">Print or save as PDF</button></div>
    </body></html>`);
  w.document.close();
  w.focus();
  return true;
}

export function printReceipt({ school, child, year, payment: p }) {
  const rows = [
    ['Receipt number', p.receipt_no || '—'],
    ['Date', day(p.paid_at)],
    ...(p.payer_name ? [['Paid by', p.payer_name]] : []), // only when the school wrote it down
    ['Learner', `${child.name} · ADM ${child.adm_no}`],
    ['Class', classOf(child)],
    ['Paid with', howPaid(p)],
    ['Fee year', year],
  ];
  return open(`Receipt ${p.receipt_no || ''} — ${child.name}`, `
      body { margin: 28px; font-size: 13px; }
      .wrap { max-width: 460px; margin: 0 auto; padding: 22px 26px; border: 1px solid #ccc; border-radius: 10px; }
      .tag { margin: 12px 0 14px; text-align: center; font-size: 12px; font-weight: bold; letter-spacing: 1px; color: #123F6B; }
      .row { display: flex; justify-content: space-between; gap: 16px; padding: 6px 0; border-bottom: 1px dashed #ddd; }
      .row .k { color: #555; white-space: nowrap; } .row .v { font-weight: bold; text-align: right; }
      .amt { display: flex; align-items: center; justify-content: space-between; margin-top: 14px; padding: 12px 14px; border: 1px solid #b9cde0; border-radius: 8px; background: #EAF1F8; font-weight: bold; color: #123F6B; }
      .amt .val { font-size: 20px; }`, `
      <div class="wrap">
        ${letterhead(school)}
        <div class="tag">OFFICIAL FEE RECEIPT</div>
        ${rows.map(([k, v]) => `<div class="row"><span class="k">${k}</span><span class="v">${safe(v)}</span></div>`).join('')}
        <div class="amt"><span>Amount paid</span><span class="val">KES ${money(p.amount)}</span></div>
        <p class="foot">Made by LogiQ-Taaluma from the fee records of the school. With questions, contact its finance office.</p>
      </div>`);
}

export function printStatement({ school, child, fees, year }) {
  const { payments = [], concession_items: concessions = [], extra_items: extras = [] } = fees;
  const credit = Number(fees.credit || 0);
  const balance = Number(fees.balance);
  const num = (amount) => `<td class="num">${money(amount)}</td>`;
  const terms = [1, 2, 3].map((n) => `<tr><td>Term ${n}</td>${num(fees[`billed_t${n}`])}</tr>`).join('');
  const closing = [['Billed', fees.billed], ['Paid', -fees.paid], ['Bursaries and discounts', -fees.concessions], ['Paid ahead, from before', -credit]]
    .filter(([name, amount]) => Number(amount) || name === 'Billed' || name === 'Paid')
    .map(([name, amount]) => `<tr><td>${name}</td><td class="num">${amount < 0 ? `− ${money(-amount)}` : money(amount)}</td></tr>`).join('');
  return open(`Fee statement ${year} — ${child.name}`, `
      body { margin: 24px; font-size: 12px; }
      .tag { margin: 12px 0; text-align: center; font-size: 13px; font-weight: bold; letter-spacing: 1px; }
      .who { margin: 0 0 4px; font-size: 12.5px; }
      h4 { margin: 16px 0 6px; font-size: 12px; color: #123F6B; }
      table { width: 100%; border-collapse: collapse; }
      tr { page-break-inside: avoid; }
      th, td { padding: 5px 8px; border: 1px solid #bbb; text-align: left; }
      th { background: #f0f0f0; font-size: 11px; }
      .num { width: 130px; text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
      .total td { font-weight: bold; background: #f6f6f6; }
      .last td { font-size: 14px; }
      .note { margin: 6px 0 0; font-size: 11px; color: #555; }`, `
      ${letterhead(school)}
      <p class="tag">FEE STATEMENT ${year}</p>
      <p class="who"><strong>${safe(child.name)}</strong> · ADM ${safe(child.adm_no)} · ${safe(classOf(child))} · ${fees.is_boarder ? 'Boarder' : 'Day scholar'}</p>
      <h4>Billed</h4>
      <table>
        <tr><th>Term</th><th class="num">KES</th></tr>
        ${terms}
        <tr class="total"><td>All of ${year}</td>${num(fees.billed)}</tr>
      </table>
      ${extras.length ? `<p class="note">With what was added to an invoice: ${extras.map((e) => `${safe(e.label)} ${money(e.amount)} (Term ${safe(e.term)})`).join(', ')}.</p>` : ''}
      ${concessions.length ? `<h4>Bursaries and discounts</h4>
      <table>
        <tr><th>Date</th><th>What</th><th class="num">KES</th></tr>
        ${concessions.map((c) => `<tr><td>${day(c.date)}</td><td>${safe(plainLabel(c.label))}</td>${num(c.amount)}</tr>`).join('')}
        <tr class="total"><td colspan="2">Total</td>${num(fees.concessions)}</tr>
      </table>` : ''}
      <h4>Payments</h4>
      <table>
        <tr><th>Date</th><th>Receipt number</th><th>Paid with</th><th class="num">KES</th></tr>
        ${payments.map((p) => `<tr><td>${day(p.paid_at)}</td><td>${safe(p.receipt_no || '—')}</td><td>${safe(howPaid(p))}</td>${num(p.amount)}</tr>`).join('') || `<tr><td colspan="4">No payment for ${year} yet.</td></tr>`}
        <tr class="total"><td colspan="3">Total</td>${num(fees.paid)}</tr>
      </table>
      <h4>${balance < 0 ? 'Paid ahead' : 'Still to pay'}</h4>
      <table>
        ${closing}
        <tr class="total last"><td>${balance < 0 ? 'Paid ahead' : `Still to pay for ${year}`}</td><td class="num">KES ${money(Math.abs(balance))}</td></tr>
      </table>
      <p class="foot">Made by LogiQ-Taaluma from the fee records of ${safe(school.name || 'the school')} on ${day(new Date())}. With questions, contact the finance office of the school.</p>`);
}
