import { supabase } from '../../lib/supabase';
import { answers } from '../../lib/useLoad';
import { NOT_YET } from '../../lib/useParts';
import { GRADE_CODE_TO_NAME } from '../../lib/schoolLevels';
import { className, count, inWords, subjectName } from '../../lib/format';
import { addsUp, totalWeight } from '../../lib/results';

/* ---- Mark lists: one subject of one exam, for one class ---- */

const MOST = 6; // of a teacher's own lists on Home
const nameOfList = (row) => `${className(row.level_id, row.stream)} ${subjectName(row.subject)}`;
const allLists = { page: 'academics', open: { show: 'lists' } };
const listOf = (row, term) => ({ page: 'exam-entries', open: { grade: GRADE_CODE_TO_NAME[row.level_id], subject: row.subject, stream: row.stream_id, term } });

function listsTile({ exams: begun }, setUp, { seesAll, term, classes, teaches }) {
  if (!classes.length) return { value: null, note: 'No classes are given to you yet' };
  if (!teaches) return { value: 'None', note: 'No subjects are given to you' }; // only a class teacher
  if (!begun.length) {
    const names = new Set(setUp.map((exam) => exam.name)).size;
    return { ...(!seesAll && { label: 'Exams' }), value: count(names, 'exam'), note: names ? `set up for ${term}, no marks yet` : `set up for ${term}`, open: undefined };
  }
  const all = begun.reduce((sum, exam) => sum + exam.lists, 0);
  const done = begun.reduce((sum, exam) => sum + exam.with_marks, 0);
  if (seesAll) return { value: `${done} of ${all}`, note: 'mark lists have marks' };
  return all > done
    ? { value: count(all - done, 'list'), note: `without marks for ${term}` }
    : { value: 'None', note: `All your lists for ${term} have marks` };
}

function missingLists({ exams, missing }, { seesAll, term }) {
  const left = exams.reduce((sum, exam) => sum + exam.lists - exam.with_marks, 0);
  if (!left) return [];
  if (!seesAll) {
    const rows = left > MOST ? missing.slice(0, MOST - 1) : missing;
    return [
      ...rows.map((row) => ({ id: `${row.exam_id} ${row.subject_id} ${row.stream_id}`, title: `Enter ${nameOfList(row)}`, note: row.exam, button: 'Enter marks', ...listOf(row, term) })),
      ...(left > rows.length ? [{ id: 'more', title: `${left - rows.length} more lists have no marks yet`, note: term, button: 'See them', ...allLists }] : []),
    ];
  }
  const [first] = missing;
  if (left === 1) return [{ id: 'lists', title: `${nameOfList(first)} has no marks yet`, note: [first.exam, first.teacher].filter(Boolean).join(', '), button: 'Open', ...listOf(first, term) }];
  const behind = [...new Set(exams.filter((exam) => exam.lists > exam.with_marks).map((exam) => exam.name))];
  return [{ id: 'lists', title: `${left} mark lists have no marks yet`, note: behind.length > 3 ? `In ${behind.length} exams` : inWords(behind), button: 'See who', ...allLists }];
}

const enteredLists = ({ recent }, { term, weekAgo }) => recent
  .filter((row) => row.at && new Date(row.at) >= new Date(weekAgo))
  .map((row) => ({ id: `${row.exam_id} ${row.subject_id} ${row.stream_id}`, at: row.at, title: `${count(row.marks, 'mark')} entered for ${nameOfList(row)}, ${row.exam}`, ...listOf(row, term) }));

/* ---- Results are only right when the exams of a class add up to 100% ---- */

function wrongWeights(setUp, { term, classes }) {
  const wrong = classes
    .map((id) => ({ id, exams: setUp.filter((exam) => exam.level_id === id) }))
    .filter(({ exams }) => exams.length)
    .filter(({ exams }) => !addsUp(exams))
    .map(({ id, exams }) => ({ id, total: totalWeight(exams) }));
  if (!wrong.length) return [];
  return [{
    id: 'weights',
    title: `Exam weights do not add up to 100% in ${count(wrong.length, 'class', 'classes')}`,
    note: `${term}: ${inWords(wrong.map(({ id, total }) => `${GRADE_CODE_TO_NAME[id]} ${total}%`))}`,
    button: 'Change them', page: 'exams', open: { grade: GRADE_CODE_TO_NAME[wrong[0].id], term },
  }];
}

const marks = {
  id: 'marks',
  needs: 'academics.own',
  tiles: [{ id: 'lists', label: 'Marks to enter', main: true, ...allLists }],
  async ask(about) {
    const { schoolId, year, term, can, classes } = about;
    const what = { ...about, seesAll: can('academics.see') };
    const { lists, exams } = await answers({
      lists: supabase.rpc('get_mark_lists', { p_school_id: schoolId, p_year: year, p_term: term }),
      exams: supabase.from('exams').select('name, level_id, weight').eq('school_id', schoolId).eq('term', term),
    });
    const setUp = (exams || []).filter((exam) => classes.includes(exam.level_id));
    if (!lists) return { tiles: { lists: NOT_YET } };
    return {
      tiles: { lists: listsTile(lists, setUp, what) },
      needs: [...missingLists(lists, what), ...(can('academics.setup') ? wrongWeights(setUp, about) : [])],
      news: enteredLists(lists, about),
    };
  },
};

export default [marks];
