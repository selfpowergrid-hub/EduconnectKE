import { className, count } from '../../lib/format';
import { nameOfTerm, rounded } from '../../lib/termResults';
import { Table } from '../../ui';

const outOf = (exam) => exam.total_marks || 100;

// The results of one learner in one term, with what one needs to know to read them.
//   result      from lib/termResults.js
//   levelNow    the class that the learner is in now
//   hasAverage  whether the marks of all subjects are here
export default function TermResults({ result, levelNow, yearNow, hasAverage = true }) {
  const { term, year, level, counts, exam, exams, rows, average, needs } = result;
  const when = nameOfTerm(result, yearNow);
  // One exam out of 100: its marks are the scores.
  const isSame = exams.length === 1 && outOf(exams[0]) === 100;
  const letterOf = (row) => Object.values(row.marks || {}).find((mark) => mark === 'X' || mark === 'Y');
  // A phone has no room for a column for each exam: there the marks stand under the subject.
  const below = (row) => exams.map((e) => {
    const mark = row.marks[e.id];
    return <span key={e.id} className="ui-small ui-phone-only">{e.name}: {Number.isFinite(Number(mark)) ? `${mark}/${outOf(e)}` : mark}</span>;
  });
  const columns = [
    { key: 'name', label: 'Subject', render: (row) => <>{row.name}{!isSame && row.marks && below(row)}</> },
    ...(isSame ? [] : exams.map((e) => ({
      key: e.id, label: <>{e.name}<span className="ui-small">out of {outOf(e)}</span></>, align: 'right', isWide: true, render: (row) => row.marks?.[e.id],
    }))),
    { key: 'score', label: isSame ? exams[0].name : `${exam ? exam.name : term} in %`, align: 'right', render: (row) => (row.score === null ? letterOf(row) || '–' : rounded(row.score)) },
    { key: 'grade', label: 'Grade', render: (row) => row.grade || '–' },
    ...(rows.some((row) => row.mean !== null) ? [{ key: 'mean', label: 'Class mean', align: 'right', render: (row) => (row.mean === null ? '–' : rounded(row.mean)) }] : []),
  ];

  const boxes = rows.flatMap((row) => Object.values(row.marks));
  const notes = [
    level !== levelNow && `In ${className(level)}${year === yearNow ? ', the class before this one' : ''}.`,
    exam && counts < 100 && `The exams with marks count for ${counts}% of ${when}, so the scores are those of ${exam.name} alone.`,
    exam && counts > 100 && `The exams of ${when} add up to ${counts}% in place of 100%, so the scores are those of ${exam.name} alone.`,
    hasAverage && needs > 0 && `This school gives an average from ${count(needs, 'subject')} on.`,
    boxes.includes('X') && 'X: missed the exam.',
    boxes.includes('Y') && 'Y: cheating.',
    !isSame && boxes.includes('–') && '–: no mark. It adds nothing to a term score.',
  ].filter(Boolean);
  return (
    <>
      <Table label={`Marks of ${when}`} columns={columns} rows={rows} total={hasAverage && average ? average : undefined} />
      {notes.length > 0 && <p className="ui-note">{notes.join(' ')}</p>}
    </>
  );
}
