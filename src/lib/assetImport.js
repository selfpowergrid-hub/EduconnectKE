// The asset register, from an Excel or CSV file: a list of the app that was filled in, or one that the school has.

import { ASSET_KINDS, compareNos, CONDITIONS, FROM } from './assets';
import { saveSheets } from './excel';
import { amountOf } from './feeWork';
import { dayFrom } from './itemImport';
import { readFileList } from './listFile';
import { quantityOf } from './stores';

const COLUMNS = [
  { key: 'asset_no', heading: 'Number', name: 'Number', words: ['number', 'assetnumber', 'assetno', 'tagno', 'tagnumber', 'tag', 'code', 'assetcode', 'inventoryno', 'idno'], not: /serial|phone|receipt|howmany|quantity/ },
  { key: 'name', heading: 'What it is', name: 'What it is', words: ['whatitis', 'name', 'item', 'asset', 'assetname', 'description', 'article', 'particulars', 'equipment'], not: /number|code|tag|no$/ },
  { key: 'kind', heading: 'Kind', name: 'Kind', words: ['kind', 'category', 'type', 'group', 'class'], not: /classroom/ },
  { key: 'room', heading: 'Room', name: 'Room', words: ['room', 'location', 'place', 'where', 'office', 'department', 'classroom'] },
  { key: 'quantity', heading: 'How many', name: 'How many', words: ['howmany', 'quantity', 'qty', 'pieces', 'units'], not: /cost|price|value/ },
  { key: 'condition', heading: 'Condition', name: 'Condition', words: ['condition', 'state', 'status'] },
  { key: 'broken', heading: 'Broken', name: 'Broken', words: ['broken', 'damaged', 'notworking', 'faulty', 'unserviceable'] },
  { key: 'price', heading: 'Price of one', name: 'Price of one', words: ['priceofone', 'price', 'unitprice', 'unitcost', 'cost', 'value'], not: /total|amount/ },
  { key: 'got_on', heading: 'Came on', name: 'Came on', words: ['cameon', 'datebought', 'dateofpurchase', 'purchasedate', 'datereceived', 'dateacquired', 'acquisitiondate', 'date', 'bought', 'year'], not: /from|checked/ },
  { key: 'source', heading: 'How it came', name: 'How it came', words: ['howitcame', 'source', 'acquisition', 'funding', 'fundedby'], not: /date/ },
  { key: 'from_whom', heading: 'From whom', name: 'From whom', words: ['fromwhom', 'supplier', 'boughtfrom', 'donor', 'vendor', 'givenby'] },
  { key: 'paper_no', heading: 'Receipt or delivery note', name: 'Receipt', words: ['receiptordeliverynote', 'receipt', 'receiptno', 'invoiceno', 'deliverynote', 'invoice'] },
  { key: 'serial', heading: 'Serial number', name: 'Serial number', words: ['serialnumber', 'serialno', 'serial', 'model', 'make'] },
  { key: 'holder', heading: 'Who answers for it', name: 'Who answers for it', words: ['whoanswersforit', 'responsible', 'incharge', 'custodian', 'holder', 'assignedto', 'user'] },
  { key: 'note', heading: 'Note', name: 'Note', words: ['note', 'notes', 'remark', 'remarks', 'comment', 'comments'] },
];

export const readAssets = (file) => readFileList(file, { columns: COLUMNS, needed: ['name'], sheet: 'register', dates: ['got_on'], isRow: (row) => !!row.name });

