// The marksheet of a class: pages/Marksheets.jsx shows it, and pages/MarksheetPaper.jsx is
// how it looks on paper.

import { examScore, gradeFor, gradeOfPoints, letterOf, markFinder, meanOf, pointsOf, termScore } from './results';

const meanOfAll = (values) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);

// Shared places: 1, 2, 2, 4. rows come highest first; keyOf(row) is what they are ranked by.
function rank(rows, keyOf, field) {
  rows.forEach((row, i) => {
    row[field] = i && keyOf(rows[i - 1]) === keyOf(row) ? rows[i - 1][field] : i + 1;
  });
}

// learners  of the whole class. The positions on the broadsheet are among all of them
// stream    the id of the one to show, or null: all
// exams     of the class in this term, and exam: one of them alone, or null: the whole term
export function marksheet({ learners, stream, subjects, exams, exam, marks, scale, policy }) {
  const markOf = markFinder(marks, exams);
  const scoreOf = (learner, subject) => (exam
    ? examScore(exam, markOf(learner.id, exam.id, subject.id))
    : termScore(exams, (one) => markOf(learner.id, one.id, subject.id)));
  const isShown = ({ learner }) => !stream || learner.stream_id === stream;

  const all = learners.map((learner) => {
    const scores = Object.fromEntries(subjects.map((subject) => [subject.id, scoreOf(learner, subject)]));
    const entries = subjects.filter((subject) => scores[subject.id] !== null).map((subject) => ({ score: scores[subject.id], group: subject.subject_group || 1 }));
    const { total, mean, belowMinimum, counted } = meanOf(policy, entries);
    const points = pointsOf(scale, counted);
    return { learner, scores, sat: entries.length, total, mean, belowMinimum, isRanked: entries.length > 0 && !belowMinimum, grade: letterOf(gradeFor(scale, mean)), points: points.points, meanPoints: points.mean, pointsGrade: points.grade };
  });

  // Marks and grades: by the total, among the learners who are shown.
  const byTotal = all.filter(isShown).sort((a, b) => (b.belowMinimum ? -1 : b.total) - (a.belowMinimum ? -1 : a.total));
  rank(byTotal.filter((row) => row.isRanked), (row) => Math.round(row.total), 'place');
  const withMarks = byTotal.filter((row) => row.sat);

  // The broadsheet: by points, and then by the mean of the points. Only who has a mark is on it.
  const key = (row) => Math.round((row.points + row.meanPoints / 1000) * 100) / 100;
  const byPoints = all.filter((row) => row.sat).sort((a, b) => a.belowMinimum - b.belowMinimum || (b.points + b.meanPoints / 1000) - (a.points + a.meanPoints / 1000));
  const ranked = byPoints.filter((row) => row.isRanked);
  rank(ranked, key, 'inClass');
  new Set(ranked.map((row) => row.learner.stream_id)).forEach((id) => rank(ranked.filter((row) => row.learner.stream_id === id), key, 'inStream'));
  const points = byPoints.filter(isShown);

  return {
    byTotal,
    byPoints: points,
    // Under each subject: the mean of those who sat it. At the end: that of the class.
    totals: {
      subjects: Object.fromEntries(subjects.map(({ id }) => [id, meanOfAll(byTotal.map((row) => row.scores[id]).filter((score) => score !== null))])),
      total: meanOfAll(withMarks.map((row) => row.total)),
      mean: meanOfAll(withMarks.map((row) => row.mean)),
      learners: withMarks.length,
    },
    pointTotals: footOf(points.filter((row) => row.isRanked), subjects, scale),
  };
}

// The foot of the broadsheet leaves out marks of 0, as schools asked for.
function footOf(rows, subjects, scale) {
  if (!rows.length) return null;
  const meanPoints = meanOfAll(rows.map((row) => row.meanPoints));
  return {
    subjects: Object.fromEntries(subjects.map(({ id }) => [id, meanOfAll(rows.map((row) => Math.round(row.scores[id] ?? 0)).filter((score) => score > 0))])),
    points: meanOfAll(rows.map((row) => row.points)),
    meanPoints, grade: letterOf(gradeOfPoints(scale, meanPoints)), learners: rows.length,
  };
}

export const shortName = (name = '') => (name.length > 5 ? name.slice(0, 4) : name).toUpperCase();
