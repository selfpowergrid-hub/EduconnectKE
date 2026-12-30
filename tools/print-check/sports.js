// Sports in the made-up school, and what the database works out from it: as in
// supabase/migrations/20270101100000_sports_squads.sql, 20270102100000_sports_talent.sql,
// 20270103100000_sports_training.sql, 20270104100000_sports_competitions.sql,
// 20270105100000_sports_development.sql and 20270107100000_sports_kit.sql.
// Only the functions that read are here, for the printouts. Changing something is tried on a
// real database, and so is how the talent list and the averages are worked out: here they are
// written out by hand.

import { uuid } from './school.js';

const refuse = (message, code = '42501') => { throw Object.assign(new Error(message), { code }); };
const nameOf = (student) => [student.first_name, student.last_name].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
const genderOf = (text) => ({ M: 'M', B: 'M', F: 'F', G: 'F' })[(text || '').trim().charAt(0).toUpperCase()] || null;
const byText = (a, b) => (a.toLowerCase() < b.toLowerCase() ? -1 : a.toLowerCase() > b.toLowerCase() ? 1 : 0);
const byNameAndNumber = (a, b) => byText(a.name, b.name) || byText(a.adm_no, b.adm_no);

const SPORTS = ['Athletics', 'Football', 'Netball'];
const SQUADS = [
  // sport, name, for whom, born on or after, coaches (the main one first), members: [admission number, position]
  ['Netball', 'Under 17', 'girls', '2009-03-01', ['Mary Achieng', 'Esther Chebet'], [['1001', 'Goal shooter'], ['1003', 'Centre'], ['1005', 'Goal keeper'], ['1007', null], ['1009', 'Wing defence'], ['1011', null], ['1013', null], ['1015', 'Goal attack']]],
  ['Football', 'First team', 'boys', null, ['Peter Kiplagat'], [['1002', 'Striker'], ['1004', 'Goalkeeper'], ['1006', null], ['1008', null], ['1010', null]]],
  ['Athletics', 'Sprinters', 'mixed', null, [], [['1001', '100 m and 200 m'], ['1002', '400 m'], ['1016', null]]],
];
// What a parent said no to for 2026, by admission number. Whoever is not here has no form.
const SIGNED = { 1001: [], 1002: [], 1003: [], 1004: [], 1005: ['may_travel'], 1007: ['may_play', 'may_travel'], 1009: ['may_photo'], 1015: [] };

const TESTS = [
  // name, measures, unit, best, lowest, highest, the sports that it matters to
  ['30 m sprint', 'speed', 's', 'less', 3, 15, ['Athletics', 'Football']],
  ['Standing long jump', 'power', 'cm', 'more', 30, 350, ['Athletics', 'Netball']],
  ['Shuttle run (4 × 10 m)', 'agility', 's', 'less', 7, 30, ['Football', 'Netball']],
  ['600 m run', 'endurance', 'min', 'less', 60, 900, ['Athletics', 'Football']],
  ['Height', 'body', 'cm', null, 80, 230, []],
];
// One testing day of Form 3 and Grade 10, and which of the tests they did.
const DAY = { name: 'Form 3 and Grade 10, Term 1', day: '2026-02-12', level_ids: ['f3', 'g10'], tests: [0, 1, 3, 4] };
// The figure of the learner at place i of the school list in a test. Null: not typed.
const figureOf = (test, i, girl) => {
  if (test === 0) return i === 5 ? null : (48 - (girl ? 0 : 4) + (i % 5) * 2) / 10;
  if (test === 1) return (girl ? 150 : 180) + ((i * 7) % 50);
  if (test === 3) return (girl ? 128 : 112) + ((i * 5) % 40);
  return 150 + ((i * 3) % 30);
};
// The talent list: admission number, then each sport with where the learner stands in it
// [sport, stands, what was decided, on, note], then why they are on the list.
const TALENT = [
  ['1001', [['Athletics', 'squad'], ['Netball', 'squad']], [{ kind: 'best', test: 0, place: 1, of: 8, age: 16, sex: 'F' }]],
  ['1014', [['Athletics', 'new'], ['Football', 'new']], [{ kind: 'best', test: 0, place: 1, of: 9, age: 16, sex: 'M' }, { kind: 'best', test: 3, place: 2, of: 9, age: 16, sex: 'M' }]],
  ['1017', [['Netball', 'new']], [{ kind: 'nomination', sport: 'Netball', said: 'Very quick over the first few steps.', by: 'Mary Achieng', on: '2026-06-24' }]],
  ['1019', [['Athletics', 'trial', 'trial', '2026-03-02', null]], [{ kind: 'improved', test: 3, from: 151, to: 136, since: '2025-10-07', day: '2026-02-12', place: 1, of: 8, age: 15, sex: 'F' }]],
  ['1020', [[null, 'watch', 'watch', '2026-02-20', 'Give it a term']], [{ kind: 'watched', since: '2026-02-20' }, { kind: 'nomination', sport: null, said: 'Won the house cross-country.', by: 'Peter Kiplagat', on: '2026-03-04' }]],
];
const FIRST_OF = ['new', 'trial', 'watch', 'squad', 'not_now'];

// Training. The made-up today is Wednesday 15 July 2026. Each squad trains on the same days
// every week: venue name, days of the week (1 is Monday), starting time and minutes.
const VENUES = [['Main field', 2], ['Netball court', 1], ['Track', 1]];
const WEEKS = [
  ['Netball court', [1, 3], '16:00', 90],
  ['Main field', [2, 4], '16:00', 90],
  ['Track', [1, 3, 5], '06:30', 60],
];
const FIRST_WEEK = '2026-06-08';
const LAST_DAY = '2026-07-19';
const TODAY = '2026-07-15';
const after = (day, n) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
// Who is not fit: admission number, from, last day out, earliest day back, what they must not do,
// what the trouble is, the sport and what was noted.
const UNFIT = [
  ['1011', '2026-07-08', '2026-07-22', null, 'No running or jumping. Light work for the arms only.', 'injury', 'Netball', 'Twisted the left ankle in a match.'],
  ['1002', '2026-07-06', null, '2026-07-27', 'No sport until a health worker has seen them. No matches or contact training until cleared.', 'head', 'Football', 'Knocked heads going for a high ball. Sent to the clinic.'],
  ['1016', '2026-05-04', '2026-05-11', null, 'No training.', 'illness', null, 'A chest infection.'],
];

