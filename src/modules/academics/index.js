import { BookOpen, CalendarCheck, ChartColumn, ClipboardList, FileText, Gauge, GraduationCap, Megaphone, MessageSquareText, PenLine, Sheet, UserRoundCheck, Users } from 'lucide-react';
import { findLearners } from '../../lib/findLearners';
import today from './home';

export default {
  key: 'academics',
  path: '/academics',
  label: 'Academics',
  icon: GraduationCap,
  about: 'Exams, marks, attendance and report cards',
  card: 'Attendance, mark entry, exams and report cards.',
  opens: 'academics.own',
  groups: [
    {
      pages: [
        {
          id: 'academics', path: '/academics', label: 'Overview', title: 'Academics', overview: true,
          about: 'Today’s registers, the marks that are in, and how each class is doing.',
          needs: 'academics.own',
          load: () => import('../../pages/Dashboard'),
        },
      ],
    },
    {
      label: 'This term',
      pages: [
        {
          id: 'exam-entries', path: '/academics/marks', label: 'Mark entry', icon: PenLine, main: true,
          about: 'Type the marks of a class. They save by themselves.',
          words: 'exam entries enter scores results cat',
          needs: 'academics.own',
          load: () => import('../../pages/ExamEntries'),
        },
        {
          id: 'attendance', path: '/academics/attendance', label: 'Attendance', icon: CalendarCheck, main: true,
          about: 'The daily register, and a summary for any dates.',
          words: 'register present absent late roll call',
          needs: 'academics.own',
          load: () => import('../../pages/Attendance'),
        },
        {
          id: 'reports', path: '/academics/report-cards', label: 'Report cards', icon: FileText, main: true,
          about: 'Check, print or download them for a class or one learner.',
          words: 'results reports pdf',
          needs: 'academics.own',
          load: () => import('../../pages/Reports'),
        },
        {
          id: 'merit-list', path: '/academics/marksheets', label: 'Marksheets', icon: Sheet,
          about: 'A whole class with all its subjects on one sheet.',
          words: 'exam marksheets merit list broadsheet results',
          needs: 'academics.own',
          load: () => import('../../pages/Marksheets'),
        },
        {
          id: 'analysis', path: '/academics/analysis', label: 'Analysis', icon: ChartColumn,
          about: 'Means, ranks and trends for a class, a subject or an exam.',
          words: 'analysis reports performance top improved',
          needs: 'academics.own',
          load: () => import('../../pages/Analysis'),
        },
      ],
    },
    {
      label: 'Learners',
      pages: [
        {
          id: 'academics-learners', path: '/academics/learners', label: 'Learners', icon: Users, as: 'students',
          about: 'The learners of each class, with their marks and attendance.',
          words: 'students class list register names',
          needs: 'academics.own',
          load: () => import('../../pages/Students'),
        },
        {
          id: 'academics-learner', path: '/academics/learners/:learner', label: 'Learner', hidden: true, under: 'academics-learners', ownTitle: true, parts: 'learner', as: 'learner',
          needs: 'academics.own',
          load: () => import('../../pages/Learner'),
        },
        {
          // Teachers have it here, so that they need no other module for it.
          id: 'academics-nominations', path: '/academics/nominations', label: 'Name for Sports', icon: Megaphone, as: 'sports-nominations',
          about: 'Name a learner whom you saw do well in sport, and see what came of it.',
          words: 'nominate nominations recommend talent sports seen good at sport',
          needs: 'sports.nominate', unless: 'sports.own',
          load: () => import('../../pages/sports/Nominations'),
        },
      ],
    },
    {
      label: 'Set up',
      pages: [
        {
          id: 'exams', path: '/academics/exams', label: 'Exams', icon: ClipboardList,
          about: 'The exams of each class and term, and how much each one counts.',
          words: 'exam settings cats weights',
          needs: 'academics.setup',
          load: () => import('../../pages/Exams'),
        },
        {
          id: 'subjects', path: '/academics/subjects', label: 'Subjects', icon: BookOpen,
          about: 'What each class is taught, and which subjects count in its total.',
          words: 'learning areas',
          needs: 'academics.setup',
          load: () => import('../../pages/Subjects'),
        },
        {
          id: 'grading', path: '/academics/grading', label: 'Grading', icon: Gauge,
          about: 'The marks that make each grade, on report cards, marksheets and Analysis.',
          words: 'grading system grades bands scale points',
          needs: 'academics.setup',
          load: () => import('../../pages/Grading'),
        },
        {
          id: 'report-comments', path: '/academics/comments', label: 'Report comments', icon: MessageSquareText,
          about: 'The remarks that report cards choose from.',
          words: 'remarks class teacher principal',
          needs: 'academics.setup',
          load: () => import('../../pages/ReportComments'),
        },
        {
          id: 'teacher-allocations', path: '/academics/allocations', label: 'Teacher allocation', icon: UserRoundCheck,
          about: 'Who teaches what, and the teacher of each class. Teachers see only what is given to them here.',
          words: 'teacher allocations class teachers subjects',
          needs: 'academics.setup',
          load: () => import('../../pages/TeacherAllocations'),
        },
      ],
    },
  ],
  today,
  learner: { needs: 'academics.own', load: () => import('./learner') },
  search: [findLearners({ needs: 'academics.own', table: 'learner_cards', page: 'academics-learner' })],
  setup: [
    { id: 'subjects', page: 'subjects', table: 'subjects', title: 'Set up subjects', why: 'Exams and marks are kept for each subject.' },
    { id: 'grading', page: 'grading', table: 'grading_systems', title: 'Set up grading', why: 'It turns marks into grades on report cards and marksheets.' },
    { id: 'exams', page: 'exams', table: 'exams', title: 'Create your exams', why: 'Teachers enter marks for these exams, and report cards add them up.' },
  ],
  help: () => import('./help'),
};
