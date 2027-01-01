// What Stores prints: what is there, the ledger of each item, the sheet to count with, what came in, what
// went out, and the menu. No database here: the print check reads this file.

import { acceptedOf, costOf, deliveredOf, orderedOf, priceOf, rejectedOf } from './deliveries';
import { count, money } from './format';
import { countName, differenceInWords, differsInWords, howInWords, isCounted, isDifferent, missingCost, moreCost, sumsOf, valueInWords, whyInWords } from './counts';
import { byTime, costOfDay, costOfOne, DAYS, daysInWords, eatersInWords, foodSums, mealName, offInWords, offPeople, rationInWords, servedInWords, TIMES } from './kitchen';
import { handoverTable } from './printAssets';
import { costsOf, feesInWords, givenOf, isBack, payableIn, toInWords, toOf, wentTo } from './issues';
import { day as fullDay, openPaper, printed, printList, shortDay, signs } from './printLibrary';
import { safe } from './printPeople';
import { aboutCosts, aboutMissing, askedOf, cameOf, lastPrice, lastsInWords, leftThen, missingFor, rateInWords, REQUEST } from './requests';
import { amountInWords, figure, inUnits, isIn, isOut, many, measureOf, packInWords, remarkOf, SOURCES, unitCost, worthOf } from './stores';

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
      const unit = unitCost(row);
      const cells = isIn(row)
        ? [[shortDay(row.day), 'code'], [row.note_no || ''], [figure(row.quantity), 'num'], [unit === null ? '' : money(unit), 'num'], [row.cost === null ? '' : money(row.cost), 'num'], ['', 'code'], [''], ['', 'num']]
        : [['', 'code'], ['', 'code'], ['', 'num'], ['', 'num'], ['', 'num'], [shortDay(row.day), 'code'], [wentTo(row)], [isOut(row) ? figure(-row.quantity) : '', 'num']];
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
// never on it. isAgain: the price and the day on it are known by now.
export const printCountSheet = ({ school, logo, items, about, isAgain }) => printList({
  school, logo, corner: 'Stores', title: 'Sheet to count with', about, isCounted: true,
  columns: [
    { label: 'Item', value: (one) => one.name, under: (one) => `${one.kind}, counted in ${many(one.unit)}` },
    { label: 'Comes in', value: packInWords },
    { label: 'Full packs', is: 'space', value: () => '' },
    { label: 'Loose, or all of it', is: 'space', value: () => '' },
    ...(isAgain ? [{ label: 'Remarks', is: 'space', value: () => '' }] : [{ label: 'Price of one', is: 'space', value: () => '' }, { label: 'Expires on', is: 'space', value: (one) => (one.expires ? '' : '–') }]),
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
      ...one.lines.map((row) => [...about, row.day, row.note_no || '', isIn(row) ? row.quantity : null, isIn(row) ? unitCost(row) : null, isIn(row) ? row.cost : null, wentTo(row), isOut(row) ? -row.quantity : null, row.balance, remarkOf(row)]),
    ];
  }),
});

