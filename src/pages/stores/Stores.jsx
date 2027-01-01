import { CalendarClock, ClipboardList, Coins, Package, PackageMinus, PackageOpen, PackageX } from 'lucide-react';
import '../../components/stores/stores.css';
import { Bars } from '../../components/Bars';
import OnItsWay from '../../components/stores/OnItsWay';
import Signs from '../../components/stores/Signs';
import { count, dayOf, kes, longDate, shortKes } from '../../lib/format';
import { costsOf, givenInWords, toInWords } from '../../lib/issues';
import { byTime, expectedOf, mealName, weekdayOf } from '../../lib/kitchen';
import { byNeed, isShort, isWaitedFor, isWanting, lastsInWords, termInWords, rateInWords, waitedInWords } from '../../lib/requests';
import { amountInWords, isExpiring, isGone, isUncounted, worthOf } from '../../lib/stores';
import { useStoreOrders } from '../../lib/useDeliveries';
import { useIssues } from '../../lib/useIssues';
import { useKitchen } from '../../lib/useKitchen';
import { useStores } from '../../lib/useStores';
import { PageLink } from '../../shell/Menus';
import { EmptyState, Section, StatTile, Table, Waiting } from '../../ui';

// Stores, Overview: how much there is, what is running low, what is on its way, and what went out today.
export default function Stores({ school, access }) {
  const { items, term, status, reload } = useStores(school.id);
  const { orders } = useStoreOrders(school.id); // when they do not load, Deliveries says so
  const { issues } = useIssues(school.id, dayOf(), dayOf()); // and here Give out
  const { data: kitchen } = useKitchen(school.id, dayOf()); // and here Kitchen
  const mayEdit = access.can('stores.edit');
  const page = (id) => access.find(id);
  const today = dayOf();
  if (status !== 'ready' && !items.length) return <div className="ui ui-page" data-department="stores"><Waiting label="Loading the store" rows={6} failed={status === 'failed'} onRetry={reload}>The store did not load.</Waiting></div>;

  const coming = orders.length > 0 && <OnItsWay orders={orders} most={5} button={mayEdit && ((one) => <PageLink page={page('stores-deliveries')} open={{ order: one.id }} className="ui-button ui-button-secondary ui-button-small" aria-label={`Take in ${one.lpo_no}`}>Take it in</PageLink>)} />;
  const used = items.filter((one) => one.is_active);
  if (!used.length) {
    return (
      <div className="ui ui-page" data-department="stores">
        <EmptyState
          icon={PackageOpen} title="Nothing is in the store list yet"
          action={mayEdit && <div className="ui-actions"><PageLink page={page('stores-stock')} open={{ add: 'one' }} className="ui-button ui-button-primary">Add an item</PageLink><PageLink page={page('stores-stock')} open={{ add: 'file' }} className="ui-button ui-button-secondary">Bring in a list from Excel</PageLink></div>}
        >
          Write down what the school keeps, such as maize, exercise books and soap, and count how much there is. Best on a day when little is in the store.
        </EmptyState>
        {coming}
      </div>
    );
  }
  const [uncounted, expiring, worth] = [used.filter(isUncounted), used.filter((one) => isExpiring(one, today)), worthOf(used)];
  const low = used.filter(isWanting).sort(byNeed);
  const short = used.filter((one) => !isWanting(one) && isShort(one, term)).sort(byNeed);
  const served = kitchen?.given || [];
  const toCook = [
    ...served.filter((one) => !one.is_more).map((one) => ({ ...one, isGiven: true, people: served.filter((each) => each.time === one.time && each.name === one.name).reduce((sum, each) => sum + each.people, 0) })),
    ...(kitchen && !kitchen.is_holiday ? kitchen.meals.filter((meal) => meal.days.includes(weekdayOf(today)) && !served.some((one) => one.meal_id === meal.id)).map((meal) => ({ ...meal, people: expectedOf(meal, kitchen.counts) })) : []),
  ].sort(byTime);
  const given = issues.filter((one) => !one.is_void);
  const { cost } = costsOf(given.flatMap((one) => one.lines));
  const kinds = [...new Set(used.map((one) => one.kind))].map((kind) => ({ kind, ...worthOf(used.filter((one) => one.kind === kind)) })).filter((one) => one.value > 0).sort((a, b) => b.value - a.value);
  const columns = [
    { key: 'name', label: 'Item', render: (one) => <><PageLink page={page('stores-item')} open={{ item: one.id }} className="ui-link">{one.name}</PageLink><span className="ui-small">{[one.kind, one.place].filter(Boolean).join(', ')}</span></> },
    { key: 'left', label: 'Left', render: (one) => amountInWords(one, one.quantity) },
    { key: 'lasts', label: 'Lasts until', isWide: true, render: (one) => <>{lastsInWords(one) || '–'}{rateInWords(one) && <span className="ui-small">{rateInWords(one)}</span>}</> },
    { key: 'sign', label: 'How it is', render: (one) => <><Signs item={one} />{isWaitedFor(one) && <span className="ui-small">{waitedInWords(one)}</span>}</> },
  ];
  const ends = [columns[0], columns[1], { ...columns[2], isWide: false }, { key: 'wait', label: 'On its way', isWide: true, render: (one) => waitedInWords(one) || '–' }];
  return (
    <div className="ui ui-page" data-department="stores">
      <div className="ui-tiles">
        <StatTile as={PageLink} page={page('stores-stock')} icon={Package} label="Items" value={used.length} note={uncounted.length ? `${uncounted.length} not counted yet` : 'all are counted'} />
        <StatTile as={PageLink} page={page('stores-reports')} icon={Coins} label="Worth" value={shortKes(worth.value)} note={worth.unpriced ? `${count(worth.unpriced, 'item')} without a price` : 'at what was paid'} />
        <StatTile as={PageLink} page={page('stores-stock')} open={{ show: 'low' }} icon={PackageMinus} label="Running low" value={low.length} note={low.length ? `${low.filter(isGone).length} with nothing left` : 'nothing is low'} />
        <StatTile as={PageLink} page={page('stores-stock')} open={{ show: 'expiring' }} icon={CalendarClock} label="Expires soon" value={expiring.length} note="within 30 days" />
      </div>
      {mayEdit && uncounted.length < used.length && (
        <div className="ui-actions">
          <PageLink page={page('stores-give')} open={{ add: 'one' }} className="ui-button ui-button-primary">Give out</PageLink>
          <PageLink page={page('stores-deliveries')} open={{ add: 'one' }} className="ui-button ui-button-secondary">Take in a delivery</PageLink>
          {low.length + short.length > 0 && <PageLink page={page('stores-orders')} open={{ add: 'low' }} className="ui-button ui-button-secondary">Ask to order</PageLink>}
        </div>
      )}
      {toCook.length > 0 && (
        <Section title="Food for today" description={toCook.some((one) => one.isGiven) ? 'The menu of today, and what went out for it.' : 'The menu of today. Nothing went out for it yet.'} actions={mayEdit && toCook.some((one) => !one.isGiven) && <PageLink page={page('stores-kitchen')} className="ui-button ui-button-secondary">Give it out</PageLink>}>
          <Table
            label="Food for today" rows={toCook}
            columns={[
              { key: 'meal', label: 'Meal', render: mealName },
              { key: 'people', label: 'For', align: 'right', render: (one) => one.people || '–' },
              { key: 'sign', label: 'How it is', render: (one) => (one.isGiven ? <PageLink page={page('stores-give')} open={{ issue: one.issue_id }} className="ui-link">{one.siv_no}</PageLink> : 'Not given out yet') },
            ]}
          />
        </Section>
      )}
      {given.length > 0 && (
        <Section title="Given out today" description={`${count(given.length, 'voucher')}${cost ? `, for ${kes(cost)}` : ''}.`}>
          <Table
            label="Given out today" rows={given} most={5}
            columns={[
              { key: 'to', label: 'Who got it', render: (one) => <><PageLink page={page('stores-give')} open={{ issue: one.id }} className="ui-link">{toInWords(one)}</PageLink><span className="ui-small">{one.siv_no}</span></> },
              { key: 'what', label: 'What', render: (one) => givenInWords(one.lines, 3) },
              { key: 'by', label: 'Taken by', isWide: true, render: (one) => one.taken_by || '–' },
            ]}
          />
        </Section>
      )}
      {low.length > 0 && <Section title="Running low" description="At the level at which to order, or enough for less than a week."><Table label="Running low" rows={low} columns={columns} most={8} /></Section>}
      {short.length > 0 && <Section title={`Not enough for ${termInWords(term)}`} description={`Used up before the term ends on ${longDate(term.ends_on)}, when as much is used as in the last weeks.`}><Table label="Not enough for the term" rows={short} columns={ends} most={5} /></Section>}
      {coming}
      {expiring.length > 0 && <Section title="Expires soon" description="Use these first."><Table label="Expires soon" rows={[...expiring].sort((a, b) => a.expires_on.localeCompare(b.expires_on))} columns={columns} most={8} /></Section>}
      {uncounted.length > 0 && mayEdit && (
        <EmptyState icon={uncounted.length === used.length ? ClipboardList : PackageX} title={`${count(uncounted.length, 'item is', 'items are')} not counted yet`} action={<PageLink page={page('stores-first-count')} className="ui-button ui-button-primary">Count them</PageLink>}>
          Until it is counted, the app cannot say how much there is, or when to order.
        </EmptyState>
      )}
      {kinds.length > 0 && (
        <Section title="What it is worth" description={worth.unpriced ? `At what was paid. ${count(worth.unpriced, 'item')} without a known price ${worth.unpriced === 1 ? 'is' : 'are'} not in it.` : 'At what was paid.'}>
          <Bars label="What each kind is worth" most={kinds[0].value} rows={kinds.map((one) => ({ key: one.kind, label: one.kind, value: one.value, text: kes(Math.round(one.value)) }))} />
        </Section>
      )}
    </div>
  );
}
