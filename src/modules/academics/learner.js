import { supabase } from '../../lib/supabase';
import { answer, answerFor, answers } from '../../lib/useLoad';
import { TERMS, count, percent, subjectName } from '../../lib/format';
import { addsUp, examScore, gradeFor, gradeScaleFor, meanOf, termScore, totalWeight, weightOf } from '../../lib/results';
import { nameOfTerm, rounded } from './words';
import { Attendance, Marks } from './LearnerPanels';

/* ---- Marks: the latest terms in which this learner has any ---- */

const MOST = 6; // terms: two years
const LETTERS = { missed: 'X', cheating: 'Y' };
const isMark = (mark) => mark.score !== null || !!mark.status;
const inBox = (mark) => (mark ? LETTERS[mark.status] ?? mark.score : null) ?? '–';

// A mark keeps the year and the class it was given in, so last year's results stay those of
// last year's class.
function termsWith(marks) {
  const terms = new Map();
  marks.forEach(({ year, term, level_id: level }) => {
    const id = `${year} ${term} ${level}`;
    terms.set(id, { id, year: Number(year), term, level });
  });
  return [...terms.values()]
    .sort((a, b) => b.year - a.year || TERMS.indexOf(b.term) - TERMS.indexOf(a.term))
    .slice(0, MOST);
}

// The results of one term. The scores are those of the whole term once its exams add up to
// 100%. Before that they are those of the last exam (exam): a term score adds nothing for
// an exam that is still to come, so it would look far too low.
function resultsOf({ id, year, term, level }, { marks, exams, subjects, grades, policies, means }) {
  const own = marks.filter((m) => Number(m.year) === year && m.term === term && m.level_id === level);
  const theirs = means[`${year} ${level}`] || { classes: [], subjects: [] };

  // An exam has begun when anyone in the class has a mark in it.
  const begun = exams.filter((e) => e.level_id === level && e.term === term
    && [...own, ...theirs.classes, ...theirs.subjects].some((row) => row.exam_id === e.id));
  const exam = addsUp(begun) ? null : begun.filter((e) => own.some((m) => m.exam_id === e.id)).at(-1);
  const meanFor = (row) => row.term === term && (row.exam_id || null) === (exam?.id || null);

  const scale = gradeScaleFor(grades, level);
  const gradeOf = (score) => { const { grade, code } = gradeFor(scale, score); return grade || code; };
  const rows = subjects.filter((subject) => own.some((m) => m.subject_id === subject.id))
    .sort((a, b) => (a.subject_group || 1) - (b.subject_group || 1) || a.name.localeCompare(b.name))
    .map((subject) => {
      const markIn = (e) => own.find((m) => m.subject_id === subject.id && m.exam_id === e.id);
      const score = exam ? examScore(exam, markIn(exam)) : termScore(begun, markIn);
      return {
        id: subject.id, name: subjectName(subject.name), group: subject.subject_group || 1, score,
        marks: Object.fromEntries(begun.map((e) => [e.id, inBox(markIn(e))])),
        grade: score === null ? null : gradeOf(score),
        mean: theirs.subjects.find((row) => meanFor(row) && row.subject_id === subject.id)?.mean ?? null,
      };
    });

  const policy = policies.find((p) => p.level_category === level) || null;
  const { mean, belowMinimum, counted } = meanOf(policy, rows.filter((row) => row.score !== null));
  return {
    id, year, term, level, exam, rows, exams: begun, counts: totalWeight(begun),
    subjects: counted.length,
    needs: belowMinimum ? policy.min_subjects : 0, // subjects, before there is an average
    average: counted.length && !belowMinimum
      ? { id: 'average', name: 'Average', score: mean, grade: gradeOf(mean), mean: theirs.classes.find(meanFor)?.mean ?? null }
      : null,
  };
}

const marks = {
  id: 'marks',
  place: 2,
  label: 'Marks',
  isWide: true,

  async ask({ learner, schoolId }) {
    const got = await answer(supabase.from('marks').select('*').eq('student_id', learner.id).order('year', { ascending: false }));
    if (!got) return null;
    const all = got.filter(isMark);
    const terms = termsWith(all);
    if (!terms.length) return [];
    const levels = [...new Set(terms.map((t) => t.level))];
    // The database knows the class means of the class that someone is in now.
    const years = [...new Set(terms.filter((t) => t.level === learner.level_id).map((t) => t.year))];
    const [rows, subjects, ...means] = await Promise.all([
      answers({
        exams: supabase.from('exams').select('*').eq('school_id', schoolId).in('level_id', levels)
          .order('display_order', { ascending: true, nullsFirst: false }).order('created_at', { ascending: true }),
        grades: supabase.from('grading_systems').select('*').eq('school_id', schoolId),
        policies: supabase.from('aggregation_policies').select('*').eq('school_id', schoolId).in('level_category', levels),
      }),
      answerFor([...new Set(all.map((m) => m.subject_id))], (some) => supabase.from('subjects').select('*').in('id', some)),
      ...years.map((year) => answer(supabase.rpc('get_class_means', { p_school_id: schoolId, p_year: year, p_level_id: learner.level_id }))),
    ]);
    const facts = {
      marks: all, subjects,
      exams: (rows.exams || []).map((e) => ({ ...e, weight: weightOf(e) })),
      grades: rows.grades || [],
      policies: rows.policies || [],
      means: Object.fromEntries(years.map((year, i) => [`${year} ${learner.level_id}`, means[i]])),
    };
    return terms.map((term) => resultsOf(term, facts)).filter((result) => result.rows.length && result.exams.length);
  },

  tile([latest], { isAdmin, year, term }) {
    if (!latest) return { value: null, note: 'No marks yet' };
    const { exam, rows, average, needs } = latest;
    const when = nameOfTerm(latest, year);
    const what = !exam ? when : when === term ? exam.name : `${exam.name}, ${when}`;
    if (!isAdmin) {
      // A teacher has the marks of their own subjects only, so an average of those says little.
      const own = rows.filter((row) => row.score !== null);
      if (!own.length) return { value: null, note: `No scores in ${what}` };
      if (own.length > 2) return { value: count(own.length, 'subject'), note: `that you teach have marks, ${what}` };
      return { value: own.map((row) => rounded(row.score)).join(' and '), note: `${own.map((row) => row.name).join(' and ')}, ${what}` };
    }
    if (needs) return { value: count(latest.subjects, 'subject'), note: `with marks, ${what}. An average needs ${needs}` };
    if (!average) return { value: null, note: `No scores in ${what}` };
    return { value: rounded(average.score), note: `${what}, average of ${count(latest.subjects, 'subject')}` };
  },

  Panel: Marks,
};

/* ---- Attendance: this term, which goes by the calendar ---- */

const attendance = {
  id: 'attendance',
  place: 3,
  label: 'Attendance',

  async ask({ learner, termStart, today }) {
    const rows = await answer(supabase.from('attendance_records').select('att_date, status')
      .eq('student_id', learner.id).gte('att_date', termStart).lte('att_date', today).order('att_date', { ascending: false }));
    if (!rows) return null;
    const days = (status) => rows.filter((row) => row.status === status).map((row) => row.att_date);
    return { marked: rows.length, present: days('present'), late: days('late'), absent: days('absent') };
  },

  tile({ marked, absent }) {
    if (!marked) return { value: null, note: 'No register yet this term' };
    const here = marked - absent.length;
    return { value: percent(here, marked), note: absent.length ? `here on ${here} of ${count(marked, 'day')} this term` : `here on all ${count(marked, 'day')} this term` };
  },

  Panel: Attendance,
};

export default [marks, attendance];
