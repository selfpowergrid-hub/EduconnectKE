import { useEffect, useRef, useState } from 'react';
import { CalendarCheck, ChartColumn, ClipboardList, GraduationCap, School, Users } from 'lucide-react';
import { getClassesByType } from '../data/mockData';
import { supabase } from '../lib/supabase';
import { answer, answerFor, useLoad } from '../lib/useLoad';
import { useWanted } from '../lib/useWanted';
import { isSchoolDay } from '../lib/registers';
import { addsUp, meanToShow, totalWeight, weightOf } from '../lib/results';
import { GRADE_CODE_TO_NAME, byClass } from '../lib/schoolLevels';
import { TERMS, className, count, dayOf, inWords, longDate, subjectName, termNow } from '../lib/format';
import { PageLink } from '../shell/Menus';
import { Badge, EmptyState, Section, StatTile, Table, Tabs, Waiting } from '../ui';

const MOST = 8; // rows of a table, before "Show all"
const TERM_TABS = TERMS.map((term) => ({ id: term, label: term }));
const sum = (rows, of) => rows.reduce((total, row) => total + of(row), 0);

// Figures from the database, and how they are loading: { status, reload, figures }.
// figures is null when the database does not have the function for them yet.
function useFigures(key, ask) {
  const [figures, setFigures] = useState(null);
  return { ...useLoad(key, ask, setFigures), figures };
}

const NotYet = () => <p className="ui-lead">These figures wait for a database update.</p>;

// The front page of Academics: of the whole school, or of a teacher's own classes.
export default function Dashboard({ schoolConfig, studentCount, staffCount, examsList, examsStatus, onReloadExams, access }) {
  const seesAll = access.can('academics.see');
  const setsUp = access.can('academics.setup');
  const [now] = useState(() => new Date());
  const [term, setTerm] = useState(() => termNow(now));
  const id = schoolConfig.id;
  const today = dayOf(now);
  const year = now.getFullYear();
  const own = new Set(access.classes.map((c) => c.level_id));
  const classes = getClassesByType(schoolConfig.schoolType).filter((c) => seesAll || own.has(c.id));

  const registers = useFigures(`${id} ${today}`, () => answer(supabase.rpc('get_registers', { p_school_id: id, p_date: today })));
  const lists = useFigures(`${id} ${year} ${term}`, () => answer(supabase.rpc('get_mark_lists', { p_school_id: id, p_year: year, p_term: term })));
  const means = useFigures(`${id} ${year}`, () => askForMeans(id, year));
  const exams = { status: examsStatus, reload: onReloadExams, figures: examsList };

  // Home opens the registers or the mark lists. Go there when everything has its height,
  // unless the person has begun to read.
  const [wanted, opened] = useWanted('show');
  const show = wanted && [registers, lists, means, exams].every((load) => load.status !== 'loading') ? wanted.show : null;
  const registersAt = useRef(null);
  const listsAt = useRef(null);
  useEffect(() => {
    if (!show) return;
    const place = { registers: registersAt, lists: listsAt }[show]?.current;
    if (place && !place.closest('main').scrollTop) {
      place.scrollIntoView({ block: 'start', behavior: 'instant' });
      place.focus({ preventScroll: true });
    }
    opened();
  });
  const [cameFor] = useState(wanted?.show); // this one shows all its rows

  const find = access.find;
  const tile = (page) => find(page) && { as: PageLink, page: find(page) };
  return (
    <div className="ui ui-page" data-department="academics">
      <div className="ui-tiles">
        <StatTile icon={GraduationCap} label="Learners" value={registers.figures ? sum(registers.figures.classes, (row) => row.learners) : studentCount} note={seesAll ? 'On the register' : 'In your classes'} {...tile('students')} />
        {seesAll && access.can('people.see')
          ? <StatTile icon={Users} label="Staff" value={staffCount} note="Teaching and non-teaching" {...tile('teachers')} />
          : <StatTile icon={School} label={seesAll ? 'Grades' : 'Your classes'} value={classes.length} note={seesAll ? undefined : classes.map((c) => c.name).join(', ')} />}
      </div>

      {!classes.length ? (
        <EmptyState icon={School} title="No classes are allocated to you yet">Ask the school office to add your classes and subjects.</EmptyState>
      ) : (
        <>
          <div ref={registersAt} tabIndex={-1} className="ui-place">
            <Section title="Registers today" description={registersIn(registers.figures)}>
              <Registers load={registers} page={find('attendance')} most={cameFor === 'registers' ? undefined : MOST} />
            </Section>
          </div>
          <Section
            title="Exams and marks"
            actions={find('exams') && <PageLink page={find('exams')} className="ui-button ui-button-secondary ui-button-small">Set up exams</PageLink>}
          >
            <Tabs label="Term" tabs={TERM_TABS} value={term} onChange={setTerm}>
              <Exams {...{ exams, lists, classes, term, setsUp }} />
              <div ref={listsAt} tabIndex={-1} className="ui-place">
                <MissingLists load={lists} page={find('exam-entries')} most={cameFor === 'lists' ? undefined : MOST} {...{ term, seesAll }} />
              </div>
            </Tabs>
          </Section>
          <Section title={seesAll ? `Class means of ${year}` : `Means of your ${access.classes.some((c) => !c.subject_id) ? 'classes' : 'subjects'} in ${year}`}>
            <Means {...{ exams, means, year, term }} missing={lists.figures?.missing || []} page={find('analysis')} />
          </Section>
        </>
      )}
    </div>
  );
}

