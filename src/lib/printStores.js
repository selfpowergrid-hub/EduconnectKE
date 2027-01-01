// What Stores prints: what is there, the ledger of each item, the sheet to count with, what came in and
// what went out. No database
// here: the print check reads this file.

import { acceptedOf, costOf, deliveredOf, orderedOf, priceOf, rejectedOf } from './deliveries';
import { count, money } from './format';
import { costsOf, givenOf, isBack, toInWords, toOf } from './issues';
import { day as fullDay, openPaper, printed, printList, shortDay, signs } from './printLibrary';
import { safe } from './printPeople';
import { aboutCosts, aboutMissing, askedOf, cameOf, lastPrice, lastsInWords, leftThen, missingFor, rateInWords, REQUEST } from './requests';
import { amountInWords, figure, inUnits, many, measureOf, packInWords, remarkOf, SOURCES, unitCost, worthOf } from './stores';

const byKind = (items) => [...new Set(items.map((one) => one.kind))].sort((a, b) => a.localeCompare(b)).map((kind) => [kind, items.filter((one) => one.kind === kind)]);
const placed = (one) => [packInWords(one), one.place].filter(Boolean).join(', ');

// What there is of every item, kind by kind, with what it is worth.
export function printStock({ school, logo, items, day, about }) {
  const rows = byKind(items).flatMap(([kind, some]) => [{ group: kind, note: count(some.length, 'item') }, ...some, { sum: `${kind}, together`, value: worthOf(some).value }]);
  const { value, unpriced } = worthOf(items);
  return printList({
    school, logo, corner: 'Stores', title: `What is in store on ${fullDay(day)}`, isLong: items.length > 30, isCounted: true,
    about: [about, unpriced ? `${count(unpriced, 'item')} without a known price ${unpriced === 1 ? 'is' : 'are'} not in the value.` : ''].filter(Boolean).join(' '),
    columns: [
      { label: 'Item', value: (one) => one.name, under: placed },
      { label: 'In store', value: (one) => (one.is_counted ? amountInWords(one, one.quantity) : 'Not counted yet'), under: (one) => (one.is_counted && one.pack && one.quantity >= one.pack_size ? inUnits(one.quantity, one.unit) : '') },
      { label: 'Lasts until', value: (one) => (one.quantity > 0 ? lastsInWords(one) : ''), under: rateInWords, isSpare: true },
      { label: 'Order at', value: (one) => (one.low_at === null ? '' : amountInWords(one, one.low_at)), isSpare: true },
      { label: 'Expires', is: 'code', value: (one) => shortDay(one.expires_on), isSpare: true },
      { label: 'Price of one', is: 'share', value: (one) => (one.price === null ? '' : money(one.price)), under: (one) => (one.price === null ? '' : measureOf(one)), isSpare: true },
      { label: 'Value (KES)', is: 'num', value: (one) => one.value },
    ],
    rows, all: { sum: 'Everything together', value },
    sign: ['Storekeeper (name, sign, date)', 'Checked by (name, sign, date)'],
  });
}

