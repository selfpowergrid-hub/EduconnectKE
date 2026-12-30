import { BriefcaseBusiness, FileText, Layers, Users } from 'lucide-react';
import { findLearners } from '../../lib/findLearners';
import today from './home';

export default {
  key: 'people',
  path: '/people',
  label: 'People',
  icon: Users,
  about: 'Learners, their guardians, and staff',
  card: 'The school register. Every module draws its learners and staff from here.',
  opens: 'people.see',
  groups: [
    {
      pages: [
        {
          id: 'people', path: '/people', label: 'Overview', title: 'People', overview: true,
          about: 'The school register: learners, their guardians, and staff.',
          needs: 'people.see',
        },
      ],
    },
    {
      label: 'Everyone',
      pages: [
        {
          id: 'students', path: '/people/learners', label: 'Learners', icon: Users, main: true,
          about: 'Everyone on the register, with their class, stream and guardians.',
          words: 'students admission admit register guardians parents bulk import excel',
          needs: 'people.see',
          load: () => import('../../pages/Students'),
        },
        {
          // The whole record, with what each of someone's modules knows: see learner in each department.
          id: 'learner', path: '/people/learners/:learner', label: 'Learner', hidden: true, under: 'students', ownTitle: true, parts: 'learner',
          needs: 'people.see',
          load: () => import('../../pages/Learner'),
        },
        {
          id: 'teachers', path: '/people/staff', label: 'Staff', icon: BriefcaseBusiness, main: true,
          about: 'Everyone who works at the school, teaching or not.',
          words: 'teachers employees workers',
          needs: 'people.see', edits: 'people.setup',
          load: () => import('../../pages/Staff'),
        },
        {
          id: 'school-reports', path: '/people/reports', label: 'School reports', icon: FileText, main: true,
          about: 'Lists for the whole school: learners, guardians, emergency contacts, KEMIS and enrolment.',
          words: 'general reports kemis nemis enrolment emergency contacts',
          needs: 'people.see',
          load: () => import('../../pages/SchoolReports'),
        },
      ],
    },
    {
      label: 'Organise',
      pages: [
        {
          id: 'streams-dorms', path: '/people/classes', label: 'Streams and dorms', icon: Layers,
          about: 'The streams that classes are split into, and the boarding houses.',
          words: 'classes dormitories boarding houses',
          needs: 'people.setup',
          load: () => import('../../pages/Streams'),
        },
      ],
    },
  ],
  today,
  search: [findLearners({ needs: 'people.see', table: 'students', page: 'learner' })],
  setup: [
    { id: 'streams', page: 'streams-dorms', table: 'streams', title: 'Add streams', why: 'Learners are placed in a stream, such as 10A or 10B.' },
    { id: 'dorms', page: 'streams-dorms', table: 'dorms', title: 'Add dorms', why: 'For boarding schools. Boarders pay boarding fees and are listed by dorm.', optional: true },
    { id: 'students', page: 'students', table: 'students', title: 'Admit learners', why: 'Add them one by one, or bring in a whole list from Excel. Marks and fees need them.' },
    { id: 'staff', page: 'teachers', table: 'staff', title: 'Add staff', why: 'A person must be on the staff list before you can give them a sign-in.' },
  ],
  help: () => import('./help'),
};