/* ---- Who has taken the register today ---- */

const registersIn = (figures) => {
  const taken = figures?.classes.filter((row) => row.taken_at).length;
  return taken ? `${taken} of ${figures.classes.length} are in.` : undefined;
};

function Registers({ load, page, most }) {
  if (load.status !== 'ready') return <Waiting label="Loading the registers" failed={load.status === 'failed'} onRetry={load.reload} />;
  if (!load.figures) return <NotYet />;
  const { classes, last } = load.figures;
  if (!classes.some((row) => row.taken_at) && !isSchoolDay(load.figures)) {
    return (
      <EmptyState icon={CalendarCheck} title="No registers today" action={page && <PageLink page={page} className="ui-button ui-button-secondary ui-button-small">Open attendance</PageLink>}>
        {last ? `The last ones were taken on ${longDate(last)}.` : 'Nobody has taken a register here yet.'}
      </EmptyState>
    );
  }
  const teacherOf = (row) => row.teacher || 'No class teacher';
  const columns = [
    {
      key: 'class', label: 'Class',
      render: (row) => (
        <>
          <PageLink page={page} open={{ class: row.level_id, stream: row.stream_id }} className="ui-nowrap">{className(row.level_id, row.stream)}</PageLink>
          <span className="ui-phone-only"><span className="ui-small">{teacherOf(row)}</span></span>
        </>
      ),
    },
    { key: 'teacher', label: 'Class teacher', isWide: true, render: teacherOf },
    { key: 'present', label: 'Present', align: 'right', render: (row) => (row.taken_at ? row.present : <span className="ui-warn">Not in yet</span>) },
    { key: 'late', label: 'Late', align: 'right', render: (row) => (row.taken_at ? row.late : '–') },
    { key: 'absent', label: 'Absent', align: 'right', render: (row) => (row.taken_at ? row.absent : '–') },
  ];
  // Those that are not in yet come first.
  const rows = [...classes].sort((a, b) => !!a.taken_at - !!b.taken_at || byClass(a, b));
  return <Table label="Registers today" columns={columns} rows={rows} rowKey={(row) => `${row.level_id} ${row.stream_id}`} most={most} />;
}

/* ---- The exams of a term, and which marks are in ---- */

function Exams({ exams, lists, classes, term, setsUp }) {
  if (exams.status !== 'ready') return <Waiting label="Loading the exams" failed={exams.status === 'failed'} onRetry={exams.reload}>The exams did not load.</Waiting>;
  const rows = classes
    .map(({ id, name }) => ({ id, name, exams: exams.figures.filter((exam) => exam.level_id === id && exam.term === term) }))
    .filter((row) => row.exams.length > 0);
  if (!rows.length) {
    return (
      <EmptyState icon={ClipboardList} title={`No exams set up for ${term}`}>
        {setsUp ? 'Add them under Exams. Teachers can enter marks once an exam is there.' : 'The school office adds them. You can enter marks once an exam is there.'}
      </EmptyState>
    );
  }
  const columns = [
    { key: 'name', label: 'Class', width: '20%', render: (row) => <span className="ui-nowrap">{row.name}</span> },
    {
      key: 'exams', label: 'Exams and weights',
      render: ({ exams: own }) => (
        <>
          {own.map((exam) => `${exam.name} ${weightOf(exam)}%`).join(', ')}
          {/* Results are only right when a class's exams add up to 100%. */}
          {!addsUp(own) && <div><Badge tone="warn">{totalWeight(own)}% together, should be 100%</Badge></div>}
        </>
      ),
    },
    {
      key: 'marks', label: 'Lists with marks', align: 'right', width: '24%',
      render: ({ id }) => {
        const begun = lists.status === 'ready' && lists.figures ? lists.figures.exams.filter((exam) => exam.level_id === id) : [];
        return begun.length ? `${sum(begun, (exam) => exam.with_marks)} of ${sum(begun, (exam) => exam.lists)}` : '–';
      },
    },
  ];
  return <Table label={`Exams of ${term}`} columns={columns} rows={rows} />;
}