// The stores ledger, in the columns that auditors ask for. Each item begins with its own heading.
//   ledgers  of get_store_ledger()
export function printLedger({ school, logo, ledgers, about, isEach }) {
  const page = (one) => {
    const line = (row) => {
      const [isIn, unit] = [row.quantity > 0 || row.kind === 'start', unitCost(row)];
      const cells = isIn
        ? [[shortDay(row.day), 'code'], [row.note_no || ''], [figure(row.quantity), 'num'], [unit === null ? '' : money(unit), 'num'], [row.cost === null ? '' : money(row.cost), 'num'], ['', 'code'], [''], ['', 'num']]
        : [['', 'code'], ['', 'code'], ['', 'num'], ['', 'num'], ['', 'num'], [shortDay(row.day), 'code'], [row.issue_id ? toInWords(row) : ''], [figure(-row.quantity), 'num']];
      return `<tr>${[...cells, [figure(row.balance), 'num'], [remarkOf(row)]].map(([text, is]) => `<td${is ? ` class="${is}"` : ''}>${safe(text)}</td>`).join('')}</tr>`;
    };
    const said = [one.kind, one.place, one.pack && `1 ${packInWords(one)}`, `counted in ${many(one.unit)}`].filter(Boolean).join(', ');
    return `<section class="ledger"><h2>${safe(one.name)}</h2><p class="about">${safe(said)}</p>
      <table><thead><tr><th class="of" colspan="5">Received</th><th class="of" colspan="3">Issued</th><th class="num" rowspan="2">Balance</th><th rowspan="2" style="width:22%">Comments</th></tr>
      <tr><th>Date</th><th>Delivery note no.</th><th class="num">Quantity</th><th class="num">Unit cost</th><th class="num">Total</th><th>Date</th><th>To whom</th><th class="num">Quantity</th></tr></thead>
      <tbody>${one.opening ? `<tr><td colspan="8">Brought forward</td><td class="num">${safe(figure(one.opening))}</td><td></td></tr>` : ''}${one.lines.map(line).join('')}
      <tr class="all"><td colspan="8">Balance</td><td class="num">${safe(figure(one.closing))}</td><td>${safe(amountInWords(one, one.closing))}</td></tr></tbody></table></section>`;
  };
  const title = ledgers.length === 1 ? `Stores ledger: ${ledgers[0].name}` : 'Stores ledger';
  return openPaper({
    school, logo, corner: 'Stores ledger', title, isWide: true,
    body: `<style>.ledger { margin-top: 18px; } ${isEach ? '.ledger + .ledger { break-before: page; }' : '.ledger h2, .ledger .about, .ledger thead { break-after: avoid; }'} .about { break-after: avoid; }</style>
    <p class="about" style="margin-top:12px">${safe([about, `${printed()}.`].filter(Boolean).join(' '))}</p>${ledgers.map(page).join('')}${signs(['Storekeeper (name, sign, date)', 'Checked by (name, sign, date)'])}`,
  });
}

// The sheet to take along: every item with room to write how much there is. What the app expects is
// never on it.
export const printCountSheet = ({ school, logo, items, about }) => printList({
  school, logo, corner: 'Stores', title: 'Sheet to count with', about, isCounted: true,
  columns: [
    { label: 'Item', value: (one) => one.name, under: (one) => `${one.kind}, counted in ${many(one.unit)}` },
    { label: 'Comes in', value: packInWords },
    { label: 'Full packs', is: 'space', value: () => '' },
    { label: 'Loose, or all of it', is: 'space', value: () => '' },
    { label: 'Price of one', is: 'space', value: () => '' },
    { label: 'Expires on', is: 'space', value: (one) => (one.expires ? '' : '–') },
  ],
  rows: [...new Set(items.map((one) => one.place || ''))].sort((a, b) => a.localeCompare(b))
    .flatMap((place) => [{ group: place || 'Place not said' }, ...items.filter((one) => (one.place || '') === place)]),
  sign: ['Counted by (name, sign, date)', 'Witness (name, sign, date)'],
});

export const stockSheet = (items) => ({
  name: 'What is in store', headings: ['Item', 'Kind', 'Kept in', 'In store', 'Counted in', 'Comes in', 'How much in one', 'Order more at', 'Used a day', 'Lasts until', 'Price of one', 'Value (KES)', 'Expires on'],
  rows: items.map((one) => [one.name, one.kind, one.place || '', one.is_counted ? one.quantity : null, one.unit, one.pack || '', one.pack_size, one.low_at, one.a_day ?? null, one.quantity > 0 ? one.until || lastsInWords(one) : '', one.price, one.is_counted ? one.value : null, one.expires_on || '']),
});
export const ledgerSheet = (ledgers) => ({
  name: 'Stores ledger', headings: ['Item', 'Kind', 'Kept in', 'Counted in', 'Date', 'Delivery note no.', 'Received', 'Unit cost', 'Total (KES)', 'To whom', 'Issued', 'Balance', 'Comments'],
  rows: ledgers.flatMap((one) => {
    const about = [one.name, one.kind, one.place || '', one.unit];
    return [
      ...(one.opening ? [[...about, null, null, null, null, null, null, null, one.opening, 'Brought forward']] : []),
      ...one.lines.map((row) => { const isIn = row.quantity > 0 || row.kind === 'start'; return [...about, row.day, row.note_no || '', isIn ? row.quantity : null, isIn ? unitCost(row) : null, isIn ? row.cost : null, row.issue_id ? toInWords(row) : '', isIn ? null : -row.quantity, row.balance, remarkOf(row)]; }),
    ];
  }),
});

