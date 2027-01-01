import { useState } from 'react';
import { ChartColumn, NotebookText, PackageCheck, PackageMinus, ShoppingCart } from 'lucide-react';
import '../../components/finance/finance.css';
import '../../components/stores/stores.css';
import Period from '../../components/books/Period';
import SheetButtons from '../../components/common/SheetButtons';
import LedgerTable from '../../components/stores/LedgerTable';
import Report from '../../components/reports/Report';
import { acceptedOf, costOf, priceOf, rejectedOf } from '../../lib/deliveries';
import { count, dayOf, kes, longDate, money } from '../../lib/format';
import { costsOf, gathered, givenOf, isBack, toOf } from '../../lib/issues';
import { arrivalsSheet, gatheredSheet, givenSheet, ledgerSheet, printArrivals, printGathered, printGiven, printLedger, printStock, printToOrder, stockSheet, toOrderSheet } from '../../lib/printStores';
import { day as fullDay } from '../../lib/printLibrary';
import { get } from '../../lib/saving';
import { aboutMissing, byNeed, isShort, isWanting, lastsInWords, missingFor, rateInWords, spanFor, spansOf, waitedInWords } from '../../lib/requests';
import { amountInWords, inUnits, measureOf, SOURCES, usedWords, worthInWords, worthOf } from '../../lib/stores';
import { supabase } from '../../lib/supabase';
import { useDeliveries } from '../../lib/useDeliveries';
import { useIssues } from '../../lib/useIssues';
import { useLoad } from '../../lib/useLoad';
import { useStores } from '../../lib/useStores';
import { useLogo } from '../../lib/useTransport';
import { useWanted } from '../../lib/useWanted';
import { PageLink } from '../../shell/Menus';
import { Badge, Choice, EmptyState, Field, Section, Table, Waiting } from '../../ui';

const REPORTS = { stock: { name: 'What is in store', Part: InStore, isDay: true }, order: { name: 'To order', Part: ToOrder, isNow: true }, received: { name: 'Goods received', Part: Received }, given: { name: 'Given out', Part: Given }, ledger: { name: 'Stores ledger', Part: Ledger } };

// Stores, Stores reports: what there is on any day, what to order, what came in, what went out, and the ledger of
// every item.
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
