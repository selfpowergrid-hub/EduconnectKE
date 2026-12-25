import { CalendarCheck, FileText, GraduationCap, PenLine } from 'lucide-react';
import home from './home';

const TEACHING = ['teacher', 'exams_officer'];
const settings = () => import('../../pages/Settings');

export default {
  key: 'academics',
  path: '/academics',
  label: 'Academics',
  icon: GraduationCap,
  about: 'Exams, marks, attendance and report cards',
  needs: 'Examinations',
  roles: TEACHING,
  groups: [
    {
      pages: [
        {
          id: 'academics', path: '/academics', label: 'Overview', title: 'Academics', overview: true,
          about: 'Today’s registers, the marks that are in, and how each class is doing.',
          roles: TEACHING,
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
          roles: TEACHING,
          load: () => import('../../pages/ExamEntries'),
        },
        {
          id: 'attendance', path: '/academics/attendance', label: 'Attendance', icon: CalendarCheck, main: true,
          about: 'The daily register, and a summary for any dates.',
          words: 'register present absent late roll call',
          roles: TEACHING,
          load: () => import('../../pages/Attendance'),
        },
        {
          id: 'reports', path: '/academics/report-cards', label: 'Report cards', icon: FileText, main: true,
          about: 'Check, print or download them for a class or one learner.',
          words: 'results reports pdf',
          roles: TEACHING,
          load: () => import('../../pages/Reports'),
        },
        {
          id: 'merit-list', path: '/academics/marksheets', label: 'Marksheets',
          about: 'A whole class with all its subjects on one sheet.',
          words: 'exam marksheets merit list broadsheet results',
          roles: TEACHING,
          load: () => import('../../pages/Marksheets'),
        },
        {
          id: 'analysis', path: '/academics/analysis', label: 'Analysis',
          about: 'Means, ranks and trends for a class, a subject or an exam.',
          words: 'analysis reports performance top improved',
          roles: TEACHING,
          load: () => import('../../pages/Analysis'),
        },
        {
          id: 'school-reports', path: '/academics/school-reports', label: 'School reports',
          about: 'Lists for the whole school: learners, guardians, emergency contacts, KEMIS and enrolment.',
          words: 'general reports kemis nemis enrolment emergency contacts',
          roles: ['exams_officer'],
          load: () => import('../../pages/SchoolReports'),
        },
      ],
    },
    {
      // The database lets only the admin save on these pages. An exams officer can look.
      label: 'Set up',
      pages: [
        {
          id: 'exams', path: '/academics/exams', label: 'Exams',
          about: 'The exams of each class and term, and how much each one counts.',
          words: 'exam settings cats weights',
          roles: ['exams_officer'],
          load: () => import('../../pages/Exams'),
        },
        {
          id: 'subjects', path: '/academics/subjects', label: 'Subjects',
          about: 'What is taught at each level.',
          words: 'learning areas',
          roles: ['exams_officer'],
          load: settings, tab: 'subjects',
        },
        {
          id: 'grading', path: '/academics/grading', label: 'Grading',
          about: 'The marks that make each grade. What you add is saved at once.',
          words: 'grading system grades bands scale points',
          roles: ['exams_officer'],
          load: settings, tab: 'grading',
        },
        {
          id: 'report-comments', path: '/academics/comments', label: 'Report comments',
          about: 'The remarks that report cards choose from.',
          words: 'remarks class teacher principal',
          roles: ['exams_officer'],
          load: () => import('../../pages/ReportComments'),
        },
        {
          id: 'teacher-allocations', path: '/academics/allocations', label: 'Teacher allocation',
          about: 'Who teaches what, and every staff sign-in. Teachers see their own classes only, and bursars and accountants only Finance.',
          words: 'teacher allocations logins accounts passwords class teachers',
          roles: ['exams_officer'],
          load: () => import('../../pages/TeacherAllocations'),
        },
      ],
    },
  ],
  home,
  learner: { roles: TEACHING, load: () => import('./learner') },
  setup: [
    { id: 'subjects', page: 'subjects', table: 'subjects', title: 'Set up subjects', why: 'Exams and marks are kept for each subject.' },
    { id: 'grading', page: 'grading', table: 'grading_systems', title: 'Set up grading', why: 'It turns marks into grades on report cards and marksheets.' },
    { id: 'exams', page: 'exams', table: 'exams', title: 'Create your exams', why: 'Teachers enter marks for these exams, and report cards add them up.' },
  ],
  help: () => import('./help'),
};
