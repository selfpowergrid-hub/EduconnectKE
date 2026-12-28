// Sports in the made-up school, and what the database works out from it: as in
// supabase/migrations/20270101100000_sports_squads.sql and 20270102100000_sports_talent.sql.
// Only the functions that read are here, for the printouts. Changing something is tried on a
// real database, and so is how the talent list is worked out: here it is written out by hand.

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

export function createSports(tables, access) {
  const [school] = tables.school_registrations;
  const school_id = school.id;
  const learner = (adm) => tables.students.find((s) => s.adm_no === adm);
  tables.sports = SPORTS.map((name, i) => ({ id: uuid('spo', i + 1), school_id, name, is_active: true }));
  tables.sport_squads = SQUADS.map(([sport, name, gender, born_from], i) => ({ id: uuid('sqd', i + 1), school_id, sport_id: tables.sports.find((s) => s.name === sport).id, name, gender, born_from, is_active: true }));
  tables.sport_squad_coaches = SQUADS.flatMap(([, , , , coaches], i) => coaches.map((coach, n) => ({ school_id, squad_id: tables.sport_squads[i].id, staff_id: tables.staff.find((s) => s.full_name === coach).id, is_main: n === 0 })));
  tables.sport_squad_members = SQUADS.flatMap(([, , , , , members], i) => members.map(([adm, position], n) => ({ id: uuid('spm', i * 20 + n + 1), school_id, squad_id: tables.sport_squads[i].id, student_id: learner(adm).id, position, joined_on: '2026-02-02', left_on: null })));
  tables.sport_consents = Object.entries(SIGNED).map(([adm, no]) => ({ school_id, student_id: learner(adm).id, year: 2026, may_play: !no.includes('may_play'), may_travel: !no.includes('may_travel'), may_photo: !no.includes('may_photo'), given_by: 'A parent', given_on: '2026-01-15', note: null }));
  tables.sport_settings = [];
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

  return {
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
