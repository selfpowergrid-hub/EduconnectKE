// Who may do what in the made-up school, as the real database works it out:
// supabase/migrations/20261225130000_roles_and_departments.sql, 20261226150000_library.sql,
// 20261227100000_library_loans.sql, 20261228100000_library_years.sql, 20261229100000_library_follow_up.sql,
// 20261230100000_library_lending.sql, 20261231100000_library_count.sql, 20270101100000_sports_squads.sql,
// 20270102100000_sports_talent.sql, 20270103100000_sports_training.sql,
// 20270108100000_modules_per_person.sql, 20270112100000_transport_ways.sql, 20270113100000_transport_trips.sql, 20270109100000_registers_closed.sql
// and 20270119100000_stores_stock.sql.

const LEVELS = {
  people: { none: [], view: ['see'], work: ['see', 'edit'], full: ['see', 'edit', 'setup'] },
  academics: { none: [], own: ['own'], view: ['own', 'see'], work: ['own', 'see', 'edit'], full: ['own', 'see', 'edit', 'setup'] },
  finance: { none: [], view: ['see'], check: ['see', 'audit'], work: ['see', 'edit'], full: ['see', 'edit', 'payroll'] },
  library: { none: [], view: ['see'], work: ['see', 'edit'], full: ['see', 'edit', 'setup'] },
  sports: { none: [], nominate: ['nominate'], own: ['own', 'nominate'], view: ['own', 'see', 'nominate'], work: ['own', 'see', 'edit', 'nominate'], full: ['own', 'see', 'edit', 'setup', 'health', 'nominate'] },
  transport: { none: [], own: ['own'], view: ['own', 'see'], work: ['own', 'see', 'edit'], full: ['own', 'see', 'edit', 'setup'] },
  stores: { none: [], view: ['see'], work: ['see', 'edit'], full: ['see', 'edit', 'setup'] },
};
export const ACCESS_LEVELS = [
  ...Object.entries(LEVELS).flatMap(([department, levels]) => Object.entries(levels)
    .map(([level, can]) => ({ department, level, abilities: can.map((ability) => `${department}.${ability}`) }))),
  { department: 'settings', level: 'none', abilities: [] }, { department: 'settings', level: 'full', abilities: ['settings'] },
];
// people, academics, finance, library, sports, transport, stores (none, when it is not said)
const USUAL = {
  secretary: ['work', 'none', 'none', 'none', 'none', 'work'], exams_officer: ['view', 'full', 'none', 'none', 'nominate'], teacher: ['none', 'own', 'none', 'none', 'nominate'], librarian: ['none', 'none', 'none', 'full', 'none'],
  bursar: ['none', 'none', 'full', 'none', 'none', 'none', 'view'], accountant: ['none', 'none', 'work', 'none', 'none', 'none', 'view'], auditor: ['none', 'none', 'check', 'view', 'none', 'none', 'view'],
  sports_head: ['none', 'none', 'none', 'none', 'full'], coach: ['none', 'none', 'none', 'none', 'own'],
  transport_manager: ['none', 'none', 'none', 'none', 'none', 'full'], bus_assistant: ['none', 'none', 'none', 'none', 'none', 'own'], driver: ['none', 'none', 'none', 'none', 'none', 'own'],
  storekeeper: ['none', 'none', 'none', 'none', 'none', 'none', 'work'],
};
export const ROLE_LEVELS = Object.entries(USUAL).flatMap(([role, levels]) => ['people', 'academics', 'finance', 'library', 'sports', 'transport', 'stores']
  .map((department, i) => ({ school_id: null, role, department, level: levels[i] || 'none' })));

