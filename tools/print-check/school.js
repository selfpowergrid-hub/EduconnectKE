// Mwanga Academy: a made-up school for the print check.
//
// Every name, number and amount below is invented. Nothing here comes from a
// real school, and none of it is ever sent to the real database. The data is
// built the same way on every run, so two runs can be compared.

export const TODAY = '2026-07-15T09:30:00+03:00';
const YEAR = 2026;

export function uuid(kind, n) {
  const head = [...kind].map(c => c.charCodeAt(0).toString(16)).join('').padEnd(8, '0').slice(0, 8);
  return `${head}-0000-4000-8000-${Number(n).toString(16).padStart(12, '0')}`;
}

// Repeatable "random" numbers: the same seed always gives the same list.
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = seeded(2026);
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const at = (day, time = '10:00') => `${day}T${time}:00+03:00`;
const school_id = uuid('sch', 1);

// ---------------------------------------------------------------- people

export const USERS = {
  admin: { id: uuid('usr', 1), email: 'office@mwanga-academy.example' },
  teacher: { id: uuid('usr', 2), email: 'mary.achieng@mwanga-academy.example' },
  bursar: { id: uuid('usr', 3), email: 'ruth.njeri@mwanga-academy.example' },
  auditor: { id: uuid('usr', 4), email: 'john.barasa@mwanga-academy.example' },
  // Signed in, but no school registered yet: sees the registration form.
  newschool: { id: uuid('usr', 5), email: 'new.school@example.com' },
};