// The goods received note of one delivery, for the committee to sign.
export function printReceived({ school, logo, delivery: one }) {
  const has = (of) => one.lines.some(of);
  const [isOrdered, isExpiring, isPriced, cost] = [has((line) => orderedOf(line)), has((line) => line.expires_on), has((line) => line.cost !== null), costOf(one.lines)];
  const cell = (text, is = '', under = '') => `<td${is && ` class="${is}"`}>${safe(text)}${under ? `<small>${safe(under)}</small>` : ''}</td>`;
  const rows = one.lines.map((line, i) => `<tr>${[
    cell(i + 1, 'num dim'), cell(line.name, '', line.item_id ? line.kind : 'Not kept in the store'), isOrdered && cell(orderedOf(line)), cell(deliveredOf(line)), cell(line.rejected ? rejectedOf(line) : '', '', line.reason), cell(line.delivered > line.rejected ? acceptedOf(line) : 'None'),
    isExpiring && cell(shortDay(line.expires_on), 'code'), isPriced && cell(priceOf(line) === null ? '' : money(priceOf(line)), 'num', priceOf(line) !== null && line.item_id ? measureOf(line) : ''), isPriced && cell(line.cost === null ? '' : money(line.cost), 'num'),
  ].filter(Boolean).join('')}</tr>`).join('');
  const heads = [['', 'num'], ['What'], isOrdered && ['Ordered'], ['Delivered'], ['Rejected'], ['Accepted'], isExpiring && ['Expires'], isPriced && ['Price of one', 'num'], isPriced && ['Cost (KES)', 'num']].filter(Boolean);
  const facts = [
    [one.supplier_id || one.source === 'supplier' ? 'Supplier' : 'Where from', one.from && one.source !== 'supplier' ? `${one.from} (${SOURCES[one.source].toLowerCase()})` : one.from || SOURCES[one.source]], ['Received on', fullDay(one.day)], ['Order', one.lpo_no || 'Without an order'],
    [one.source === 'bought' ? 'Receipt no.' : 'Delivery note no.', one.note_no], ['Taken in by', one.by], ['Note', one.note],
  ].filter(([, value]) => value).map(([name, value]) => `<tr><td>${name}</td><td>${safe(value)}</td></tr>`).join('');
  // Room for three to sign, also when fewer were named.
  const people = one.inspected_by.length ? [...one.inspected_by, 'Member (name)', 'Member (name)'].slice(0, Math.max(3, one.inspected_by.length)) : ['Chairperson (name)', 'Member (name)', 'Member (name)'];
  const lines = []; // four names beside each other at most
  for (let i = 0; i < people.length; i += 4) lines.push(people.slice(i, i + 4).map((name) => (name.endsWith(')') ? name.replace(/\)$/, ', sign, date)') : `${name} (sign, date)`)));
  return openPaper({
    school, logo, title: one.grn_no, foot: `Goods received note, ${one.grn_no}`,
    corner: `Goods received note<br>${safe(one.grn_no)}${one.is_void ? '<br><span class="void">TAKEN BACK</span>' : ''}`,
    body: `<style>.sign + .about + .sign, .sign + .sign { margin-top: 44px; }</style>
    ${one.is_void ? `<p class="about void">This delivery was taken back, so it is not in the stock. Reason: ${safe(one.void_reason)}</p>` : ''}
    <table class="facts">${facts}</table>
    <table><thead><tr>${heads.map(([name, is]) => `<th${is ? ` class="${is}"` : ''}>${name}</th>`).join('')}</tr></thead>
      <tbody>${rows}${cost ? `<tr class="all"><td colspan="${heads.length - 1}">Together</td><td class="num">${money(cost)}</td></tr>` : ''}</tbody></table>
    ${signs(['Delivered by (name, sign, date)', 'Storekeeper (name, sign, date)'])}
    <p class="about" style="margin-top:26px;break-after:avoid"><strong>Inspected and accepted</strong> as written above, by the inspection and acceptance committee:</p>
    ${lines.map(signs).join('')}
    <p class="about" style="margin-top:14px">${printed()}.</p>`,
  });
}

