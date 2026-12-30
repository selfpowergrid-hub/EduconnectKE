// The register of learners: what the window on the Learners page asks for, and how it is kept.

import { isBoarder } from './feeBalance';
import { dayOf, genderOf, nameOf } from './format';
import { deleteStudentPhoto, uploadStudentPhoto } from './imageProcessing';
import { get } from './saving';
import { supabase } from './supabase';

// Admission numbers go by their value, so 99 comes before 100.
export function byNumber(a, b) {
  const [x, y] = [Number(a), Number(b)];
  return Number.isNaN(x) || Number.isNaN(y) ? String(a || '').localeCompare(String(b || ''), undefined, { numeric: true }) : x - y;
}
export const byAdmission = (a, b) => byNumber(a.adm_no, b.adm_no);
export const byLearnerName = (a, b) => nameOf(a).localeCompare(nameOf(b));

// "2026/001 " and "2026/001" are the same admission number.
export const numberKey = (number) => String(number ?? '').trim().toLowerCase();

// Whether every word is in the name or the admission number, in any order.
export function isFoundBy(text) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  return (learner) => { const all = `${nameOf(learner)} ${learner.adm_no || ''}`.toLowerCase(); return words.every((word) => all.includes(word)); };
}

/* ---- What the window shows ---- */

// The whole name goes in first_name, and last_name stays empty. Older learners may have both.
export const formOf = (learner, { level = '', stream = '' } = {}) => ({
  name: nameOf(learner), adm_no: learner?.adm_no || '', gender: learner ? genderOf(learner) || '' : '', date_of_birth: learner?.date_of_birth || '',
  level_id: learner ? learner.level_id || '' : level, stream_id: learner ? learner.stream_id || '' : stream,
  boarding: learner && isBoarder(learner) ? 'boarder' : 'day', dorm_id: learner?.dorm_id || '',
  upi_number: learner?.upi_number || '', birth_cert_no: learner?.birth_cert_no || '', nationality: learner?.nationality || 'Kenyan',
  special_needs: learner?.special_needs || '', kcpe_score: String(learner?.kcpe_score ?? ''),
});

export const RELATIONS = { father: 'Father', mother: 'Mother', guardian: 'Guardian', other: 'Other' };

// A guardian gets their id here and not from the database. When an answer is lost on a bad
// line, saving again then changes the same row, and does not add the person twice.
export const newGuardian = (relationship = 'guardian') => ({ id: crypto.randomUUID(), relationship, full_name: '', phone: '', email: '', id_number: '' });

// rows: what the database has. phone: the number kept with the learner, from before there
// was a list of guardians.
export function guardiansOf(rows, phone) {
  if (rows.length) return rows.map(({ id, relationship, ...one }) => ({ id, relationship: relationship || 'guardian', ...Object.fromEntries(['full_name', 'phone', 'email', 'id_number'].map((key) => [key, one[key] || ''])) }));
  return phone ? [{ ...newGuardian(), phone }] : [newGuardian('father'), newGuardian('mother')];
}

const isFilled = (one) => [one.full_name, one.phone, one.email, one.id_number].some((text) => text.trim());

// What is wrong, by the name of the box. others: everyone else on the register.
export function problemsIn(form, others, isNew) {
  const wrong = {};
  const same = others.find((one) => numberKey(one.adm_no) === numberKey(form.adm_no));
  if (!form.name.trim()) wrong.name = 'Type the full name.';
  if (!form.adm_no.trim()) wrong.adm_no = 'Type the admission number.';
  else if (same) wrong.adm_no = `${nameOf(same)} has this number.`;
  if (isNew && !form.gender) wrong.gender = 'Choose one.';
  if (!form.level_id) wrong.level_id = 'Choose the class.';
  if (form.date_of_birth && form.date_of_birth >= dayOf()) wrong.date_of_birth = 'This day is still to come.';
  if (form.kcpe_score.trim() && !(/^\d+$/.test(form.kcpe_score.trim()) && Number(form.kcpe_score) <= 500)) wrong.kcpe_score = 'Type a whole number from 0 to 500.';
  return wrong;
}