const CREST = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100">'
  + '<path d="M50 4 90 18v34c0 24-18 38-40 44C28 90 10 76 10 52V18z" fill="#123F6B"/>'
  + '<path d="M50 24 60 46h22L64 60l7 23-21-14-21 14 7-23-18-14h22z" fill="#fff"/></svg>')}`;

const school_registrations = [{
  id: school_id, school_name: 'Mwanga Academy', reg_number: 'SAMPLE/001', county: 'Nakuru', sub_county: 'Naivasha',
  email: USERS.admin.email, phone: '0700 555 000', address: 'P.O. Box 100, Naivasha', school_type: 'All Levels',
  activated_modules: ['Examinations'], departments: ['academics', 'finance'], total_students: 34, subscription_cost: 1190, login_code: 'SCH-000',
  school_code: 'SCH-000', plan: 'enterprise', user_id: USERS.admin.id, created_at: at('2025-01-04'),
}];

const school_information = [{
  id: uuid('inf', 1), school_id, logo_url: CREST, motto: 'Light for every learner', principal_name: 'Joseph Kariuki',
  vision: 'Every learner ready for life', mission: 'To teach with care',
  website: 'mwanga-academy.example', next_term_begins: '2026-08-31', created_at: at('2025-01-04'),
}];

const streams = ['East', 'West'].map((name, i) => ({ id: uuid('stm', i + 1), school_id, name, capacity: 45, created_at: at('2025-01-05', `1${i}:00`) }));
const dorms = ['Elgon', 'Longonot'].map((name, i) => ({ id: uuid('drm', i + 1), school_id, name, capacity: 60, created_at: at('2025-01-05', `1${i}:30`) }));

const staff = [
  ['Mary Achieng', 'Teaching', 'Class Teacher', 'Mathematics', 'teacher', USERS.teacher],
  ['Peter Kiplagat', 'Teaching', 'Subject Teacher', 'Physics', 'teacher', null],
  ['Esther Chebet', 'Teaching', 'Subject Teacher', 'English', 'teacher', null],
  ['Samuel Otieno', 'Teaching', 'Head of Department', 'Geography', 'exams_officer', null],
  ['Agnes Moraa', 'Teaching', 'Class Teacher', 'Integrated Science', 'teacher', null],
  ['Ruth Njeri', 'Non-Teaching', 'Bursar', '', 'bursar', USERS.bursar],
  ['John Barasa', 'Non-Teaching', 'Accountant', '', 'auditor', USERS.auditor],
  ['David Mutua', 'Non-Teaching', 'Security', '', 'teacher', null],
].map(([full_name, type, role, subject, app_role, user], i) => ({
  id: uuid('stf', i + 1), school_id, full_name, type, role, app_role, status: 'Active',
  tsc_no: type === 'Teaching' ? `TSC-00${i + 1}` : '', subjects: subject ? [subject] : [],
  phone: `0700 555 1${String(i).padStart(2, '0')}`, email: `${full_name.toLowerCase().replace(' ', '.')}@mwanga-academy.example`,
  auth_user_id: user?.id || null, app_roles: user ? [app_role] : [], created_at: at('2025-01-06', `1${i}:00`),
}));

const GIRLS = ['Faith', 'Mercy', 'Grace', 'Joy', 'Sharon', 'Purity', 'Lydia', 'Naomi', 'Tabitha', 'Irene'];
const BOYS = ['Brian', 'Kevin', 'Dennis', 'Collins', 'Victor', 'Felix', 'Ian', 'Moses', 'Elvis', 'Allan'];
const MIDDLE = ['Wanjiku', 'Otieno', 'Chebet', 'Mwangi', 'Nafula', 'Kiprop', 'Akinyi', 'Mutiso', 'Hassan', 'Moraa', 'Jeptoo'];
const LAST = ['Kamau', "Ng'ang'a", 'Odhiambo', 'Kiptoo', 'Wekesa', 'Nyaboke', 'Mwikali'];
const CLASS_SIZES = { f3: 14, g10: 6, g8: 8, g4: 4, pp1: 2 };
const BIRTH_YEAR = { f3: 2009, g10: 2010, g8: 2012, g4: 2016, pp1: 2021 };

const students = [];
Object.entries(CLASS_SIZES).forEach(([level_id, size]) => {
  for (let k = 0; k < size; k++) {
    const i = students.length;
    const girl = i % 2 === 0;
    const first = (girl ? GIRLS : BOYS)[(i >> 1) % 10];
    const middle = MIDDLE[i % MIDDLE.length];
    const last = LAST[i % LAST.length];
    // The app keeps the whole name in first_name for imported learners, and
    // splits it for learners typed in by hand. Keep some of each.
    const split = k % 3 === 2;
    const boarder = ['f3', 'g10', 'g8'].includes(level_id) && k % 2 === 0;
    students.push({
      id: uuid('stu', i + 1), school_id, adm_no: String(1001 + i), full_name: `${first} ${middle} ${last}`,
      first_name: split ? first : `${first} ${middle} ${last}`, last_name: split ? `${middle} ${last}` : '',
      gender: i === 11 ? '' : girl ? 'F' : 'M', level_id, stream_id: level_id === 'pp1' ? null : streams[k % 2].id,
      dorm_id: boarder ? dorms[girl ? 0 : 1].id : null, boarding_status: boarder ? 'boarder' : 'day', fee_category_id: null,
      parent_name: `${LAST[(i + 2) % LAST.length]} Family`, parent_phone: `0700 555 2${String(i).padStart(2, '0')}`,
      photo_path: null, kcpe_score: level_id === 'f3' && k !== 6 ? 240 + ((k * 37) % 160) : null,
      upi_number: i % 4 === 3 ? null : `SMPL${100 + i}`, birth_cert_no: i % 5 === 4 ? null : `9000${100 + i}`,
      date_of_birth: `${BIRTH_YEAR[level_id]}-0${1 + (i % 9)}-1${i % 10}`, nationality: 'Kenyan',
      special_needs: i === 7 ? 'Low vision' : null, status: 'Active',
      created_at: at('2026-01-05', `${String(8 + Math.floor(i / 6)).padStart(2, '0')}:${String((i % 6) * 10).padStart(2, '0')}`),
    });
  }
});
const inClass = (level) => students.filter(s => s.level_id === level);

const student_guardians = students.filter((_, i) => i !== 5).flatMap((s, i) => {
  const row = (n, relationship, is_primary) => ({
    id: uuid('grd', i * 2 + n), school_id, student_id: s.id, relationship, is_primary,
    full_name: `${(relationship === 'mother' ? GIRLS : BOYS)[(i + 3) % 10]} ${LAST[(i + 2) % LAST.length]}`,
    phone: `0700 555 ${300 + i * 2 + n}`, phone_normalized: `0700555${300 + i * 2 + n}`, email: is_primary ? `guardian${i + 1}@example.com` : null,
    id_number: `0000${100 + i}`, created_at: at('2026-01-05'),
  });
  return i % 3 === 0 ? [row(1, 'mother', true), row(2, 'father', false)] : [row(1, i % 2 ? 'father' : 'mother', true)];
});

// -------------------------------------------------------------- academics

const SUBJECTS = {
  f3: [['Mathematics', '121', 1], ['English', '101', 1], ['Kiswahili', '102', 1], ['Biology', '231', 2], ['Physics', '232', 2],
    ['Chemistry', '233', 2], ['History & Government', '311', 3], ['Geography', '312', 3], ['CRE', '313', 3],
    ['Agriculture', '443', 4], ['Business Studies', '565', 4]],
  g10: [['English', 'ENG', 1], ['Kiswahili', 'KIS', 1], ['Core Mathematics', 'MAT', 1], ['Biology', 'BIO', 2],
    ['Chemistry', 'CHE', 2], ['Geography', 'GEO', 3], ['Business Studies', 'BST', 3]],
  g8: [['English', 'ENG', 1], ['Kiswahili', 'KIS', 1], ['Mathematics', 'MAT', 1], ['Integrated Science', 'ISC', 1],
    ['Pre-Technical Studies', 'PTS', 1], ['Social Studies', 'SST', 1], ['CRE', 'CRE', 1], ['Agriculture', 'AGR', 1]],
  g4: [['English', 'ENG', 1], ['Kiswahili', 'KIS', 1], ['Mathematics', 'MAT', 1], ['Science & Technology', 'SCI', 1], ['Social Studies', 'SST', 1]],
};
// In the senior classes only the first group is for everyone.
const subjectType = (level, group) => (['f3', 'g10'].includes(level) ? (group === 1 ? 'Compulsory' : 'Elective') : 'Core');
const subjects = Object.entries(SUBJECTS).flatMap(([level_category, list], g) => list.map(([name, code, subject_group], i) => ({
  id: uuid('sub', g * 20 + i + 1), school_id, name, code, level_category, subject_group, type: subjectType(level_category, subject_group), created_at: at('2025-01-07'),
})));
const subjectsOf = (level) => subjects.filter(s => s.level_category === level);

const EXAMS = [
  ...['Term 1', 'Term 2'].flatMap(term => [['f3', term, 'CAT 1', 30, 30], ['f3', term, 'End Term', 70, 100],
    ['g8', term, 'Mid Term', 40, 100], ['g8', term, 'End Term', 60, 100], ['g10', term, 'End Term', 100, 100]]),
  ['g4', 'Term 2', 'Opener', 100, 50],
  // Last year's exams, so the Form 3 trend chart has a history to draw.
  ...['Term 1', 'Term 2', 'Term 3'].map(term => ['f2', term, 'End Term', 100, 100]),
];
const exams = EXAMS.map(([level_id, term, name, weight, total_marks], i) => ({
  id: uuid('exm', i + 1), school_id, name, level_id, term, year: level_id === 'f2' ? YEAR - 1 : YEAR, weight, total_marks, display_order: i + 1, created_at: at('2026-01-08'),
}));

const marks = [];
const addMark = (row) => marks.push({ id: uuid('mrk', marks.length + 1), school_id, status: null, created_at: at('2026-07-10'), ...row });
exams.forEach(exam => {
  const pastYear = exam.level_id === 'f2';
  inClass(pastYear ? 'f3' : exam.level_id).forEach((s, k) => {
    if (exam.level_id === 'f3' && k === 13) return; // joined after the exams
    const ability = 34 + ((k * 41) % 52);
    subjectsOf(pastYear ? 'f3' : exam.level_id).forEach((sub, j) => {
      if (exam.level_id === 'f3' || pastYear) {
        // Everyone takes the compulsory group and drops a few of the rest;
        // one learner sits too few subjects to be ranked.
        if (sub.subject_group === 2 && (j + k) % 4 === 0) return;
        if (sub.subject_group === 3 && (j + k) % 3 === 0) return;
        if (sub.subject_group === 4 && (j + k) % 2 === 0) return;
        if (k === 11 && j > 4) return;
      }
      const base = { student_id: s.id, exam_id: exam.id, subject_id: sub.id, term: exam.term, year: pastYear ? YEAR - 1 : YEAR, level_id: exam.level_id };
      if (exam.level_id === 'f3' && exam.term === 'Term 2' && k === 4 && j === 4) { addMark({ ...base, score: null, status: 'missed' }); return; }
      if (exam.level_id === 'f3' && exam.term === 'Term 2' && k === 8 && j === 2) { addMark({ ...base, score: null, status: 'cheating' }); return; }
      const growth = exam.term === 'Term 2' ? (k % 4) * 3 - 3 : 0;
      const pct = Math.max(8, Math.min(98, ability + growth + ((j * 7) % 15) - 7 + rand() * 14 - 7));
      addMark({ ...base, score: Math.round((pct / 100) * exam.total_marks) });
    });
  });
});

const GRADE_BANDS = [['A', 80, 12], ['A-', 75, 11], ['B+', 70, 10], ['B', 65, 9], ['B-', 60, 8], ['C+', 55, 7],
  ['C', 50, 6], ['C-', 45, 5], ['D+', 40, 4], ['D', 35, 3], ['D-', 30, 2], ['E', 0, 1]];
const BAND_WORDS = ['Excellent', 'Very good', 'Very good', 'Good', 'Good', 'Fair', 'Fair', 'Average', 'Below average', 'Weak', 'Weak', 'Very weak'];
// Only Form 3 has a saved scale. The other classes use the app's built-in one.
const grading_systems = GRADE_BANDS.map(([grade, min_score, points], i) => ({
  id: uuid('grs', i + 1), school_id, school_level: 'Senior Secondary', school_grade: 'Form 3', grade, description: BAND_WORDS[i],
  min_score, max_score: i ? GRADE_BANDS[i - 1][1] - 1 : 100, points, created_at: at('2025-01-07'),
}));

const aggregation_policies = [{
  id: uuid('agg', 1), school_id, level_category: 'f3', count_all: false, min_subjects: 7,
  rules: [{ group: 1, take: 'all' }, { group: 2, take: 2 }, { group: 3, take: 1 }, { remaining: true, take: 1 }], created_at: at('2025-01-07'),
}];

const report_comments = ['class_teacher', 'principal'].flatMap((role, r) => GRADE_BANDS.map(([grade_band], i) => ({
  id: uuid('cmt', r * 20 + i + 1), school_id, role, grade_band, level_category: 'All', variant: 1,
  comment: role === 'principal' ? `${BAND_WORDS[i]} results. Keep working with your teachers.`
    : `{name}, a ${BAND_WORDS[i].toLowerCase()} term at {mean}%. {best_subject} is your strongest subject; give {weak_subject} more time.`,
})));

const teacher_assignments = ['f3', 'g8', 'g10'].flatMap((level_id, g) => subjectsOf(level_id).map((sub, i) => ({
  id: uuid('tas', g * 20 + i + 1), school_id, teacher_staff_id: staff[i % 5].id, subject_id: sub.id, level_id, stream_id: null, created_at: at('2026-01-07'),
})));
const class_teachers = [['f3', 0, 0], ['f3', 1, 1], ['g8', 0, 4]].map(([level_id, st, t], i) => ({
  id: uuid('ctr', i + 1), school_id, level_id, stream_id: streams[st].id, staff_id: staff[t].id, created_at: at('2026-01-07'),
}));

const attendance_records = [];
for (let d = new Date('2026-06-15T12:00:00Z'); d <= new Date('2026-07-15T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 1)) {
  if ([0, 6].includes(d.getUTCDay())) continue;
  const att_date = d.toISOString().slice(0, 10);
  [...inClass('f3'), ...inClass('g8')].forEach((s, k) => {
    const r = rand() * (k % 9 === 4 ? 0.6 : 1);
    attendance_records.push({
      id: uuid('att', attendance_records.length + 1), school_id, student_id: s.id, level_id: s.level_id, att_date,
      status: r < 0.06 ? 'absent' : r < 0.11 ? 'late' : 'present', created_at: at(att_date, '08:15'),
    });
  });
}

// ------------------------------------------------------------------- fees

const voteheads = [['TUI', 'Tuition', 'all'], ['BRD', 'Boarding & Meals', 'boarders'], ['LUN', 'Day Lunch', 'day'], ['ACT', 'Activity', 'all'],
  ['MED', 'Medical', 'all'], ['DEV', 'Development', 'all'], ['TRP', 'Transport', 'all']].map(([code, description, applies_to], i) => ({
  id: uuid('vth', i + 1), school_id, code, description, applies_to, is_active: true, priority: i, display_order: i, created_at: at('2025-01-08'),
}));
const vote = Object.fromEntries(voteheads.map(v => [v.code, v.id]));

const fee_categories = [['Boarder', 'boarder', true], ['Day Scholar', 'day', true], ['Staff Children', 'special', false]].map(([name, kind, is_system], i) => ({
  id: uuid('fct', i + 1), school_id, name, kind, is_system, created_at: at('2025-01-08', `1${i}:00`),
}));

const PRICES = {
  f3: { TUI: [12000, 9000, 7000], BRD: [15000, 13000, 11000], LUN: [4000, 3500, 3000], ACT: [1500, 1000, 800], MED: [800, 800, 800], DEV: [3000, 0, 0] },
  g10: { TUI: [11500, 9000, 7000], BRD: [15000, 13000, 11000], LUN: [4000, 3500, 3000], ACT: [1500, 1000, 800], MED: [800, 800, 800], DEV: [3000, 0, 0] },
  g8: { TUI: [9000, 7000, 6000], BRD: [14000, 12000, 10000], LUN: [3500, 3000, 2500], ACT: [1200, 900, 700], MED: [600, 600, 600], DEV: [2500, 0, 0] },
  g4: { TUI: [7000, 6000, 5000], LUN: [3000, 2800, 2500], ACT: [1000, 800, 800] },
  pp1: { TUI: [5000, 4500, 4000], LUN: [2500, 2500, 2000] },
};
const fee_structures = [];
const price = (fee_level, code, terms, category_id = null) => fee_structures.push({
  id: uuid('fst', fee_structures.length + 1), school_id, fee_level, votehead_id: vote[code], category_id,
  t1: terms[0], t2: terms[1], t3: terms[2], status: 'published', year: YEAR, created_at: at('2025-12-10'),
});
Object.entries(PRICES).forEach(([level, sheet]) => Object.entries(sheet).forEach(([code, terms]) => price(level, code, terms)));
price('f3', 'ACT', [2000, 1500, 1200], fee_categories[0].id); // boarders pay more for activities
price('g8', 'TUI', [6000, 4500, 3500], fee_categories[2].id); // staff children pay less tuition

const staffChild = inClass('g8')[1];
const busRider = inClass('f3')[3];
const student_fee_categories = [{ id: uuid('sfc', 1), school_id, student_id: staffChild.id, category_id: fee_categories[2].id, year: YEAR, t1: true, t2: true, t3: true, created_at: at('2026-01-06') }];
const student_votehead_charges = [{ id: uuid('svc', 1), school_id, student_id: busRider.id, votehead_id: vote.TRP, year: YEAR, t1: 3000, t2: 3000, t3: 3000, created_at: at('2026-01-06') }];
const student_opening_balances = [{ id: uuid('opb', 1), school_id, student_id: inClass('g4')[0].id, votehead_id: vote.TUI, amount: 4200, mode: 'add', year: YEAR, created_at: at('2026-01-06') }];
const student_opening_credits = [{ id: uuid('opc', 1), school_id, student_id: inClass('g4')[1].id, amount: 1500, year: YEAR, created_at: at('2026-01-06') }];

// What one learner is billed for one term, votehead by votehead.
function termBill(s, term) {
  const rows = new Map();
  const category = student_fee_categories.find(c => c.student_id === s.id)?.category_id || (s.boarding_status === 'boarder' ? fee_categories[0].id : null);
  [null, category].forEach(cat => fee_structures.forEach(r => {
    if (r.fee_level !== s.level_id || r.category_id !== cat) return;
    const scope = voteheads.find(v => v.id === r.votehead_id).applies_to;
    if (scope === 'boarders' && s.boarding_status !== 'boarder') return;
    if (scope === 'day' && s.boarding_status === 'boarder') return;
    rows.set(r.votehead_id, r[`t${term}`]);
  }));
  student_votehead_charges.filter(c => c.student_id === s.id).forEach(c => rows.set(c.votehead_id, c[`t${term}`]));
  return voteheads.filter(v => rows.get(v.id) > 0).map(v => ({ votehead_id: v.id, description: v.description, amount: rows.get(v.id) }));
}

const fee_invoices = [];
const fee_invoice_items = [];
[[1, '2026-01-06'], [2, '2026-05-05']].forEach(([term, issue_date]) => students.filter(s => s.level_id !== 'pp1').forEach(s => {
  const n = fee_invoices.length + 1;
  const bill = termBill(s, term);
  fee_invoices.push({
    id: uuid('inv', n), school_id, invoice_no: `INV-${YEAR}-${String(n).padStart(6, '0')}`, student_id: s.id, term, year: YEAR,
    total: bill.reduce((a, b) => a + b.amount, 0), status: 'issued', issue_date, created_at: at(issue_date),
  });
  bill.forEach(b => fee_invoice_items.push({ id: uuid('itm', fee_invoice_items.length + 1), school_id, invoice_id: uuid('inv', n), created_at: at(issue_date), ...b, left: b.amount }));
}));

const fee_payments = [];
const fee_receipts = [];
const fee_payment_allocations = [];
const fee_adjustments = [];
const fee_bursary_awards = [];
const fee_sponsors = ['Nakuru County Bursary', 'Hands of Hope Trust'].map((name, i) => ({ id: uuid('spn', i + 1), school_id, name, type: i ? 'ngo' : 'county', created_at: at('2025-01-09') }));

// Money settles the oldest term first, then votehead by votehead. Whatever is
// left over stays on the learner's account as credit.
const issued = Object.fromEntries(fee_invoices.map(i => [i.id, i]));
function settle(student_id, amount, day, source) {
  let left = amount;
  fee_invoice_items.filter(i => issued[i.invoice_id].student_id === student_id && issued[i.invoice_id].issue_date <= day).forEach(item => {
    const give = Math.min(left, item.left);
    if (give <= 0) return;
    item.left -= give;
    left -= give;
    fee_payment_allocations.push({
      id: uuid('alc', fee_payment_allocations.length + 1), school_id, invoice_id: item.invoice_id, invoice_item_id: item.id,
      payment_id: null, adjustment_id: null, bursary_id: null, amount: give, created_at: at(day), ...source,
    });
  });
  return amount - left;
}

const journal = [];
const post = (entry_date, source_type, narration, lines) => journal.push({ entry_date, source_type, narration, lines });
const MONEY_ACCOUNT = { cash: '1000', bank: '1010', mpesa: '1020' };

const billed = (s, term) => fee_invoices.filter(i => i.student_id === s.id && i.term === term).reduce((a, i) => a + i.total, 0);
const events = [];
students.filter(s => s.level_id !== 'pp1').forEach((s, i) => {
  const t1 = billed(s, 1);
  const t2 = billed(s, 2);
  const day = (month, d) => `2026-${month}-${String(d).padStart(2, '0')}`;
  const pay = (when, amount, method, extra = {}) => events.push({ when, kind: 'payment', s, amount, method, ...extra });
  const pattern = i % 7;
  if (pattern === 0) { pay(day('01', 12 + (i % 9)), t1, 'bank'); pay(day('05', 11 + (i % 9)), t2, 'mpesa'); }
  if (pattern === 1) { pay(day('01', 14 + (i % 9)), t1, 'mpesa'); pay(day('05', 18), Math.round(t2 / 2000) * 1000, 'mpesa'); }
  if (pattern === 2) pay(day('02', 3 + (i % 9)), Math.round(t1 * 0.6 / 500) * 500, 'cash');
  if (pattern === 4) { pay(day('01', 9), t1, 'bank'); pay(day('05', 8), t2 + 5000, 'bank'); }
  if (pattern === 5) { pay(day('01', 20), t1, 'mpesa'); pay(day('05', 20), Math.round(t2 / 2), 'mpesa'); pay(day('07', 15), t2 - Math.round(t2 / 2), 'cash'); }
  if (pattern === 6) { events.push({ when: day('02', 10), kind: 'bursary', s, amount: 8000 }); pay(day('03', 2 + (i % 9)), Math.max(1000, t1 - 8000), 'bank'); }
});
events.push({ when: '2026-05-13', kind: 'payment', s: students[2], amount: 6000, method: 'mpesa', voided: true });
events.push({ when: '2026-05-14', kind: 'adjustment', s: students[1], amount: 1500, type: 'discount', reason: 'Two children in the school' });
events.push({ when: '2026-06-02', kind: 'adjustment', s: students[8], amount: 2000, type: 'waiver', reason: 'Approved by the board' });
events.push({ when: '2026-07-15', kind: 'payment', s: students[2], amount: 7500, method: 'mpesa' });

const byDay = (a, b) => (a.when < b.when ? -1 : a.when > b.when ? 1 : 0);
events.sort(byDay).forEach(e => {
  const base = { school_id, student_id: e.s.id, amount: e.amount, year: YEAR, term: e.when < '2026-05-01' ? 1 : 2, status: e.voided ? 'voided' : 'active', created_at: at(e.when) };
  if (e.kind === 'payment') {
    const n = fee_payments.length + 1;
    const id = uuid('pay', n);
    const no = `RCT-${YEAR}-${String(n).padStart(6, '0')}`;
    fee_payments.push({
      id, ...base, method: e.method, reference: e.method === 'cash' ? null : `${e.method === 'mpesa' ? 'SMP' : 'BNK'}${70000 + n}`,
      paid_at: at(e.when, '11:20'), payer_name: n % 3 ? null : e.s.parent_name, recorded_by: n % 4 ? USERS.bursar.id : USERS.admin.id, allocation_mode: 'priority',
    });
    fee_receipts.push({ id: uuid('rct', n), school_id, payment_id: id, receipt_no: no, is_void: !!e.voided, issued_at: at(e.when, '11:20'), created_at: at(e.when) });
    if (e.voided) return;
    const settled = settle(e.s.id, e.amount, e.when, { payment_id: id });
    post(e.when, 'fees', `Fees, receipt ${no}`, [[MONEY_ACCOUNT[e.method], e.amount, 0], ['1100', 0, settled], ['2200', 0, e.amount - settled]]);
  } else if (e.kind === 'bursary') {
    const n = fee_bursary_awards.length + 1;
    fee_bursary_awards.push({ id: uuid('bur', n), ...base, sponsor_id: fee_sponsors[n % 2].id, reference: `BUR-${n}` });
    const settled = settle(e.s.id, e.amount, e.when, { bursary_id: uuid('bur', n) });
    post(e.when, 'fees', `Bursary BUR-${n}`, [['1010', e.amount, 0], ['1100', 0, settled], ['2200', 0, e.amount - settled]]);
  } else {
    const n = fee_adjustments.length + 1;
    fee_adjustments.push({ id: uuid('adj', n), ...base, kind: e.type, reason: e.reason });
    const settled = settle(e.s.id, e.amount, e.when, { adjustment_id: uuid('adj', n) });
    fee_adjustments[n - 1].invoice_id = fee_payment_allocations.find(a => a.adjustment_id === uuid('adj', n))?.invoice_id;
    post(e.when, 'fees', `Fee ${e.type}`, [['4000', settled, 0], ['1100', 0, settled]]);
  }
});
fee_invoice_items.forEach(i => { delete i.left; });
fee_invoices.forEach(i => post(i.issue_date, 'fees', `Fees billed, ${i.invoice_no}`, [['1100', i.total, 0], ['4000', 0, i.total]]));

const fee_settings = [{ id: uuid('fse', 1), school_id, allocation_mode: 'priority', working_year: YEAR, current_term: 2, updated_at: at('2026-05-04') }];
const fee_audit_logs = [
  ['insert', 'fee_payments', null, { amount: 7500, method: 'mpesa' }, USERS.bursar.id],
  ['update', 'fee_structures', { t2: 900 }, { t2: 1000 }, USERS.admin.id],
  ['update', 'fee_payments', { status: 'active' }, { status: 'voided', void_reason: 'Wrong learner' }, USERS.bursar.id],
  ['insert', 'voteheads', null, { code: 'TRP', description: 'Transport' }, USERS.admin.id],
].map(([action, entity, before, after, actor_id], i) => ({ id: uuid('aud', i + 1), school_id, action, entity, before, after, actor_id, created_at: at('2026-07-15', `0${9 - i}:10`) }));

const pocket_money_txns = inClass('f3').filter(s => s.boarding_status === 'boarder').slice(0, 5).flatMap((s, i) => [
  ['deposit', 1500 + i * 250, 'mpesa', s.parent_name, '2026-05-06'], ['withdrawal', 300 + i * 50, 'cash', 'Learner', '2026-06-04'], ['withdrawal', 200, 'cash', 'Learner', '2026-07-15'],
].map(([kind, amount, method, party, day], j) => ({
  id: uuid('pkt', i * 3 + j + 1), school_id, student_id: s.id, kind, amount, method, party, notes: null, reference: kind === 'deposit' ? `SMP${8000 + i}` : null,
  status: 'active', txn_at: at(day, '16:00'), created_at: at(day, '16:00'),
})));

// ------------------------------------------------- money, suppliers, payroll

const gl_accounts = [['1000', 'Cash in Hand (Petty Cash)', 'asset'], ['1010', 'Bank — Main Account', 'asset'], ['1020', 'M-PESA Paybill', 'asset'],
  ['1100', 'Fees Receivable', 'asset'], ['1500', 'Fixed Assets', 'asset'], ['2000', 'Suppliers Payable', 'liability'], ['2100', 'Salaries Payable', 'liability'],
  ['2110', 'PAYE Payable', 'liability'], ['2120', 'NSSF Payable', 'liability'], ['2130', 'SHIF Payable', 'liability'], ['2140', 'Housing Levy Payable', 'liability'],
  ['2200', 'Prepaid Fees (unearned)', 'liability'], ['3000', 'Accumulated Fund', 'equity'], ['4000', 'Fee Income', 'income'], ['4100', 'Other Income', 'income'],
  ['5000', 'Salaries & Wages', 'expense'], ['5010', 'Employer Statutory Contributions', 'expense'], ['5100', 'Food & Boarding', 'expense'],
  ['5200', 'Transport & Fuel', 'expense'], ['5400', 'Repairs & Maintenance', 'expense'], ['5600', 'Administration & Office', 'expense']].map(([code, name, type], i) => ({
  id: uuid('gla', i + 1), school_id, code, name, type, subtype: null, is_system: true, is_active: true, created_at: at('2025-01-10'),
}));
const account = Object.fromEntries(gl_accounts.map(a => [a.code, a.id]));

const bank_accounts = [['Petty Cash Box', 'petty_cash', '1000'], ['Main Bank Account', 'bank', '1010'], ['M-PESA Paybill', 'mpesa', '1020']].map(([name, kind, code], i) => ({
  id: uuid('bnk', i + 1), school_id, name, kind, bank_name: kind === 'bank' ? 'Sample Bank' : null, branch: kind === 'bank' ? 'Naivasha' : null,
  account_no: kind === 'petty_cash' ? null : `0000${i}`, gl_account_id: account[code], is_default: true, is_active: true, created_at: at('2025-01-10', `1${i}:00`),
}));
post('2026-01-02', 'manual', 'Balances brought forward', [['1010', 640000, 0], ['1500', 3200000, 0], ['1000', 12000, 0], ['3000', 0, 3852000]]);
post('2026-04-08', 'bank_transfer', 'Petty cash top-up', [['1000', 20000, 0], ['1010', 0, 20000]]);

const suppliers = [['Kilimo Fresh Supplies', 'Food & Groceries', 30], ['Mwangaza Stationers', 'Stationery & Office', 14], ['Tumaini Hardware', 'Repairs & Maintenance', 30],
  ['Rift Fuel Station', 'Transport & Fuel', 7]].map(([name, category, terms_days], i) => ({
  id: uuid('sup', i + 1), school_id, name, category, terms_days, kra_pin: `P00000000${i}S`, phone: `0700 555 90${i}`, email: null, bank_name: 'Sample Bank',
  bank_account_no: `1111${i}`, mpesa_no: null, notes: null, is_active: true, created_at: at('2025-01-11'),
}));

const supplier_invoices = [];
const supplier_invoice_items = [];
const HEAD = ['5100', '5600', '5400', '5200'];
[[1, '2026-02-15', '2026-03-17', 'posted', 2, 'Gate and fence repairs', [['Welding work', 1, 15000]]],
  [2, '2026-03-10', '2026-04-09', 'paid', 0, 'March food supplies', [['Maize, 90 kg bags', 8, 4200], ['Beans, 90 kg bags', 2, 7450]]],
  [3, '2026-04-20', '2026-05-04', 'part_paid', 1, 'Exam stationery', [['Printing paper, reams', 36, 650]]],
  [4, '2026-06-01', '2026-07-01', 'posted', 2, 'Dormitory repairs', [['Roofing sheets', 48, 1250], ['Nails and paint', 1, 7200]]],
  [5, '2026-06-28', '2026-07-05', 'posted', 3, 'School bus fuel', [['Diesel, litres', 110, 170.45]]],
  [6, '2026-07-08', '2026-08-07', 'posted', 0, 'July food supplies', [['Rice, 50 kg bags', 9, 5800], ['Vegetables', 1, 100]]],
  [7, '2026-07-12', '2026-07-26', 'draft', 1, 'Office stationery', [['Files and folders', 98, 100]]],
].forEach(([n, bill_date, due_date, status, s, memo, items]) => {
  const total = round2(items.reduce((a, [, q, c]) => a + round2(q * c), 0));
  supplier_invoices.push({ id: uuid('sbl', n), school_id, supplier_id: suppliers[s].id, bill_no: `BILL-${YEAR}-${String(n).padStart(6, '0')}`, supplier_ref: `S-${200 + n}`, purchase_order_id: n === 3 ? uuid('lpo', 2) : null, bill_date, due_date, status, total, memo, created_at: at(bill_date) });
  items.forEach(([description, quantity, unit_cost]) => supplier_invoice_items.push({ id: uuid('sbi', supplier_invoice_items.length + 1), school_id, invoice_id: uuid('sbl', n), gl_account_id: account[HEAD[s]], description, quantity, unit_cost, amount: round2(quantity * unit_cost), created_at: at(bill_date) }));
  if (status !== 'draft') post(bill_date, 'ap_bill', memo, [[HEAD[s], total, 0], ['2000', 0, total]]);
});

const supplier_payments = [];
const supplier_payment_allocations = [];
[[1, 0, 2, 1, 48500, '2026-04-02', 'CHQ 000101', 'active'], [2, 1, 3, 2, 10000, '2026-05-02', 'SMP90001', 'active'], [3, 2, 1, 1, 5000, '2026-05-20', 'CHQ 000102', 'voided']].forEach(([n, s, bill, bank, amount, paid_at, reference, status]) => {
  supplier_payments.push({ id: uuid('spy', n), school_id, supplier_id: suppliers[s].id, bank_account_id: bank_accounts[bank].id, voucher_no: `PV-${YEAR}-${String(n).padStart(6, '0')}`, amount, paid_at, reference, memo: status === 'voided' ? 'Paid twice by mistake' : null, status, created_at: at(paid_at) });
  if (status === 'voided') return;
  supplier_payment_allocations.push({ id: uuid('spa', n), school_id, payment_id: uuid('spy', n), invoice_id: uuid('sbl', bill), amount, created_at: at(paid_at) });
  post(paid_at, 'ap_payment', `Paid ${suppliers[s].name}`, [['2000', amount, 0], [bank === 1 ? '1010' : '1020', 0, amount]]);
});

const purchase_order_items = [];
const purchase_orders = [[1, 0, '2026-07-06', 'open', 'August food supplies', [['Maize, 90 kg bags', 10, 4300], ['Cooking oil, 20 litres', 4, 5200]]],
  [2, 1, '2026-04-15', 'billed', 'Exam stationery', [['Printing paper, reams', 36, 650]]],
  [3, 2, '2026-06-20', 'cancelled', 'Water tank stand', [['Steel stand', 1, 38000]]]].map(([n, s, order_date, status, memo, items]) => {
  items.forEach(([description, quantity, unit_cost]) => purchase_order_items.push({ id: uuid('poi', purchase_order_items.length + 1), school_id, po_id: uuid('lpo', n), gl_account_id: null, description, quantity, unit_cost, amount: quantity * unit_cost, created_at: at(order_date) }));
  return { id: uuid('lpo', n), school_id, supplier_id: suppliers[s].id, lpo_no: `LPO-${YEAR}-${String(n).padStart(6, '0')}`, order_date, status, memo, total: items.reduce((a, [, q, c]) => a + q * c, 0), created_at: at(order_date) };
});

const expense_vouchers = [['Boda rider', 'Exam papers to the printer', 600, '5200', '2026-06-10'], ['Kiosk', 'Tea for the board meeting', 1450, '5600', '2026-06-24'], ['Plumber', 'Tap repair, kitchen', 2200, '5400', '2026-07-09']].map(([payee, description, amount, code, expense_date], i) => {
  post(expense_date, 'petty_expense', description, [[code, amount, 0], ['1000', 0, amount]]);
  return { id: uuid('pcv', i + 1), school_id, bank_account_id: bank_accounts[0].id, gl_account_id: account[code], voucher_no: `PCV-${YEAR}-${String(i + 1).padStart(6, '0')}`, payee, description, amount, expense_date, status: 'active', created_at: at(expense_date) };
});

const SALARIES = [62000, 48000, 45500, 58000, 41000, 52000, 47000, 18500];
const staff_payroll_profiles = staff.map((s, i) => ({
  id: uuid('prf', i + 1), school_id, staff_id: s.id, basic_salary: SALARIES[i], house_allowance: i < 6 ? 7500 : 2000, transport_allowance: 3000, other_allowances: i === 3 ? 4000 : 0,
  kra_pin: `A00000000${i}S`, nssf_no: `N${1000 + i}`, shif_no: `H${1000 + i}`, bank_name: 'Sample Bank', bank_account_no: `2222${i}`, mpesa_no: null, pay_grade: null, is_active: true, created_at: at('2025-01-12'), updated_at: at('2025-01-12'),
}));

const payslips = [];
const payslip_lines = [];
const payroll_runs = [[4, 'paid'], [5, 'paid'], [6, 'approved'], [7, 'draft']].map(([month, status], r) => {
  const run_id = uuid('run', r + 1);
  const lastDay = `2026-0${month}-${month === 5 ? 29 : 30}`;
  const sum = { gross: 0, nssf: 0, shif: 0, levy: 0, paye: 0, net: 0, nssfEr: 0 };
  staff_payroll_profiles.forEach((p, i) => {
    const gross = p.basic_salary + p.house_allowance + p.transport_allowance + p.other_allowances;
    const nssf = round2(Math.min(gross, 72000) * 0.06);
    const shif = round2(Math.max(300, gross * 0.0275));
    const levy = round2(gross * 0.015);
    const taxable = round2(gross - nssf - shif - levy);
    const before = round2(Math.min(taxable, 24000) * 0.1 + Math.max(0, Math.min(taxable, 32333) - 24000) * 0.25 + Math.max(0, taxable - 32333) * 0.3);
    const relief = Math.min(2400, before);
    const paye = round2(before - relief);
    const net = round2(gross - nssf - shif - levy - paye);
    const id = uuid('slp', payslips.length + 1);
    payslips.push({
      id, school_id, run_id, staff_id: p.staff_id, staff_name: staff[i].full_name, kra_pin: p.kra_pin, basic_salary: p.basic_salary, house_allowance: p.house_allowance,
      transport_allowance: p.transport_allowance, other_allowances: p.other_allowances, gross_pay: gross, nssf_employee: nssf, shif, housing_levy_employee: levy, taxable_pay: taxable,
      paye, net_pay: net, nssf_employer: nssf, housing_levy_employer: levy, paye_before_relief: before, personal_relief: relief, created_at: at(`2026-0${month}-01`),
    });
    [['earning', 'Basic salary', p.basic_salary], ['earning', 'House allowance', p.house_allowance], ['earning', 'Transport allowance', p.transport_allowance], ['earning', 'Other allowances', p.other_allowances],
      ['deduction', 'NSSF', nssf], ['deduction', 'SHIF', shif], ['deduction', 'Housing Levy', levy], ['deduction', 'PAYE', paye], ['employer', 'NSSF (employer)', nssf], ['employer', 'Housing Levy (employer)', levy],
    ].forEach(([kind, label, amount], k) => { if (amount) payslip_lines.push({ id: uuid('pln', payslip_lines.length + 1), school_id, payslip_id: id, kind, label, amount, sort_order: k + 1 }); });
    Object.entries({ gross, nssf, shif, levy, paye, net }).forEach(([k, v]) => { sum[k] = round2(sum[k] + v); });
  });
  if (status !== 'draft') {
    const label = ['April', 'May', 'June'][r];
    post(lastDay, 'payroll', `${label} payroll`, [['5000', sum.gross, 0], ['5010', round2(sum.nssf + sum.levy), 0], ['2100', 0, sum.net], ['2110', 0, sum.paye], ['2120', 0, round2(sum.nssf * 2)], ['2130', 0, sum.shif], ['2140', 0, round2(sum.levy * 2)]]);
    if (status === 'paid') post(lastDay, 'payroll_payment', `${label} salaries`, [['2100', sum.net, 0], ['1010', 0, sum.net]]);
  }
  return { id: run_id, school_id, year: YEAR, month, status, approved_at: status === 'draft' ? null : at(lastDay), paid_at: status === 'paid' ? at(lastDay, '15:00') : null, bank_account_id: status === 'paid' ? bank_accounts[1].id : null, created_at: at(`2026-0${month}-01`) };
});
const statutory_payments = [['paye', 4], ['nssf', 4]].map(([kind, period_month], i) => {
  const amount = round2(payslips.filter(p => p.run_id === uuid('run', 1)).reduce((a, p) => a + (kind === 'paye' ? p.paye : p.nssf_employee + p.nssf_employer), 0));
  post('2026-05-08', 'statutory', `${kind.toUpperCase()} for April`, [[kind === 'paye' ? '2110' : '2120', amount, 0], ['1010', 0, amount]]);
  return { id: uuid('sta', i + 1), school_id, kind, bank_account_id: bank_accounts[1].id, amount, period_year: YEAR, period_month, paid_at: '2026-05-08', reference: `KRA-${i + 1}`, status: 'active', created_at: at('2026-05-08') };
});

// Number the ledger entries by date, as the database does.
const gl_journals = journal.map((j, i) => ({ ...j, i })).sort((a, b) => (a.entry_date < b.entry_date ? -1 : a.entry_date > b.entry_date ? 1 : a.i - b.i)).map((j, n) => ({
  id: uuid('jrn', n + 1), school_id, journal_no: `JV-${YEAR}-${String(n + 1).padStart(6, '0')}`, entry_date: j.entry_date, source_type: j.source_type, source_id: null, memo: j.narration,
  posted_by: USERS.bursar.id, created_at: at(j.entry_date), lines: j.lines,
}));
const gl_journal_lines = gl_journals.flatMap((j) => j.lines.filter(([, debit, credit]) => debit || credit).map(([code, debit, credit], i) => ({
  id: `${j.id}-${i}`, school_id, journal_id: j.id, account_id: account[code], debit, credit, narration: null, created_at: j.created_at,
})));
gl_journals.forEach((j) => { delete j.lines; });

export const tables = {
  school_registrations, school_information, streams, dorms, staff, students, student_guardians, subjects, exams, marks, grading_systems, aggregation_policies,
  report_comments, teacher_assignments, class_teachers, attendance_records, voteheads, fee_categories, fee_structures, student_fee_categories, student_votehead_charges,
  student_opening_balances, student_opening_credits, fee_invoices, fee_invoice_items, fee_payments, fee_receipts, fee_payment_allocations, fee_adjustments,
  fee_bursary_awards, fee_sponsors, fee_settings, fee_audit_logs, pocket_money_txns, gl_accounts, bank_accounts, suppliers, supplier_invoices, supplier_invoice_items,
  supplier_payments, supplier_payment_allocations, purchase_orders, purchase_order_items, expense_vouchers, staff_payroll_profiles, payroll_runs, payslips, payslip_lines,
  statutory_payments, fiscal_locks: [], help_requests: [], gl_journals, gl_journal_lines,
};

// ---------------------------------------------------------- parent portal

const child = inClass('f3')[6];
const childPays = fee_payments.filter(p => p.student_id === child.id && p.status === 'active');
const childBill = [1, 2, 3].map(t => termBill(child, t).reduce((a, b) => a + b.amount, 0));
const childAid = fee_bursary_awards.filter(b => b.student_id === child.id);
const total = (rows) => rows.reduce((a, r) => a + r.amount, 0);

export const parentSession = {
  school: { name: 'Mwanga Academy' }, guardian: { name: 'Naomi Kamau', relationship: 'mother' }, year: YEAR,
  children: [{
    id: child.id, name: child.full_name, adm_no: child.adm_no, grade: 'Form 3', stream: 'East', results: [],
    fees: {
      year: YEAR, is_boarder: true, billed: childBill[0] + childBill[1] + childBill[2], billed_t1: childBill[0], billed_t2: childBill[1], billed_t3: childBill[2],
      paid: total(childPays), concessions: total(childAid), balance: childBill[0] + childBill[1] + childBill[2] - total(childPays) - total(childAid),
      concession_items: childAid.map(b => ({ date: b.created_at, label: `Bursary — ${fee_sponsors.find(s => s.id === b.sponsor_id).name}`, amount: b.amount })),
      payments: childPays.map(p => ({ id: p.id, paid_at: p.paid_at, amount: p.amount, method: p.method, reference: p.reference, receipt_no: fee_receipts.find(r => r.payment_id === p.id).receipt_no })),
    },
  }],
};
