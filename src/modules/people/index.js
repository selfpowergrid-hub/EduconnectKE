import { Users } from 'lucide-react';
import home from './home';
import learners from './search';

const settings = () => import('../../pages/Settings');

export default {
  key: 'people',
  path: '/people',
  label: 'People',
  icon: Users,
  about: 'Learners, their guardians, and staff',
  groups: [
    {
      label: 'Everyone',
      pages: [
        {
          id: 'students', path: '/people/learners', label: 'Learners',
          about: 'Everyone on the register, with their class, stream and guardians.',
          words: 'students admission admit register guardians parents bulk import excel',
          roles: ['teacher', 'exams_officer'],
          load: () => import('../../pages/Students'),
        },
        {
          // Everyone gets the parts of their own work: see learner in each department.
          id: 'learner', path: '/people/learners/:learner', label: 'Learner', hidden: true, under: 'students', ownTitle: true, parts: 'learner',
          roles: ['teacher', 'exams_officer', 'accountant', 'bursar', 'auditor'],
          load: () => import('../../pages/Learner'),
        },
        {
          id: 'teachers', path: '/people/staff', label: 'Staff',
          about: 'Everyone who works at the school, teaching or not.',
          words: 'teachers employees workers',
          load: () => import('../../pages/Staff'),
        },
      ],
    },
    {
      label: 'Organise',
      pages: [
        {
          id: 'streams-dorms', path: '/people/classes', label: 'Streams and dorms',
          about: 'The streams that classes are split into, and the boarding houses. What you add is saved at once.',
          words: 'classes dormitories boarding houses',
          load: settings, tab: 'streams',
        },
      ],
    },
  ],
  home,
  search: [learners],
  setup: [
    { id: 'streams', page: 'streams-dorms', table: 'streams', title: 'Add streams', why: 'Learners are placed in a stream, such as 10A or 10B.' },
    { id: 'dorms', page: 'streams-dorms', table: 'dorms', title: 'Add dorms', why: 'For boarding schools. Boarders pay boarding fees and are listed by dorm.', optional: true },
    { id: 'students', page: 'students', table: 'students', title: 'Admit learners', why: 'Add them one by one, or bring in a whole list from Excel. Marks and fees need them.' },
    { id: 'staff', page: 'teachers', table: 'staff', title: 'Add staff', why: 'A person must be on the staff list before you can give them a sign-in.' },
  ],
  help: () => import('./help'),
};
