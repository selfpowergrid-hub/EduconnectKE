import { useState } from 'react';
import { useNavigate } from 'react-router';
import { ArrowLeft, CalendarClock, Coins, Hourglass, PackageMinus, PackageOpen, SearchX } from 'lucide-react';
import '../../components/finance/finance.css';
import '../../components/stores/stores.css';
import { Facts } from '../../components/common/Paper';
import SheetButtons from '../../components/common/SheetButtons';
import ItemWindow from '../../components/stores/ItemWindow';
import LedgerTable from '../../components/stores/LedgerTable';
import Signs from '../../components/stores/Signs';
import StartWindow from '../../components/stores/StartWindow';
import { dayOf, kes, longDate } from '../../lib/format';
import { day as fullDay } from '../../lib/printLibrary';
import { ledgerSheet, printLedger } from '../../lib/printStores';
import { get, saveProblem } from '../../lib/saving';
import { isKnown, lastsInWords, rateInWords, waitedInWords } from '../../lib/requests';
import { amountInWords, inUnits, many, measureOf, packInWords } from '../../lib/stores';
import { supabase } from '../../lib/supabase';
import { together, useLoad } from '../../lib/useLoad';
import { useStores } from '../../lib/useStores';
import { useLogo } from '../../lib/useTransport';
import { addressOf } from '../../modules';
import { PageLink } from '../../shell/Menus';
import { Button, EmptyState, Notice, Section, StatTile, useAsk, useToast, Waiting } from '../../ui';

const LOOKS_LIKE_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

// One item of the store: what there is of it, and its ledger.
export default function Item({ about, ...props }) {
  return <OneItem key={about.item} id={about.item} {...props} />;
}

function OneItem({ id, school, access }) {
  const store = useStores(school.id);
  const { logo, isReady } = useLogo(school.id);
  const [ledger, setLedger] = useState(null);
  const past = useLoad(LOOKS_LIKE_ID.test(id) ? id : null, () => get(supabase.rpc('get_store_ledger', { p_school_id: school.id, p_item_id: id })), (found) => setLedger(found[0] || null));
  const item = store.items.find((one) => one.id === id);
  const load = together(store, past);
  const refresh = () => Promise.all([store.reload(), past.reload()]);
  const back = <PageLink page={access.find('stores-stock')} className="st-back"><ArrowLeft size={18} />All items</PageLink>;
  const isGone = !LOOKS_LIKE_ID.test(id) || (store.status === 'ready' && !item);
  return (
    <div className="ui st-item" data-department="stores">
      {back}
      {!item && <h1 className="ui-page-title" tabIndex={-1}>Item</h1>}
      {isGone ? <EmptyState icon={SearchX} title="This item is not here">It was removed, or the address is not complete.</EmptyState> : (
        <>
          {load.status === 'failed' && <Waiting failed onRetry={load.reload}>{item && ledger ? 'The page did not load again, so what you see may be old.' : 'This item did not load.'}</Waiting>}
          {item && ledger && <Inside {...{ item, ledger, store, school, access, refresh, logo }} isReady={isReady && load.status === 'ready'} />}
          {(!item || !ledger) && load.status !== 'failed' && <Waiting label="Loading the item" rows={6} />}
        </>
      )}
    </div>
  );
}

