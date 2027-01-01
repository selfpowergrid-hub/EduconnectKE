// What the Library prints: its reports and lists, and the paper of a delivery, to sign when the
// books come. Each opens in a window of its own, and gives false when the browser did not let
// that window open.

import { className, money, subjectName } from './format';
import { classesOf, SOURCES, span, total } from './library';
import { safe } from './printPeople';
import { receivedHeading, shareBack } from './textbookReport';

export const day = (text, month = 'long') => new Date(`${text.slice(0, 10)}T00:00`).toLocaleDateString('en-GB', { day: 'numeric', month, year: 'numeric' });
export const shortDay = (text) => (text ? day(text, 'short') : '');
export const whole = (html) => html.replace(/\b(Form|Grade) (?=\d)/g, '$1&nbsp;'); // "Form 3" stays on one line
const inCss = (text) => `"${text.replace(/["\\\r\n<]/g, ' ')}"`;

// The name of the school with its picture and address. corner: what kind of paper it is.
export function letterhead({ school, logo, corner }) {
  const place = [school.address, school.county && `${school.county} County`, school.phone].filter(Boolean).join(' · ');
  return `<header>${logo ? `<img src="${safe(logo)}" alt="">` : ''}<div><h1>${safe(school.schoolName || 'School')}</h1>${place ? `<p>${safe(place)}</p>` : ''}</div><div class="corner">${corner || 'Library'}</div></header>`;
}

