import { SlidersHorizontal } from 'lucide-react';

export default {
  key: 'settings',
  path: '/settings',
  label: 'Settings',
  icon: SlidersHorizontal,
  about: 'The school’s details, its departments, and who may do what',
  works: 'settings',
  groups: [
    {
      label: 'School',
      pages: [
        {
          id: 'departments', path: '/settings/departments', label: 'Departments',
          about: 'Switch on what your school uses. It joins the menu straight away.',
          words: 'modules switch on off academics finance library sports',
          needs: 'settings',
          load: () => import('../../pages/Departments'),
        },
        {
          id: 'access', path: '/settings/access', label: 'Roles and access',
          about: 'Who can sign in, and what they can open. A person can hold more than one role.',
          words: 'staff sign-in signin login logins accounts passwords permissions users administrator secretary bursar accountant auditor teacher librarian coach head of sports games',
          needs: 'settings',
          load: () => import('../../pages/Access'),
        },
        {
          id: 'school-info', path: '/settings/school', label: 'School profile',
          about: 'Name, logo and contacts, and the levels you teach.',
          needs: 'settings',
          words: 'school information motto principal next term levels code',
          load: () => import('../../pages/SchoolProfile'),
        },
      ],
    },
  ],
  setup: [
    { id: 'school-info', page: 'school-info', table: 'school_information', title: 'Fill in the school profile', why: 'The name, logo and contacts are printed on report cards, receipts and statements.' },
  ],
  help: () => import('./help'),
};
