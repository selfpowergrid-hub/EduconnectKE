// The items of the store, from an Excel or CSV file: a list of the app that was filled in, or one that
// the school has. How much there is can be typed as people write it: "1110", "12 bags" or "12 bags 30 kg".

import { saveSheets } from './excel';
import { amountOf } from './feeWork';
import { readFileList } from './listFile';
import { amountInWords, itemForm, itemRow, KINDS, many, quantityOf, startForm, startOf, UNITS, wrongInItem } from './stores';

const COLUMNS = [
  { key: 'name', heading: 'Item', name: 'Item', words: ['item', 'itemname', 'name', 'description', 'article', 'commodity', 'particulars', 'goods'] },
  { key: 'kind', heading: 'Kind', name: 'Kind', words: ['kind', 'category', 'type', 'group', 'class'] },
  { key: 'place', heading: 'Kept in', name: 'Kept in', words: ['keptin', 'store', 'place', 'location', 'shelf', 'where'], not: /instore|stock/ },
  { key: 'unit', heading: 'Counted in', name: 'Counted in', words: ['countedin', 'unit', 'units', 'unitofissue', 'uom', 'measure'], not: /cost|price/ },
  { key: 'pack', heading: 'Comes in', name: 'Comes in', words: ['comesin', 'pack', 'package', 'packaging'], not: /size|holds|inone/ },
  { key: 'pack_size', heading: 'How much in one', name: 'How much in one', words: ['howmuchinone', 'packsize', 'inone', 'holds', 'unitsperpack', 'perpack', 'size'] },
  { key: 'quantity', heading: 'In store now', name: 'In store now', words: ['instorenow', 'instore', 'quantity', 'qty', 'balance', 'stock', 'howmuch', 'count', 'available'], not: /order|value|inone|unit/ },
  { key: 'price', heading: 'Price of one', name: 'Price of one', words: ['priceofone', 'price', 'unitprice', 'unitcost', 'cost', 'rate'], not: /total|amount|family|parent/ },
  { key: 'family_price', heading: 'A family pays', name: 'A family pays', words: ['afamilypays', 'familypays', 'familyprice', 'parentpays', 'parentprice', 'sellingprice'] },
  { key: 'expires_on', heading: 'Expires on', name: 'Expires on', words: ['expireson', 'expiry', 'expirydate', 'expires', 'bestbefore', 'expdate'] },
  { key: 'low_at', heading: 'Order more at', name: 'Order more at', words: ['ordermoreat', 'orderat', 'reorderlevel', 'reorder', 'minimum', 'minimumstock', 'level'] },
  { key: 'note', heading: 'Note', name: 'Note', words: ['note', 'notes', 'remark', 'remarks', 'comment', 'comments'] },
];

export const readItems = (file) => readFileList(file, { columns: COLUMNS, needed: ['name'], sheet: 'items', dates: ['expires_on'], isRow: (row) => !!row.name });

