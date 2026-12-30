import { count, dayAfter, longDate } from './format';
import { clock, timeOf } from './transport';
import { weekdayOf } from './sports';

// What a parent reads about the school bus.   bus: from transport_for_parent(), through the server
// function parent-portal. No page and no database here.

const HALVES = ['morning', 'afternoon'];
const OLD = 5; // minutes: where a bus was says no more when it comes
const START = 60; // minutes after the planned time in which it can still begin
const hour = (at) => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Nairobi' }).format(new Date(at));
const minutesOf = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
export const firstName = (name) => name.split(' ')[0];
export const dayInWords = (day) => `${weekdayOf(day)} ${longDate(day)}`;

export const awayOn = (bus, day, half) => bus.away.some((one) => one.day === day && one[half]);
export const tripOf = (bus, half) => bus.today.find((one) => one.half === half);
export const isMoving = (bus) => bus.today.some((one) => one.state === 'active');

// How one half of today stands: { tone, title, note, isUrgent }. isUrgent: someone may have to call.
export function halfNow(bus, half, name) {
  const plan = bus[half];
  const trip = tripOf(bus, half);
  const isMorning = half === 'morning';
  const at = plan?.stop || 'your stop';
  const call = `If you do not know where ${name} is, call the school now.`;
  if (!trip) {
    if (!plan) return { tone: 'neutral', title: `Not by school bus this ${half}` };
    if (awayOn(bus, bus.day, half)) return { tone: 'neutral', title: `${name} is not expected this ${half}`, note: `${bus.bus} does not wait.` };
    if (!bus.is_school_day) return { tone: 'neutral', title: 'No school today' };
    const isLate = plan.time && minutesOf(hour(bus.now)) > minutesOf(plan.time) + START;
    return {
      tone: 'neutral', title: plan.time ? `${bus.bus} comes to ${at} at ${clock(plan.time)}` : `${bus.bus} comes to ${at}`,
      note: isLate ? 'It has not started yet, as far as the school knows.' : isMorning ? 'You see it here once it is on its way.' : `You see it here once it leaves school with ${name}.`,
    };
  }
  const { bus: called, child } = trip;
  const live = bus.live?.half === half ? bus.live : null;
  if (child === 'absent') {
    return trip.told ? { tone: 'neutral', title: `${name} is not on ${called} this ${half}`, note: 'The school knew before.' }
      : { tone: 'warn', isUrgent: true, title: isMorning ? `${name} was not at the stop` : `${name} did not get on at school`, note: `${called} went on without ${name}. ${call}` };
  }
  if (child === 'dropped') {
    const { off } = trip;
    if (!off) return { tone: 'good', title: `${name} got off ${called}` };
    if (off.is_elsewhere) return { tone: 'bad', isUrgent: true, title: `${name} got off somewhere else`, note: `At ${timeOf(off.at)}, ${off.metres ? `about ${Math.round(off.metres / 10) * 10} m` : 'away'} from ${off.from}. The school knows. ${call}` };
    return { tone: 'good', title: isMorning ? `${name} is at school` : `${name} got off at ${off.from || off.stop}`, note: `${isMorning ? `Got off ${called} at` : `From ${called}, at`} ${timeOf(off.at)}.` };
  }
  if (trip.state !== 'active') {
    if (child === 'onBoard') return { tone: 'bad', isUrgent: true, title: `${name} was not marked off ${called}`, note: `The trip ended${trip.ended_at ? ` at ${timeOf(trip.ended_at)}` : ''}, and the school was warned. ${call}` };
    return { tone: 'warn', isUrgent: true, title: `Nobody marked ${name} this ${half}`, note: `${called} ended its trip${trip.ended_at ? ` at ${timeOf(trip.ended_at)}` : ''}. ${call}` };
  }
  if (live?.is_past) {
    if (child === 'onBoard') return { tone: 'bad', isUrgent: true, title: `${called} has gone past ${at}`, note: `${name} is still marked on it. ${call}` };
    return { tone: 'warn', isUrgent: true, title: isMorning ? `${called} has gone past ${at}` : `${called} has left school`, note: `Nobody marked ${name} on it. ${call}` };
  }
  const silent = live?.at ? Math.floor((Date.parse(bus.now) - Date.parse(live.at)) / 60_000) : null;
  const heard = silent >= OLD ? `Nothing was heard from it since ${timeOf(live.at)}.` : '';
  const about = live?.minutes ? count(live.minutes, 'minute') : '';
  const late = live?.late >= 5 ? `, ${count(live.late, 'minute')} behind time` : '';
  if (child === 'onBoard') {
    const to = isMorning ? 'school' : at;
    const next = heard || (live?.is_there ? `It is at ${to} now.` : about ? `About ${about} to ${to}${late}.` : '');
    return { tone: 'info', title: `${name} is on ${called}`, note: [trip.on && `Got on at ${timeOf(trip.on.at)}${trip.on.stop === 'School' ? '' : `, ${trip.on.stop}`}.`, next].filter(Boolean).join(' ') };
  }
  if (!isMorning) return { tone: 'info', title: `${called} is getting ready at school`, note: `${name} is not on it yet.` };
  if (live?.is_there) return { tone: 'info', title: `${called} is at ${at} now` };
  return { tone: live?.late >= 10 ? 'warn' : 'info', title: about ? `${called} is about ${about} away` : `${called} is on its way`, note: heard || (plan?.time ? `It should be at ${at} at ${clock(plan.time)}${late}.` : '') };
}

