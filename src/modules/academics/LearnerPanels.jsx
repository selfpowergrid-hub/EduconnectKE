import { useState } from 'react';
import { ClipboardList } from 'lucide-react';
import { className, count, longDate } from '../../lib/format';
import { PageLink } from '../../shell/Menus';
import { EmptyState, Section, Table, Tabs } from '../../ui';
import { nameOfTerm, rounded } from './words';

// What the page of a learner shows for Academics. The figures come from learner.js.

const outOf = (exam) => exam.total_marks || 100;

export function Marks({ figures: results, about, find }) {
  const { learner, isAdmin, year } = about;
  const [chosen, setChosen] = useState(results[0]?.id);
  const result = results.find((one) => one.id === chosen) || results[0];
  const card = find('reports');
  const description = isAdmin ? undefined : 'Only the subjects that you teach this class.';
  if (!result) {
    return (
      <Section title="Marks" description={description}>
        <EmptyState icon={ClipboardList} title="No marks yet">They show here as soon as they are entered.</EmptyState>
      </Section>
    );
  }
  // Report cards are made for the class that a learner is in now.
  const open = card && result.level === learner.level_id && { learner: learner.id, class: result.level, term: result.term, year: result.year };
  return (
    <Section
      title="Marks" description={description}
      actions={open && <PageLink page={card} open={open} className="ui-button ui-button-secondary ui-button-small">Report card</PageLink>}
    >
      {results.length > 1 ? (
        <Tabs label="Term" tabs={results.map((one) => ({ id: one.id, label: nameOfTerm(one, year) }))} value={result.id} onChange={setChosen}>
          <Results result={result} about={about} />
        </Tabs>
      ) : <Results result={result} about={about} />}
    </Section>
  );
}

function Results({ result, about }) {
  const { term, year, level, counts, exam, exams, rows, average, needs } = result;
  const when = nameOfTerm(result, about.year);
  // One exam out of 100: its marks are the scores.
  const isSame = exams.length === 1 && outOf(exams[0]) === 100;
  const letterOf = (row) => Object.values(row.marks || {}).find((mark) => mark === 'X' || mark === 'Y');
  const columns = [
    { key: 'name', label: 'Subject' },
    ...(isSame ? [] : exams.map((e) => ({
      key: e.id, label: <>{e.name}<span className="ui-small">out of {outOf(e)}</span></>, align: 'right', render: (row) => row.marks?.[e.id],
    }))),
    { key: 'score', label: isSame ? exams[0].name : `${exam ? exam.name : term} in %`, align: 'right', render: (row) => (row.score === null ? letterOf(row) || '–' : rounded(row.score)) },
    { key: 'grade', label: 'Grade', render: (row) => row.grade || '–' },
    ...(rows.some((row) => row.mean !== null) ? [{ key: 'mean', label: 'Class mean', align: 'right', render: (row) => (row.mean === null ? '–' : rounded(row.mean)) }] : []),
  ];

  const boxes = rows.flatMap((row) => Object.values(row.marks));
  const notes = [
    level !== about.learner.level_id && `In ${className(level)}${year === about.year ? ', the class before this one' : ''}.`,
    exam && counts < 100 && `The exams with marks count for ${counts}% of ${when}, so the scores are those of ${exam.name} alone.`,
    exam && counts > 100 && `The exams of ${when} add up to ${counts}% in place of 100%, so the scores are those of ${exam.name} alone.`,
    about.isAdmin && needs > 0 && `This school gives an average from ${count(needs, 'subject')} on.`,
    boxes.includes('X') && 'X: missed the exam.',
    boxes.includes('Y') && 'Y: cheating.',
    !isSame && boxes.includes('–') && '–: no mark. It adds nothing to a term score.',
  ].filter(Boolean);
  return (
    <>
      <Table label={`Marks of ${when}`} columns={columns} rows={rows} total={about.isAdmin && average ? average : undefined} />
      {notes.length > 0 && <p className="lr-note">{notes.join(' ')}</p>}
    </>
  );
}

const SHOWN = 5; // days of one kind, the latest first

export function Attendance({ figures, about, find }) {
  const { learner, term } = about;
  const page = find('attendance');
  const kinds = [['Present', figures.present], ['Late', figures.late], ['Absent', figures.absent]];
  return (
    <Section
      title="Attendance" description={term}
      actions={page && <PageLink page={page} open={{ class: learner.level_id, stream: learner.stream_id }} className="ui-button ui-button-secondary ui-button-small">Register</PageLink>}
    >
      {!figures.marked ? <p className="ui-lead">This learner is not in any register of this term yet.</p> : (
        <dl className="lr-facts">
          {kinds.map(([name, days]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>
                {count(days.length, 'day')}
                {name !== 'Present' && days.length > 0 && (
                  <span className="ui-small">{days.slice(0, SHOWN).map((day) => longDate(day)).join(', ')}{days.length > SHOWN && ` and ${days.length - SHOWN} more`}</span>
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </Section>
  );
}
