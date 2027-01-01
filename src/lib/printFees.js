// What the fee pages print: receipts, and the statement of a learner. Both open in a window of
// their own. Each gives false when the browser did not let that window open.

import { nameOf } from './format';
import { safe } from './printPeople';
import { GRADE_CODE_TO_NAME } from './schoolLevels';

// KES amount in words for receipts, e.g. 15250 -> "Fifteen Thousand Two
// Hundred and Fifty Shillings Only".
const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
  "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function threeDigitsInWords(n) {
  const parts = [];
  if (n >= 100) {
    parts.push(ONES[Math.floor(n / 100)] + " Hundred");
    n %= 100;
    if (n > 0) parts.push("and");
  }
  if (n >= 20) {
    parts.push(TENS[Math.floor(n / 10)] + (n % 10 ? "-" + ONES[n % 10] : ""));
  } else if (n > 0) {
    parts.push(ONES[n]);
  }
  return parts.join(" ");
}

export function amountInWords(amount) {
  let n = Math.round(Number(amount) || 0);
  if (n <= 0) return "Zero Shillings Only";
  const groups = [];
  const names = ["", " Thousand", " Million", " Billion"];
  let gi = 0;
  while (n > 0 && gi < names.length) {
    const chunk = n % 1000;
    if (chunk > 0) groups.unshift(threeDigitsInWords(chunk) + names[gi]);
    n = Math.floor(n / 1000);
    gi += 1;
  }
  return groups.join(" ") + " Shillings Only";
}

// receipt: as receiptOfPayment() or a new payment gives it (components/fees/Receipt.jsx).
// balance: what the learner owes now, for the whole year.
export function printReceipt({ school, receipt: rv, year, balance }) {
  const s = rv.student;
  const rows = [
    ...(rv.allocations || []).map(a =>
      `<tr><td>${safe(a.description)}${a.invoice_no ? ` <span class="mut">(${safe(a.invoice_no)})</span>` : ""}</td><td class="amt">${Number(a.amount).toLocaleString()}</td></tr>`),
    ...(rv.virtualAllocations || []).map(a =>
      `<tr><td>${safe(a.description)} <span class="mut">(Term ${a.term} — to be invoiced)</span></td><td class="amt">${Math.round(Number(a.amount)).toLocaleString()}</td></tr>`),
  ].join("");
  const creditLine = rv.virtualAllocations !== undefined
    ? (rv.prepayNext > 0.005 ? `<tr><td>Prepayment for ${year + 1}</td><td class="amt">${Math.round(rv.prepayNext).toLocaleString()}</td></tr>` : '')
    : (rv.credit > 0 ? `<tr><td>Credit carried forward</td><td class="amt">${rv.credit.toLocaleString()}</td></tr>` : '');
  const w = window.open('', '_blank', 'width=440,height=640');
  if (!w) return false;
  w.document.write(`<!doctype html><html><head><title>${rv.receiptNo}</title><style>
      body { font-family: 'Courier New', monospace; font-size: 12.5px; color: #111; margin: 18px; position: relative; }
      h2 { text-align: center; margin: 0 0 2px; font-size: 15px; }
      .sub { text-align: center; margin: 0 0 12px; font-size: 11px; }
      .line { border-top: 1px dashed #555; margin: 8px 0; }
      table { width: 100%; border-collapse: collapse; }
      td { padding: 3px 0; vertical-align: top; }
      .amt { text-align: right; white-space: nowrap; }
      .mut { color: #666; font-size: 10.5px; }
      .tot td { border-top: 1px solid #111; font-weight: bold; padding-top: 6px; }
      .void { position: absolute; top: 38%; left: 8%; font-size: 52px; color: rgba(192,57,43,0.35);
              transform: rotate(-24deg); font-weight: bold; letter-spacing: 8px; }
      .words { font-size: 11px; font-style: italic; margin-top: 6px; }
      .foot { margin-top: 14px; font-size: 10.5px; color: #444; text-align: center; }
      @media print { .noprint { display: none; } }
    </style></head><body>
      ${rv.isVoid ? '<div class="void">VOID</div>' : ''}
      <h2>${safe(school.schoolName || 'School')}</h2>
      <p class="sub">${safe(school.address)} ${school.phone ? '· ' + safe(school.phone) : ''}<br/>OFFICIAL FEE RECEIPT</p>
      <div class="line"></div>
      <table>
        <tr><td>Receipt No:</td><td class="amt"><strong>${rv.receiptNo}</strong></td></tr>
        <tr><td>Date:</td><td class="amt">${new Date(rv.paidAt).toLocaleString()}</td></tr>
        <tr><td>Student:</td><td class="amt">${s ? safe(nameOf(s)) : '—'}</td></tr>
        <tr><td>Adm No:</td><td class="amt">${safe(s?.adm_no) || '—'}</td></tr>
        ${rv.payerName ? `<tr><td>Paid by:</td><td class="amt">${safe(rv.payerName)}</td></tr>` : ''}
        <tr><td>Method:</td><td class="amt">${(rv.method || '—').toUpperCase()}${rv.reference ? ' · ' + safe(rv.reference) : ''}</td></tr>${rv.goods ? `
        <tr><td>Goods:</td><td class="amt" style="white-space:normal">${safe(rv.goods)}</td></tr>` : ''}
      </table>
      <div class="line"></div>
      <table>
        <tr><td><strong>SETTLED</strong></td><td class="amt"><strong>KES</strong></td></tr>
        ${rows || '<tr><td class="mut" colspan="2">Held as credit — nothing outstanding at time of payment.</td></tr>'}
        ${creditLine}
        <tr class="tot"><td>TOTAL PAID</td><td class="amt">${rv.amount.toLocaleString()}</td></tr>
      </table>
      <p class="words">Amount in words: ${amountInWords(rv.amount)}</p>
      ${balance !== null ? `<div class="line"></div><table><tr><td>Balance (${year}):</td><td class="amt"><strong>KES ${balance.toLocaleString()}</strong></td></tr></table>` : ''}
      <p class="foot">Generated by LogiQ-Taaluma · ${new Date().toLocaleString()}</p>
      <div class="noprint" style="text-align:center;margin-top:14px;">
        <button onclick="window.print()" style="padding:8px 22px;">Print</button>
      </div>
    </body></html>`);
  w.document.close();
  w.focus();
  return true;
}

