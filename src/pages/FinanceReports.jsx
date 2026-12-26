import { useState } from 'react';
import { useNavigate } from 'react-router';
import '../components/fees/fees.css';
import { YearSelect } from '../components/fees/FeeFilters';
import Learners from '../components/reports/Learners';
import { Cashiers, Concessions, Daily, Receipts, Summary, Voteheads } from '../components/reports/Money';
import { EVERY, useFeeList } from '../lib/useFeeList';
import { useFeeReports } from '../lib/useFeeReports';
import { useWanted } from '../lib/useWanted';
import { addressOf } from '../modules';
import { Field, Waiting } from '../ui';

const REPORTS = [
  ['What learners owe', { arrears: 'Arrears', aged: 'Arrears, term by term', defaulters: 'Arrears, with phone numbers', overpayments: 'Paid ahead', clearance: 'Fully paid' }],
  ['What came in', { summary: 'Billed and received', daily: 'Payments of a day', receipts: 'Receipts of the year', cashier: 'Who recorded the payments', voteheads: 'By votehead', concessions: 'Discounts and bursaries' }],
];
const PARTS = { summary: Summary, daily: Daily, receipts: Receipts, cashier: Cashiers, voteheads: Voteheads, concessions: Concessions };

// Finance, Fee reports: lists to look at, print, or open in Excel.
export default function FinanceReports({ school, access }) {
  const book = useFeeReports(school.id);
  const list = useFeeList({ school, students: book.students, streams: book.streams, sort: 'balance' });
  const [report, setReport] = useState('summary');
  // Home opens the arrears, and someone may come back here from the page of a learner.
  const [wanted, opened] = useWanted('report');
  const year = Number(wanted?.year) || book.year;
  if (wanted) {
    opened();
    if (year !== book.year) book.setYear(year);
    if (REPORTS.some(([, names]) => names[wanted.report])) setReport(wanted.report);
    list.open({ sort: 'balance', ...wanted, term: ['1', '2', '3'].includes(wanted.term) ? wanted.term : EVERY });
  }
  const navigate = useNavigate();
  const onLeave = () => navigate(addressOf(access.find('fee-reports'), { ...list.address, report, year: book.year }), { replace: true });
  const Part = PARTS[report] || Learners;
  return (
    <div className="ui ui-page" data-department="finance">
      <div className="ui-filters">
        <Field as="select" label="Report" value={report} onChange={(event) => setReport(event.target.value)}>
          {REPORTS.map(([group, names]) => <optgroup key={group} label={group}>{Object.entries(names).map(([id, name]) => <option key={id} value={id}>{name}</option>)}</optgroup>)}
        </Field>
        {report !== 'daily' && <YearSelect book={book} />}
      </div>
      {!book.isReady ? <Waiting label="Loading the figures" rows={8} failed={book.load.status === 'failed'} onRetry={book.load.reload} /> : <Part key={report} kind={report} {...{ school, book, list, access, onLeave }} />}
    </div>
  );
}
