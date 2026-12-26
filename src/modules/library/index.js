import { BookCopy, LibraryBig, PackagePlus } from 'lucide-react';
import home from './home';
import { copies, titles } from './search';

export default {
  key: 'library',
  path: '/library',
  label: 'Library',
  icon: LibraryBig,
  about: 'Textbooks and library books: what there is, and what came in',
  works: 'library.see',
  groups: [
    {
      pages: [
        {
          id: 'library', path: '/library', label: 'Overview', title: 'Library', overview: true,
          about: 'What the school has, what came in this year and what left.',
          needs: 'library.see', edits: 'library.edit',
          load: () => import('../../pages/library/Library'),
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
          id: 'library-received', path: '/library/received', label: 'Books received', icon: PackagePlus, main: true,
          about: 'Every delivery, from the Ministry, from a bookshop or as a gift.',
          words: 'deliveries ministry moe kicd donation bought supplier delivery note accession',
          needs: 'library.see', edits: 'library.edit',
          load: () => import('../../pages/library/Received'),
        },
      ],
    },
    {
      label: 'Reports',
      pages: [
        {
          id: 'library-reports', path: '/library/reports', label: 'Library reports',
          about: 'Lists to look at, print, or open in Excel.',
          words: 'stock accession register textbooks class subject ministry audit',
          needs: 'library.see',
          load: () => import('../../pages/library/LibraryReports'),
        },
      ],
    },
    {
      label: 'Set up',
      pages: [
        {
          id: 'library-settings', path: '/library/settings', label: 'Library settings',
          about: 'How books are numbered.',
          words: 'accession number prefix',
          needs: 'library.setup',
          load: () => import('../../pages/library/LibrarySettings'),
        },
      ],
    },
  ],
  home,
  search: [titles, copies],
  setup: [
    { id: 'library-titles', page: 'library-titles', table: 'library_titles', title: 'Add the books of the library', why: 'Bring in the titles from Excel with how many there are of each, or add them one by one.' },
  ],
  help: () => import('./help'),
};