// The half that matters now: the one that is under way, else the last one that has been, else the
// next to come.
export function halfToShow(bus) {
  const at = (half) => tripOf(bus, half);
  return HALVES.find((half) => at(half)?.state === 'active') || ['afternoon', 'morning'].find(at)
    || (bus.morning && (minutesOf(hour(bus.now)) < 12 * 60 || !bus.afternoon) ? 'morning' : 'afternoon');
}

// What the tile says: { value, note }.
export function busTile(bus, name) {
  if (bus.locked) return { value: null, note: 'Type the bus code to see it' };
  const half = halfToShow(bus);
  const trip = tripOf(bus, half);
  const { title } = halfNow(bus, half, name);
  const live = bus.live;
  if (trip?.child === 'expected' && live?.minutes && !live.is_there) return { value: `${live.minutes} min`, note: `${trip.bus} is on its way` };
  if (trip?.child === 'onBoard' && trip.state === 'active' && !live?.is_past) return { value: 'On the bus', note: live?.minutes ? `About ${count(live.minutes, 'minute')} to go` : trip.bus };
  return { value: trip ? trip.bus : bus.bus, note: title };
}

// One trip that has been, in a few words.
export function pastInWords(trip) {
  if (trip.child === 'absent') return trip.told ? 'Not on the bus, as told' : 'Not on the bus';
  if (trip.child === 'expected') return trip.state === 'active' ? 'Not marked yet' : 'Not marked';
  const on = trip.on ? `On at ${timeOf(trip.on.at)}` : 'On the bus';
  if (trip.child === 'onBoard') return `${on}, not marked off`;
  return `${on}, off at ${timeOf(trip.off.at)}${trip.off.is_elsewhere ? `, away from ${trip.off.from}` : ''}`;
}
// [{ day, morning, afternoon }], the latest first.
export const byDay = (trips) => [...new Set(trips.map((one) => one.day))].map((day) => ({ day, ...Object.fromEntries(HALVES.map((half) => [half, trips.find((one) => one.day === day && one.half === half)])) }));

/* ---- Not taking the bus ---- */

export const AWAY = { both: 'All day', morning: 'Morning only', afternoon: 'Afternoon only' };
export const awayInWords = (one) => AWAY[one.morning && one.afternoon ? 'both' : one.morning ? 'morning' : 'afternoon'];
const isWeekend = (day) => [0, 6].includes(new Date(`${day}T00:00Z`).getUTCDay());

// The halves of a day in which the child can still stay away. The server has the last word.
export const openHalves = (bus, day) => HALVES.filter((half) => {
  const trip = tripOf(bus, half);
  return bus[half] && !(day === bus.day && trip && (trip.state !== 'active' || ['onBoard', 'dropped'].includes(trip.child)));
});
// The day that they most likely mean: today while a bus can still be missed, else the next weekday.
export function firstAway(bus) {
  if (bus.is_school_day && openHalves(bus, bus.day).some((half) => !awayOn(bus, bus.day, half) && (tripOf(bus, half) || !bus[half].time || minutesOf(hour(bus.now)) < minutesOf(bus[half].time)))) return bus.day;
  let day = dayAfter(bus.day, 1);
  while (isWeekend(day)) day = dayAfter(day, 1);
  return day;
}
// An absence can be taken back until the bus of each of its halves has set off.
export const mayTakeBack = (bus, one) => one.is_own && (one.day !== bus.day || HALVES.some((half) => one[half] && !tripOf(bus, half)));
