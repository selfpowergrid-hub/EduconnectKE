// Fuel, service and bookings of the buses, in words. No database here: the print check reads this file.
// The rules are in supabase/migrations/20270117100000.

import { count, longDate, money } from './format';
import { clock } from './transport';

export const WORK = { service: 'Service', repair: 'Repair', tyres: 'Tyres', insurance: 'Insurance', inspection: 'Inspection', other: 'Something else' };
export const isRenewal = (kind) => kind === 'insurance' || kind === 'inspection';
export const kmInWords = (km) => (km === null || km === undefined ? '' : `${km.toLocaleString('en-KE')} km`);
export const litresInWords = (litres) => `${money(litres)} ${Number(litres) === 1 ? 'litre' : 'litres'}`;
export const perLitre = (n) => (n === null || n === undefined ? '' : `${Number(n).toLocaleString('en-KE', { maximumFractionDigits: 1 })} km a litre`);
// '45,600' -> 45600. null: nothing typed. NaN: not a whole number
export function wholeOf(text) {
  const typed = String(text ?? '').replace(/km|[,\s]/gi, '');
  return typed === '' ? null : /^\d{1,7}$/.test(typed) ? Number(typed) : NaN;
}

// { id, kind: 'bill' or 'voucher', no, ref, who, total, is_void } -> 'BILL-2026-000012, Highway Station'
export const paidInWords = (paid) => (paid ? `${paid.no}, ${paid.who}` : '');
export const isInBooks = (one) => !!one.paid_with && !one.paid_with.is_void;

// When the next service of a bus is: { tone, words }, or null when nobody has said.
export function serviceInWords(bus, today) {
  if (!bus.next_day && !bus.next_km) return null;
  const past = bus.next_day && bus.next_day < today;
  const by = [bus.next_day && `${bus.is_over && past ? 'was due on' : 'by'} ${longDate(bus.next_day)}`, bus.next_km && `${bus.is_over && bus.km > bus.next_km ? 'was due at' : 'at'} ${kmInWords(bus.next_km)}`].filter(Boolean).join(' or ');
  return { tone: bus.is_over ? 'bad' : bus.is_due ? 'warn' : 'good', words: by[0].toUpperCase() + by.slice(1) };
}

/* ---- A bus for a match or an outing ---- */

export const BOOKING_STATES = {
  asked: { label: 'Waiting for a bus', tone: 'warn' }, booked: { label: 'Booked', tone: 'good' }, refused: { label: 'No bus', tone: 'bad' }, cancelled: { label: 'Called off', tone: 'neutral' },
};
// '2026-07-22T07:30' -> { day: '2026-07-22', time: '07:30' }
export const partsOf = (at) => ({ day: at?.slice(0, 10) || '', time: at?.slice(11, 16) || '' });
const weekday = (day) => new Date(`${day}T00:00`).toLocaleDateString('en-GB', { weekday: 'short' });
// 'Wed 22 July, 7:30 am to 2:00 pm', or over more days 'Wed 22 July, 7:30 am to Fri 24 July, 6:00 pm'
export function bookingTime({ starts, ends }) {
  const [a, b] = [partsOf(starts), partsOf(ends)];
  const until = a.day === b.day ? clock(b.time) : `${weekday(b.day)} ${longDate(b.day)}, ${clock(b.time)}`;
  return `${weekday(a.day)} ${longDate(a.day)}, ${clock(a.time)} to ${until}`;
}
// What became of the match that a bus is booked for, when that needs someone.
export function matchTrouble({ state, match }) {
  if (!match || !['asked', 'booked'].includes(state)) return null;
  return match.is_off ? 'The match was called off' : match.has_moved ? `The match is on ${longDate(match.day)} now` : null;
}
export const travelInWords = (one) => [one.people && count(one.people, 'person', 'people'), one.contact].filter(Boolean).join(', ');

// The times a trip starts with: an hour before the match, and an hour after it. Without a time: the school day.
const at = (minutes) => { const m = Math.min(23 * 60 + 59, Math.max(0, minutes)); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
export function aroundMatch({ day, starts, minutes }) {
  if (!starts) return { day, from: '08:00', until: '17:00' };
  const [h, m] = starts.split(':').map(Number);
  return { day, from: at(h * 60 + m - 60), until: at(h * 60 + m + (minutes || 90) + 60) };
}

/* ---- Papers ---- */

const PAPER_ORDER = { out: 0, soon: 1, none: 2, good: 3 };
// Every paper of the buses that are used, and of their crews, the most urgent first.
//   setup  get_transport_setup()
export function papersOf(setup, today, soon) {
  const state = (until) => (!until ? 'none' : until < today ? 'out' : until <= soon ? 'soon' : 'good');
  const rows = [
    ...setup.buses.filter((one) => one.is_active).flatMap((one) => [['insurance', one.insurance_until], ['inspection', one.inspection_until]].map(([kind, until]) => ({ id: `${one.id} ${kind}`, kind, whose: one.name, about: one.plate, number: '', until, bus_id: one.id }))),
    ...setup.crew.flatMap((one) => [...(one.job === 'driver' ? [['licence', one.licence_no, one.licence_until], ['badge', one.badge_no, one.badge_until]] : one.badge_no || one.badge_until ? [['badge', one.badge_no, one.badge_until]] : [])]
      .map(([kind, number, until]) => ({ id: `${one.staff_id} ${kind}`, kind, whose: one.name, about: one.bus || 'No bus', number: number || '', until, staff_id: one.staff_id }))),
  ].map((row) => ({ ...row, state: state(row.until) }));
  return rows.sort((a, b) => PAPER_ORDER[a.state] - PAPER_ORDER[b.state] || (a.until || '').localeCompare(b.until || '') || a.whose.localeCompare(b.whose));
}
export const PAPER_STATES = { out: { label: 'Has run out', tone: 'bad' }, soon: { label: 'Runs out soon', tone: 'warn' }, none: { label: 'Not written down', tone: 'neutral' }, good: { label: 'Good', tone: 'good' } };

/* ---- From the store of the school ---- */

const cents = (n) => Math.round(n * 100) / 100;
// The costs of the buses with what they got from the store as one more kind: { buses, months, has_store,
// unpriced }.
//   lines  of get_transport_store()
export function withStore(costs, lines) {
  if (!lines.length) return costs;
  const none = { fuel: 0, litres: 0, work: 0, papers: 0, other: 0, total: 0, in_books: 0, km: null, per_litre: null, per_km: null };
  const add = (rows, keyOf, start) => {
    const all = new Map(rows.map((row) => [row.id, { ...row, store: 0 }]));
    lines.forEach((line) => {
      const id = keyOf(line);
      if (!all.has(id)) all.set(id, { ...none, ...start(line), id, store: 0 });
      all.get(id).store += line.cost || 0;
    });
    return [...all.values()].map((row) => { const total = cents(Number(row.total) + row.store); return { ...row, store: cents(row.store), total, ...(row.km > 0 && { per_km: cents(total / row.km) }) }; });
  };
  return {
    ...costs, has_store: true, unpriced: lines.filter((line) => line.cost === null).length,
    buses: add(costs.buses, (line) => line.bus_id, ({ bus, plate }) => ({ bus, plate })), months: add(costs.months, (line) => line.day.slice(0, 7), () => ({})).sort((a, b) => (a.id < b.id ? -1 : 1)),
  };
}
