// How learners come to school and go home, in words and in the boxes of a form. No database here:
// the print check reads this file. The rules are in supabase/migrations/20270112100000.

import { className, count, longDate } from './format';

export const WAYS = { bus: 'School bus', walk: 'Walking', parent: 'Parent’s car', van: 'Hired van', matatu: 'Matatu', boda: 'Boda boda', bicycle: 'Bicycle', other: 'Another way' };
export const JOBS = { driver: 'Driver', assistant: 'Bus assistant' };
export const PAPERS = { insurance: 'Insurance', inspection: 'Inspection', licence: 'Driving licence', badge: 'PSV badge' };

// '16:40' -> '4:40 pm'
export function clock(time) {
  if (!time) return '';
  const [hour, minute] = time.split(':').map(Number);
  return `${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'am' : 'pm'}`;
}

// { come_by, go_by } -> 'School bus', 'Walking, home by matatu', or '' when nothing is known.
const home = (way) => ({ walk: 'walks home', other: 'goes home another way' }[way] || `home by ${WAYS[way].toLowerCase()}`);
export function wayInWords({ come_by: come, go_by: go } = {}) {
  if (come && come === go) return WAYS[come];
  return [come && WAYS[come], go && (come ? home(go) : home(go)[0].toUpperCase() + home(go).slice(1))].filter(Boolean).join(', ');
}

export const takesBus = (one) => one.come_by === 'bus' || one.go_by === 'bus';
export const isKnown = (one) => !!one.come_by && !!one.go_by;
export const hasNoSeat = (one) => takesBus(one) && !one.bus_id;
export const hasNoStop = (one) => !!one.bus_id && ((one.come_by === 'bus' && !one.on_stop_id) || (one.go_by === 'bus' && !one.off_stop_id));

/* ---- The boxes ---- */

const BOXES = ['come_by', 'go_by', 'bus_id', 'on_stop_id', 'off_stop_id', 'collect_by', 'collect_phone', 'note'];
export const wayForm = (one) => Object.fromEntries(BOXES.map((key) => [key, one?.[key] || '']));

// What changes along with a box. Who comes by one way mostly goes home the same way, and gets off
// where they got on. A stop belongs to a bus, and a bus to who takes it.
export function changeWay(form, values) {
  const next = { ...form, ...values };
  if (values.come_by && !form.go_by) next.go_by = values.come_by;
  if (values.on_stop_id && !form.off_stop_id) next.off_stop_id = values.on_stop_id;
  if (!takesBus(next)) next.bus_id = '';
  if (next.bus_id !== form.bus_id) Object.assign(next, { on_stop_id: '', off_stop_id: '' });
  if (next.come_by !== 'bus') next.on_stop_id = '';
  if (next.go_by !== 'bus') next.off_stop_id = '';
  return next;
}
// For save_transport_ways().
export const wayRow = (id, form) => ({ student_id: id, ...Object.fromEntries(BOXES.map((key) => [key, form[key]?.trim() || null])) });
export const isSameWay = (one, other) => BOXES.every((key) => (one[key] || '').trim() === (other[key] || '').trim());

/* ---- Buses ---- */

// The seats that are taken: by one learner in the morning and maybe by another in the afternoon.
export const taken = (bus) => Math.max(bus.morning, bus.afternoon);
export const seatsLeft = (bus) => bus.seats - taken(bus);
export const seatsInWords = (bus) => (seatsLeft(bus) > 0 ? `${count(seatsLeft(bus), 'seat')} free` : 'full');
export const crewInWords = (bus) => [bus.driver && `${bus.driver.name} drives`, bus.assistant && `${bus.assistant.name} looks after the learners`].filter(Boolean).join(', ');
export const stopsFor = (setup, busId) => {
  const bus = setup.buses.find((one) => one.id === busId);
  return setup.routes.find((one) => one.id === bus?.route_id)?.stops || [];
};

// '2026-08-02' -> 'runs out on 2 August' or 'ran out on 2 August'
export const untilInWords = (until, today) => `${until < today ? 'ran out' : 'runs out'} on ${longDate(until)}`;
export const isDue = (until, soon) => !!until && until <= soon;

// The learners of a bus at each of its stops, in the order that the bus gets there: the afternoon
// goes the other way round. Those without a stop come last.
//   when   'morning' or 'afternoon'
export function byStop(bus, when) {
  const key = when === 'morning' ? 'on_stop_id' : 'off_stop_id';
  const riders = bus.riders.filter((one) => one[when]);
  const stops = when === 'morning' ? bus.stops : [...bus.stops].reverse();
  const at = stops.map((stop) => ({ ...stop, time: stop[when], riders: riders.filter((one) => one[key] === stop.id) }));
  const without = riders.filter((one) => !stops.some((stop) => stop.id === one[key]));
  return [...at, ...(without.length ? [{ id: 'none', name: 'No stop yet', riders: without }] : [])];
}

