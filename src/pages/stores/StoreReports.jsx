import { useState } from 'react';
import { ChartColumn, NotebookText } from 'lucide-react';
import '../../components/stores/stores.css';
import Period from '../../components/books/Period';
import SheetButtons from '../../components/common/SheetButtons';
import LedgerTable from '../../components/stores/LedgerTable';
import Report from '../../components/reports/Report';
import { count, dayOf, longDate, money } from '../../lib/format';
import { ledgerSheet, printLedger, printStock, stockSheet } from '../../lib/printStores';
import { get } from '../../lib/saving';
import { amountInWords, inUnits, measureOf, usedWords, worthInWords, worthOf } from '../../lib/stores';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { useStores } from '../../lib/useStores';
import { useLogo } from '../../lib/useTransport';
import { useWanted } from '../../lib/useWanted';
import { PageLink } from '../../shell/Menus';
import { Choice, EmptyState, Field, Section, Table, Waiting } from '../../ui';

const REPORTS = { stock: { name: 'What is in store', Part: InStore, isDay: true }, ledger: { name: 'Stores ledger', Part: Ledger } };

// Stores, Stores reports: what there is on any day, and the ledger of every item.
export default function StoreReports({ school, access }) {
  const today = dayOf();
  const year = Number(today.slice(0, 4));
  const [report, setReport] = useState('stock');
  const [period, setPeriod] = useState({ year: String(year), from: `${year}-01-01`, to: today });
  const [only, setOnly] = useState({ kind: '', place: '' });
  const [wanted, opened] = useWanted('report');
  if (wanted) { opened(); if (REPORTS[wanted.report]) setReport(wanted.report); }
  const { Part, isDay } = REPORTS[report];
  const isRight = isDay ? !!period.to && period.to <= today : period.from && period.to && period.from <= period.to && period.to <= today;
  return (
    <div className="ui ui-page" data-department="stores">
      <div className="ui-filters">
        <Field as="select" label="Report" value={report} onChange={(event) => setReport(event.target.value)}>
          {Object.entries(REPORTS).map(([id, { name }]) => <option key={id} value={id}>{name}</option>)}
        </Field>
        <Period years={[year, year - 1, year - 2]} period={period} isDay={isDay} onChange={setPeriod} />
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
            { key: 'price', label: 'Price of one', align: 'right', isWide: true, render: (one) => !one.isAll && (one.price === null ? '–' : <>{money(one.price)}<span className="ui-small">{measureOf(one)}</span></>) },
            { key: 'expires', label: 'Expires', isWide: true, render: (one) => !one.isAll && (one.expires_on ? longDate(one.expires_on) : '–') },
            { key: 'value', label: 'Worth (KES)', align: 'right', render: (one) => (one.value === null ? '–' : money(one.value)) },
          ],
          file: 'What is in store', headings, line: (one) => lines[rows.indexOf(one)], foot: [['Together', ...Array(8).fill(null), worth.value, null]],
          onPrint: () => printStock({ school, logo, items: rows, day, about: `${count(rows.length, 'item')}${partOf(only) && `: ${partOf(only)}`}.` }),
          none: { icon: ChartColumn, title: 'Nothing was counted by then', text: 'Choose a later day, or another kind or place.' },
        }}
      />
    </>
  );
}

function Ledger({ school, period, only, onOnly }) {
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
        actions={<SheetButtons school={school} disabled={!shown.length} sheet={() => ({ ...ledgerSheet(shown), onPrint: () => printLedger({ school, logo, ledgers: shown, isEach, about: `${during}.` }) })} />}
      >
        {!shown.length ? <EmptyState icon={NotebookText} title="There is nothing in the ledger">Nothing was in the store by then. Choose a later day, or another kind or place.</EmptyState> : one ? <LedgerTable ledger={one} /> : (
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