// What came in over a time: one line for each thing.
//   rows  the lines of the deliveries, each with { delivery } that it is of
export const printArrivals = ({ school, logo, rows, during, about }) => printList({
  school, logo, corner: 'Stores', title: 'Goods received', isWide: true, isCounted: true, isLong: rows.length > 30, about: [during, about].filter(Boolean).join(' '),
  columns: [
    { label: 'Date', is: 'code', value: (row) => shortDay(row.delivery.day) },
    { label: 'Note', is: 'code', value: (row) => row.delivery.grn_no },
    { label: 'From', value: (row) => row.delivery.from || SOURCES[row.delivery.source], under: (row) => row.delivery.lpo_no || '' },
    { label: 'Delivery note no.', value: (row) => row.delivery.note_no || '', isSpare: true },
    { label: 'What', value: (row) => row.name, under: (row) => row.kind || '' },
    { label: 'Delivered', value: deliveredOf },
    { label: 'Rejected', value: (row) => (row.rejected ? rejectedOf(row) : ''), under: (row) => row.reason || '', isSpare: true },
    { label: 'Accepted', value: (row) => (row.delivered > row.rejected ? acceptedOf(row) : 'None') },
    { label: 'Price of one', is: 'share', value: (row) => (priceOf(row) === null ? '' : money(priceOf(row))), under: (row) => (priceOf(row) !== null && row.item_id ? measureOf(row) : ''), isSpare: true },
    { label: 'Cost (KES)', is: 'num', value: (row) => row.cost },
  ],
  rows, all: { sum: 'Together', cost: costOf(rows) },
  sign: ['Storekeeper (name, sign, date)', 'Checked by (name, sign, date)'],
});
export const arrivalsSheet = (rows) => ({
  name: 'Goods received', headings: ['Date', 'Goods received note', 'Where from', 'Supplier or shop', 'Order', 'Delivery note no.', 'What', 'Kind', 'Counted in', 'Delivered', 'Rejected', 'Why', 'Accepted', 'Cost (KES)', 'Expires on', 'Inspected by'],
  rows: rows.map((row) => [row.delivery.day, row.delivery.grn_no, SOURCES[row.delivery.source], row.delivery.from || '', row.delivery.lpo_no || '', row.delivery.note_no || '', row.name, row.kind || '', row.unit || '', row.delivered, row.rejected || null, row.reason || '', row.delivered - row.rejected, row.cost, row.expires_on || '', row.delivery.inspected_by.join(', ')]),
});

/* ---- What is to be bought ---- */

// A request to order, for whoever makes the order. A school that does not use Finance here orders from this paper.
export function printRequest({ school, logo, request: one }) {
  const { cost, unpriced } = aboutCosts(one.lines);
  const isOpen = one.state === 'waiting';
  const facts = [['Asked on', fullDay(one.day)], ['Asked by', one.by], ['Note', one.note], ['How it is', !isOpen && !one.is_void && REQUEST[one.state].name], ['The rest is not ordered', one.close_reason]]
    .filter(([, value]) => value).map(([name, value]) => `<tr><td>${name}</td><td>${safe(value)}</td></tr>`).join('');
  const cell = (text, is = '', under = '') => `<td${is && ` class="${is}"`}>${safe(text)}${under ? `<small>${safe(under)}</small>` : ''}</td>`;
  const rows = one.lines.map((line, i) => `<tr>${[
    cell(i + 1, 'num dim'), cell(line.name, '', line.kind), cell(leftThen(line), '', rateInWords(line) && `used: ${rateInWords(line)}`), cell(askedOf(line), '', line.pack && line.quantity >= line.pack_size ? inUnits(line.quantity, line.unit) : ''),
    cell(lastPrice(line) === null ? '' : money(lastPrice(line)), 'num', lastPrice(line) === null ? '' : [measureOf(line), line.brought_by].filter(Boolean).join(', ')), cell(lastPrice(line) === null ? '' : money(line.price * line.quantity), 'num'),
    !isOpen && !one.is_void && cell(line.orders.map((order) => order.lpo_no).join(', ') || cameOf(line).words, '', line.orders.length ? `${line.orders.map((order) => order.supplier).join(', ')}. ${cameOf(line).words}` : ''),
  ].filter(Boolean).join('')}</tr>`).join('');
  const heads = [['', 'num'], ['What'], ['Left then'], ['How much'], ['Last price', 'num'], ['About (KES)', 'num'], !isOpen && !one.is_void && ['What became of it']].filter(Boolean);
  return openPaper({
    school, logo, title: one.req_no, foot: `Request to order, ${one.req_no}`,
    corner: `Request to order<br>${safe(one.req_no)}${one.is_void ? '<br><span class="void">TAKEN BACK</span>' : ''}`,
    body: `${one.is_void ? `<p class="about void">This request was taken back. Reason: ${safe(one.void_reason)}</p>` : ''}
    <table class="facts">${facts}</table>
    <table><thead><tr>${heads.map(([name, is]) => `<th${is ? ` class="${is}"` : ''}>${name}</th>`).join('')}</tr></thead>
      <tbody>${rows}${cost ? `<tr class="all"><td colspan="5">Together, about</td><td class="num">${money(cost)}</td>${heads.length > 6 ? '<td></td>' : ''}</tr>` : ''}</tbody></table>
    ${cost ? `<p class="about">What it would cost at the last price${unpriced ? `. ${count(unpriced, 'item')} without a known price ${unpriced === 1 ? 'is' : 'are'} not in it` : ''}.</p>` : ''}
    ${signs([one.by ? `Asked for by: ${one.by} (sign, date)` : 'Asked for by (name, sign, date)', 'Approved by (name, sign, date)'])}
    <p class="about" style="margin-top:14px">${printed()}.</p>`,
  });
}