const plain = (text) => String(text || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const spaced = (text) => String(text || '').trim().replace(/\s+/g, ' ');
const least = (text) => text.replace(/^(kes|kshs?|ksh\.)\.?\s*|\/[=-]*$/gi, '');

// 'Good', 'Working', 'Spoilt' -> { condition, isBroken }. null: not understood.
export function conditionFrom(text) {
  const said = plain(text);
  if (!said) return { condition: null };
  if (/^(broken|damaged|notworking|faulty|spoilt|dead|unserviceable|needsrepair|bad)/.test(said)) return { condition: null, isBroken: true };
  if (/^(new|good|verygood|excellent|working|serviceable|ok)/.test(said)) return { condition: 'good' };
  if (/^(fair|average|used|old)/.test(said)) return { condition: 'fair' };
  return /^(poor|worn)/.test(said) ? { condition: 'poor' } : null;
}
// '2019' is not a day that can be kept, but 1 January of it says as much as the school knows.
const dayOrYear = (text) => (/^(19|20)\d\d$/.test(String(text ?? '').trim()) ? `${String(text).trim()}-01-01` : dayFrom(text));
const sourceFrom = (text) => { const said = plain(text); return !said ? null : /gift|given|don|grant|cdf|ministry|government|ngcdf|pta|parents/.test(said) ? 'given' : /made|built|own/.test(said) ? 'made' : 'bought'; };

// What it makes of every row: { line, id, asset_no, name, row, isNew, isSame, wrong: ['…'], warn: ['…'] }. A row with a
// number that is known changes that thing. An empty cell leaves what is known as it is. How many there are of something
// that is known stays: that takes a check, or a write-off.
export function checkAssets(rows, { assets, today, newId }) {
  const byNo = new Map(assets.map((one) => [one.asset_no.toLowerCase(), one]));
  const seen = new Map();
  return rows.map((row) => {
    const no = spaced(row.asset_no);
    const was = no ? byNo.get(no.toLowerCase()) : undefined;
    const [wrong, warn] = [[], []];
    if (no) { if (seen.has(no.toLowerCase())) wrong.push(`The number ${no} is in row ${seen.get(no.toLowerCase())} too`); else seen.set(no.toLowerCase(), row.line); }
    if (was && !was.quantity) wrong.push(`The number ${no} is on ${was.name}, which was written off`);
    const give = {};
    ['name', 'kind', 'room', 'from_whom', 'paper_no', 'serial', 'holder', 'note'].forEach((key) => { const text = spaced(row[key]); if (text && text !== '-') give[key] = text; });
    if (!was) give.kind ||= 'Other';
    const limits = { name: 80, kind: 40, room: 60, from_whom: 100, paper_no: 40, serial: 80, holder: 80, note: 300 };
    if (no.length > 40 || Object.entries(limits).some(([key, most]) => give[key]?.length > most)) wrong.push('Something in this row is too long');

    const n = row.quantity ? quantityOf(row.quantity) : null;
    if (n !== null && !(Number.isInteger(n) && n >= 1 && n <= 100000)) wrong.push(`“${row.quantity}” is not how many there are`);
    else if (n !== null && was && n !== was.quantity) warn.push(`There are ${was.quantity} on the register, and that stays. A check or a write-off changes it`);
    else if (!was) give.quantity = n ?? 1;
    const all = was?.quantity ?? give.quantity ?? 1;
    const state = conditionFrom(row.condition);
    if (!state) warn.push(`The condition “${row.condition}” is left out. Write good, fair, poor or broken`);
    if (state?.condition) { give.condition = state.condition; if (was?.broken && all === 1) give.broken = 0; }
    if (state?.isBroken) give.broken = all - (was?.missing || 0);
    const broken = row.broken && row.broken !== '-' ? (/^(no|none|nil)$/i.test(row.broken) ? 0 : /^yes$/i.test(row.broken) ? all : quantityOf(row.broken)) : null;
    if (broken !== null) { if (Number.isInteger(broken) && broken >= 0 && broken + (was?.missing || 0) <= all) give.broken = broken; else wrong.push(`“${row.broken}” cannot be how many are broken`); }
    const price = row.price && row.price !== '-' ? amountOf(least(row.price)) : null;
    if (price !== null && !(price >= 0)) warn.push(`The price “${row.price}” is left out`);
    else if (price !== null) { if (was && was.price !== null && !was.may_fix && price !== was.price) warn.push('The price stays. Only someone with full control can change it'); else give.price = price; }
    const day = dayOrYear(row.got_on);
    if (day === null) wrong.push(`“${row.got_on}” is not a day. Write it as 12/8/2024, or only the year`);
    else if (day && (day > today || day < '1900-01-01')) wrong.push(`“${row.got_on}” cannot be the day on which it came`);
    else if (day) { if (was?.got_on && !was.may_fix && day !== was.got_on) warn.push('The day on which it came stays. Only someone with full control can change it'); else give.got_on = day; }
    const source = sourceFrom(row.source);
    if (source) give.source = source;

    const isSame = !!was && Object.entries(give).every(([key, value]) => (was[key] ?? null) === value);
    return { line: row.line, id: was?.id || newId(no ? no.toLowerCase() : `row ${row.line}`), asset_no: no || null, name: give.name || was?.name || '', row: give, was: was || null, isNew: !was, isSame, wrong, warn };
  });
}
// For save_store_assets().
export const importAsset = ({ id, asset_no, isNew, row }) => ({ id, ...(isNew && { asset_no }), ...row });

const REGISTER = (one) => [one.asset_no, one.name, one.kind, one.room || '', one.quantity, one.broken && one.broken === one.quantity ? 'Broken' : CONDITIONS[one.condition] || '', one.broken || '', one.price ?? '', one.got_on ? one.got_on.split('-').reverse().join('/') : '', FROM[one.source] || '', one.from_whom || '', one.paper_no || '', one.serial || '', one.holder || '', one.note || ''];
// The list to fill in: the register as it is, and what can be typed.
export function saveAssetList({ schoolName, assets, kinds, rooms }) {
  const here = assets.filter((one) => one.quantity > 0).sort((a, b) => compareNos(a.asset_no, b.asset_no));
  return saveSheets({
    name: `Asset register ${schoolName}`, widths: [16, 30, 20, 20, 12, 12, 10, 14, 14, 16, 24, 22, 20, 22, 30],
    sheets: [
      { name: 'Register', rows: [COLUMNS.map((one) => one.heading), ...here.map(REGISTER)] },
      { name: 'How to fill it in', rows: [
        ['Column', 'What to type', 'For example'],
        ['Number', 'What is painted or stuck on it. Empty: the app gives it the next one. A number that is known changes that thing', 'MW/ICT/001'],
        ['What it is', 'One thing in a row, or many of the same with how many there are', 'Student desk'], ['Kind', [...new Set([...kinds.map((one) => one.name), ...ASSET_KINDS])].join(', '), 'Furniture'], ['Room', rooms.map((one) => one.name).join(', ') || 'Where it is', 'Form 1 East'],
        ['How many', 'Empty: one', '40'], ['Condition', 'Good, fair, poor or broken', 'Good'], ['Broken', 'How many of them are broken', '2'], ['Price of one', 'Empty when it is not known', '3500'], ['Came on', 'The day, or only the year', '12/8/2024'],
        ['How it came', 'Bought, a gift, or made at the school', 'Bought'], ['From whom', 'Who sold it or gave it', 'Parents of Form 4'], ['Receipt or delivery note', 'Its number', '1204'], ['Serial number', 'What the maker wrote on it', 'SN-4471'], ['Who answers for it', 'Name', 'Head of science'], ['Note', 'Anything else', ''],
      ] },
    ],
  });
}