/* ---- Saving ---- */

const orNull = (text) => text.trim() || null;

function rowOf(form, guardians) {
  const boards = form.boarding === 'boarder';
  return {
    first_name: form.name.trim(), last_name: '', adm_no: form.adm_no.trim(), gender: form.gender || null, date_of_birth: form.date_of_birth || null,
    level_id: form.level_id, stream_id: form.stream_id || null,
    boarding_status: boards ? 'boarder' : 'day', dorm_id: (boards && form.dorm_id) || null, // fees go by both
    upi_number: orNull(form.upi_number), birth_cert_no: orNull(form.birth_cert_no), nationality: orNull(form.nationality) || 'Kenyan',
    special_needs: orNull(form.special_needs), kcpe_score: form.kcpe_score.trim() ? Number(form.kcpe_score) : null,
    parent_phone: guardians.find((one) => one.phone.trim())?.phone.trim() || null, // where fees and the parent portal look too
  };
}

// The new ones go in before the old ones go out, so nobody is lost when the line drops.
async function saveGuardians(id, schoolId, guardians, before) {
  const rows = guardians.filter(isFilled).map((one, i) => ({
    id: one.id, school_id: schoolId, student_id: id, relationship: one.relationship,
    full_name: orNull(one.full_name), phone: orNull(one.phone), email: orNull(one.email), id_number: orNull(one.id_number), is_primary: i === 0,
  }));
  if (rows.length) await get(supabase.from('student_guardians').upsert(rows));
  const gone = before.filter((old) => !rows.some((row) => row.id === old));
  if (gone.length) await get(supabase.from('student_guardians').delete().eq('student_id', id).in('id', gone));
}

const PARTS = {
  guardians: 'The learner is saved, but the parents and guardians are not.',
  photo: 'The learner is saved, but the photo is not.',
  way: 'The learner is saved, but how they come and go is not.',
};

// Saves a learner, their guardians and their photo, in that order. Pressing Save again after
// a problem is safe: the id is made before the first try.
//   learner    as they are now, or null for a new one    id: theirs, or the one they will get
//   guardians  those in the window, or null when nobody was changed there
//   before     the ids of those in the database
//   photo      { blob } for a new one, { isRemoved } to take it away, or null
//   saveWay    saves how they come and go, or null
//   onKept     gets the row as soon as the learner is kept, also when the rest fails
export async function saveLearner({ learner, id, schoolId, form, guardians, all, before, photo, saveWay, onKept }) {
  const row = rowOf(form, all);
  const table = supabase.from('students');
  let kept = await get((learner ? table.update(row).eq('id', id) : table.upsert({ id, school_id: schoolId, ...row })).select('*, streams(name)').single());
  onKept(kept);
  let part = 'guardians';
  try {
    if (guardians) await saveGuardians(id, schoolId, guardians, before);
    part = 'photo';
    if (photo) {
      const old = kept.photo_path;
      const path = photo.blob ? await uploadStudentPhoto({ schoolId, studentId: id, blob: photo.blob }) : null;
      kept = await get(supabase.from('students').update({ photo_path: path }).eq('id', id).select('*, streams(name)').single());
      onKept(kept);
      await deleteStudentPhoto(old).catch((error) => console.error('The old photo is still there:', error)); // nobody sees it
    }
    part = 'way';
    if (saveWay) await saveWay();
  } catch (error) {
    throw Object.assign(new Error(PARTS[part], { cause: error }), { part });
  }
  return kept;
}

export async function removeLearner(learner) {
  await get(supabase.from('students').delete().eq('id', learner.id).select('id').single());
  await deleteStudentPhoto(learner.photo_path).catch((error) => console.error('The photo is still there:', error));
}