// Everything that is low, with what is used of it, what is missing for a time and what that would cost.
//   days  how many days it should be enough for
export const printToOrder = ({ school, logo, items, days, about }) => printList({
  school, logo, corner: 'Stores', title: 'To order', isWide: true, isCounted: true, isLong: items.length > 30, about,
  columns: [
    { label: 'Item', value: (one) => one.name, under: placed },
    { label: 'In store', value: (one) => amountInWords(one, one.quantity) },
    { label: 'Used', value: rateInWords },
    { label: 'Lasts until', value: lastsInWords },
    { label: 'On its way', value: (one) => (one.coming > 0 ? amountInWords(one, one.coming) : ''), isSpare: true },
    { label: 'Asked for', value: (one) => (one.asked > 0 ? amountInWords(one, one.asked) : ''), isSpare: true },
    { label: 'Missing', value: (one) => (missingFor(one, days) ? amountInWords(one, missingFor(one, days)) : '') },
    { label: 'Last price', is: 'share', value: (one) => (one.price === null ? '' : money(one.price)), under: (one) => (one.price === null ? '' : [measureOf(one), one.brought_by].filter(Boolean).join(', ')) },
    { label: 'About (KES)', is: 'num', value: (one) => ('all' in one ? one.all : aboutMissing(one, days)) },
  ],
  rows: items, all: { sum: 'Together', price: null, all: items.reduce((sum, one) => sum + (aboutMissing(one, days) || 0), 0) },
  sign: ['Storekeeper (name, sign, date)', 'Approved by (name, sign, date)'],
});
export const toOrderSheet = (items, days) => ({
  name: 'To order', headings: ['Item', 'Kind', 'Counted in', 'In store', 'Used a day', 'Lasts until', 'Order more at', 'On its way', 'Asked for', 'Missing', 'Last price', 'For one', 'Brought by', 'About (KES)'],
  rows: items.map((one) => [one.name, one.kind, one.unit, one.quantity, one.a_day, one.until || lastsInWords(one), one.low_at, one.coming || null, one.asked || null, missingFor(one, days), one.price, measureOf(one), one.brought_by || '', aboutMissing(one, days)]),
});

/* ---- What went out ---- */

// One issue voucher, for whoever takes the goods to sign.
export function printIssue({ school, logo, issue: one }) {
  const back = isBack(one);
  const { cost, unpriced } = costsOf(one.lines);
  const hasKit = one.lines.some((line) => line.kit);
  const facts = [
    [back ? 'Back to' : 'Given to', toOf(one)], ['Day', fullDay(one.day)], [back ? 'Why it goes back' : 'What for', one.what_for], ['It came with', back && [one.grn_no, one.lpo_no].filter(Boolean).join(', ')], ['Taken by', one.taken_by], ['Page in the signed book', one.book_no], ['Given out by', one.by],
  ].filter(([, value]) => value).map(([name, value]) => `<tr><td>${name}</td><td>${safe(value)}</td></tr>`).join('');
  const rows = one.lines.map((line, i) => `<tr><td class="num dim">${i + 1}</td><td>${safe(line.name)}<small>${safe(line.kind)}</small></td><td>${safe(givenOf(line))}${line.pack && line.quantity >= line.pack_size ? `<small>${safe(inUnits(line.quantity, line.unit))}</small>` : ''}</td>${hasKit ? `<td>${safe(line.kit)}</td>` : ''}${cost ? `<td class="num">${line.cost === null ? '' : money(line.cost)}</td>` : ''}</tr>`).join('');
  const name = back ? 'Goods returned to supplier' : 'Issue voucher';
  const signer = (who, person) => (person ? `${who}: ${person} (sign, date)` : `${who} (name, sign, date)`);
  return openPaper({
    school, logo, title: one.siv_no, foot: `${name}, ${one.siv_no}`,
    corner: `${name}<br>${safe(one.siv_no)}${one.is_void ? '<br><span class="void">TAKEN BACK</span>' : ''}`,
    body: `${one.is_void ? `<p class="about void">This voucher was taken back, so its goods are in the stock. Reason: ${safe(one.void_reason)}</p>` : ''}
    <table class="facts">${facts}</table>
    <table><thead><tr><th class="num"></th><th>What</th><th>How much</th>${hasKit ? '<th>In Sports</th>' : ''}${cost ? '<th class="num">Cost (KES)</th>' : ''}</tr></thead>
      <tbody>${rows}${cost ? `<tr class="all"><td colspan="${hasKit ? 4 : 3}">Together</td><td class="num">${money(cost)}</td></tr>` : ''}</tbody></table>
    ${cost && unpriced ? `<p class="about">${count(unpriced, 'line')} without a known price ${unpriced === 1 ? 'is' : 'are'} not in the cost.</p>` : ''}
    ${signs([signer('Given out by', one.by), signer('Taken by', one.taken_by)])}
    <p class="about" style="margin-top:14px">${printed()}.</p>`,
  });
}

