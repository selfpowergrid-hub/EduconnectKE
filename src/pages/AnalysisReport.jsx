import { Bars, BarsAround } from '../components/Bars';
import { count, nameOf, percent, subjectName, TERMS } from '../lib/format';
import { shortName } from '../lib/marksheet';
import { PageLink } from '../shell/Menus';
import { Notice, Section, Table } from '../ui';

// The reports of Analysis on the screen. What is in them comes from lib/analysis.js.
//   found  what the report says
//   about  { term, before, subjects, letter, grades, streamName, withGrades, learnerPage }

const DASH = '–';
const right = { align: 'right' };
const rounded = (mean) => (mean === null ? DASH : `${Math.round(mean)}%`);
const withSign = (value) => `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value)}`;
const Letter = ({ children }) => <strong>{children === '-' ? DASH : children}</strong>;

// Several columns that do not fit are moved sideways, under names that stay (Marksheets.css).
const Wide = (props) => <div className="ms-table"><Table {...props} /></div>;
const learnerColumn = ({ learnerPage, streamName }) => ({
  key: 'name', label: 'Learner',
  render: ({ learner }) => (
    <>
      {learnerPage ? <PageLink page={learnerPage} open={{ learner: learner.id }}>{nameOf(learner)}</PageLink> : nameOf(learner)}
      <span className="ui-small">{[learner.adm_no, streamName(learner)].filter(Boolean).join(', ')}</span>
    </>
  ),
});
const ofLearner = (row) => row.learner.id;
const subjectColumn = { key: 'subject', label: 'Subject', render: (row) => subjectName(row.subject.name) };

function Merit({ found: { rows, hasEntry }, about }) {
  const { subjects, letter, withGrades } = about;
  const ranked = (value) => (row) => (row.belowMinimum ? DASH : value(row));
  return (
    <Wide label="Merit list" rows={rows} rowKey={ofLearner} columns={[
      learnerColumn(about),
      { key: 'place', label: 'Place', ...right, render: ranked((row) => <strong>{row.place}</strong>) },
      { key: 'mean', label: 'Mean', ...right, render: ranked((row) => rounded(row.mean)) },
      { key: 'grade', label: 'Grade', render: (row) => (row.belowMinimum ? <span className="ui-small">Too few subjects</span> : <Letter>{row.grade}</Letter>) },
      ...subjects.map(({ id, name }) => ({
        key: id, label: <abbr title={subjectName(name)}>{shortName(name)}</abbr>, ...right,
        render: ({ scores: { [id]: score } }) => <>{score === null ? DASH : Math.round(score)}{withGrades && <> <span className="ms-grade">{score !== null && letter(score)}</span></>}</>,
      })),
      { key: 'points', label: 'Points', ...right, render: ranked((row) => row.points) },
      { key: 'meanPoints', label: 'Mean points', ...right, render: ranked((row) => row.meanPoints.toFixed(2)) },
      { key: 'pointsGrade', label: 'By points', render: ranked((row) => row.pointsGrade) },
      ...(hasEntry ? [
        { key: 'entry', label: 'KCPE', ...right, render: (row) => row.entry || DASH },
        { key: 'added', label: 'Value added', ...right, render: (row) => (row.added === null ? DASH : withSign(Number(row.added.toFixed(1)))) },
      ] : []),
    ]} />
  );
}

function TopBottom({ found: { top, bottom }, about }) {
  const list = (title, rows) => (
    <Section level={3} title={title}>
      <Table label={title} rows={rows} rowKey={ofLearner} columns={[
        learnerColumn(about),
        { key: 'place', label: 'Place', ...right, render: (row) => row.place },
        { key: 'mean', label: 'Mean', ...right, render: (row) => rounded(row.mean) },
        { key: 'grade', label: 'Grade', render: (row) => <Letter>{row.grade}</Letter> },
      ]} />
    </Section>
  );
  return <div className="an-pair">{list('The best', top)}{list('The weakest', bottom)}</div>;
}

