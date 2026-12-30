// Transport in the made-up school, and what the database works out from it: as in
// supabase/migrations/20270112100000_transport_ways.sql, 20270113100000_transport_trips.sql,
// 20270114100000_transport_live.sql, 20270115100000_transport_parents.sql and 20270116100000_transport_fares.sql. Only the functions that read are here.
// Changing something is tried on a real database.

import { drive, metres } from '../bus-trip/drive.js';
import { uuid } from './school.js';
import { createVehicles } from './vehicles.js';

const refuse = (message, code = '42501') => { throw Object.assign(new Error(message), { code }); };
const nameOf = (student) => [student.first_name, student.last_name].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
const byName = (a, b) => (nameOf(a).toLowerCase() < nameOf(b).toLowerCase() ? -1 : 1);

const ROUTES = [
  ['Town and Kapsoya', 'Along the main road, back through the estate', [['Kapsoya stage', '06:20', '17:05', 0.533, 35.342], ['Munyaka', '06:32', '16:52', 0.5571, 35.3126], ['Main stage', '06:45', '16:40', 0.506, 35.2899]]],
  ['Lakeside', null, [['Lake road', '06:25', '16:55', 0.4852, 35.2405], ['Market gate', '06:40', '16:38', 0.5021, 35.2562]]],
];
const BUSES = [['Bus 1', 'KDA 456X', 12, 0, '2026-08-02', '2027-01-20'], ['Bus 2', 'KCB 789Y', 3, 1, '2026-12-31', '2026-07-01'], ['Old van', 'KBX 120C', 14, null, null, null]];
const CREW = [['David Mutua', 'driver', 0, 'DL 204417', '2027-03-01', 'PSV 1182', '2026-09-30'], ['Agnes Moraa', 'assistant', 0, null, null, null, null], ['John Barasa', 'driver', 1, null, '2026-07-28', null, null]];
const NOW = '2026-07-15T04:06:00Z'; // of the live map: 7:06 am
const OTHERS = ['walk', 'matatu', 'parent', 'boda', 'walk'];

