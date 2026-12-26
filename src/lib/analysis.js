// What the Analysis page finds out about a class: pages/Analysis.jsx shows it, and
// pages/AnalysisPaper.jsx is how it looks on paper. The scores, means and grades are those of
// lib/results.js, so they are the same as on report cards and marksheets.

import { genderOf, TERMS } from './format';
import { gradeFor, gradeOfPoints, letterOf, markFinder, meanOf, meanOfAll, mostPoints, pointsOf, rank, termScore } from './results';

// name: on the screen. title: on paper. isWide: the paper lies on its side.
//   isYear        about all terms of the year
//   everyStream   about all streams beside each other
//   needsAll      says nothing to someone who has the marks of only some subjects
export const REPORTS = [
  { group: 'Learners', reports: [
    { id: 'merit', name: 'Merit list', title: 'Class Merit List (Rank Order)', about: 'Everyone with marks, with the best mean first.', isWide: true },
    { id: 'topbottom', name: 'Top and bottom', title: 'Top & Bottom Performers', about: 'The best and the weakest means.' },
    { id: 'improved', name: 'Most improved, most dropped', title: 'Most Improved / Most Dropped', about: 'Whose mean changed most since the term before.' },
    { id: 'progress', name: 'Progress of one learner', title: 'Individual Student Progress', about: 'The mean, and each subject, in every term of the year.', isYear: true },
  ] },
  { group: 'Subjects', reports: [
    { id: 'subject', name: 'Subjects, best first', title: 'Subject Performance Analysis', about: 'The mean of each subject, and how many got each grade.' },
    { id: 'subjectvs', name: 'Subjects above and below the mean', title: 'Subject vs Mean of All Subjects', about: 'How far each subject is above or below the mean of all of them.', needsAll: true },
    { id: 'teacher', name: 'Teachers', title: 'Teacher / Allocation Performance', about: 'The mean of what each teacher teaches, as set in Teacher allocation.' },
  ] },
  { group: 'Class and streams', reports: [
    { id: 'distribution', name: 'How many got each grade', title: 'Grade Distribution Summary', about: 'By the mean of each learner.' },
    { id: 'streamcmp', name: 'Streams compared', title: 'Stream Comparison', about: 'The mean of each stream.', everyStream: true },
    { id: 'trend', name: 'Term by term', title: 'Class Mean Trend', about: 'The mean of the class and its streams in every term of the year.', isYear: true, everyStream: true },
  ] },
  { group: 'Across the class', reports: [
    { id: 'gender', name: 'Boys and girls', title: 'Gender Analysis', about: 'Their means, for the term and in each subject.' },
    { id: 'projection', name: 'KCSE projection', title: 'KCSE / KSSEA Projection (Form 3/4)', about: 'The mean grade each learner would get, going by this term.', needsAll: true, only: ['f3', 'f4'] },
    { id: 'comparative', name: 'Grades in every subject', title: 'Comparative Exam Analysis', about: 'Entries, grades, missed exams and mean points, laid out like KCSE results.', isWide: true },
  ] },
];

export const isFor = (report, level, leads) => (!report.only || report.only.includes(level)) && (leads || !report.needsAll);