// Room for a committee to sign: for three, also when fewer were named, and four beside each other at most.
function committee(names) {
  const people = names.length ? [...names, 'Member (name)', 'Member (name)'].slice(0, Math.max(3, names.length)) : ['Chairperson (name)', 'Member (name)', 'Member (name)'];
  const lines = [];
  for (let i = 0; i < people.length; i += 4) lines.push(people.slice(i, i + 4).map((name) => (name.endsWith(')') ? name.replace(/\)$/, ', sign, date)') : `${name} (sign, date)`)));
  return lines.map(signs).join('');
}
const facts = (rows) => `<table class="facts">${rows.filter(([, value]) => value).map(([name, value]) => `<tr><td>${name}</td><td>${safe(value)}</td></tr>`).join('')}</table>`;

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
    [one.supplier_id || one.source === 'supplier' ? 'Supplier' : 'Where from', one.from && one.source !== 'supplier' ? `${one.from} (${SOURCES[one.source].toLowerCase()})` : one.from || SOURCES[one.source]], ['Received on', fullDay(one.day)], ['Order', one.source !== 'fees' && (one.lpo_no || 'Without an order')],
    [one.source === 'bought' ? 'Receipt no.' : 'Delivery note no.', one.note_no], ['Taken in by', one.by], ['Counts as fees', one.fees?.state && feesInWords(one.fees)], ['Note', one.note],
  ].filter(([, value]) => value).map(([name, value]) => `<tr><td>${name}</td><td>${safe(value)}</td></tr>`).join('');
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
    ${committee(one.inspected_by)}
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
  const payable = payableIn(one.lines); // what the family pays
  const facts = [
    [back ? 'Back to' : 'Given to', toOf(one)], ['Day', fullDay(one.day)], ...(one.meals?.length ? [['Eaten on', one.meals[0].day !== one.day && fullDay(one.meals[0].day)], ['What for', one.meals.map(servedInWords).join('. ')]] : [[back ? 'Why it goes back' : 'What for', one.what_for]]), ['It came with', back && [one.grn_no, one.lpo_no].filter(Boolean).join(', ')], ['Taken by', one.taken_by], ['Page in the signed book', one.book_no], ['Given out by', one.by],
  ].filter(([, value]) => value).map(([name, value]) => `<tr><td>${name}</td><td>${safe(value)}</td></tr>`).join('');
  const rows = one.lines.map((line, i) => `<tr><td class="num dim">${i + 1}</td><td>${safe(line.name)}<small>${safe(line.kind)}</small></td><td>${safe(givenOf(line))}${line.pack && line.quantity >= line.pack_size ? `<small>${safe(inUnits(line.quantity, line.unit))}</small>` : ''}</td>${hasKit ? `<td>${safe(line.kit)}</td>` : ''}${payable ? `<td class="num">${line.charge ? money(line.charge.amount) : ''}</td>` : ''}${cost && !payable ? `<td class="num">${line.cost === null ? '' : money(line.cost)}</td>` : ''}</tr>`).join('');
  const name = back ? 'Goods returned to supplier' : 'Issue voucher';
  const signer = (who, person) => (person ? `${who}: ${person} (sign, date)` : `${who} (name, sign, date)`);
  return openPaper({
    school, logo, title: one.siv_no, foot: `${name}, ${one.siv_no}`,
    corner: `${name}<br>${safe(one.siv_no)}${one.is_void ? '<br><span class="void">TAKEN BACK</span>' : ''}`,
    body: `${one.is_void ? `<p class="about void">This voucher was taken back, so its goods are in the stock. Reason: ${safe(one.void_reason)}</p>` : ''}
    <table class="facts">${facts}</table>
    <table><thead><tr><th class="num"></th><th>What</th><th>How much</th>${hasKit ? '<th>In Sports</th>' : ''}${payable ? '<th class="num">The family pays (KES)</th>' : cost ? '<th class="num">Cost (KES)</th>' : ''}</tr></thead>
      <tbody>${rows}${cost || payable ? `<tr class="all"><td colspan="${hasKit ? 4 : 3}">Together</td><td class="num">${money(payable || cost)}</td></tr>` : ''}</tbody></table>
    ${payable ? '<p class="about">What the family pays is for the fees: Finance puts it on the invoice.</p>' : ''}${cost && unpriced && !payable ? `<p class="about">${count(unpriced, 'line')} without a known price ${unpriced === 1 ? 'is' : 'are'} not in the cost.</p>` : ''}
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

/* ---- Counted again, written off, handed over ---- */

const countColumns = [
  { label: 'Item', value: (line) => line.name, under: (line) => [line.kind, line.place].filter(Boolean).join(', ') },
  { label: 'By the app', value: (line) => (line.expected === null ? '' : amountInWords(line, line.expected)), isSpare: true },
  { label: 'Counted', value: (line) => amountInWords(line, line.counted), under: (line) => (line.first_counted === null ? '' : `first ${amountInWords(line, line.first_counted)}`) },
  { label: 'Difference', value: (line) => (line.differs === null ? '' : differsInWords(line)), isSpare: true },
  { label: 'Why', value: (line) => line.reason || '', isSpare: true },
  { label: 'Missing (KES)', is: 'num', value: (line) => ('short' in line ? line.short : isDifferent(line) ? missingCost(line) : null) },
  { label: 'More (KES)', is: 'num', value: (line) => ('over' in line ? line.over : isDifferent(line) ? moreCost(line) : null) },
];

// One stock count: first what differs, then everything that was counted.
export function printCount({ school, logo, one }) {
  const rows = one.lines.filter(isCounted);
  const [differing, agreeing] = [rows.filter(isDifferent), rows.filter((line) => !isDifferent(line))];
  const sums = sumsOf(rows);
  const left = one.items - one.counted;
  const state = { counting: 'It is not finished.', waiting: 'It is not finished yet, so the stock is not changed.', done: one.finished_on && `Finished on ${fullDay(one.finished_on)}${one.finished_by ? ` by ${one.finished_by}` : ''}.`, void: `It was taken back, so it changed nothing. Reason: ${one.void_reason}.` }[one.state];
  return printList({
    school, logo, corner: `Stock count<br>${safe(one.count_no)}${one.state === 'void' ? '<br><span class="void">TAKEN BACK</span>' : ''}`, title: `${countName(one)}, ${fullDay(one.day)}`, isCounted: true, isLong: rows.length > 30,
    about: [
      one.note && `${one.note}.`, one.counted_by.length ? `Counted by ${one.counted_by.join(', ')}${one.counted_with ? `, with ${one.counted_with}` : ''}.` : '', `${count(rows.length, 'item')} counted${left ? `, ${left} not counted` : ''}.`,
      rows.some((line) => line.differs !== null) && `${differenceInWords(sums)}.`, state,
    ].filter(Boolean).join(' '),
    columns: countColumns,
    rows: differing.length && agreeing.length ? [{ group: 'What differs', note: count(differing.length, 'item') }, ...differing, { group: 'What agrees', note: count(agreeing.length, 'item') }, ...agreeing] : rows,
    all: sums.short || sums.over ? { sum: 'Together', short: sums.short, over: sums.over } : undefined,
    sign: ['Storekeeper (name, sign, date)', one.counted_with ? `Counted with: ${one.counted_with} (sign, date)` : 'Counted with (name, sign, date)', 'Head of the school (name, sign, date)'],
  });
}
// Of one count, or of several. counts: of get_store_counts(), with their lines
export const countSheet = (counts) => ({
  name: 'Stock count', headings: ['Count', 'Counted on', 'Item', 'Kind', 'Kept in', 'Counted in', 'By the app', 'Counted', 'Difference', 'Missing (KES)', 'More (KES)', 'Why', 'First typed', 'Finished by'],
  rows: counts.flatMap((one) => one.lines.filter(isCounted).map((line) => [one.count_no, line.day, line.name, line.kind, line.place || '', line.unit, line.expected, line.counted, line.differs, line.differs ? missingCost(line) : null, line.differs ? moreCost(line) : null, line.reason || '', line.first_counted, one.finished_by || ''])),
});

// What counts found over a time: the lines that differ.
//   rows  the lines, each with the { count } that it is of
export const printDifferences = ({ school, logo, title, rows, about }) => { const { short, over } = sumsOf(rows); return printList({
  school, logo, corner: 'Stores', title, isWide: true, isCounted: true, isLong: rows.length > 30, about,
  columns: [
    { label: 'Date', is: 'code', value: (line) => shortDay(line.day) }, { label: 'Count', is: 'code', value: (line) => line.count.count_no }, ...countColumns.slice(0, 5),
    { label: 'Confirmed by', value: (line) => line.count.finished_by || '', isSpare: true }, ...countColumns.slice(5),
  ],
  rows, all: { sum: 'Together', short, over }, sign: ['Storekeeper (name, sign, date)', 'Checked by (name, sign, date)'],
}); };

// One paper about what is written off, for the committee and the head to sign.
export function printWriteOff({ school, logo, off: one }) {
  const { cost, unpriced } = costsOf(one.lines);
  const isRegister = one.lines.some((line) => line.asset_id);
  const rows = one.lines.map((line, i) => `<tr><td class="num dim">${i + 1}</td><td>${safe(line.name)}<small>${safe([line.asset_no, line.kind].filter(Boolean).join(', '))}</small></td><td>${safe(givenOf(line))}${line.pack && line.quantity >= line.pack_size ? `<small>${safe(inUnits(line.quantity, line.unit))}</small>` : ''}</td>${cost ? `<td class="num">${line.cost === null ? '' : money(line.cost)}</td>` : ''}</tr>`).join('');
  return openPaper({
    school, logo, title: one.off_no, foot: `Written off, ${one.off_no}`,
    corner: `Written off<br>${safe(one.off_no)}${one.is_void ? '<br><span class="void">TAKEN BACK</span>' : one.state === 'waiting' ? '<br>Not agreed yet' : ''}`,
    body: `<style>.sign + .about + .sign, .sign + .sign { margin-top: 44px; }</style>
    ${one.is_void ? `<p class="about void">This was taken back, so ${isRegister ? 'it is there again' : 'its goods are in the stock'}. Reason: ${safe(one.void_reason)}</p>` : ''}
    ${facts([['Why', whyInWords(one)], ['What happens to it', howInWords(one)], ['Valued at', valueInWords(one)], ['Day', fullDay(one.day)], ['What happened', one.note], ['Written by', one.by], ['Agreed by', one.approved_on && [one.approved_by, fullDay(one.approved_on)].filter(Boolean).join(', ')]])}
    <table><thead><tr><th class="num"></th><th>What</th><th>How much</th>${cost ? '<th class="num">Cost (KES)</th>' : ''}</tr></thead>
      <tbody>${rows}${cost ? `<tr class="all"><td colspan="3">Together</td><td class="num">${money(cost)}</td></tr>` : ''}</tbody></table>
    ${cost ? `<p class="about">${one.state === 'done' ? 'The cost is what was paid for it.' : isRegister ? 'The cost is the price on the register.' : 'The cost is at the last price.'}${unpriced ? ` ${count(unpriced, 'line')} without a known price ${unpriced === 1 ? 'is' : 'are'} not in it.` : ''}</p>` : ''}
    ${signs([one.by ? `Storekeeper: ${one.by} (sign, date)` : 'Storekeeper (name, sign, date)', one.approved_by ? `Agreed by: ${one.approved_by} (sign, date)` : 'Head of the school (name, sign, date)'])}
    <p class="about" style="margin-top:26px;break-after:avoid"><strong>Seen and decided</strong> as written above, by the disposal committee:</p>
    ${committee(one.decided_by)}
    <p class="about" style="margin-top:14px">${printed()}.</p>`,
  });
}

// What was written off over a time: one line for each thing.
//   rows  the lines, each with the { off } that it is of
export const printWrittenOff = ({ school, logo, rows, about }) => printList({
  school, logo, corner: 'Stores', title: 'Written off', isWide: true, isCounted: true, isLong: rows.length > 30, about,
  columns: [
    { label: 'Date', is: 'code', value: (row) => shortDay(row.off.day) },
    { label: 'Paper', is: 'code', value: (row) => row.off.off_no },
    { label: 'What', value: (row) => row.name, under: (row) => [row.asset_no, row.kind].filter(Boolean).join(', ') },
    { label: 'How much', value: givenOf },
    { label: 'Why', value: (row) => whyInWords(row.off), under: (row) => row.off.note || '' },
    { label: 'What happened to it', value: (row) => howInWords(row.off) },
    { label: 'Decided by', value: (row) => row.off.decided_by.join(', '), isSpare: true },
    { label: 'Agreed by', value: (row) => row.off.approved_by || '', isSpare: true },
    { label: 'Cost (KES)', is: 'num', value: (row) => row.cost },
  ],
  rows, all: { sum: 'Together', cost: costsOf(rows).cost },
  sign: ['Storekeeper (name, sign, date)', 'Checked by (name, sign, date)'],
});
export const writtenOffSheet = (rows) => ({
  name: 'Written off', headings: ['Date', 'Paper', 'What', 'Number on the asset register', 'Kind', 'Counted in', 'How much', 'Why', 'What happened', 'What happened to it', 'To whom', 'Valued at (KES)', 'Valued by', 'Sold for (KES)', 'Receipt', 'Decided by', 'Agreed by', 'Cost (KES)'],
  rows: rows.map((row) => [row.off.day, row.off.off_no, row.name, row.asset_no || '', row.kind, row.unit, row.quantity, whyInWords(row.off), row.off.note || '', howInWords({ ...row.off, to_whom: null, got: null, receipt_no: null }), row.off.to_whom || '', row.off.valued_at, row.off.valued_by || '', row.off.got, row.off.receipt_no || '', row.off.decided_by.join(', '), row.off.approved_by || '', row.cost]),
});

// Everything that is in the store on the day that someone else takes it over, with room to write what was found,
// and what is not finished.
//   assets             of useAssets(), what is on the asset register. None: it is not on the paper
//   from, to, witness  names, or '' for room to write them.   matters: of openMatters()
export function printHandover({ school, logo, items, assets = [], day, about, from, to, witness, matters }) {
  const signer = (who, name) => (name ? `${who}: ${name} (sign, date)` : `${who} (name, sign, date)`);
  const { value } = worthOf(items);
  const open = matters.length ? `<h2 style="margin-top:20px;break-after:avoid">What is not finished</h2><ol style="margin:4px 0 0;padding-left:20px">${matters.map((one) => `<li style="margin:3px 0">${safe(one)}</li>`).join('')}</ol>` : '<p class="about" style="margin-top:14px">Nothing is unfinished: no order, request, count or write-off is open.</p>';
  return printList({
    school, logo, corner: 'Stores', title: `Handing over the store, ${fullDay(day)}`, about, tables: [{ isCounted: true, isLong: items.length > 30, columns: [
      { label: 'Item', value: (one) => one.name, under: packInWords },
      { label: 'By the app', value: (one) => amountInWords(one, one.quantity), under: (one) => (one.pack && one.quantity >= one.pack_size ? inUnits(one.quantity, one.unit) : '') },
      { label: 'Last counted', is: 'code', value: (one) => shortDay(one.counted_on) },
      { label: 'Found', is: 'space', value: () => '' },
      { label: 'Remarks', is: 'space', value: () => '' },
      { label: 'Value (KES)', is: 'num', value: (one) => one.value },
    ],
    rows: [...new Set(items.map((one) => one.place || ''))].sort((a, b) => a.localeCompare(b))
      .flatMap((place) => { const some = items.filter((one) => (one.place || '') === place); return [{ group: place || 'Place not said', note: count(some.length, 'item') }, ...some]; }),
    all: { sum: 'Everything together', value } }, ...(assets.length ? [handoverTable(assets)] : [])], after: `${open}<p class="about" style="margin-top:22px;break-after:avoid">We counted the store together. Where nothing is written under “Found”, there was what the app says.</p>`,
    sign: [signer('Handed over by', from), signer('Taken over by', to), signer('Witness', witness)],
  });
}
export const handoverSheet = (items) => ({
  name: 'Handing over the store', headings: ['Item', 'Kind', 'Kept in', 'Counted in', 'By the app', 'Last counted', 'Found', 'Remarks', 'Value (KES)'],
  rows: items.map((one) => [one.name, one.kind, one.place || '', one.unit, one.quantity, one.counted_on || '', null, '', one.value]),
});

/* ---- The menu and the food ---- */

// The week on one page, and under it what one person gets. To hang up in the kitchen.
export function printMenu({ school, logo, meals, items }) {
  const times = Object.keys(TIMES).filter((time) => meals.some((meal) => meal.time === time && meal.days.length));
  const on = (day, time) => meals.filter((meal) => meal.time === time && meal.days.includes(day));
  const price = ({ cost, unpriced }) => (cost ? `${money(cost)}${unpriced.length ? ' *' : ''}` : '');
  const unpriced = [...new Set(meals.flatMap((meal) => costOfOne(meal, items).unpriced))];
  return openPaper({
    school, logo, title: 'Menu and ration', isWide: true, corner: 'Kitchen', foot: 'Menu and ration',
    body: `${times.length ? `<h2>Menu of the week</h2>
    <table><thead><tr><th>Day</th>${times.map((time) => `<th>${TIMES[time]}</th>`).join('')}<th class="num">For one (KES)</th></tr></thead>
      <tbody>${DAYS.map((name, i) => `<tr><td><strong>${name}</strong></td>${times.map((time) => `<td>${on(i + 1, time).map((meal) => `${safe(meal.name)}${meal.eaters === 'all' ? '' : `<small>${safe(eatersInWords(meal))}</small>`}`).join('<br>')}</td>`).join('')}<td class="num">${price(costOfDay(meals.filter((meal) => meal.days.includes(i + 1)), items))}</td></tr>`).join('')}</tbody></table>` : ''}
    <h2 style="margin-top:22px;break-after:avoid">What one person gets</h2>
    <table><thead><tr><th>Meal</th><th>When</th><th>Who eats it</th><th>For one person</th><th class="num">Cost (KES)</th></tr></thead>
      <tbody>${[...meals].sort(byTime).map((meal) => `<tr><td>${safe(mealName(meal))}</td><td>${daysInWords(meal.days)}</td><td>${safe(eatersInWords(meal))}</td><td>${safe(rationInWords(meal.lines))}</td><td class="num">${price(costOfOne(meal, items))}</td></tr>`).join('')}</tbody></table>
    <p class="about">The cost is at the last price.${unpriced.length ? ` * Without ${safe(unpriced.join(', '))}: the price is not known.` : ''} ${printed()}.</p>
    ${signs(['Agreed by the head (name, sign, date)', 'Storekeeper (name, sign, date)', 'Cook in charge (name, sign, date)'])}`,
  });
}

// The food of a time, in four ways: day by day, dish by dish, what was used beside the ration, and how many ate.
// Each has its columns for paper, and the same for Excel.
const FOOD = {
  days: [
    { label: 'Day', is: 'code', value: (row) => shortDay(row.day), sheet: (row) => row.day },
    { label: 'What there was', value: (row) => row.rows.filter((one) => !one.is_more).map(mealName).join(', ') },
    { label: 'Plates', is: 'num', value: (row) => row.people }, { label: 'Cost (KES)', is: 'num', value: (row) => row.cost },
    { label: 'One plate (KES)', is: 'num', value: (row) => row.plate }, { label: 'Every meal for one (KES)', is: 'num', value: (row) => row.one },
  ],
  meals: [
    { label: 'Meal', value: mealName }, { label: 'On how many days', is: 'num', value: (row) => row.times }, { label: 'Plates', is: 'num', value: (row) => row.people },
    { label: 'Cost (KES)', is: 'num', value: (row) => row.cost }, { label: 'One plate (KES)', is: 'num', value: (row) => row.plate },
  ],
  ration: [
    { label: 'Item', value: (row) => row.name, under: (row) => row.kind }, { label: 'Counted in', value: (row) => row.unit, isSheet: true },
    { label: 'By the ration', value: (row) => (row.ration ? inUnits(row.ration, row.unit) : ''), sheet: (row) => row.ration }, { label: 'Given out', value: (row) => (row.given ? inUnits(row.given, row.unit) : 'None'), under: (row) => (row.pack && row.given >= row.pack_size ? amountInWords(row, row.given) : ''), sheet: (row) => row.given },
    { label: 'Difference', value: offInWords }, { label: 'Cost (KES)', is: 'num', value: (row) => row.cost },
  ],
  people: [
    { label: 'Day', is: 'code', value: (row) => shortDay(row.day), sheet: (row) => row.day }, { label: 'Meal', value: mealName, under: (row) => (row.is_more ? 'more of it' : '') }, { label: 'Voucher', is: 'code', value: (row) => row.siv_no },
    { label: 'Given out for', is: 'num', value: (row) => row.people }, { label: 'By the app', is: 'num', value: (row) => (row.is_more ? null : row.expected) }, { label: 'More or less', is: 'num', value: offPeople },
  ],
};
const ofFood = (view, rows, servings) => {
  const { people, cost, plate, one } = foodSums(servings);
  const first = servings.filter((row) => !row.is_more);
  return { days: { people, cost, plate, one }, meals: { people, cost, plate }, ration: { cost: costsOf(rows).cost }, people: { people, expected: first.reduce((sum, row) => sum + row.expected, 0), off: first.reduce((sum, row) => sum + offPeople(row), 0) } }[view];
};
//   view  'days', 'meals', 'ration' or 'people'.   rows: of byDay(), byMeal(), the items, or the servings
export const printFood = ({ school, logo, view, title, rows, servings, about }) => printList({
  school, logo, corner: 'Kitchen', title, about, rows, isCounted: true, isLong: rows.length > 30, isWide: view === 'days', columns: FOOD[view].filter((one) => !one.isSheet), all: { sum: 'Together', rows: [], ...ofFood(view, rows, servings) },
  sign: ['Storekeeper (name, sign, date)', 'Checked by (name, sign, date)'],
});
export const foodSheet = (view, title, rows, servings) => {
  const sums = ofFood(view, rows, servings);
  const columns = FOOD[view];
  return { name: title, headings: columns.map((one) => one.label), rows: rows.map((row) => columns.map((one) => (one.sheet || one.value)(row))), foot: [['Together', ...columns.slice(1).map((one) => (one.is === 'num' ? one.value({ times: null, ...sums }) ?? null : null))]] };
};
