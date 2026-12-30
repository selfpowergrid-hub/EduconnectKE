import { useState } from 'react';
import { BookUser, Users } from 'lucide-react';
import '../../components/library/library.css';
import Listing from '../../components/common/Listing';
import SheetButtons from '../../components/common/SheetButtons';
import ReaderWindow from '../../components/library/ReaderWindow';
import { className, count, dayOf, longDate } from '../../lib/format';
import { books, total } from '../../lib/library';
import { printList } from '../../lib/printLibrary';
import { get } from '../../lib/saving';
import { gradeCodesForSchool } from '../../lib/schoolLevels';
import { supabase } from '../../lib/supabase';
import { together, useLoad } from '../../lib/useLoad';
import { useTitles } from '../../lib/useTitles';
import { useWanted } from '../../lib/useWanted';
import { Badge, Button, Field, Tabs, Waiting } from '../../ui';

const KINDS = [{ id: 'learners', label: 'Learners' }, { id: 'staff', label: 'Staff' }];
const EVERY = 'all';
const SHOW = {
  all: { name: 'Everyone' },
  out: { name: 'With books', test: (one) => one.out > 0, none: 'Nobody here has a book of the school.' },
  late: { name: 'With late books', test: (one) => one.late > 0, none: 'Nobody here has a late book.' },
};
const placeOf = (one) => `${one.level_id}|${one.stream_id || ''}`;

// Library, Borrowers: everyone who can have a book, with their class and what they have. It is all
// that the Library sees of a learner; the rest is in People, for who has that module.
export default function Borrowers({ school, access }) {
  const list = useTitles(school.id, { logo: true });
  const [wanted, opened] = useWanted('show', 'class');
  const [kind, setKind] = useState('learners');
  const [place, setPlace] = useState(EVERY); // a class with its stream, or everyone
  if (wanted) { opened(); setKind(wanted.show === 'staff' ? 'staff' : 'learners'); if (wanted.class) setPlace(`${wanted.class}|${wanted.stream || ''}`); }
  const isStaff = kind === 'staff';
  const [data, setData] = useState(null);
  const load = useLoad(`${school.id} ${kind}`, () => get(supabase.rpc('get_library_borrowers', { p_school_id: school.id, p_staff: isStaff })), (rows) => setData({ kind, rows }));
  const [reader, setReader] = useState({ turn: 0 });

  const all = data?.kind === kind ? data.rows : null;
  const order = gradeCodesForSchool(school.schoolType);
  const places = [...new Map((all || []).filter((one) => one.level_id).map((one) => [placeOf(one), className(one.level_id, one.stream)]))]
    .sort(([a], [b]) => order.indexOf(a.split('|')[0]) - order.indexOf(b.split('|')[0]));
  const isPlace = !isStaff && places.some(([id]) => id === place);
  const rows = (all || []).filter((one) => !isPlace || placeOf(one) === place);
  const name = isStaff ? 'Staff' : isPlace ? places.find(([id]) => id === place)[1] : 'Every class';
  const where = (one) => (isStaff ? one.job : className(one.level_id, one.stream)) || '';
  const sheet = (some) => ({
    name: `Library borrowers ${name}`,
    headings: [isStaff ? 'Name' : 'Learner', ...(isStaff ? ['Work'] : ['Admission number', 'Class']), 'Has now', 'Late', 'First one back by', 'Borrowed so far'],
    rows: some.map((one) => [one.name, ...(isStaff ? [where(one)] : [one.adm_no, where(one)]), one.out, one.late, one.next || '', one.lent]),
    onPrint: () => printList({
      school, logo: list.logo, title: `Library borrowers, ${name}`, isCounted: true, about: `On ${longDate(dayOf())}. ${count(some.filter((one) => one.out).length, 'person has', 'people have')} ${books(total(some, (one) => one.out))} of the school.`,
      rows: some,
      columns: [
        { label: isStaff ? 'Name' : 'Learner', value: (one) => one.name },
        ...(isStaff ? [] : [{ label: 'Adm no.', is: 'code', value: (one) => one.adm_no }]),
        { label: isStaff ? 'Work' : 'Class', value: where },
        { label: 'Has now', is: 'num', value: (one) => one.out },
        { label: 'Late', is: 'num', value: (one) => one.late },
      ],
    }),
  });
  const show = (one) => setReader((was) => ({ turn: was.turn + 1, id: one.id, isStaff, isOpen: true }));
  const both = together(list.load, load);

  return (
    <div className="ui ui-page" data-department="library">
      <Tabs label="Who" tabs={KINDS} value={kind} onChange={(next) => { setKind(next); }}>
        <Listing
          key={kind}
          first={!isStaff && places.length > 0 && (
            <Field as="select" label="Class" value={isPlace ? place : EVERY} onChange={(event) => setPlace(event.target.value)}>
              <option value={EVERY}>Every class</option>
              {places.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </Field>
          )}
          instead={all ? undefined : <Waiting label="Loading the borrowers" rows={8} failed={load.status === 'failed'} onRetry={load.reload}>The borrowers did not load.</Waiting>}
          title={name} label="Borrowers" rows={rows} placeholder={isStaff ? 'Name or work' : 'Name or admission number'} filter={{ label: 'Show', start: 'all', options: SHOW }}
          textOf={(one) => `${one.name} ${one.adm_no || ''} ${one.job || ''}`}
          describe={(some) => {
            const having = some.filter((one) => one.out).length;
            const late = total(some, (one) => one.late);
            return `${count(some.length, isStaff ? 'person' : 'learner', isStaff ? 'people' : 'learners')}. ${having ? `${having === some.length ? 'All of them have' : having === 1 ? 'One has' : `${having} have`} books of the school${late ? `, and ${count(late, 'book is', 'books are')} late` : ''}.` : 'Nobody has a book of the school now.'}`;
          }}
          actions={(some) => <SheetButtons school={school} disabled={!some.length || both.status !== 'ready'} sheet={() => sheet(some)} />}
          empty={{ icon: isStaff ? BookUser : Users, title: isStaff ? 'Nobody is on the staff list yet' : 'There are no learners yet', text: 'They come from the school register, in People.' }}
          columns={[
            { key: 'name', label: isStaff ? 'Name' : 'Learner', render: (one) => <><button type="button" className="ui-link" onClick={() => show(one)}>{one.name}</button><span className="ui-small">{isStaff ? where(one) : one.adm_no}</span></> },
            ...(isStaff ? [] : [{ key: 'class', label: 'Class', render: where }]),
            { key: 'out', label: 'Has now', align: 'right', render: (one) => (one.out ? books(one.out) : '–') },
            { key: 'late', label: 'Late', render: (one) => (one.late ? <Badge tone="warn">{one.late} late</Badge> : one.next ? <span className="ui-small">Back by {longDate(one.next)}</span> : '') },
            { key: 'lent', label: 'Borrowed so far', align: 'right', isWide: true, render: (one) => one.lent || '–' },
            { key: 'open', label: <span className="sr-only">Open</span>, align: 'right', isWide: true, render: (one) => <Button small onClick={() => show(one)}>See the books<span className="sr-only"> of {one.name}</span></Button> },
          ]}
        />
      </Tabs>
      {reader.turn > 0 && <ReaderWindow key={reader.turn} open={reader.isOpen} id={reader.id} isStaff={reader.isStaff} {...{ school, access }} onClose={() => setReader((was) => ({ ...was, isOpen: false }))} onChanged={load.reload} />}
    </div>
  );
}
