// The asset register: things that stay, where they are and how they are, and the yearly check of them. No database
// here: the print check reads this file. The rules are in supabase/migrations/20270125100000.

import { amountOf } from './feeWork';
import { count, kes, longDate } from './format';
import { quantityOf, round, WHY } from './stores';

export const ASSET_KINDS = ['Furniture', 'Computers', 'Office equipment', 'Laboratory equipment', 'Kitchen equipment', 'Beds and mattresses', 'Machines', 'Tools', 'Sports equipment', 'Musical instruments'];
export const ROOMS = ['Staffroom', 'Office of the head', 'Secretary’s office', 'Science laboratory', 'Computer room', 'Library', 'Dining hall', 'Kitchen', 'Store'];
export const CONDITIONS = { good: 'Good', fair: 'Fair', poor: 'Poor' };
export const FROM = { bought: 'Bought', given: 'A gift', made: 'Made at the school' };
export const MOST_NUMBERS = 200; // that are written down in one go
export const WHY_ASSET = Object.fromEntries(Object.entries(WHY).filter(([key]) => !['spoilt', 'expired'].includes(key)));

/* ---- What there is ---- */

export const isHere = (one) => one.quantity > 0;
export const valueOf = (one) => (one.price === null ? null : round(one.price * one.quantity, 2));
const sum = (rows, of) => rows.reduce((all, one) => all + (of(one) || 0), 0);
// { things, value, unpriced, broken, missing }. unpriced: lines of which nobody knows the price, and which are not in the value
export const assetSums = (rows) => ({ things: sum(rows, (one) => one.quantity), value: round(sum(rows, valueOf), 2), unpriced: rows.filter((one) => isHere(one) && one.price === null).length, broken: sum(rows, (one) => one.broken), missing: sum(rows, (one) => one.missing) });
// '128 things for KES 1,250,000.00, without 3 lines that have no price'
export function assetsInWords(rows) {
  const { things, value, unpriced } = assetSums(rows);
  return `${count(things, 'thing')}${value ? ` for ${kes(value)}` : ''}${unpriced ? `${value ? ', ' : ' '}without ${count(unpriced, 'line')} that ${unpriced === 1 ? 'has' : 'have'} no price` : ''}`;
}

// 'Good', 'Broken', 'Fair, 2 broken, 1 missing'
export function stateInWords({ quantity, condition, broken, missing = 0 }) {
  if (!quantity) return 'Written off';
  if (missing === quantity) return 'Missing';
  if (broken === quantity) return 'Broken';
  return [broken + missing < quantity && (CONDITIONS[condition] || 'Not said'), broken > 0 && `${broken} broken`, missing > 0 && `${missing} missing`].filter(Boolean).join(', ');
}
export const toneOfState = ({ quantity, condition, broken, missing = 0 }) => (!quantity ? 'neutral' : missing ? 'bad' : broken || condition === 'poor' ? 'warn' : condition ? 'good' : 'neutral');
export const gotInWords = (one) => [one.source && FROM[one.source], one.from_whom && (one.source ? `from ${one.from_whom}` : one.from_whom)].filter(Boolean).join(' ');
export const placeInWords = (one) => one.room || 'Room not said';
export const byRoom = (a, b) => (!a.room) - (!b.room) || (a.room || '').localeCompare(b.room || '') || a.name.localeCompare(b.name) || compareNos(a.asset_no, b.asset_no);
export const compareNos = (a, b) => a.localeCompare(b, 'en', { numeric: true });
// The rows under each other by room or by kind: [[name, rows]]
export function grouped(rows, key) {
  const names = [...new Set(rows.map((one) => one[key] || ''))].sort((a, b) => !a - !b || a.localeCompare(b));
  return names.map((name) => [name || 'Room not said', rows.filter((one) => (one[key] || '') === name).sort((a, b) => a.name.localeCompare(b.name) || compareNos(a.asset_no, b.asset_no))]);
}

/* ---- What happened to it ---- */

