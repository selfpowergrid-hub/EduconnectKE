import { useMemo, useState } from 'react';
import { Printer, Users } from 'lucide-react';
import ClassSelect from '../components/common/ClassSelect';
import PrintDialog from '../components/PrintDialog';
import { usePageEstimate } from '../components/PrintSizer';
import { NoResults, ResultNotes } from '../components/ResultNotes';
import { className, count, nameOf, subjectName, termNow, TERMS } from '../lib/format';
import { marksheet, shortName } from '../lib/marksheet';
import { cellSize, PAPER, printMarksheet } from '../lib/printMarksheet';
import { gradeFor, letterOf } from '../lib/results';
import { codesFor, firstClassFor } from '../lib/schoolLevels';
import { useClassResults } from '../lib/useClassResults';
import { usePrintSettings } from '../lib/usePrintSettings';
import { useWanted } from '../lib/useWanted';
import { yearsToChoose } from '../lib/years';
import { PageLink } from '../shell/Menus';
import { Button, EmptyState, Field, Section, Table, Tabs, Waiting } from '../ui';
import { Broadsheet, MarkSheet } from './MarksheetPaper';
import './Marksheets.css';

// Academics, Marksheets: a class with all its subjects on one sheet.

const TABS = [{ id: 'broadsheet', label: 'Broadsheet' }, { id: 'marks', label: 'Marks' }, { id: 'grades', label: 'Grades' }];
const ABOUT = { broadsheet: 'Marks and grades, with the best first by points.', marks: 'In percent, with the best first by total.', grades: 'With the best first by total marks.' };
const EVERY = 'all';
const WHOLE_TERM = 'term';