const PAYROLL = ['staff_payroll_profiles', 'payroll_runs', 'payslips', 'payslip_lines', 'statutory_payments'];
const SPORTS = ['sports', 'sport_settings', 'sport_squads', 'sport_squad_coaches', 'sport_squad_members', 'sport_consents',
  'sport_tests', 'sport_test_links', 'sport_testing_days', 'sport_results', 'sport_nominations', 'sport_decisions',
  'sport_venues', 'sport_sessions', 'sport_attendance', 'sport_events', 'sport_fixtures', 'sport_entries', 'sport_records',
  'sport_goals', 'sport_reviews', 'sport_scholarships'];
const TRANSPORT = ['transport_routes', 'transport_stops', 'transport_buses', 'transport_crew', 'transport_ways', 'transport_settings', 'transport_absences', 'transport_alerts', 'transport_trips', 'transport_trip_learners'];
const STORES = ['store_kinds', 'store_places', 'store_items', 'store_moves', 'store_takers', 'store_issues', 'store_issue_lines', 'store_charges', 'store_requests', 'store_request_lines', 'store_counts', 'store_count_lines', 'store_write_offs', 'store_write_off_lines', 'store_rooms', 'store_asset_kinds', 'store_assets', 'store_asset_checks', 'store_asset_check_lines', 'store_asset_events'];
const LIBRARY = ['library_settings', 'library_titles', 'library_receipts', 'library_receipt_lines', 'library_copies', 'library_moves', 'library_loans', 'library_sharers', 'learner_subjects', 'library_years', 'library_year_lines', 'library_remarks', 'library_losses', 'library_counts', 'library_count_lines', 'library_count_copies'];
const refuse = (message, code = '42501') => { throw Object.assign(new Error(message), { code }); };