const where = (one) => one.room || 'no room';
export function eventInWords(one) {
  const isMoved = one.room !== one.was_room;
  const holder = one.holder !== one.was_holder && (one.holder ? `${one.holder} answers for it` : 'nobody answers for it any more');
  switch (one.what) {
    case 'in': return `Written down: ${count(one.quantity, 'piece')}${one.room ? `, in ${one.room}` : ''}`;
    case 'from': return `${count(one.quantity, 'piece')} taken from ${one.other_no}${isMoved ? `, to ${where(one)}` : ''}`;
    case 'parted': return `${one.quantity} moved to ${where(one)}, as ${one.other_no}`;
    case 'moved': { const text = [isMoved && `moved to ${where(one)}`, holder].filter(Boolean).join(', '); return text[0].toUpperCase() + text.slice(1); }
    case 'state': return `Now: ${stateInWords(one).toLowerCase()}`;
    case 'found': return `${one.quantity} found again${one.missing ? `, ${one.missing} still missing` : ''}`;
    case 'check': return one.missing && !one.quantity ? (one.missing === 1 ? 'Not found' : `${one.missing} missing, none found`) : one.missing ? `${one.quantity} found, ${one.missing} missing` : `${one.quantity === 1 ? 'Found' : `${one.quantity} found`}${stateInWords(one) === 'Not said' ? '' : `: ${stateInWords(one).toLowerCase()}`}`;
    case 'off': return `${one.quantity} written off: ${WHY[one.why]?.toLowerCase()}`;
    default: return '';
  }
}

/* ---- Writing down ---- */

const typed = (n) => (n === null || n === undefined ? '' : String(n));
// isEach: every one gets a number of its own.   state: 'broken' stands there too when it is one thing
export const assetForm = (one, more) => ({
  name: one?.name || '', kind: one?.kind || '', room: one?.room || '', quantity: typed(one?.quantity ?? 1), isEach: true, asset_no: one?.asset_no || '', state: one?.quantity === 1 && one.broken ? 'broken' : one?.condition || '', broken: one?.quantity > 1 && one.broken ? String(one.broken) : '',
  price: typed(one?.price), got_on: one?.got_on || '', source: one?.source || '', from_whom: one?.from_whom || '', paper_no: one?.paper_no || '', serial: one?.serial || '', holder: one?.holder || '', note: one?.note || '', ...more,
});
const whole = (text) => { const n = quantityOf(text); return Number.isInteger(n) ? n : NaN; };
export const howMany = (form) => whole(form.quantity);
export const isMany = (form) => howMany(form) > 1;
// The numbers that several get: 'MW/ICT/009' -> MW/ICT/009, MW/ICT/010, ...
export function numbersFrom(first, n) {
  const text = first.trim();
  const [, head, digits] = text.match(/^(.*?)(\d+)$/) || [null, `${text}-`, '1'];
  return Array.from({ length: n }, (_, i) => head + String(Number(digits) + i).padStart(digits.length, '0'));
}
// was: what is changed, or null. missing: how many of it are not there
export function wrongInAsset(form, { today, was } = {}) {
  const n = howMany(form);
  const broken = form.broken.trim() ? whole(form.broken) : 0;
  const price = amountOf(form.price);
  const isOneLine = !!was || !form.isEach;
  return {
    ...(!form.name.trim() && { name: 'Type what it is.' }),
    ...(!form.kind.trim() && { kind: 'Choose the kind.' }),
    ...((!(n >= 1) || n > 100000) && { quantity: 'Type how many there are.' }),
    ...(n > MOST_NUMBERS && !isOneLine && { quantity: `At most ${MOST_NUMBERS} in one go with a number of their own.` }),
    ...(n > 1 && isOneLine && !(broken >= 0 && broken + (was?.missing || 0) <= n) && { broken: 'Not more than there are.' }),
    ...(price !== null && !(price >= 0) && { price: 'Such as 3500' }),
    ...(form.got_on && form.got_on > today && { got_on: 'Today, or an earlier day.' }),
  };
}
// For save_store_assets(). Several with a number of their own are several rows.
//   ids   the id of each row, so that saving twice makes them once
export function assetRows(ids, form, was) {
  const n = howMany(form);
  const isSplit = !was && form.isEach && n > 1;
  const isOne = isSplit || n === 1;
  const row = {
    name: form.name, kind: form.kind, room: form.room, quantity: isSplit ? 1 : n, condition: form.state === 'broken' ? was?.condition || null : form.state || null, broken: isOne ? Number(form.state === 'broken') : whole(form.broken || '0'),
    price: amountOf(form.price), got_on: form.got_on || null, source: form.source || null, from_whom: form.from_whom, paper_no: form.paper_no, holder: form.holder, note: form.note, ...(isOne && !isSplit && { serial: form.serial }), ...(!was && form.delivery_line_id && { delivery_line_id: form.delivery_line_id }),
  };
  const nos = form.asset_no.trim() && (isSplit ? numbersFrom(form.asset_no, n) : [form.asset_no.trim()]);
  return Array.from({ length: isSplit ? n : 1 }, (_, i) => ({ id: ids[i], ...row, asset_no: nos ? nos[i] : null }));
}