function Improved({ found: { before, both, up, down }, about }) {
  if (!before) return <Notice>This compares a term with the one before it. Choose Term 2 or Term 3.</Notice>;
  if (!both) return <Notice>Nobody has marks in both {before} and {about.term} yet.</Notice>;
  const list = (title, rows, none) => (
    <Section level={3} title={title}>
      {rows.length ? (
        <Table label={title} rows={rows} rowKey={ofLearner} columns={[
          learnerColumn(about),
          { key: 'then', label: before, ...right, render: (row) => `${row.then}%` },
          { key: 'now', label: about.term, ...right, render: (row) => `${row.now}%` },
          { key: 'change', label: 'Change', ...right, render: (row) => <strong>{withSign(row.change)}</strong> },
        ]} />
      ) : <p>{none}</p>}
    </Section>
  );
  return <div className="an-pair">{list('Most improved', up, `Nobody has a better mean than in ${before}.`)}{list('Most dropped', down, `Nobody has a lower mean than in ${before}.`)}</div>;
}

const Progress = ({ found: { means, subjects } }) => (
  <>
    <Bars label="Mean in each term" rows={means.map(({ term, mean }) => ({ label: term, value: mean, text: mean === null ? 'No marks yet' : rounded(mean) }))} />
    <Table label="Subjects in each term" rows={subjects.filter(({ scores }) => scores.some((score) => score !== null))} rowKey={(row) => row.subject.id} columns={[
      subjectColumn, ...TERMS.map((term, i) => ({ key: term, label: term, ...right, render: (row) => rounded(row.scores[i]) })),
    ]} />
  </>
);

const Subjects = ({ found: { rows }, about }) => (
  <Wide label="Subjects" rows={rows} rowKey={(row) => row.subject.id} columns={[
    subjectColumn,
    { key: 'entries', label: 'Learners', ...right },
    { key: 'mean', label: 'Mean', ...right, render: (row) => rounded(row.mean) },
    { key: 'grade', label: 'Grade', render: (row) => <Letter>{row.grade}</Letter> },
    ...about.grades.map((grade, i) => ({ key: `got ${grade}`, label: grade, ...right, render: (row) => row.spread[i].count || '' })),
  ]} />
);

function SubjectsAgainstMean({ found: { mean, rows } }) {
  const most = Math.max(10, ...rows.map((row) => Math.abs(row.off)));
  return (
    <>
      <p>The mean of all subjects is <strong>{rounded(mean)}</strong>.</p>
      <BarsAround label="Above or below the mean of all subjects" most={most} rows={rows.map((row) => ({ key: row.subject.id, label: subjectName(row.subject.name), value: row.off, text: `${rounded(row.mean)} (${withSign(Math.round(row.off))})` }))} />
    </>
  );
}

function Teachers({ found: { rows, isSet }, about }) {
  if (!isSet) {
    return (
      <Notice action={about.allocationPage && <PageLink page={about.allocationPage} className="ui-button ui-button-secondary ui-button-small">Open Teacher allocation</PageLink>}>
        No subject of this class has a teacher in Teacher allocation yet.
      </Notice>
    );
  }
  return (
    <Table label="Teachers" rows={rows} rowKey={(row) => row.key} columns={[
      { key: 'teacher', label: 'Teacher' },
      { key: 'subject', label: 'Subject', render: (row) => subjectName(row.subject) },
      { key: 'stream', label: 'Stream', isWide: true, render: (row) => row.stream || 'All' },
      { key: 'entries', label: 'Learners', ...right },
      { key: 'mean', label: 'Mean', ...right, render: (row) => rounded(row.mean) },
      { key: 'grade', label: 'Grade', render: (row) => <Letter>{row.grade}</Letter> },
    ]} />
  );
}

const Grades = ({ grades, total }) => (
  <Bars label="Learners with each grade" most={Math.max(1, ...grades.map((one) => one.count))} rows={grades.map((one) => ({ label: one.label, value: one.count, text: `${one.count} (${percent(one.count, total)})` }))} />
);
const Distribution = ({ found: { total, grades } }) => (
  <>
    <Grades {...{ grades, total }} />
    <p className="ui-small">{count(total, 'learner')} with a mean.</p>
  </>
);

const Streams = ({ found: { rows } }) => (
  <Bars label="Mean of each stream" rows={rows.map((row) => ({ key: row.name, label: <>{row.name}<span className="ui-small">{count(row.count, 'learner')}</span></>, value: row.mean, text: `${rounded(row.mean)} ${row.grade}` }))} />
);

