// What is on the report cards of a class, as plain facts: pages/ReportCardPaper.jsx draws a
// card from them, and lib/printCards.js writes those of a whole class.
//
//   const cards = reportCards({ ...results, level, term, year, shown, staff, comments, fees });
//   cards.resultOf(learner)   { rows, total, mean, grade, belowMinimum } for a list
//   cards.cardOf(learner)     all of one card
//
//   results   from useClassResults(), with the marks of all years, for the trend
//   shown     the learners of the stream that is chosen: the best mark is the best of them
//   staff     from classStaff()
//   comments  rows of report_comments
//   fees      { balances: from feeBalances() }, or null: no fees on the card

import { forStream } from './classStaff';
import { TERMS } from './format';
import { renderCommentTokens, resolveComment } from './reportComments';
import { gradeFor, gradeScaleFor, letterOf, markFinder, meanOf, mostPoints, pointsOf, termScore } from './results';
import { GRADE_CODE_TO_NAME } from './schoolLevels';

/* ---- The trend: points and grade of each term, over all the classes of a level ---- */

const FORMS = [['f1', 'Form 1'], ['f2', 'Form 2'], ['f3', 'Form 3'], ['f4', 'Form 4']];
const BANDS = [['pp1', 'pp2'], ['g1', 'g2', 'g3', 'g4', 'g5', 'g6'], ['g7', 'g8', 'g9'], ['g10', 'g11', 'g12']]
  .map((codes) => codes.map((code) => [code, GRADE_CODE_TO_NAME[code]]));
const bandOf = (level) => [...BANDS, FORMS].find((band) => band.some(([code]) => code === level)) || [[level, level]];

// How the chart is drawn, in dots. term, entry: the bar of a term, and of the mark that
// someone came in with.
export const CHART = { height: 150, slot: 34, bar: 20, term: '#6B7280', entry: '#B4B8C4' };
export const shortGrade = (label) => label.replace('Grade ', 'Gr ');
export const signed = (value) => (value === null ? '—' : `${value < 0 ? '' : '+'}${value.toFixed(1)}`);
export const shillings = (amount) => `KES ${Math.round(amount).toLocaleString()}`;

// Bars and grades stand on the same ladder of points, so the top of a bar is at its grade.
function chartOf(learner, trend, scale) {
  const all = scale.map((g) => g.points || 0);
  const lowest = Math.min(...all);
  const part = (points) => Math.min(1, Math.max(0, (points - lowest) / Math.max(1, Math.max(...all) - lowest)));
  const height = (points) => Math.max(6, Math.round(part(points) * CHART.height));
  const band = bandOf(learner.level_id);
  // Someone who repeats a class has a term twice: the last one counts.
  const slots = {};
  trend.forEach((period) => { slots[`${period.level} ${period.term}`] = period; });
  const slot = (code, n) => slots[`${code} Term ${n}`];
  const entry = learner.kcpe_score ? gradeFor(scale, (learner.kcpe_score / 500) * 100).points ?? lowest : null;
  return {
    band, slot,
    label: `${band[0][1]} – ${band.at(-1)[1]}`,
    groups: band.map(([code, label]) => ({ label, terms: [1, 2, 3].map((n) => ({ term: n, h: slot(code, n) ? height(slot(code, n).mean) : 0 })) })),
    axis: [...scale].sort((a, b) => (b.points || 0) - (a.points || 0)).map((g) => ({ label: g.grade || g.code || '', bottom: part(g.points || 0) * 100 })),
    kcpeH: entry === null ? 0 : height(entry),
  };
}

/* ---- Positions ---- */

// Shared places: 1, 2, 2, 4. scores: { id, score }. Gives id -> place.
function places(scores) {
  const sorted = [...scores].sort((a, b) => b.score - a.score);
  const found = {};
  sorted.forEach(({ id, score }, i) => {
    const before = sorted[i - 1];
    found[id] = before && Math.round(before.score) === Math.round(score) ? found[before.id] : i + 1;
  });
  return found;
}

const initialsOf = (name) => name
  .replace(/\b(mr|mrs|ms|miss|dr|prof|rev|fr|sr)\.?\s*/gi, ' ')
  .trim().split(/[\s.]+/).filter(Boolean).map((word) => word[0].toUpperCase()).slice(0, 3).join('');