// school: from the sign-in. logo: its picture, if it has one. foot: at the bottom of every page.
// isCut: papers that are cut out, each with a letterhead of its own.
export function openPaper({ school, logo, title, isWide, isCut, corner = '', foot = title, body }) {
  const w = window.open('', '_blank');
  if (!w) return false;
  w.document.write(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${safe(title)}</title><style>
    @page { size: A4 ${isWide ? 'landscape' : 'portrait'}; margin: ${isCut ? '9mm 12mm' : '13mm 12mm 16mm'};
      ${isCut ? '' : `@bottom-left { content: ${inCss(foot)}; font: 9px Arial, sans-serif; color: #555; }
      @bottom-right { content: "Page " counter(page) " of " counter(pages); font: 9px Arial, sans-serif; color: #555; }`} }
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
    ${isCut ? '' : letterhead({ school, logo, corner })}
    ${body}
    <div class="noprint"><button onclick="window.print()">Print</button></div>
  </body></html>`);
  w.document.close();
  w.focus();
  return true;
}

export const printed = () => `Printed ${new Date().toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`;
export const signs = (names) => (names?.length ? `<div class="sign">${names.map((name) => `<div>${safe(name)}</div>`).join('')}</div>` : '');

// A report or a list, as one table.
//   title, about   above it. corner: the department, when it is not the Library
//   columns        [{ label, value(row), under(row), is, of, isSpare }]. is: 'num' stands on the right, 0 is a
//                  line; 'share' stands on the right as it is; 'code' stays on one line, and so
//                  does 'number', but not what is under it; 'space' has room to write in. under: small, below the value. of: a heading
//                  above this column and those beside it with the same one. isSpare: it is left
//                  out when no row has anything there
//   rows           for value(row), and between them { group: 'Form 3', note }: a heading in the
//                  table, or { sum: 'Form 3, together', ... }: a total, which has figures only
//   all            the last row: { sum, ... }
//   isCounted      the rows have a number in front
//   isLong         small, so that more rows are on a page
//   after          html between the table and who signs
//   sign           who signs below it
//   tables         more than one table, in place of columns, rows and what follows them:
//                  [{ title, about, columns, rows, all, isCounted, isLong }]
export function printList({ school, logo, title, about, isWide, corner, sign, tables, after = '', ...one }) {
  const said = (some) => some.filter(Boolean).map(safe).join(' ');
  return openPaper({
    school, logo, title, isWide, corner,
    body: `<h2>${safe(title)}</h2><p class="about">${said([about, `${printed()}.`])}</p>
    ${(tables || [one]).map((table) => `${table.title ? `<h2 style="margin-top:22px;break-after:avoid">${safe(table.title)}</h2>${table.about ? `<p class="about">${said([table.about])}</p>` : ''}` : ''}${tableOf(table)}`).join('')}${after}${signs(sign)}`,
  });
}

function tableOf({ columns: asked, rows, all, isCounted, isLong }) {
  const lines = rows.filter((row) => !row.group && !row.sum);
  const columns = asked.filter((one) => !one.isSpare || lines.some((row) => one.value(row)));
  const first = columns.findIndex((one) => one.is === 'num'); // a total has its name over the columns before this one
  const text = (value) => (value === null || value === undefined || value === '' ? '' : whole(safe(value)));
  const figure = (value) => (value === null || value === undefined ? '' : value ? money(value) : '<span class="dim">–</span>');
  const cells = (row, some) => some.map(({ value, under, is: kind }) => {
    const is = kind === 'share' ? 'num' : kind;
    const more = under && text(under(row));
    if (is === 'space') return `<td style="width:${isLong ? 58 : 100}px;height:25px">${text(value(row))}</td>`;
    if (is === 'number') return `<td><span class="code">${text(value(row))}</span>${more ? `<small>${more}</small>` : ''}</td>`;
    return `<td${is ? ` class="${is}"` : ''}>${kind === 'num' ? figure(value(row)) : text(value(row))}${more ? `<small>${more}</small>` : ''}</td>`;
  }).join('');
  const sum = (row, kind) => `<tr class="${kind}"><td colspan="${first + (isCounted ? 1 : 0)}">${text(row.sum)}</td>${columns.slice(first).map(({ value, is }) => `<td class="num">${is === 'num' ? figure(value(row)) : is === 'share' ? text(value(row)) : ''}</td>`).join('')}</tr>`;
  let n = 0;
  const line = (row) => {
    if (row.group) return `<tr class="group"><td colspan="${columns.length + (isCounted ? 1 : 0)}">${text(row.group)}${row.note ? `<small>${text(row.note)}</small>` : ''}</td></tr>`;
    if (row.sum) return sum(row, 'sum');
    n += 1;
    return `<tr>${isCounted ? `<td class="num dim">${n}</td>` : ''}${cells(row, columns)}</tr>`;
  };
  const hasOf = columns.some((one) => one.of);
  const label = ({ label: name, is }, rowspan) => `<th${is === 'num' || is === 'share' ? ' class="num"' : ''}${rowspan ? ' rowspan="2"' : ''}>${safe(name)}</th>`;
  const count = isCounted ? `<th${hasOf ? ' rowspan="2"' : ''}></th>` : '';
  const upper = columns.map((one, i) => (!one.of ? label(one, true) : one.of === columns[i - 1]?.of ? '' : `<th class="of" colspan="${columns.filter((other) => other.of === one.of).length}">${safe(one.of)}</th>`)).join('');
  const head = hasOf ? `<tr>${count}${upper}</tr><tr>${columns.filter((one) => one.of).map((one) => label(one)).join('')}</tr>` : `<tr>${count}${columns.map((one) => label(one)).join('')}</tr>`;
  return `<table${isLong ? ' class="long"' : ''}><thead>${head}</thead><tbody>${rows.map(line).join('')}${all ? sum(all, 'all') : ''}</tbody></table>`;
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
  return openPaper({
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

// The textbook report of a year, as schools write it: a block for each class with its roll, its
// subjects and its total, then the summary by class, and the notes. A class is never cut by the
// end of a page.
//   report, classes, sum  from textbookReport.js: readReport(), those that are wanted, together()
//   notes                 notesFor()
export function printYear({ school, logo, report, classes, sum, title, notes }) {
  const heading = receivedHeading(sum);
  const figure = (value, extra = '') => `<td class="num${extra}">${value === null || value === undefined ? '' : value ? money(value) : '<span class="dim">–</span>'}</td>`;
  const figures = (one) => `${[one.received, one.issued, one.returned, one.lost].map((value) => figure(value)).join('')}${figure(one.out, one.out < 0 ? ' off' : '')}`;
  const head = (first, second, learners, last) => `<thead><tr><th>${first}</th>${second ? `<th>${second}</th>` : ''}<th class="num">${learners}</th><th class="num">${heading}</th><th class="num">Textbooks issued to students</th><th class="num">Textbooks returned by students</th><th class="num">Textbooks lost</th><th class="num">Not yet returned</th>${last}</tr></thead>`;
  const block = (one) => `<tbody class="klass"><tr class="roll"><th scope="rowgroup" rowspan="${one.lines.length + 2}">${whole(safe(one.name))}</th><td>Class roll (students)</td>${figure(one.learners)}<td colspan="6"></td></tr>
    ${one.lines.map((line) => `<tr><td>${safe(line.name)}</td>${figure(line.learners)}${figures(line)}<td class="remark">${safe(line.remark)}</td></tr>`).join('')}
    <tr class="sum"><td>Total ${whole(safe(one.name))}</td><td></td>${figures(one.sum)}<td></td></tr>${one.note ? `<tr><td colspan="9"><strong>Note:</strong> ${safe(one.note).replace(/\n/g, '<br>')}</td></tr>` : ''}</tbody>`;
  const shown = classes.filter((one) => one.lines.length || one.note || classes.length === 1); // one without books is only in the summary
  const isForm = new Set(classes.map((one) => one.level_id)).size === 1;
  const from = report.earlier.map((one) => ({ ...one, out: one.books - one.returned - one.lost }));
  return openPaper({
    school, logo, title, isWide: true, foot: title,
    body: `<style>
      .year { font-size: 9.5px; line-height: 1.35; } .year th { font-size: 9px; } .year th, .year td { padding: 2.5px 6px; } .year thead .num { width: 74px; white-space: normal; }
      .klass { break-inside: avoid; } .klass th { width: 62px; background: none; font-size: 10px; vertical-align: top; } .klass > tr:first-child > * { border-top: 2px solid #111; } .roll { font-weight: bold; } .remark { width: 250px; }
      .off { font-weight: bold; } .off::after { content: ' !'; } .short { width: auto; break-inside: avoid; } .notes { margin: 6px 0 0; padding-left: 18px; } .part { break-inside: avoid; }
    </style>
    <h2>LIBRARY REPORT ${report.year}: ${heading.toUpperCase().replace('MOE', 'MoE')}, ISSUED TO STUDENTS, RETURNED AND LOST</h2>
    <p class="about">${[report.state === 'closed' && report.at && `The year was closed on ${day(report.at)}.`, `${printed()}.`].filter(Boolean).join(' ')}</p>
    <table class="year">${head('Class', 'Subject', 'No. of students', '<th>Remarks</th>')}${shown.map(block).join('')}</table>
    ${classes.length > 1 ? `<div class="part"><h2 style="margin-top:22px">Summary by class, ${report.year}</h2>
    <table class="year">${head('Class', '', 'Class roll', '<th class="num">Share of issued books returned</th>')}<tbody>
      ${classes.map((one) => `<tr><td>${whole(safe(one.name))}</td>${figure(one.learners)}${figures(one.sum)}<td class="num">${shareBack(one.sum)}</td></tr>`).join('')}
      <tr class="all"><td>Total, all ${isForm ? 'streams' : 'classes'}</td>${figure(sum.learners)}${figures(sum)}<td class="num">${shareBack(sum)}</td></tr></tbody></table></div>` : ''}
    ${from.length && classes.length === report.classes.length ? `<div class="part"><h2 style="margin-top:22px">Books from earlier years</h2><p class="about">They were still out when ${report.year} began, and are not in the figures above.</p>
    <table class="year short"><thead><tr><th>Given in</th><th>Class at that time</th><th class="num">Were out</th><th class="num">Came back</th><th class="num">Lost</th><th class="num">Not yet returned</th></tr></thead><tbody>${from.map((one) => `<tr><td>${one.year}</td><td>${whole(safe(className(one.level_id, one.stream) || 'No class'))}</td>${[one.books, one.returned, one.lost, one.out].map((value) => figure(value)).join('')}</tr>`).join('')}</tbody></table></div>` : ''}
    <div class="part">${notes.length ? `<h2 style="margin-top:22px">Notes</h2><ol class="notes">${notes.map((note) => `<li>${safe(note)}</li>`).join('')}</ol>` : ''}
    ${signs(['Prepared by: librarian (name, sign, date)', 'Head of institution (name, sign, stamp)'])}</div>`,
  });
}
