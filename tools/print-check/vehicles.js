// Fuel, service and bookings of the buses in the made-up school, and what the database works out from
// them: as in supabase/migrations/20270117100000_transport_vehicles.sql. Only the functions that read
// are here. Changing something is tried on a real database.

import { uuid } from './school.js';

const TODAY = '2026-07-15';
const refuse = (message, code = '42501') => { throw Object.assign(new Error(message), { code }); };
const nameOf = (student) => [student.first_name, student.last_name].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
const add = (rows, key) => Math.round(rows.reduce((sum, one) => sum + (one[key] || 0), 0) * 100) / 100;
const dayAfter = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const inWords = (day) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const late = (a, b) => (a.day === b.day ? (a.created_at < b.created_at ? 1 : -1) : a.day < b.day ? 1 : -1);

// bus, day, litres, amount, kilometres, bill of Finance
const FUEL = [
  [0, '2026-05-04', 48, 8160, 87450, null], [0, '2026-05-25', 52, 8892, 87790, null], [0, '2026-06-15', 60, 10227, 88160, 5], [0, '2026-06-26', 50, 8522.5, 88485, 5], [0, '2026-07-06', 55, 9405, 88830, null],
  [1, '2026-05-18', 30, 5130, 142100, null], [1, '2026-06-22', 34, 5814, 142390, null], [1, '2026-07-10', 31, 5332, null, null],
];
// bus, kind, day, what, amount, kilometres, where, next day, next kilometres, bill
const WORK = [
  [0, 'service', '2026-05-02', 'Oil, filters and brake pads', 14500, 87400, 'Highway Garage', '2026-07-27', 92400, null], [1, 'service', '2026-03-02', 'Oil and filters', 11200, 141300, 'Highway Garage', '2026-07-01', null, null],
  [0, 'insurance', '2026-01-28', 'Half a year, third party', 38000, null, 'Sample Insurance', '2026-08-02', null, null], [1, 'inspection', '2026-01-12', 'Yearly inspection', 4600, null, null, '2026-07-01', null, null],
  [1, 'tyres', '2026-06-05', 'Two new tyres at the back', 36000, 142250, 'Highway Garage', null, null, null], [0, 'repair', '2026-07-09', 'Side mirror and a window', null, null, 'Highway Garage', null, null, null],
];