/* ---- Moving ---- */

// How many of those that are moved are broken at least, and at most.
export const brokenAmong = (one, n) => [Math.max(0, n - (one.quantity - one.missing - one.broken)), Math.min(n, one.broken)];
export function wrongInMove(form, one, today) {
  const n = one.quantity === 1 ? 1 : whole(form.quantity);
  const isPart = n < one.quantity;
  const [least, most] = brokenAmong(one, n);
  const broken = form.broken.trim() ? whole(form.broken) : 0;
  return {
    ...(!(n >= 1 && n <= one.quantity) && { quantity: `From 1 to ${one.quantity}.` }),
    ...(isPart && n > one.quantity - one.missing && { quantity: `${one.missing} ${one.missing === 1 ? 'is' : 'are'} missing, so at most ${one.quantity - one.missing}.` }),
    ...(isPart && one.broken > 0 && !(broken >= least && broken <= most) && { broken: least === most ? `That has to be ${least}.` : `From ${least} to ${most}.` }),
    ...(form.room === (one.room || '') && form.holder.trim() === (one.holder || '') && { room: 'They are there already.' }),
    ...(!(form.day && form.day <= today) && { day: 'Today, or an earlier day.' }),
  };
}

/* ---- The yearly check ---- */

export const CHECK = { counting: { name: 'Going on', tone: 'info' }, waiting: { name: 'Waits to be finished', tone: 'warn' }, done: { name: 'Finished', tone: 'good' }, void: { name: 'Taken back', tone: 'bad' } };
export const isGoing = (one) => ['counting', 'waiting'].includes(one.state);
export const checkName = (one) => `Check of ${one.room || 'the whole school'}`;
export const checkProgress = (one) => `${one.checked.toLocaleString('en-KE')} of ${count(one.lines_all ?? one.lines, 'line')} looked at`;
export const isLooked = (line) => line.found !== null;
export const isOdd = (line) => isLooked(line) && (line.differs !== 0 || line.broken !== line.was_broken || (line.condition !== null && line.condition !== line.was_condition));
// '2 missing', '1 more', 'All there'
export const foundInWords = (line) => (!isLooked(line) ? 'Nobody looked' : line.differs < 0 ? (line.quantity === 1 ? 'Missing' : `${-line.differs} missing`) : line.differs > 0 ? `${line.differs} more` : line.quantity === 1 ? 'There' : 'All there');
export const toneOfFound = (line) => (!isLooked(line) ? 'neutral' : line.differs < 0 ? 'bad' : line.differs > 0 ? 'info' : 'good');
export const stateFound = (line) => (line.found ? stateInWords({ quantity: line.found, condition: line.condition, broken: line.broken }) : '');
export const stateBefore = (line) => stateInWords({ quantity: line.quantity, condition: line.was_condition, broken: line.was_broken });
// '3 things missing, 1 more than on the register, 2 broken'
export const resultInWords = (one) => [one.missing > 0 && `${count(one.missing, 'thing')} missing`, one.more > 0 && `${one.more} more than on the register`, one.broken > 0 && `${one.broken} broken`].filter(Boolean).join(', ') || 'Everything is there';