// A mark list is one subject of one exam, for one class. Only exams that have begun count.
function MissingLists({ load, page, term, seesAll, most }) {
  if (load.status !== 'ready') return <Waiting label="Loading the mark lists" failed={load.status === 'failed'} onRetry={load.reload}>The mark lists did not load.</Waiting>;
  if (!load.figures) return <NotYet />;
  const { exams, missing } = load.figures;
  if (!exams.length) return <p className="ui-lead">No marks for {term} yet.</p>;
  const left = sum(exams, (exam) => exam.lists - exam.with_marks);
  if (!left) return <p className="ui-lead">Every list of the exams that have begun has marks.</p>;
  const columns = [
    {
      key: 'list', label: 'List',
      render: (row) => <PageLink page={page} open={{ grade: GRADE_CODE_TO_NAME[row.level_id], subject: row.subject, stream: row.stream_id, term }}>{className(row.level_id, row.stream)} {subjectName(row.subject)}</PageLink>,
    },
    { key: 'exam', label: 'Exam' },
    ...(seesAll ? [{ key: 'teacher', label: 'Teacher', render: (row) => row.teacher || 'None chosen' }] : []),
  ];
  return (
    <Section level={3} title={`${count(left, 'list')} without marks`} description={left > missing.length ? `The first ${missing.length} are shown.` : undefined}>
      <Table label={`Lists of ${term} without marks`} columns={columns} rows={[...missing].sort(byClass)} rowKey={(row) => `${row.exam_id} ${row.subject_id} ${row.stream_id}`} most={most} />
    </Section>
  );
}

/* ---- How the classes are doing ---- */

// Someone who sees every class gets the means of the classes, a class teacher those of their
// class and its subjects, and a teacher those of their own subjects.
async function askForMeans(schoolId, year) {
  const got = await answer(supabase.rpc('get_class_means', { p_school_id: schoolId, p_year: year }));
  if (!got) return null;
  const ids = [...new Set(got.subjects.map((row) => row.subject_id))];
  const subjects = await answerFor(ids, (some) => supabase.from('subjects').select('id, name').in('id', some));
  const names = Object.fromEntries(subjects.map((subject) => [subject.id, subjectName(subject.name)]));
  return [...got.classes, ...got.subjects.map((row) => ({ ...row, subject: names[row.subject_id] || '' }))];
}

// missing: the lists of one term that have no marks yet.
function Means({ exams, means, year, term, missing, page }) {
  const failed = [exams, means].filter((load) => load.status === 'failed');
  if (failed.length || means.status !== 'ready' || exams.status !== 'ready') {
    return <Waiting label="Loading the means" failed={failed.length > 0} onRetry={() => failed.forEach((load) => load.reload())}>The means did not load.</Waiting>;
  }
  if (!means.figures) return <NotYet />;

  const rows = new Map(); // a class, or a subject in a class
  means.figures.forEach((mean) => {
    const id = `${mean.level_id} ${mean.subject_id || ''}`;
    rows.set(id, { id, level_id: mean.level_id, subject_id: mean.subject_id, subject: mean.subject || '', means: [...(rows.get(id)?.means || []), mean] });
  });
  const terms = TERMS.filter((one) => means.figures.some((mean) => mean.term === one));
  if (!terms.length) return <EmptyState icon={ChartColumn} title={`No marks in ${year} yet`}>The means show here as soon as marks are entered.</EmptyState>;

  const shown = (row, one) => meanToShow(
    row.means.filter((mean) => mean.term === one),
    exams.figures.filter((exam) => exam.level_id === row.level_id && exam.term === one),
  );
  const all = [...rows.values()]
    .map((row) => ({ ...row, terms: Object.fromEntries(terms.map((one) => [one, shown(row, one)])) }))
    .sort((a, b) => byClass(a, b) || a.subject.localeCompare(b.subject));
  const nameOf = (row) => `${className(row.level_id)} ${row.subject}`.trim();
  const columns = [
    {
      key: 'name', label: all.some((row) => row.subject) ? 'Class and subject' : 'Class',
      render: (row) => <PageLink page={page} open={{ class: row.level_id, term: terms.findLast((one) => row.terms[one]), year }}>{nameOf(row)}</PageLink>,
    },
    ...terms.map((one) => ({
      key: one, label: <span className="ui-nowrap">{one}</span>, align: 'right',
      render: ({ terms: { [one]: found } }) => (found ? <>{Math.round(found.mean)}%{found.exam && <span className="ui-small">{found.exam.name}</span>}</> : '–'),
    })),
  ];
  const isAnyAlone = all.some((row) => terms.some((one) => row.terms[one]?.exam));
  // An exam without a mark adds nothing to a term score.
  const tooLow = all.filter((row) => row.terms[term]?.exam === null
    && missing.some((list) => list.level_id === row.level_id && (!row.subject_id || list.subject_id === row.subject_id)));
  return (
    <>
      <Table label={`Means of ${year}`} columns={columns} rows={all} />
      {tooLow.length > 0 && <p className="ui-lead">In {term} the mean of {inWords(tooLow.map(nameOf))} is still too low: a list without marks counts as nothing.</p>}
      {isAnyAlone && <p className="ui-lead">Where an exam is named, the mean is that of this exam alone, because the exams with marks do not add up to 100%.</p>}
    </>
  );
}
