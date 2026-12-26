// The lists of School reports: pages/SchoolReports.jsx shows them, pages/SchoolListPaper.jsx
// is how they look on paper, and excelOf() is what goes into an Excel file.

import { isBoarder } from './feeBalance';
import { className, genderOf, nameOf } from './format';

// name: on the screen. title: on paper, when nobody gives another one.
export const LISTS = [
  { id: 'students', name: 'Learners', title: 'Student List', about: 'Everyone on the register, class by class.' },
  { id: 'guardians', name: 'Parents and guardians', title: 'Parents / Guardians Directory', about: 'How to reach the family of each learner.' },
  { id: 'emergency', name: 'Emergency contacts', title: 'Emergency Contact Sheet', about: 'One person to call for each learner.' },
  { id: 'kemis', name: 'KEMIS register', title: 'KEMIS Learner Register', about: 'What the ministry asks for about each learner.' },
  { id: 'enrolment', name: 'Enrolment', title: 'Termly Enrolment Returns', about: 'How many boys, girls, boarders and day learners are in each class.' },
];

// Numbers go by their value, so 99 comes before 100.
function byNumber(a, b) {
  const [x, y] = [Number(a), Number(b)];
  return Number.isNaN(x) || Number.isNaN(y) ? String(a || '').localeCompare(String(b || ''), undefined, { numeric: true }) : x - y;
}

// codes   the classes to show, and order: all of the school, in their order
// stream  the id of the one to show, or null: all
// sort    'name' or 'adm'
export function schoolLists({ learners, guardians, streams, codes, order, stream, sort }) {
  const families = new Map();
  guardians.forEach((one) => { if (!families.has(one.student_id)) families.set(one.student_id, []); families.get(one.student_id).push(one); });
  families.forEach((list) => list.sort((a, b) => (b.is_primary ? 1 : 0) - (a.is_primary ? 1 : 0))); // whom to call first
  const streamNames = new Map(streams.map((one) => [one.id, one.name]));

  const rows = learners.filter((one) => codes.includes(one.level_id) && (!stream || one.stream_id === stream))
    .sort((a, b) => order.indexOf(a.level_id) - order.indexOf(b.level_id)
      || (sort === 'adm' ? byNumber(a.adm_no, b.adm_no) : (a.first_name || '').localeCompare(b.first_name || '')))
    .map((learner) => {
      const family = families.get(learner.id) || [];
      return {
        learner, family, stream: streamNames.get(learner.stream_id) || '', className: className(learner.level_id),
        contact: family[0] || (learner.parent_phone ? { full_name: '', phone: learner.parent_phone, relationship: 'guardian' } : null),
      };
    });

  const enrolment = codes.map((code) => {
    const pool = learners.filter((one) => one.level_id === code);
    const boys = pool.filter((one) => genderOf(one) === 'M').length;
    const girls = pool.filter((one) => genderOf(one) === 'F').length;
    const boarders = pool.filter(isBoarder).length;
    return { code, name: className(code), boys, girls, total: pool.length, boarders, day: pool.length - boarders, unknown: pool.length - boys - girls };
  }).filter((row) => row.total);
  const sum = (key) => enrolment.reduce((all, row) => all + row[key], 0);

  const captured = (has) => Math.round((rows.filter((row) => has(row.learner)).length / rows.length) * 100);
  return {
    rows, enrolment,
    total: { boys: sum('boys'), girls: sum('girls'), total: sum('total'), boarders: sum('boarders'), day: sum('day'), unknown: sum('unknown') },
    // What the register has, in percent.
    captured: rows.length ? [['UPI / Maisha Namba', (one) => one.upi_number], ['Birth Cert No', (one) => one.birth_cert_no], ['Date of Birth', (one) => one.date_of_birth], ['Gender', (one) => one.gender]].map(([label, has]) => ({ label, percent: captured(has) })) : [],
    missing: {
      guardian: rows.filter((row) => !row.family.length).length,
      phone: rows.filter((row) => !row.contact?.phone).length,
    },
  };
}

// The headings and rows of a list, for an Excel file.
export function excelOf(id, { rows, enrolment }) {
  const who = ({ learner, stream, className: of }) => [learner.adm_no, nameOf(learner), of, stream];
  if (id === 'students') {
    return { headings: ['#', 'ADM NO', 'STUDENT NAME', 'GENDER', 'CLASS', 'STREAM', 'BOARDING'], rows: rows.map((row, i) => [i + 1, ...who(row).slice(0, 2), row.learner.gender || '', row.className, row.stream, row.learner.boarding_status || '']) };
  }
  if (id === 'guardians') {
    return {
      headings: ['ADM NO', 'STUDENT', 'CLASS', 'STREAM', 'GUARDIAN', 'RELATIONSHIP', 'PHONE', 'EMAIL', 'ID NO'],
      rows: rows.flatMap((row) => (row.family.length ? row.family.map((one) => [...who(row), one.full_name || '', one.relationship || '', one.phone || '', one.email || '', one.id_number || ''])
        : [[...who(row), row.learner.parent_phone ? '(legacy phone)' : '', '', row.learner.parent_phone || '', '', '']])),
    };
  }
  if (id === 'emergency') {
    return { headings: ['ADM NO', 'STUDENT', 'CLASS', 'STREAM', 'CONTACT PERSON', 'RELATIONSHIP', 'PHONE'], rows: rows.map((row) => [...who(row), row.contact?.full_name || '', row.contact?.relationship || '', row.contact?.phone || '']) };
  }
  if (id === 'kemis') {
    return {
      headings: ['UPI / MAISHA NAMBA', 'ADM NO', 'FIRST NAME', 'LAST NAME', 'GENDER', 'DATE OF BIRTH', 'BIRTH CERT NO', 'NATIONALITY', 'GRADE', 'STREAM', 'BOARDING/DAY', 'SPECIAL NEEDS'],
      rows: rows.map(({ learner: one, stream, className: of }) => [one.upi_number || '', one.adm_no, one.first_name || '', one.last_name || '', one.gender || '', one.date_of_birth || '', one.birth_cert_no || '', one.nationality || 'Kenyan', of, stream, one.boarding_status || '', one.special_needs || 'None']),
    };
  }
  return { headings: ['GRADE', 'BOYS', 'GIRLS', 'TOTAL', 'BOARDERS', 'DAY'], rows: enrolment.map((row) => [row.name, row.boys, row.girls, row.total, row.boarders, row.day]) };
}