export default function Marksheets({ school, access, examsList, examsStatus, onReloadExams }) {
  const seesAll = access.can('academics.see');
  const codes = useMemo(() => codesFor(school.schoolType, access), [access, school.schoolType]);
  const [level, setLevel] = useState(() => { const first = firstClassFor(school.schoolType, access.classes); return codes.includes(first) ? first : codes[0]; });
  const [stream, setStream] = useState(EVERY);
  const [term, setTerm] = useState(() => termNow());
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [examId, setExamId] = useState(WHOLE_TERM);
  const [kind, setKind] = useState('broadsheet');

  const [wanted, opened] = useWanted('class');
  if (wanted) {
    opened();
    if (codes.includes(wanted.class)) { setLevel(wanted.class); setStream(EVERY); }
    if (TERMS.includes(wanted.term)) setTerm(wanted.term);
    if (Number(wanted.year)) setYear(Number(wanted.year));
  }

  const results = useClassResults({ schoolId: school.id, access, level, year, examsList, examsStatus, onReloadExams });
  const { load, learners, streams, scale, marks, info, isWhole } = results;
  // Someone who teaches a subject and is no class teacher here gets only the marks of that subject.
  const leads = isWhole || access.classes.some((one) => one.level_id === level && !one.subject_id);
  const subjects = useMemo(() => results.subjects.filter((subject) => leads || access.classes.some((one) => one.level_id === level && one.subject_id === subject.id)), [results.subjects, leads, access, level]);
  const policy = leads ? results.policy : null;
  const exams = useMemo(() => results.exams.filter((one) => one.level_id === level && one.term === term), [results.exams, level, term]);
  const exam = exams.find((one) => one.id === examId) || null;
  const sheet = useMemo(() => marksheet({ learners, stream: stream === EVERY ? null : stream, subjects, exams, exam, marks, scale, policy }), [learners, stream, subjects, exams, exam, marks, scale, policy]);

  if (!level) {
    return (
      <div className="ui">
        <EmptyState icon={Users} title="No classes are given to you yet">The school office can do that, in Teacher allocation.</EmptyState>
      </div>
    );
  }

  const streamName = (learner) => streams.find((one) => one.id === learner.stream_id)?.name || '';
  const chosen = streams.find((one) => one.id === stream)?.name || '';
  const about = { sheet, level, term, year, exam, subjects, scale, policy, streamName, kind, stream: chosen };
  const isEmpty = !sheet.totals.learners;
  return (
    <div className="ui ui-page" data-department="academics">
      <div className="ui-filters-many">
        <ClassSelect schoolType={seesAll ? school.schoolType : null} only={codes} value={level} onChange={(event) => { setLevel(event.target.value); setStream(EVERY); }} />
        {(streams.length > 0 || stream !== EVERY) && (
          <Field as="select" label="Stream" value={stream} onChange={(event) => setStream(event.target.value)}>
            <option value={EVERY}>All streams</option>
            {streams.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
          </Field>
        )}
        <Field as="select" label="Term" value={term} onChange={(event) => setTerm(event.target.value)}>{TERMS.map((one) => <option key={one}>{one}</option>)}</Field>
        <Field as="select" label="Year" value={year} onChange={(event) => setYear(Number(event.target.value))}>{yearsToChoose(year).map((one) => <option key={one}>{one}</option>)}</Field>
        <Field as="select" label="Exam" value={exam ? examId : WHOLE_TERM} onChange={(event) => setExamId(event.target.value)}>
          <option value={WHOLE_TERM}>The whole term</option>
          {exams.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
        </Field>
      </div>
      <Tabs label="What to show" tabs={TABS} value={kind} onChange={setKind}>
        {load.status !== 'ready' ? <Waiting label="Loading the marksheet" rows={8} failed={load.status === 'failed'} onRetry={load.reload} />
          : !learners.length || !subjects.length || !exams.length ? <NoResults {...{ access, level, term, subjects, learners }} />
          : isEmpty ? <EmptyState icon={Users} title={`${className(level, chosen)} has no marks in ${exam ? exam.name : term} ${year} yet`}>They show here as soon as they are entered.</EmptyState>
          : (
            <>
              {!exam && <ResultNotes {...{ access, level, term, exams, marks, isWhole }} />}
              {exam && !isWhole && <ResultNotes {...{ access, level, term, marks, isWhole }} exams={[{ ...exam, weight: 100 }]} />}
              <Section
                title={`${className(level, chosen)}, ${exam ? `${exam.name}, ` : ''}${term} ${year}`}
                description={`${ABOUT[kind]}${policy?.count_all === false ? ` Only the best subjects count${policy.min_subjects ? `, and at least ${policy.min_subjects} are needed` : ''}.` : ''}`}
                actions={<PrintSheet {...about} {...{ school, info, isWhole }} />}
              >
                <Sheet {...about} learnerPage={access.find('learner')} />
              </Section>
            </>
          )}
      </Tabs>
    </div>
  );
}

function PrintSheet(props) {
  const { kind, sheet, policy, isWhole } = props;
  const [isOpen, setIsOpen] = useState(false);
  const [settings, change] = usePrintSettings();
  const pages = usePageEstimate({ containerId: PAPER, scale: settings.scale, font: settings.font, autoPx: cellSize(kind), landscape: true, headerPx: 110, deps: [sheet, kind] });
  const note = !isWhole ? 'ONLY THE MARKS THAT THIS TEACHER HAS' : kind === 'broadsheet' && policy?.count_all === false ? 'RANKING BY POINT CLUSTER SELECTION' : '';
  return (
    <>
      <Button icon={Printer} onClick={() => setIsOpen(true)}>Print</Button>
      <PrintDialog open={isOpen} onClose={() => setIsOpen(false)} title="Print the marksheet" {...{ settings, pages }} onChange={change} onPrint={() => printMarksheet({ ...props, note, settings })} />
      <div className="paper" aria-hidden="true"><div id={PAPER}>{kind === 'broadsheet' ? <Broadsheet {...props} /> : <MarkSheet {...props} isGrades={kind === 'grades'} />}</div></div>
    </>
  );
}

const DASH = '–';

function Sheet({ kind, sheet, subjects, scale, stream, streamName, learnerPage }) {
  const isBroad = kind === 'broadsheet';
  const rows = isBroad ? sheet.byPoints : sheet.byTotal;
  const foot = isBroad ? sheet.pointTotals : sheet.totals;
  const letter = (score) => letterOf(gradeFor(scale, score));
  const cell = (score) => (score === null || score === undefined ? <>{DASH}{isBroad && <> <span className="ms-grade" /></>}</>
    : kind === 'grades' ? letter(score) : isBroad ? <>{Math.round(score)} <span className="ms-grade">{letter(score)}</span></> : Math.round(score));
  const ofRanked = (value) => (row) => (row.isFoot || row.isRanked ? value(row) : DASH);
  const right = { align: 'right' };
  const columns = [
    {
      key: 'name', label: 'Learner',
      render: (row) => (row.isFoot ? `Mean of ${count(foot.learners, 'learner')}` : (
        <>
          {learnerPage ? <PageLink page={learnerPage} open={{ learner: row.learner.id }}>{nameOf(row.learner)}</PageLink> : nameOf(row.learner)}
          <span className="ui-small">{[row.learner.adm_no, !stream && streamName(row.learner)].filter(Boolean).join(', ')}</span>
        </>
      )),
    },
    { key: 'place', label: 'Place', ...right, render: (row) => (row.isFoot ? '' : row.isRanked ? <strong>{isBroad ? row.inClass : row.place}</strong> : DASH) },
    ...(isBroad ? [{ key: 'stream', label: 'In stream', ...right, render: (row) => (row.isFoot ? '' : row.isRanked ? row.inStream : DASH) }] : []),
    ...subjects.map((subject) => ({
      key: subject.id, label: <abbr title={subjectName(subject.name)}>{shortName(subject.name)}</abbr>, ...right, render: (row) => cell(row.isFoot ? foot.subjects[subject.id] : row.scores[subject.id]),
    })),
    ...(isBroad ? [
      { key: 'points', label: 'Points', ...right, render: ofRanked((row) => (row.isFoot ? row.points.toFixed(1) : row.points)) },
      { key: 'mean', label: 'Mean', ...right, render: ofRanked((row) => row.meanPoints.toFixed(2)) },
    ] : [
      { key: 'total', label: 'Total', ...right, render: ofRanked((row) => Math.round(row.total)) },
      { key: 'mean', label: 'Mean', ...right, render: ofRanked((row) => `${Math.round(row.mean)}%`) },
    ]),
    { key: 'grade', label: 'Grade', render: (row) => (row.isFoot ? <strong>{isBroad ? foot.grade : letter(foot.mean)}</strong> : row.belowMinimum ? <span className="ui-small">Too few subjects</span> : row.isRanked ? <strong>{isBroad ? row.pointsGrade : row.grade}</strong> : DASH) },
  ];
  return <div className="ms-table"><Table label="Marksheet" columns={columns} rows={rows} rowKey={(row) => row.learner.id} total={foot && { ...foot, isFoot: true }} /></div>;
}