export function createVehicles(tables, access, { crewOf, ridersOf, stopsOf, lateOf }) {
  const [school] = tables.school_registrations;
  const school_id = school.id;
  const person = (name) => tables.staff.find((s) => s.full_name === name);
  const buses = tables.transport_buses;
  const bill = (n) => (n ? tables.supplier_invoices.find((b) => b.bill_no.endsWith(String(n).padStart(6, '0'))).id : null);
  const made = (i) => `2026-07-10T06:${String(i).padStart(2, '0')}:00Z`;
  tables.transport_fuel = FUEL.map(([bus, day, litres, amount, km, n], i) => ({ id: uuid('tru', i + 1), school_id, bus_id: buses[bus].id, day, litres, amount, km, is_new_meter: false, place: n ? 'Rift Fuel Station' : 'Station in town', bill_id: bill(n), voucher_id: null, note: null, created_at: made(i) }));
  tables.transport_work = WORK.map(([bus, kind, day, what, amount, km, place, next_day, next_km, n], i) => ({ id: uuid('trv', i + 1), school_id, bus_id: buses[bus].id, kind, day, what, amount, km, is_new_meter: false, place, next_day, next_km, bill_id: bill(n), voucher_id: null, note: null, created_at: made(i) }));

  // Netball goes away on the 24th, and nobody has booked for the games of the 30th.
  const squad = tables.sport_squads.find((q) => tables.sports.find((p) => p.id === q.sport_id).name === 'Netball');
  const match = (n, day, stage, opponent, location) => ({ id: uuid('sfx', n), school_id, sport_id: squad.sport_id, squad_id: squad.id, results_by: 'match', stage, name: null, opponent, day, starts: '10:00', minutes: 90, is_away: true, venue_id: null, location, born_from: squad.born_from || null, term: 2, our_score: null, their_score: null, team_place: null, note: null, cancelled: false });
  tables.sport_fixtures.push(match(21, '2026-07-24', 'friendly', 'Example Girls School', 'Sample stadium'), match(22, '2026-07-30', 'zone', null, 'Lakeside grounds'));
  const booking = (n, state, what, place, starts, ends, people, more) => ({ id: uuid('trk', n), school_id, state, fixture_id: null, what, place, starts, ends, people, contact: null, note: null, bus_id: null, driver_id: null, reason: null, asked_by: null, created_at: made(n), ...more });
  tables.transport_bookings = [
    booking(1, 'booked', 'Grade 6 to the museum', 'Museum of the town', '2026-07-17T08:30:00', '2026-07-17T14:30:00', 12, { bus_id: buses[0].id, driver_id: person('David Mutua').id, contact: 'Mary Achieng, 0700 555 310' }),
    booking(2, 'asked', 'Netball, U15 girls: Friendly against Example Girls School', 'Sample stadium', '2026-07-24T08:30:00', '2026-07-24T13:00:00', 11, { fixture_id: uuid('sfx', 21), contact: 'Mary Achieng', note: 'We carry the balls and the kit', asked_by: person('Mary Achieng')?.auth_user_id || null }),
    booking(3, 'booked', 'Teachers to the county meeting', 'County hall', '2026-07-21T07:30:00', '2026-07-21T17:30:00', 3, { bus_id: buses[1].id }),
    booking(4, 'cancelled', 'Choir to the music festival', 'Sample hall', '2026-07-18T08:00:00', '2026-07-18T16:00:00', 12, { bus_id: buses[0].id, reason: 'The festival moved to August' }),
    booking(5, 'booked', 'Athletics to the sub-county games', 'Sample stadium', '2026-07-04T07:00:00', '2026-07-04T17:00:00', 10, { bus_id: buses[0].id, driver_id: person('David Mutua').id }),
  ];
  const asked = tables.transport_bookings[1];
  asked.what = `Netball, ${squad.name}${squad.gender === 'mixed' ? '' : ` ${squad.gender}`}: Friendly against Example Girls School`;

  const check = (who, ability) => { if (!access.can(who, ability)) refuse('You may not do this in Transport of this school'); };
  const canLink = () => school.departments.includes('finance');
  const busOf = (id) => buses.find((b) => b.id === id);
  const paidWith = (one) => {
    const found = one.bill_id && tables.supplier_invoices.find((b) => b.id === one.bill_id);
    return found ? { id: found.id, kind: 'bill', no: found.bill_no, ref: found.supplier_ref, who: tables.suppliers.find((s) => s.id === found.supplier_id).name, day: found.bill_date, total: found.total, is_void: found.status === 'void' } : null;
  };
  const noted = (id) => add([...tables.transport_fuel, ...tables.transport_work].filter((one) => one.bill_id === id), 'amount');
  const within = (rows, from, to) => rows.filter((one) => from <= one.day && one.day <= to);
  const usage = (id, from, to) => {
    const read = within([...tables.transport_fuel, ...tables.transport_work], from, to).filter((one) => one.bus_id === id && one.km !== null);
    if (!read.length) return { km: null, per_litre: null };
    const fills = within(tables.transport_fuel, from, to).filter((one) => one.bus_id === id && one.km !== null).sort((a, b) => a.km - b.km);
    const litres = add(fills.slice(1), 'litres');
    return { km: Math.max(...read.map((one) => one.km)) - Math.min(...read.map((one) => one.km)), per_litre: litres ? Math.round(((fills.at(-1).km - fills[0].km) / litres) * 10) / 10 : null };
  };
  const serviceOf = (bus) => {
    const last = [...tables.transport_fuel, ...tables.transport_work].filter((one) => one.bus_id === bus.id && one.km !== null).sort(late)[0];
    const service = tables.transport_work.filter((one) => one.bus_id === bus.id && one.kind === 'service').sort(late)[0];
    const next = { next_day: service?.next_day || null, next_km: service?.next_km || null };
    return {
      km: last?.km ?? null, km_day: last?.day || null, last_day: service?.day || null, last_km: service?.km ?? null, ...next,
      is_due: (!!next.next_day && next.next_day <= dayAfter(TODAY, 14)) || (!!next.next_km && last.km >= next.next_km - 500), is_over: (!!next.next_day && next.next_day < TODAY) || (!!next.next_km && last.km > next.next_km),
    };
  };
  const rowOf = (k, who) => {
    const bus = busOf(k.bus_id);
    const driver = tables.staff.find((s) => s.id === k.driver_id);
    const f = tables.sport_fixtures.find((one) => one.id === k.fixture_id);
    return {
      id: k.id, state: k.state, fixture_id: k.fixture_id, what: k.what, place: k.place, starts: k.starts.slice(0, 16), ends: k.ends.slice(0, 16), people: k.people, contact: k.contact, note: k.note, reason: k.reason, bus_id: k.bus_id, bus: bus?.name || null, plate: bus?.plate || null,
      driver_id: k.driver_id, driver: driver?.full_name || null, driver_phone: driver?.phone || null, asked_by: k.fixture_id ? 'Mary Achieng' : null, is_mine: !!k.asked_by && k.asked_by === who.id,
      match: f ? { day: f.day, starts: f.starts, is_off: f.cancelled, has_moved: f.day < k.starts.slice(0, 10) || f.day > k.ends.slice(0, 10) } : null,
    };
  };
  const inOrder = (rows) => [...rows].sort((a, b) => (a.starts < b.starts ? -1 : 1));
  const isSchoolDay = (day) => ![0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay()) && tables.school_terms.some((t) => t.starts_on <= day && day <= t.ends_on);
  const clock = (time) => { const [h, m] = time.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`; };
  const runsIn = (bus, starts, ends) => {
    const [{ arrive_at, leave_at }] = tables.transport_settings;
    const stops = stopsOf(bus.route_id);
    const n = ridersOf(bus);
    const all = [];
    for (let day = starts.slice(0, 10); day <= ends.slice(0, 10); day = dayAfter(day, 1)) {
      if (!isSchoolDay(day)) continue;
      const times = { morning: [stops.map((s) => s.morning).sort()[0], arrive_at, 'to school'], afternoon: [leave_at, stops.map((s) => s.afternoon).sort().at(-1), 'home'] };
      Object.entries(times).forEach(([half, [a, b, words]]) => { if (n[half] && `${day}T${a}` < ends && `${day}T${b}` > starts) all.push(`It takes ${n[half]} learner${n[half] === 1 ? '' : 's'} ${words} on ${inWords(day)}, ${clock(a)} to ${clock(b)}`); });
    }
    return all.length > 2 ? [`It has ${all.length} school runs in that time, with up to ${Math.max(n.morning, n.afternoon)} learners`] : all;
  };
  const booked = (key, id, own, starts, ends) => tables.transport_bookings.filter((k) => k[key] === id && k.id !== own && k.state === 'booked' && k.starts.slice(0, 16) < ends && k.ends.slice(0, 16) > starts);
  const until = (k) => `${inWords(k.ends.slice(0, 10))}, ${clock(k.ends.slice(11, 16))}`;

  const reports = {
    riders: (from, to) => {
      const rows = new Map();
      within(tables.transport_trips, from, to).filter((t) => t.state !== 'active').forEach((t) => tables.transport_trip_learners.filter((l) => l.trip_id === t.id).forEach((l) => {
        const s = tables.students.find((one) => one.id === l.student_id);
        if (!rows.has(s.id)) rows.set(s.id, { id: s.id, name: nameOf(s), adm_no: s.adm_no, level_id: s.level_id, stream: tables.streams.find((x) => x.id === s.stream_id)?.name || null, bus: busOf(t.bus_id).name, trips: 0, rode: 0, absent: 0, unmarked: 0 });
        const row = rows.get(s.id);
        row.trips += 1;
        row[['onBoard', 'dropped'].includes(l.state) ? 'rode' : l.state === 'absent' ? 'absent' : 'unmarked'] += 1;
      }));
      return [...rows.values()].sort((a, b) => (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1));
    },
    late: (from, to) => {
      const trips = within(tables.transport_trips, from, to).filter((t) => t.state !== 'active').map((t) => ({ ...t, late: lateOf(t), bus: busOf(t.bus_id).name }));
      const groups = [...new Set(trips.map((t) => `${t.bus_id} ${t.half}`))].map((key) => trips.filter((t) => `${t.bus_id} ${t.half}` === key));
      return {
        buses: groups.map((some) => ({ id: `${some[0].bus_id}${some[0].half}`, bus: some[0].bus, half: some[0].half, trips: some.length, timed: some.length, late: some.filter((t) => t.late >= 10).length, minutes: Math.round(add(some, 'late') / some.length), most: Math.max(...some.map((t) => t.late)) })).sort((a, b) => a.bus.localeCompare(b.bus) || b.half.localeCompare(a.half)),
        trips: trips.filter((t) => t.late >= 10).map(({ id, day, half, bus, late: minutes, started_at, ended_at }) => ({ id, day, half, bus, route: null, late: minutes, started_at, ended_at })),
      };
    },
    absences: (from, to) => within(tables.transport_absences, from, to < TODAY ? to : TODAY).map((a) => {
      const s = tables.students.find((one) => one.id === a.student_id);
      const way = tables.transport_ways.find((w) => w.student_id === s.id);
      return { id: s.id + a.day, student_id: s.id, name: nameOf(s), adm_no: s.adm_no, level_id: s.level_id, stream: tables.streams.find((x) => x.id === s.stream_id)?.name || null, day: a.day, morning: a.morning, afternoon: a.afternoon, bus: busOf(way?.bus_id)?.name || null, said: a.told_by ? 'parent' : 'office', reason: a.reason };
    }),
    costs: (from, to) => {
      const kinds = { service: 'work', repair: 'work', tyres: 'work', insurance: 'papers', inspection: 'papers', other: 'other' };
      const all = [...within(tables.transport_fuel, from, to).map((one) => ({ ...one, group: 'fuel' })), ...within(tables.transport_work, from, to).map((one) => ({ ...one, group: kinds[one.kind] }))];
      const sums = (rows) => ({ ...Object.fromEntries(['fuel', 'work', 'papers', 'other'].map((key) => [key, add(rows.filter((one) => one.group === key), 'amount')])), total: add(rows, 'amount') });
      return {
        buses: buses.filter((b) => b.is_active).map((b) => { const own = all.filter((one) => one.bus_id === b.id); const used = usage(b.id, from, to); const sum = sums(own); return { id: b.id, bus: b.name, plate: b.plate, ...sum, litres: add(own, 'litres'), in_books: add(own.filter(paidWith), 'amount'), ...used, per_km: used.km ? Math.round((sum.total / used.km) * 100) / 100 : null, trips: within(tables.transport_trips, from, to).filter((t) => t.bus_id === b.id).length }; }),
        months: [...new Set(all.map((one) => one.day.slice(0, 7)))].sort().map((month) => ({ id: month, ...sums(all.filter((one) => one.day.startsWith(month))) })),
      };
    },
    bills: (from, to) => {
      const all = [...within(tables.transport_fuel, from, to), ...within(tables.transport_work, from, to)];
      const loose = all.filter((one) => !one.bill_id);
      return { can_link: canLink(), without: { n: loose.length, amount: add(loose, 'amount') }, bills: [...new Set(all.map((one) => one.bill_id).filter(Boolean))].map((id) => ({ ...paidWith({ bill_id: id }), notes: all.filter((one) => one.bill_id === id).length, noted: noted(id) })) };
    },
  };

  return {
    get_transport_costs: ({ p_from, p_to }, who) => {
      check(who, 'transport.see');
      const line = ({ bill_id, voucher_id, created_at, school_id: of, ...one }) => { void [voucher_id, created_at, of]; return { ...one, paid_with: paidWith({ bill_id }), by: null }; };
      return {
        can_link: canLink(), buses: buses.map((b) => ({ id: b.id, name: b.name, plate: b.plate, is_active: b.is_active, ...serviceOf(b), insurance_until: b.insurance_until, inspection_until: b.inspection_until, per_litre: usage(b.id, dayAfter(TODAY, -183), TODAY).per_litre })),
        fuel: within(tables.transport_fuel, p_from, p_to).sort(late).map(line), work: within(tables.transport_work, p_from, p_to).sort(late).map(line),
      };
    },
    find_transport_bills: ({ p_text }, who) => {
      check(who, 'transport.edit');
      const words = p_text.toLowerCase().split(/\s+/).filter(Boolean);
      const all = tables.supplier_invoices.filter((b) => !['draft', 'void'].includes(b.status)).map((b) => ({ ...paidWith({ bill_id: b.id }), noted: noted(b.id), words: `${b.bill_no} ${b.supplier_ref} ${b.memo}`.toLowerCase() }));
      return (access.can(who, 'finance.see') ? all.filter((b) => words.every((word) => `${b.words} ${b.who.toLowerCase()}`.includes(word))) : all.filter((b) => [b.no, b.ref].some((no) => no.toLowerCase() === p_text.toLowerCase()))).slice(0, 8);
    },
    get_transport_bookings: ({ p_from, p_to }, who) => {
      check(who, 'transport.see');
      return {
        bookings: inOrder(tables.transport_bookings.filter((k) => (k.starts.slice(0, 10) <= p_to && k.ends.slice(0, 10) >= p_from) || (k.state === 'asked' && k.ends.slice(0, 10) >= TODAY))).map((k) => rowOf(k, who)),
        matches: school.departments.includes('sports') ? tables.sport_fixtures.filter((f) => f.is_away && !f.cancelled && f.day >= p_from && f.day >= TODAY && f.day <= p_to && !tables.transport_bookings.some((k) => k.fixture_id === f.id && ['asked', 'booked'].includes(k.state)))
          .map((f) => ({ id: f.id, what: `Netball, ${squad.name}${squad.gender === 'mixed' ? '' : ` ${squad.gender}`}: ${f.stage === 'zone' ? 'Zone games' : 'Match'}`, day: f.day, starts: f.starts, minutes: f.minutes, place: f.location, picked: 0 })) : null,
      };
    },
    get_transport_free: ({ p_id, p_starts, p_ends, p_people }, who) => {
      check(who, 'transport.edit');
      const list = buses.filter((b) => b.is_active).map((b) => ({
        id: b.id, name: b.name, plate: b.plate, seats: b.seats, driver_id: crewOf(b, 'driver')?.id || null,
        no: [...booked('bus_id', b.id, p_id, p_starts, p_ends).map((k) => `It is away for “${k.what}” until ${until(k)}`), ...(p_people > b.seats ? [`It has ${b.seats} seats`] : [])],
        mind: [...runsIn(b, p_starts, p_ends), ...[['insurance', b.insurance_until], ['inspection', b.inspection_until]].filter(([, day]) => day && day < p_ends.slice(0, 10)).map(([kind, day]) => `Its ${kind} ends on ${inWords(day)} ${day.slice(0, 4)}`)],
      }));
      return {
        buses: list.sort((a, b) => !!a.no.length - !!b.no.length || !!a.mind.length - !!b.mind.length || a.seats - b.seats),
        drivers: tables.transport_crew.filter((c) => c.job === 'driver').map((c) => ({ id: c.staff_id, name: tables.staff.find((s) => s.id === c.staff_id).full_name, bus_id: c.bus_id, no: booked('driver_id', c.staff_id, p_id, p_starts, p_ends).map((k) => `Drives for “${k.what}” until ${until(k)}`) })),
      };
    },
    get_transport_fixture: ({ p_fixture_id }, who) => {
      const f = tables.sport_fixtures.find((one) => one.id === p_fixture_id);
      if (!f || !school.departments.includes('transport')) return null;
      return { may_ask: f.is_away && !f.cancelled && f.day >= TODAY && access.can(who, 'sports.edit'), bookings: inOrder(tables.transport_bookings.filter((k) => k.fixture_id === f.id && k.state !== 'cancelled')).map((k) => rowOf(k, who)) };
    },
    get_transport_vehicle_figures: (args, who) => {
      check(who, 'transport.see');
      const waits = tables.transport_bookings.filter((k) => k.state === 'asked' && k.ends.slice(0, 10) >= TODAY);
      return {
        services: buses.filter((b) => b.is_active).map((b) => ({ bus: b.name, bus_id: b.id, ...serviceOf(b) })).filter((one) => one.is_due).map(({ bus, bus_id, next_day, next_km, km, is_over }) => ({ bus, bus_id, next_day, next_km, km, is_over })).sort((a, b) => b.is_over - a.is_over),
        asked: inOrder(waits).map(({ id, what, starts, ends }) => ({ id, what, starts: starts.slice(0, 16), ends: ends.slice(0, 16) })), stale: [],
        next: inOrder(tables.transport_bookings.filter((k) => k.state === 'booked' && k.ends.slice(0, 10) >= TODAY && k.starts.slice(0, 10) < dayAfter(TODAY, 8))).map((k) => rowOf(k, who)),
      };
    },
    get_transport_report: ({ p_kind, p_from, p_to }, who) => { check(who, 'transport.see'); return (reports[p_kind] || (() => refuse('Choose the report again', 'P0001')))(p_from, p_to); },
  };
}