export function createTransport(tables, access) {
  const [school] = tables.school_registrations;
  const school_id = school.id;
  const staff = (name) => tables.staff.find((s) => s.full_name === name);
  tables.transport_routes = ROUTES.map(([name, note], i) => ({ id: uuid('trr', i + 1), school_id, name, note, is_active: true }));
  tables.transport_stops = ROUTES.flatMap(([, , stops], i) => stops.map(([name, morning, afternoon, latitude, longitude], n) => ({ id: uuid('trs', i * 20 + n + 1), school_id, route_id: tables.transport_routes[i].id, name, place: n + 1, morning, afternoon, latitude, longitude, is_active: true })));
  tables.transport_buses = BUSES.map(([name, plate, seats, route, insurance_until, inspection_until], i) => ({ id: uuid('trb', i + 1), school_id, name, plate, seats, route_id: tables.transport_routes[route]?.id || null, insurance_until, inspection_until, is_active: i < 2 }));
  tables.transport_crew = CREW.map(([name, job, bus, licence_no, licence_until, badge_no, badge_until]) => ({ staff_id: staff(name).id, school_id, job, bus_id: tables.transport_buses[bus].id, licence_no, licence_until, badge_no, badge_until }));
  const isHere = (s) => (s.status || 'Active') === 'Active' && s.boarding_status === 'day';
  const day = tables.students.filter(isHere);
  tables.transport_ways = day.flatMap((s, i) => {
    if (i % 9 === 8) return []; // nobody has asked them yet
    const bus = i % 2 ? null : tables.transport_buses[i % 8 === 6 ? 1 : 0];
    const stops = tables.transport_stops.filter((t) => t.route_id === bus?.route_id);
    const [come_by, go_by] = bus ? ['bus', i % 6 === 4 ? 'parent' : 'bus'] : [OTHERS[i % 5], i % 7 === 3 ? null : OTHERS[i % 5]];
    const waits = i === 12;
    return [{
      id: uuid('trw', i + 1), school_id, student_id: s.id, come_by, go_by, bus_id: waits ? null : bus?.id || null,
      on_stop_id: bus && !waits && i !== 10 ? stops[i % stops.length].id : null, off_stop_id: bus && !waits && go_by === 'bus' && i !== 10 ? stops[i % stops.length].id : null,
      collect_by: go_by === 'parent' ? 'Aunt Rose' : null, collect_phone: go_by === 'parent' ? '0700 555 480' : null, note: i === 1 ? 'With an older sister' : null, from_day: '2026-05-04', to_day: null, ended_why: null,
    }];
  });

  // 15 July 2026, a Wednesday: Bus 1 has brought its learners to school, but one was never marked
  // and one got off somewhere else; Bus 2 is on its way. Yesterday someone was left on the bus.
  tables.transport_settings = [{ school_id, latitude: 0.52036, longitude: 35.26993, arrive_at: '07:15', leave_at: '16:15', for_parents: true }];
  tables.school_terms = [[2026, 1, '2026-01-05', '2026-04-02'], [2026, 2, '2026-04-27', '2026-07-31'], [2026, 3, '2026-08-24', '2026-10-23']].map(([year, term, starts_on, ends_on]) => ({ school_id, year, term, starts_on, ends_on }));
  const riders = (bus, key) => tables.transport_ways.filter((w) => w.bus_id === tables.transport_buses[bus].id && w[key] === 'bus').map((w) => w.student_id);
  const [first, second] = [riders(0, 'come_by'), riders(1, 'come_by')];
  tables.transport_absences = [[first[1], true, true, 'Ill'], [second[1], false, true, null]].map(([student_id, morning, afternoon, reason], i) => ({ id: uuid('tra', i + 1), school_id, student_id, day: '2026-07-15', morning, afternoon, reason }));
  tables.transport_trips = [
    [0, '2026-07-15', 'morning', '03:19', '04:04', 'completed', 'Agnes Moraa', null], [1, '2026-07-15', 'morning', '03:24', null, 'active', 'John Barasa', null], [0, '2026-07-14', 'afternoon', '13:16', '14:09', 'completed', 'Agnes Moraa', 5],
    [0, '2026-07-14', 'morning', '03:21', '04:06', 'completed', 'Agnes Moraa', 5], [0, '2026-07-13', 'afternoon', '13:33', '14:26', 'completed', 'Agnes Moraa', 5], [0, '2026-07-13', 'morning', '03:18', '04:02', 'completed', 'Agnes Moraa', 5],
  ]
    .map(([bus, day_, half, from, to, state, crew, headcount], i) => ({ id: uuid('trt', i + 1), school_id, bus_id: tables.transport_buses[bus].id, day: day_, half, state, started_at: `${day_}T${from}:00Z`, ended_at: to && `${day_}T${to}:00Z`, walked_at: to && `${day_}T${to}:00Z`, crew, headcount }));
  tables.transport_trip_learners = [
    ...first.map((id, i) => [0, id, i === 1 ? 'absent' : i === 3 ? 'expected' : 'dropped', `03:${20 + i * 4}`, '04:01']),
    ...second.map((id, i) => [1, id, i ? 'expected' : 'onBoard', '03:26', null]),
    ...[2, 3, 4, 5].flatMap((trip) => riders(0, trip % 2 ? 'come_by' : 'go_by').map((id) => [trip, id, 'dropped', '13:16', '13:40'])),
  ].map(([trip, student_id, state, on, off]) => ({ trip_id: tables.transport_trips[trip].id, student_id, state, on: ['onBoard', 'dropped'].includes(state) ? on : null, off: state === 'dropped' ? off : null }));
  // Where the bus was on each of these trips. Bus 2 is in a jam; the phone of Bus 1 had no signal for
  // a while on the 13th.
  const driven = new Map(tables.transport_trips.map((trip, i) => {
    const stops = tables.transport_stops.filter((t) => t.route_id === tables.transport_buses.find((b) => b.id === trip.bus_id).route_id);
    const [{ latitude, longitude }] = tables.transport_settings;
    const own = (stop) => tables.transport_trip_learners.filter((l) => l.trip_id === trip.id && !['absent', 'expected'].includes(l.state) && tables.transport_ways.find((w) => w.student_id === l.student_id)[trip.half === 'morning' ? 'on_stop_id' : 'off_stop_id'] === stop.id).map((l) => l.student_id);
    return [trip.id, drive({ half: trip.half, stops: stops.map((stop) => ({ ...stop, riders: own(stop) })), school: { latitude, longitude }, start: Date.parse(trip.started_at), speed: i === 1 ? 1 : 6, quiet: i === 5 ? [0.45, 0.6] : null }).filter((step) => step.at <= Date.parse(NOW))];
  }));
  // The times of getting on and off are those of the bus.
  tables.transport_trip_learners.forEach((l) => driven.get(l.trip_id).forEach((step) => step.events.filter((e) => e.student_id === l.student_id).forEach((e) => { l[e.kind === 'boarded' ? 'on' : 'off'] = new Date(step.at).toISOString().slice(11, 19); })));
  const called = (id) => nameOf(tables.students.find((s) => s.id === id));
  tables.transport_alerts = [
    ['left_on_bus', true, 2, `${called(first[0])} was still marked on Bus 1 after the afternoon trip`, '2026-07-14T14:12:00Z', null, null],
    ['wrong_place', false, 0, `${called(first[2])} got off Bus 1 about 640 m from the school`, '2026-07-15T03:58:00Z', 0.51533, 35.27311],
    ['not_marked', false, 0, `Nobody marked ${called(first[3])} on the morning trip of Bus 1`, '2026-07-15T04:05:00Z', null, null],
    ['emergency', true, 1, 'Emergency on Bus 2, sent by John Barasa', '2026-07-15T03:31:00Z', 0.51102, 35.26120],
  ].map(([kind, is_urgent, trip, message, created_at, latitude, longitude], i) => ({ id: uuid('trx', i + 1), school_id, kind, is_urgent, trip_id: tables.transport_trips[trip].id, message, created_at, latitude, longitude, closed_at: i === 3 ? '2026-07-15T03:40:00Z' : null, closed_by: i === 3 ? 'David Mutua' : null, note: i === 3 ? 'A flat tyre. The van brought them to school' : null }));

  // The parents of all but one have a bus code, and some have used it.
  const seated = tables.transport_ways.filter((w) => w.bus_id);
  tables.transport_parent_codes = seated.slice(0, -1).map((w, i) => ({ student_id: w.student_id, school_id, code: String(482913 + i * 1037), used_at: i % 3 ? null : '2026-07-14T05:12:00Z' }));
  tables.transport_notices = [{ id: uuid('trn', 1), school_id, bus_id: tables.transport_buses[1].id, words: 'The road at Market gate is closed. Bus 2 comes some 15 minutes late.', until_day: '2026-07-15', created_at: '2026-07-15T03:35:00Z', by: 'Agnes Moraa' }];

  // Four of the five stops have a price in Term 2, and Bus 1 is partly charged.
  tables.transport_fares = [['Kapsoya stage', 4000, 7000], ['Munyaka', 3500, 6000], ['Main stage', 2500, 4500], ['Lake road', 3000, 5500]]
    .map(([name, one_way, both_ways], i) => ({ id: uuid('trf', i + 1), school_id, stop_id: tables.transport_stops.find((t) => t.name === name).id, year: 2026, term: 2, one_way, both_ways, set_at: '2026-05-05T06:00:00Z' }));
  const PAID = [7000, 2000, 0]; // of the first three who are charged
  const fareOf = (way) => {
    const stop = (id) => tables.transport_stops.find((t) => t.id === id);
    const both = way.come_by === 'bus' && way.go_by === 'bus';
    const at = stop(way.come_by === 'bus' ? way.on_stop_id : way.off_stop_id);
    const price = at && tables.transport_fares.find((f) => f.stop_id === at.id);
    return { what: at ? `${at.name}, ${both ? 'both ways' : way.come_by === 'bus' ? 'mornings only' : 'afternoons only'}` : null, fare: price?.[both ? 'both_ways' : 'one_way'] ?? null };
  };
  tables.transport_fare_charges = seated.filter((w) => fareOf(w).fare).slice(0, 4).map((w, i) => ({
    id: uuid('trg', i + 1), school_id, student_id: w.student_id, year: 2026, term: 2, outcome: i === 3 ? 'excused' : 'charged', ...fareOf(w), seen_what: fareOf(w).what,
    amount: i === 3 ? null : fareOf(w).fare, reason: i === 3 ? 'Child of the driver' : null, day: '2026-05-20', set_at: '2026-05-20T06:00:00Z', batch_id: uuid('trh', 1),
  }));

  const check = (person, ability) => { if (!access.can(person, ability)) refuse('You may not do this in Transport of this school'); };
  const invoiceOf = (id) => tables.fee_invoices.find((one) => one.student_id === id && one.year === 2026 && one.term === 2 && one.status !== 'cancelled')?.invoice_no || null;
  const fareRows = (year, term) => (year === 2026 && term === 2 ? tables.transport_ways.filter((w) => w.bus_id && !w.to_day) : []).map((w) => {
    const made = tables.transport_fare_charges.find((c) => c.student_id === w.student_id);
    const { what, fare } = fareOf(w);
    const own = tables.student_votehead_charges.find((c) => c.student_id === w.student_id && c.t2 > 0);
    const at = tables.transport_fare_charges.indexOf(made);
    return {
      student_id: w.student_id, bus_id: w.bus_id, is_riding: true, what, fare, why_not: !what ? 'no_stop' : fare ? null : 'no_price', invoice_no: invoiceOf(w.student_id), outcome: made?.outcome || null, amount: made?.amount ?? null,
      was_what: made?.what || null, was_fare: made?.fare ?? null, day: made?.day || null, paid: made?.outcome === 'charged' ? Math.min(PAID[at], made.amount) : 0, changed: null, reason: made?.reason || null, twice: own ? { what: 'Transport', amount: own.t2 } : null, by: made ? 'Ruth Njeri' : null,
    };
  });
  const now = (id) => tables.transport_ways.find((w) => w.student_id === id && !w.to_day);
  const on = (bus) => tables.transport_ways.filter((w) => w.bus_id === bus.id && !w.to_day);
  const streamOf = (s) => tables.streams.find((t) => t.id === s.stream_id)?.name || null;
  const crewOf = (bus, job) => { const one = tables.transport_crew.find((c) => c.bus_id === bus.id && c.job === job); const who = one && tables.staff.find((s) => s.id === one.staff_id); return who ? { id: who.id, name: who.full_name, phone: who.phone } : null; };
  const busOf = (bus) => ({
    id: bus.id, name: bus.name, plate: bus.plate, seats: bus.seats, is_active: bus.is_active, route_id: bus.route_id, route: tables.transport_routes.find((r) => r.id === bus.route_id)?.name || null,
    insurance_until: bus.insurance_until, inspection_until: bus.inspection_until, driver: crewOf(bus, 'driver'), assistant: crewOf(bus, 'assistant'),
    morning: on(bus).filter((w) => w.come_by === 'bus').length, afternoon: on(bus).filter((w) => w.go_by === 'bus').length, learners: on(bus).length,
  });
  const stopsOf = (route) => tables.transport_stops.filter((t) => t.route_id === route && t.is_active).sort((a, b) => a.place - b.place)
    .map(({ id, name, place, morning, afternoon, latitude, longitude }) => ({ id, name, place, morning, afternoon, latitude, longitude, on: tables.transport_ways.filter((w) => w.on_stop_id === id && !w.to_day).length, off: tables.transport_ways.filter((w) => w.off_stop_id === id && !w.to_day).length }));
  const tally = (key) => day.map((s) => now(s.id)?.[key]).filter(Boolean).reduce((sum, way) => ({ ...sum, [way]: (sum[way] || 0) + 1 }), {});
  const person = (s) => ({ id: s.id, name: nameOf(s), adm_no: s.adm_no, level_id: s.level_id, stream_id: s.stream_id, stream: streamOf(s) });

  const half = (bus, day_, when) => {
    const trip = tables.transport_trips.find((t) => t.bus_id === bus.id && t.day === day_ && t.half === when);
    const away = (id) => tables.transport_absences.some((a) => a.student_id === id && a.day === day_ && a[when]);
    const states = trip ? tables.transport_trip_learners.filter((l) => l.trip_id === trip.id).map((l) => l.state) : on(bus).filter((w) => w[when === 'morning' ? 'come_by' : 'go_by'] === 'bus').map((w) => (away(w.student_id) ? 'absent' : 'expected'));
    const of = (state) => states.filter((one) => one === state).length;
    const times = tables.transport_stops.filter((t) => t.route_id === bus.route_id && t[when]).map((t) => t[when]).sort();
    return { trip_id: trip?.id || null, state: trip?.state || 'none', started_at: trip?.started_at || null, ended_at: trip?.ended_at || null, headcount: trip?.headcount ?? null, crew: trip?.crew || null, first_at: times[0] || null, all: states.length, expected: of('expected'), on_board: of('onBoard'), dropped: of('dropped'), absent: of('absent') };
  };

  // When the bus was at each stop, in the order of the trip, and how far it was behind.
  const due = (day_, time) => (time ? new Date(`${day_}T${time}:00+03:00`).toISOString() : null);
  const minutes = (from, to) => (from && to ? Math.max(0, Math.floor((Date.parse(to) - Date.parse(from)) / 60_000)) : null);
  const arrivals = (trip) => {
    const bus = tables.transport_buses.find((b) => b.id === trip.bus_id);
    const morning = trip.half === 'morning';
    const places = stopsOf(bus.route_id).map(({ id, name, latitude, longitude, morning: a, afternoon: b }) => ({ id, name, latitude, longitude, due_at: due(trip.day, morning ? a : b) }));
    const { latitude, longitude, arrive_at } = tables.transport_settings[0];
    return (morning ? [...places, { id: null, name: 'School', latitude, longitude, due_at: due(trip.day, arrive_at) }] : places.reverse()).map((place) => {
      const step = driven.get(trip.id).find((one) => one.point?.latitude === place.latitude && one.point.longitude === place.longitude);
      const arrived_at = step ? new Date(step.at).toISOString() : null;
      return { ...place, arrived_at, late: minutes(place.due_at, arrived_at) };
    });
  };
  const lateOf = (trip) => Math.max(...arrivals(trip).map((one) => one.late ?? 0));
  const metresOf = (trip) => { const places = driven.get(trip.id).filter((step) => step.point).map((step) => step.point); return Math.round(places.reduce((sum, place, i) => sum + (i ? metres(places[i - 1], place) : 0), 0)); };

  // One trip as the parents of one learner read it.
  const lineOf = (trip, l) => {
    const morning = trip.half === 'morning';
    const way = now(l.student_id);
    const own = tables.transport_stops.find((t) => t.id === way[morning ? 'on_stop_id' : 'off_stop_id'])?.name;
    const moment = (time, stop) => ({ at: `${trip.day}T${time.length === 5 ? `${time}:00` : time}Z`, stop });
    return {
      day: trip.day, half: trip.half, bus: tables.transport_buses.find((b) => b.id === trip.bus_id).name, state: trip.state, started_at: trip.started_at, ended_at: trip.ended_at, child: l.state,
      told: tables.transport_absences.some((a) => a.student_id === l.student_id && a.day === trip.day && a[trip.half]),
      on: l.on ? moment(l.on, morning ? own : 'School') : null, off: l.off ? { ...moment(l.off, morning ? 'School' : own), is_elsewhere: false, from: morning ? 'the school' : own, metres: 20 } : null,
    };
  };

  return {
    ...createVehicles(tables, access, { crewOf, stopsOf, lateOf, ridersOf: (bus) => ({ morning: on(bus).filter((w) => w.come_by === 'bus').length, afternoon: on(bus).filter((w) => w.go_by === 'bus').length }) }),
    transport_for_parent: ({ p_student_id, p_code }, who) => {
      if (who) refuse('permission denied for function transport_for_parent');
      const key = tables.transport_parent_codes.find((c) => c.student_id === p_student_id);
      const way = now(p_student_id);
      const bus = tables.transport_buses.find((b) => b.id === way?.bus_id);
      if (!key || !bus || !school.departments.includes('transport') || !tables.transport_settings[0].for_parents) return null;
      if (p_code !== key.code) return { locked: p_code ? 'wrong' : 'locked' };
      const today = NOW.slice(0, 10);
      const stop = (id, half) => { const one = tables.transport_stops.find((t) => t.id === id); return one ? { stop: one.name, time: one[half], latitude: one.latitude, longitude: one.longitude } : { stop: null, time: null, latitude: null, longitude: null }; };
      const mine = tables.transport_trip_learners.filter((l) => l.student_id === p_student_id).map((l) => ({ l, trip: tables.transport_trips.find((t) => t.id === l.trip_id) }));
      const going = mine.find(({ l, trip }) => trip.state === 'active' && ['expected', 'onBoard'].includes(l.state));
      const last = going && driven.get(going.trip.id).at(-1);
      const { latitude, longitude, arrive_at } = tables.transport_settings[0];
      return {
        day: today, now: NOW, is_school_day: true, bus: bus.name, plate: bus.plate, assistant: (({ name, phone } = {}) => (name ? { name, phone } : null))(crewOf(bus, 'assistant') || undefined), school: { latitude, longitude },
        morning: way.come_by === 'bus' ? stop(way.on_stop_id, 'morning') : null, afternoon: way.go_by === 'bus' ? stop(way.off_stop_id, 'afternoon') : null,
        today: mine.filter(({ trip }) => trip.day === today).map(({ l, trip }) => lineOf(trip, l)),
        live: !going ? null : going.l.state === 'expected' ? { half: going.trip.half, is_past: true }
          : { half: going.trip.half, is_past: false, latitude: last.point.latitude, longitude: last.point.longitude, heading: last.point.heading, at: new Date(last.at).toISOString(), is_there: false, minutes: last.eta + 12, late: minutes(due(today, arrive_at), new Date(last.at + (last.eta + 12) * 60_000).toISOString()) },
        past: mine.filter(({ trip }) => trip.day < today).map(({ l, trip }) => lineOf(trip, l)).sort((a, b) => (a.day < b.day ? 1 : -1)),
        away: tables.transport_absences.filter((a) => a.student_id === p_student_id && a.day >= today).map((a) => ({ id: a.id, day: a.day, morning: a.morning, afternoon: a.afternoon, reason: a.told_by ? a.reason : null, is_own: !!a.told_by })),
        notices: tables.transport_notices.filter((one) => !one.bus_id || one.bus_id === bus.id).map(({ id, words, created_at }) => ({ id, words, at: created_at })),
      };
    },
    get_transport_fares: ({ p_year, p_term }, who) => {
      const seesMoney = access.can(who, 'finance.see') && school.departments.includes('finance');
      if (!seesMoney) check(who, 'transport.see');
      const [year, term] = [p_year ?? 2026, p_term ?? 2];
      const priceOf = (id) => (year === 2026 && term === 2 ? tables.transport_fares.find((f) => f.stop_id === id) : null);
      const later = year * 3 + term > 2026 * 3 + 2;
      const using = (id) => tables.transport_ways.filter((w) => !w.to_day && [w.on_stop_id, w.off_stop_id].includes(id));
      return {
        year, term, now: { year: 2026, term: 2 }, can_charge: school.departments.includes('finance'),
        routes: tables.transport_routes.filter((r) => r.is_active).map((r) => ({ id: r.id, name: r.name, stops: stopsOf(r.id).map(({ id, name }) => ({ id, name, one_way: priceOf(id)?.one_way ?? null, both_ways: priceOf(id)?.both_ways ?? null, one: using(id).filter((w) => (w.come_by === 'bus') !== (w.go_by === 'bus')).length, both: using(id).filter((w) => w.come_by === 'bus' && w.go_by === 'bus').length })) })).sort((a, b) => (a.name < b.name ? -1 : 1)),
        before: later ? { year: 2026, term: 2, prices: Object.fromEntries(tables.transport_fares.map((f) => [f.stop_id, { one_way: f.one_way, both_ways: f.both_ways }])) } : null,
        learners: !seesMoney && !access.can(who, 'transport.setup') ? null : fareRows(year, term).map(({ reason, twice, by, ...one }) => { const s = tables.students.find((x) => x.id === one.student_id); return { ...person(s), ...one, bus: tables.transport_buses.find((b) => b.id === one.bus_id).name, ...(seesMoney && { reason, twice, by }) }; }).sort((a, b) => (a.name < b.name ? -1 : 1)),
        structure: seesMoney && year === 2026 ? ['Transport'] : [],
      };
    },
    get_transport_fare_figures: (args, who) => {
      if (!access.can(who, 'transport.setup')) check(who, 'finance.see');
      const open = fareRows(2026, 2).filter((one) => !one.outcome);
      const ready = open.filter((one) => one.fare && one.invoice_no && !one.twice);
      return { term: 2, to_charge: ready.length, amount: ready.reduce((sum, one) => sum + one.fare, 0), changed: 0, unpriced: open.filter((one) => one.why_not === 'no_price').length };
    },
    get_transport_parents: (args, who) => {
      check(who, 'transport.edit');
      return {
        for_parents: tables.transport_settings[0].for_parents, buses: tables.transport_buses.filter((b) => b.is_active).map(({ id, name }) => ({ id, name })),
        notices: tables.transport_notices.map((one) => ({ ...one, bus: tables.transport_buses.find((b) => b.id === one.bus_id)?.name || null })),
        learners: seated.map((w) => { const s = tables.students.find((one) => one.id === w.student_id); const key = tables.transport_parent_codes.find((c) => c.student_id === s.id); return { ...person(s), bus_id: w.bus_id, code: key?.code || null, used_at: key?.used_at || null, has_phone: true }; }).sort((a, b) => (a.name < b.name ? -1 : 1)),
      };
    },
    get_transport_day: ({ p_day }, who) => {
      check(who, 'transport.see');
      const year = Number(p_day.slice(0, 4));
      const has_terms = tables.school_terms.some((t) => t.year === year);
      const dayOfWeek = new Date(`${p_day}T00:00Z`).getUTCDay();
      return {
        day: p_day, has_terms, is_school_day: dayOfWeek > 0 && dayOfWeek < 6 && (!has_terms || tables.school_terms.some((t) => t.starts_on <= p_day && p_day <= t.ends_on)),
        buses: tables.transport_buses.filter((b) => b.is_active || tables.transport_trips.some((t) => t.bus_id === b.id && t.day === p_day)).map((b) => ({ id: b.id, name: b.name, plate: b.plate, has_route: !!b.route_id, morning: half(b, p_day, 'morning'), afternoon: half(b, p_day, 'afternoon') })),
        absences: tables.transport_absences.filter((a) => a.day === p_day).map((a) => { const s = tables.students.find((one) => one.id === a.student_id); return { ...person(s), id: a.id, student_id: s.id, morning: a.morning, afternoon: a.afternoon, reason: a.reason, told_by: a.told_by || null, bus: tables.transport_buses.find((b) => b.id === now(s.id)?.bus_id)?.name || null }; }).sort((a, b) => (a.name < b.name ? -1 : 1)),
        alerts: tables.transport_alerts.filter((a) => !a.closed_at || a.created_at.startsWith(p_day)).sort((a, b) => !!a.closed_at - !!b.closed_at || b.is_urgent - a.is_urgent || (a.created_at < b.created_at ? 1 : -1)),
      };
    },
    get_transport_trip: ({ p_trip_id }, who) => {
      check(who, 'transport.see');
      const trip = tables.transport_trips.find((t) => t.id === p_trip_id);
      if (!trip) return null;
      const bus = tables.transport_buses.find((b) => b.id === trip.bus_id);
      const stop = (id) => tables.transport_stops.find((t) => t.id === id)?.name || 'School';
      const moment = (time, at) => (time ? { at: `${trip.day}T${time.length === 5 ? `${time}:00` : time}Z`, stop: at, method: 'photoTap' } : null);
      const home = trip.half === 'afternoon';
      return {
        id: trip.id, bus: bus.name, plate: bus.plate, route: tables.transport_routes.find((r) => r.id === bus.route_id)?.name || null, day: trip.day, half: trip.half, walked_at: trip.walked_at, ...half(bus, trip.day, trip.half),
        learners: tables.transport_trip_learners.filter((l) => l.trip_id === trip.id).map((l) => {
          const s = tables.students.find((one) => one.id === l.student_id);
          const own = stop(now(s.id)?.[home ? 'off_stop_id' : 'on_stop_id']);
          return { ...person(s), state: l.state, stop: own, told: tables.transport_absences.some((a) => a.student_id === s.id && a.day === trip.day && a[trip.half]), on: moment(l.on, home ? 'School' : own), off: moment(l.off, home ? own : 'School'), parent_phone: tables.student_guardians.find((g) => g.student_id === s.id && g.phone)?.phone || s.parent_phone };
        }),
      };
    },
    get_transport_live: (args, who) => {
      check(who, 'transport.see');
      const { latitude, longitude } = tables.transport_settings[0];
      const day_ = NOW.slice(0, 10);
      return {
        now: NOW, school: { name: school.school_name, latitude, longitude },
        routes: tables.transport_routes.filter((r) => tables.transport_buses.some((b) => b.route_id === r.id && b.is_active)).map((r) => ({ id: r.id, name: r.name, stops: stopsOf(r.id).map(({ id, name, latitude: lat, longitude: lng }) => ({ id, name, latitude: lat, longitude: lng })) })),
        buses: tables.transport_buses.filter((b) => b.is_active).map((b) => {
          const trip = tables.transport_trips.filter((t) => t.bus_id === b.id && t.day === day_).at(-1);
          const last = trip && driven.get(trip.id).at(-1);
          const stop = last && tables.transport_stops.find((t) => t.id === last.next);
          return {
            id: b.id, name: b.name, plate: b.plate, route_id: b.route_id, crew: ['assistant', 'driver'].map((job) => ({ ...crewOf(b, job), job })).filter((c) => c.name).map(({ name, job, phone }) => ({ name, job, phone })),
            trip: trip ? { id: trip.id, day: trip.day, half: trip.half, school_at: null, next: trip.state === 'active' ? stop?.name || 'School' : null, late: trip.state === 'active' && stop ? minutes(due(trip.day, stop.morning), new Date(last.at + last.eta * 60_000).toISOString()) : lateOf(trip), ...half(b, trip.day, trip.half) } : null,
            place: last ? { ...last.point, at: new Date(last.at).toISOString() } : null,
          };
        }),
        alerts: tables.transport_alerts.filter((a) => !a.closed_at).map((a) => ({ ...a, bus_id: tables.transport_trips.find((t) => t.id === a.trip_id).bus_id })).sort((a, b) => b.is_urgent - a.is_urgent || (a.created_at < b.created_at ? 1 : -1)),
      };
    },
    get_transport_track: ({ p_trip_id, p_with_points }, who) => {
      check(who, 'transport.see');
      const trip = tables.transport_trips.find((t) => t.id === p_trip_id);
      if (!trip) return null;
      const steps = driven.get(trip.id);
      const { latitude, longitude } = tables.transport_settings[0];
      const at = (step) => new Date(step.at).toISOString();
      const events = steps.flatMap((step) => step.events.map((e) => ({ ...e, at: at(step), stop: tables.transport_stops.find((t) => t.id === e.stop_id)?.name || 'School' })));
      return {
        id: trip.id, late: trip.ended_at ? lateOf(trip) : null, metres: trip.ended_at ? metresOf(trip) : null, school_at: null, has_track: true, school: { latitude, longitude }, stops: arrivals(trip),
        warnings: tables.transport_alerts.filter((a) => a.trip_id === trip.id).sort((a, b) => (a.created_at < b.created_at ? -1 : 1)),
        events: p_with_points ? events.map((e, i) => ({ id: uuid('tre', i + 1), student_id: e.student_id, kind: e.kind, method: 'photoTap', at: e.at, seq: i + 1, undoes: null, stop: e.stop })) : null,
        points: p_with_points ? steps.filter((step) => step.point).map((step) => [step.at / 1000, Number(step.point.latitude.toFixed(5)), Number(step.point.longitude.toFixed(5)), step.point.heading]) : null,
      };
    },
    get_transport_trips: ({ p_from, p_to }, who) => {
      check(who, 'transport.see');
      return tables.transport_trips.filter((t) => p_from <= t.day && t.day <= p_to).sort((a, b) => (a.started_at < b.started_at ? 1 : -1)).map((t) => {
        const bus = tables.transport_buses.find((b) => b.id === t.bus_id);
        const one = half(bus, t.day, t.half);
        return { id: t.id, day: t.day, half: t.half, state: t.state, bus_id: bus.id, bus: bus.name, route: tables.transport_routes.find((r) => r.id === bus.route_id)?.name || null, started_at: t.started_at, ended_at: t.ended_at, late: t.ended_at ? lateOf(t) : null, metres: t.ended_at ? metresOf(t) : null, crew: t.crew, all: one.all, rode: one.on_board + one.dropped, absent: one.absent, expected: one.expected, on_board: one.on_board, warnings: tables.transport_alerts.filter((a) => a.trip_id === t.id).length };
      });
    },
    get_transport_warnings: ({ p_from, p_to }, who) => {
      check(who, 'transport.see');
      return tables.transport_alerts.filter((a) => !a.closed_at || (p_from <= a.created_at.slice(0, 10) && a.created_at.slice(0, 10) <= p_to)).map((a) => ({ ...a, bus: tables.transport_buses.find((b) => b.id === tables.transport_trips.find((t) => t.id === a.trip_id).bus_id).name }))
        .sort((a, b) => !!a.closed_at - !!b.closed_at || b.is_urgent - a.is_urgent || (a.created_at < b.created_at ? 1 : -1));
    },
    get_transport_settings: (args, who) => {
      check(who, 'transport.see');
      const { latitude, longitude, arrive_at, leave_at } = tables.transport_settings[0];
      return { latitude, longitude, arrive_at, leave_at, terms: tables.school_terms.map(({ year, term, starts_on, ends_on }) => ({ year, term, starts_on, ends_on })) };
    },
    get_transport_overview: (args, who) => {
      check(who, 'transport.see');
      const ways = day.map((s) => now(s.id) || {});
      const papers = [...tables.transport_buses.filter((b) => b.is_active).flatMap((b) => [['insurance', b.name, b.insurance_until], ['inspection', b.name, b.inspection_until]]),
        ...tables.transport_crew.flatMap((c) => { const { full_name: name } = tables.staff.find((s) => s.id === c.staff_id); return [['licence', name, c.licence_until], ['badge', name, c.badge_until]]; })]
        .filter(([, , until]) => until && until <= '2026-08-14').map(([kind, whose, until]) => ({ kind, whose, until })).sort((a, b) => (a.until < b.until ? -1 : 1));
      return {
        day_scholars: day.length, unknown: ways.filter((w) => !w.come_by || !w.go_by).length, on_bus: ways.filter((w) => w.bus_id).length,
        no_seat: ways.filter((w) => !w.bus_id && (w.come_by === 'bus' || w.go_by === 'bus')).length,
        no_stop: ways.filter((w) => w.bus_id && ((w.come_by === 'bus' && !w.on_stop_id) || (w.go_by === 'bus' && !w.off_stop_id))).length,
        come: tally('come_by'), go: tally('go_by'), buses: tables.transport_buses.filter((b) => b.is_active).map(busOf), ended: [], papers,
      };
    },
    get_transport_ways: (args, who) => {
      check(who, 'transport.see');
      return [...day].sort(byName).map((s) => { const w = now(s.id) || {}; return { ...person(s), ...Object.fromEntries(['come_by', 'go_by', 'bus_id', 'on_stop_id', 'off_stop_id', 'collect_by', 'collect_phone', 'note', 'from_day'].map((key) => [key, w[key] || null])) }; });
    },
    get_transport_setup: (args, who) => {
      check(who, 'transport.see');
      return {
        buses: tables.transport_buses.map(busOf),
        routes: tables.transport_routes.map((r) => ({ id: r.id, name: r.name, note: r.note, is_active: r.is_active, stops: stopsOf(r.id), buses: tables.transport_buses.filter((b) => b.route_id === r.id && b.is_active).map((b) => b.name) })),
        crew: tables.transport_crew.map((c) => { const s = tables.staff.find((one) => one.id === c.staff_id); return { ...c, name: s.full_name, phone: s.phone, bus: tables.transport_buses.find((b) => b.id === c.bus_id)?.name || null, signs_in: !!s.auth_user_id, can_open: (s.app_roles || []).some((role) => ['driver', 'bus_assistant', 'transport_manager', 'secretary', 'admin'].includes(role)) }; }).sort((a, b) => (a.name < b.name ? -1 : 1)),
      };
    },
    get_transport_staff: (args, who) => {
      check(who, 'transport.setup');
      return tables.staff.filter((s) => !tables.transport_crew.some((c) => c.staff_id === s.id)).map((s) => ({ id: s.id, name: s.full_name, job: s.role })).sort((a, b) => (a.name < b.name ? -1 : 1));
    },
    get_transport_bus: ({ p_bus_id }, who) => {
      check(who, 'transport.own');
      const me = tables.staff.find((s) => s.auth_user_id === who.id);
      const own = tables.transport_crew.find((c) => c.staff_id === me?.id && c.bus_id);
      const id = p_bus_id || own?.bus_id;
      if (!id) return null;
      if (!access.can(who, 'transport.see') && id !== own?.bus_id) refuse('This is not your bus');
      const bus = tables.transport_buses.find((b) => b.id === id);
      const job = own?.bus_id === id ? own.job : null;
      return {
        ...busOf(bus), my_job: job, stops: stopsOf(bus.route_id),
        riders: access.can(who, 'transport.see') || job === 'assistant' ? on(bus).map((w) => ({ w, s: tables.students.find((s) => s.id === w.student_id) })).sort((a, b) => byName(a.s, b.s)).map(({ w, s }) => ({
          ...person(s), morning: w.come_by === 'bus', afternoon: w.go_by === 'bus', on_stop_id: w.on_stop_id, off_stop_id: w.off_stop_id, come_by: w.come_by, go_by: w.go_by, collect_by: w.collect_by, collect_phone: w.collect_phone, note: w.note,
          needs: access.can(who, 'transport.edit') || job === 'assistant' ? s.special_needs : null,
          guardians: tables.student_guardians.filter((g) => g.student_id === s.id && g.phone).sort((a, b) => b.is_primary - a.is_primary).map((g) => ({ name: g.full_name, relationship: g.relationship, phone: g.phone })), parent_phone: s.parent_phone,
        })) : null,
      };
    },
    get_transport_learner: ({ p_student_id }, who) => {
      check(who, 'transport.see');
      const s = tables.students.find((one) => one.id === p_student_id);
      if (!s) return null;
      const bus = (id) => tables.transport_buses.find((b) => b.id === id);
      const stop = (id) => tables.transport_stops.find((t) => t.id === id);
      const w = now(s.id);
      return {
        ...person(s), is_day: s.boarding_status === 'day', is_active: isHere(s), assistant: w?.bus_id ? crewOf(bus(w.bus_id), 'assistant') : null,
        ways: tables.transport_ways.filter((one) => one.student_id === s.id).map((one) => ({ ...one, bus: bus(one.bus_id)?.name || null, on_stop: stop(one.on_stop_id)?.name || null, on_time: stop(one.on_stop_id)?.morning || null, off_stop: stop(one.off_stop_id)?.name || null, off_time: stop(one.off_stop_id)?.afternoon || null, why: one.ended_why })),
      };
    },
    find_in_transport: ({ p_text }, who) => {
      check(who, 'transport.see');
      const words = p_text.toLowerCase().trim().split(/\s+/);
      return day.filter((s) => words.every((word) => `${nameOf(s)} ${s.adm_no}`.toLowerCase().includes(word))).sort(byName).slice(0, 6)
        .map((s) => { const w = now(s.id) || {}; return { ...person(s), come_by: w.come_by || null, go_by: w.go_by || null, bus: tables.transport_buses.find((b) => b.id === w.bus_id)?.name || null }; });
    },
  };
}