const plain = (text) => String(text || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const isWord = (word, name) => !!name && [name, many(name), `${name}s`, name.replace(/s$/i, '')].some((one) => plain(one) === plain(word));

// '12 bags 30 kg', '12 bags and 30' or '1,110' -> 1110, in the unit of the item. null: nothing is
// typed. NaN: not understood.
export function quantityFrom(text, item) {
  const said = String(text ?? '').trim();
  if (!said || said === '-') return null;
  if (/^(nil|none)$/i.test(said)) return 0;
  const parts = [...said.replace(/(\d),(?=\d{3}(\D|$))/g, '$1').matchAll(/(\d*\.?\d+)\s*([^\d.,+&]*)/g)];
  if (!parts.length || said.replace(/[\d.,\s+&]/g, '') !== parts.map((one) => one[2]).join('').replace(/[\s.,+&]/g, '')) return NaN;
  const sums = parts.map(([, number, rest], i) => {
    const word = rest.replace(/\band\b|\(.*/gi, '').trim();
    const n = quantityOf(number);
    if (!word) return i === parts.length - 1 ? n : NaN; // "12,5" may be 12.5, so it is not guessed
    if (isWord(word, item.unit)) return n;
    return isWord(word, item.pack) ? n * item.pack_size : NaN;
  });
  return Math.round(sums.reduce((sum, one) => sum + one, 0) * 1000) / 1000;
}

// '2026-08-12', '12/8/2026' or '12.8.26' -> '2026-08-12'. '' when nothing is typed, null when it is no day.
export function dayFrom(text) {
  const said = String(text ?? '').trim();
  if (!said || said === '-') return '';
  const [, a, b, c] = said.match(/^(\d{1,4})[-/. ](\d{1,2})[-/. ](\d{1,4})$/) || [];
  if (!a) return null;
  const [year, month, day] = a.length === 4 ? [a, b, c] : [c.length === 2 ? `20${c}` : c, b, a];
  const found = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  const date = new Date(`${found}T00:00Z`);
  return year.length === 4 && !Number.isNaN(date.getTime()) && date.toISOString().startsWith(found) ? found : null;
}

const least = (text) => text.replace(/^(kes|kshs?|ksh\.)\.?\s*|\/[=-]*$/gi, '');

// What it makes of every row: { line, id, name, item, start, isNew, isSame, isKept, wrong: ['…'], warn: ['…'] }.
// An empty cell leaves what is known as it is. An item that is counted keeps its count: isKept, when the
// file says another one.
export function checkItems(rows, { items, newId }) {
  const byName = new Map(items.map((one) => [plain(one.name), one]));
  const seen = new Map();
  return rows.map((row) => {
    const was = byName.get(plain(row.name));
    const [wrong, warn] = [[], []];
    if (seen.has(plain(row.name))) wrong.push(`Is in row ${seen.get(plain(row.name))} too`); else seen.set(plain(row.name), row.line);
    if (was && !was.is_active) wrong.push('Is no longer used. Take it into use again first');
    const form = itemForm(was);
    form.name = was?.name || row.name;
    ['kind', 'place', 'unit', 'pack', 'note'].forEach((key) => { if (row[key] && row[key] !== '-') form[key] = row[key]; });
    form.kind ||= 'Other';
    // "bag of 90 kg", or "90kg bag", in one cell
    const inOne = row.pack && !row.pack_size && row.pack.match(/\d*\.?\d+/)?.[0];
    if (inOne) { form.pack_size = inOne; form.pack = row.pack.replace(inOne, ' ').replace(new RegExp(`\\bof\\b|(^|\\s)(${[row.unit, 'kgs?', 'g', 'litres?', 'l', 'pcs', 'pieces?'].filter(Boolean).map((one) => one.replace(/[^\w?]/g, '')).join('|')})(?=\\s|$)`, 'gi'), ' ').replace(/[()]/g, '').trim(); }
    if (row.pack_size) form.pack_size = String(quantityFrom(row.pack_size, { unit: form.unit }) ?? '');
    if (!form.pack) form.pack_size = '';
    if (was?.is_counted && row.unit && row.unit !== was.unit) { form.unit = was.unit; warn.push(`Is counted in ${many(was.unit)}, and stays so`); }
    const item = { unit: form.unit, pack: form.pack || null, pack_size: quantityOf(form.pack_size) };
    if (row.low_at) form.low_at = String(quantityFrom(row.low_at, item) ?? '');
    const expiresOn = dayFrom(row.expires_on);
    if (expiresOn === null) wrong.push(`“${row.expires_on}” is not a day. Write it as 12/8/2027`);
    if (expiresOn) form.expires = true;
    if (!form.unit) wrong.push('Say what it is counted in, such as kg');
    const boxes = wrongInItem(form);
    if (boxes.pack_size) wrong.push(`Say how much is in one ${form.pack}`);
    if (boxes.low_at) wrong.push(`“${row.low_at}” is not a quantity to order at`);
    if (form.name.length > 80 || form.kind.length > 40 || form.place.length > 60 || form.unit.length > 20 || form.pack.length > 20 || form.note.length > 300) wrong.push('Something in this row is too long');

    const quantity = quantityFrom(row.quantity, item);
    let price = row.price ? amountOf(least(row.price)) : null;
    if (price !== null && !(price >= 0)) { warn.push(`The price “${row.price}” is left out`); price = null; }
    if (row.family_price && row.family_price !== '-') {
      const pays = amountOf(least(row.family_price));
      if (pays > 0) form.family_price = String(pays); else warn.push(`What a family pays, “${row.family_price}”, is left out`);
    }
    let start = null;
    let isKept = false;
    if (Number.isNaN(quantity) || quantity >= 1e9) { if (form.unit && !boxes.pack_size) wrong.push(`“${row.quantity}” is not understood. Write ${item.pack ? `12 ${many(item.pack)} 30 ${many(item.unit)}, or ` : ''}a number of ${many(item.unit)}`); }
    else if (quantity !== null && was?.is_counted) { isKept = quantity !== was.quantity; if (isKept) warn.push(`Was counted before: ${amountInWords(was, was.quantity)}. That stays`); }
    else if (quantity !== null) start = startOf(item, { ...startForm(null), loose: String(quantity), price: price === null ? '' : String(price), expires_on: expiresOn || '' });
    if (quantity === null && !was?.is_counted) warn.push('Not counted yet');
    const isSame = !!was && !start && JSON.stringify(form) === JSON.stringify(itemForm(was));
    return { line: row.line, id: was?.id || newId(plain(row.name)), name: form.name, form, item: { ...item, name: form.name }, start, isNew: !was, isSame, isKept, wrong, warn };
  });
}
// For save_store_items(). day: when it was counted.
export const importRow = (row, day) => itemRow(row.id, row.form, row.start && { day, ...row.start });

// The list to fill in: every item that is used, or a few to show how, and what can be typed.
export function saveItemList({ schoolName, items, kinds, places }) {
  const used = items.filter((one) => one.is_active);
  const day = (text) => (text ? text.split('-').reverse().join('/') : '');
  const rows = used.map((one) => [one.name, one.kind, one.place || '', one.unit, one.pack || '', one.pack_size ?? '', one.is_counted ? one.quantity : '', one.price ?? '', one.family_price ?? '', day(one.expires_on), one.low_at ?? '', one.note || '']);
  return saveSheets({
    name: `Items of the store ${schoolName}`, widths: [30, 16, 18, 12, 12, 16, 18, 14, 14, 14, 16, 30],
    sheets: [
      { name: 'Items', rows: [COLUMNS.map((one) => one.heading), ...rows] },
      { name: 'How to fill it in', rows: [
        ['Column', 'What to type', 'For example'],
        ['Item', 'What it is. Each has a line of its own', 'Maize'], ['Kind', [...new Set([...kinds.map((one) => one.name), ...KINDS])].join(', '), 'Food'], ['Kept in', places.map((one) => one.name).join(', ') || 'The store or the shelf', 'Food store'],
        ['Counted in', `What it is given out in: ${UNITS.join(', ')}`, 'kg'], ['Comes in', 'How it is bought. Empty when it comes in no pack', 'bag'], ['How much in one', 'How much is in one pack', '90'],
        ['In store now', 'What you counted. Empty: not counted yet. 0: there is none', '12 bags 30 kg'], ['Price of one', 'Of one pack, or of one unit when it comes in no pack. Empty when it is not known', '4500'], ['A family pays', 'What a learner pays for one that they get, such as a sweater. Empty when it is free', '1200'],
        ['Expires on', 'Only for what has a day on it', '12/8/2027'], ['Order more at', 'With how much left it is time to order', '2 bags'], ['Note', 'Anything else', ''],
      ] },
    ],
  });
}