// Matches and meets around the made-up today. A team: [admission number, reserve, position, played,
// scored]. Entries of a meet: [event, admission number, result, place].
const EVENTS = [
  // sport, name, measured, best, smallest and largest result
  ['Athletics', '100 m', 'time', 'less', 9, 40], ['Athletics', '200 m', 'time', 'less', 19, 90],
  ['Athletics', 'Long jump', 'distance', 'more', 1, 9.5], ['Athletics', 'Shot put', 'distance', 'more', 1, 25],
];
const FIXTURES = [
  { squad: 'Netball', stage: 'county', opponent: 'Example Girls School', day: '2026-06-20', starts: '10:00', minutes: 90, away: true, location: 'Sample stadium', our: 24, their: 18, team_place: 2,
    team: [['1001', false, 'Goal shooter', true, 16], ['1003', false, 'Centre', true, 0], ['1005', false, 'Goal keeper', true, null], ['1009', false, 'Wing defence', true, 8], ['1015', true, null, false, null]] },
  { squad: 'Athletics', stage: 'sub_county', day: '2026-07-04', starts: '09:00', minutes: 360, away: true, location: 'Sample stadium',
    entries: [['100 m', '1001', 13.2, 1], ['100 m', '1002', 11.9, 2], ['200 m', '1001', 27.4, 2], ['Long jump', '1016', 4.52, 3]] },
  // To come: one of its team is not fit that day.
  { squad: 'Netball', stage: 'league', opponent: 'Example Academy', day: '2026-07-18', starts: '10:00', minutes: 90, venue: 'Netball court',
    team: [['1003', false, 'Centre'], ['1005', false, 'Goal keeper'], ['1015', false, 'Goal attack'], ['1009', true, 'Wing defence'], ['1011', false, null]] },
];
// School records from before: event, for, result, held by, year.
const TYPED = [['Long jump', 'F', 4.6, 'Grace Sample', 2019], ['100 m', 'M', 11.5, 'Daniel Sample', 2018]];
// The goals of athletes: admission number, sport, term of 2026, an event, a test (its place in the
// list) or words, the result to reach, and what the coach said of words.
const GOALS = [
  ['1001', 'Athletics', 2, '100 m', 13.5, null], ['1001', 'Athletics', 2, 'Long jump', 4.9, null], ['1001', 'Netball', 2, 'Come to every training, on time', null, 'met'],
  ['1001', 'Athletics', 3, 'Long jump', 5, null], ['1002', 'Athletics', 2, 0, 1, null], ['1003', 'Netball', 2, 'Pass with both hands', null, 'partly'], ['1003', 'Netball', 3, 'Play a whole match at centre', null, null],
];
const WORDS = [
  ['1001', 'Netball', 'A strong term. Reads the game well and helps the younger players.\nNext: more care with the pass under pressure.', 'Mary Achieng'],
  ['1001', 'Athletics', 'The start is now the best part of the race.', 'Peter Kiplagat'], ['1003', 'Netball', 'Quick & fair. Talks more on the court.', 'Mary Achieng'],
];
const SCHOLARSHIPS = [
  ['1001', 'Athletics', 'The school', '2026-01-05', '2026-11-20', 'An average of 50% or more'], ['1002', null, 'Sample Sports Club', '2026-01-05', '2026-08-31', null], ['1003', 'Netball', 'The school', '2025-01-06', '2025-11-28', null],
];
const PORTFOLIOS = [['1003', 'Example University, sports office', 'A parent', '2026-07-06', 'Leads by example in training and in class.\nWe recommend her without hesitation.', true, false], ['1001', 'Sample Sports Club', 'A parent', '2026-06-01', null, false, true]];
// The average now, and the one before.
const AVERAGES = { 1001: [61, 66], 1002: [48, 47], 1003: [72, 72], 1004: [55, null], 1005: [58, 64] };
// Kit: sport (null: every sport), name, price of a new one, where it is kept, how many in all.
const KIT = [['Netball', 'Match jersey, blue', 1500, 'Games store', 14], ['Football', 'Match boots', 3200, 'Games store', 8], ['Football', 'Football', 2400, 'Games store', 10], [null, 'Training bib', null, 'Box 3', 30]];
// Who has or had it: kind of kit, admission number or member of staff, squad, how many, number, given on,
// back by, note. Then, when it was lost or came back broken: on, how, how it stands, amount, on, why.
const LOANS = [
  [0, '1001', 0, 1, '7', '2026-05-11', '2026-07-31'], [0, '1003', 0, 1, '4', '2026-05-11', '2026-07-31'], [0, '1005', 0, 1, '1', '2026-05-11', '2026-07-10'], [0, '1015', 0, 1, '12', '2026-05-11', '2026-07-31', 'Sleeve mended'],
  [1, '1002', 1, 1, null, '2026-05-12', null], [2, 'Peter Kiplagat', null, 6, null, '2026-05-04', null, 'For training'], [3, '1016', null, 1, null, '2026-06-02', '2026-07-10'],
  [0, '1009', 0, 1, '9', '2026-05-11', null, null, '2026-07-06', 'lost', 'to_charge', 1500, '2026-07-07', 'Left on the bus'], [2, '1004', null, 2, null, '2026-05-18', null, null, '2026-06-29', 'lost', 'charged', 4800, '2026-07-02', 'Lost at the river'],
  [1, '1006', 1, 1, null, '2026-05-12', null, null, '2026-07-01', 'worn_out', 'excused', null, '2026-07-02', 'Torn in a match'], [0, '1011', 0, 1, '10', '2026-05-11', null, null, '2026-07-13', 'lost', 'open', null, null, null],
];
// What a sport costs in Term 2 of 2026, and what was decided: admission number, or why they do not pay.
const FEES = { Netball: 800, Football: 600 };
const FEE_CHARGES = [['Netball', '1003', null], ['Netball', '1005', null], ['Netball', '1001', 'Sports scholarship'], ['Football', '1002', null]];
const STAGES = { friendly: 'Friendly', league: 'League match', sports_day: 'Sports day', tournament: 'Tournament', zone: 'Zone games', sub_county: 'Sub-county games', county: 'County games', regional: 'Regional games', national: 'National games' };
const yearOf = (day) => Number(day.slice(0, 4)) + (day.slice(5, 7) === '12' ? 1 : 0);
const dayWords = (day, withYear) => new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: withYear ? 'numeric' : undefined, timeZone: 'UTC' });

