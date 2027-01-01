import { useState } from 'react';
import { PackageCheck, Plus } from 'lucide-react';
import '../../components/finance/finance.css';
import '../../components/stores/stores.css';
import Listing from '../../components/common/Listing';
import DeliveryView from '../../components/stores/DeliveryView';
import OnItsWay from '../../components/stores/OnItsWay';
import TakeIn from '../../components/stores/TakeIn';
import { costOf, linesInWords } from '../../lib/deliveries';
import { count, dayOf, kes, longDate, money } from '../../lib/format';
import { FEE_STATES } from '../../lib/issues';
import { SOURCES } from '../../lib/stores';
import { useDeliveries, useStoreOrders } from '../../lib/useDeliveries';
import { useStores } from '../../lib/useStores';
import { together } from '../../lib/useLoad';
import { useWanted } from '../../lib/useWanted';
import { Badge, Button, Field, Waiting } from '../../ui';

// Stores, Deliveries: what is on its way, and every goods received note.
export default function Deliveries({ school, access }) {
  const mayEdit = access.can('stores.edit');
  const thisYear = Number(dayOf().slice(0, 4));
  const [year, setYear] = useState(String(thisYear));
  const coming = useStoreOrders(school.id);
  const store = useStores(school.id);
  const past = useDeliveries(school.id, `${year}-01-01`, `${year}-12-31`);
  const [wanted, opened] = useWanted('delivery', 'order', 'add');
  const [window, setWindow] = useState(null); // { view: id }, or { order, again } to take one in
  const load = together(coming, store);
  const isThere = store.items.length > 0 || load.status === 'ready';
  const open = window || (wanted?.delivery ? { view: wanted.delivery } : wanted && mayEdit && load.status === 'ready' ? { order: wanted.order } : null);
  const close = () => { setWindow(null); if (wanted) opened(); };
  const show = (next) => { if (wanted) opened(); setWindow(next); };
  const refresh = () => Promise.all([coming.reload(), store.reload(), past.reload()]);
  const from = (one) => one.from || SOURCES[one.source];
  const options = {
    all: { name: 'All that came', test: (one) => !one.is_void, none: 'Nothing came in this year yet.' },
    ...Object.fromEntries(Object.entries(SOURCES).filter(([key]) => key !== 'fees' || access.uses('finance') || past.deliveries.some((one) => one.source === key)).map(([key, name]) => [key, { name, test: (one) => !one.is_void && one.source === key, none: 'Nothing came that way in this year.' }])),
    rejected: { name: 'With something rejected', test: (one) => !one.is_void && one.lines.some((line) => line.rejected > 0), none: 'Nothing was rejected in this year.' },
    void: { name: 'Taken back', test: (one) => one.is_void, none: 'Nothing was taken back in this year.' },
  };
  return (
    <div className="ui ui-page" data-department="stores">
      {load.status === 'failed' && <Waiting failed onRetry={load.reload}>{isThere ? 'The orders did not load again, so what you see may be old.' : 'The orders did not load.'}</Waiting>}
      {coming.orders.length > 0 && <OnItsWay orders={coming.orders} most={8} button={mayEdit && ((one) => <Button small disabled={load.status !== 'ready'} aria-label={`Take in ${one.lpo_no}`} onClick={() => show({ order: one.id })}>Take it in</Button>)} />}
      <Listing
        key={year} title="Goods received" rows={past.deliveries} placeholder="Number, supplier, order or item" filter={{ label: 'Show', start: 'all', options }}
        textOf={(one) => [one.grn_no, one.note_no, one.lpo_no, from(one), ...one.lines.map((line) => line.name)].join(' ')}
        first={<Field as="select" label="Year" value={year} onChange={(event) => setYear(event.target.value)}>{[thisYear, thisYear - 1, thisYear - 2].map((one) => <option key={one}>{one}</option>)}</Field>}
        instead={past.status !== 'ready' && !past.deliveries.length && <Waiting label="Loading the deliveries" rows={8} failed={past.status === 'failed'} onRetry={past.reload}>The deliveries did not load.</Waiting>}
        describe={(rows) => { const cost = costOf(rows.filter((one) => !one.is_void).flatMap((one) => one.lines)); return `${count(rows.length, 'delivery', 'deliveries')}${cost ? `, for ${kes(cost)}` : ''}.`; }}
        actions={mayEdit && <Button icon={Plus} variant="primary" disabled={load.status !== 'ready'} onClick={() => show({})}>Take in a delivery</Button>}
        empty={{ icon: PackageCheck, title: `Nothing came in ${year}${year === String(thisYear) ? ' yet' : ''}`, text: 'When goods arrive, check them against the delivery note and take them in here. You get a goods received note to print and sign.' }}
        columns={[
          { key: 'no', label: 'From', render: (one) => <><button type="button" className="ui-link" onClick={() => show({ view: one.id })}>{from(one)}</button><span className="ui-small">{one.grn_no}<span className="ui-phone-only">, {longDate(one.day)}</span></span></> },
          { key: 'what', label: 'What', render: (one) => <>{linesInWords(one.lines)}{(one.is_void || one.lines.some((line) => line.rejected > 0)) && <span className="fi-under">{one.is_void ? <Badge tone="bad">Taken back</Badge> : <Badge tone="warn">Some rejected</Badge>}</span>}{one.fees?.state && !one.is_void && <span className="fi-under"><Badge tone={FEE_STATES[one.fees.state].tone}>{FEE_STATES[one.fees.state].name}</Badge></span>}</> },
          { key: 'day', label: 'Came on', isWide: true, render: (one) => <>{longDate(one.day)}<span className="ui-small">{one.lpo_no || (one.source === 'fees' ? 'instead of fees' : 'without an order')}</span></> },
          { key: 'note', label: 'Delivery note', isWide: true, render: (one) => one.note_no || '–' },
          { key: 'cost', label: 'Cost (KES)', align: 'right', isWide: true, render: (one) => { const cost = costOf(one.lines); return one.is_void || !cost ? '–' : money(cost); } },
        ]}
      />
      {open?.view && <DeliveryView key={open.view} id={open.view} {...{ school, access }} onClose={close} onChanged={refresh} onAgain={(delivery) => { if (load.status === 'ready') show({ again: delivery }); }} />}
      {open && !open.view && <TakeIn key={open.again?.id || open.order || 'new'} {...{ coming, store, school, access }} orderId={open.order} again={open.again} deliveries={past.deliveries} onClose={close} onSaved={async (id) => { await refresh(); show({ view: id }); }} />}
    </div>
  );
}
