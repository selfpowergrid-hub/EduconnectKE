import { useState } from 'react';
import { PackageCheck, PackageOpen, Plus, Shirt } from 'lucide-react';
import '../../components/sports/sports.css';
import Listing from '../../components/common/Listing';
import SheetButtons from '../../components/common/SheetButtons';
import GiveKitWindow from '../../components/sports/GiveKitWindow';
import KitLossWindow from '../../components/sports/KitLossWindow';
import { KitPast, StockWindow } from '../../components/sports/KitPast';
import KitWindow from '../../components/sports/KitWindow';
import TakeBackWindow from '../../components/sports/TakeBackWindow';
import { LOSSES } from '../../lib/followUp';
import { className, count, dayOf, longDate } from '../../lib/format';
import { shortDay } from '../../lib/printLibrary';
import { printKitHeld, printKitOut } from '../../lib/printSports';
import { get } from '../../lib/saving';
import { kitInWords, moreAboutKit, pieces } from '../../lib/sportsKit';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { useWanted } from '../../lib/useWanted';
import { Badge, Button, EmptyState, Field, Tabs, Waiting } from '../../ui';

const TABS = [{ id: 'out', label: 'Who has what' }, { id: 'kit', label: 'What we have' }, { id: 'lost', label: 'Lost and damaged' }];
// Which list on which tab the address can ask for, as Home does.
const SHOWN = { late: 'out', left: 'out', lost: 'lost' };
const whoIs = (one) => (one.is_staff ? 'Member of staff' : [className(one.level_id, one.stream), one.adm_no].filter(Boolean).join(', '));

// Sports, Kit: what the department holds, who has it, and what was lost.
export default function Kit({ school, access }) {
  const [data, setData] = useState(null);
  const load = useLoad(school.id, () => get(supabase.rpc('get_sports_kit', { p_school_id: school.id })), setData);
  const [wanted] = useWanted('show');
  const [chosenTab, setTab] = useState(null);
  const tab = chosenTab || SHOWN[wanted?.show] || 'out';
  // { what: 'give' | 'back' | 'add' | 'change' | 'past' | 'stock' | 'loss', ... }. The kit and the loss are looked up again
  // each time, so that a window shows what was loaded last.
  const [open, setOpen] = useState(null);
  const mayEdit = access.can('sports.edit');
  if (!data) return <div className="ui ui-page" data-department="sports"><Waiting label="Loading the kit" rows={6} failed={load.status === 'failed'} onRetry={load.reload}>The kit did not load.</Waiting></div>;

  const close = () => setOpen(null);
  const kit = open?.kit && data.kit.find((one) => one.id === open.kit);
  const loss = open?.loss && data.lost.find((one) => one.id === open.loss);
  const common = { school, onSaved: load.reload };
  const windows = (
    <>
      {open?.what === 'give' && <GiveKitWindow data={data} {...common} onClose={close} />}
      {open?.what === 'back' && <TakeBackWindow loans={open.loans} {...common} onClose={close} />}
      {open?.what === 'add' && <KitWindow kit={null} sports={data.sports} {...common} onClose={close} />}
      {open?.what === 'past' && kit && <KitPast kit={kit} school={school} mayEdit={mayEdit} onClose={close} onChanged={load.reload} onStock={() => setOpen({ what: 'stock', kit: kit.id })} onChange={() => setOpen({ what: 'change', kit: kit.id })} />}
      {open?.what === 'stock' && kit && <StockWindow kit={kit} {...common} onClose={() => setOpen({ what: 'past', kit: kit.id })} />}
      {open?.what === 'change' && kit && <KitWindow kit={kit} sports={data.sports} {...common} onClose={() => setOpen({ what: 'past', kit: kit.id })} />}
      {open?.what === 'loss' && loss && <KitLossWindow loss={loss} canCharge={data.can_charge} access={access} {...common} onClose={close} />}
    </>
  );
  if (!data.kit.length) {
    return (
      <div className="ui ui-page" data-department="sports">
        <EmptyState icon={Shirt} title="No kit in the list yet" action={mayEdit && <Button variant="primary" icon={Plus} onClick={() => setOpen({ what: 'add' })}>Add the first kit</Button>}>
          {mayEdit ? 'Add each kind of kit with how many there are, such as 25 match jerseys. Then give it out.' : 'The games teachers have not made the list yet.'}
        </EmptyState>
        {windows}
      </div>
    );
  }
  return (
    <div className="ui ui-page" data-department="sports">
      {load.status === 'failed' && <Waiting failed onRetry={load.reload}>The list did not load again, so what you see may be old.</Waiting>}
      <Tabs label="What to show" tabs={TABS} value={tab} onChange={setTab}>
        <div className="sp-tabbed">
          {tab === 'out' ? <Out key={wanted?.show} rows={data.out} show={wanted?.show} school={school} mayEdit={mayEdit} onOpen={setOpen} />
            : tab === 'kit' ? <Held rows={data.kit} school={school} mayEdit={mayEdit} onOpen={setOpen} />
            : <Lost rows={data.lost} school={school} onOpen={setOpen} />}
        </div>
      </Tabs>
      {windows}
    </div>
  );
}

