import { useState } from 'react';
import { Armchair, ChartColumn, ClipboardCheck, CookingPot, KeyRound, NotebookText, PackageCheck, PackageMinus, PackageX, ShoppingCart } from 'lucide-react';
import '../../components/finance/finance.css';
import '../../components/stores/stores.css';
import Period from '../../components/books/Period';
import SheetButtons from '../../components/common/SheetButtons';
import LedgerTable from '../../components/stores/LedgerTable';
import Report from '../../components/reports/Report';
import { assetsInWords, compareNos, gotInWords, grouped, isHere, openAssets, placeInWords, stateInWords, toneOfState, assetSums, valueOf } from '../../lib/assets';
import { differenceInWords, differsInWords, howInWords, isCounted, isDifferent, missingCost, moreCost, openMatters, sumsOf, toneOf, whyInWords } from '../../lib/counts';
import { acceptedOf, costOf, priceOf, rejectedOf } from '../../lib/deliveries';
import { count, dayAfter, dayOf, kes, longDate, money } from '../../lib/format';
import { costsOf, gathered, givenOf, isBack, toOf } from '../../lib/issues';
import { printRegister, registerSheet } from '../../lib/printAssets';
import { arrivalsSheet, countSheet, foodSheet, gatheredSheet, givenSheet, handoverSheet, ledgerSheet, printArrivals, printDifferences, printFood, printGathered, printGiven, printHandover, printLedger, printStock, printToOrder, printWrittenOff, stockSheet, toOrderSheet, writtenOffSheet } from '../../lib/printStores';
import { day as fullDay } from '../../lib/printLibrary';
import { byDay, byMeal, foodSums, mealName, offInWords, offPeople, offRation } from '../../lib/kitchen';
import { get } from '../../lib/saving';
import { aboutMissing, byNeed, isWaiting, isShort, isWanting, lastsInWords, missingFor, rateInWords, spanFor, spansOf, waitedInWords } from '../../lib/requests';
import { amountInWords, inUnits, measureOf, packInWords, SOURCES, usedWords, worthInWords, worthOf } from '../../lib/stores';
import { supabase } from '../../lib/supabase';
import { useAssets } from '../../lib/useAssets';
import { useCounts, useWriteOffs } from '../../lib/useCounts';
import { useDeliveries, useStoreOrders } from '../../lib/useDeliveries';
import { useIssues } from '../../lib/useIssues';
import { useFood } from '../../lib/useKitchen';
import { together, useLoad } from '../../lib/useLoad';
import { useRequests } from '../../lib/useRequests';
import { useStores } from '../../lib/useStores';
import { useLogo } from '../../lib/useTransport';
import { useWanted } from '../../lib/useWanted';
import { PageLink } from '../../shell/Menus';
import { Badge, Choice, EmptyState, Field, Notice, Section, Table, Waiting } from '../../ui';

const REPORTS = { stock: { name: 'What is in store', Part: InStore, isDay: true }, order: { name: 'To order', Part: ToOrder, isNow: true }, received: { name: 'Goods received', Part: Received }, given: { name: 'Given out', Part: Given }, food: { name: 'Food', Part: Food }, counts: { name: 'Stock counts', Part: Counts }, off: { name: 'Written off', Part: WrittenOff }, assets: { name: 'Asset register', Part: Register, isNow: true }, ledger: { name: 'Stores ledger', Part: Ledger }, handover: { name: 'Handing over the store', Part: Handover, isNow: true } };

// Stores, Stores reports: what there is on any day, what to order, what came in, what went out, what the food
// cost, what counts found, the ledger of every item, the asset register, and the paper for handing over the store.
export default function StoreReports({ school, access }) {
  const today = dayOf();
  const year = Number(today.slice(0, 4));
  const [report, setReport] = useState('stock');
  const [period, setPeriod] = useState({ year: String(year), from: `${year}-01-01`, to: today });
  const [only, setOnly] = useState({ kind: '', place: '' });
  const [wanted, opened] = useWanted('report');
  if (wanted) { opened(); if (REPORTS[wanted.report]) setReport(wanted.report); }
  const { Part, isDay, isNow } = REPORTS[report];
  const isRight = isNow || (isDay ? !!period.to && period.to <= today : period.from && period.to && period.from <= period.to && period.to <= today);
  return (
    <div className="ui ui-page" data-department="stores">
      <div className="ui-filters">
        <Field as="select" label="Report" value={report} onChange={(event) => setReport(event.target.value)}>
          {Object.entries(REPORTS).map(([id, { name }]) => <option key={id} value={id}>{name}</option>)}
        </Field>
        {!isNow && <Period years={[year, year - 1, year - 2]} period={period} isDay={isDay} onChange={setPeriod} />}
      </div>
      {!isRight ? <p>{isDay ? 'Choose today, or an earlier day.' : 'Choose the first and the last day, until today at most.'}</p>
        : <Part key={`${report} ${isDay ? '' : period.from} ${period.to}`} {...{ school, access, period, only }} onOnly={(values) => setOnly((was) => ({ ...was, ...values }))} />}
    </div>
  );
}

// Which items: of one kind, or kept in one place.
const isIn = (only) => (one) => (!only.kind || one.kind === only.kind) && (!only.place || one.place === only.place);
const partOf = (only) => [only.kind, only.place].filter(Boolean).join(', ');
function Which({ items, only, onOnly, children }) {
  const pick = (key, label, all) => {
    const names = usedWords(items, key);
    return (names.length > 1 || only[key]) && <Field as="select" label={label} value={only[key]} onChange={(event) => onOnly({ [key]: event.target.value })}><option value="">{all}</option>{[...new Set([...names, only[key]].filter(Boolean))].map((one) => <option key={one} value={one}>{one}</option>)}</Field>;
  };
  return <div className="ui-filters">{pick('kind', 'Kind', 'Every kind')}{pick('place', 'Kept in', 'Every place')}{children}</div>;
}

