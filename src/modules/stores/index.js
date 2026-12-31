import { ChartColumn, ClipboardList, Package, Settings2, Warehouse } from 'lucide-react';
import today from './home';
import { items } from './search';

export default {
  key: 'stores',
  path: '/stores',
  label: 'Stores',
  icon: Warehouse,
  about: 'What the school keeps, how much there is, and what is running low',
  card: 'Food, stationery and all that is kept.',
  opens: 'stores.see',
  groups: [
    {
      pages: [
        {
          id: 'stores', path: '/stores', label: 'Overview', title: 'Stores', overview: true,
          about: 'How much there is, what is running low, and what expires soon.',
          needs: 'stores.see',
          load: () => import('../../pages/stores/Stores'),
        },
      ],
    },
    {
      label: 'Every day',
      pages: [
        {
          id: 'stores-stock', path: '/stores/stock', label: 'Stock', icon: Package, main: true,
          about: 'Every item: how much there is, when to order, and what it is worth.',
          words: 'store items inventory goods food maize stationery cleaning balance quantity add item excel import running low expiry',
          needs: 'stores.see', edits: 'stores.edit',
          load: () => import('../../pages/stores/Stock'),
        },
        {
          id: 'stores-item', path: '/stores/stock/:item', label: 'Item', hidden: true, under: 'stores-stock', ownTitle: true,
          needs: 'stores.see', edits: 'stores.edit',
          load: () => import('../../pages/stores/Item'),
        },
        {
          id: 'stores-first-count', path: '/stores/first-count', label: 'First count', icon: ClipboardList, hidden: true, under: 'stores-stock',
          about: 'How much there is of each item on the first day.',
          needs: 'stores.edit', edits: 'stores.edit',
          load: () => import('../../pages/stores/FirstCount'),
        },
      ],
    },
    {
      label: 'Reports',
      pages: [
        {
          id: 'stores-reports', path: '/stores/reports', label: 'Stores reports', icon: ChartColumn, main: true,
          about: 'What is in store on any day and what it is worth, and the stores ledger.',
          words: 'report ledger audit auditor value worth print excel stock sheet consumable',
          needs: 'stores.see',
          load: () => import('../../pages/stores/StoreReports'),
        },
      ],
    },
    {
      label: 'Set up',
      pages: [
        {
          id: 'stores-settings', path: '/stores/settings', label: 'Settings', icon: Settings2,
          about: 'The names of your stores and shelves, and the kinds of things.',
          words: 'store shelf place kind category rename',
          needs: 'stores.setup', edits: 'stores.setup',
          load: () => import('../../pages/stores/StoreSettings'),
        },
      ],
    },
  ],
  today,
  search: [items],
  setup: [
    { id: 'stores-items', page: 'stores-stock', table: 'store_items', title: 'Write down what is in the store', why: 'One by one, or bring in a list from Excel.' },
    { id: 'stores-count', page: 'stores-first-count', table: 'store_moves', title: 'Count how much there is', why: 'From then on the app knows the stock. Best on a day when little is left.' },
  ],
  help: () => import('./help'),
};