function Inside({ item, ledger, store, school, access, refresh, logo, isReady }) {
  const say = useToast();
  const ask = useAsk();
  const navigate = useNavigate();
  const [window, setWindow] = useState('');
  const [problem, setProblem] = useState('');
  const mayEdit = access.can('stores.edit');
  const maySetUp = access.can('stores.setup');
  const start = ledger.lines.find((one) => one.kind === 'start');
  const isOnlyCounted = ledger.lines.every((one) => one.kind === 'start');

  const act = async (query, done, after = refresh) => {
    setProblem('');
    try {
      await get(query);
      await after();
      say(done);
    } catch (error) {
      setProblem(saveProblem(error));
    }
  };
  const stop = async () => {
    if (!await ask({ title: `Stop using ${item.name}?`, action: 'Stop using it', body: 'It is no longer in the lists. Its ledger stays, and you can take it into use again.' })) return;
    await act(supabase.rpc('use_store_item', { p_school_id: school.id, p_id: item.id, p_is_active: false }), `${item.name} is no longer used.`);
  };
  const remove = async () => {
    if (!await ask({ title: `Remove ${item.name}?`, action: 'Remove', danger: true, body: `Do this only when it was added by mistake.${start ? ' Its first count goes too.' : ''} The audit log keeps what stood here.` })) return;
    await act(supabase.rpc('remove_store_item', { p_school_id: school.id, p_id: item.id }), `${item.name} is removed.`, () => navigate(addressOf(access.find('stores-stock'))));
  };
  return (
    <>
      <div className="st-head">
        <div>
          <h1 className="ui-page-title" tabIndex={-1}>{item.name}</h1>
          <p className="ui-lead">{[item.kind, item.place].filter(Boolean).join(', ')}</p>
        </div>
        <Signs item={item} />
      </div>
      {problem && <Notice tone="bad">{problem}</Notice>}
      <div className="ui-tiles">
        <StatTile icon={PackageOpen} label="In store" value={item.is_counted ? amountInWords(item, item.quantity) : '–'} note={item.is_counted ? (item.pack && item.quantity >= item.pack_size ? inUnits(item.quantity, item.unit) : 'now') : 'not counted yet'} />
        <StatTile icon={Coins} label="Worth" value={item.is_counted && item.value !== null ? kes(item.value) : '–'} note={item.price === null ? 'price not known' : `${kes(item.price)} for one ${measureOf(item)}`} />
        {isKnown(item) && item.quantity > 0 && <StatTile icon={Hourglass} label="Lasts until" value={lastsInWords(item)} note={rateInWords(item)} />}
        <StatTile icon={PackageMinus} label="Order more at" value={item.low_at === null ? '–' : amountInWords(item, item.low_at)} note={item.low_at === null ? 'not said' : 'or less'} />
        {item.expires && <StatTile icon={CalendarClock} label="Expires" value={item.expires_on ? longDate(item.expires_on) : '–'} note={item.expires_on ? 'the earliest that is left' : 'day not known'} />}
      </div>
      <Facts facts={[[item.coming > 0 ? 'To come' : 'Asked for', waitedInWords(item)], ['Counted and given out in', many(item.unit)], ['Comes in', item.pack && packInWords(item)], ['Last counted', item.counted_on && longDate(item.counted_on)], [`A family pays for one ${item.unit}`, item.family_price && access.uses('finance') && kes(item.family_price)], ['Note', item.note]]} />
      {mayEdit && (
        <div className="ui-actions">
          {item.is_active && item.quantity > 0 && <PageLink page={access.find('stores-give')} open={{ item: item.id }} className="ui-button ui-button-primary">Give out</PageLink>}
          {item.is_active && item.is_counted && <PageLink page={access.find('stores-orders')} open={{ item: item.id }} className="ui-button ui-button-secondary">Ask to order</PageLink>}
          {item.quantity > 0 && <PageLink page={access.find('stores-write-offs')} open={{ item: item.id }} className="ui-button ui-button-secondary">Write off</PageLink>}
          {item.is_active && !item.is_counted && <Button variant="primary" onClick={() => setWindow('start')}>Count it</Button>}
          {item.is_active && <Button onClick={() => setWindow('item')}>Change the item</Button>}
          {item.is_active && start?.may_change && <Button onClick={() => setWindow('start')}>Correct the first count</Button>}
          {maySetUp && !item.is_active && <Button onClick={() => act(supabase.rpc('use_store_item', { p_school_id: school.id, p_id: item.id, p_is_active: true }), `${item.name} is in use again.`)}>Take into use again</Button>}
          {maySetUp && item.is_active && !(item.quantity > 0) && <Button onClick={stop}>Stop using it</Button>}
          {maySetUp && isOnlyCounted && <Button variant="danger" onClick={remove}>Remove</Button>}
        </div>
      )}
      <Section
        title="Ledger" description="Everything that came in and went out, and what was left."
        actions={<SheetButtons school={school} disabled={!isReady || !ledger.lines.length} sheet={() => ({ ...ledgerSheet([ledger]), onPrint: () => printLedger({ school, logo, ledgers: [ledger], about: `Until ${fullDay(dayOf())}.` }) })} />}
      >
        {ledger.lines.length ? <LedgerTable ledger={ledger} find={access.find} /> : <EmptyState icon={PackageOpen} title="Nothing is written down yet">The ledger begins with the first count.</EmptyState>}
      </Section>
      {window === 'item' && <ItemWindow item={item} {...{ store, school, access }} onClose={() => setWindow('')} onSaved={refresh} />}
      {window === 'start' && <StartWindow item={item} was={start} school={school} onClose={() => setWindow('')} onSaved={refresh} />}
    </>
  );
}