export function createSports(tables, access) {
  const [school] = tables.school_registrations;
  const school_id = school.id;
  const learner = (adm) => tables.students.find((s) => s.adm_no === adm);
  tables.sports = SPORTS.map((name, i) => ({ id: uuid('spo', i + 1), school_id, name, is_active: true, results_by: name === 'Athletics' ? 'events' : 'match' }));
  tables.sport_squads = SQUADS.map(([sport, name, gender, born_from], i) => ({ id: uuid('sqd', i + 1), school_id, sport_id: tables.sports.find((s) => s.name === sport).id, name, gender, born_from, is_active: true }));
  tables.sport_squad_coaches = SQUADS.flatMap(([, , , , coaches], i) => coaches.map((coach, n) => ({ school_id, squad_id: tables.sport_squads[i].id, staff_id: tables.staff.find((s) => s.full_name === coach).id, is_main: n === 0 })));
  tables.sport_squad_members = SQUADS.flatMap(([, , , , , members], i) => members.map(([adm, position], n) => ({ id: uuid('spm', i * 20 + n + 1), school_id, squad_id: tables.sport_squads[i].id, student_id: learner(adm).id, position, joined_on: '2026-02-02', left_on: null })));
  tables.sport_consents = Object.entries(SIGNED).map(([adm, no]) => ({ school_id, student_id: learner(adm).id, year: 2026, may_play: !no.includes('may_play'), may_travel: !no.includes('may_travel'), may_photo: !no.includes('may_photo'), given_by: 'A parent', given_on: '2026-01-15', note: null }));
  tables.sport_settings = [{ school_id, consent_words: null, for_parents: true }];
  tables.sport_tests = TESTS.map(([name, measures, unit, best, lowest, highest], i) => ({ id: uuid('spt', i + 1), school_id, name, measures, unit, best, lowest, highest, is_active: true }));
  tables.sport_test_links = TESTS.flatMap(([, , , , , , sports], i) => sports.map((sport) => ({ school_id, test_id: tables.sport_tests[i].id, sport_id: tables.sports.find((s) => s.name === sport).id })));
  tables.sport_testing_days = [{ id: uuid('std', 1), school_id, name: DAY.name, day: DAY.day, level_ids: DAY.level_ids, test_ids: DAY.tests.map((i) => tables.sport_tests[i].id) }];
  // Everyone of those classes did the tests, but the learner 1018, who was away.
  tables.sport_results = tables.students.flatMap((s, i) => (DAY.level_ids.includes(s.level_id) && s.adm_no !== '1018' ? DAY.tests.flatMap((t) => {
    const value = figureOf(t, i, genderOf(s.gender) === 'F');
    return value === null ? [] : [{ school_id, day_id: tables.sport_testing_days[0].id, student_id: s.id, test_id: tables.sport_tests[t].id, value }];
  }) : []));
  tables.sport_nominations = [];
  tables.sport_decisions = [];
  tables.sport_venues = VENUES.map(([name, holds], i) => ({ id: uuid('spv', i + 1), school_id, name, holds, is_active: true }));
  tables.sport_sessions = WEEKS.flatMap(([venue, days, starts, minutes], i) => Array.from({ length: 42 }, (_, n) => after(FIRST_WEEK, n))
    .filter((day) => day <= LAST_DAY && days.includes(new Date(`${day}T12:00:00Z`).getUTCDay()))
    .map((day, n) => ({ id: uuid('sps', i * 100 + n + 1), school_id, squad_id: tables.sport_squads[i].id, day, starts, minutes, venue_id: tables.sport_venues.find((v) => v.name === venue).id, effort: n % 3 === 0 ? 'hard' : 'moderate', note: null, cancelled: false })));
  const records = UNFIT.map(([adm, from_day, until_day, earliest_back, restriction, kind, sport, note], i) => ({
    id: uuid('spu', i + 1), student_id: learner(adm).id, from_day, until_day, earliest_back, restriction, kind, sport, note,
  }));
  // Registers were taken for every session before today. Who was not fit was excused.
  tables.sport_attendance = tables.sport_squads.flatMap((squad, i) => tables.sport_sessions.filter((s) => s.squad_id === squad.id && s.day < TODAY).flatMap((session, n) => SQUADS[i][5].map(([adm], m) => {
    const student_id = learner(adm).id;
    const out = records.some((r) => r.student_id === student_id && r.from_day <= session.day && (!r.until_day || r.until_day >= session.day));
    const status = out ? 'excused' : (n + m * 3) % 11 === 0 ? 'absent' : (n + m) % 7 === 0 ? 'late' : m === 2 && n % 5 === 0 ? 'excused' : 'present';
    return { school_id, session_id: session.id, student_id, status };
  })));

  tables.sport_events = EVENTS.map(([sport, name, measured, best, lowest, highest], i) => ({ id: uuid('spe', i + 1), school_id, sport_id: tables.sports.find((p) => p.name === sport).id, name, measured, best, lowest, highest, sort_order: i, is_active: true }));
  tables.sport_fixtures = FIXTURES.map((f, i) => {
    const squad = tables.sport_squads.find((q) => tables.sports.find((p) => p.id === q.sport_id).name === f.squad);
    return {
      id: uuid('sfx', i + 1), school_id, sport_id: squad.sport_id, squad_id: squad.id, results_by: tables.sports.find((p) => p.id === squad.sport_id).results_by,
      stage: f.stage, name: null, opponent: f.opponent || null, day: f.day, starts: f.starts, minutes: f.minutes, is_away: !!f.away,
      venue_id: tables.sport_venues.find((v) => v.name === f.venue)?.id || null, location: f.location || null, born_from: squad.born_from || null,
      term: Math.floor((Number(f.day.slice(5, 7)) - 1) / 4) + 1, our_score: f.our ?? null, their_score: f.their ?? null, team_place: f.team_place ?? null, note: null, cancelled: false,
    };
  });
  tables.sport_entries = FIXTURES.flatMap((f, i) => (f.team || f.entries).map((row, n) => {
    const [event, adm, value, place] = f.entries ? row : [];
    const [num, is_reserve = false, position = null, played = null, scored = null] = f.entries ? [adm] : row;
    return { id: uuid('spn', i * 30 + n + 1), school_id, fixture_id: tables.sport_fixtures[i].id, student_id: learner(num).id, event_id: event ? tables.sport_events.find((v) => v.name === event).id : null, is_reserve, position, played, scored, value: value ?? null, place: place ?? null, outcome: null };
  }));
  tables.sport_records = TYPED.map(([event, sex, value, holder, year], i) => ({ id: uuid('spr', i + 1), school_id, event_id: tables.sport_events.find((v) => v.name === event).id, sex, value, holder, year, note: null }));

  const check = (person) => { if (!access.can(person, 'sports.own')) refuse('You may not do this in Sports of this school'); };
  const coachedBy = (person) => {
    const me = tables.staff.find((s) => s.auth_user_id && s.auth_user_id === person?.id);
    return new Set(tables.sport_squad_coaches.filter((c) => c.staff_id === me?.id).map((c) => c.squad_id));
  };
  const seen = (person) => {
    const mine = coachedBy(person);
    return tables.sport_squads.filter((q) => access.can(person, 'sports.see') || mine.has(q.id));
  };
  const sportOf = (squad) => tables.sports.find((s) => s.id === squad.sport_id).name;
  const squadOrder = (a, b) => byText(sportOf(a), sportOf(b)) || byText(a.name, b.name);
  const coachesOf = (squad) => tables.sport_squad_coaches.filter((c) => c.squad_id === squad.id)
    .map((c) => ({ staff_id: c.staff_id, name: tables.staff.find((s) => s.id === c.staff_id).full_name, is_main: c.is_main }))
    .sort((a, b) => b.is_main - a.is_main || byText(a.name, b.name));
  const streamName = (student) => tables.streams.find((t) => t.id === student.stream_id)?.name || null;
  // Those who are in a squad now, and still at the school.
  const inSquad = (squad) => tables.sport_squad_members.filter((m) => m.squad_id === squad.id && !m.left_on)
    .map((m) => ({ m, s: tables.students.find((one) => one.id === m.student_id) })).filter(({ s }) => (s.status || 'Active') === 'Active');
  // signer: with the name of who signed, which only who records consent gets.
  const consentOf = (student_id, year, signer) => {
    const c = tables.sport_consents.find((one) => one.student_id === student_id && one.year === year);
    return c ? { year: c.year, may_play: c.may_play, may_travel: c.may_travel, may_photo: c.may_photo, given_by: signer ? c.given_by : null, given_on: c.given_on, note: c.note } : null;
  };
  const guardianOf = (student) => tables.student_guardians.filter((g) => g.student_id === student.id)
    .sort((a, b) => !!b.is_primary - !!a.is_primary || byText(a.full_name, b.full_name))[0]?.full_name || student.parent_name || null;

  // For those who see all of Sports.
  const see = (person) => { if (!access.can(person, 'sports.see')) refuse('You may not do this in Sports of this school'); };
  const testRow = ({ id, name, measures, unit, best, lowest, highest }) => ({ id, name, measures, unit, best, lowest, highest });
  const rule = () => ({ percent: 10, places: 3, least: 8 });
  const listed = () => TALENT.map(([adm, slots, reasons]) => {
    const s = learner(adm);
    return {
      student_id: s.id, name: nameOf(s), adm_no: s.adm_no, gender: genderOf(s.gender), level_id: s.level_id, stream: streamName(s), date_of_birth: s.date_of_birth,
      status: FIRST_OF.find((status) => slots.some((slot) => slot[1] === status)),
      slots: slots.map(([sport, status, decision = null, decided_on = null, note = null]) => ({
        sport_id: tables.sports.find((p) => p.name === sport)?.id || null, sport, status, decision, decided_on, note,
      })),
      // A reason from a test names it, with the best figure that the learner has in it.
      reasons: reasons.map((reason) => {
        if (reason.test === undefined) return reason;
        const test = tables.sport_tests[reason.test];
        return { ...reason, test_id: test.id, test: test.name, unit: test.unit, value: tables.sport_results.find((r) => r.student_id === s.id && r.test_id === test.id)?.value };
      }),
    };
  }).sort(byNameAndNumber);

  // Who sees all of Sports gets every record; a coach gets those of their squads.
  const squadsNow = (student_id, squads) => tables.sport_squad_members.filter((m) => m.student_id === student_id && !m.left_on && squads.some((q) => q.id === m.squad_id))
    .map((m) => ({ m, q: tables.sport_squads.find((q) => q.id === m.squad_id) }))
    .sort((a, b) => squadOrder(a.q, b.q))
    .map(({ m, q }) => ({ id: q.id, member_id: m.id, sport_id: q.sport_id, sport: sportOf(q), name: q.name, gender: q.gender, position: m.position, joined_on: m.joined_on }));
  const mineIds = (person) => new Set(tables.sport_squad_members.filter((m) => !m.left_on && coachedBy(person).has(m.squad_id)).map((m) => m.student_id));
  const isLater = (r, day) => !r.until_day || r.until_day >= day;
  const notFit = (past, person) => records.filter((r) => (access.can(person, 'sports.see') || mineIds(person).has(r.student_id)) && (past ? !isLater(r, TODAY) : isLater(r, TODAY))).map((r) => {
    const s = tables.students.find((one) => one.id === r.student_id);
    const health = access.can(person, 'sports.health');
    return {
      id: r.id, student_id: r.student_id, from_day: r.from_day, until_day: r.until_day, earliest_back: r.earliest_back, last_day: r.until_day, restriction: r.restriction,
      cleared_on: null, cleared_name: null, recorded_on: r.from_day, recorded_by: 'Mary Achieng', may_withdraw: health,
      health: health ? { kind: r.kind, sport: r.sport, notes: [{ note: r.note, on: r.from_day, by: 'Mary Achieng' }] } : null,
      adm_no: s.adm_no, name: nameOf(s), level_id: s.level_id, stream: streamName(s), squads: squadsNow(r.student_id, seen(person).filter((q) => q.is_active)),
      may_record: access.can(person, 'sports.see') || mineIds(person).has(r.student_id),
    };
  }).sort((a, b) => (past ? byText(b.from_day, a.from_day) : 0) || byText(a.name, b.name) || byText(a.from_day, b.from_day));
  const sessionRow = (s, person) => {
    const q = tables.sport_squads.find((one) => one.id === s.squad_id);
    const marks = tables.sport_attendance.filter((a) => a.session_id === s.id);
    return {
      id: s.id, squad_id: q.id, sport: sportOf(q), name: q.name, gender: q.gender, day: s.day, starts: s.starts, minutes: s.minutes, venue_id: s.venue_id,
      venue: tables.sport_venues.find((v) => v.id === s.venue_id)?.name || null, effort: s.effort, note: s.note, in_run: true, cancelled: s.cancelled,
      may_work: access.can(person, 'sports.edit') || coachedBy(person).has(q.id),
      members: inSquad(q).length, marked: marks.length, there: marks.filter((a) => a.status === 'present' || a.status === 'late').length,
    };
  };
  const sessionOrder = (a, b) => byText(a.day, b.day) || byText(a.starts, b.starts) || byText(a.sport, b.sport) || byText(a.name, b.name);

  // Matches and meets, as the database words them.
  const titleOf = (f) => `${f.name || STAGES[f.stage]}${f.opponent ? ` against ${f.opponent}` : ''}`;
  const squadWords = (q) => (q ? `${sportOf(q)}, ${q.name}${q.gender === 'mixed' ? '' : ` ${q.gender}`}` : null);
  const hasResults = (f) => f.our_score !== null || f.team_place !== null || tables.sport_entries.some((e) => e.fixture_id === f.id && [e.value, e.place, e.outcome, e.scored, e.played].some((v) => v !== null));
  const mayWorkOn = (f, person) => access.can(person, 'sports.edit') || coachedBy(person).has(f.squad_id);
  const fixtureRow = (f, person) => {
    const sport = tables.sports.find((p) => p.id === f.sport_id);
    const q = tables.sport_squads.find((one) => one.id === f.squad_id);
    return {
      id: f.id, sport_id: f.sport_id, sport: sport.name, squad_id: f.squad_id, squad: squadWords(q), results_by: f.results_by, stage: f.stage, name: f.name, opponent: f.opponent,
      title: titleOf(f), day: f.day, starts: f.starts, minutes: f.minutes, is_away: f.is_away, venue_id: f.venue_id, venue: tables.sport_venues.find((v) => v.id === f.venue_id)?.name || null,
      location: f.location, born_from: f.born_from, term: f.term, our_score: f.our_score, their_score: f.their_score, team_place: f.team_place, note: f.note,
      cancelled: f.cancelled, may_work: mayWorkOn(f, person), picked: new Set(tables.sport_entries.filter((e) => e.fixture_id === f.id).map((e) => e.student_id)).size, results: hasResults(f),
    };
  };
  const seenFixtures = (person) => {
    const squads = new Set(seen(person).map((q) => q.id));
    return tables.sport_fixtures.filter((f) => access.can(person, 'sports.see') || squads.has(f.squad_id));
  };
  const reasonsFor = (f, s) => {
    const why = [];
    const out = records.filter((r) => r.student_id === s.id && r.from_day <= f.day && (!r.until_day || f.day <= r.until_day));
    if (out.some((r) => !r.until_day)) why.push('Not fit, until cleared');
    else if (out.length) why.push(`Not fit until ${dayWords(out.map((r) => r.until_day).sort().at(-1))}`);
    if (f.born_from && !s.date_of_birth) why.push('No date of birth');
    else if (s.date_of_birth && f.born_from && s.date_of_birth < f.born_from) why.push(`Born before ${dayWords(f.born_from, true)}`);
    const consent = consentOf(s.id, yearOf(f.day));
    if (!consent) why.push(`No consent form for ${yearOf(f.day)}`);
    else if (!consent.may_play) why.push('Parent said no to playing');
    else if (f.is_away && !consent.may_travel) why.push('No consent to travel');
    return why;
  };
  const athleteOf = (s) => ({ student_id: s.id, adm_no: s.adm_no, name: nameOf(s), gender: genderOf(s.gender), level_id: s.level_id, stream: streamName(s), date_of_birth: s.date_of_birth });
  const studentBy = (id) => tables.students.find((s) => s.id === id);
  const eventBy = (id) => tables.sport_events.find((v) => v.id === id);
  const counted = () => tables.sport_entries.filter((e) => e.event_id && e.value !== null && !e.outcome).map((e) => ({ ...e, day: tables.sport_fixtures.find((f) => f.id === e.fixture_id).day }));
  const medals = () => tables.sport_entries.flatMap((e) => {
    const f = tables.sport_fixtures.find((one) => one.id === e.fixture_id);
    const place = f.results_by === 'events' ? e.place : (e.played ?? !e.is_reserve) ? f.team_place : null;
    return !['friendly', 'league'].includes(f.stage) && place && place <= 3 ? [{ student_id: e.student_id, sport_id: f.sport_id, day: f.day, title: titleOf(f), event_id: e.event_id, place }] : [];
  });
  const better = (event, a, b) => (event.best === 'less' ? a < b : a > b);

  // Goals, the words of coaches, scholarships and portfolios.
  const sportBy = (name) => tables.sports.find((p) => p.name === name);
  tables.sport_goals = GOALS.map(([adm, sport, term, what, target, outcome], i) => {
    const event = tables.sport_events.find((v) => v.name === what);
    const test = typeof what === 'number' ? tables.sport_tests[what] : null;
    return { id: uuid('spg', i + 1), school_id, student_id: learner(adm).id, sport_id: sportBy(sport).id, year: 2026, term, event_id: event?.id || null, test_id: test?.id || null, words: event || test ? null : what, target, outcome };
  });
  tables.sport_reviews = WORDS.map(([adm, sport, words, by], i) => ({ id: uuid('spw', i + 1), school_id, student_id: learner(adm).id, sport_id: sportBy(sport).id, year: 2026, term: 2, words, by }));
  tables.sport_scholarships = SCHOLARSHIPS.map(([adm, sport, given_by, from_day, until_day, note], i) => ({ id: uuid('spc', i + 1), school_id, student_id: learner(adm).id, sport_id: sport && sportBy(sport).id, given_by, from_day, until_day, note }));
  tables.sport_portfolios = PORTFOLIOS.map(([adm, for_whom, agreed_by, agreed_on, words, with_average, withdrawn], i) => ({ id: uuid('spf', i + 1), school_id, student_id: learner(adm).id, for_whom, agreed_by, agreed_on, words, with_average, withdrawn }));
  const termOf = (day) => ([12, 1, 2, 3, 4].includes(Number(day.slice(5, 7))) ? 1 : Number(day.slice(5, 7)) <= 8 ? 2 : 3);
  const averageOf = (s) => {
    const [value, before] = AVERAGES[s.adm_no] || [];
    if (value === undefined) return null;
    const one = (v, term) => ({ value: v, term, year: 2026, exam: null });
    return { ...one(value, 'Term 2'), subjects: 7, before: before === null ? null : one(before, 'Term 1'), change: before === null ? null : value - before };
  };
  const attended = (s, isIn) => {
    const marks = tables.sport_attendance.filter((a) => a.student_id === s.id && isIn(tables.sport_sessions.find((one) => one.id === a.session_id).day));
    return Object.fromEntries(['present', 'late', 'absent', 'excused'].map((status) => [status, marks.filter((a) => a.status === status).length]));
  };
  const bestOf = (event, rows) => rows.reduce((best, r) => (!best || better(event, r.value, best.value) ? r : best), null);
  const inWords = (value, measured) => (measured === 'distance' ? `${value.toFixed(2)} m` : `${value} s`);
  const goalRow = (g) => {
    const event = eventBy(g.event_id);
    const test = tables.sport_tests.find((t) => t.id === g.test_id);
    const isIn = (day) => yearOf(day) === g.year && termOf(day) === g.term;
    const isBefore = (day) => yearOf(day) * 3 + termOf(day) < g.year * 3 + g.term;
    const all = event ? counted().filter((e) => e.student_id === g.student_id && e.event_id === event.id)
      : test ? tables.sport_results.filter((r) => r.student_id === g.student_id && r.test_id === test.id).map((r) => ({ value: r.value, day: tables.sport_testing_days.find((d) => d.id === r.day_id).day })) : [];
    const now = bestOf(event || test, all.filter((r) => isIn(r.day)));
    const end = (event || test)?.best === 'less' ? ' or less' : ' or more';
    return {
      id: g.id, sport_id: g.sport_id, sport: tables.sports.find((p) => p.id === g.sport_id).name, year: g.year, term: g.term, words: g.words, event_id: g.event_id, test_id: g.test_id, target: g.target, outcome: g.outcome,
      title: g.words || (event ? `${event.name}${event.measured === 'time' ? ' in ' : ', '}${inWords(g.target, event.measured)}` : `${test.name}, ${g.target} ${test.unit}`) + end,
      measured: event?.measured || null, unit: test?.unit || null, best: (event || test)?.best || null,
      before: bestOf(event || test, all.filter((r) => isBefore(r.day)))?.value ?? null, now: now?.value ?? null, now_on: now?.day ?? null,
      reached: g.words ? g.outcome === 'met' : !!now && !better(event || test, g.target, now.value),
    };
  };
  const goalsOf = (s, year, term) => tables.sport_goals.filter((g) => g.student_id === s.id && g.year === year && g.term === term);
  const resultRows = (s, isIn) => tables.sport_entries.filter((e) => e.student_id === s.id).map((e) => ({ e, f: tables.sport_fixtures.find((one) => one.id === e.fixture_id) }))
    .filter(({ e, f }) => f.day <= TODAY && isIn(f) && ([e.value, e.place, e.outcome].some((v) => v !== null) || (f.results_by === 'match' && e.played))).sort((a, b) => byText(a.f.day, b.f.day))
    .map(({ e, f }) => ({
      fixture_id: f.id, day: f.day, title: titleOf(f), sport: tables.sports.find((p) => p.id === f.sport_id).name, results_by: f.results_by, event: eventBy(e.event_id)?.name || null, measured: eventBy(e.event_id)?.measured || null,
      value: e.value, place: e.place, outcome: e.outcome, played: e.played, scored: e.scored, our_score: f.our_score, their_score: f.their_score, team_place: f.team_place,
    }));
  const medalRows = (s) => medals().filter((m) => m.student_id === s.id).map((m) => ({ sport: tables.sports.find((p) => p.id === m.sport_id).name, event: eventBy(m.event_id)?.name || null, place: m.place, title: m.title, day: m.day }));
  const testRows = (s, isIn, isWanted) => tables.sport_results.filter((r) => r.student_id === s.id).map((r) => ({ r, d: tables.sport_testing_days.find((d) => d.id === r.day_id), t: tables.sport_tests.find((t) => t.id === r.test_id) }))
    .filter(({ d, t }) => isIn(d.day) && isWanted(t)).map(({ r, d, t }) => ({ test: t.name, unit: t.unit, value: r.value, day: d.day })).sort((a, b) => byText(a.test, b.test));
  const squadRows = (s) => tables.sport_squad_members.filter((m) => m.student_id === s.id).map((m) => ({ m, q: tables.sport_squads.find((q) => q.id === m.squad_id) })).sort((a, b) => squadOrder(a.q, b.q))
    .map(({ m, q }) => ({ id: q.id, sport_id: q.sport_id, sport: sportOf(q), name: q.name, gender: q.gender, position: m.position, joined_on: m.joined_on, left_on: m.left_on || null }));
  const termReport = (s, year, term) => {
    const isIn = (day) => yearOf(day) === year && termOf(day) === term;
    const done = counted().filter((e) => e.student_id === s.id && isIn(e.day));
    return {
      student_id: s.id, adm_no: s.adm_no, name: nameOf(s), gender: genderOf(s.gender), level_id: s.level_id, stream: streamName(s), year, term, squads: squadRows(s), attendance: attended(s, isIn),
      goals: goalsOf(s, year, term).map(goalRow), next_goals: goalsOf(s, term === 3 ? year + 1 : year, (term % 3) + 1).map(goalRow), results: resultRows(s, (f) => isIn(f.day)),
      bests: tables.sport_events.filter((v) => done.some((e) => e.event_id === v.id)).map((v) => { const best = bestOf(v, done.filter((e) => e.event_id === v.id)); return { event_id: v.id, event: v.name, sport: 'Athletics', measured: v.measured, value: best.value, day: best.day, before: null, is_best: true }; }),
      medals: medalRows(s).filter((m) => isIn(m.day)), tests: testRows(s, isIn, (t) => t.measures !== 'body'),
      reviews: tables.sport_reviews.filter((w) => w.student_id === s.id && w.year === year && w.term === term).map((w) => ({ sport_id: w.sport_id, sport: tables.sports.find((p) => p.id === w.sport_id).name, words: w.words, by: w.by, on: TODAY })).sort((a, b) => byText(a.sport, b.sport)),
    };
  };
  const athletesOf = (person) => [...new Set(seen(person).filter((q) => q.is_active).flatMap((q) => inSquad(q).map(({ s }) => s)))];
  const mayDevelop = (person, s) => squadRows(s).filter((q) => access.can(person, 'sports.edit') || coachedBy(person).has(q.id)).map((q) => q.sport_id);
  const edit = (person) => { if (!access.can(person, 'sports.edit')) refuse('You may not do this in Sports of this school'); };

  const kits = KIT.map(([sport, name, price, place, held], i) => ({ id: uuid('spk', i + 1), name, sport_id: sport && sportBy(sport).id, sport, price, place, is_active: true, held }));
  const invoiceOf = (s) => tables.fee_invoices.find((one) => one.student_id === s?.id && one.year === 2026 && one.term === 2 && one.status !== 'cancelled');
  const isPlaying = (s, sport_id) => tables.sport_squad_members.some((m) => m.student_id === s.id && !m.left_on && (!sport_id || tables.sport_squads.find((q) => q.id === m.squad_id).sport_id === sport_id));
  const loans = LOANS.map(([k, who, squad, quantity, number, given_on, due_on, note = null, ended_on, how, state, amount, day, reason], i) => {
    const [kit, s, q] = [kits[k], learner(who), tables.sport_squads[squad]];
    const f = !s && tables.staff.find((one) => one.full_name === who);
    return {
      id: uuid('spl', i + 1), kit_id: kit.id, kit: kit.name, sport: kit.sport, price: kit.price, student_id: s?.id || null, staff_id: f ? f.id : null, is_staff: !s, name: s ? nameOf(s) : who, adm_no: s?.adm_no || null,
      level_id: s?.level_id || null, stream: s ? streamName(s) : null, at_school: !s || (s.status || 'Active') === 'Active', squad_id: q?.id || null, squad: q ? `${sportOf(q)}, ${q.name}${q.gender === 'mixed' ? '' : ` ${q.gender}`}` : null,
      quantity, number, given_on, due_on, note, ...(ended_on ? { ended_on, how, state, found_on: null, outcome: state === 'open' ? null : state, day, amount, reason, invoice_no: state === 'charged' ? invoiceOf(s).invoice_no : null, asked_by: 'Ruth Njeri', by: state === 'open' ? null : 'Ruth Njeri' } : { playing: !s || isPlaying(s, kit.sport_id) }),
    };
  });
  const [out, lost] = [loans.filter((one) => !one.ended_on), loans.filter((one) => one.ended_on)];
  const seeMoney = (person) => { if (!access.can(person, 'finance.see')) refuse('You may not do this in Finance of this school'); };
  const feesOf = (year, term) => tables.sports.map((p) => {
    const isNow = year === 2026 && term === 2;
    return {
      id: p.id, name: p.name, amount: (isNow && FEES[p.name]) || null,
      athletes: tables.students.filter((s) => (s.status || 'Active') === 'Active' && isPlaying(s, p.id)).map((s) => {
        const made = isNow && FEE_CHARGES.find(([sport, adm]) => sport === p.name && adm === s.adm_no);
        const invoice = isNow ? invoiceOf(s)?.invoice_no || null : null;
        return {
          student_id: s.id, name: nameOf(s), adm_no: s.adm_no, level_id: s.level_id, stream: streamName(s), squads: squadRows(s).filter((q) => q.sport_id === p.id).map((q) => `${q.name}${q.gender === 'mixed' ? '' : ` ${q.gender}`}`).join(', '), invoice, scholarship: s.adm_no === '1001' ? 'The school' : null,
          outcome: made ? (made[2] ? 'excused' : 'charged') : null, amount: made && !made[2] ? FEES[p.name] : null, reason: (made && made[2]) || null, day: made ? '2026-05-20' : null, by: made ? 'Ruth Njeri' : null, invoice_no: made && !made[2] ? invoice : null,
        };
      }).sort(byNameAndNumber),
    };
  }).filter((p) => p.amount || p.athletes.length).sort((a, b) => byText(a.name, b.name));

  return {
    get_sports_kit: (args, person) => {
      see(person);
      return {
        kit: kits.map((k) => ({ ...k, out: out.filter((one) => one.kit_id === k.id).reduce((sum, one) => sum + one.quantity, 0) })).sort((a, b) => !a.sport - !b.sport || byText(a.sport || '', b.sport || '') || byText(a.name, b.name)),
        out: [...out].sort(byNameAndNumber), lost: [...lost].sort((a, b) => byText(b.ended_on, a.ended_on)),
        sports: tables.sports.map(({ id, name }) => ({ id, name })), squads: tables.sport_squads.map((q) => ({ id: q.id, sport_id: q.sport_id, name: `${sportOf(q)}, ${q.name}${q.gender === 'mixed' ? '' : ` ${q.gender}`}` })).sort((a, b) => byText(a.name, b.name)),
        can_charge: (school.departments || []).includes('finance'),
      };
    },
    get_sports_kit_past: (args, person) => { see(person); return { moves: [], loans: [] }; },
    get_sports_kit_staff: (args, person) => { edit(person); return tables.staff.map((one) => ({ id: one.id, name: one.full_name, job: one.role })).sort((a, b) => byText(a.name, b.name)); },
    get_sports_kit_of: ({ p_student_id }, person) => { check(person); return { out: out.filter((one) => one.student_id === p_student_id), lost: lost.filter((one) => one.student_id === p_student_id && ['open', 'to_charge'].includes(one.state)) }; },
    get_sports_kit_figures: (args, person) => { see(person); const late = out.filter((one) => one.due_on && one.due_on < TODAY); return { late: late.length, late_holders: late.length, left: 0, open: lost.filter((one) => one.state === 'open').length }; },
    get_sports_charges: (args, person) => {
      seeMoney(person);
      return { year: 2026, term: 2, rows: lost.filter((one) => ['to_charge', 'charged'].includes(one.state)).map((one) => { const invoice = one.state === 'to_charge' && invoiceOf(tables.students.find((s) => s.id === one.student_id)); return { ...one, invoice: invoice ? { id: invoice.id, invoice_no: invoice.invoice_no } : null }; }).sort((a, b) => byText(b.day, a.day)) };
    },
    get_sports_fees: ({ p_year, p_term }, person) => { seeMoney(person); const [year, term] = [p_year ?? 2026, p_term ?? 2]; return { year, term, now: { year: 2026, term: 2 }, sports: feesOf(year, term) }; },
    get_sports_charge_figures: (args, person) => {
      seeMoney(person);
      const asked = lost.filter((one) => one.state === 'to_charge');
      return { to_charge: asked.length, amount: asked.reduce((sum, one) => sum + one.amount, 0), back: 0, fees: feesOf(2026, 2).filter((p) => p.amount).flatMap((p) => p.athletes).filter((one) => !one.outcome && one.invoice).length, term: 2 };
    },
    get_sports_fixtures: ({ p_from, p_to }, person) => {
      check(person);
      const edit = access.can(person, 'sports.edit');
      return {
        whole_sports: edit,
        fixtures: seenFixtures(person).filter((f) => f.day >= p_from && f.day <= p_to)
          .map((f) => ({ ...fixtureRow(f, person), mine: coachedBy(person).has(f.squad_id) || (edit && !tables.sport_squad_coaches.some((c) => c.squad_id === f.squad_id)) })).sort((a, b) => byText(a.day, b.day) || byText(a.starts, b.starts)),
        squads: seen(person).filter((q) => q.is_active && (edit || coachedBy(person).has(q.id))).sort(squadOrder).map((q) => ({ id: q.id, sport_id: q.sport_id, sport: sportOf(q), name: q.name, gender: q.gender, born_from: q.born_from })),
        sports: [...tables.sports].sort((a, b) => byText(a.name, b.name)).map(({ id, name, results_by, is_active }) => ({ id, name, results_by, is_active })),
        venues: tables.sport_venues.map(({ id, name, is_active }) => ({ id, name, is_active })),
      };
    },
    get_sports_fixture: ({ p_id }, person) => {
      check(person);
      const f = seenFixtures(person).find((one) => one.id === p_id);
      if (!f) return null;
      const may = mayWorkOn(f, person);
      return {
        ...fixtureRow(f, person),
        events: tables.sport_events.filter((v) => v.sport_id === f.sport_id).map(({ id, name, measured, best, lowest, highest, is_active }) => ({ id, name, measured, best, lowest, highest, is_active })),
        entries: tables.sport_entries.filter((e) => e.fixture_id === f.id).map((e) => {
          const s = studentBy(e.student_id);
          return {
            id: e.id, ...athleteOf(s), ...(!may && { date_of_birth: null }), upi_number: may ? s.upi_number : null, birth_cert_no: may ? s.birth_cert_no : null,
            // One learner has a photo here, as on the team list of a squad.
            photo_path: may ? (s.adm_no === '1003' ? 'sample/1003.jpg' : s.photo_path) : null,
            event_id: e.event_id, is_reserve: e.is_reserve, position: e.position, played: e.played, scored: e.scored, value: e.value, place: e.place, outcome: e.outcome,
            reasons: may ? reasonsFor(f, s) : [],
          };
        }).sort((a, b) => a.is_reserve - b.is_reserve || byNameAndNumber(a, b)),
        candidates: may && !f.cancelled ? inSquad(tables.sport_squads.find((q) => q.id === f.squad_id))
          .map(({ m, s }) => ({ ...athleteOf(s), position: m.position, squads: [tables.sport_squads.find((q) => q.id === f.squad_id).name], reasons: reasonsFor(f, s) })).sort(byNameAndNumber) : [],
      };
    },
    get_sports_records: (args, person) => {
      check(person);
      const holders = new Map(); // by event and sex: the best result, and who holds it
      const offer = (event, sex, one) => {
        const key = `${event.id} ${sex}`;
        if (!holders.has(key) || better(event, one.value, holders.get(key).value)) holders.set(key, { ...one, event_id: event.id, sex });
      };
      for (const r of tables.sport_records) offer(eventBy(r.event_id), r.sex, { value: r.value, holder: r.holder, year: r.year, day: null, record_id: r.id, competition: null });
      for (const e of counted().sort((a, b) => byText(a.day, b.day))) {
        const s = studentBy(e.student_id);
        offer(eventBy(e.event_id), genderOf(s.gender), { value: e.value, holder: nameOf(s), year: Number(e.day.slice(0, 4)), day: e.day, record_id: null, competition: titleOf(tables.sport_fixtures.find((f) => f.id === e.fixture_id)) });
      }
      const sportName = (id) => tables.sports.find((p) => p.id === id).name;
      const named = (one) => { const v = eventBy(one.event_id); return { ...one, event: v.name, sport: sportName(v.sport_id), measured: v.measured }; };
      return {
        records: [...holders.values()].sort((a, b) => eventBy(a.event_id).sort_order - eventBy(b.event_id).sort_order || byText(a.sex, b.sex)).map(named),
        typed: tables.sport_records.map((r) => named({ id: r.id, event_id: r.event_id, sex: r.sex, value: r.value, holder: r.holder, year: r.year, note: r.note })),
        events: tables.sport_events.filter((v) => v.is_active).map((v) => ({ id: v.id, sport: sportName(v.sport_id), name: v.name, measured: v.measured, lowest: v.lowest, highest: v.highest })),
      };
    },
    get_sports_results: ({ p_year }, person) => {
      check(person);
      const fixtures = seenFixtures(person).filter((f) => !f.cancelled && yearOf(f.day) === p_year && hasResults(f)).sort((a, b) => byText(a.day, b.day));
      return {
        fixtures: fixtures.map((f) => ({
          ...fixtureRow(f, person), may_work: false,
          lines: tables.sport_entries.filter((e) => e.fixture_id === f.id && ([e.value, e.place, e.outcome].some((v) => v !== null) || e.scored > 0))
            .map((e) => ({ name: nameOf(studentBy(e.student_id)), adm_no: studentBy(e.student_id).adm_no, event: eventBy(e.event_id)?.name || null, measured: eventBy(e.event_id)?.measured || null, value: e.value, place: e.place, outcome: e.outcome, scored: e.scored, order: eventBy(e.event_id)?.sort_order ?? 0 }))
            .sort((a, b) => a.order - b.order || (a.place ?? 99) - (b.place ?? 99) || (b.scored ?? -1) - (a.scored ?? -1) || byText(a.name, b.name)),
        })),
        medals: medals().filter((m) => yearOf(m.day) === p_year).map((m) => {
          const s = studentBy(m.student_id);
          return { student_id: s.id, name: nameOf(s), adm_no: s.adm_no, level_id: s.level_id, stream: streamName(s), sport: tables.sports.find((p) => p.id === m.sport_id).name, event: eventBy(m.event_id)?.name || null, place: m.place, title: m.title, day: m.day };
        }).sort((a, b) => a.place - b.place || byText(a.day, b.day) || byText(a.sport, b.sport) || byText(a.name, b.name)),
      };
    },
    get_sports_events: (args, person) => {
      check(person);
      return {
        sports: [...tables.sports].sort((a, b) => byText(a.name, b.name)).map(({ id, name, results_by, is_active }) => ({ id, name, results_by, is_active })),
        events: tables.sport_events.map(({ id, sport_id, name, measured, best, is_active }) => ({ id, sport_id, name, measured, best, is_active, used: counted().some((e) => e.event_id === id) || tables.sport_records.some((r) => r.event_id === id) })),
      };
    },
    get_sports_progress: ({ p_year, p_term }, person) => {
      check(person);
      const squads = new Set(seen(person).map((q) => q.id));
      return athletesOf(person).map((s) => ({
        student_id: s.id, adm_no: s.adm_no, name: nameOf(s), level_id: s.level_id, stream: streamName(s), squads: squadsNow(s.id, seen(person)), attendance: attended(s, (day) => yearOf(day) === p_year && termOf(day) === p_term), average: averageOf(s),
        sports: [...new Map(squadRows(s).filter((q) => squads.has(q.id)).map((q) => [q.sport_id, q])).values()].map((q) => {
          const goals = goalsOf(s, p_year, p_term).filter((g) => g.sport_id === q.sport_id).map(goalRow);
          return { id: q.sport_id, name: q.sport, mine: mayDevelop(person, s).includes(q.sport_id), goals: goals.length, reached: goals.filter((g) => g.reached).length, written: tables.sport_reviews.some((w) => w.student_id === s.id && w.sport_id === q.sport_id && w.year === p_year && w.term === p_term) };
        }),
      })).sort(byNameAndNumber);
    },
    get_sports_athlete_term: ({ p_student_id, p_year, p_term }, person) => {
      check(person);
      const s = athletesOf(person).find((one) => one.id === p_student_id);
      if (!s) return null;
      return {
        ...termReport(s, p_year, p_term), average: averageOf(s), tests_to_choose: [], sports: tables.sports.filter((p) => mayDevelop(person, s).includes(p.id)).map((p) => ({ id: p.id, name: p.name, events: [] })),
        scholarships: tables.sport_scholarships.filter((c) => c.student_id === s.id && c.until_day >= TODAY).map((c) => ({ given_by: c.given_by, sport: null, until_day: c.until_day })),
      };
    },
    get_sports_term_reports: ({ p_student_ids, p_year, p_term }, person) => {
      check(person);
      if (p_student_ids.length > 50) refuse('Ask for up to 50 at once', 'P0001');
      return p_student_ids.map((id) => athletesOf(person).find((s) => s.id === id)).filter(Boolean).map((s) => termReport(s, p_year, p_term));
    },
    get_sports_for_parents: (args, person) => {
      check(person);
      return tables.sport_settings[0].for_parents;
    },
    save_sports_for_parents: ({ p_on }, person) => {
      if (!access.can(person, 'sports.setup')) refuse('You may not do this in Sports of this school');
      tables.sport_settings[0].for_parents = p_on;
    },
    // Only for the server function parent-portal, which comes with the key of the server.
    sport_for_parent: ({ p_student_id }, person) => {
      if (person) refuse('permission denied for function sport_for_parent');
      const s = studentBy(p_student_id);
      const squads = squadRows(s);
      if (!school.departments.includes('sports') || !tables.sport_settings[0].for_parents || !squads.length) return null;
      const picked = tables.sport_entries.filter((e) => e.student_id === s.id);
      const own = counted().filter((e) => e.student_id === s.id);
      const consent = consentOf(s.id, 2026, false);
      return {
        year: 2026, term: 2, squads, consent: consent && { may_play: consent.may_play, may_travel: consent.may_travel, may_photo: consent.may_photo, given_on: consent.given_on },
        fixtures: tables.sport_fixtures.filter((f) => f.day >= TODAY && picked.some((e) => e.fixture_id === f.id) && !records.some((r) => r.student_id === s.id && r.from_day <= f.day && (!r.until_day || f.day <= r.until_day)))
          .map((f) => ({ id: f.id, day: f.day, starts: f.starts, minutes: f.minutes, is_away: f.is_away, sport: tables.sports.find((p) => p.id === f.sport_id).name, title: titleOf(f), is_reserve: picked.find((e) => e.fixture_id === f.id).is_reserve, events: [] })),
        sessions: tables.sport_sessions.filter((one) => !one.cancelled && one.day >= TODAY && one.day <= after(TODAY, 13) && squads.some((q) => q.id === one.squad_id))
          .map(({ id, day, starts, minutes, squad_id }) => ({ id, day, starts, minutes, squad_id })).sort((a, b) => byText(a.day, b.day) || byText(a.starts, b.starts)),
        terms: [termReport(s, 2026, 2), termReport(s, 2026, 1)],
        bests: tables.sport_events.filter((v) => own.some((e) => e.event_id === v.id)).map((v) => { const best = bestOf(v, own.filter((e) => e.event_id === v.id)); return { event_id: v.id, event: v.name, sport: 'Athletics', measured: v.measured, best: best.value, day: best.day }; }),
      };
    },
    get_sports_words_due: (args, person) => {
      check(person);
      return { due: 0, year: 2026, term: 2 };
    },
    get_sports_scholarships: (args, person) => {
      see(person);
      return {
        year: 2026, sports: tables.sports.map(({ id, name }) => ({ id, name })),
        holders: tables.sport_scholarships.map((c) => {
          const s = studentBy(c.student_id);
          return {
            id: c.id, student_id: s.id, adm_no: s.adm_no, name: nameOf(s), level_id: s.level_id, stream: streamName(s), at_school: true, sport_id: c.sport_id, sport: tables.sports.find((p) => p.id === c.sport_id)?.name || null,
            given_by: c.given_by, from_day: c.from_day, until_day: c.until_day, note: c.note, holds: c.until_day >= TODAY, attendance: attended(s, () => true),
            took_part: new Set(resultRows(s, () => true).map((r) => r.fixture_id)).size, medals: medalRows(s).length, average: averageOf(s),
          };
        }).sort(byNameAndNumber),
      };
    },
    get_sports_portfolios: (args, person) => {
      edit(person);
      return tables.sport_portfolios.map((o) => {
        const s = studentBy(o.student_id);
        return { id: o.id, student_id: s.id, adm_no: s.adm_no, name: nameOf(s), level_id: s.level_id, stream: streamName(s), for_whom: o.for_whom, agreed_by: o.agreed_by, agreed_on: o.agreed_on, with_average: o.with_average, made_on: o.agreed_on, made_by: 'Ruth Njeri', withdrawn: o.withdrawn };
      });
    },
    get_sports_portfolio: ({ p_id }, person) => {
      edit(person);
      const o = tables.sport_portfolios.find((one) => one.id === p_id && !one.withdrawn);
      if (!o) return null;
      const s = studentBy(o.student_id);
      const own = counted().filter((e) => e.student_id === s.id);
      return {
        id: o.id, for_whom: o.for_whom, agreed_on: o.agreed_on, words: o.words, year: 2026, name: nameOf(s), gender: genderOf(s.gender), date_of_birth: s.date_of_birth, level_id: s.level_id, stream: streamName(s),
        photo_path: s.adm_no === '1003' ? 'sample/1003.jpg' : null, squads: squadRows(s), tests: testRows(s, () => true, (t) => t.measures !== 'body' || /height/i.test(t.name)), attendance: attended(s, () => true), average: o.with_average ? averageOf(s) : null,
        done: {
          year: 2026, played: 1, medals: medalRows(s), results: resultRows(s, () => true).reverse(),
          bests: tables.sport_events.filter((v) => own.some((e) => e.event_id === v.id)).map((v) => { const best = bestOf(v, own.filter((e) => e.event_id === v.id)); return { event_id: v.id, event: v.name, sport: 'Athletics', measured: v.measured, best: best.value, day: best.day, season: best.value }; }),
        },
      };
    },
    // Only the window of one athlete reads this: nothing of it is printed.
    get_sports_athlete_competitions: (args, person) => {
      check(person);
      return { year: 2026, bests: [], medals: [], played: 0, results: [] };
    },
    get_sports_not_fit: ({ p_past }, person) => {
      check(person);
      return notFit(!!p_past, person);
    },
    get_sports_day: (args, person) => {
      check(person);
      const squads = new Set(seen(person).map((q) => q.id));
      const mine = coachedBy(person);
      return {
        sessions: tables.sport_sessions.filter((s) => s.day === TODAY && !s.cancelled && squads.has(s.squad_id)).map((s) => ({ ...sessionRow(s, person), mine: mine.has(s.squad_id) })).sort(sessionOrder),
        not_fit: new Set(notFit(false, person).filter((r) => r.from_day <= TODAY).map((r) => r.student_id)).size,
        to_clear: 0,
        warnings: 0,
      };
    },
    get_sports_training: ({ p_from, p_to }, person) => {
      check(person);
      const squads = seen(person).filter((q) => q.is_active).sort(squadOrder);
      const ids = new Set(seen(person).map((q) => q.id));
      return {
        sessions: tables.sport_sessions.filter((s) => s.day >= p_from && s.day <= p_to && ids.has(s.squad_id)).map((s) => sessionRow(s, person)).sort(sessionOrder),
        squads: squads.map((q) => ({ id: q.id, sport: sportOf(q), name: q.name, gender: q.gender, may_work: access.can(person, 'sports.edit') || coachedBy(person).has(q.id) })),
        venues: tables.sport_venues.map(({ id, name, holds, is_active }) => ({ id, name, holds, is_active })),
      };
    },
    // How much training is for the real database to work out: nobody is flagged here.
    get_sports_load_warnings: (args, person) => {
      check(person);
      return [];
    },
    get_sports_attendance: ({ p_squad_id, p_from, p_to }, person) => {
      check(person);
      const q = seen(person).find((one) => one.id === p_squad_id);
      if (!q) return null;
      const held = new Set(tables.sport_sessions.filter((s) => s.squad_id === q.id && s.day >= p_from && s.day <= p_to && tables.sport_attendance.some((a) => a.session_id === s.id)).map((s) => s.id));
      const marks = tables.sport_attendance.filter((a) => held.has(a.session_id));
      const students = new Set([...marks.map((a) => a.student_id), ...inSquad(q).map(({ s }) => s.id)]);
      return {
        sessions: held.size,
        people: tables.students.filter((s) => students.has(s.id) && (s.status || 'Active') === 'Active').map((s) => {
          const of = (status) => marks.filter((a) => a.student_id === s.id && a.status === status).length;
          return { student_id: s.id, adm_no: s.adm_no, name: nameOf(s), level_id: s.level_id, stream: streamName(s), present: of('present'), late: of('late'), absent: of('absent'), excused: of('excused') };
        }).sort(byNameAndNumber),
      };
    },
    get_sports_injury_counts: ({ p_from, p_to }, person) => {
      if (!access.can(person, 'sports.health')) refuse('You may not do this in Sports of this school');
      const inTime = records.filter((r) => r.from_day >= p_from && r.from_day <= p_to);
      return [...new Set(inTime.map((r) => r.sport))].sort((a, b) => (a === null) - (b === null) || byText(a || '', b || '')).map((sport) => {
        const of = (kind) => inTime.filter((r) => r.sport === sport && (!kind || r.kind === kind)).length;
        return { sport, injury: of('injury'), head: of('head'), illness: of('illness'), other: of('other'), total: of() };
      });
    },
    get_sports_overview: ({ p_year }, person) => {
      check(person);
      const squads = seen(person).sort(squadOrder);
      const mine = coachedBy(person);
      const now = squads.flatMap((q) => inSquad(q).map(({ s }) => ({ q, s })));
      const unsigned = (student) => !consentOf(student.id, p_year)?.may_play;
      const athletes = (test) => new Set(now.filter(({ q, s }) => q.is_active && test(s)).map(({ s }) => s.id)).size;
      return {
        sports: [...tables.sports].sort((a, b) => byText(a.name, b.name)).map((p) => ({ id: p.id, name: p.name, is_active: p.is_active, squads: tables.sport_squads.filter((q) => q.sport_id === p.id && q.is_active).length })),
        squads: squads.map((q) => ({
          id: q.id, sport_id: q.sport_id, sport: sportOf(q), name: q.name, gender: q.gender, born_from: q.born_from, is_active: q.is_active, mine: mine.has(q.id),
          members: now.filter((one) => one.q === q).length, without_consent: now.filter((one) => one.q === q && unsigned(one.s)).length, coaches: coachesOf(q),
        })),
        athletes: athletes(() => true),
        without_consent: athletes(unsigned),
        without_birth_date: athletes((student) => !student.date_of_birth),
      };
    },
    get_sports_squad: ({ p_squad_id, p_year }, person) => {
      check(person);
      const q = seen(person).find((one) => one.id === p_squad_id);
      if (!q) return null;
      return {
        id: q.id, sport_id: q.sport_id, sport: sportOf(q), name: q.name, gender: q.gender, born_from: q.born_from, is_active: q.is_active,
        may_work: access.can(person, 'sports.edit') || coachedBy(person).has(q.id),
        coaches: coachesOf(q),
        members: inSquad(q).map(({ m, s }) => ({
          member_id: m.id, student_id: s.id, adm_no: s.adm_no, name: nameOf(s), gender: genderOf(s.gender), level_id: s.level_id, stream: streamName(s),
          date_of_birth: s.date_of_birth, upi_number: s.upi_number, birth_cert_no: s.birth_cert_no,
          // One learner has a photo here, so that the list is printed with one and without.
          photo_path: s.adm_no === '1003' ? 'sample/1003.jpg' : s.photo_path,
          position: m.position, joined_on: m.joined_on, consent: consentOf(s.id, p_year, access.can(person, 'sports.edit')),
        })).sort(byNameAndNumber),
      };
    },
    get_sports_athletes: ({ p_year }, person) => {
      check(person);
      const squads = seen(person).filter((q) => q.is_active).sort(squadOrder);
      const guardians = access.can(person, 'sports.edit');
      const inOne = squads.flatMap((q) => inSquad(q).map(({ m, s }) => ({ q, m, s })));
      return [...new Set(inOne.map(({ s }) => s))].map((s) => ({
        student_id: s.id, adm_no: s.adm_no, name: nameOf(s), gender: genderOf(s.gender), level_id: s.level_id, stream: streamName(s), date_of_birth: s.date_of_birth,
        guardian: guardians ? guardianOf(s) : null, consent: consentOf(s.id, p_year, guardians),
        squads: inOne.filter((one) => one.s === s).map(({ q, m }) => ({ id: q.id, member_id: m.id, sport_id: q.sport_id, sport: sportOf(q), name: q.name, gender: q.gender, position: m.position, joined_on: m.joined_on })),
      })).sort(byNameAndNumber);
    },
    get_sports_consent_words: (args, person) => {
      check(person);
      return tables.sport_settings[0]?.consent_words || null;
    },
    get_sports_tests: (args, person) => {
      check(person);
      return {
        tests: tables.sport_tests.map((t) => ({
          ...testRow(t), is_active: t.is_active, used: tables.sport_results.some((r) => r.test_id === t.id),
          sport_ids: tables.sport_test_links.filter((k) => k.test_id === t.id).map((k) => k.sport_id),
        })),
        rule: rule(),
        // The usual tests that this school does not have.
        usual_missing: 4,
      };
    },
    get_sports_testing_days: (args, person) => {
      see(person);
      return {
        days: tables.sport_testing_days.map((d) => {
          const results = tables.sport_results.filter((r) => r.day_id === d.id);
          return { id: d.id, name: d.name, day: d.day, level_ids: d.level_ids, test_ids: d.test_ids, tested: new Set(results.map((r) => r.student_id)).size, figures: results.length };
        }),
        classes: [...new Set(tables.students.map((s) => s.level_id))].map((level_id) => ({ level_id, learners: tables.students.filter((s) => s.level_id === level_id && (s.status || 'Active') === 'Active').length })),
      };
    },
    get_sports_testing_day: ({ p_day_id }, person) => {
      see(person);
      const d = tables.sport_testing_days.find((one) => one.id === p_day_id);
      if (!d) return null;
      const results = {};
      tables.sport_results.filter((r) => r.day_id === d.id).forEach((r) => { (results[r.student_id] ||= {})[r.test_id] = r.value; });
      return {
        id: d.id, name: d.name, day: d.day, level_ids: d.level_ids, test_ids: d.test_ids,
        tests: tables.sport_tests.filter((t) => d.test_ids.includes(t.id)).map(testRow),
        learners: tables.students.filter((s) => ((s.status || 'Active') === 'Active' && d.level_ids.includes(s.level_id)) || results[s.id])
          .map((s) => ({ id: s.id, name: nameOf(s), adm_no: s.adm_no, gender: genderOf(s.gender), date_of_birth: s.date_of_birth, level_id: s.level_id, stream_id: s.stream_id, stream: streamName(s) }))
          .sort(byNameAndNumber),
        results,
      };
    },
    get_sports_talent: (args, person) => {
      see(person);
      return {
        learners: listed(),
        sports: tables.sports.filter((p) => p.is_active).map(({ id, name }) => ({ id, name })).sort((a, b) => byText(a.name, b.name)),
        all: true,
        rule: rule(),
        tested: new Set(tables.sport_results.map((r) => r.student_id)).size,
        unranked: new Set(tables.sport_results.filter((r) => !genderOf(tables.students.find((s) => s.id === r.student_id).gender)).map((r) => r.student_id)).size,
      };
    },
    get_sports_talent_count: (args, person) => {
      check(person);
      return listed().filter((one) => one.status === 'new').length;
    },
  };
}