function InStore({ school, access, period, only, onOnly }) {
  const day = period.to;
  const { items, status, reload } = useStores(school.id, day);
  const { logo, isReady } = useLogo(school.id);
  if (status !== 'ready' || !isReady) return <Waiting label="Loading the report" rows={8} failed={status === 'failed'} onRetry={reload}>The report did not load.</Waiting>;
  const counted = items.filter((one) => one.is_counted && (one.is_active || one.quantity > 0));
  const rows = counted.filter(isIn(only)).sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name));
  const worth = worthOf(rows);
  const about = `${count(rows.length, 'item')}${partOf(only) && `: ${partOf(only)}`}. ${worthInWords(worth)}.`;
  const { headings, rows: lines } = stockSheet(rows);
  return (
    <>
      <Which items={counted} {...{ only, onOnly }} />
      <Report
        key={`${only.kind} ${only.place}`} school={school}
        report={{
          title: `What is in store on ${longDate(day)}`, about, rows, total: { id: 'all', isAll: true, value: worth.value },
          columns: [
            { key: 'name', label: 'Item', render: (one) => (one.isAll ? 'Together' : <><PageLink page={access.find('stores-item')} open={{ item: one.id }} className="ui-link">{one.name}</PageLink><span className="ui-small">{[one.kind, one.place].filter(Boolean).join(', ')}</span></>) },
            { key: 'quantity', label: 'In store', render: (one) => !one.isAll && <>{amountInWords(one, one.quantity)}{one.pack && one.quantity >= one.pack_size && <span className="ui-small">{inUnits(one.quantity, one.unit)}</span>}</> },
            ...(rows.some(lastsInWords) && day === dayOf() ? [{ key: 'lasts', label: 'Lasts until', isWide: true, render: (one) => !one.isAll && <>{(one.quantity > 0 && lastsInWords(one)) || '–'}{rateInWords(one) && <span className="ui-small">{rateInWords(one)}</span>}</> }] : []),
            { key: 'price', label: 'Price of one', align: 'right', isWide: true, render: (one) => !one.isAll && (one.price === null ? '–' : <>{money(one.price)}<span className="ui-small">{measureOf(one)}</span></>) },
            { key: 'expires', label: 'Expires', isWide: true, render: (one) => !one.isAll && (one.expires_on ? longDate(one.expires_on) : '–') },
            { key: 'value', label: 'Worth (KES)', align: 'right', render: (one) => (one.value === null ? '–' : money(one.value)) },
          ],
          file: 'What is in store', headings, line: (one) => lines[rows.indexOf(one)], foot: [['Together', ...Array(10).fill(null), worth.value, null]],
          onPrint: () => printStock({ school, logo, items: rows, day, about: `${count(rows.length, 'item')}${partOf(only) && `: ${partOf(only)}`}.` }),
          none: { icon: ChartColumn, title: 'Nothing was counted by then', text: 'Choose a later day, or another kind or place.' },
        }}
      />
    </>
  );
}