// info: logo, motto and principal of the school. breakdown: from feeBalance.js. The other
// lists may hold the rows of all learners.
export function printStatement({ school, info, learner: s, stream, category, year, breakdown: bd, invoices, payments, adjustments, bursaries, receiptNo }) {
  const fmt = (n) => Math.round(Number(n) || 0).toLocaleString();

  // Chronological entries. Debits per term use the effective owed (so the
  // statement always reconciles with the balance shown everywhere), dated
  // by the term's first invoice or, when not yet invoiced, the term start.
  const TERM_START = { 1: `${year}-01-01`, 2: `${year}-05-01`, 3: `${year}-09-01` };
  const entries = [];
  [1, 2, 3].forEach(t => {
    const term = bd.terms[t];
    if (term.owed <= 0.005) return;
    const invs = invoices.filter(i => i.student_id === s.id && Number(i.term) === t && i.status !== 'cancelled');
    entries.push({
      date: invs.length ? invs[0].issue_date : TERM_START[t],
      desc: `Term ${t} fees${invs.length
        ? ` — Invoice ${invs.map(i => i.invoice_no).join(', ')}`
        : ' — per fee structure (not yet invoiced)'}`,
      debit: term.owed, credit: 0,
    });
  });
  payments.filter(p => p.student_id === s.id && p.status === 'active').forEach(p => {
    const no = receiptNo(p);
    entries.push({
      date: p.paid_at,
      desc: `Payment — ${(p.method || 'cash').toUpperCase()}${p.reference ? ' ' + p.reference : ''}${no ? ` · Receipt ${no}` : ''}${p.payer_name ? ` · by ${p.payer_name}` : ''}`,
      debit: 0, credit: Number(p.amount),
    });
  });
  adjustments.filter(a => a.student_id === s.id && a.status === 'active').forEach(a => {
    entries.push({
      date: a.created_at,
      desc: `${a.kind.charAt(0).toUpperCase() + a.kind.slice(1).replace('_', ' ')} — ${a.reason}`,
      debit: 0, credit: Number(a.amount),
    });
  });
  bursaries.filter(b => b.student_id === s.id && b.status === 'active').forEach(b => {
    entries.push({
      date: b.created_at,
      desc: `Bursary — ${b.fee_sponsors?.name || 'Sponsor'}${b.reference ? ` (${b.reference})` : ''}`,
      debit: 0, credit: Number(b.amount),
    });
  });
  entries.sort((a, b) => new Date(a.date) - new Date(b.date));
  // What was paid before the school used this app. Without it the last balance was not the
  // balance at the top.
  if (bd.year.credit > 0.005) entries.unshift({ date: `${year}-01-01`, desc: 'Paid ahead, brought forward', debit: 0, credit: bd.year.credit });
  let running = 0;
  entries.forEach(e => { running += e.debit - e.credit; e.balance = running; });

  const txnRows = entries.map(e => `
      <tr>
        <td>${new Date(e.date).toLocaleDateString()}</td>
        <td>${safe(e.desc)}</td>
        <td class="num">${e.debit > 0.005 ? fmt(e.debit) : ''}</td>
        <td class="num">${e.credit > 0.005 ? fmt(e.credit) : ''}</td>
        <td class="num${e.balance < -0.005 ? ' cr' : ''}">${fmt(Math.abs(e.balance))}${e.balance < -0.005 ? ' CR' : ''}</td>
      </tr>`).join('');

  const annexure = [1, 2, 3].map(t => {
    const term = bd.terms[t];
    if (term.rows.length === 0) return '';
    return `
        <h4>Term ${t}${term.isReal ? '' : ' <span class="note">(per fee structure — not yet invoiced)</span>'}</h4>
        <table>
          <thead><tr><th>Votehead</th><th class="num">Owed</th><th class="num">Paid</th>${term.concession > 0.005 ? '<th class="num">Concession</th>' : ''}<th class="num">Balance</th></tr></thead>
          <tbody>
            ${term.rows.map(r => `<tr><td>${safe(r.code)} ${safe(r.description)}</td><td class="num">${fmt(r.owed)}</td><td class="num">${fmt(r.paid)}</td>${term.concession > 0.005 ? `<td class="num">${fmt(r.concession)}</td>` : ''}<td class="num">${fmt(r.balance)}</td></tr>`).join('')}
            <tr class="total"><td>Term ${t} total</td><td class="num">${fmt(term.owed)}</td><td class="num">${fmt(term.paid)}</td>${term.concession > 0.005 ? `<td class="num">${fmt(term.concession)}</td>` : ''}<td class="num">${fmt(term.balance)}</td></tr>
          </tbody>
        </table>`;
  }).join('');

  const bal = bd.year.balance;
  const contact1 = [school.address, [school.subCounty, school.county].filter(Boolean).join(', ')].filter(Boolean).join(' · ');
  const contact2 = [school.phone ? `Tel: ${school.phone}` : '', school.email ? `Email: ${school.email}` : '', info.website || ''].filter(Boolean).join(' · ');

  const w = window.open('', '_blank');
  if (!w) return false;
  w.document.write(`<!doctype html><html><head><title>Fee Statement — ${safe(nameOf(s))} — ${year}</title><style>
      body { font-family: Arial, sans-serif; font-size: 12px; color: #111; margin: 26px; }
      .letterhead { display: flex; align-items: center; gap: 18px; justify-content: center; }
      .letterhead img { width: 70px; height: 70px; object-fit: contain; }
      .lh-text { text-align: center; }
      .lh-text h2 { margin: 0; font-size: 19px; letter-spacing: 0.5px; text-transform: uppercase; }
      .lh-line { color: #333; font-size: 11px; margin-top: 2px; }
      .motto { font-style: italic; color: #555; font-size: 11px; margin-top: 3px; }
      .lh-rule { border: none; border-top: 3px double #333; margin: 10px 0 8px; }
      .doc-title { text-align: center; font-weight: bold; letter-spacing: 1.5px; margin: 0 0 14px; font-size: 13px; }
      .who { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 6px; padding: 8px 10px; background: #f7f7f7; border: 1px solid #ddd; border-radius: 6px; margin-bottom: 12px; font-size: 12px; }
      .sumrow { display: flex; gap: 8px; margin-bottom: 14px; }
      .sumcell { flex: 1; border: 1px solid #ccc; border-radius: 6px; padding: 7px 9px; text-align: center; }
      .sumcell .l { font-size: 9.5px; text-transform: uppercase; color: #666; letter-spacing: 0.5px; }
      .sumcell .v { font-family: 'Courier New', monospace; font-weight: bold; font-size: 14px; margin-top: 2px; }
      h3 { margin: 16px 0 5px; font-size: 13px; border-bottom: 2px solid #333; padding-bottom: 3px; }
      h4 { margin: 12px 0 4px; font-size: 12px; color: #1A5F9C; }
      .note { font-weight: normal; color: #777; font-size: 10px; }
      table { width: 100%; border-collapse: collapse; page-break-inside: avoid; }
      th, td { border: 1px solid #bbb; padding: 4px 7px; text-align: left; }
      th { background: #f0f0f0; font-size: 9.5px; text-transform: uppercase; }
      .num { text-align: right; font-family: 'Courier New', monospace; white-space: nowrap; }
      .cr { color: #1B6B3A; }
      .total td { font-weight: bold; background: #fafafa; }
      .closing { margin-top: 10px; padding: 9px 12px; border: 1.5px solid #333; border-radius: 6px; display: flex; justify-content: space-between; font-weight: bold; font-size: 13px; }
      .sig { margin-top: 26px; display: flex; justify-content: space-between; font-size: 11px; gap: 30px; }
      .sig div { flex: 1; border-top: 1px solid #333; padding-top: 4px; }
      .foot { margin-top: 14px; font-size: 9.5px; color: #777; text-align: center; }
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
      <p class="doc-title">STUDENT FEE STATEMENT — ${year}</p>

      <div class="who">
        <span><strong>${safe(nameOf(s))}</strong> · ADM ${safe(s.adm_no)}</span>
        <span>${GRADE_CODE_TO_NAME[s.level_id] || s.level_id}${stream ? ` · ${safe(stream)}` : ''} · ${safe(category)}</span>
        <span>Statement date: ${new Date().toLocaleDateString()}</span>
      </div>

      <div class="sumrow">
        <div class="sumcell"><div class="l">Billed</div><div class="v">${fmt(bd.year.owed)}</div></div>
        <div class="sumcell"><div class="l">Paid</div><div class="v">${fmt(bd.year.paid)}</div></div>
        ${bd.year.concession > 0.005 ? `<div class="sumcell"><div class="l">Bursaries & Discounts</div><div class="v">${fmt(bd.year.concession)}</div></div>` : ''}${bd.year.credit > 0.005 ? `<div class="sumcell"><div class="l">Brought forward</div><div class="v">${fmt(bd.year.credit)}</div></div>` : ''}
        <div class="sumcell"><div class="l">${bal < -0.005 ? 'Overpaid' : 'Balance'}</div><div class="v">${fmt(Math.abs(bal))}</div></div>
      </div>

      <h3>Transactions</h3>
      <table>
        <thead><tr><th>Date</th><th>Particulars</th><th class="num">Charges (KES)</th><th class="num">Payments / Credits</th><th class="num">Balance</th></tr></thead>
        <tbody>${txnRows || '<tr><td colspan="5">No transactions recorded for this year.</td></tr>'}</tbody>
      </table>
      <div class="closing">
        <span>CLOSING BALANCE ${bal < -0.005 ? '(IN CREDIT)' : ''}</span>
        <span>KES ${fmt(Math.abs(bal))}${bal < -0.005 ? ' CR' : ''}</span>
      </div>

      <h3>Annexure — Votehead Breakdown</h3>
      ${annexure || '<p class="note">No charges for this year.</p>'}

      <div class="sig">
        <div>Prepared by (Finance Office)</div>
        ${info.principal_name ? `<div>${safe(info.principal_name)}, Principal</div>` : '<div>Principal</div>'}
        <div>Official Stamp</div>
      </div>
      <p class="foot">System-generated from ${safe(school.schoolName || 'the school')}'s fee records via LogiQ-Taaluma · ${new Date().toLocaleString()} · Terms marked "not yet invoiced" are billed per the published fee structure.</p>
      <div class="noprint" style="text-align:center;margin-top:16px;">
        <button onclick="window.print()" style="padding:8px 24px;">Print / Save as PDF</button>
      </div>
    </body></html>`);
  w.document.close();
  w.focus();
  return true;
}
