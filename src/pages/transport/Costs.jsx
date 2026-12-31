import { useState } from 'react';
import { Fuel, Pencil, Plus, Wrench } from 'lucide-react';
import '../../components/transport/transport.css';
import Period from '../../components/books/Period';
import Listing from '../../components/common/Listing';
import SheetButtons from '../../components/common/SheetButtons';
import CostWindow from '../../components/transport/CostWindow';
import { count, dayAfter, dayOf, kes, longDate, money } from '../../lib/format';
import { costsOf, givenOf } from '../../lib/issues';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { useWanted } from '../../lib/useWanted';
import { isInBooks, kmInWords, litresInWords, paidInWords, perLitre, serviceInWords, WORK } from '../../lib/vehicles';
import { PageLink } from '../../shell/Menus';
import { Badge, Button, EmptyState, Field, IconButton, Section, Table, Tabs, Waiting } from '../../ui';

const TABS = [{ id: 'fuel', label: 'Fuel' }, { id: 'work', label: 'Service and repairs' }];
const sum = (rows, key) => rows.reduce((all, one) => all + (Number(one[key]) || 0), 0);

// Transport, Fuel and service: what each bus used, what was done to it, and when its next service is.
export default function Costs({ school, access }) {
  const today = dayOf();
  const year = Number(today.slice(0, 4));
  const mayEdit = access.can('transport.edit');
  const [wanted, opened] = useWanted('tab', 'bus');
  const [tab, setTab] = useState('fuel');
  const [bus, setBus] = useState('');
  if (wanted) { opened(); if (TABS.some((one) => one.id === wanted.tab)) setTab(wanted.tab); if (wanted.bus) setBus(wanted.bus); }
  const [period, setPeriod] = useState({ year: String(year), from: `${year}-01-01`, to: today });
  const [open, setOpen] = useState(null); // { isFuel, one, start }
  const [data, setData] = useState(null);
  const isRight = period.from && period.to && period.from <= period.to && period.to <= dayAfter(period.from, 366);
  const key = isRight ? `${school.id} ${period.from} ${period.to}` : null;
  const load = useLoad(key, async () => ({ key, ...await get(supabase.rpc('get_transport_costs', { p_school_id: school.id, p_from: period.from, p_to: period.to })) }), setData);
  const isThere = data?.key === key;
  // What the buses got from the store of the school. Stores keeps it, so nobody writes it down here again.
  const [fromStore, setFromStore] = useState([]);
  const store = useLoad(key && access.uses('stores') ? key : null, () => get(supabase.rpc('get_transport_store', { p_school_id: school.id, p_from: period.from, p_to: period.to })), setFromStore);
  const buses = data?.buses || [];
  const nameOf = (id) => buses.find((one) => one.id === id)?.name || '';
  const isBus = buses.some((one) => one.id === bus);
  const isFuel = tab === 'fuel';
  const rows = isThere ? data[tab].filter((one) => !isBus || one.bus_id === bus) : [];
  const used = buses.filter((one) => one.is_active);
  const got = store.status === 'ready' ? fromStore.filter((one) => !isBus || one.bus_id === bus) : [];
  const voucher = access.can('stores.see') && access.find('stores-give');

  const paid = (one) => (one.paid_with
    ? <>{one.paid_with.no}{one.paid_with.is_void ? <span className="ui-small ui-warn">Made void in Finance</span> : <span className="ui-small">{one.paid_with.who}</span>}</>
    : <span className="ui-small">None yet</span>);
  const place = (one) => [one.place, one.note].filter(Boolean).join(', ');
  const change = { key: 'edit', label: <span className="sr-only">Change</span>, align: 'right', render: (one) => <IconButton icon={Pencil} label={`Change ${isFuel ? 'the fuel' : WORK[one.kind].toLowerCase()} of ${nameOf(one.bus_id)}, ${longDate(one.day)}`} onClick={() => setOpen({ isFuel, one })} /> };
  const columns = [
    { key: 'bus', label: 'Bus', render: (one) => <>{nameOf(one.bus_id)}<span className="ui-small">{longDate(one.day)}</span></> },
    ...(isFuel ? [{ key: 'litres', label: 'Fuel', render: (one) => <><span className="ui-nowrap">{litresInWords(one.litres)}</span><span className="ui-small">{kes(one.amount / one.litres)} a litre</span></> }]
      : [{ key: 'what', label: 'What', render: (one) => <>{one.what}<span className="ui-small">{[WORK[one.kind], (one.next_day || one.next_km) && `${one.kind === 'service' ? 'next' : 'good until'} ${[one.next_day && longDate(one.next_day), one.next_km && kmInWords(one.next_km)].filter(Boolean).join(' or ')}`].filter(Boolean).join(', ')}</span></> }]),
    { key: 'km', label: 'Kilometres', isWide: true, align: 'right', render: (one) => <>{one.km === null ? '' : one.km.toLocaleString('en-KE')}{one.is_new_meter && <span className="ui-small">New meter</span>}</> },
    { key: 'place', label: isFuel ? 'Station' : 'Where', isWide: true, render: place },
    ...(data?.can_link ? [{ key: 'paid', label: 'In Finance', isWide: true, render: paid }] : []),
    { key: 'amount', label: 'Amount', align: 'right', render: (one) => (one.amount === null ? <span className="ui-small">Not known</span> : <strong>{money(one.amount)}</strong>) },
    ...(mayEdit ? [change] : []),
  ];
  const filter = data?.can_link ? { label: 'Show', start: 'all', options: { all: { name: 'All of it' }, loose: { name: 'Without a bill in Finance', test: (one) => !isInBooks(one), none: 'All of it has a bill in Finance.' } } } : undefined;
  const sheet = () => ({
    title: `${isFuel ? 'Fuel' : 'Service and repairs'}${isBus ? ` of ${nameOf(bus)}` : ''}, ${longDate(period.from)} to ${longDate(period.to)}`, name: isFuel ? 'Fuel' : 'Service and repairs', write: money,
    headings: ['Day', 'Bus', ...(isFuel ? ['Litres'] : ['Kind', 'What was done']), 'Kilometres', isFuel ? 'Station' : 'Where', 'Bill or voucher', 'Amount (KES)'],
    rows: [...rows.map((one) => [longDate(one.day), nameOf(one.bus_id), ...(isFuel ? [Number(one.litres)] : [WORK[one.kind], one.what]), one.km ?? '', place(one), paidInWords(one.paid_with), one.amount === null ? '' : Number(one.amount)]),
      ['Together', '', ...(isFuel ? [sum(rows, 'litres')] : ['', '']), '', '', '', sum(rows, 'amount')]],
  });
  const add = mayEdit && <Button icon={Plus} variant="primary" onClick={() => setOpen({ isFuel, one: null, start: { bus_id: isBus ? bus : '' } })}>{isFuel ? 'Write down fuel' : 'Write down work'}</Button>;

  return (
    <div className="ui ui-page" data-department="transport">
      {data && !buses.length ? <EmptyState icon={Fuel} title="No buses yet">Add the school buses under Buses. Then their fuel and service can be written down.</EmptyState> : (
        <>
          <div className="ui-filters">
            <Period years={[year, year - 1, year - 2]} period={period} onChange={setPeriod} />
            <Field as="select" label="Bus" value={isBus ? bus : ''} onChange={(event) => setBus(event.target.value)}>
              <option value="">Every bus</option>
              {buses.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
            </Field>
          </div>
          {!isRight ? <p>Choose the first and the last day, a year at most.</p> : !isThere ? <Waiting label="Loading what the buses used" rows={8} failed={load.status === 'failed'} onRetry={load.reload}>The costs did not load.</Waiting> : (
            <>
              <Section title="Service and kilometres" description="As it stands today.">
                <Table
                  label="Service and kilometres" rows={used.filter((one) => !isBus || one.id === bus)} most={6}
                  columns={[
                    { key: 'name', label: 'Bus', render: (one) => <>{one.name}<span className="ui-small">{one.plate}</span></> },
                    { key: 'km', label: 'Kilometres', render: (one) => (one.km === null ? <span className="ui-small">Not known</span> : <><span className="ui-nowrap">{kmInWords(one.km)}</span><span className="ui-small">{longDate(one.km_day)}</span></>) },
                    { key: 'use', label: 'On a litre', isWide: true, render: (one) => (one.per_litre === null ? <span className="ui-small">Not known</span> : <>{perLitre(one.per_litre)}<span className="ui-small">last six months</span></>) },
                    { key: 'last', label: 'Last service', isWide: true, render: (one) => (one.last_day ? longDate(one.last_day) : <span className="ui-small">Not written down</span>) },
                    { key: 'next', label: 'Next service', render: (one) => { const next = serviceInWords(one, today); return next ? <Badge tone={next.tone}>{next.words}</Badge> : <span className="ui-small">Not said</span>; } },
                  ]}
                />
              </Section>
              <Tabs label="What to show" tabs={TABS} value={tab} onChange={setTab}>
                <Listing
                  key={tab} title={isFuel ? 'Fuel' : 'Service and repairs'} rows={rows} columns={columns} filter={filter} placeholder={isFuel ? 'Station, note or bill' : 'What, garage or bill'}
                  textOf={(one) => [nameOf(one.bus_id), WORK[one.kind], one.what, one.place, one.note, paidInWords(one.paid_with), one.paid_with?.ref].join(' ')}
                  describe={(some) => `${isFuel ? `${count(some.length, 'fill')}, ${litresInWords(sum(some, 'litres'))}` : count(some.length, 'entry', 'entries')}, together ${kes(sum(some, 'amount'))}.`}
                  actions={<>{add}<SheetButtons {...{ school, sheet }} disabled={!rows.length} /></>}
                  empty={isFuel ? { icon: Fuel, title: 'No fuel written down', text: 'With the litres, the amount and the kilometres of every fill, you see how far a litre takes each bus.' }
                    : { icon: Wrench, title: 'Nothing written down', text: 'Service, repairs, tyres, insurance and inspection. Say when the next service is, and you are told in time.' }}
                />
              </Tabs>
              {access.uses('stores') && store.status === 'failed' && <Waiting failed onRetry={store.reload}>What the buses got from the store did not load.</Waiting>}
              {got.length > 0 && (
                <Section title="From the store of the school" description={`${count(got.length, 'thing')}, together ${kes(costsOf(got).cost)}. The storekeeper wrote it down, so do not write it down here again.`}>
                  <Table
                    label="From the store of the school" rows={got} most={10}
                    columns={[
                      { key: 'bus', label: 'Bus', render: (one) => <>{one.bus}<span className="ui-small">{longDate(one.day)}</span></> },
                      { key: 'what', label: 'What', render: (one) => <>{one.name}<span className="ui-small">{[givenOf(one), one.what_for].filter(Boolean).join(', ')}</span></> },
                      { key: 'no', label: 'Voucher', isWide: true, render: (one) => (voucher ? <PageLink page={voucher} open={{ issue: one.issue_id }} className="ui-link">{one.siv_no}</PageLink> : one.siv_no) },
                      { key: 'cost', label: 'Cost', align: 'right', render: (one) => (one.cost === null ? <span className="ui-small">Not known</span> : <strong>{money(one.cost)}</strong>) },
                    ]}
                  />
                </Section>
              )}
            </>
          )}
        </>
      )}
      {open && <CostWindow {...open} {...{ school, buses }} canLink={data.can_link} seesAll={access.can('finance.see')} onClose={() => setOpen(null)} onSaved={load.reload} />}
    </div>
  );
}