// Everything that is low or will not last to the end of the term, as it is now.
function ToOrder({ school, access, only, onOnly }) {
  const { items, term, status, reload } = useStores(school.id);
  const { logo, isReady } = useLogo(school.id);
  const [chosen, setSpan] = useState('');
  if (status !== 'ready' || !isReady) return <Waiting label="Loading the report" rows={8} failed={status === 'failed'} onRetry={reload}>The report did not load.</Waiting>;
  const spans = spansOf(term);
  const { id: span, words, days } = spans.find((one) => one.id === (chosen || spanFor(term)));
  const all = items.filter((one) => isWanting(one) || isShort(one, term));
  const rows = all.filter(isIn(only)).sort(byNeed);
  const cost = Math.round(rows.reduce((sum, one) => sum + (aboutMissing(one, days) || 0), 0) * 100) / 100;
  const unpriced = rows.filter((one) => missingFor(one, days) > 0 && one.price === null).length;
  const about = `${count(rows.length, 'item')}${partOf(only) && `: ${partOf(only)}`}. What is missing: enough for ${words}${cost ? `, for about ${kes(cost)} at the last price` : ''}${unpriced ? `, without ${count(unpriced, 'item')} that ${unpriced === 1 ? 'has' : 'have'} no price` : ''}.`;
  const { headings, rows: lines } = toOrderSheet(rows, days);
  return (
    <>
      <Which items={all} {...{ only, onOnly }}>
        <Field as="select" label="Enough for" value={span} onChange={(event) => setSpan(event.target.value)}>{spans.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</Field>
      </Which>
      <Report
        key={`${only.kind} ${only.place} ${span}`} school={school}
        report={{
          title: 'To order', about, rows, total: { id: 'all', isAll: true },
          columns: [
            { key: 'name', label: 'Item', render: (one) => (one.isAll ? 'Together' : <><PageLink page={access.find('stores-item')} open={{ item: one.id }} className="ui-link">{one.name}</PageLink><span className="ui-small">{amountInWords(one, one.quantity)} left</span></>) },
            { key: 'lasts', label: 'Lasts until', isWide: true, render: (one) => !one.isAll && <>{lastsInWords(one) || '–'}{rateInWords(one) && <span className="ui-small">{rateInWords(one)}</span>}</> },
            { key: 'wait', label: 'On its way', isWide: true, render: (one) => !one.isAll && (waitedInWords(one) || '–') },
            { key: 'missing', label: 'Missing', render: (one) => !one.isAll && (missingFor(one, days) ? amountInWords(one, missingFor(one, days)) : missingFor(one, days) === 0 ? 'Enough' : '–') },
            { key: 'price', label: 'Last price', align: 'right', isWide: true, render: (one) => !one.isAll && (one.price === null ? '–' : <>{money(one.price)}<span className="ui-small">{[measureOf(one), one.brought_by].filter(Boolean).join(', ')}</span></>) },
            { key: 'cost', label: 'About (KES)', align: 'right', render: (one) => (one.isAll ? money(cost) : aboutMissing(one, days) ? money(aboutMissing(one, days)) : '–') },
          ],
          file: 'To order', headings, line: (one) => lines[rows.indexOf(one)], foot: [['Together', ...Array(headings.length - 2).fill(null), cost]],
          onPrint: () => printToOrder({ school, logo, items: rows, days, about }),
          none: { icon: ShoppingCart, title: 'Nothing is to be ordered', text: 'There is enough of everything, as far as the app knows.' },
        }}
      />
    </>
  );
}

function Received({ school, access, period, only, onOnly }) {
  const { deliveries, status, reload } = useDeliveries(school.id, period.from, period.to);
  const { logo, isReady } = useLogo(school.id);
  const [from, setFrom] = useState('');
  if (status !== 'ready' || !isReady) return <Waiting label="Loading the report" rows={8} failed={status === 'failed'} onRetry={reload}>The report did not load.</Waiting>;
  const nameOf = (one) => one.from || SOURCES[one.source];
  const all = deliveries.filter((one) => !one.is_void).reverse(); // the oldest first, as in a book
  const names = [...new Set(all.map(nameOf))].sort((a, b) => a.localeCompare(b));
  const chosen = names.includes(from) ? from : '';
  const kinds = [...new Set(all.flatMap((one) => one.lines.map((line) => line.kind)).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const kind = kinds.includes(only.kind) ? only.kind : '';
  const rows = all.filter((one) => !chosen || nameOf(one) === chosen).flatMap((delivery) => delivery.lines.filter((line) => !kind || line.kind === kind).map((line) => ({ ...line, delivery })));
  const [cost, unpriced] = [costOf(rows), rows.filter((row) => row.cost === null && row.delivered > row.rejected).length];
  const during = `${longDate(period.from)} to ${longDate(period.to)}.`;
  const about = `${[chosen, kind].filter(Boolean).join(', ')}${chosen || kind ? '. ' : ''}${count(new Set(rows.map((row) => row.delivery.id)).size, 'delivery', 'deliveries')}, for ${kes(cost)}${unpriced ? `, without ${count(unpriced, 'line')} that ${unpriced === 1 ? 'has' : 'have'} no price` : ''}.`;
  const { headings, rows: lines } = arrivalsSheet(rows);
  return (
    <>
      {(names.length > 1 || kinds.length > 1) && (
        <div className="ui-filters">
          <Field as="select" label="From" value={chosen} onChange={(event) => setFrom(event.target.value)}><option value="">Everyone</option>{names.map((one) => <option key={one}>{one}</option>)}</Field>
          {kinds.length > 1 && <Field as="select" label="Kind" value={kind} onChange={(event) => onOnly({ kind: event.target.value })}><option value="">Every kind</option>{kinds.map((one) => <option key={one}>{one}</option>)}</Field>}
        </div>
      )}
      <Report
        key={`${chosen} ${kind}`} school={school}
        report={{
          title: 'Goods received', about: `${during} ${about}`, rows, total: { id: 'all', isAll: true },
          columns: [
            { key: 'from', label: 'From', render: (row) => (row.isAll ? 'Together' : <><PageLink page={access.find('stores-deliveries')} open={{ delivery: row.delivery.id }} className="ui-link">{nameOf(row.delivery)}</PageLink><span className="ui-small">{longDate(row.delivery.day)}, {row.delivery.grn_no}</span></>) },
            { key: 'what', label: 'What', render: (row) => !row.isAll && <>{row.name}<span className="ui-small ui-phone-only">{row.delivered > row.rejected ? acceptedOf(row) : 'rejected'}</span></> },
            { key: 'accepted', label: 'Accepted', isWide: true, render: (row) => !row.isAll && <>{row.delivered > row.rejected ? acceptedOf(row) : 'None'}{row.rejected > 0 && <span className="fi-under"><Badge tone="warn">{rejectedOf(row)} rejected</Badge></span>}</> },
            { key: 'price', label: 'Price of one', align: 'right', isWide: true, render: (row) => !row.isAll && (priceOf(row) === null ? '–' : <>{money(priceOf(row))}<span className="ui-small">{row.item_id && measureOf(row)}</span></>) },
            { key: 'cost', label: 'Cost (KES)', align: 'right', render: (row) => (row.isAll ? money(cost) : row.cost === null ? '–' : money(row.cost)) },
          ],
          file: 'Goods received', headings, line: (row) => lines[rows.indexOf(row)], foot: [['Together', ...Array(12).fill(null), cost, null, null]],
          onPrint: () => printArrivals({ school, logo, rows, during: `${fullDay(period.from)} to ${fullDay(period.to)}.`, about }),
          none: { icon: PackageCheck, title: 'Nothing came in this time', text: 'Choose other days, or another supplier or kind.' },
        }}
      />
    </>
  );
}

const BY = { lines: 'Line by line', who: 'By who got it', item: 'By item', back: 'Back to suppliers' };
function Given({ school, access, period, only, onOnly }) {
  const { issues, status, reload } = useIssues(school.id, period.from, period.to);
  const { logo, isReady } = useLogo(school.id);
  const [chosenBy, setBy] = useState('lines');
  const [to, setTo] = useState('');
  if (status !== 'ready' || !isReady) return <Waiting label="Loading the report" rows={8} failed={status === 'failed'} onRetry={reload}>The report did not load.</Waiting>;
  const there = issues.filter((one) => !one.is_void).reverse(); // the oldest first, as in a book
  const hasBack = there.some(isBack);
  const by = chosenBy === 'back' && !hasBack ? 'lines' : chosenBy;
  const all = there.filter((one) => isBack(one) === (by === 'back'));
  const names = [...new Set(all.map(toOf))].sort((a, b) => a.localeCompare(b));
  const who = names.includes(to) ? to : '';
  const kinds = [...new Set(all.flatMap((one) => one.lines.map((line) => line.kind)))].sort((a, b) => a.localeCompare(b));
  const kind = kinds.includes(only.kind) ? only.kind : '';
  const rows = all.filter((one) => !who || toOf(one) === who).flatMap((issue) => issue.lines.filter((line) => !kind || line.kind === kind).map((line) => ({ ...line, issue })));
  const { cost, unpriced } = costsOf(rows);
  const about = `${[who, kind].filter(Boolean).join(', ')}${who || kind ? '. ' : ''}${count(new Set(rows.map((row) => row.issue.id)).size, 'voucher')}, for ${kes(cost)}${unpriced ? `, without ${count(unpriced, 'line')} that ${unpriced === 1 ? 'has' : 'have'} no price` : ''}.`;
  const onPaper = `${fullDay(period.from)} to ${fullDay(period.to)}. ${about}`;
  const title = by === 'back' ? 'Back to suppliers' : by === 'who' ? 'Given out, by who got it' : by === 'item' ? 'Given out, by item' : 'Given out';
  const isGathered = by === 'who' || by === 'item';
  const groups = isGathered ? gathered(rows, by) : [];
  const shown = isGathered ? groups : rows;
  const { headings, rows: lines } = isGathered ? gatheredSheet(groups, by === 'item', title) : givenSheet(rows, title);
  const costOfOne = (one) => (one.isAll ? money(cost) : one.cost === null || (one.unpriced && !one.cost) ? '–' : money(one.cost));
  const columns = isGathered ? [
    { key: 'name', label: by === 'item' ? 'Item' : 'Who got it', render: (one) => (one.isAll ? 'Together' : by === 'item' ? <><PageLink page={access.find('stores-item')} open={{ item: one.id }} className="ui-link">{one.name}</PageLink><span className="ui-small">{one.row.kind}</span></> : <button type="button" className="ui-link" onClick={() => { setTo(one.name); setBy('lines'); }}>{one.name}</button>) },
    ...(by === 'item' ? [{ key: 'quantity', label: 'How much', render: (one) => !one.isAll && <>{amountInWords(one.row, one.quantity)}{one.row.pack && one.quantity >= one.row.pack_size && <span className="ui-small">{inUnits(one.quantity, one.row.unit)}</span>}</> }] : []),
    { key: 'vouchers', label: 'Vouchers', align: 'right', isWide: true, render: (one) => !one.isAll && one.vouchers },
    { key: 'cost', label: 'Cost (KES)', align: 'right', render: costOfOne },
  ] : [
    { key: 'to', label: by === 'back' ? 'Back to' : 'Who got it', render: (row) => (row.isAll ? 'Together' : <><PageLink page={access.find('stores-give')} open={{ issue: row.issue.id }} className="ui-link">{toOf(row.issue)}</PageLink><span className="ui-small">{longDate(row.issue.day)}, {row.issue.siv_no}</span></>) },
    { key: 'what', label: 'What', render: (row) => !row.isAll && <>{row.name}<span className="ui-small ui-phone-only">{givenOf(row)}</span></> },
    { key: 'quantity', label: 'How much', isWide: true, render: (row) => !row.isAll && givenOf(row) },
    { key: 'by', label: by === 'back' ? 'Why' : 'Taken by', isWide: true, render: (row) => !row.isAll && ((by === 'back' ? row.issue.what_for : row.issue.taken_by) || '–') },
    { key: 'cost', label: 'Cost (KES)', align: 'right', render: costOfOne },
  ];
  return (
    <>
      <div className="ui-filters">
        <Field as="select" label="Show" value={by} onChange={(event) => setBy(event.target.value)}>{Object.entries(BY).filter(([key]) => key !== 'back' || hasBack).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</Field>
        {names.length > 1 && <Field as="select" label={by === 'back' ? 'Back to' : 'Who got it'} value={who} onChange={(event) => setTo(event.target.value)}><option value="">Everyone</option>{names.map((one) => <option key={one}>{one}</option>)}</Field>}
        {kinds.length > 1 && <Field as="select" label="Kind" value={kind} onChange={(event) => onOnly({ kind: event.target.value })}><option value="">Every kind</option>{kinds.map((one) => <option key={one}>{one}</option>)}</Field>}
      </div>
      <Report
        key={`${by} ${who} ${kind}`} school={school}
        report={{
          title, about: `${longDate(period.from)} to ${longDate(period.to)}. ${about}`, rows: shown, total: { id: 'all', isAll: true }, columns,
          file: title, headings, line: (row) => lines[shown.indexOf(row)], foot: [['Together', ...headings.slice(1).map((heading) => (heading === 'Cost (KES)' ? cost : null))]],
          onPrint: () => (isGathered ? printGathered({ school, logo, title, groups, isByItem: by === 'item', about: onPaper }) : printGiven({ school, logo, title, rows, about: onPaper })),
          none: { icon: PackageMinus, title: 'Nothing went out in this time', text: 'Choose other days.' },
        }}
      />
    </>
  );
}

const FOODS = { days: 'Day by day', meals: 'Meal by meal', ration: 'Against the ration', people: 'How many it was for' };
const FOOD_TITLES = { days: 'Food, day by day', meals: 'Food, meal by meal', ration: 'The ration and what was used', people: 'How many the food was for' };
// What the food of a time was and what it cost, whether the ration was kept, and for how many it was given out.
function Food({ school, access, period }) {
  const { food, status, reload } = useFood(school.id, period.from, period.to);
  const { logo, isReady } = useLogo(school.id);
  const [view, setView] = useState('days');
  const [time, setTime] = useState('');
  if (status !== 'ready' || !isReady) return <Waiting label="Loading the report" rows={8} failed={status === 'failed'} onRetry={reload}>The report did not load.</Waiting>;
  const names = [...new Map(food.servings.map((one) => [`${one.time} ${one.name}`, mealName(one)]))].sort(([, a], [, b]) => a.localeCompare(b));
  const canChoose = view === 'people' && names.length > 1;
  const chosen = canChoose && names.some(([id]) => id === time) ? time : '';
  const servings = chosen ? food.servings.filter((one) => `${one.time} ${one.name}` === chosen) : food.servings;
  const rows = { days: byDay, meals: byMeal, ration: () => food.items, people: (some) => some }[view](servings);
  const sums = foodSums(servings);
  const { vouchers, cost: besides } = food.besides;
  const expected = servings.reduce((sum, row) => sum + (row.is_more ? 0 : row.expected), 0);
  const off = servings.reduce((sum, row) => sum + (offPeople(row) || 0), 0);
  const unpriced = food.items.filter((one) => one.unpriced).map((one) => one.name);
  const title = FOOD_TITLES[view];
  const about = [
    chosen && `${names.find(([id]) => id === chosen)[1]}.`,
    view === 'people' ? `Given out for ${money(sums.people)}. The app counted ${money(expected)}${servings.some((row) => row.is_more) ? ', without what was given out more' : ''}.` : `${count(sums.days, 'day')}, ${count(sums.people, 'plate')}, for ${kes(sums.cost)}${sums.one ? `. One learner who eats every meal costs ${kes(sums.one)} a day` : ''}.`,
    unpriced.length > 0 && view !== 'people' && `Without ${unpriced.length > 3 ? count(unpriced.length, 'item') : unpriced.join(', ')}, as far as the price is not known.`,
  ].filter(Boolean).join(' ');
  const note = vouchers > 0 && view !== 'people' ? `The kitchen got more of such things on ${count(vouchers, 'other voucher')}${besides ? `, for ${kes(besides)}` : ''}. That belongs to no meal, so it is not in here.` : '';
  const { headings, rows: lines, foot } = foodSheet(view, title, rows, servings);
  const link = (row) => <PageLink page={access.find('stores-give')} open={{ issue: row.issue_id }} className="ui-link">{row.siv_no}</PageLink>;
  const costOfIt = { key: 'cost', label: 'Cost (KES)', align: 'right', render: (row) => (row.isAll ? money(sums.cost) : row.cost ? money(row.cost) : '–') };
  const figure = (key, label, all, isWide) => ({ key, label, align: 'right', isWide, render: (row) => { const n = row.isAll ? all : row[key]; return n === null || n === undefined ? '–' : money(n); } });
  const columns = {
    days: [
      { key: 'day', label: 'Day', render: (row) => (row.isAll ? 'Together' : <>{longDate(row.day)}<span className="ui-small">{row.rows.filter((one) => !one.is_more).map(mealName).join(', ')}</span></>) },
      figure('people', 'Plates', sums.people, true), costOfIt, figure('plate', 'One plate (KES)', sums.plate, true), figure('one', 'Every meal for one (KES)', sums.one),
    ],
    meals: [
      { key: 'name', label: 'Meal', render: (row) => (row.isAll ? 'Together' : <>{mealName(row)}<span className="ui-small">on {count(row.times, 'day')}</span></>) },
      figure('people', 'Plates', sums.people, true), costOfIt, figure('plate', 'One plate (KES)', sums.plate),
    ],
    ration: [
      { key: 'name', label: 'Item', render: (row) => (row.isAll ? 'Together' : <><PageLink page={access.find('stores-item')} open={{ item: row.id }} className="ui-link">{row.name}</PageLink><span className="ui-small">{row.kind}</span></>) },
      { key: 'ration', label: 'By the ration', isWide: true, render: (row) => !row.isAll && (row.ration ? inUnits(row.ration, row.unit) : '–') },
      { key: 'given', label: 'Given out', render: (row) => !row.isAll && <>{row.given ? inUnits(row.given, row.unit) : 'None'}{row.pack && row.given >= row.pack_size && <span className="ui-small">{amountInWords(row, row.given)}</span>}</> },
      { key: 'off', label: 'Difference', render: (row) => !row.isAll && (row.ration && offRation(row) ? <Badge tone={offRation(row) > 0 ? 'warn' : 'info'}>{offInWords(row)}</Badge> : offInWords(row)) },
      { ...costOfIt, isWide: true },
    ],
    people: [
      { key: 'name', label: 'Meal', render: (row) => (row.isAll ? 'Together' : <>{mealName(row)}{row.is_more && ', more of it'}<span className="ui-small">{longDate(row.day)}, {link(row)}</span></>) },
      figure('people', 'Given out for', sums.people), { key: 'expected', label: 'By the app', align: 'right', render: (row) => (row.isAll ? money(expected) : row.is_more ? '–' : money(row.expected)) },
      { key: 'off', label: 'More or less', align: 'right', isWide: true, render: (row) => { const n = row.isAll ? off : offPeople(row); return n === null ? '–' : n === 0 ? 'The same' : `${money(Math.abs(n))} ${n > 0 ? 'more' : 'less'}`; } },
    ],
  }[view];
  return (
    <>
      <div className="ui-filters">
        <Field as="select" label="Show" value={view} onChange={(event) => setView(event.target.value)}>{Object.entries(FOODS).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</Field>
        {canChoose && <Field as="select" label="Meal" value={chosen} onChange={(event) => setTime(event.target.value)}><option value="">Every meal</option>{names.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</Field>}
      </div>
      {note && <Notice>{note}</Notice>}
      <Report
        key={`${view} ${chosen}`} school={school}
        report={{
          title, about: `${longDate(period.from)} to ${longDate(period.to)}. ${about}`, rows, total: { id: 'all', isAll: true }, columns,
          file: title, headings, line: (row) => lines[rows.indexOf(row)], foot,
          onPrint: () => printFood({ school, logo, view, title, rows, servings, about: [`${fullDay(period.from)} to ${fullDay(period.to)}.`, about, note].filter(Boolean).join(' ') }),
          none: { icon: CookingPot, title: 'No food was given out by the menu in this time', text: 'Choose other days. What is given out under Kitchen stands here.' },
        }}
      />
    </>
  );
}

function Ledger({ school, access, period, only, onOnly }) {
  const [ledgers, setLedgers] = useState([]);
  const [chosen, setChosen] = useState('');
  const [isEach, setIsEach] = useState(false);
  const { logo, isReady } = useLogo(school.id);
  const { status, reload } = useLoad(school.id, () => get(supabase.rpc('get_store_ledger', { p_school_id: school.id, p_from: period.from, p_to: period.to })), setLedgers);
  if (status !== 'ready' || !isReady) return <Waiting label="Loading the ledger" rows={8} failed={status === 'failed'} onRetry={reload}>The ledger did not load.</Waiting>;
  const found = ledgers.filter(isIn(only));
  const shown = found.some((one) => one.id === chosen) ? found.filter((one) => one.id === chosen) : found;
  const one = shown.length === 1 ? shown[0] : null;
  const during = `${longDate(period.from)} to ${longDate(period.to)}`;
  const sum = (ledger, isReceived) => ledger.lines.reduce((all, line) => all + ((line.quantity > 0) === isReceived ? Math.abs(line.quantity) : 0), 0);
  return (
    <>
      <Which items={ledgers} {...{ only, onOnly }}>
        {found.length > 1 && <Field as="select" label="Item" value={one ? chosen : ''} onChange={(event) => setChosen(event.target.value)}><option value="">Every item</option>{found.map((each) => <option key={each.id} value={each.id}>{each.name}</option>)}</Field>}
      </Which>
      <Section
        title={one ? `Ledger of ${one.name}` : 'Stores ledger'} description={shown.length > 0 ? `${during}${one ? `, counted in ${one.unit}` : `. ${count(shown.length, 'item')}${partOf(only) && `: ${partOf(only)}`}`}.` : undefined}
        actions={<SheetButtons school={school} disabled={!shown.length} sheet={() => ({ ...ledgerSheet(shown), onPrint: () => printLedger({ school, logo, ledgers: shown, isEach, about: `${fullDay(period.from)} to ${fullDay(period.to)}.` }) })} />}
      >
        {!shown.length ? <EmptyState icon={NotebookText} title="There is nothing in the ledger">Nothing was in the store by then. Choose a later day, or another kind or place.</EmptyState> : one ? <LedgerTable ledger={one} find={access.find} /> : (
          <>
            <Table
              label="Stores ledger" rows={shown} most={50}
              columns={[
                { key: 'name', label: 'Item', render: (each) => <><button type="button" className="ui-link" onClick={() => setChosen(each.id)}>{each.name}</button><span className="ui-small">{[each.kind, each.place].filter(Boolean).join(', ')}</span></> },
                { key: 'opening', label: 'Before', isWide: true, render: (each) => amountInWords(each, each.opening) },
                { key: 'in', label: 'Received', isWide: true, render: (each) => (sum(each, true) ? amountInWords(each, sum(each, true)) : '–') },
                { key: 'out', label: 'Issued', isWide: true, render: (each) => (sum(each, false) ? amountInWords(each, sum(each, false)) : '–') },
                { key: 'closing', label: 'Left', render: (each) => <strong>{amountInWords(each, each.closing)}</strong> },
              ]}
            />
            <Choice type="checkbox" label="Print each item on a page of its own" note="For a file with one sheet for each item." checked={isEach} onChange={(event) => setIsEach(event.target.checked)} />
          </>
        )}
      </Section>
    </>
  );
}

const ofLines = (rows, key) => [...new Set(rows.map((row) => row[key]).filter(Boolean))];
const fits = (only, rows) => { const kind = ofLines(rows, 'kind').includes(only.kind) ? only.kind : ''; const place = ofLines(rows, 'place').includes(only.place) ? only.place : ''; return { kind, place }; };

// What the counts of a time found, and who confirmed it.
function Counts({ school, access, period, only, onOnly }) {
  const { counts, status, reload } = useCounts(school.id, period.from, period.to);
  const { logo, isReady } = useLogo(school.id);
  const [show, setShow] = useState('differ');
  if (status !== 'ready' || !isReady) return <Waiting label="Loading the report" rows={8} failed={status === 'failed'} onRetry={reload}>The report did not load.</Waiting>;
  const all = [...counts].reverse().flatMap((one) => one.lines.filter((line) => isCounted(line) && line.day >= period.from && line.day <= period.to).map((line) => ({ ...line, count: one })));
  const chosen = fits(only, all);
  const counted = all.filter(isIn(chosen));
  const rows = show === 'all' ? counted : counted.filter(isDifferent);
  const sums = sumsOf(counted);
  const about = `${partOf(chosen) && `${partOf(chosen)}. `}${count(new Set(counted.map((row) => row.count.id)).size, 'count')}, ${count(counted.length, 'item')} counted. ${differenceInWords(sums)}.`;
  const title = show === 'all' ? 'Everything that was counted' : 'What counts found';
  const sheetOf = (some) => countSheet(some.map((row) => ({ ...row.count, lines: [row] })));
  const { headings, rows: lines } = sheetOf(rows);
  return (
    <>
      <Which items={all} only={chosen} onOnly={onOnly}>
        <Field as="select" label="Show" value={show} onChange={(event) => setShow(event.target.value)}><option value="differ">What differs</option><option value="all">Everything that was counted</option></Field>
      </Which>
      <Report
        key={`${chosen.kind} ${chosen.place} ${show}`} school={school}
        report={{
          title, about: `${longDate(period.from)} to ${longDate(period.to)}. ${about}`, rows, total: { id: 'all', isAll: true },
          columns: [
            { key: 'name', label: 'Item', render: (row) => (row.isAll ? 'Together' : <><PageLink page={access.find('stores-item')} open={{ item: row.item_id }} className="ui-link">{row.name}</PageLink><span className="ui-small"><PageLink page={access.find('stores-count')} open={{ count: row.count.id }} className="ui-link">{row.count.count_no}</PageLink>, {longDate(row.day)}</span></>) },
            { key: 'expected', label: 'By the app', isWide: true, render: (row) => !row.isAll && amountInWords(row, row.expected) },
            { key: 'counted', label: 'Counted', isWide: true, render: (row) => !row.isAll && amountInWords(row, row.counted) },
            { key: 'differs', label: 'Difference', render: (row) => (row.isAll ? <span className="ui-phone-only">{differenceInWords(sums)}</span> : <><Badge tone={toneOf(row)}>{differsInWords(row)}</Badge>{row.reason && <span className="ui-small">{row.reason}</span>}</>) },
            { key: 'short', label: 'Missing (KES)', align: 'right', isWide: true, render: (row) => (row.isAll ? money(sums.short) : row.differs < 0 && row.cost !== null ? money(missingCost(row)) : '–') },
            { key: 'over', label: 'More (KES)', align: 'right', isWide: true, render: (row) => (row.isAll ? money(sums.over) : row.differs > 0 && row.cost !== null ? money(moreCost(row)) : '–') },
          ],
          file: 'Stock counts', headings, line: (row) => lines[rows.indexOf(row)], foot: [['Together', ...Array(8).fill(null), sums.short, sums.over, null, null, null]],
          onPrint: () => printDifferences({ school, logo, title, rows, about: `${fullDay(period.from)} to ${fullDay(period.to)}. ${about}` }),
          none: counted.length ? { icon: ClipboardCheck, title: 'Nothing differed', text: `${count(counted.length, 'item was', 'items were')} counted in this time, and everything agreed.` } : { icon: ClipboardCheck, title: 'No count was finished in this time', text: 'Choose other days.' },
        }}
      />
    </>
  );
}

function WrittenOff({ school, access, period, only, onOnly }) {
  const { offs, status, reload } = useWriteOffs(school.id, period.from, period.to);
  const { logo, isReady } = useLogo(school.id);
  const [chosenWhy, setWhy] = useState('');
  if (status !== 'ready' || !isReady) return <Waiting label="Loading the report" rows={8} failed={status === 'failed'} onRetry={reload}>The report did not load.</Waiting>;
  const all = offs.filter((one) => one.state === 'done').reverse().flatMap((off) => off.lines.map((line) => ({ ...line, off })));
  const whys = [...new Set(all.map((row) => row.off.why))];
  const why = whys.includes(chosenWhy) ? chosenWhy : '';
  const { kind } = fits(only, all);
  const rows = all.filter((row) => (!why || row.off.why === why) && (!kind || row.kind === kind));
  const { cost, unpriced } = costsOf(rows);
  const waiting = offs.filter((one) => one.state === 'waiting').length;
  const about = `${[kind, why && whyInWords({ why })].filter(Boolean).join(', ')}${kind || why ? '. ' : ''}${count(new Set(rows.map((row) => row.off.id)).size, 'paper')}, for ${kes(cost)}${unpriced ? `, without ${count(unpriced, 'line')} that ${unpriced === 1 ? 'has' : 'have'} no price` : ''}.`;
  const { headings, rows: lines } = writtenOffSheet(rows);
  return (
    <>
      <Which items={all} only={{ kind, place: '' }} onOnly={onOnly}>
        {whys.length > 1 && <Field as="select" label="Why" value={why} onChange={(event) => setWhy(event.target.value)}><option value="">Every reason</option>{whys.map((one) => <option key={one} value={one}>{whyInWords({ why: one })}</option>)}</Field>}
      </Which>
      <Report
        key={`${kind} ${why}`} school={school}
        report={{
          title: 'Written off', about: `${longDate(period.from)} to ${longDate(period.to)}. ${about}${waiting ? ` ${waiting === 1 ? 'One paper still waits' : `${waiting} papers still wait`} for a yes, and ${waiting === 1 ? 'is' : 'are'} not in it.` : ''}`, rows, total: { id: 'all', isAll: true },
          columns: [
            { key: 'name', label: 'What', render: (row) => (row.isAll ? 'Together' : <><PageLink page={access.find('stores-write-offs')} open={{ off: row.off.id }} className="ui-link">{row.name}</PageLink><span className="ui-small">{longDate(row.off.day)}, {row.off.off_no}{row.asset_no && `, ${row.asset_no}`}</span></>) },
            { key: 'quantity', label: 'How much', render: (row) => !row.isAll && <>{givenOf(row)}<span className="ui-small ui-phone-only">{whyInWords(row.off)}</span></> },
            { key: 'why', label: 'Why', isWide: true, render: (row) => !row.isAll && <>{whyInWords(row.off)}<span className="ui-small">{row.off.note}</span></> },
            { key: 'how', label: 'What happened to it', isWide: true, render: (row) => !row.isAll && howInWords(row.off) },
            { key: 'by', label: 'Agreed by', isWide: true, render: (row) => !row.isAll && (row.off.approved_by || '–') },
            { key: 'cost', label: 'Cost (KES)', align: 'right', render: (row) => (row.isAll ? money(cost) : row.cost === null ? '–' : money(row.cost)) },
          ],
          file: 'Written off', headings, line: (row) => lines[rows.indexOf(row)], foot: [['Together', ...Array(headings.length - 2).fill(null), cost]],
          onPrint: () => printWrittenOff({ school, logo, rows, about: `${fullDay(period.from)} to ${fullDay(period.to)}. ${about}` }),
          none: { icon: PackageX, title: 'Nothing was written off in this time', text: waiting ? `${count(waiting, 'paper')} still ${waiting === 1 ? 'waits' : 'wait'} for a yes.` : 'Choose other days.' },
        }}
      />
    </>
  );
}

const SHOWN = { all: { name: 'Everything', test: () => true }, broken: { name: 'Broken', test: (one) => one.broken > 0 }, missing: { name: 'Missing', test: (one) => one.missing > 0 }, due: { name: 'Not checked for a year', test: (one) => one.is_due } };
// The asset register as it is now, room by room or kind by kind. Of one room it is the list to hang up there.
function Register({ school, access }) {
  const { assets, status, reload } = useAssets(school.id);
  const { logo, isReady } = useLogo(school.id);
  const [pick, setPick] = useState({ by: 'room', show: 'all', room: '', kind: '' });
  if (status !== 'ready' || !isReady) return <Waiting label="Loading the report" rows={8} failed={status === 'failed'} onRetry={reload}>The report did not load.</Waiting>;
  const here = assets.filter(isHere);
  const rooms = [...new Set(here.map(placeInWords))].sort((a, b) => a.localeCompare(b));
  const kinds = usedWords(here, 'kind');
  const { show } = pick;
  const [room, kind] = [rooms.includes(pick.room) ? pick.room : '', kinds.includes(pick.kind) ? pick.kind : ''];
  const by = room ? 'kind' : pick.by;
  const rows = grouped(here.filter((one) => SHOWN[show].test(one) && (!room || placeInWords(one) === room) && (!kind || one.kind === kind)), by).flatMap(([, some]) => some);
  const sums = assetSums(rows);
  const title = `${room ? `Inventory: ${room}` : 'Asset register'}${show === 'all' ? '' : `, ${SHOWN[show].name.toLowerCase()}`}`;
  const about = `${kind ? `${kind}. ` : ''}${assetsInWords(rows)}.${sums.broken ? ` ${sums.broken} broken.` : ''}${sums.missing ? ` ${sums.missing} missing.` : ''}`;
  const { headings, rows: lines } = registerSheet(rows);
  const choose = (key, label, options) => <Field as="select" label={label} value={{ by, show, room, kind }[key]} onChange={(event) => setPick((was) => ({ ...was, [key]: event.target.value }))}>{options.map(([value, name]) => <option key={value} value={value}>{name}</option>)}</Field>;
  return (
    <>
      <div className="ui-filters">
        {!room && choose('by', 'In the order of', [['room', 'Rooms'], ['kind', 'Kinds']])}
        {rooms.length > 1 && choose('room', 'Room', [['', 'Every room'], ...rooms.map((one) => [one, one])])}
        {kinds.length > 1 && choose('kind', 'Kind', [['', 'Every kind'], ...kinds.map((one) => [one, one])])}
        {choose('show', 'Show', Object.entries(SHOWN).map(([key, one]) => [key, one.name]))}
      </div>
      <Report
        key={`${by} ${show} ${room} ${kind}`} school={school}
        report={{
          title, about, rows, total: { id: 'all', isAll: true },
          columns: [
            { key: 'name', label: 'What', render: (one) => (one.isAll ? 'Together' : <><PageLink page={access.find('stores-assets')} open={{ asset: one.id }} className="ui-link">{one.name}</PageLink><span className="ui-small">{[one.asset_no, by === 'room' ? placeInWords(one) : one.kind].join(', ')}</span></>) },
            { key: 'other', label: by === 'room' ? 'Kind' : 'Room', isWide: true, render: (one) => !one.isAll && <>{by === 'room' ? one.kind : one.room || '–'}{one.holder && <span className="ui-small">{one.holder}</span>}</> },
            { key: 'came', label: 'Came on', isWide: true, render: (one) => !one.isAll && <>{one.got_on ? longDate(one.got_on) : '–'}{gotInWords(one) && <span className="ui-small">{gotInWords(one)}</span>}</> },
            { key: 'quantity', label: 'How many', align: 'right', render: (one) => (one.isAll ? sums.things : one.quantity) },
            { key: 'state', label: 'Condition', render: (one) => !one.isAll && <Badge tone={toneOfState(one)}>{stateInWords(one)}</Badge> },
            { key: 'value', label: 'Together (KES)', align: 'right', isWide: true, render: (one) => (one.isAll ? money(sums.value) : valueOf(one) === null ? '–' : money(valueOf(one))) },
          ],
          file: title, headings, line: (one) => lines[rows.indexOf(one)], foot: [['Together', null, null, null, null, sums.things, null, sums.broken, sums.missing, null, sums.value]],
          onPrint: () => printRegister({ school, logo, rows, title, about, by, isRoom: !!room }),
          none: here.length ? { icon: Armchair, title: 'There is none of it', text: 'Choose something else to show.' } : { icon: Armchair, title: 'Nothing is on the register yet', text: 'Write down what stays at the school under Asset register.' },
        }}
      />
    </>
  );
}

const LATELY = 14; // days. What was counted before that is worth counting again before the keys change hands
// The paper for the day on which someone else takes over the store.
function Handover({ school, access, only, onOnly }) {
  const store = useStores(school.id);
  const coming = useStoreOrders(school.id);
  const asked = useRequests(school.id);
  const register = useAssets(school.id);
  const [hasAssets, setHasAssets] = useState(true);
  const [figures, setFigures] = useState(null);
  const checks = useLoad(school.id, () => get(supabase.rpc('get_store_figures', { p_school_id: school.id })), setFigures);
  const { logo, isReady } = useLogo(school.id);
  const [who, setWho] = useState({ from: '', to: '', witness: '' });
  const { status, reload } = together(store, coming, asked, checks, register);
  if (status !== 'ready' || !isReady) return <Waiting label="Loading the report" rows={8} failed={status === 'failed'} onRetry={reload}>The report did not load.</Waiting>;
  const today = dayOf();
  const all = store.items.filter((one) => one.is_counted && (one.is_active || one.quantity > 0));
  const rows = all.filter(isIn(only)).sort((a, b) => (a.place || '').localeCompare(b.place || '') || a.name.localeCompare(b.name));
  const old = rows.filter((one) => !one.counted_on || one.counted_on < dayAfter(today, -LATELY));
  const matters = openMatters({ items: store.items, figures, orders: coming.orders, requests: asked.requests.filter(isWaiting), more: hasAssets ? openAssets(figures.assets) : [] });
  const assets = hasAssets ? register.assets.filter(isHere) : [];
  const worth = worthOf(rows);
  const about = `${count(rows.length, 'item')}${partOf(only) && `: ${partOf(only)}`}. ${worthInWords(worth)}.`;
  const { headings, rows: lines } = handoverSheet(rows);
  const ofRegister = registerSheet([...assets].sort((a, b) => compareNos(a.asset_no, b.asset_no)));
  const box = (key) => ({ value: who[key], autoComplete: 'off', maxLength: 80, onChange: (event) => setWho((was) => ({ ...was, [key]: event.target.value })) });
  return (
    <>
      <Which items={all} {...{ only, onOnly }} />
      <div className="ui-filters">
        <Field label="Handed over by" placeholder="Name" {...box('from')} />
        <Field label="Taken over by" placeholder="Name" {...box('to')} />
        <Field label="Witness" placeholder="Name" {...box('witness')} />
      </div>
      {old.length > 0 && <Notice tone="warn" action={access.can('stores.edit') && <PageLink page={access.find('stores-counts')} className="ui-button ui-button-secondary ui-button-small">Count</PageLink>}>{count(old.length, 'item was', 'items were')} not counted in the last two weeks. Count the store together first, so that both of you sign for what is really there.</Notice>}
      <Report
        key={`${only.kind} ${only.place}`} school={school}
        report={{
          title: 'Handing over the store', about, rows, total: { id: 'all', isAll: true, value: worth.value },
          columns: [
            { key: 'name', label: 'Item', render: (one) => (one.isAll ? 'Together' : <><PageLink page={access.find('stores-item')} open={{ item: one.id }} className="ui-link">{one.name}</PageLink><span className="ui-small">{[one.place, packInWords(one)].filter(Boolean).join(', ')}</span></>) },
            { key: 'quantity', label: 'By the app', render: (one) => !one.isAll && amountInWords(one, one.quantity) },
            { key: 'counted', label: 'Last counted', isWide: true, render: (one) => !one.isAll && (one.counted_on ? longDate(one.counted_on) : '–') },
            { key: 'value', label: 'Worth (KES)', align: 'right', render: (one) => (one.value === null ? '–' : money(one.value)) },
          ],
          file: 'Handing over the store', headings, line: (one) => lines[rows.indexOf(one)], foot: [['Together', ...Array(headings.length - 2).fill(null), worth.value], ...(assets.length ? [[], ['On the asset register'], ofRegister.headings, ...ofRegister.rows] : []), ...(matters.length ? [[], ['What is not finished'], ...matters.map((one) => [one])] : [])],
          onPrint: () => printHandover({ school, logo, items: rows, assets, day: today, about, ...who, matters }),
          none: { icon: KeyRound, title: 'Nothing is in the store', text: 'There is nothing to hand over here.' },
        }}
      />
      {register.assets.some(isHere) && <Choice type="checkbox" label="Put the asset register on the paper too" note={`${assetsInWords(register.assets.filter(isHere))}. For a new head, or whoever answers for all that the school has.`} checked={hasAssets} onChange={(event) => setHasAssets(event.target.checked)} />}
      <Section title="What is not finished" description={matters.length ? 'This stands on the paper too, so that whoever comes next knows it.' : undefined}>
        {matters.length ? <ul className="st-matters">{matters.map((one) => <li key={one}>{one}</li>)}</ul> : <p>No order, request, count or write-off is open.</p>}
      </Section>
    </>
  );
}
