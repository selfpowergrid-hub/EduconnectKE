import { BadgePercent, BookX, Bus, ChartColumn, FileText, HandCoins, History, Landmark, NotebookTabs, PiggyBank, Receipt, Scale, Settings2, ShieldCheck, Shirt, TableProperties, Tags, Truck, UserPen, Volleyball, Wallet } from 'lucide-react';
import { findLearners } from '../../lib/findLearners';
import today from './home';
import receipts from './search';

const fees = () => import('../../pages/Fees');

export default {
  key: 'finance',
  path: '/finance',
  label: 'Finance',
  icon: Wallet,
  about: 'Fees, receipts, suppliers, payroll and final accounts',
  card: 'Fees, payments, receipts and balances.',
  opens: 'finance.see',
  groups: [
    {
      pages: [
        {
          id: 'finance', path: '/finance', label: 'Overview', title: 'Finance', overview: true,
          about: 'Money in, money out and what is still owed.',
          needs: 'finance.see',
          load: () => import('../../pages/FinanceDashboard'),
        },
      ],
    },
    {
      label: 'Money in',
      pages: [
        {
          id: 'fees', path: '/finance/fees', label: 'Fee balances', icon: Scale, main: true,
          about: 'What each learner was charged, has paid and still owes.',
          words: 'fees management arrears statement receive record payment',
          needs: 'finance.see', edits: 'finance.edit', load: fees, tab: 'balances',
        },
        {
          id: 'finance-learner', path: '/finance/learners/:learner', label: 'Learner', hidden: true, under: 'fees', ownTitle: true, parts: 'learner', as: 'learner',
          needs: 'finance.see',
          load: () => import('../../pages/Learner'),
        },
        {
          id: 'fee-invoices', path: '/finance/invoices', label: 'Invoices', icon: FileText,
          about: 'Bill a class or the whole school for a term, and see every invoice.',
          words: 'generate invoices billing',
          needs: 'finance.see', edits: 'finance.edit', load: fees, tab: 'invoices',
        },
        {
          id: 'fee-payments', path: '/finance/payments', label: 'Payments', icon: Receipt, main: true,
          about: 'Every fee payment of the year, with its receipt.',
          words: 'receipts mpesa transactions',
          needs: 'finance.see', edits: 'finance.edit', load: fees, tab: 'transactions',
        },
        {
          id: 'fee-discounts', path: '/finance/discounts', label: 'Discounts and bursaries', icon: BadgePercent,
          about: 'Money taken off a bill, and who gave it.',
          words: 'concessions waivers sponsors cdf scholarships',
          needs: 'finance.see', edits: 'finance.edit', load: fees, tab: 'concessions',
        },
        {
          id: 'pocket-money', path: '/finance/pocket-money', label: 'Pocket money', icon: PiggyBank,
          about: 'Money kept for learners, apart from school fees. It never shows in balances, invoices or reports.',
          words: 'deposits withdrawals',
          needs: 'finance.see', edits: 'finance.edit', load: () => import('../../pages/PocketMoney'),
        },
      ],
    },
    {
      label: 'Special cases',
      pages: [
        {
          id: 'fee-student-charges', path: '/finance/student-charges', label: 'Fees for one learner', icon: UserPen,
          about: 'Learners who pay something else than their class, such as transport.',
          words: 'student charges extra waive own fees',
          needs: 'finance.see', edits: 'finance.edit', load: fees, tab: 'student_charges',
        },
        {
          id: 'fee-categories', path: '/finance/fee-categories', label: 'Fee categories', icon: Tags,
          about: 'Learners who pay a different fee structure.',
          words: 'special categories',
          needs: 'finance.see', edits: 'finance.edit', load: fees, tab: 'categories',
        },
        {
          id: 'fee-opening-balances', path: '/finance/opening-balances', label: 'Opening balances', icon: History,
          about: 'What learners owed, or had paid ahead, before the school used this app.',
          words: 'student balances brought forward credit prepayment arrears import',
          needs: 'finance.see', edits: 'finance.edit', load: fees, tab: 'student_balances',
        },
        {
          id: 'fee-lost-books', path: '/finance/lost-books', label: 'Lost books', icon: BookX,
          about: 'Lost library books that families pay for. Put them on the invoice, or take a charge off again.',
          words: 'library textbooks charge lost damaged replacement surcharge refund found',
          needs: 'finance.see', edits: 'finance.edit', with: 'library',
          load: () => import('../../pages/LostBookCharges'),
        },
        {
          id: 'fee-sports', path: '/finance/sports', label: 'Sports charges', icon: Volleyball,
          about: 'What a sport costs for a term, and sports kit that a family pays for. Put it on the invoices, or take it off again.',
          words: 'sport fee games fee squad team rugby football swimming charge kit jersey lost damaged bursary',
          needs: 'finance.see', edits: 'finance.edit', with: 'sports',
          load: () => import('../../pages/SportsCharges'),
        },
        {
          id: 'fee-bus', path: '/finance/bus-fares', label: 'Bus fares', icon: Bus,
          about: 'What the school bus costs for a term, and who has paid it. Put it on the invoices, or take it off again.',
          words: 'transport fare school bus stop route charge unpaid arrears day scholars',
          needs: 'finance.see', edits: 'finance.edit', with: 'transport',
          load: () => import('../../pages/BusFares'),
        },
        {
          id: 'fee-stores', path: '/finance/goods', label: 'Goods and fees', icon: Shirt,
          about: 'What families pay for from the store, such as a uniform, and food that they bring instead of fees.',
          words: 'store uniform sweater charge maize beans firewood in kind goods instead of fees barter payment',
          needs: 'finance.see', edits: 'finance.edit', with: 'stores',
          load: () => import('../../pages/GoodsAndFees'),
        },
      ],
    },
    {
      label: 'Money out',
      pages: [
        {
          id: 'suppliers', path: '/finance/suppliers', label: 'Suppliers and bills', icon: Truck,
          about: 'What the school buys and owes: bills, payment vouchers, orders and petty cash.',
          words: 'expenses vouchers lpo purchase orders petty cash',
          needs: 'finance.see', edits: 'finance.edit', load: () => import('../../pages/Suppliers'),
        },
        {
          id: 'payroll', path: '/finance/payroll', label: 'Payroll', icon: HandCoins,
          about: 'Confidential: only those with full control of Finance can open it. PAYE, NSSF, SHIF and Housing Levy are worked out for you.',
          words: 'salaries payslips p9 paye nssf shif',
          needs: 'finance.payroll', load: () => import('../../pages/Payroll'),
        },
        {
          id: 'banking', path: '/finance/banking', label: 'Banking and cash', icon: Landmark,
          about: 'Where the school’s money is. Fees go to the right account by how they were paid.',
          words: 'bank accounts cashbook transfers mpesa paybill',
          needs: 'finance.see', edits: 'finance.edit', load: () => import('../../pages/Banking'),
        },
      ],
    },
    {
      label: 'Books',
      pages: [
        {
          id: 'fee-reports', path: '/finance/reports', label: 'Fee reports', icon: ChartColumn, main: true,
          about: 'Collections, arrears, receipts and more, to look at or print.',
          words: 'finance reports arrears defaulters collections clearance overpayments',
          needs: 'finance.see', load: () => import('../../pages/FinanceReports'),
        },
        {
          id: 'final-accounts', path: '/finance/accounts', label: 'Final accounts', icon: NotebookTabs,
          about: 'Trial balance, income and expenditure, balance sheet and closing the year.',
          words: 'ledger journal year end close lock entry books',
          needs: 'finance.see', edits: 'finance.edit', load: () => import('../../pages/FinalAccounts'),
        },
        {
          id: 'fee-audit', path: '/finance/audit', label: 'Audit log', icon: ShieldCheck,
          about: 'Every change to a money record: who made it, and what changed. Nobody can edit or delete an entry.',
          words: 'history trail',
          needs: 'finance.audit', load: () => import('../../pages/FeeAuditLog'),
        },
      ],
    },
    {
      label: 'Set up',
      pages: [
        {
          id: 'fees-structure', path: '/finance/fee-structure', label: 'Fee structure', icon: TableProperties,
          about: 'What each class pays each term.',
          words: 'voteheads level pricing',
          needs: 'finance.see', edits: 'finance.edit', load: () => import('../../pages/FeeStructure'),
        },
        {
          id: 'fee-settings', path: '/finance/settings', label: 'Finance settings', icon: Settings2,
          about: 'How payments are shared out, the working year, and the list of accounts.',
          words: 'chart of accounts defaults allocation',
          needs: 'finance.edit', load: () => import('../../pages/FinanceSettings'),
        },
      ],
    },
  ],
  today,
  learner: { needs: 'finance.see', load: () => import('./learner') },
  search: [findLearners({ needs: 'finance.see', table: 'learner_cards', page: 'finance-learner' }), receipts],
  setup: [
    { id: 'fee-structure', page: 'fees-structure', table: 'fee_structures', only: { status: 'published' }, title: 'Build your fee structure', why: 'Invoices and balances are worked out from it. Publish it when the amounts are right.' },
  ],
  help: () => import('./help'),
};
