import { useState } from 'react';
import { classOfLoss, LOSSES } from '../../lib/followUp';
import { className, dayOf, money, subjectName } from '../../lib/format';
import { books, total } from '../../lib/library';
import { printList } from '../../lib/printLibrary';
import { get } from '../../lib/saving';
import { byClass } from '../../lib/schoolLevels';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { Field, Waiting } from '../../ui';
import Report from '../reports/Report';

const name = (loss) => className(loss.then_level_id, loss.then_stream) || classOfLoss(loss) || 'No class';
const BY = {
  class: { name: 'Class', of: name, sort: (a, b) => byClass({ level_id: a.first.then_level_id, stream: a.first.then_stream }, { level_id: b.first.then_level_id, stream: b.first.then_stream }) },
  subject: { name: 'Subject', of: (loss) => subjectName(loss.subject) || 'No subject' },
  title: { name: 'Title', of: (loss) => loss.title },
};
// What became of them. Charged and paid: the money is asked for, or there.
const ENDS = [
  { label: LOSSES.found.name, states: ['found', 'charge_back'] }, { label: LOSSES.replaced.name, states: ['replaced'] }, { label: 'Charged or paid', states: ['charged', 'paid'] },
  { label: LOSSES.excused.name, states: ['excused'] }, { label: 'Not settled', states: ['open', 'to_charge'] },
];

// Library reports, Lost books and what became of them: of one year, added up by class, subject or title.
export default function LostReport({ school, list }) {
  const thisYear = Number(dayOf().slice(0, 4));
  const [year, setYear] = useState(thisYear);
  const [by, setBy] = useState('class');
  const [first, setFirst] = useState(thisYear);
  useLoad(school.id, () => get(supabase.from('library_loans').select('given_on').eq('school_id', school.id).order('given_on').limit(1)), ([one]) => setFirst(Number(one?.given_on.slice(0, 4)) || thisYear));
  const [data, setData] = useState(null);
  const load = useLoad(`${school.id} ${year}`, () => get(supabase.rpc('get_library_losses', { p_school_id: school.id, p_year: year })), (losses) => setData({ year, losses }));
  const pick = (
    <div className="ui-filters">
      <Field as="select" label="Year" value={year} onChange={(event) => setYear(Number(event.target.value))}>{Array.from({ length: thisYear - first + 1 }, (_, i) => thisYear - i).map((one) => <option key={one}>{one}</option>)}</Field>
      <Field as="select" label="Added up by" value={by} onChange={(event) => setBy(event.target.value)}>{Object.entries(BY).map(([key, one]) => <option key={key} value={key}>{one.name}</option>)}</Field>
    </div>
  );
  if (data?.year !== year) return <>{pick}<Waiting label="Loading the report" rows={8} failed={load.status === 'failed'} onRetry={load.reload}>The report did not load.</Waiting></>;

  const lost = data.losses.filter((one) => one.how === 'lost' && one.ended_on.startsWith(String(year)));
  const figuresOf = (some) => ({
    lost: some.length, ends: ENDS.map(({ states }) => some.filter((one) => states.includes(one.state)).length),
    worth: total(some.filter((one) => one.state !== 'found'), (one) => one.price || 0), asked: total(some.filter((one) => ['charged', 'paid'].includes(one.state)), (one) => one.amount || 0),
  });
  const { of, sort = (a, b) => a.name.localeCompare(b.name) } = BY[by];
  const rows = [...new Set(lost.map(of))].map((one) => { const some = lost.filter((loss) => of(loss) === one); return { id: one, name: one, first: some[0], ...figuresOf(some) }; }).sort(sort);
  const sum = { id: 'all', ...figuresOf(lost) };
  const dash = (n) => (n ? money(n) : '–');
  const title = `Lost books and what became of them, ${year}`;
  const about = 'Worth is the price of new copies, for the books that are really gone.';
  const heading = `${BY[by].name}${by === 'class' ? ' when they got it' : ''}`;
  return (
    <>
      {pick}
      <Report
        key={`${year} ${by}`} school={school}
        report={{
          title, about: `${books(lost.length)} lost. ${about}`, rows, total: sum,
          columns: [
            { key: 'name', label: BY[by].name, render: (row) => row.name || 'Together' },
            { key: 'lost', label: 'Lost', align: 'right', render: (row) => <strong>{money(row.lost)}</strong> },
            ...ENDS.map(({ label }, i) => ({ key: label, label, align: 'right', isWide: i < 4, render: (row) => dash(row.ends[i]) })),
            { key: 'worth', label: 'Worth', isWide: true, align: 'right', render: (row) => dash(row.worth) },
          ],
          paper: title, file: `Lost books ${year}`,
          headings: [heading, 'Lost', ...ENDS.map((one) => one.label), 'Worth', 'Charged or paid (KES)'],
          line: (row) => [row.name, row.lost, ...row.ends, row.worth, row.asked],
          foot: [['Together', sum.lost, ...sum.ends, sum.worth, sum.asked]],
          onPrint: () => printList({
            school, logo: list.logo, title, about, isWide: true, rows, all: { sum: 'Together', ...sum }, sign: ['Librarian (name, sign, date)', 'Head of institution (sign, stamp)'],
            columns: [
              { label: heading, value: (row) => row.name }, { label: 'Lost', is: 'num', value: (row) => row.lost },
              ...ENDS.map(({ label }, i) => ({ label, of: 'What became of them', is: 'num', value: (row) => row.ends[i] })),
              { label: 'Worth (KES)', is: 'num', value: (row) => row.worth }, { label: 'Charged or paid (KES)', is: 'num', value: (row) => row.asked },
            ],
          }),
          none: { title: `No book was lost in ${year}`, text: 'Choose another year.' },
        }}
      />
    </>
  );
}
