import { Armchair, CalendarDays, ChartColumn, ClipboardCheck, ClipboardList, CookingPot, ListChecks, Package, PackageCheck, PackageMinus, PackageX, Settings2, ShoppingCart, Warehouse } from 'lucide-react';
import today from './home';
import { assets, checks, deliveries, issues, items, requests } from './search';

export default {
  key: 'stores',
  path: '/stores',
  label: 'Stores',
  icon: Warehouse,
  about: 'What the school keeps, what comes in and goes out, and what is running low',
  card: 'Food, stationery and all that is kept.',
  opens: 'stores.see',
  groups: [
    {
      pages: [
        {
          id: 'stores', path: '/stores', label: 'Overview', title: 'Stores', overview: true,
          about: 'How much there is, how long it lasts, what expires soon, and what is on its way.',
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
          about: 'Every item: how much there is, how long it lasts, and what it is worth.',
          words: 'store items inventory goods food maize stationery cleaning balance quantity add item excel import running low expiry how long lasts',
          needs: 'stores.see', edits: 'stores.edit',
          load: () => import('../../pages/stores/Stock'),
        },
        {
          id: 'stores-item', path: '/stores/stock/:item', label: 'Item', hidden: true, under: 'stores-stock', ownTitle: true,
          needs: 'stores.see', edits: 'stores.edit',
          load: () => import('../../pages/stores/Item'),
        },
        {
          id: 'stores-deliveries', path: '/stores/deliveries', label: 'Deliveries', icon: PackageCheck, main: true,
          about: 'What is on its way, and what came in, with its goods received note.',
          words: 'delivery deliveries receive received goods note grn lpo order supplier inspect reject rejected accept committee take in',
          needs: 'stores.see', edits: 'stores.edit',
          load: () => import('../../pages/stores/Deliveries'),
        },
        {
          id: 'stores-give', path: '/stores/give', label: 'Give out', icon: PackageMinus, main: true,
          about: 'What went out and who got it, with its issue voucher.',
          words: 'issue voucher siv requisition s11 give out given kitchen boarding class staff learner bus sports used take return supplier',
          needs: 'stores.see', edits: 'stores.edit',
          load: () => import('../../pages/stores/GiveOut'),
        },
        {
          id: 'stores-kitchen', path: '/stores/kitchen', label: 'Kitchen', icon: CookingPot, main: true,
          about: 'The food of a day: who eats, how much that takes, and what goes out for it.',
          words: 'kitchen food meal cook lunch supper breakfast ration feeding menu diet today boarders day scholars give out',
          needs: 'stores.see', edits: 'stores.edit',
          load: () => import('../../pages/stores/Kitchen'),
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
      label: 'Buying',
      pages: [
        {
          id: 'stores-orders', path: '/stores/orders', label: 'Orders', icon: ShoppingCart, main: true,
          about: 'Ask to order what is running low, and see what is ordered and on its way.',
          words: 'request requisition ask buy order lpo reorder running low term supplier on its way',
          needs: 'stores.see', edits: 'stores.edit',
          load: () => import('../../pages/stores/Orders'),
        },
      ],
    },
    {
      label: 'Checking',
      pages: [
        {
          id: 'stores-counts', path: '/stores/counts', label: 'Stock count', icon: ClipboardCheck, main: true,
          about: 'Count what is there, see what is missing, and put the stock right.',
          words: 'stocktaking stock taking take inventory audit check verify count sheet missing surplus difference physical handover hand over',
          needs: 'stores.see', edits: 'stores.edit',
          load: () => import('../../pages/stores/StockCounts'),
        },
        {
          id: 'stores-count', path: '/stores/counts/:count', label: 'Stock count', icon: ClipboardCheck, hidden: true, under: 'stores-counts', ownTitle: true,
          needs: 'stores.see', edits: 'stores.edit',
          load: () => import('../../pages/stores/StockCount'),
        },
        {
          id: 'stores-write-offs', path: '/stores/write-offs', label: 'Write off', icon: PackageX, main: true,
          about: 'What is spoilt, expired, broken, lost or not needed any more, and who decided it.',
          words: 'write off written spoilt spoiled expired broken lost stolen damaged dispose disposal committee sell obsolete loss',
          needs: 'stores.see', edits: 'stores.edit',
          load: () => import('../../pages/stores/WriteOffs'),
        },
      ],
    },
    {
      label: 'Things that stay',
      pages: [
        {
          id: 'stores-assets', path: '/stores/assets', label: 'Asset register', icon: Armchair, main: true,
          about: 'Furniture, computers, machines: what the school has, where it is, and how it is.',
          words: 'asset assets register inventory furniture desk chair bed computer laptop projector equipment machine property number tag serial room condition broken missing move donation gift excel import fixed',
          needs: 'stores.see', edits: 'stores.edit',
          load: () => import('../../pages/stores/AssetRegister'),
        },
        {
          id: 'stores-asset-checks', path: '/stores/asset-checks', label: 'Yearly check', icon: ListChecks, main: true,
          about: 'Once a year, go from room to room and see whether everything is there and how it is.',
          words: 'asset check verify verification annual yearly inventory audit room furniture missing broken condition list board of survey',
          needs: 'stores.see', edits: 'stores.edit',
          load: () => import('../../pages/stores/AssetChecks'),
        },
        {
          id: 'stores-asset-check', path: '/stores/asset-checks/:check', label: 'Yearly check', icon: ListChecks, hidden: true, under: 'stores-asset-checks', ownTitle: true,
          needs: 'stores.see', edits: 'stores.edit',
          load: () => import('../../pages/stores/AssetCheck'),
        },
      ],
    },
    {
      label: 'Reports',
      pages: [
        {
          id: 'stores-reports', path: '/stores/reports', label: 'Stores reports', icon: ChartColumn, main: true,
          about: 'What is in store on any day and what it is worth, what is to be ordered, what came in, what went out, what the food cost, what counts found, the stores ledger, the asset register, and the paper to hand over the store.',
          words: 'report ledger audit auditor value worth print excel stock sheet consumable goods received supplier given out used cost kitchen food plate meal feeding ration count missing written off loss handover hand over new storekeeper head asset register inventory room furniture computers equipment',
          needs: 'stores.see',
          load: () => import('../../pages/stores/StoreReports'),
        },
      ],
    },
    {
      label: 'Set up',
      pages: [
        {
          id: 'stores-menu', path: '/stores/menu', label: 'Menu and ration', icon: CalendarDays,
          about: 'What is eaten on each day of the week, how much one learner gets, and what that costs.',
          words: 'menu ration meal food week timetable diet portion per learner grams recipe breakfast lunch supper tea cost',
          needs: 'stores.see', edits: 'stores.setup',
          load: () => import('../../pages/stores/Menu'),
        },
        {
          id: 'stores-settings', path: '/stores/settings', label: 'Settings', icon: Settings2,
          about: 'The names of your stores, shelves and rooms, the kinds of things, the places that take things, and who inspects what comes in.',
          words: 'store shelf place room kind category rename committee inspection chairperson member bill rule',
          needs: 'stores.setup', edits: 'stores.setup',
          load: () => import('../../pages/stores/StoreSettings'),
        },
      ],
    },
  ],
  today,
  learner: { needs: 'stores.see', load: () => import('./learner') },
  search: [items, deliveries, issues, requests, checks, assets],
  setup: [
    { id: 'stores-items', page: 'stores-stock', table: 'store_items', title: 'Write down what is in the store', why: 'One by one, or bring in a list from Excel.' },
    { id: 'stores-count', page: 'stores-first-count', table: 'store_moves', title: 'Count how much there is', why: 'From then on the app knows the stock. Best on a day when little is left.' },
  ],
  help: () => import('./help'),
};