// Everything about one class in one year. Each report is worked out when it is asked for.
//   learners  of the class, and shown: those of the stream that is chosen
//   exams     of the whole school, with numeric weights
//   staff     from classStaff()
export function classAnalysis({ level, learners, shown, streams, subjects: some, exams, marks, scale, policy, staff }) {
  const subjects = [...some].sort((a, b) => (a.subject_group || 1) - (b.subject_group || 1) || a.name.localeCompare(b.name));
  const letter = (percent) => (percent === null ? '-' : letterOf(gradeFor(scale, percent)));
  const letterOfPoints = (points) => letterOf(gradeOfPoints(scale, points));
  const spread = (percents) => scale.map((g) => ({ label: letterOf(g), count: percents.filter((one) => gradeFor(scale, one) === g).length }));
  const best = (a, b) => (b.mean || 0) - (a.mean || 0);

  // A mark counts only in the class and the term that it was saved for, as in get_class_means().
  const terms = {};
  const inTerm = (term) => (terms[term] ||= (() => {
    const those = exams.filter((exam) => exam.level_id === level && exam.term === term);
    const markOf = markFinder(marks.filter((mark) => mark.term === term && mark.level_id === level), those);
    const results = new Map(learners.map((learner) => {
      const scores = Object.fromEntries(subjects.map(({ id }) => [id, termScore(those, (exam) => markOf(learner.id, exam.id, id))]));
      const entries = subjects.filter(({ id }) => scores[id] !== null).map((subject) => ({ score: scores[subject.id], group: subject.subject_group || 1 }));
      const { mean, belowMinimum, counted } = meanOf(policy, entries);
      const points = pointsOf(scale, counted);
      return [learner.id, { learner, scores, sat: entries.length, mean, belowMinimum, grade: letter(entries.length ? mean : null), counted: counted.length, points: points.points, meanPoints: points.mean, pointsGrade: points.grade }];
    }));
    // X (missed) or Y (cheating), for a subject without a score.
    const whyNot = (learner, subject) => {
      const status = those.map((exam) => markOf(learner.id, exam.id, subject.id)?.status).find((one) => one === 'missed' || one === 'cheating');
      return status && (status === 'missed' ? 'X' : 'Y');
    };
    return { results, whyNot };
  })());

  // The learners with marks, best mean first. Who sat too few subjects comes last, without a place.
  function merit(pool, term) {
    const { results } = inTerm(term);
    const rows = pool.map((learner) => ({ ...results.get(learner.id) })).filter((row) => row.sat)
      .sort((a, b) => (b.belowMinimum ? -1 : b.mean) - (a.belowMinimum ? -1 : a.mean));
    rank(rows.filter((row) => !row.belowMinimum), (row) => Math.round(row.mean), 'place');
    return rows;
  }
  const ranked = (pool, term) => merit(pool, term).filter((row) => !row.belowMinimum);
  function group(pool, term) {
    const rows = ranked(pool, term);
    const mean = meanOfAll(rows.map((row) => row.mean));
    return { count: rows.length, mean, grade: letter(mean) };
  }
  const scoresIn = (pool, subject, term) => pool.map((learner) => inTerm(term).results.get(learner.id).scores[subject] ?? null).filter((score) => score !== null);
  function subjectRows(term) {
    return subjects.map((subject) => {
      const scores = scoresIn(shown, subject.id, term);
      const mean = meanOfAll(scores);
      return { subject, entries: scores.length, mean, grade: letter(mean), spread: spread(scores) };
    }).filter((row) => row.entries).sort(best);
  }

  const reports = {
    merit({ term }) {
      // Value added: how far the mean of points is above the mark that someone came in with.
      const rows = merit(shown, term).map((row) => ({ ...row, entry: row.learner.kcpe_score || null, added: row.learner.kcpe_score ? (row.meanPoints / mostPoints(scale)) * 100 - (row.learner.kcpe_score / 500) * 100 : null }));
      return { rows, hasEntry: rows.some((row) => row.entry) };
    },
    topbottom({ term }) {
      const rows = ranked(shown, term);
      const most = Math.min(5, Math.ceil(rows.length / 2) || 5);
      return { most, top: rows.slice(0, most), bottom: rows.slice(-most).reverse() };
    },
    improved({ term }) {
      const before = TERMS[TERMS.indexOf(term) - 1] || null;
      if (!before) return { before };
      const rows = shown.map((learner) => {
        const [then, now] = [before, term].map((one) => inTerm(one).results.get(learner.id));
        // The change is that between the two numbers beside it, so it adds up on paper.
        return then.sat && now.sat ? { learner, then: Math.round(then.mean), now: Math.round(now.mean), exact: now.mean - then.mean } : null;
      }).filter(Boolean).map((row) => ({ ...row, change: row.now - row.then })).sort((a, b) => b.exact - a.exact);
      return { before, both: rows.length, up: rows.filter((row) => row.change > 0).slice(0, 8), down: rows.filter((row) => row.change < 0).slice(-8).reverse() };
    },
    progress({ who }) {
      const learner = shown.find((one) => one.id === who) || shown[0] || null;
      if (!learner) return { learner };
      const of = (term) => inTerm(term).results.get(learner.id);
      return {
        learner,
        means: TERMS.map((term) => ({ term, mean: of(term).sat ? of(term).mean : null })),
        subjects: subjects.map((subject) => ({ subject, scores: TERMS.map((term) => of(term).scores[subject.id]) })),
      };
    },
    subject: ({ term }) => ({ rows: subjectRows(term) }),
    subjectvs({ term }) {
      const rows = subjectRows(term);
      const mean = meanOfAll(rows.map((row) => row.mean));
      return { mean, rows: rows.map((row) => ({ ...row, off: row.mean - mean })) };
    },
    teacher({ term }) {
      const lessons = staff.filter((one) => one.subject_id);
      return {
        isSet: lessons.length > 0,
        rows: lessons.map((one) => {
          const scores = scoresIn(one.stream_id ? shown.filter((learner) => learner.stream_id === one.stream_id) : shown, one.subject_id, term);
          const mean = meanOfAll(scores);
          return {
            key: `${one.full_name} ${one.subject_id} ${one.stream_id}`, teacher: one.full_name, subject: subjects.find((subject) => subject.id === one.subject_id)?.name || '—',
            stream: one.stream_id ? streams.find((stream) => stream.id === one.stream_id)?.name || '—' : null, entries: scores.length, mean, grade: letter(mean),
          };
        }).filter((row) => row.entries).sort(best),
      };
    },
    distribution({ term }) {
      const rows = ranked(shown, term);
      return { total: rows.length, grades: spread(rows.map((row) => row.mean)) };
    },
    streamcmp: ({ term }) => ({
      rows: [...streams, { id: null, name: 'No stream' }]
        .map(({ id, name }) => ({ id, name, ...group(learners.filter((learner) => (learner.stream_id || null) === id), term) }))
        .filter((row) => row.count).sort(best),
    }),
    trend() {
      const means = (pool) => TERMS.map((term) => group(pool, term).mean);
      return { all: means(learners), streams: streams.map(({ id, name }) => ({ id, name, means: means(learners.filter((learner) => learner.stream_id === id)) })) };
    },
    gender({ term }) {
      const pools = { M: shown.filter((one) => genderOf(one) === 'M'), F: shown.filter((one) => genderOf(one) === 'F') };
      return {
        groups: [['M', 'Boys'], ['F', 'Girls']].map(([key, label]) => ({ key, label, ...group(pools[key], term) })),
        subjects: subjects.map((subject) => ({ subject, M: meanOfAll(scoresIn(pools.M, subject.id, term)), F: meanOfAll(scoresIn(pools.F, subject.id, term)) })),
        unknown: shown.length - pools.M.length - pools.F.length,
      };
    },
    projection({ term }) {
      const byPoints = (row) => Math.round(row.meanPoints * 100) / 100;
      const rows = merit(shown, term).sort((a, b) => a.belowMinimum - b.belowMinimum || b.meanPoints - a.meanPoints);
      const graded = rows.filter((row) => !row.belowMinimum);
      rank(graded, byPoints, 'place');
      return {
        rows, least: policy?.min_subjects || 7,
        grades: scale.map((g) => ({ label: letterOf(g), count: graded.filter((row) => row.pointsGrade === letterOf(g)).length })),
      };
    },
    // The table that schools know from KCSE: one row for the whole result, and one for each
    // subject. Z (no aggregate, because of too few subjects) is only in the first.
    comparative({ term }) {
      const { whyNot } = inTerm(term);
      const line = (scores, points, reasons) => {
        const mean = meanOfAll(points);
        return { entry: scores.length, spread: spread(scores), x: reasons.filter((one) => one === 'X').length, y: reasons.filter((one) => one === 'Y').length, points: mean, grade: mean === null ? '-' : letterOfPoints(mean) };
      };
      const all = merit(shown, term);
      const graded = all.filter((row) => !row.belowMinimum);
      const absent = shown.filter((learner) => !all.some((row) => row.learner.id === learner.id));
      return {
        whole: {
          ...line(graded.map((row) => row.mean), graded.map((row) => row.meanPoints), absent.map((learner) => {
            const reasons = subjects.map((subject) => whyNot(learner, subject));
            return reasons.includes('Y') ? 'Y' : reasons.find(Boolean);
          })),
          z: all.length - graded.length,
        },
        rows: subjects.map((subject) => {
          const scores = scoresIn(shown, subject.id, term);
          const without = shown.filter((learner) => (inTerm(term).results.get(learner.id).scores[subject.id] ?? null) === null);
          return { subject, ...line(scores, scores.map((score) => gradeFor(scale, score).points || 0), without.map((learner) => whyNot(learner, subject))) };
        }),
      };
    },
  };

  return {
    subjects, letter,
    report: (id, wanted) => reports[id](wanted),
    hasMarks: (term) => shown.some((learner) => inTerm(term).results.get(learner.id).sat),
  };
}
