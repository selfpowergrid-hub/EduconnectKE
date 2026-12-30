// Transport in the made-up school, and what the database works out from it: as in
// supabase/migrations/20270112100000_transport_ways.sql and 20270113100000_transport_trips.sql. Only the functions that read are here.
// Changing something is tried on a real database.

import { uuid } from './school.js';

const refuse = (message, code = '42501') => { throw Object.assign(new Error(message), { code }); };
const nameOf = (student) => [student.first_name, student.last_name].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
const byName = (a, b) => (nameOf(a).toLowerCase() < nameOf(b).toLowerCase() ? -1 : 1);

const ROUTES = [
  ['Town and Kapsoya', 'Along the main road, back through the estate', [['Kapsoya stage', '06:20', '17:05', 0.51871, 35.30012], ['Munyaka', '06:32', '16:52', 0.52610, 35.29240], ['Main stage', '06:45', '16:40', 0.51432, 35.26981]]],
  ['Lakeside', null, [['Lake road', '06:25', '16:55', null, null], ['Market gate', '06:40', '16:38', null, null]]],
];
const BUSES = [['Bus 1', 'KDA 456X', 12, 0, '2026-08-02', '2027-01-20'], ['Bus 2', 'KCB 789Y', 3, 1, '2026-12-31', '2026-07-01'], ['Old van', 'KBX 120C', 14, null, null, null]];
const CREW = [['David Mutua', 'driver', 0, 'DL 204417', '2027-03-01', 'PSV 1182', '2026-09-30'], ['Agnes Moraa', 'assistant', 0, null, null, null, null], ['John Barasa', 'driver', 1, null, '2026-07-28', null, null]];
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
  tables.transport_settings = [{ school_id, latitude: 0.52036, longitude: 35.26993, arrive_at: '07:15', leave_at: '16:15' }];
  tables.school_terms = [[2026, 1, '2026-01-05', '2026-04-02'], [2026, 2, '2026-04-27', '2026-07-31'], [2026, 3, '2026-08-24', '2026-10-23']].map(([year, term, starts_on, ends_on]) => ({ school_id, year, term, starts_on, ends_on }));
  const riders = (bus, key) => tables.transport_ways.filter((w) => w.bus_id === tables.transport_buses[bus].id && w[key] === 'bus').map((w) => w.student_id);
  const [first, second] = [riders(0, 'come_by'), riders(1, 'come_by')];
  tables.transport_absences = [[first[1], true, true, 'Ill'], [second[1], false, true, null]].map(([student_id, morning, afternoon, reason], i) => ({ id: uuid('tra', i + 1), school_id, student_id, day: '2026-07-15', morning, afternoon, reason }));
  tables.transport_trips = [[0, '2026-07-15', 'morning', '03:18', '04:04', 'completed', 'Agnes Moraa', null], [1, '2026-07-15', 'morning', '03:24', null, 'active', 'John Barasa', null], [0, '2026-07-14', 'afternoon', '13:16', '14:09', 'completed', 'Agnes Moraa', 5]]
    .map(([bus, day_, half, from, to, state, crew, headcount], i) => ({ id: uuid('trt', i + 1), school_id, bus_id: tables.transport_buses[bus].id, day: day_, half, state, started_at: `${day_}T${from}:00Z`, ended_at: to && `${day_}T${to}:00Z`, walked_at: to && `${day_}T${to}:00Z`, crew, headcount }));
  tables.transport_trip_learners = [
    ...first.map((id, i) => [0, id, i === 1 ? 'absent' : i === 3 ? 'expected' : 'dropped', `03:${20 + i * 4}`, '04:01']),
    ...second.map((id, i) => [1, id, i ? 'expected' : 'onBoard', '03:26', null]),
    ...riders(0, 'go_by').map((id, i) => [2, id, 'dropped', '13:14', `13:${30 + i * 4}`]),
  ].map(([trip, student_id, state, on, off]) => ({ trip_id: tables.transport_trips[trip].id, student_id, state, on: ['onBoard', 'dropped'].includes(state) ? on : null, off: state === 'dropped' ? off : null }));
  const called = (id) => nameOf(tables.students.find((s) => s.id === id));
  tables.transport_alerts = [
    ['left_on_bus', true, 2, `${called(first[0])} was still marked on Bus 1 after the afternoon trip`, '2026-07-14T14:12:00Z', null, null],
    ['wrong_place', false, 0, `${called(first[2])} got off Bus 1 about 640 m from the school`, '2026-07-15T03:58:00Z', 0.51533, 35.27311],
    ['not_marked', false, 0, `Nobody marked ${called(first[3])} on the morning trip of Bus 1`, '2026-07-15T04:05:00Z', null, null],
    ['emergency', true, 1, 'Emergency on Bus 2, sent by John Barasa', '2026-07-15T03:31:00Z', 0.51102, 35.26120],
  ].map(([kind, is_urgent, trip, message, created_at, latitude, longitude], i) => ({ id: uuid('trx', i + 1), school_id, kind, is_urgent, trip_id: tables.transport_trips[trip].id, message, created_at, latitude, longitude, closed_at: i === 3 ? '2026-07-15T03:40:00Z' : null, closed_by: i === 3 ? 'David Mutua' : null, note: i === 3 ? 'A flat tyre. The van brought them to school' : null }));

  const check = (person, ability) => { if (!access.can(person, ability)) refuse('You may not do this in Transport of this school'); };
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

  return {
    get_transport_day: ({ p_day }, who) => {
      check(who, 'transport.see');
      const year = Number(p_day.slice(0, 4));
      const has_terms = tables.school_terms.some((t) => t.year === year);
      const dayOfWeek = new Date(`${p_day}T00:00Z`).getUTCDay();
      return {
        day: p_day, has_terms, is_school_day: dayOfWeek > 0 && dayOfWeek < 6 && (!has_terms || tables.school_terms.some((t) => t.starts_on <= p_day && p_day <= t.ends_on)),
        buses: tables.transport_buses.filter((b) => b.is_active || tables.transport_trips.some((t) => t.bus_id === b.id && t.day === p_day)).map((b) => ({ id: b.id, name: b.name, plate: b.plate, has_route: !!b.route_id, morning: half(b, p_day, 'morning'), afternoon: half(b, p_day, 'afternoon') })),
        absences: tables.transport_absences.filter((a) => a.day === p_day).map((a) => { const s = tables.students.find((one) => one.id === a.student_id); return { ...person(s), id: a.id, student_id: s.id, morning: a.morning, afternoon: a.afternoon, reason: a.reason, bus: tables.transport_buses.find((b) => b.id === now(s.id)?.bus_id)?.name || null }; }).sort((a, b) => (a.name < b.name ? -1 : 1)),
        alerts: tables.transport_alerts.filter((a) => !a.closed_at || a.created_at.startsWith(p_day)).sort((a, b) => !!a.closed_at - !!b.closed_at || b.is_urgent - a.is_urgent || (a.created_at < b.created_at ? 1 : -1)),
      };
    },
    get_transport_trip: ({ p_trip_id }, who) => {
      check(who, 'transport.see');
      const trip = tables.transport_trips.find((t) => t.id === p_trip_id);
      if (!trip) return null;
      const bus = tables.transport_buses.find((b) => b.id === trip.bus_id);
      const stop = (id) => tables.transport_stops.find((t) => t.id === id)?.name || 'School';
      const moment = (time, at) => (time ? { at: `${trip.day}T${time}:00Z`, stop: at, method: 'photoTap' } : null);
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
