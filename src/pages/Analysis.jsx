import { useMemo, useState } from 'react';
import { FileSpreadsheet, Printer, TrendingUp, Users } from 'lucide-react';
import ClassSelect from '../components/common/ClassSelect';
import PrintDialog from '../components/PrintDialog';
import { usePageEstimate } from '../components/PrintSizer';
import { NoResults, ResultNotes } from '../components/ResultNotes';
import { classAnalysis, isFor, REPORTS } from '../lib/analysis';
import { classStaff } from '../lib/classStaff';
import { saveExcel } from '../lib/excel';
import { className, nameOf, subjectName, termNow, TERMS } from '../lib/format';
import { printReport, REPORT_CELL } from '../lib/printReport';
import { letterOf } from '../lib/results';
import { codesFor, firstClassFor } from '../lib/schoolLevels';
import { answer, together, useLoad } from '../lib/useLoad';
import { useClassResults } from '../lib/useClassResults';
import { usePrintSettings } from '../lib/usePrintSettings';
import { useWanted } from '../lib/useWanted';
import { yearsToChoose } from '../lib/years';
import { Button, EmptyState, Field, Section, Switch, useToast, Waiting } from '../ui';
import AnalysisPaper from './AnalysisPaper';
import AnalysisReport from './AnalysisReport';
import './Analysis.css';
import './Marksheets.css';

// Academics, Analysis: how a class, a subject or a learner is doing.

const EVERY = 'all';
const PAPER = 'analysis-print';
const ALL = REPORTS.flatMap((group) => group.reports);