export function reportCards({ level, learners, shown, streams, subjects, allSubjects, exams: allExams, grades, scale, policy, marks, isWhole, term, year, staff, comments, fees }) {
  const exams = allExams.filter((exam) => exam.level_id === level && exam.term === term);
  const wordsFor = (grade) => grade.description || grade.label || ''; // set on the Grading page
  const groupOf = new Map(allSubjects.map((one) => [one.id, one.subject_group || 1]));

  // The marks of each year have a finder of their own: markIn[2026](learner, exam, subject).
  const byYear = {};
  marks.forEach((mark) => { (byYear[Number(mark.year)] ||= []).push(mark); });
  const markIn = Object.fromEntries(Object.entries(byYear).map(([one, some]) => [one, markFinder(some, allExams)]));
  const markOf = markIn[year] || (() => undefined);

  /* The scores of this term. Only the subjects that a learner has a mark in are on the card. */
  const results = new Map(learners.map((learner) => {
    const rows = subjects.map((subject) => ({
      subject,
      score: termScore(exams, (exam) => markOf(learner.id, exam.id, subject.id)),
      marks: exams.map((exam) => markOf(learner.id, exam.id, subject.id)?.score ?? '-'),
    })).filter((row) => row.score !== null);
    const { mean, total, belowMinimum, counted } = meanOf(policy, rows.map((row) => ({ score: row.score, group: groupOf.get(row.subject.id) })));
    return [learner.id, { rows, mean, total, belowMinimum, counted, hasMarks: rows.length > 0, grade: gradeFor(scale, mean) }];
  }));

  const rowOf = (learner, subject) => results.get(learner.id).rows.find((row) => row.subject === subject);
  const ofSubject = new Map(subjects.map((subject) => {
    const scores = learners.map((learner) => ({ id: learner.id, score: rowOf(learner, subject)?.score ?? null })).filter((one) => one.score !== null);
    return [subject, { places: places(scores), outOf: scores.length, best: Math.max(0, ...shown.map((learner) => rowOf(learner, subject)?.score || 0)) }];
  }));

  const placesAmong = (some) => {
    const found = places(some.map(({ id }) => ({ id, ...results.get(id) })).filter((one) => one.hasMarks && !one.belowMinimum).map(({ id, total }) => ({ id, score: total })));
    return ({ id }) => (found[id] ? `${found[id]} / ${some.length}` : '—');
  };
  const inClass = placesAmong(learners);
  const inStream = new Map(streams.map((stream) => [stream.id, placesAmong(learners.filter((one) => one.stream_id === stream.id))]));

  /* The terms with marks, also of the classes before this one. */
  const periods = new Map(); // learner -> key -> the subjects with marks
  const about = {}; // key -> { key, year, term, level }
  const placeOf = new Map(allExams.map((exam) => [exam.id, exam]));
  marks.forEach((mark) => {
    const exam = placeOf.get(mark.exam_id);
    if (!exam) return;
    const key = `${mark.year} ${exam.term} ${exam.level_id}`;
    about[key] ||= { key, year: Number(mark.year), term: exam.term, level: exam.level_id };
    if (!periods.has(mark.student_id)) periods.set(mark.student_id, {});
    ((periods.get(mark.student_id))[key] ||= new Set()).add(mark.subject_id);
  });
  // The class is worked out once for each term, not again for every card.
  const known = {};
  const classIn = (key) => (known[key] ||= (() => {
    const { year: when, term: which, level: where } = about[key];
    const those = allExams.filter((exam) => exam.level_id === where && exam.term === which);
    const theirs = gradeScaleFor(grades, where);
    return new Map(learners.map((learner) => {
      const entries = [...(periods.get(learner.id)?.[key] || [])]
        .map((subject) => ({ score: termScore(those, (exam) => markIn[when](learner.id, exam.id, subject)), group: groupOf.get(subject) || 1 }))
        .filter((entry) => entry.score !== null);
      const { counted } = meanOf(policy, entries);
      return [learner.id, counted.length ? pointsOf(theirs, counted) : null];
    }));
  })());
  const trendOf = (learner) => Object.keys(periods.get(learner.id) || {}).map((key) => about[key])
    .filter((period) => bandOf(learner.level_id).some(([code]) => code === period.level))
    .sort((a, b) => a.year - b.year || TERMS.indexOf(a.term) - TERMS.indexOf(b.term))
    .map((period) => {
      const all = classIn(period.key);
      const mine = all.get(learner.id);
      if (!mine) return null;
      const others = [...all.values()].filter(Boolean);
      return { ...period, ...mine, place: 1 + others.filter((one) => one.points > mine.points).length, outOf: others.length };
    }).filter(Boolean);

  /* The remarks at the bottom: those of the school for the mean grade, with the learner's own details in them. */
  function remarksOf(learner, { rows, mean, grade, belowMinimum, hasMarks }) {
    if (!hasMarks) return { teacher: '', principal: '' };
    if (belowMinimum) return { teacher: `Sat fewer than the minimum ${policy.min_subjects} subjects required for grading.`, principal: '' };
    const best = rows.reduce((a, b) => (b.score > a.score ? b : a));
    const weak = rows.reduce((a, b) => (b.score < a.score ? b : a));
    const details = { name: (learner.first_name || '').trim().split(' ')[0] || 'The student', grade: letterOf(grade), mean, best: best.subject.name, weak: weak.subject.name };
    const choose = (role) => resolveComment(comments, { role, band: letterOf(grade), classCode: level, studentId: learner.id });
    const [teacher, principal] = ['class_teacher', 'principal'].map(choose);
    return { teacher: teacher ? renderCommentTokens(teacher, details) : wordsFor(grade), principal: principal ? renderCommentTokens(principal, details) : '' };
  }

  // What is owed up to this term, and what the next one costs.
  function feesOf(learner) {
    const now = TERMS.indexOf(term) + 1;
    const billed = (n) => fees.balances.effectiveRowsFor(learner).reduce((sum, row) => sum + Number(row[`t${n}`]), 0);
    const later = [1, 2, 3].filter((n) => n > now).map(billed);
    const owed = fees.balances.balanceFor(learner) - later.reduce((sum, one) => sum + one, 0);
    return { owed, next: later[0] || 0, total: Math.max(0, owed + (later[0] || 0)) };
  }

  const withEntry = learners.filter((one) => one.kcpe_score);
  function cardOf(learner) {
    const result = results.get(learner.id);
    const { rows, total, mean, grade, belowMinimum, counted, hasMarks } = result;
    const points = pointsOf(scale, counted);
    const trend = trendOf(learner);
    const isGraded = hasMarks && !belowMinimum;
    const remarks = remarksOf(learner, result);
    return {
      learner, exams,
      stream: streams.find((one) => one.id === learner.stream_id)?.name || '—',
      place: { inClass: isWhole ? inClass(learner) : null, inStream: learner.stream_id ? inStream.get(learner.stream_id)(learner) : '—' },
      rows: rows.map(({ subject, score, marks: own }) => {
        const { places: found, outOf, best } = ofSubject.get(subject);
        const reached = gradeFor(scale, score);
        return {
          id: subject.id, name: subject.name, marks: own, score: Math.round(score), grade: letterOf(reached), words: wordsFor(reached), best: Math.round(best),
          place: `${found[learner.id]}/${outOf}`,
          teacher: initialsOf((forStream(staff.filter((one) => one.subject_id === subject.id), learner.stream_id) || staff.find((one) => one.subject_id === subject.id))?.full_name || ''),
        };
      }),
      total: isGraded ? Math.round(total) : '—',
      grade: isGraded ? letterOf(grade) : '—',
      mean: isGraded ? `${Math.round(mean)}%` : '—',
      words: !hasMarks ? 'No marks this term.' : belowMinimum ? remarks.teacher : wordsFor(grade),
      points: { text: isGraded ? `${points.points} ${points.grade}` : '—', most: points.most },
      entry: learner.kcpe_score ? {
        place: `${1 + withEntry.filter((one) => one.kcpe_score > learner.kcpe_score).length} / ${withEntry.length}`,
        // Value added: how far the mean of points is above the mark that someone came in with.
        added: !hasMarks ? null : (points.mean / mostPoints(scale)) * 100 - (learner.kcpe_score / 500) * 100,
      } : null,
      trend: trend.length ? chartOf(learner, trend, scale) : null,
      fees: fees && feesOf(learner),
      remarks,
      classTeacher: forStream(staff.filter((one) => !one.subject_id), learner.stream_id)?.full_name || '',
    };
  }

  return { exams, cardOf, resultOf: (learner) => results.get(learner.id) };
}