// '482913' -> '482 913', as it is read out.
export const codeInWords = (code) => `${code.slice(0, 3)} ${code.slice(3)}`;
export const phoneOf = (rider) => rider.guardians[0]?.phone || rider.parent_phone || '';
export const classOf = (one) => className(one.level_id, one.stream);

/* ---- Trips ---- */

export const HALVES = { morning: 'Morning', afternoon: 'Afternoon' };
export const TRIP_STATES = {
  active: { label: 'On the way', tone: 'info' }, completed: { label: 'Finished', tone: 'good' }, alert: { label: 'Finished, look at it', tone: 'bad' },
};
export const RIDER_STATES = {
  expected: { label: 'Waiting', tone: 'neutral' }, onBoard: { label: 'On the bus', tone: 'info' }, dropped: { label: 'Got off', tone: 'good' }, absent: { label: 'Absent', tone: 'warn' },
};
// '2026-07-15T03:24:10Z' -> '6:24 am', as the clocks at the school say.
export const timeOf = (at) => clock(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Nairobi' }).format(new Date(at)));

// The morning or the afternoon of a bus, from get_transport_day(), in a few words.
export function halfInWords(one) {
  const away = one.absent > 0 && `${one.absent} absent`;
  if (one.state === 'none') return [one.first_at && `first stop at ${clock(one.first_at)}`, one.all ? `${count(one.expected, 'learner')} expected` : 'nobody has a seat', away].filter(Boolean).join(', ');
  const times = one.ended_at ? `${timeOf(one.started_at)} to ${timeOf(one.ended_at)}` : `since ${timeOf(one.started_at)}`;
  return [times, one.on_board > 0 && `${one.on_board} on the bus`, one.dropped > 0 && `${one.dropped} got off`, one.expected > 0 && `${one.expected} ${one.ended_at ? 'not marked' : 'to come'}`, away].filter(Boolean).join(', ');
}

// What the office is warned about, in one or two words.
export const WARNINGS = {
  emergency: 'Call for help', left_on_bus: 'Learner still on board', off_route: 'Away from its route', overdue: 'Should have ended',
  no_signal: 'No signal', wrong_place: 'Got off somewhere else', not_marked: 'Not marked',
};
export const lateInWords = (late) => (late === null || late === undefined ? '' : late > 0 ? `${count(late, 'minute')} late` : 'On time');
const LATE = 10; // minutes that somebody should know about
const SILENT = 5;
export const silentFor = (bus, now) => Math.floor((now - Date.parse(bus.place?.at || bus.trip.started_at)) / 60_000);

// How a bus of get_transport_live() is doing now: { tone, words }. now: in milliseconds.
export function busNow(bus, alerts, now) {
  const { trip } = bus;
  if (!trip) return { tone: 'neutral', words: 'Not on a trip' };
  if (trip.state !== 'active') return { tone: trip.state === 'alert' ? 'bad' : 'neutral', words: `${trip.state === 'alert' ? 'Learner still marked, ended' : 'Finished'} at ${timeOf(trip.ended_at)}` };
  const red = alerts.find((one) => one.trip_id === trip.id && one.is_urgent);
  if (red) return { tone: 'bad', words: WARNINGS[red.kind] || 'Look at it' };
  const silent = silentFor(bus, now);
  if (silent >= SILENT) return { tone: 'warn', words: bus.place ? `No signal for ${count(silent, 'minute')}` : 'Its place is not known' };
  if (trip.late > 0) return { tone: trip.late >= LATE ? 'warn' : 'info', words: lateInWords(trip.late) };
  return { tone: 'info', words: trip.half === 'morning' && trip.school_at ? 'At school' : trip.late === 0 ? 'On time' : 'On the way' };
}

/* ---- A place on the map ---- */

// What is copied from a map: '-0.28330, 36.06670', or the address of a place in Google Maps.
// { latitude, longitude }, or null when it is something else.
export function placeFrom(text) {
  const found = text.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) || text.match(/(-?\d{1,2}(?:\.\d+)?)\s*[,; ]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/);
  if (!found) return null;
  const [latitude, longitude] = [Number(found[1]), Number(found[2])];
  return Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? { latitude: latitude.toFixed(5), longitude: longitude.toFixed(5) } : null;
}
export const placeInWords = (stop) => (stop.latitude === null || stop.latitude === '' || stop.latitude === undefined ? '' : `${stop.latitude}, ${stop.longitude}`);
export const mapOf = ({ latitude, longitude }) => `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;

// Where this device is now, for who stands at the stop or at school. Throws a sentence when it is
// not known.
export const whereIAm = () => new Promise((resolve, reject) => {
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => resolve({ latitude: coords.latitude.toFixed(5), longitude: coords.longitude.toFixed(5) }),
    (error) => { console.error('No place:', error.message); reject(new Error(error.code === 1 ? 'This device may not say where it is. Allow it for this page, then try again.' : 'This device does not know where it is now. Try again in the open.')); },
    { enableHighAccuracy: true, timeout: 20_000 },
  );
});
