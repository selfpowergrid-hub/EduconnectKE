// Roles and levels, in words. What each of them gives is decided by the database, in
// my_abilities() and access_levels (supabase/migrations/20261225130000, and for one person
// 20270108100000). A new role or department goes there first, and then here.
import { inWords } from '../lib/format';

export const ROLES = [
  { id: 'admin', name: 'Administrator' },
  { id: 'secretary', name: 'Secretary' },
  { id: 'exams_officer', name: 'Exams officer' },
  { id: 'teacher', name: 'Teacher' },
  { id: 'bursar', name: 'Bursar' },
  { id: 'accountant', name: 'Accountant' },
  { id: 'librarian', name: 'Librarian' },
  { id: 'sports_head', name: 'Head of sports' },
  { id: 'coach', name: 'Coach' },
  { id: 'transport_manager', name: 'Transport manager' },
  { id: 'bus_assistant', name: 'Bus assistant' },
  { id: 'driver', name: 'Driver' },
  { id: 'storekeeper', name: 'Storekeeper' },
  { id: 'auditor', name: 'Auditor' },
];

// ['bursar', 'teacher'] -> "Teacher and bursar"
export function roleNames(roles = []) {
  const text = inWords(ROLES.filter((role) => roles.includes(role.id)).map((role) => role.name.toLowerCase()), ROLES.length);
  return text && text[0].toUpperCase() + text.slice(1);
}

// The levels of each department, from the least to the most.
const NONE = { id: 'none', name: 'No access', about: 'They cannot open this module.' };
export const LEVELS = {
  people: [
    NONE,
    { id: 'view', name: 'View', about: 'See every learner, their guardians and the staff, and print the school reports.' },
    { id: 'work', name: 'Work in it', about: 'Also admit learners, and change their details and photos.' },
    { id: 'full', name: 'Full control', about: 'Also change staff, streams and dorms, and remove learners.' },
  ],
  academics: [
    NONE,
    { id: 'own', name: 'Own classes', about: 'Marks, registers and report cards of the classes and subjects given to them. A class teacher sees all the marks of the class.' },
    { id: 'view', name: 'View', about: 'Also see every other class. They still enter marks only for what is given to them.' },
    { id: 'work', name: 'Work in it', about: 'Also enter and correct the marks and registers of every class.' },
    { id: 'full', name: 'Full control', about: 'Also set up exams, subjects and grading, and choose who teaches what.' },
  ],
  finance: [
    NONE,
    { id: 'view', name: 'View', about: 'See fees, bills and accounts, but not salaries.' },
    { id: 'check', name: 'View and check', about: 'Also see the audit log: who changed what.' },
    { id: 'work', name: 'Work in it', about: 'Record payments, make invoices, charge lost library books and pay bills. No salaries, and no audit log.' },
    { id: 'full', name: 'Full control', about: 'Also payroll, with everyone’s salary. The audit log stays with administrators and auditors.' },
  ],
  library: [
    NONE,
    { id: 'view', name: 'View', about: 'See the books, who has them and who is clear, and print the reports.' },
    { id: 'work', name: 'Work in it', about: 'Also add titles, record books that come in, give textbooks out, lend library books, take them back, say what happens about lost ones, count the stock, and write remarks in the textbook report.' },
    { id: 'full', name: 'Full control', about: 'Also let a family off for a lost book, lend more books than allowed, take out books that are lost or worn out, take back a delivery that was typed wrong, finish a stock count, close a year or bring in earlier ones, and choose the settings.' },
  ],
  sports: [
    NONE,
    { id: 'nominate', name: 'Nominate', about: 'Name a learner for the talent list, and see what came of it. Nothing else of Sports.' },
    { id: 'own', name: 'Own squads', about: 'See and change the squads that they coach: who is in them, team lists, training and registers. See and record who is not fit. Also the talent list for their sports.' },
    { id: 'view', name: 'View', about: 'See every squad, athlete, training session, testing day and the talent list, and who is not fit, and print them. No health details.' },
    { id: 'work', name: 'Work in it', about: 'Also run testing days, make squads, add learners to any of them, book their training, decide on the talent list and record what parents agreed to.' },
    { id: 'full', name: 'Full control', about: 'Also see health details and clear a return. Choose the sports, venues and tests, the training rules, who coaches which squad and the words of the consent form.' },
  ],
  transport: [
    NONE,
    { id: 'own', name: 'Own bus', about: 'See the bus that they are the crew of, and its stops. A bus assistant also sees the learners on it and the phone numbers of their parents. A driver sees no names.' },
    { id: 'view', name: 'View', about: 'See how every day scholar comes and goes, the buses and who is on them, and print the lists.' },
    { id: 'work', name: 'Work in it', about: 'Also change how learners come and go, and give them a seat on a bus.' },
    { id: 'full', name: 'Full control', about: 'Also add buses, routes and stops, and choose the crews.' },
  ],
  stores: [
    NONE,
    { id: 'view', name: 'View', about: 'See everything in the store, its ledger and what it is worth, and print the reports.' },
    { id: 'work', name: 'Work in it', about: 'Also add items, count what there is for the first time, and correct that on the same day.' },
    { id: 'full', name: 'Full control', about: 'Also correct the first count later, remove items or stop using them, and name the stores and kinds.' },
  ],
  settings: [
    NONE,
    { id: 'full', name: 'Full control', about: 'The school’s details, its modules, and who may do what.' },
  ],
};

// levels: rows of role_levels. What a school chose itself comes before the usual level.
// The database has no rows for what cannot be chosen: an administrator always has
// everything, and only an administrator has Settings.
export function levelOf(levels, role, department) {
  if (role === 'admin') return LEVELS[department].at(-1);
  const rows = levels.filter((row) => row.role === role && row.department === department);
  const id = (rows.find((row) => row.school_id) || rows[0])?.level;
  return LEVELS[department].find((level) => level.id === id) || NONE;
}

// What some roles give together in a module: the levels, without "No access" and without one
// that is inside another. Usually it is one level, or none.
//   given(levels, ['accountant', 'auditor'], 'finance')   View and check, and Work in it
export function given(levels, roles, department) {
  const all = [...new Set(roles.map((role) => levelOf(levels, role, department)))].filter((level) => level !== NONE);
  const isInside = (level) => all.some((other) => other !== level && INSIDE[other.id]?.includes(level.id));
  return LEVELS[department].filter((level) => all.includes(level) && !isInside(level));
}
const INSIDE = {
  full: ['nominate', 'own', 'view', 'work'], work: ['nominate', 'own', 'view'], check: ['view'], view: ['nominate', 'own'], own: ['nominate'],
};
export const levelNames = (some) => (some.length ? some.map((level) => level.name).join(' and ') : NONE.name);

// The modules that someone can open. own: the rows of staff_levels about them, which come before
// their roles. An administrator has everything.
//   having   the keys of the modules that the school has switched on
export function modulesOf({ levels, own, roles, having }) {
  if (!roles.length) return [];
  if (roles.includes('admin')) return having;
  const levelsIn = (key) => {
    const chosen = own.find((row) => row.department === key)?.level;
    return chosen ? [chosen] : given(levels, roles, key).map((level) => level.id);
  };
  const opens = (key) => having.includes(key) && levelsIn(key).some((id) => id !== 'none');
  return having.filter((key) => {
    const some = levelsIn(key);
    // Naming a learner for Sports is a page in Academics, for who has that.
    return some.some((id) => id !== 'none' && (id !== 'nominate' || !opens('academics')));
  });
}