// The boxes of a line. For one thing there is one box: how it is, 'broken' or 'missing'. More found than one: the other boxes.
export const isOneBox = (line) => line.quantity === 1 && !(line.found > 1);
export const checkForm = (line) => (isOneBox(line)
  ? { state: !isLooked(line) ? '' : line.found === 0 ? 'missing' : line.broken ? 'broken' : line.condition || 'there', note: line.note || '' }
  : { found: typed(line.found), condition: line.condition || '', broken: line.broken ? String(line.broken) : '', note: line.note || '' });
// As the register has it, for "All here"
export const asBefore = (line) => (isOneBox(line) ? { state: line.was_broken ? 'broken' : line.was_condition || 'there', note: '' } : { found: String(line.quantity), condition: line.was_condition || '', broken: line.was_broken ? String(line.was_broken) : '', note: '' });
export const isEmptyCheck = (line, form) => (isOneBox(line) ? !form.state : !form.found.trim());
export function wrongInCheck(line, form) {
  if (isOneBox(line)) return !form.state && form.note.trim() ? { state: 'Say how it is.' } : {};
  const [found, broken] = [form.found.trim() ? whole(form.found) : null, form.broken.trim() ? whole(form.broken) : 0];
  return {
    ...((found === null ? form.broken.trim() || form.condition || form.note.trim() : !(found >= 0 && found <= 100000)) && { found: 'Type a number, or 0.' }),
    ...(found !== null && found >= 0 && !(broken >= 0 && broken <= (found || 0)) && { broken: 'Not more than you found.' }),
  };
}
// For save_store_asset_check()
export function checkRow(line, form) {
  if (isOneBox(line)) return { asset_id: line.asset_id, found: !form.state ? null : Number(form.state !== 'missing'), condition: CONDITIONS[form.state] ? form.state : form.state === 'broken' ? line.was_condition : null, broken: Number(form.state === 'broken'), note: form.note };
  const found = form.found.trim() ? whole(form.found) : null;
  return { asset_id: line.asset_id, found, condition: found ? form.condition || null : null, broken: found ? whole(form.broken || '0') : 0, note: form.note };
}
const same = (a, b) => Object.keys(a).every((key) => a[key].trim() === b[key].trim());
export const isCheckTouched = (line, form) => !!form && !(Object.keys(form).every((key) => key in checkForm(line)) && same(form, checkForm(line)));

/* ---- Writing off and handing over ---- */

// What the window to write off begins with: all that is missing, or one thing.
export const offAsset = (one, n) => ({ id: crypto.randomUUID(), asset: one?.id || '', quantity: one ? String(n || (one.quantity === 1 ? 1 : '')) : '' });
export const mostOff = (one) => one.quantity - one.waiting;
export function wrongInAssetLine(line, one, lines) {
  if (!one) return { asset: 'Choose what it is.' };
  const n = whole(line.quantity);
  const all = lines.filter((each) => each.asset === line.asset).reduce((total, each) => total + (whole(each.quantity) || 0), 0);
  return !(n >= 1) ? { quantity: 'Type how many.' } : all > mostOff(one) ? { quantity: one.waiting ? `${one.waiting} of them ${one.waiting === 1 ? 'waits' : 'wait'} for a yes already.` : `There ${one.quantity === 1 ? 'is' : 'are'} only ${one.quantity}.` } : {};
}

// What is not finished with the register when someone else takes over. figures: of get_store_figures()
export const openAssets = (figures) => (figures ? [
  ...figures.checks.map((one) => `${one.check_no}, the check of ${one.room || 'the whole school'}, ${one.is_handed_in ? 'waits to be finished' : `is not finished: ${checkProgress(one)}`}.`),
  ...(figures.missing ? [`${count(figures.missing, 'thing')} on the asset register ${figures.missing === 1 ? 'is' : 'are'} missing since the last check.`] : []),
  ...(figures.due ? [`${count(figures.due, 'line')} of the asset register ${figures.due === 1 ? 'was' : 'were'} not checked for a year${figures.last ? `. The last check was on ${longDate(figures.last)}` : ''}.`] : []),
] : []);