export default function Analysis({ school, access, examsList, examsStatus, onReloadExams }) {
  const seesAll = access.can('academics.see');
  const codes = useMemo(() => codesFor(school.schoolType, access), [access, school.schoolType]);
  const [level, setLevel] = useState(() => { const first = firstClassFor(school.schoolType, access.classes); return codes.includes(first) ? first : codes[0]; });
  const [stream, setStream] = useState(EVERY);
  const [term, setTerm] = useState(() => termNow());
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [chosen, setChosen] = useState('merit');
  const [who, setWho] = useState(null); // the learner whose progress is shown
  const [withGrades, setWithGrades] = useState(true);

  // The overview opens one class, in one term.
  const [wanted, opened] = useWanted('class');
  if (wanted) {
    opened();
    if (codes.includes(wanted.class)) { setLevel(wanted.class); setStream(EVERY); }
    if (TERMS.includes(wanted.term)) setTerm(wanted.term);
    if (Number(wanted.year)) setYear(Number(wanted.year));
  }

  const results = useClassResults({ schoolId: school.id, access, level, year, examsList, examsStatus, onReloadExams });
  const [staff, setStaff] = useState([]);
  const staffLoad = useLoad(level ? `${school.id} ${level}` : null, () => answer(classStaff(school.id, level)), (rows) => setStaff(rows || []));
  const load = together(results.load, staffLoad);

  const { learners, streams, exams, marks, scale, info, isWhole, leads } = results;
  const { subjects, policy } = results.own;
  const report = ALL.find((one) => one.id === chosen && isFor(one, level, leads)) || ALL[0];
  const ofStream = report.everyStream ? EVERY : stream;
  const shown = useMemo(() => learners.filter((one) => ofStream === EVERY || one.stream_id === ofStream), [learners, ofStream]);
  const analysis = useMemo(() => classAnalysis({ level, learners, shown, streams, subjects, exams, marks, scale, policy, staff }), [level, learners, shown, streams, subjects, exams, marks, scale, policy, staff]);
  const found = useMemo(() => analysis.report(report.id, { term, who }), [analysis, report, term, who]);

  if (!level) {
    return (
      <div className="ui">
        <EmptyState icon={Users} title="No classes are given to you yet">The school office can do that, in Teacher allocation.</EmptyState>
      </div>
    );
  }

  const examsIn = (one) => exams.filter((exam) => exam.level_id === level && exam.term === one);
  // The terms that this report is made from.
  const terms = (report.isYear ? TERMS : report.id === 'improved' ? [found.before, term] : [term]).filter((one) => one && examsIn(one).length);
  const begun = terms.filter(analysis.hasMarks);
  const streamOf = (learner) => streams.find((one) => one.id === learner.stream_id)?.name || '';
  const streamName = streams.find((one) => one.id === ofStream)?.name;
  const when = report.isYear ? String(year) : `${term} ${year}`;
  const about = { report, found, term, year, subjects: analysis.subjects, letter: analysis.letter, grades: scale.map(letterOf), withGrades, streamName: streamOf };
  const scope = [className(level), streamName || 'All Streams', !report.isYear && term, year, !isWhole && 'Only the marks that this teacher has'].filter(Boolean).join(' · ');
  return (
    <div className="ui ui-page" data-department="academics">
      <div className="ui-filters-many">
        <div className="ui-filter-long">
          <Field as="select" label="Report" value={report.id} onChange={(event) => setChosen(event.target.value)}>
            {REPORTS.map(({ group, reports }) => (
              <optgroup key={group} label={group}>
                {reports.filter((one) => isFor(one, level, leads)).map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
              </optgroup>
            ))}
          </Field>
        </div>
        <ClassSelect schoolType={seesAll ? school.schoolType : null} only={codes} value={level} onChange={(event) => { setLevel(event.target.value); setStream(EVERY); }} />
        {!report.everyStream && (streams.length > 0 || stream !== EVERY) && (
          <Field as="select" label="Stream" value={stream} onChange={(event) => setStream(event.target.value)}>
            <option value={EVERY}>All streams</option>
            {streams.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
          </Field>
        )}
        {!report.isYear && <Field as="select" label="Term" value={term} onChange={(event) => setTerm(event.target.value)}>{TERMS.map((one) => <option key={one}>{one}</option>)}</Field>}
        <Field as="select" label="Year" value={year} onChange={(event) => setYear(Number(event.target.value))}>{yearsToChoose(year).map((one) => <option key={one}>{one}</option>)}</Field>
        {report.id === 'progress' && found.learner && (
          <div className="ui-filter-long">
            <Field as="select" label="Learner" value={found.learner.id} onChange={(event) => setWho(event.target.value)}>
              {shown.map((one) => <option key={one.id} value={one.id}>{one.adm_no} {nameOf(one)}</option>)}
            </Field>
          </div>
        )}
      </div>
      {load.status !== 'ready' ? <Waiting label="Loading the report" rows={8} failed={load.status === 'failed'} onRetry={load.reload} />
        : !shown.length || !subjects.length || !terms.length ? <NoResults {...{ access, level, subjects }} term={report.isYear ? String(year) : term} learners={shown} />
        : !begun.length ? <EmptyState icon={TrendingUp} title={`${className(level, streamName)} has no marks in ${when} yet`}>The report shows here as soon as they are entered.</EmptyState>
        : (
          <>
            {begun.map((one, i) => <ResultNotes key={one} {...{ access, level, marks }} term={one} exams={examsIn(one)} isWhole={isWhole || i > 0} />)}
            <Section
              title={`${report.id === 'progress' ? nameOf(found.learner) : report.name}, ${className(level, report.id === 'progress' ? streamOf(found.learner) : streamName)}, ${when}`}
              description={report.about}
              actions={(
                <>
                  {report.id === 'merit' && <span className="an-option"><Switch on={withGrades} label="Grades beside the marks" onChange={setWithGrades} />Grades</span>}
                  {report.id === 'merit' && <MeritFile {...about} name={`Merit list ${className(level, streamName)} ${when}`} />}
                  <PrintReport {...about} {...{ school, info, scope }} />
                </>
              )}
            >
              <div className="an-body">
                <AnalysisReport {...{ report, found }} about={{ ...about, learnerPage: access.find('learner'), allocationPage: access.can('academics.setup') && access.find('teacher-allocations') }} />
              </div>
            </Section>
          </>
        )}
    </div>
  );
}

function PrintReport(props) {
  const { report, found, withGrades } = props;
  const [isOpen, setIsOpen] = useState(false);
  const [settings, change] = usePrintSettings();
  const isWide = Boolean(report.isWide);
  const pages = usePageEstimate({ containerId: PAPER, scale: settings.scale, font: settings.font, autoPx: REPORT_CELL(isWide), landscape: isWide, deps: [isOpen, found, withGrades] });
  const isEmpty = report.id === 'improved' && !found.both; // nothing to put on paper
  return (
    <>
      <Button icon={Printer} disabled={isEmpty} onClick={() => setIsOpen(true)}>Print</Button>
      <PrintDialog open={isOpen} onClose={() => setIsOpen(false)} title={`Print: ${report.name}`} {...{ settings, pages }} onChange={change} onPrint={() => printReport({ from: PAPER, title: report.title, isWide, settings })} />
      {isOpen && <div className="paper" aria-hidden="true"><div id={PAPER}><AnalysisPaper {...props} /></div></div>}
    </>
  );
}

function MeritFile({ name, found: { rows, hasEntry }, subjects, letter, withGrades, streamName }) {
  const say = useToast();
  const [isBusy, setIsBusy] = useState(false);
  const save = async () => {
    setIsBusy(true);
    try {
      await saveExcel({
        name, sheet: 'Merit List',
        headings: ['POS', 'ADM', 'NAME', 'STREAM', ...subjects.flatMap((one) => (withGrades ? [subjectName(one.name), `${subjectName(one.name)} Grd`] : [subjectName(one.name)])), 'PTS', 'M.SC', 'M.GRD', 'MEAN %', 'GRADE', ...(hasEntry ? ['KCPE', 'V.A.P'] : [])],
        rows: rows.map((row) => {
          const ranked = (value) => (row.belowMinimum ? '' : value);
          return [
            row.belowMinimum ? '—' : row.place, row.learner.adm_no, nameOf(row.learner), streamName(row.learner),
            ...subjects.flatMap(({ id }) => { const score = row.scores[id]; const mark = score === null ? '' : Math.round(score); return withGrades ? [mark, score === null ? '' : letter(score)] : [mark]; }),
            ranked(row.points), ranked(Number(row.meanPoints.toFixed(2))), ranked(row.pointsGrade), ranked(Math.round(row.mean)), row.belowMinimum ? 'BELOW MIN' : row.grade,
            ...(hasEntry ? [row.entry || '', row.added === null ? '' : Number(row.added.toFixed(2))] : []),
          ];
        }),
      });
    } catch (error) {
      console.error('The Excel file was not made:', error);
      say('The file was not made. Check your internet connection, then try again.', 'bad');
    }
    setIsBusy(false);
  };
  return <Button icon={FileSpreadsheet} disabled={isBusy} onClick={save}>Excel</Button>;
}
