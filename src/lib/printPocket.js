// What the Pocket money page prints: the statement of one learner. It opens in a window of its
// own, and gives false when the browser did not let that window open.

import { className, money, nameOf } from './format';
import { safe } from './printPeople';

// info: logo and motto of the school. rows: what counts, the oldest first.
export function printPocketStatement({ school, info, learner: s, rows }) {
  let running = 0;
  const lines = rows.map(t => {
    running += t.kind === 'deposit' ? Number(t.amount) : -Number(t.amount);
    return `<tr>
      <td>${new Date(t.txn_at).toLocaleString()}</td>
      <td>${t.kind === 'deposit' ? 'Deposit' : 'Withdrawal'}${t.party ? ` — ${t.kind === 'deposit' ? 'from' : 'to'} ${safe(t.party)}` : ''}${t.method ? ` · ${t.method.toUpperCase()}` : ''}${t.reference ? ` · ${safe(t.reference)}` : ''}${t.notes ? ` · ${safe(t.notes)}` : ''}</td>
      <td class="num">${t.kind === 'deposit' ? money(t.amount) : ''}</td>
      <td class="num">${t.kind === 'withdrawal' ? money(t.amount) : ''}</td>
      <td class="num">${money(running)}</td>
    </tr>`;
  }).join('');
  const contact1 = [school.address, [school.subCounty, school.county].filter(Boolean).join(', ')].filter(Boolean).join(' · ');
  const contact2 = [school.phone ? `Tel: ${school.phone}` : '', school.email ? `Email: ${school.email}` : ''].filter(Boolean).join(' · ');

  const w = window.open('', '_blank');
  if (!w) return false;
  w.document.write(`<!doctype html><html><head><title>Pocket Money Statement — ${safe(nameOf(s))}</title><style>
    body { font-family: Arial, sans-serif; font-size: 12px; color: #111; margin: 26px; }
    .letterhead { display: flex; align-items: center; gap: 18px; justify-content: center; }
    .letterhead img { width: 68px; height: 68px; object-fit: contain; }
    .lh-text { text-align: center; }
    .lh-text h2 { margin: 0; font-size: 19px; text-transform: uppercase; letter-spacing: 0.5px; }
    .lh-line { color: #333; font-size: 11px; margin-top: 2px; }
    .motto { font-style: italic; color: #555; font-size: 11px; margin-top: 3px; }
    .lh-rule { border: none; border-top: 3px double #333; margin: 10px 0 8px; }
    .doc-title { text-align: center; font-weight: bold; letter-spacing: 1.5px; margin: 0 0 12px; font-size: 13px; }
    .who { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 6px; padding: 8px 10px; background: #f7f7f7; border: 1px solid #ddd; border-radius: 6px; margin-bottom: 12px; }
    table { width: 100%; border-collapse: collapse; }
    th, td { border: 1px solid #bbb; padding: 4px 7px; text-align: left; }
    th { background: #f0f0f0; font-size: 9.5px; text-transform: uppercase; }
    .num { text-align: right; font-family: 'Courier New', monospace; white-space: nowrap; }
    .closing { margin-top: 10px; padding: 9px 12px; border: 1.5px solid #333; border-radius: 6px; display: flex; justify-content: space-between; font-weight: bold; font-size: 13px; }
    .sig { margin-top: 26px; display: flex; justify-content: space-between; gap: 30px; font-size: 11px; }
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
    <p class="doc-title">STUDENT POCKET MONEY STATEMENT</p>
    <div class="who">
      <span><strong>${safe(nameOf(s))}</strong> · ADM ${safe(s.adm_no)}</span>
      <span>${className(s.level_id)}</span>
      <span>Statement date: ${new Date().toLocaleDateString()}</span>
    </div>
    <table>
      <thead><tr><th>Date</th><th>Particulars</th><th class="num">Deposits (KES)</th><th class="num">Withdrawals</th><th class="num">Balance</th></tr></thead>
      <tbody>${lines || '<tr><td colspan="5">No transactions recorded.</td></tr>'}</tbody>
    </table>
    <div class="closing"><span>CURRENT BALANCE</span><span>KES ${money(running)}</span></div>
    <div class="sig">
      <div>Prepared by (Finance Office)</div>
      <div>Parent / Guardian</div>
    </div>
    <p class="foot">Pocket money is held in trust for the student and is separate from school fees. Generated via LogiQ-Taaluma · ${new Date().toLocaleString()}</p>
    <div class="noprint" style="text-align:center;margin-top:16px;">
      <button onclick="window.print()" style="padding:8px 24px;">Print / Save as PDF</button>
    </div>
  </body></html>`);
  w.document.close();
  w.focus();
  return true;
}
