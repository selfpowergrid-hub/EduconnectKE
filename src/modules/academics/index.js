import { CalendarCheck, FileText, GraduationCap, PenLine } from 'lucide-react';
import home from './home';


export default {
  key: 'academics',
  path: '/academics',
  label: 'Academics',
  icon: GraduationCap,
  about: 'Exams, marks, attendance and report cards',
  works: 'academics.own',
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
          id: 'merit-list', path: '/academics/marksheets', label: 'Marksheets',
          about: 'A whole class with all its subjects on one sheet.',
          words: 'exam marksheets merit list broadsheet results',
          needs: 'academics.own',
          load: () => import('../../pages/Marksheets'),
        },
        {
          id: 'analysis', path: '/academics/analysis', label: 'Analysis',
          about: 'Means, ranks and trends for a class, a subject or an exam.',
          words: 'analysis reports performance top improved',
          needs: 'academics.own',
          load: () => import('../../pages/Analysis'),
        },
      ],
    },
    {
      label: 'Set up',
      pages: [
        {
          id: 'exams', path: '/academics/exams', label: 'Exams',
          about: 'The exams of each class and term, and how much each one counts.',
          words: 'exam settings cats weights',
          needs: 'academics.setup',
          load: () => import('../../pages/Exams'),
        },
        {
          id: 'subjects', path: '/academics/subjects', label: 'Subjects',
          about: 'What each class is taught, and which subjects count in its total.',
          words: 'learning areas',
          needs: 'academics.setup',
          load: () => import('../../pages/Subjects'),
        },
        {
          id: 'grading', path: '/academics/grading', label: 'Grading',
          about: 'The marks that make each grade, on report cards, marksheets and Analysis.',
          words: 'grading system grades bands scale points',
          needs: 'academics.setup',
          load: () => import('../../pages/Grading'),
        },
        {
          id: 'report-comments', path: '/academics/comments', label: 'Report comments',
          about: 'The remarks that report cards choose from.',
          words: 'remarks class teacher principal',
          needs: 'academics.setup',
          load: () => import('../../pages/ReportComments'),
        },
        {
          id: 'teacher-allocations', path: '/academics/allocations', label: 'Teacher allocation',
          about: 'Who teaches what, and the teacher of each class. Teachers see only what is given to them here.',
          words: 'teacher allocations class teachers subjects',
          needs: 'academics.setup',
          load: () => import('../../pages/TeacherAllocations'),
        },
      ],
    },
  ],
  home,
  learner: { needs: 'academics.own', load: () => import('./learner') },
  setup: [
    { id: 'subjects', page: 'subjects', table: 'subjects', title: 'Set up subjects', why: 'Exams and marks are kept for each subject.' },
    { id: 'grading', page: 'grading', table: 'grading_systems', title: 'Set up grading', why: 'It turns marks into grades on report cards and marksheets.' },
    { id: 'exams', page: 'exams', table: 'exams', title: 'Create your exams', why: 'Teachers enter marks for these exams, and report cards add them up.' },
  ],
  help: () => import('./help'),
};
