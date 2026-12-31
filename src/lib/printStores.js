// What Stores prints: what is there, the ledger of each item, and the sheet to count with. No database
// here: the print check reads this file.

import { count, longDate, money } from './format';
import { openPaper, printed, printList, shortDay, signs } from './printLibrary';
import { safe } from './printPeople';
import { amountInWords, figure, inUnits, many, measureOf, packInWords, remarkOf, unitCost, worthOf } from './stores';

const byKind = (items) => [...new Set(items.map((one) => one.kind))].sort((a, b) => a.localeCompare(b)).map((kind) => [kind, items.filter((one) => one.kind === kind)]);
const placed = (one) => [packInWords(one), one.place].filter(Boolean).join(', ');

// What there is of every item, kind by kind, with what it is worth.
export function printStock({ school, logo, items, day, about }) {
  const rows = byKind(items).flatMap(([kind, some]) => [{ group: kind, note: count(some.length, 'item') }, ...some, { sum: `${kind}, together`, value: worthOf(some).value }]);
  const { value, unpriced } = worthOf(items);
  return printList({
    school, logo, corner: 'Stores', title: `What is in store on ${longDate(day)}`, isLong: items.length > 30, isCounted: true,
    about: [about, unpriced ? `${count(unpriced, 'item')} without a known price ${unpriced === 1 ? 'is' : 'are'} not in the value.` : ''].filter(Boolean).join(' '),
    columns: [
      { label: 'Item', value: (one) => one.name, under: placed },
      { label: 'In store', value: (one) => (one.is_counted ? amountInWords(one, one.quantity) : 'Not counted yet'), under: (one) => (one.is_counted && one.pack && one.quantity >= one.pack_size ? inUnits(one.quantity, one.unit) : '') },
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
        ? [[shortDay(row.day), 'code'], ['', 'code'], [figure(row.quantity), 'num'], [unit === null ? '' : money(unit), 'num'], [row.cost === null ? '' : money(row.cost), 'num'], ['', 'code'], [''], ['', 'num']]
        : [['', 'code'], ['', 'code'], ['', 'num'], ['', 'num'], ['', 'num'], [shortDay(row.day), 'code'], [''], [figure(-row.quantity), 'num']];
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
  name: 'What is in store', headings: ['Item', 'Kind', 'Kept in', 'In store', 'Counted in', 'Comes in', 'How much in one', 'Order more at', 'Price of one', 'Value (KES)', 'Expires on'],
  rows: items.map((one) => [one.name, one.kind, one.place || '', one.is_counted ? one.quantity : null, one.unit, one.pack || '', one.pack_size, one.low_at, one.price, one.is_counted ? one.value : null, one.expires_on || '']),
});
export const ledgerSheet = (ledgers) => ({
  name: 'Stores ledger', headings: ['Item', 'Kind', 'Kept in', 'Counted in', 'Date', 'Received', 'Unit cost', 'Total (KES)', 'Issued', 'Balance', 'Comments'],
  rows: ledgers.flatMap((one) => {
    const about = [one.name, one.kind, one.place || '', one.unit];
    return [
      ...(one.opening ? [[...about, null, null, null, null, null, one.opening, 'Brought forward']] : []),
      ...one.lines.map((row) => { const isIn = row.quantity > 0 || row.kind === 'start'; return [...about, row.day, isIn ? row.quantity : null, unitCost(row), row.cost, isIn ? null : -row.quantity, row.balance, remarkOf(row)]; }),
    ];
  }),
});
