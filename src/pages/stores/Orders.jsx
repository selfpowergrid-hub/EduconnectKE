import { useState } from 'react';
import { ClipboardList, Plus } from 'lucide-react';
import '../../components/finance/finance.css';
import '../../components/stores/stores.css';
import Listing from '../../components/common/Listing';
import AskWindow from '../../components/stores/AskWindow';
import OnItsWay from '../../components/stores/OnItsWay';
import RequestView from '../../components/stores/RequestView';
import { count, inWords, longDate } from '../../lib/format';
import { askedInWords, byNeed, isWaitedFor, isWaiting, isWanting, REQUEST } from '../../lib/requests';
import { useStoreOrders } from '../../lib/useDeliveries';
import { useRequests } from '../../lib/useRequests';
import { useStores } from '../../lib/useStores';
import { useWanted } from '../../lib/useWanted';
import { PageLink } from '../../shell/Menus';
import { Badge, Button, Notice, Waiting } from '../../ui';

// Stores, Orders: what is asked for, and what is on its way.
export default function Orders({ school, access }) {
  const mayEdit = access.can('stores.edit');
  const store = useStores(school.id);
  const coming = useStoreOrders(school.id);
  const past = useRequests(school.id);
  const [wanted, opened] = useWanted('request', 'item', 'add');
  const [window, setWindow] = useState(null); // { view: id }, or { item } to ask
  const isReady = store.status === 'ready';
  const open = window || (wanted?.request ? { view: wanted.request } : wanted && mayEdit && isReady ? { item: wanted.item } : null);
  const close = () => { setWindow(null); if (wanted) opened(); };
  const show = (next) => { if (wanted) opened(); setWindow(next); };
  const refresh = () => Promise.all([store.reload(), past.reload(), coming.reload()]);
  const low = store.items.filter((one) => isWanting(one) && !isWaitedFor(one)).sort(byNeed);
  const finance = access.can('finance.edit') && access.find('suppliers');
  const itemLink = (line) => <PageLink page={access.find('stores-item')} open={{ item: line.item_id }} className="ui-link">{line.name}</PageLink>;
  const test = (state) => (row) => row.state === state;
  return (
    <div className="ui ui-page" data-department="stores">
      {store.status === 'failed' && <Waiting failed onRetry={store.reload}>What is in the store did not load, so nothing can be asked for yet.</Waiting>}
      {isReady && !store.has_terms && <TermsHint access={access} />}
      {mayEdit && low.length > 0 && <Notice tone="warn" action={<Button small onClick={() => show({})}>Ask to order</Button>}>{low.length === 1 ? `${low[0].name} is running low` : `${low.length} items are running low: ${inWords(low.map((one) => one.name))}`}, and nobody asked for {low.length === 1 ? 'it' : 'them'} yet.</Notice>}
      {coming.status === 'failed' && <Waiting failed onRetry={coming.reload}>What is on its way did not load.</Waiting>}
      {coming.orders.length > 0 && <OnItsWay orders={coming.orders} most={8} button={mayEdit && ((one) => <PageLink page={access.find('stores-deliveries')} open={{ order: one.id }} className="ui-button ui-button-secondary ui-button-small" aria-label={`Take in ${one.lpo_no}`}>Take it in</PageLink>)} />}
      <Listing
        title="Requests to order" rows={past.requests} placeholder="Number, item or note" textOf={(row) => [row.req_no, row.note, row.by, ...row.lines.flatMap((line) => [line.name, ...line.orders.map((order) => `${order.lpo_no} ${order.supplier}`)])].join(' ')}
        filter={{ label: 'Show', start: 'all', options: {
          all: { name: 'All', test: (row) => !row.is_void, none: 'Nothing was asked for yet.' }, waiting: { name: REQUEST.waiting.name, test: isWaiting, none: 'Nothing waits for an order.' }, ordered: { name: 'On its way', test: test('ordered'), none: 'Nothing that was asked for is on its way.' },
          done: { name: REQUEST.done.name, test: test('done'), none: 'No request is finished yet.' }, closed: { name: REQUEST.closed.name, test: test('closed'), none: 'Every request was ordered.' }, void: { name: REQUEST.void.name, test: test('void'), none: 'No request was taken back.' },
        } }}
        instead={past.status !== 'ready' && !past.requests.length && <Waiting label="Loading the requests" rows={8} failed={past.status === 'failed'} onRetry={past.reload}>The requests did not load.</Waiting>}
        describe={(rows) => { const n = rows.filter(isWaiting).length; return `${count(rows.length, 'request')}.${n ? ` ${n === 1 ? '1 waits' : `${n} wait`} for an order.` : ''}`; }}
        actions={mayEdit && <Button icon={Plus} variant="primary" disabled={!isReady} onClick={() => show({})}>Ask to order</Button>}
        empty={{ icon: ClipboardList, title: 'Nothing was asked for yet', text: 'When something runs low, tick it here. Whoever makes the orders finds it in Finance, with the items filled in. You can also print it.' }}
        columns={[
          { key: 'what', label: 'What', render: (row) => <><button type="button" className="ui-link" onClick={() => show({ view: row.id })}>{askedInWords(row.lines)}</button><span className="ui-small">{row.req_no}<span className="ui-phone-only">, {longDate(row.day)}</span></span></> },
          { key: 'day', label: 'Asked on', isWide: true, render: (row) => <>{longDate(row.day)}{row.by && <span className="ui-small">{row.by}</span>}</> },
          { key: 'note', label: 'Note', isWide: true, render: (row) => row.note || '–' },
          { key: 'state', label: 'How it is', render: (row) => <Badge tone={REQUEST[row.state].tone}>{REQUEST[row.state].name}</Badge> },
        ]}
      />
      {open?.view && (
        <RequestView
          key={open.view} id={open.view} school={school} mayAsk={mayEdit} mayClose={!!finance} itemLink={itemLink} onClose={close} onChanged={refresh}
          order={finance && <PageLink page={finance} open={{ request: open.view }} className="ui-button ui-button-secondary">Make an order</PageLink>}
        />
      )}
      {open && !open.view && <AskWindow key={open.item || 'new'} {...{ store, school }} itemId={open.item} onClose={close} onSaved={async (id) => { await refresh(); show({ view: id }); }} />}
    </div>
  );
}

// Without the days of the terms, the holidays count as days on which things are used.
export function TermsHint({ access }) {
  const page = access.find('term-dates');
  return <Notice action={page && <PageLink page={page} className="ui-button ui-button-secondary ui-button-small">Type them</PageLink>}>The dates of the terms are not in the app yet. {!page && 'An administrator types them in Settings. '}Until then holidays count like days of school, so things can run out sooner than the app says.</Notice>;
}
