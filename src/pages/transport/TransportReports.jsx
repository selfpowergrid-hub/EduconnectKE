import { useState } from 'react';
import '../../components/transport/transport.css';
import Period from '../../components/books/Period';
import { Absences, Bills, BusCosts, LateTrips, MonthCosts, Punctual, Riders, WaysByClass } from '../../components/transport/Reports';
import { dayAfter, dayOf } from '../../lib/format';
import { useWanted } from '../../lib/useWanted';
import { Field } from '../../ui';

// isNow: how it is today, so there are no days to choose.
const REPORTS = {
  ways: { name: 'Ways to school, by class', Part: WaysByClass, isNow: true },
  riders: { name: 'Who rode the bus', Part: Riders },
  absences: { name: 'Absences', Part: Absences },
  punctual: { name: 'Buses on time', Part: Punctual },
  late: { name: 'Late trips', Part: LateTrips },
  costs: { name: 'What each bus costs', Part: BusCosts },
  months: { name: 'Costs month by month', Part: MonthCosts },
  bills: { name: 'Beside the bills of Finance', Part: Bills },
};

// Transport, Transport reports: lists to look at, print, or open in Excel.
export default function TransportReports({ school, access }) {
  const today = dayOf();
  const year = Number(today.slice(0, 4));
  const [report, setReport] = useState('ways');
  const [period, setPeriod] = useState({ year: String(year), from: `${year}-01-01`, to: today });
  const [wanted, opened] = useWanted('report');
  if (wanted) { opened(); if (REPORTS[wanted.report]) setReport(wanted.report); }
  const { Part, isNow } = REPORTS[report];
  const isRight = period.from && period.to && period.from <= period.to && period.to <= dayAfter(period.from, 366);
  return (
    <div className="ui ui-page" data-department="transport">
      <div className="ui-filters">
        <Field as="select" label="Report" value={report} onChange={(event) => setReport(event.target.value)}>
          {Object.entries(REPORTS).map(([id, { name }]) => <option key={id} value={id}>{name}</option>)}
        </Field>
        {!isNow && <Period years={[year, year - 1, year - 2]} period={period} onChange={setPeriod} />}
      </div>
      {!isNow && !isRight ? <p>Choose the first and the last day, a year at most.</p> : <Part key={`${report} ${period.from} ${period.to}`} {...{ school, access, period }} />}
    </div>
  );
}
