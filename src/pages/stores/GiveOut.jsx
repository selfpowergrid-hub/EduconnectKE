import { useState } from 'react';
import { PackageMinus, Plus } from 'lucide-react';
import '../../components/finance/finance.css';
import '../../components/stores/stores.css';
import Listing from '../../components/common/Listing';
import GiveOutWindow from '../../components/stores/GiveOut';
import IssueView from '../../components/stores/IssueView';
import { count, dayAfter, dayOf, kes, longDate, money } from '../../lib/format';
import { costsOf, givenInWords, isBack, KINDS_OF_TAKER, monthsOf, toInWords } from '../../lib/issues';
import { useIssues, useTakers } from '../../lib/useIssues';
import { together } from '../../lib/useLoad';
import { useStores } from '../../lib/useStores';
import { useWanted } from '../../lib/useWanted';
import { Badge, Button, Field, Waiting } from '../../ui';

// Stores, Give out: every issue voucher, and the window to make one.
export default function GiveOut({ school, access }) {
  const mayEdit = access.can('stores.edit');
  const times = monthsOf(dayOf(), dayAfter);
  const [time, setTime] = useState(times[0].id);
  const { from, to, name: during } = times.find((one) => one.id === time) || times[0];
  const store = useStores(school.id);
  const people = useTakers(school.id, mayEdit);
  const past = useIssues(school.id, from, to);
  const [wanted, opened] = useWanted('issue', 'item', 'add');
  const [window, setWindow] = useState(null); // { view: id }, or { item, again, isSame } to give out
  const load = mayEdit ? together(store, people) : store;
  const open = window || (wanted?.issue ? { view: wanted.issue } : wanted && mayEdit && load.status === 'ready' ? { item: wanted.item } : null);
  const close = () => { setWindow(null); if (wanted) opened(); };
  const show = (next) => { if (wanted) opened(); setWindow(next); };
  const refresh = () => Promise.all([store.reload(), past.reload(), ...(mayEdit ? [people.reload()] : [])]);
  const today = dayOf();
  const one = (key, name) => [key, { name, test: (row) => !row.is_void && row.to_kind === key, none: 'Nothing in this time.' }];
  const options = {
    all: { name: 'All that went out', test: (row) => !row.is_void, none: 'Nothing went out in this time.' },
    today: { name: 'Today', test: (row) => !row.is_void && row.day === today, none: 'Nothing went out today yet.' },
    ...Object.fromEntries([one('place', 'To a place'), ...Object.entries(KINDS_OF_TAKER).filter(([key]) => past.issues.some((row) => row.to_kind === key)).map(([key, name]) => one(key, `To ${name[0].toLowerCase()}${name.slice(1)}`.replace('To sports', 'To Sports')))]),
    supplier: { name: 'Back to the supplier', test: (row) => !row.is_void && isBack(row), none: 'Nothing went back in this time.' },
    void: { name: 'Taken back', test: (row) => row.is_void, none: 'No voucher was taken back in this time.' },
  };
  return (
    <div className="ui ui-page" data-department="stores">
      {mayEdit && load.status === 'failed' && <Waiting failed onRetry={load.reload}>What is in the store did not load, so nothing can be given out yet.</Waiting>}
      <Listing
        key={time} title="Given out" rows={past.issues} placeholder="Number, who got it, or item" filter={{ label: 'Show', start: 'all', options }}
        textOf={(row) => [row.siv_no, row.book_no, toInWords(row), row.taken_by, row.what_for, ...row.lines.map((line) => line.name)].join(' ')}
        first={<Field as="select" label="Time" value={time} onChange={(event) => setTime(event.target.value)}>{times.map((each) => <option key={each.id} value={each.id}>{each.name}</option>)}</Field>}
        instead={past.status !== 'ready' && !past.issues.length && <Waiting label="Loading the vouchers" rows={8} failed={past.status === 'failed'} onRetry={past.reload}>The vouchers did not load.</Waiting>}
        describe={(rows) => { const { cost } = costsOf(rows.filter((row) => !row.is_void).flatMap((row) => row.lines)); return `${count(rows.length, 'voucher')}${cost ? `, for ${kes(cost)}` : ''}.`; }}
        actions={mayEdit && <Button icon={Plus} variant="primary" disabled={load.status !== 'ready'} onClick={() => show({})}>Give out</Button>}
        empty={{ icon: PackageMinus, title: time === 'days' ? 'Nothing went out in the last 30 days' : `Nothing went out in ${during}`, text: 'When something leaves the store, write it down here. You get a voucher with its own number, to print and sign.' }}
        columns={[
          { key: 'to', label: 'Who got it', render: (row) => <><button type="button" className="ui-link" onClick={() => show({ view: row.id })}>{toInWords(row)}</button><span className="ui-small">{row.siv_no}<span className="ui-phone-only">, {longDate(row.day)}</span></span></> },
          { key: 'what', label: 'What', render: (row) => <>{givenInWords(row.lines)}{row.is_void && <span className="fi-under"><Badge tone="bad">Taken back</Badge></span>}</> },
          { key: 'day', label: 'Day', isWide: true, render: (row) => <>{longDate(row.day)}{row.what_for && <span className="ui-small">{row.what_for}</span>}</> },
          { key: 'by', label: 'Taken by', isWide: true, render: (row) => row.taken_by || '–' },
          { key: 'cost', label: 'Cost (KES)', align: 'right', isWide: true, render: (row) => { const { cost } = costsOf(row.lines); return row.is_void || !cost ? '–' : money(cost); } },
        ]}
      />
      {open?.view && <IssueView key={open.view} id={open.view} {...{ school, access }} onClose={close} onChanged={refresh} onAgain={(again, isSame) => { if (load.status === 'ready') show({ again, isSame }); }} />}
      {open && !open.view && <GiveOutWindow key={open.again?.id || open.item || 'new'} {...{ store, people, school, access }} itemId={open.item} again={open.again} isSame={open.isSame} onClose={close} onSaved={async (id) => { await refresh(); show({ view: id }); }} />}
    </div>
  );
}