// What went out over a time: one line for each thing.
//   rows  the lines of the vouchers, each with { issue } that it is of
export const printGiven = ({ school, logo, title, rows, about }) => printList({
  school, logo, corner: 'Stores', title, isWide: true, isCounted: true, isLong: rows.length > 30, about,
  columns: [
    { label: 'Date', is: 'code', value: (row) => shortDay(row.issue.day) },
    { label: 'Voucher', is: 'code', value: (row) => row.issue.siv_no },
    { label: 'To whom', value: (row) => toOf(row.issue), under: (row) => (isBack(row.issue) ? row.issue.grn_no : '') },
    { label: 'Taken by', value: (row) => row.issue.taken_by || '', isSpare: true },
    { label: 'What', value: (row) => row.name, under: (row) => row.kind },
    { label: 'How much', value: givenOf },
    { label: 'What for', value: (row) => row.issue.what_for || '', isSpare: true },
    { label: 'Page', value: (row) => row.issue.book_no || '', isSpare: true },
    { label: 'Cost (KES)', is: 'num', value: (row) => row.cost },
  ],
  rows, all: { sum: 'Together', cost: costsOf(rows).cost },
  sign: ['Storekeeper (name, sign, date)', 'Checked by (name, sign, date)'],
});
export const givenSheet = (rows, name) => ({
  name, headings: ['Date', 'Voucher', 'To whom', 'Taken by', 'What', 'Kind', 'Counted in', 'How much', 'What for', 'Page in the book', 'Cost (KES)', 'Given out by'],
  rows: rows.map((row) => [row.issue.day, row.issue.siv_no, toInWords(row.issue), row.issue.taken_by || '', row.name, row.kind, row.unit, row.quantity, row.issue.what_for || '', row.issue.book_no || '', row.cost, row.issue.by || '']),
});

// The same put together: by who got it, or by item.
//   groups  of gathered()
export const printGathered = ({ school, logo, title, groups, isByItem, about }) => printList({
  school, logo, corner: 'Stores', title, isCounted: true, isLong: groups.length > 30, about,
  columns: [
    { label: isByItem ? 'Item' : 'Who got it', value: (one) => one.name, under: (one) => (isByItem ? one.row.kind : '') },
    ...(isByItem ? [{ label: 'How much', value: (one) => amountInWords(one.row, one.quantity), under: (one) => (one.row.pack && one.quantity >= one.row.pack_size ? inUnits(one.quantity, one.row.unit) : '') }] : []),
    { label: 'Vouchers', is: 'share', value: (one) => one.vouchers },
    { label: 'Cost (KES)', is: 'num', value: (one) => (one.unpriced && !one.cost ? null : one.cost) },
  ],
  rows: groups, all: { sum: 'Together', cost: groups.reduce((sum, one) => sum + one.cost, 0) },
  sign: ['Storekeeper (name, sign, date)', 'Checked by (name, sign, date)'],
});
export const gatheredSheet = (groups, isByItem, name) => ({
  name, headings: isByItem ? ['Item', 'Kind', 'Counted in', 'How much', 'Vouchers', 'Cost (KES)'] : ['Who got it', 'Vouchers', 'Cost (KES)'],
  rows: groups.map((one) => (isByItem ? [one.name, one.row.kind, one.row.unit, one.quantity, one.vouchers, one.cost || null] : [one.name, one.vouchers, one.cost || null])),
});
