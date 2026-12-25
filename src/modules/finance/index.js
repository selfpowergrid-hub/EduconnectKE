import { ChartColumn, Receipt, Scale, Wallet } from 'lucide-react';
import home from './home';
import receipts from './search';

const FINANCE = ['accountant', 'bursar', 'auditor'];
const fees = () => import('../../pages/Fees');

export default {
  key: 'finance',
  path: '/finance',
  label: 'Finance',
  icon: Wallet,
  about: 'Fees, receipts, suppliers, payroll and final accounts',
  roles: FINANCE,
  groups: [
    {
      pages: [
        {
          id: 'finance', path: '/finance', label: 'Overview', title: 'Finance', overview: true,
          about: 'Money in, money out and what is still owed.',
          roles: FINANCE,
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
          roles: FINANCE, load: fees, tab: 'balances',
        },
        {
          id: 'fee-invoices', path: '/finance/invoices', label: 'Invoices',
          about: 'Bill a class or the whole school for a term, and see every invoice.',
          words: 'generate invoices billing',
          roles: FINANCE, load: fees, tab: 'invoices',
        },
        {
          id: 'fee-payments', path: '/finance/payments', label: 'Payments', icon: Receipt, main: true,
          about: 'Every fee payment of the year, with its receipt.',
          words: 'receipts mpesa transactions',
          roles: FINANCE, load: fees, tab: 'transactions',
        },
        {
          id: 'fee-discounts', path: '/finance/discounts', label: 'Discounts and bursaries',
          about: 'Money taken off a bill, and who gave it.',
          words: 'concessions waivers sponsors cdf scholarships',
          roles: FINANCE, load: fees, tab: 'concessions',
        },
        {
          id: 'pocket-money', path: '/finance/pocket-money', label: 'Pocket money',
          about: 'Money kept for learners, apart from school fees. It never shows in balances, invoices or reports.',
          words: 'deposits withdrawals',
          roles: FINANCE, load: () => import('../../pages/PocketMoney'),
        },
        // Opened from the tabs at the top of the fee pages.
        {
          id: 'fee-student-charges', path: '/finance/student-charges', label: 'Student charges', hidden: true,
          about: 'Extra charges for one learner, such as transport or a lost book.',
          roles: FINANCE, load: fees, tab: 'student_charges',
        },
        {
          id: 'fee-categories', path: '/finance/fee-categories', label: 'Fee categories', hidden: true,
          about: 'Learners who pay a different fee structure.',
          words: 'special categories',
          roles: FINANCE, load: fees, tab: 'categories',
        },
        {
          id: 'fee-opening-balances', path: '/finance/opening-balances', label: 'Opening balances', hidden: true,
          about: 'What learners owed, or had paid ahead, before the school used this app.',
          words: 'student balances brought forward credit prepayment',
          roles: FINANCE, load: fees, tab: 'student_balances',
        },
      ],
    },
    {
      label: 'Money out',
      pages: [
        {
          id: 'suppliers', path: '/finance/suppliers', label: 'Suppliers and bills',
          about: 'What the school buys and owes: bills, payment vouchers, orders and petty cash.',
          words: 'expenses vouchers lpo purchase orders petty cash',
          roles: FINANCE, load: () => import('../../pages/Suppliers'),
        },
        {
          id: 'payroll', path: '/finance/payroll', label: 'Payroll',
          about: 'Confidential: only the admin and the bursar can open it. PAYE, NSSF, SHIF and Housing Levy are worked out for you.',
          words: 'salaries payslips p9 paye nssf shif',
          // The accountant and the auditor must not see salaries; the database refuses them too.
          roles: ['bursar'], load: () => import('../../pages/Payroll'),
        },
        {
          id: 'banking', path: '/finance/banking', label: 'Banking and cash',
          about: 'Where the school’s money is. Fees go to the right account by how they were paid.',
          words: 'bank accounts cashbook transfers mpesa paybill',
          roles: FINANCE, load: () => import('../../pages/Banking'),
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
          roles: FINANCE, load: () => import('../../pages/FinanceReports'),
        },
        {
          id: 'final-accounts', path: '/finance/accounts', label: 'Final accounts',
          about: 'Trial balance, income and expenditure, balance sheet and closing the year.',
          words: 'ledger journal year end',
          roles: FINANCE, load: () => import('../../pages/FinalAccounts'),
        },
        {
          id: 'fee-audit', path: '/finance/audit', label: 'Audit log',
          about: 'Every change to a money record: who made it, and what changed. Nobody can edit or delete an entry.',
          words: 'history trail',
          roles: ['auditor'], load: () => import('../../pages/FeeAuditLog'),
        },
      ],
    },
    {
      label: 'Set up',
      pages: [
        {
          id: 'fees-structure', path: '/finance/fee-structure', label: 'Fee structure',
          about: 'What each class pays each term.',
          words: 'voteheads level pricing',
          roles: FINANCE, load: () => import('../../pages/Settings'), tab: 'fees',
        },
        {
          id: 'fee-settings', path: '/finance/settings', label: 'Finance settings',
          about: 'How payments are shared out, the working year, and the list of accounts.',
          words: 'chart of accounts defaults allocation',
          roles: ['accountant', 'bursar'], load: () => import('../../pages/FinanceSettings'),
        },
      ],
    },
  ],
  home,
  learner: { roles: FINANCE, load: () => import('./learner') },
  search: [receipts],
  setup: [
    { id: 'fee-structure', page: 'fees-structure', table: 'fee_structures', only: { status: 'published' }, title: 'Build your fee structure', why: 'Invoices and balances are worked out from it. Publish it when the amounts are right.' },
  ],
  help: () => import('./help'),
};