const Trend = ({ found: { all, streams } }) => (
  <>
    <Bars label="Mean of the class in each term" rows={TERMS.map((term, i) => ({ label: term, value: all[i], text: all[i] === null ? 'No marks yet' : rounded(all[i]) }))} />
    {streams.length > 0 && (
      <Table label="Streams in each term" rows={streams} total={{ name: 'Whole class', means: all }} columns={[
        { key: 'name', label: 'Stream' }, ...TERMS.map((term, i) => ({ key: term, label: term, ...right, render: (row) => rounded(row.means[i]) })),
      ]} />
    )}
  </>
);

const Gender = ({ found: { groups, subjects, unknown } }) => (
  <>
    {unknown > 0 && <Notice tone="warn">{count(unknown, 'learner')} {unknown === 1 ? 'has' : 'have'} no gender on record, and {unknown === 1 ? 'is' : 'are'} left out here. It can be set on the Learners page.</Notice>}
    <Bars label="Mean of boys and girls" rows={groups.map((one) => ({ label: <>{one.label}<span className="ui-small">{count(one.count, 'learner')}</span></>, key: one.key, value: one.mean, text: one.mean === null ? 'No marks yet' : `${rounded(one.mean)} ${one.grade}` }))} />
    <Table label="Subjects" rows={subjects.filter((row) => row.M !== null || row.F !== null)} rowKey={(row) => row.subject.id} columns={[
      subjectColumn,
      { key: 'M', label: 'Boys', ...right, render: (row) => rounded(row.M) },
      { key: 'F', label: 'Girls', ...right, render: (row) => rounded(row.F) },
    ]} />
  </>
);

const Projection = ({ found: { rows, grades }, about }) => (
  <>
    <Grades grades={grades} total={rows.filter((row) => !row.belowMinimum).length} />
    <Table label="Projected grades" rows={rows} rowKey={ofLearner} columns={[
      learnerColumn(about),
      { key: 'place', label: 'Place', ...right, render: (row) => (row.belowMinimum ? DASH : <strong>{row.place}</strong>) },
      { key: 'counted', label: 'Subjects', ...right, isWide: true },
      { key: 'points', label: 'Points', ...right, render: (row) => (row.belowMinimum ? DASH : row.points) },
      { key: 'meanPoints', label: 'Mean', ...right, render: (row) => (row.belowMinimum ? DASH : row.meanPoints.toFixed(1)) },
      { key: 'grade', label: 'Grade', render: (row) => (row.belowMinimum ? <span className="ui-small">Too few subjects</span> : <Letter>{row.pointsGrade}</Letter>) },
    ]} />
  </>
);

const Comparative = ({ found: { whole, rows }, about }) => (
  <>
    <Wide label="Grades in every subject" rows={[{ ...whole, isWhole: true }, ...rows]} rowKey={(row) => (row.isWhole ? 'whole' : row.subject.id)} columns={[
      { key: 'subject', label: 'Subject', render: (row) => (row.isWhole ? 'Whole result' : subjectName(row.subject.name)) },
      { key: 'entry', label: 'Learners', ...right },
      ...about.grades.map((grade, i) => ({ key: `got ${grade}`, label: grade, ...right, render: (row) => row.spread[i].count || '' })),
      { key: 'x', label: <abbr title="Missed the exam">X</abbr>, ...right, render: (row) => row.x || '' },
      { key: 'y', label: <abbr title="Cheating">Y</abbr>, ...right, render: (row) => row.y || '' },
      { key: 'z', label: <abbr title="Too few subjects for a result">Z</abbr>, ...right, render: (row) => row.z || '' },
      { key: 'points', label: 'Mean points', ...right, render: (row) => (row.points === null ? DASH : row.points.toFixed(3)) },
      { key: 'grade', label: 'Grade', render: (row) => <Letter>{row.grade}</Letter> },
    ]} />
    <p className="ui-small">X missed the exam. Y is a case of cheating. Z sat too few subjects for a result.</p>
  </>
);

const REPORT = {
  merit: Merit, topbottom: TopBottom, improved: Improved, progress: Progress, subject: Subjects, subjectvs: SubjectsAgainstMean, teacher: Teachers,
  distribution: Distribution, streamcmp: Streams, trend: Trend, gender: Gender, projection: Projection, comparative: Comparative,
};

export default function AnalysisReport({ report, ...rest }) {
  const Report = REPORT[report.id];
  return <Report {...rest} />;
}