// person: who asks, as in accounts.js. Nobody: the server itself.
export function createAccess(tables, accounts) {
  const staffOf = (person) => tables.staff.find((s) => s.auth_user_id && s.auth_user_id === person?.id);
  const ownSchool = (person) => person && tables.school_registrations.find((s) => s.user_id === person.id || s.email === person.email);
  const runs = (person) => !!ownSchool(person);
  // The staff all belong to the first school. A second one is there after someone registers it.
  const schoolOf = (person) => ownSchool(person) || tables.school_registrations[0];
  const rolesOf = (person) => (runs(person) ? ['admin'] : staffOf(person)?.app_roles || []);

  function abilitiesOf(person) {
    const isOn = (department) => ['people', 'settings'].includes(department) || schoolOf(person).departments.includes(department);
    const levelFor = (role, department) => {
      const rows = tables.role_levels.filter((r) => r.role === role && r.department === department);
      return (rows.find((r) => r.school_id) || rows[0])?.level;
    };
    const roles = rolesOf(person);
    const me = staffOf(person);
    const own = (department) => tables.staff_levels.find((r) => r.staff_id === me?.id && r.department === department)?.level;
    const given = roles.flatMap((role) => tables.access_levels.filter((l) => isOn(l.department) && (role === 'admin' || l.level === (own(l.department) || levelFor(role, l.department)))));
    return [...new Set([...(roles.length ? ['member'] : []), ...given.flatMap((l) => l.abilities)])].sort();
  }
  const can = (person, ability) => abilitiesOf(person).includes(ability);

  function classesOf(person) {
    const me = staffOf(person);
    if (!me || !can(person, 'academics.own')) return [];
    const pick = ({ level_id, stream_id, subject_id = null }) => ({ level_id, stream_id, subject_id });
    return [...tables.teacher_assignments.filter((a) => a.teacher_staff_id === me.id), ...tables.class_teachers.filter((c) => c.staff_id === me.id)].map(pick);
  }

  const NEEDS = {
    students: ['people.see'], learner_cards: ['people.see', 'academics.see', 'finance.see'], staff: ['people.see', 'settings'], staff_cards: ['people.see', 'academics.setup', 'finance.see'],
    dorms: ['people.see'], school_registrations: ['settings'], staff_levels: ['settings'], marks: ['academics.see'], attendance_records: ['academics.see'], teacher_assignments: ['academics.see'],
    student_guardians: ['people.see'], fee_audit_logs: ['finance.audit'], access_levels: [], role_levels: [],
    ...Object.fromEntries(PAYROLL.map((name) => [name, ['finance.payroll']])),
    ...Object.fromEntries(LIBRARY.map((name) => [name, ['library.see']])),
    ...Object.fromEntries(SPORTS.map((name) => [name, ['sports.see']])), sport_portfolios: ['sports.edit'],
    ...Object.fromEntries(TRANSPORT.map((name) => [name, ['transport.see']])),
    ...Object.fromEntries(STORES.map((name) => [name, ['stores.see']])),
    ...Object.fromEntries(['exams', 'grading_systems', 'aggregation_policies', 'report_comments', 'class_teachers'].map((name) => [name, ['academics.own']])),
    ...Object.fromEntries(['subjects', 'streams', 'school_information'].map((name) => [name, ['member']])),
  };

  // Which rows of a table someone gets.
  function maySee(name, person) {
    if (person === null || person === undefined || name === 'help_requests') return () => true; // the server, or a page before anyone signs in
    const able = abilitiesOf(person);
    if (!NEEDS[name]?.length && NEEDS[name]) return () => true;
    if (name === 'fee_audit_logs' && able.includes('finance.audit') && !able.includes('finance.payroll')) return (row) => !PAYROLL.includes(row.entity);
    if ((NEEDS[name] || ['finance.see']).some((ability) => able.includes(ability))) return () => true;
    if (name === 'staff') return (row) => row.auth_user_id === person.id;
    if (name === 'teacher_assignments') return (row) => row.teacher_staff_id === staffOf(person)?.id;
    if (name === 'school_registrations') return (row) => row === ownSchool(person);
    if (!['learner_cards', 'marks', 'attendance_records'].includes(name)) return () => false;
    const given = classesOf(person);
    const covers = (learner, subject) => given.some((c) => c.level_id === learner?.level_id && (!c.stream_id || c.stream_id === learner.stream_id)
      && (!subject || !c.subject_id || c.subject_id === subject));
    if (name === 'learner_cards') return (row) => covers(row);
    const learners = new Map(tables.students.map((s) => [s.id, s]));
    return (row) => covers(learners.get(row.student_id), name === 'marks' && row.subject_id);
  }

  // The columns of the two views that only some of those who see the row get.
  function trim(name, person) {
    const hides = { learner_cards: [[['academics.own', 'people.see'], ['gender', 'kcpe_score']], [['finance.see', 'people.see'], ['fee_category_id', 'parent_name', 'parent_phone']]],
      staff_cards: [[['academics.setup', 'people.see'], ['type', 'subjects']], [['academics.setup', 'people.see', 'finance.payroll', 'finance.audit'], ['app_roles']]] }[name];
    if (!hides || !person) return (row) => row;
    const hidden = Object.fromEntries(hides.filter(([needs]) => !needs.some((ability) => can(person, ability))).flatMap(([, columns]) => columns.map((column) => [column, null])));
    return (row) => ({ ...row, ...hidden });
  }

  const mayChange = (name, person) => () => !person || can(person, name === 'staff' ? 'people.setup' : 'settings');

  // The trigger staff_access: change is written to row, if it may be.
  function staffAccess(row, change, person) {
    const next = { ...row, ...change };
    const was = row.app_roles || [];
    const isNew = next.auth_user_id && !row.auth_user_id;
    let roles = next.app_roles || [];
    if (String(roles) === String(was) && next.auth_user_id && (isNew || next.app_role !== row.app_role)) roles = [next.app_role];
    if (!next.auth_user_id) roles = [];
    roles = [...new Set(roles)].sort();
    const unknown = roles.find((role) => role !== 'admin' && !USUAL[role]);
    if (unknown) refuse(`There is no role called ${unknown}`, 'P0001');
    if (person) {
      if (next.auth_user_id !== row.auth_user_id && (next.auth_user_id || row.auth_user_id)) refuse('Only the server can connect a person to a sign-in');
      if (String(roles) !== String(was)) {
        if (!can(person, 'settings')) refuse('Only an administrator can change what someone may do');
        if (next.auth_user_id === person.id) refuse('You cannot change your own roles. Another administrator can');
      }
    }
    const known = ['bursar', 'accountant', 'auditor', 'exams_officer', 'teacher'].find((role) => roles.includes(role));
    Object.assign(row, change, { app_roles: roles, app_role: known || (next.auth_user_id ? 'teacher' : next.app_role) });
  }

  const functions = {
    get_my_access: (args, person) => {
      if (!person) return null;
      const me = staffOf(person);
      const roles = rolesOf(person);
      if (!runs(person) && !me) return null;
      const school = schoolOf(person);
      if (!roles.length) return { school: { id: school.id, school_name: school.school_name }, roles: [], abilities: [] };
      const { id, school_name, school_type, departments, plan, school_code, county, sub_county, address, phone, email } = school;
      const printed = { id, school_name, school_type, departments, plan, school_code, county, sub_county, address, phone, email };
      return { school: can(person, 'settings') ? school : printed, person: me ? { id: me.id, full_name: me.full_name, email: me.email } : null, roles, abilities: abilitiesOf(person), classes: classesOf(person) };
    },
    is_school_admin: (args, person) => can(person, 'settings'),
    get_sign_ins: (args, person) => {
      if (!can(person, 'settings')) refuse('Only an administrator can see the sign-ins');
      return tables.staff.filter((s) => s.auth_user_id).map((s) => {
        const user = accounts.byId(s.auth_user_id);
        return { staff_id: s.id, email: user?.email, last: user?.last_sign_in_at || null };
      });
    },
    set_role_level: ({ p_school_id, p_role, p_department, p_level }, person) => {
      if (!can(person, 'settings')) refuse('Only an administrator can change what a role may do');
      const usual = tables.role_levels.find((r) => !r.school_id && r.role === p_role && r.department === p_department);
      if (!usual || !tables.access_levels.some((l) => l.department === p_department && l.level === p_level)) refuse('This cannot be chosen', 'P0001');
      tables.role_levels = tables.role_levels.filter((r) => !(r.school_id && r.role === p_role && r.department === p_department));
      if (usual.level !== p_level) tables.role_levels.push({ school_id: p_school_id, role: p_role, department: p_department, level: p_level });
      return null;
    },
    set_person_access: ({ p_school_id, p_staff_id, p_roles, p_levels }, person) => {
      if (!can(person, 'settings')) refuse('Only an administrator can change what someone may do');
      const row = tables.staff.find((s) => s.id === p_staff_id);
      if (!row) refuse('This person is not on the staff list any more', 'P0001');
      if (row.auth_user_id && row.auth_user_id === person.id) refuse('You cannot change your own roles. Another administrator can');
      const chosen = Object.entries(p_levels || {});
      chosen.forEach(([department, level]) => {
        if (department === 'settings' || !tables.access_levels.some((l) => l.department === department && l.level === level)) refuse(`This cannot be chosen: ${department}, ${level}`, 'P0001');
      });
      if (p_roles) staffAccess(row, { app_roles: p_roles }, person);
      tables.staff_levels = [...tables.staff_levels.filter((r) => r.staff_id !== p_staff_id),
        ...((p_roles || row.app_roles).includes('admin') ? [] : chosen.map(([department, level]) => ({ school_id: p_school_id, staff_id: p_staff_id, department, level })))];
      return null;
    },
    clear_old_fee_category: ({ p_student_ids }, person) => {
      if (!can(person, 'finance.edit')) refuse('Not authorized to change fee categories for this school');
      tables.students.filter((s) => p_student_ids.includes(s.id)).forEach((s) => { s.fee_category_id = null; });
      return null;
    },
  };

  return { can, classesOf, maySee, trim, mayChange, staffAccess, functions };
}
