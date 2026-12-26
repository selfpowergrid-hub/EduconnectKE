// What the Library prints: its reports and lists, and the paper of a delivery, to sign when the
// books come. Each opens in a window of its own, and gives false when the browser did not let
// that window open.

import { money, subjectName } from './format';
import { classesOf, SOURCES, span, total } from './library';
import { safe } from './printPeople';

const day = (text, month = 'long') => new Date(`${text.slice(0, 10)}T00:00`).toLocaleDateString('en-GB', { day: 'numeric', month, year: 'numeric' });
export const shortDay = (text) => (text ? day(text, 'short') : '');
const whole = (html) => html.replace(/\b(Form|Grade) (?=\d)/g, '$1&nbsp;'); // "Form 3" stays on one line
const inCss = (text) => `"${text.replace(/["\\\r\n<]/g, ' ')}"`;

// school: from the sign-in. logo: its picture, if it has one. foot: at the bottom of every page.
function open({ school, logo, title, isWide, corner = '', foot = title, body }) {
  const w = window.open('', '_blank');
  if (!w) return false;
  const place = [school.address, school.county && `${school.county} County`, school.phone].filter(Boolean).join(' · ');
  w.document.write(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${safe(title)}</title><style>
    @page { size: A4 ${isWide ? 'landscape' : 'portrait'}; margin: 13mm 12mm 16mm;
      @bottom-left { content: ${inCss(foot)}; font: 9px Arial, sans-serif; color: #555; }
      @bottom-right { content: "Page " counter(page) " of " counter(pages); font: 9px Arial, sans-serif; color: #555; } }
    * { box-sizing: border-box; }
    body { font: 11px/1.4 Arial, sans-serif; color: #111; margin: 0 auto; padding: 24px; max-width: ${isWide ? 1080 : 760}px; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
    header { display: flex; align-items: center; gap: 14px; padding-bottom: 10px; border-bottom: 2px solid #111; }
    header img { width: 52px; height: 52px; object-fit: contain; } header div { flex: 1; }
    h1 { font-size: 18px; line-height: 1.2; margin: 0; } h2 { font-size: 14px; margin: 12px 0 2px; }
    header p, .about { margin: 2px 0 0; color: #444; }
    .corner { flex: none; text-align: right; font-weight: bold; font-size: 12px; } .void { color: #B3261E; } .about.void { margin-top: 10px; }
    table { width: 100%; border-collapse: collapse; margin: 12px 0 0; }
    th, td { border: 1px solid #b5b5b5; padding: 4px 7px; text-align: left; vertical-align: top; }
    th { background: #ececec; font-size: 10px; vertical-align: bottom; } th.of { text-align: center; }
    tr { break-inside: avoid; }
    small { display: block; color: #555; font-size: 9.5px; }
    .num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; } .code { white-space: nowrap; } .dim { color: #666; }
    .long { font-size: 9.5px; line-height: 1.35; } .long th { font-size: 9px; } .long th, .long td { padding: 2.5px 5px; }
    .group td { background: #f6f6f6; font-weight: bold; break-after: avoid; } .group { break-after: avoid; } .group small { display: inline; font-weight: normal; margin-left: 8px; }
    .sum td { font-weight: bold; } .all td { font-weight: bold; background: #ececec; }
    .facts { width: auto; margin-top: 10px; } .facts td { border: 0; padding: 2px 18px 2px 0; } .facts td:first-child { color: #555; }
    .sign { display: flex; gap: 30px; margin-top: 52px; break-inside: avoid; } .sign div { flex: 1; border-top: 1px solid #333; padding-top: 4px; font-size: 10px; color: #333; }
    .noprint { text-align: center; margin-top: 22px; } .noprint button { padding: 8px 22px; }
    @media print { body { padding: 0; max-width: none; } .noprint { display: none; } }
  </style></head><body>
    <header>${logo ? `<img src="${safe(logo)}" alt="">` : ''}<div><h1>${safe(school.schoolName || 'School')}</h1>${place ? `<p>${safe(place)}</p>` : ''}</div><div class="corner">${corner || 'Library'}</div></header>
    ${body}
    <div class="noprint"><button onclick="window.print()">Print</button></div>
  </body></html>`);
  w.document.close();
  w.focus();
  return true;
}

const printed = () => `Printed ${new Date().toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`;
const signs = (names) => (names?.length ? `<div class="sign">${names.map((name) => `<div>${safe(name)}</div>`).join('')}</div>` : '');

// A report or a list, as one table.
//   title, about   above it
//   columns        [{ label, value(row), under(row), is, of, isSpare }]. is: 'num' stands on the right, 0 is a
//                  line; 'code' stays on one line, and so does 'number', but not what is under it; 'space' has room
//                  to write in. under: small, below the value. of: a heading
//                  above this column and those beside it with the same one. isSpare: it is left
//                  out when no row has anything there
//   rows           for value(row), and between them { group: 'Form 3', note }: a heading in the
//                  table, or { sum: 'Form 3, together', ... }: a total, which has figures only
//   all            the last row: { sum, ... }
//   isCounted      the rows have a number in front
//   isLong         small, so that more rows are on a page
//   sign           who signs below it
export function printList({ school, logo, title, about, columns: asked, rows, all, isWide, isCounted, isLong, sign }) {
  const columns = asked.filter((one) => !one.isSpare || rows.some((row) => one.value(row)));
  const first = columns.findIndex((one) => one.is === 'num'); // a total has its name over the columns before this one
  const text = (value) => (value === null || value === undefined || value === '' ? '' : whole(safe(value)));
  const figure = (value) => (value === null || value === undefined ? '' : value ? money(value) : '<span class="dim">–</span>');
  const cells = (row, some) => some.map(({ value, under, is }) => {
    const more = under && text(under(row));
    if (is === 'space') return `<td style="width:${isLong ? 58 : 100}px;height:25px">${text(value(row))}</td>`;
    if (is === 'number') return `<td><span class="code">${text(value(row))}</span>${more ? `<small>${more}</small>` : ''}</td>`;
    return `<td${is ? ` class="${is}"` : ''}>${is === 'num' ? figure(value(row)) : text(value(row))}${more ? `<small>${more}</small>` : ''}</td>`;
  }).join('');
  const sum = (row, kind) => `<tr class="${kind}"><td colspan="${first + (isCounted ? 1 : 0)}">${text(row.sum)}</td>${columns.slice(first).map(({ value, is }) => `<td class="num">${is === 'num' ? figure(value(row)) : ''}</td>`).join('')}</tr>`;
  let n = 0;
  const line = (row) => {
    if (row.group) return `<tr class="group"><td colspan="${columns.length + (isCounted ? 1 : 0)}">${text(row.group)}${row.note ? `<small>${text(row.note)}</small>` : ''}</td></tr>`;
    if (row.sum) return sum(row, 'sum');
    n += 1;
    return `<tr>${isCounted ? `<td class="num dim">${n}</td>` : ''}${cells(row, columns)}</tr>`;
  };
  const hasOf = columns.some((one) => one.of);
  const label = ({ label: name, is }, rowspan) => `<th${is === 'num' ? ' class="num"' : ''}${rowspan ? ' rowspan="2"' : ''}>${safe(name)}</th>`;
  const count = isCounted ? `<th${hasOf ? ' rowspan="2"' : ''}></th>` : '';
  const upper = columns.map((one, i) => (!one.of ? label(one, true) : one.of === columns[i - 1]?.of ? '' : `<th class="of" colspan="${columns.filter((other) => other.of === one.of).length}">${safe(one.of)}</th>`)).join('');
  const head = hasOf ? `<tr>${count}${upper}</tr><tr>${columns.filter((one) => one.of).map((one) => label(one)).join('')}</tr>` : `<tr>${count}${columns.map((one) => label(one)).join('')}</tr>`;
  return open({
    school, logo, title, isWide,
    body: `<h2>${safe(title)}</h2><p class="about">${[about, `${printed()}.`].filter(Boolean).map(safe).join(' ')}</p>
    <table${isLong ? ' class="long"' : ''}><thead>${head}</thead><tbody>${rows.map(line).join('')}${all ? sum(all, 'all') : ''}</tbody></table>${signs(sign)}`,
  });
}

// title: (id) => the title
export function printDelivery({ school, logo, receipt, title }) {
  const { lines } = receipt;
  const cost = total(lines, (line) => line.quantity * (line.price || 0));
  const rows = lines.map((line, i) => {
    const one = title(line.title_id);
    return `<tr><td class="num dim">${i + 1}</td><td>${safe(one?.name)}${one?.author ? `<small>${safe(one.author)}</small>` : ''}</td><td>${safe(subjectName(one?.subject))}</td><td>${whole(safe(one && classesOf(one)))}</td><td class="code">${safe(span(line.first, line.last))}</td><td class="num">${money(line.quantity)}</td>${cost ? `<td class="num">${line.price === null ? '' : money(line.price)}</td><td class="num">${line.price === null ? '' : money(line.price * line.quantity)}</td>` : ''}</tr>`;
  }).join('');
  const facts = [
    [receipt.is_opening ? 'Counted on' : 'Received on', day(receipt.received_on)], ['Where from', SOURCES[receipt.source]], ['Delivered by', receipt.from_whom],
    ['Delivery note or invoice', receipt.reference], ['Notes', receipt.note], ['Recorded by', receipt.who],
  ].filter(([, value]) => value).map(([name, value]) => `<tr><td>${name}</td><td>${safe(value)}</td></tr>`).join('');
  const kind = receipt.is_opening ? 'Books counted' : 'Books received';
  return open({
    school, logo, title: receipt.receipt_no, foot: `${kind}, ${receipt.receipt_no}`,
    corner: `${kind}<br>${safe(receipt.receipt_no)}${receipt.is_void ? '<br><span class="void">TAKEN BACK</span>' : ''}`,
    body: `${receipt.is_void ? `<p class="about void">This delivery was taken back, so its books are not in the stock. Reason: ${safe(receipt.void_reason)}</p>` : ''}
    <table class="facts">${facts}</table>
    <table><thead><tr><th></th><th>Title</th><th>Subject</th><th>Class</th><th>Numbers of the books</th><th class="num">Books</th>${cost ? '<th class="num">Price of one</th><th class="num">Cost (KES)</th>' : ''}</tr></thead>
      <tbody>${rows}<tr class="all"><td colspan="5">Together</td><td class="num">${money(total(lines, (line) => line.quantity))}</td>${cost ? `<td></td><td class="num">${money(cost)}</td>` : ''}</tr></tbody></table>
    ${signs([receipt.is_opening ? 'Counted by (name, sign, date)' : 'Delivered by (name, sign, date)', receipt.is_opening ? 'Checked by (name, sign, date)' : 'Received by (name, sign, date)', 'Head of institution (sign, stamp)'])}
    <p class="about" style="margin-top:14px">${printed()}.</p>`,
  });
}

// The books of a class, one line for each learner, to sign when the books are given.
//   klass    readClass() in textbooks.js.   titles  which of its titles are on it
//   isEmpty  without the numbers, to write in by hand. A line stands where a learner does not
//            take the subject
export function printIssueList({ school, logo, klass, name, titles, about, isEmpty }) {
  const cell = (learner, { id }) => klass.loansOf(learner.id).find((one) => one.title_id === id) || klass.sharesOf(learner.id).find((one) => one.title_id === id);
  const rows = isEmpty ? klass.learners : klass.learners.filter((learner) => titles.some((one) => cell(learner, one)));
  const inFull = titles.filter((one) => klass.shortName(one.id) !== one.title.name).map((one) => `${klass.shortName(one.id)}: ${one.title.name}`);
  const hasStreams = new Set(rows.map((learner) => learner.stream)).size > 1;
  return printList({
    school, logo, title: `Books of ${name}`, about: [about, inFull.length && `${inFull.join('. ')}.`].filter(Boolean).join(' '), rows, isWide: titles.length > 3, isCounted: true, isLong: titles.length > 5,
    sign: ['Given by (name, sign, date)', 'Class teacher (name, sign, date)'],
    columns: [
      { label: 'Learner', value: (learner) => learner.name },
      { label: 'Adm no.', is: 'code', value: (learner) => learner.adm_no },
      ...(hasStreams ? [{ label: 'Stream', value: (learner) => learner.stream }] : []),
      ...titles.map((one) => ({
        label: klass.shortName(one.id), is: isEmpty ? 'space' : 'number', value: (learner) => (isEmpty ? (klass.takes(learner, one.subject) === 'no' ? '–' : '') : cell(learner, one)?.number),
        under: (learner) => (cell(learner, one)?.with_name ? `with ${cell(learner, one).with_name}` : ''),
      })),
      { label: 'Signature', is: 'space', value: () => '' },
    ],
  });
}