function Out({ rows, show, school, mayEdit, onOpen }) {
  const today = dayOf();
  const [squad, setSquad] = useState('');
  const [ticked, setTicked] = useState([]);
  const squads = [...new Map(rows.filter((one) => one.squad_id).map((one) => [one.squad_id, one.squad])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  const some = rows.filter((one) => !squad || one.squad_id === squad);
  const chosen = rows.filter((one) => ticked.includes(one.id));
  const flip = (id) => setTicked((was) => (was.includes(id) ? was.filter((one) => one !== id) : [...was, id]));
  const isLate = (one) => one.due_on && one.due_on < today;
  const filter = {
    label: 'Show', start: show === 'late' || show === 'left' ? show : 'all',
    options: {
      all: { name: 'All that is out' },
      late: { name: 'Should be back', test: isLate, none: 'Nothing is late.' },
      quit: { name: 'No longer in a squad', test: (one) => !one.playing && one.at_school, none: 'Whoever has kit is in a squad.' },
      left: { name: 'Left the school', test: (one) => !one.at_school, none: 'Nobody who left still has kit.' },
      staff: { name: 'With staff', test: (one) => one.is_staff, none: 'No member of staff has kit.' },
    },
  };
  const sheet = (found) => () => ({
    name: 'Sports kit given out', headings: ['Name', 'Adm. no.', 'Class', 'Kit', 'Number', 'How many', 'Squad', 'Given on', 'Back by', 'Note'],
    rows: found.map((one) => [one.name, one.adm_no || '', one.is_staff ? 'Staff' : className(one.level_id, one.stream), one.kit, one.number || '', one.quantity, one.squad || '', one.given_on, one.due_on || '', one.note || '']),
    onPrint: () => printKitOut({ school, rows: found, today }),
  });
  return (
    <>
      <Listing
        key={squad} title="Who has what" rows={some} textOf={(one) => `${one.name} ${one.adm_no || ''} ${one.kit} ${one.number || ''} ${one.squad || ''}`} placeholder="Name, kit or number" filter={filter}
        first={squads.length > 0 && (
          <Field as="select" label="Squad" value={squad} onChange={(event) => { setTicked([]); setSquad(event.target.value); }}>
            <option value="">All squads</option>
            {squads.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </Field>
        )}
        describe={(found) => `${count(pieces(found), 'piece')} with ${count(new Set(found.map((one) => one.student_id || one.staff_id || one.name)).size, 'person', 'people')}`}
        actions={(found) => (
          <>
            {mayEdit && <Button variant="primary" icon={PackageOpen} onClick={() => onOpen({ what: 'give' })}>Give out</Button>}
            {mayEdit && found.length > 1 && <Button onClick={() => setTicked(found.every((one) => ticked.includes(one.id)) ? [] : found.map((one) => one.id))}>{found.every((one) => ticked.includes(one.id)) ? 'Untick all' : `Tick all ${found.length}`}</Button>}
            <SheetButtons school={school} disabled={!found.length} sheet={sheet(found)} />
          </>
        )}
        empty={{ icon: Shirt, title: 'Nobody has kit now', text: 'What is given out shows here until it comes back.' }}
        columns={[
          {
            key: 'name', label: 'Name', render: (one) => {
              const who = <span><strong>{one.name}</strong><span className="ui-small">{whoIs(one)}</span>{!one.at_school && <Badge tone="warn">Left the school</Badge>}{one.at_school && !one.playing && <Badge tone="warn">Not in a squad now</Badge>}</span>;
              return mayEdit ? <label className="sp-tick"><input type="checkbox" checked={ticked.includes(one.id)} onChange={() => flip(one.id)} />{who}</label> : who;
            },
          },
          { key: 'kit', label: 'Kit', render: (one) => <>{kitInWords(one)}<span className="ui-small ui-wide-only">{one.squad}</span><span className={isLate(one) ? 'ui-small ui-phone-only ui-warn' : 'ui-small ui-phone-only'}>{one.due_on ? `Back by ${longDate(one.due_on)}` : `Since ${longDate(one.given_on)}`}</span></> },
          { key: 'given', label: 'Given on', isWide: true, render: (one) => <>{longDate(one.given_on)}{one.note && <span className="ui-small">{one.note}</span>}</> },
          { key: 'due', label: 'Back by', isWide: true, render: (one) => (one.due_on ? <Badge tone={isLate(one) ? 'bad' : 'neutral'}>{longDate(one.due_on)}</Badge> : <span className="ui-small">Not said</span>) },
          ...(mayEdit ? [{ key: 'act', label: '', align: 'right', render: (one) => <Button small aria-label={`Take back ${kitInWords(one)} from ${one.name}`} onClick={() => onOpen({ what: 'back', loans: [one] })}>Take back</Button> }] : []),
        ]}
      />
      {chosen.length > 0 && (
        <div className="ui-savebar">
          <Button variant="primary" icon={PackageCheck} onClick={() => { onOpen({ what: 'back', loans: chosen }); }}>Take back {pieces(chosen)}</Button>
          <Button onClick={() => setTicked([])}>Untick them</Button>
        </div>
      )}
    </>
  );
}

function Held({ rows, school, mayEdit, onOpen }) {
  const filter = { label: 'Show', start: 'now', options: { now: { name: 'In use', test: (one) => one.is_active, none: 'No kit is in use.' }, none: { name: 'None left in the store', test: (one) => one.is_active && one.held - one.out <= 0, none: 'There is some of each.' }, all: { name: 'All, with what is not used now' } } };
  const sheet = (found) => () => ({
    name: 'Sports kit', headings: ['Kit', 'Sport', 'Kept in', 'In the store', 'Out', 'Together', 'Price of a new one'],
    rows: found.map((one) => [one.name, one.sport || 'Every sport', one.place || '', one.held - one.out, one.out, one.held, one.price]),
    onPrint: () => printKitHeld({ school, rows: found, today: dayOf() }),
  });
  return (
    <Listing
      title="What we have" rows={rows} textOf={(one) => `${one.name} ${one.sport || ''} ${one.place || ''}`} placeholder="Kit, sport or place" filter={filter}
      describe={(found) => `${count(found.length, 'kind')} of kit, ${count(found.reduce((sum, one) => sum + one.held, 0), 'piece')} in all`}
      actions={(found) => <>{mayEdit && <Button variant="primary" icon={Plus} onClick={() => onOpen({ what: 'add' })}>Add kit</Button>}<SheetButtons school={school} disabled={!found.length} sheet={sheet(found)} /></>}
      empty={{ icon: Shirt, title: 'No kit yet', text: '' }}
      columns={[
        { key: 'name', label: 'Kit', render: (one) => <><button type="button" className="ui-link" onClick={() => onOpen({ what: 'past', kit: one.id })}>{one.name}</button><span className="ui-small">{one.sport || 'Every sport'}{!one.is_active && ', not used now'}</span></> },
        { key: 'place', label: 'Kept in', isWide: true, render: (one) => one.place || '' },
        { key: 'store', label: 'In the store', align: 'right', render: (one) => <strong className={one.is_active && one.held - one.out <= 0 ? 'ui-warn' : undefined}>{one.held - one.out}</strong> },
        { key: 'out', label: 'Out', align: 'right', render: (one) => one.out },
        { key: 'held', label: 'Together', align: 'right', isWide: true, render: (one) => one.held },
      ]}
    />
  );
}

function Lost({ rows, school, onOpen }) {
  const year = dayOf().slice(0, 4);
  const waiting = rows.some((one) => one.state === 'open');
  const filter = {
    label: 'Show', start: waiting ? 'open' : 'all',
    options: {
      open: { name: 'To decide', test: (one) => one.state === 'open', none: 'Something was decided about each.' },
      money: { name: 'With Finance, or charged', test: (one) => ['to_charge', 'charged', 'charge_back'].includes(one.state), none: 'Nothing is with Finance.' },
      all: { name: `All of ${year}, and what is open` },
    },
  };
  const sheet = (found) => () => ({
    title: `Sports kit lost and damaged, ${year}`, name: 'Sports kit lost', headings: ['Name', 'Class', 'Kit', 'What happened', 'On', 'How it stands', 'Amount'], write: (n) => n.toLocaleString('en-KE'),
    rows: found.map((one) => [one.name, one.is_staff ? 'Staff' : className(one.level_id, one.stream), kitInWords(one), one.how === 'lost' ? 'Lost' : 'Came back broken', shortDay(one.ended_on), LOSSES[one.state].name, one.amount ?? '']),
  });
  return (
    <Listing
      key={String(waiting)} title="Lost and damaged" rows={rows} textOf={(one) => `${one.name} ${one.adm_no || ''} ${one.kit} ${one.number || ''} ${one.invoice_no || ''}`} placeholder="Name, kit or number" filter={filter}
      describe={(found) => count(pieces(found), 'piece')}
      actions={(found) => <SheetButtons school={school} disabled={!found.length} sheet={sheet(found)} />}
      empty={{ icon: PackageCheck, title: 'Nothing was lost this year', text: 'What is lost or comes back broken shows here, with what is done about it.' }}
      columns={[
        { key: 'name', label: 'Name', render: (one) => <><button type="button" className="ui-link" onClick={() => onOpen({ what: 'loss', loss: one.id })}>{one.name}<span className="sr-only">, {kitInWords(one)}</span></button><span className="ui-small">{whoIs(one)}</span><span className="ui-small ui-phone-only">{kitInWords(one)}</span></> },
        { key: 'kit', label: 'Kit', isWide: true, render: (one) => <>{kitInWords(one)}<span className="ui-small">{one.how === 'lost' ? 'Lost' : 'Came back broken'} on {longDate(one.ended_on)}</span></> },
        { key: 'state', label: 'How it stands', render: (one) => <><Badge tone={LOSSES[one.state].tone}>{LOSSES[one.state].name}</Badge><span className="ui-small">{moreAboutKit(one)}</span></> },
      ]}
    />
  );
}
