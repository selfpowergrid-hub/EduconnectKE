// Transport in the made-up school, and what the database works out from it: as in
// supabase/migrations/20270112100000_transport_ways.sql. Only the functions that read are here.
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

  return {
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
