import { SlidersHorizontal } from 'lucide-react';

export default {
  key: 'settings',
  path: '/settings',
  label: 'Settings',
  icon: SlidersHorizontal,
  about: 'The school’s own details',
  groups: [
    {
      label: 'School',
      pages: [
        {
          id: 'school-info', path: '/settings/school', label: 'School profile',
          about: 'Name, logo, contacts, how parents pay, and the levels you teach.',
          words: 'school information motto paybill bank account term year levels code',
          load: () => import('../../pages/Settings'), tab: 'school',
        },
      ],
    },
  ],
  setup: [
    { id: 'school-info', page: 'school-info', table: 'school_information', title: 'Fill in the school profile', why: 'The name, logo and contacts are printed on report cards, receipts and statements.' },
  ],
  help: () => import('./help'),
};
