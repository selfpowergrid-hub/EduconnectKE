// From marks to scores, means and grades: one calculation for the whole app.
//
// Report cards, marksheets, Analysis and the learner page use it, and the database function
// get_class_means() (migration 20261225100000) follows it step by step, so that a class
// mean on the overview is the class mean on the Analysis page. Change one, change both.

import { defaultGradesFor } from '../data/schoolDefaults';
import { applyAggregationPolicy } from './aggregation';
import { GRADE_CODE_TO_NAME, levelOfClass } from './schoolLevels';

// Finds one mark among many: const markOf = markFinder(marks, exams); markOf(learner, exam, subject)
// A class has thousands of marks, and a page that goes through all of them for each learner,
// subject and exam freezes.
// There can be two for one exam: when its term or class is changed, the marks stay under the
// old one, and a mark that is typed again is stored beside it. The one typed again counts.
export function markFinder(marks, exams) {
  const placeOf = new Map(exams.map((exam) => [exam.id, `${exam.term} ${exam.level_id}`]));
  const found = new Map();
  marks.forEach((mark) => {
    const key = `${mark.student_id} ${mark.exam_id} ${mark.subject_id}`;
    if (!found.has(key) || placeOf.get(mark.exam_id) === `${mark.term} ${mark.level_id}`) found.set(key, mark);
  });
  return (learnerId, examId, subjectId) => found.get(`${learnerId} ${examId} ${subjectId}`);
}

// X (missed) and Y (cheating) are kept as marks without a score.
const hasScore = (mark) => mark?.score !== null && mark?.score !== undefined;

const percentOf = (mark, exam) => {
  const outOf = exam.total_marks || 100;
  return outOf > 0 ? ((mark?.score || 0) / outOf) * 100 : 0;
};

// One subject over the exams of a term: each percentage times the weight of its exam.
// An exam without a mark adds nothing, so before the last exam of a term this is low.
// null when there is no mark at all. markIn(exam) gives the mark, or undefined.
export function termScore(exams, markIn) {
  let any = false;
  const score = exams.reduce((sum, exam) => {
    const mark = markIn(exam);
    if (hasScore(mark)) any = true;
    return sum + percentOf(mark, exam) * ((exam.weight || 0) / 100);
  }, 0);
  return any ? score : null;
}

// One subject in one exam on its own, whatever the weight.
export const examScore = (exam, mark) => (hasScore(mark) ? percentOf(mark, exam) : null);

// The mean to show for one class, or for one subject in a class, in one term: { mean, exam }.
// It is the mean of the whole term (exam null) once the exams with marks add up to 100%.
// Before that it is the mean of the last of them on its own. null when there is none.
//   rows   of get_class_means(), for this class or subject and this term
//   exams  of this class and term, in their order
export function meanToShow(rows, exams) {
  const begun = exams.filter((exam) => rows.some((row) => row.exam_id === exam.id));
  const exam = addsUp(begun) ? null : begun.at(-1);
  const row = begun.length && rows.find((one) => (one.exam_id || null) === (exam?.id || null));
  return row ? { mean: row.mean, exam } : null;
}

// The weights are kept as numbers, and in older schools as text such as "30%".
export const weightOf = (exam) => parseFloat(exam.weight) || 0;
export const totalWeight = (exams) => Math.round(exams.reduce((sum, exam) => sum + weightOf(exam), 0));
export const addsUp = (exams) => totalWeight(exams) === 100;

// A learner's mean. entries: [{ score, group }], one for each subject with a score.
// policy: the school's counting rules for the class, or null. Someone below the minimum
// number of subjects has a mean here, but gets no grade and is left out of class means.
export function meanOf(policy, entries) {
  const { counted, belowMinimum } = applyAggregationPolicy(policy, entries);
  const total = counted.reduce((a, e) => a + e.score, 0);
  return { mean: counted.length ? total / counted.length : 0, total, belowMinimum, counted };
}

// The grades of a class, highest first: those saved for the class, or else for its
// level, or else the ones that come with the app. rows: grading_systems of the school.
export function gradeScaleFor(rows, classCode) {
  const level = rows.filter(g => g.school_level === levelOfClass(classCode));
  const scale = [
    rows.filter(g => g.school_grade === GRADE_CODE_TO_NAME[classCode]),
    level.filter(g => g.school_grade === 'All' || !g.school_grade),
    level,
    defaultGradesFor(classCode),
  ].find(some => some.length);
  return [...scale].sort((a, b) => (b.min_score || 0) - (a.min_score || 0));
}

export const gradeFor = (scale, percent) => scale.find(g => percent >= (g.min_score || 0)) || { grade: '-', points: 0 };
export const letterOf = (grade) => grade?.grade || grade?.code || '-';

// The grade that goes with a mean of points, such as 9.6: that of 10, or else the nearest.
export function gradeOfPoints(scale, points) {
  const off = (g) => Math.abs((g.points || 0) - points);
  return scale.find(g => g.points === Math.round(points)) || scale.reduce((best, g) => (best && off(best) <= off(g) ? best : g), null);
}

// The points of the subjects that count: { points, mean, grade, most }. counted: from meanOf().
export function pointsOf(scale, counted) {
  const points = counted.reduce((sum, { score }) => sum + (gradeFor(scale, score).points || 0), 0);
  const mean = counted.length ? points / counted.length : 0;
  return { points, mean, grade: counted.length ? letterOf(gradeOfPoints(scale, mean)) : '-', most: counted.length * mostPoints(scale) };
}
export const mostPoints = (scale) => Math.max(1, ...scale.map(g => g.points || 0));

// The mean of some numbers, or null when there is none.
export const meanOfAll = (values) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);

// Shared places: 1, 2, 2, 4. rows come highest first; keyOf(row) is what they are ranked by.
export function rank(rows, keyOf, field) {
  rows.forEach((row, i) => {
    row[field] = i && keyOf(rows[i - 1]) === keyOf(row) ? rows[i - 1][field] : i + 1;
  });
}
