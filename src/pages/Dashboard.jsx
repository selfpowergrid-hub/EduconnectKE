import { useMemo, useState } from 'react';
import { CalendarCheck, ChartColumn, ClipboardList, FileText, GraduationCap, PenLine, School, Sheet, Users } from 'lucide-react';
import { getClassesByType } from '../data/mockData';
import { Badge, Button, EmptyState, LinkTile, Notice, PageHeader, Section, Skeleton, StatTile, Table, Tabs } from '../ui';

const TERMS = ['Term 1', 'Term 2', 'Term 3'];
const TERM_TABS = TERMS.map((term) => ({ id: term, label: term }));

// Exams are saved per term, and the current term is not saved for them, so start
// from the calendar as the Fees page does: Jan to Apr, May to Aug, Sep to Dec.
const termNow = () => TERMS[Math.floor(new Date().getMonth() / 4)];

const LINKS = [
  { page: 'exam-entries', icon: PenLine, label: 'Enter marks', note: 'For a class and subject' },
  { page: 'attendance', icon: CalendarCheck, label: 'Attendance', note: 'Mark the register' },
  { page: 'reports', icon: FileText, label: 'Report cards', note: 'Check, print or download' },
  { page: 'merit-list', icon: Sheet, label: 'Marksheets', note: 'A class and all its subjects' },
  { page: 'analysis', icon: ChartColumn, label: 'Analysis', note: 'Means, ranks and trends' },
];

const weightOf = (exam) => parseInt(exam.weight) || 0;

const COLUMNS = [
  { key: 'name', label: 'Class', width: '20%', render: (row) => <span style={{ whiteSpace: 'nowrap' }}>{row.name}</span> },
  { key: 'exams', label: 'Exams and weights', render: (row) => row.exams.map((exam) => `${exam.name} ${weightOf(exam)}%`).join(', ') },
  {
    key: 'total', label: 'Total', width: '26%',
    // Results are only right when a class's exams add up to 100%.
    render: ({ total }) => <Badge tone={total === 100 ? 'good' : 'warn'}>{total === 100 ? '100%' : `${total}%, should be 100%`}</Badge>,
  },
];

const Dashboard = ({ schoolConfig, studentCount, staffCount, examsList, examsStatus, onReloadExams, role, teacherInfo, onNavigateTo, canOpen }) => {
  const [term, setTerm] = useState(termNow);
  const isAdmin = role === 'admin';

  // An admin sees every class the school teaches, a teacher only their own.
  const classes = useMemo(() => {
    const all = getClassesByType(schoolConfig?.schoolType);
    if (isAdmin) return all;
    const own = new Set((teacherInfo?.assignments || []).map((a) => a.level_id));
    return all.filter((c) => own.has(c.id));
  }, [schoolConfig?.schoolType, isAdmin, teacherInfo]);

  const rows = classes
    .map(({ id, name }) => ({ id, name, exams: examsList.filter((e) => e.level_id === id && e.term === term) }))
    .filter((row) => row.exams.length > 0)
    .map((row) => ({ ...row, total: row.exams.reduce((sum, exam) => sum + weightOf(exam), 0) }));

  // Opens a page this person has in their menu; otherwise there is nothing to press.
  const opens = (page) => (canOpen(page) ? () => onNavigateTo(page) : undefined);
  const examSettings = isAdmin && <Button small onClick={opens('exams')}>Exam settings</Button>;

  let exams;
  if (examsStatus === 'loading') {
    exams = <Skeleton label="Loading the exams" />;
  } else if (examsStatus === 'failed') {
    exams = (
      <Notice tone="bad" action={<Button small onClick={onReloadExams}>Try again</Button>}>
        The exams could not be loaded. Check your internet connection.
      </Notice>
    );
  } else if (!classes.length) {
    exams = (
      <EmptyState icon={School} title="No classes are allocated to you yet">
        Ask the school office to add your classes and subjects.
      </EmptyState>
    );
  } else if (!rows.length) {
    exams = (
      <EmptyState icon={ClipboardList} title={`No exams set up for ${term}`}>
        {isAdmin ? 'Add them in Exam settings. Teachers can enter marks once an exam is there.' : 'The school office adds them. You can enter marks once an exam is there.'}
      </EmptyState>
    );
  } else {
    exams = <Table label={`Exams set up for ${term}`} columns={COLUMNS} rows={rows} />;
  }

  return (
    <div className="ui ui-page" data-department="academics">
      <PageHeader level={2} title="Exams and marks" description={schoolConfig?.schoolName} />

      <div className="ui-tiles">
        <StatTile icon={GraduationCap} label="Learners" value={studentCount} note={isAdmin ? 'On the register' : 'In your classes'} onClick={opens('students')} />
        {isAdmin
          ? <StatTile icon={Users} label="Staff" value={staffCount} note="Teaching and non-teaching" onClick={opens('teachers')} />
          : <StatTile icon={School} label="Your classes" value={classes.length} note={classes.map((c) => c.name).join(', ')} />}
      </div>

      <Section level={3} title="Go to">
        <div className="ui-tiles ui-tiles-small">
          {LINKS.filter((link) => canOpen(link.page)).map(({ page, ...link }) => <LinkTile key={page} {...link} onClick={opens(page)} />)}
        </div>
      </Section>

      <Section level={3} title="Exams by class" actions={examSettings}>
        <Tabs label="Term" tabs={TERM_TABS} value={term} onChange={setTerm}>{exams}</Tabs>
      </Section>
    </div>
  );
};

export default Dashboard;
