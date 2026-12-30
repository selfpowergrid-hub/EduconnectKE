import { useState } from 'react';
import '../components/finance/finance.css';
import Employees from '../components/payroll/Employees';
import P9 from '../components/payroll/P9';
import PayProfile from '../components/payroll/PayProfile';
import { FundWindow, SalariesWindow, SlipView } from '../components/payroll/PayWindows';
import Run from '../components/payroll/Run';
import Statutory from '../components/payroll/Statutory';
import { usePayroll } from '../lib/usePayroll';
import { useWanted } from '../lib/useWanted';
import { Tabs, Waiting } from '../ui';

const TABS = [{ id: 'employees', label: 'Employees' }, { id: 'run', label: 'Payroll of a month' }, { id: 'statutory', label: 'Tax and funds' }, { id: 'p9', label: 'P9 cards' }];
const PAGES = { employees: Employees, run: Run, statutory: Statutory, p9: P9 };

// Where the work is: the oldest payroll of the last three months that is not paid, or else
// this month.
function firstPeriod(book) {
  const now = new Date();
  const recent = [2, 1, 0].map((back) => new Date(now.getFullYear(), now.getMonth() - back, 1)).map((day) => ({ year: day.getFullYear(), month: day.getMonth() + 1 }));
  return recent.find(({ year, month }) => ['draft', 'approved'].includes(book.runOf(year, month)?.status)) || recent[2];
}

// Finance, Payroll. Only someone who may change all of Finance gets here (src/modules).
export default function Payroll({ school }) {
  const book = usePayroll(school.id);
  const [tab, setTab] = useState('employees');
  const [wanted, opened] = useWanted('show'); // the overview opens the payroll of the month
  if (wanted) { opened(); if (PAGES[wanted.show]) setTab(wanted.show); }
  const [period, setPeriod] = useState(null);
  if (book.runs && !period) setPeriod(firstPeriod(book));
  const [paid, setPaid] = useState(0);
  const [window, setWindow] = useState({ turn: 0 });
  const show = (what, values) => setWindow((was) => ({ turn: was.turn + 1, what, isOpen: true, ...values }));

  const isThere = !!book.runs && !!period;
  const failed = book.load.status === 'failed';
  const Page = PAGES[tab];
  const person = window.what === 'pay' && book.staff?.find((one) => one.id === window.id);
  const common = { open: window.isOpen, school, book, onClose: () => setWindow((was) => ({ ...was, isOpen: false })) };
  return (
    <div className="ui ui-page" data-department="finance">
      {failed && <Waiting failed onRetry={book.load.reload}>{isThere ? 'The payroll did not load again, so what you see may be old.' : 'The payroll did not load.'}</Waiting>}
      {!isThere && !failed && <Waiting label="Loading the payroll" rows={8} />}
      {isThere && <Tabs label="Payroll" tabs={TABS} value={tab} onChange={setTab}><Page key={tab} {...{ school, book }} period={period} onPeriod={(year, month) => setPeriod({ year, month })} turn={paid} onOpen={show} /></Tabs>}
      {person && <PayProfile key={window.turn} {...common} person={person} />}
      {window.what === 'slip' && <SlipView key={window.turn} {...common} run={window.run} slip={window.slip} />}
      {window.what === 'salaries' && <SalariesWindow key={window.turn} {...common} run={window.run} net={window.net} people={window.people} />}
      {window.what === 'fund' && <FundWindow key={window.turn} {...common} {...{ kind: window.kind, owed: window.owed, year: window.year, month: window.month }} onSaved={async () => { setPaid((n) => n + 1); await book.refresh(); }} />}
    </div>
  );
}
