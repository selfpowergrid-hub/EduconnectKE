// The results of one learner, term by term. The page of a learner and the parent portal both
// make them here, so parents see the same scores, grades and average as the school.

import { TERMS, count, subjectName } from './format';
import { addsUp, examScore, gradeFor, gradeScaleFor, meanOf, termScore, totalWeight, weightOf } from './results';

const MOST = 6; // terms: two years
const LETTERS = { missed: 'X', cheating: 'Y' };
const inBox = (mark) => (mark ? LETTERS[mark.status] ?? mark.score : null) ?? '–';

export const isMark = (mark) => mark.score !== null || !!mark.status;

// The latest terms with marks, last first. A mark keeps the year and the class it was given
// in, so last year's results stay those of last year's class.
export function termsWith(marks) {
  const terms = new Map();
  marks.forEach(({ year, term, level_id: level }) => {
    const id = `${year} ${term} ${level}`;
    terms.set(id, { id, year: Number(year), term, level });
  });
  return [...terms.values()]
    .sort((a, b) => b.year - a.year || TERMS.indexOf(b.term) - TERMS.indexOf(a.term))
    .slice(0, MOST);
}

// facts: { marks, exams, subjects, grades, policies, means }
//   marks   all of this learner, without empty ones (isMark)
//   means   { '2026 g8': { classes, subjects } }, as get_class_means() gives them. They also
//           say which exams the class has begun
export const resultsOf = (terms, facts) => {
  const exams = facts.exams.map((exam) => ({ ...exam, weight: weightOf(exam) }));
  return terms.map((term) => resultOf(term, { ...facts, exams })).filter((result) => result.rows.length && result.exams.length);
};

// The results of one term. The scores are those of the whole term once its exams add up to
// 100%. Before that they are those of the last exam (exam): a term score adds nothing for
// an exam that is still to come, so it would look far too low.
function resultOf({ id, year, term, level }, { marks, exams, subjects, grades, policies, means }) {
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

/* ---- In words ---- */

// "Term 2", and "Term 2 2025" when it is not of this year.
export const nameOfTerm = ({ term, year }, thisYear) => (year === thisYear ? term : `${term} ${year}`);
export const rounded = (score) => `${Math.round(score)}%`;

// What the scores are of: "CAT 1", or "CAT 1, Term 1" when that term is over. now: { year, term }
export function whatOf(result, now) {
  const when = nameOfTerm(result, now.year);
  if (!result.exam) return when;
  return when === now.term ? result.exam.name : `${result.exam.name}, ${when}`;
}

// For a tile: the average, and what it is of.
export function tileOf(result, now) {
  const { average, needs } = result;
  const what = whatOf(result, now);
  const subjects = count(result.subjects, 'subject');
  if (needs) return { value: subjects, note: `with marks, ${what}. An average needs ${needs}` };
  if (!average) return { value: null, note: `No scores in ${what}` };
  return { value: rounded(average.score), note: `${what}, average of ${subjects}` };
}
