import { useState } from 'react';
import '../../components/finance/finance.css';
import '../../components/library/library.css';
import Period from '../../components/books/Period';
import { Lent, Reading, WithStaff } from '../../components/library/LendingReports';
import LostReport from '../../components/library/LostReport';
import { Accessions, Classes, Deliveries, Issued, Left, Stock } from '../../components/library/Reports';
import { Needs, Years } from '../../components/library/YearReports';
import { dayOf } from '../../lib/format';
import { useTitles } from '../../lib/useTitles';
import { useWanted } from '../../lib/useWanted';
import { Field, Waiting } from '../../ui';

// isDay: what there was at the end of a day. isAlone: it has its own boxes to choose from.
const REPORTS = {
  stock: { name: 'Stock of each title', Part: Stock },
  issued: { name: 'Books of a class, to sign', Part: Issued, isAlone: true },
  years: { name: 'Textbooks, year by year', Part: Years, isAlone: true },
  needs: { name: 'Books and learners', Part: Needs, isAlone: true },
  classes: { name: 'Textbooks by class and subject', Part: Classes, isDay: true },
  lent: { name: 'Library books, lent and late', Part: Lent, isAlone: true },
  reading: { name: 'What is read', Part: Reading },
  staff: { name: 'Books with staff', Part: WithStaff, isAlone: true },
  lost: { name: 'Lost books and what became of them', Part: LostReport, isAlone: true },
  received: { name: 'Books received', Part: Deliveries },
  left: { name: 'Books that left', Part: Left },
  register: { name: 'Accession register', Part: Accessions },
};

// Library, Library reports: lists to look at, print, or open in Excel.
export default function LibraryReports({ school, access }) {
  const list = useTitles(school.id, { receipts: true, logo: true });
  const [report, setReport] = useState('stock');
  const today = dayOf();
  const thisYear = Number(today.slice(0, 4));
  const [period, setPeriod] = useState({ year: String(thisYear), from: `${thisYear}-01-01`, to: today });
  const [asked, setAsked] = useState(''); // which books, when another page opens the report of what is lent
  const [wanted, opened] = useWanted('report', 'show');
  if (wanted) { opened(); if (REPORTS[wanted.report]) setReport(wanted.report); setAsked(wanted.show || ''); }

  const first = Math.min(thisYear, ...list.receipts.map((one) => Number(one.received_on.slice(0, 4))));
  const years = Array.from({ length: thisYear - first + 1 }, (_, i) => thisYear - i);
  const { Part, isDay, isAlone } = REPORTS[report];
  const isWrong = isAlone ? false : !period.to || (!isDay && (!period.from || period.from > period.to));
  return (
    <div className="ui ui-page" data-department="library">
      <div className="ui-filters">
        <Field as="select" label="Report" value={report} onChange={(event) => setReport(event.target.value)}>
          {Object.entries(REPORTS).map(([id, { name }]) => <option key={id} value={id}>{name}</option>)}
        </Field>
        {!isAlone && <Period {...{ years, period, isDay }} onChange={setPeriod} />}
      </div>
      {!list.titles ? <Waiting label="Loading the figures" rows={8} failed={list.load.status === 'failed'} onRetry={list.refresh}>The figures did not load.</Waiting>
        : isWrong ? <p>Choose the days first.</p> : <Part key={`${report} ${period.from} ${period.to} ${asked}`} {...{ school, access, list, period, asked }} />}
    </div>
  );
}
