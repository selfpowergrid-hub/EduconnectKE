import { CalendarDays, HardDriveDownload, KeyRound, LayoutGrid, ListChecks, School, SlidersHorizontal } from 'lucide-react';
import { AT_SCHOOL } from '../../lib/place';

export default {
  key: 'settings',
  path: '/settings',
  label: 'Settings',
  icon: SlidersHorizontal,
  about: 'The school’s details, its modules, and who may do what',
  card: 'School setup, user accounts and access.',
  opens: 'settings',
  groups: [
    {
      pages: [
        {
          id: 'settings', path: '/settings', label: 'Overview', title: 'Settings', overview: true,
          about: 'School setup, user accounts and who can open which module.',
          needs: 'settings',
        },
        {
          id: 'getting-started', path: '/setup', label: 'Getting started', icon: ListChecks,
          about: 'What to fill in first. A step is ticked by itself once it is done.',
          words: 'setup guide checklist finish progress',
          needs: 'settings',
          load: () => import('../../pages/GettingStarted'),
        },
      ],
    },
    {
      label: 'School',
      pages: [
        {
          id: 'departments', path: '/settings/departments', label: 'Modules', icon: LayoutGrid,
          about: 'Switch on what your school uses. Its card is there straight away.',
          words: 'departments switch on off academics finance library sports',
          needs: 'settings',
          load: () => import('../../pages/Departments'),
        },
        {
          id: 'access', path: '/settings/access', label: 'Users and access', icon: KeyRound,
          about: 'Who can sign in, and which modules they can open.',
          words: 'roles modules people staff sign-in signin login logins accounts passwords permissions users administrator secretary bursar accountant auditor teacher librarian coach head of sports games',
          needs: 'settings',
          load: () => import('../../pages/Access'),
        },
        {
          id: 'school-info', path: '/settings/school', label: 'School profile', icon: School,
          about: 'Name, logo and contacts, and the levels you teach.',
          needs: 'settings',
          words: 'school information motto principal next term levels code',
          load: () => import('../../pages/SchoolProfile'),
        },
        {
          id: 'term-dates', path: '/settings/terms', label: 'Term dates', icon: CalendarDays,
          about: 'The first and the last day of each term, for every module.',
          words: 'term dates calendar holiday opening closing school days year',
          needs: 'settings',
          load: () => import('../../pages/TermDates'),
        },
        ...(AT_SCHOOL ? [{
          id: 'school-computer', path: '/settings/computer', label: 'This computer', icon: HardDriveDownload,
          about: 'Whether the school is backed up and its online copy is up to date, and what to do if this computer breaks.',
          words: 'online copy internet send sending code connect backup back up usb drive flash disk server school computer restore broken stolen version',
          needs: 'settings',
          load: () => import('../../pages/SchoolComputer'),
        }] : [{
          id: 'school-copy', path: '/settings/computer', label: 'School computer', icon: HardDriveDownload,
          about: 'For a school without steady internet: its own computer keeps the records, and this is the copy.',
          words: 'offline without internet school computer server code connect copy online',
          needs: 'settings',
          load: () => import('../../pages/SchoolCopy'),
        }]),
      ],
    },
  ],
  setup: [
    { id: 'school-info', page: 'school-info', table: 'school_information', title: 'Fill in the school profile', why: 'The name, logo and contacts are printed on report cards, receipts and statements.' },
    { id: 'term-dates', page: 'term-dates', table: 'school_terms', title: 'Type the dates of the terms', why: 'Then the app knows the holidays: how long food lasts, and on which days buses are expected.', optional: true },
  ],
  help: () => import('./help'),
};
