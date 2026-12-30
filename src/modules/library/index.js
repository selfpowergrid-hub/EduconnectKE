import { AlarmClock, ArrowLeftRight, BadgeCheck, BookCopy, BookDown, BookOpenCheck, BookUp, BookX, ChartColumn, ClipboardCheck, LibraryBig, ListChecks, PackagePlus, Settings2, Users } from 'lucide-react';
import today from './home';
import { copies, readers, titles } from './search';

export default {
  key: 'library',
  path: '/library',
  label: 'Library',
  icon: LibraryBig,
  about: 'Textbooks and library books: what there is, and who has it',
  card: 'Books, lending, returns and overdue items.',
  opens: 'library.see',
  groups: [
    {
      pages: [
        {
          id: 'library', path: '/library', label: 'Overview', title: 'Library', overview: true,
          about: 'What the school has, who has it, and what came in and left this year.',
          needs: 'library.see', edits: 'library.edit',
          load: () => import('../../pages/library/Library'),
        },
      ],
    },
    {
      label: 'Textbooks',
      pages: [
        {
          id: 'library-give', path: '/library/give', label: 'Give to a class', icon: BookUp, main: true,
          about: 'Who needs which book, and which one each learner gets.',
          words: 'issue textbooks hand out distribute lend class list share set books',
          needs: 'library.edit', edits: 'library.edit',
          load: () => import('../../pages/library/Give'),
        },
        {
          id: 'library-return', path: '/library/return', label: 'Take back', icon: BookDown, main: true,
          about: 'The books that a class has. Tick them when they come back.',
          words: 'return collect lost textbooks learner scan barcode worn',
          needs: 'library.edit', edits: 'library.edit',
          load: () => import('../../pages/library/TakeBack'),
        },
        {
          id: 'library-takers', path: '/library/subjects', label: 'Who takes what', icon: ListChecks,
          about: 'The subjects that not everyone in a class takes, so that the app knows how many books it needs.',
          words: 'subjects electives optional choices takes selection pathway combination',
          needs: 'library.edit', edits: 'library.edit',
          load: () => import('../../pages/library/Takers'),
        },
      ],
    },
    {
      label: 'Library books',
      pages: [
        {
          id: 'library-desk', path: '/library/desk', label: 'Lend and return', icon: ArrowLeftRight, main: true,
          about: 'Lend one book at a time, to a learner or to staff, and see what is late.',
          words: 'borrow borrower lend loan issue return desk circulation counter scan barcode overdue late due renew more time teacher guide staff novel story book reference',
          needs: 'library.edit', edits: 'library.edit',
          load: () => import('../../pages/library/Desk'),
        },
      ],
    },
    {
      label: 'People',
      pages: [
        {
          id: 'library-borrowers', path: '/library/borrowers', label: 'Borrowers', icon: Users,
          about: 'Learners and staff by name and class, with the books that they have.',
          words: 'borrower readers learners students staff teachers members who has books name class loans',
          needs: 'library.see', edits: 'library.edit',
          load: () => import('../../pages/library/Borrowers'),
        },
      ],
    },
    {
      label: 'Follow up',
      pages: [
        {
          id: 'library-out', path: '/library/not-returned', label: 'Not returned', icon: AlarmClock,
          about: 'The books that learners still have, class by class or learner by learner.',
          words: 'outstanding overdue late pending unreturned books out with learners missing notes letters parents guardian phone reminder defaulters',
          needs: 'library.see',
          load: () => import('../../pages/library/NotReturned'),
        },
        {
          id: 'library-lost', path: '/library/lost', label: 'Lost books', icon: BookX,
          about: 'What is done about each lost book: found, replaced, paid for, or let go.',
          words: 'lost missing damaged worn replace replacement charge surcharge pay fine excuse waive found bursar',
          needs: 'library.see', edits: 'library.edit',
          load: () => import('../../pages/library/LostBooks'),
        },
        {
          id: 'library-clearance', path: '/library/clearance', label: 'Clearance', icon: BadgeCheck,
          about: 'Who has returned everything, with a slip to sign for each learner.',
          words: 'clear cleared clearance form leavers leaving certificate transfer end of year candidates form 4 slip',
          needs: 'library.see',
          load: () => import('../../pages/library/Clearance'),
        },
      ],
    },
    {
      label: 'Books',
      pages: [
        {
          id: 'library-titles', path: '/library/titles', label: 'Titles', icon: BookCopy, main: true,
          about: 'Every book of the school, with how many there are.',
          words: 'catalogue textbooks set books isbn author stock import excel copies',
          needs: 'library.see', edits: 'library.edit',
          load: () => import('../../pages/library/Titles'),
        },
        {
          id: 'library-title', path: '/library/titles/:title', label: 'Title', hidden: true, under: 'library-titles', ownTitle: true,
          needs: 'library.see', edits: 'library.edit',
          load: () => import('../../pages/library/Title'),
        },
        {
          id: 'library-received', path: '/library/received', label: 'Books received', icon: PackagePlus,
          about: 'Every delivery, from the Ministry, from a bookshop or as a gift.',
          words: 'deliveries ministry moe kicd donation bought supplier delivery note accession',
          needs: 'library.see', edits: 'library.edit',
          load: () => import('../../pages/library/Received'),
        },
        {
          id: 'library-counts', path: '/library/count', label: 'Stock count', icon: ClipboardCheck,
          about: 'Count what is on the shelves, and see which books are missing.',
          words: 'stocktaking stock taking take inventory audit check verify count sheet scan barcode shelves missing books surplus difference physical',
          needs: 'library.see', edits: 'library.edit',
          load: () => import('../../pages/library/StockCounts'),
        },
        {
          id: 'library-count', path: '/library/count/:count', label: 'Stock count', hidden: true, under: 'library-counts', ownTitle: true,
          needs: 'library.see', edits: 'library.edit',
          load: () => import('../../pages/library/StockCount'),
        },
      ],
    },
    {
      label: 'Reports',
      pages: [
        {
          id: 'library-year', path: '/library/year', label: 'Textbook report', icon: BookOpenCheck, main: true,
          about: 'For every class: the books it was given in a year, what came back and what was lost.',
          words: 'yearly annual moe ministry received issued returned lost summary close year end remarks excel bring in 2021 2022 2023 2024 2025 2026',
          needs: 'library.see', edits: 'library.edit',
          load: () => import('../../pages/library/TextbookReport'),
        },
        {
          id: 'library-reports', path: '/library/reports', label: 'Library reports', icon: ChartColumn,
          about: 'Lists to look at, print, or open in Excel.',
          words: 'stock accession register textbooks class subject ministry audit issue list issued signature year by year compare missing surplus shortage needs learners per book kicd lost borrowed popular reading late overdue staff teachers',
          needs: 'library.see',
          load: () => import('../../pages/library/LibraryReports'),
        },
      ],
    },
    {
      label: 'Set up',
      pages: [
        {
          id: 'library-settings', path: '/library/settings', label: 'Library settings', icon: Settings2,
          about: 'How books are numbered, how long they are lent, and the order of the subjects in the reports.',
          words: 'accession number prefix subjects order sort lending days limit how many borrow rules',
          needs: 'library.setup',
          load: () => import('../../pages/library/LibrarySettings'),
        },
      ],
    },
  ],
  today,
  learner: { needs: 'library.see', load: () => import('./learner') },
  search: [titles, copies, readers],
  setup: [
    { id: 'library-titles', page: 'library-titles', table: 'library_titles', title: 'Add the books of the library', why: 'Bring in the titles from Excel with how many there are of each, or add them one by one.' },
    { id: 'library-stock', page: 'library-received', table: 'library_receipts', title: 'Say how many books there are', why: 'The import does it for you. For titles that you add yourself, record the books that are here already.' },
    { id: 'library-takers', page: 'library-takers', table: 'learner_subjects', title: 'Say who takes which subject', why: 'Only for subjects that not everyone in a class takes. The app proposes it from the marks.' },
  ],
  help: () => import('./help'),
};
