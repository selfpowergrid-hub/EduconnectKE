import { useState } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { count, dayOf, kes, longDate, money } from '../../lib/format';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { onPage, pageOf } from '../../lib/useFeeList';
import { sum } from '../../modules/finance/amounts';
import { EmptyState, Field, Section, Table, Waiting } from '../../ui';
import Pager from '../common/Pager';
import SheetButtons from '../common/SheetButtons';
import { sourceOf } from './kinds';

const number = (amount) => Number(amount) || null;

// What came into one account and what went out of it, with what was there after each.
//   turn  goes up when money was moved: then it is asked for again
export default function Cashbook({ school, accounts, id, turn, onAccount }) {
  const today = dayOf();
  const [form, setForm] = useState({ from: `${today.slice(0, 8)}01`, to: today });
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const { from, to } = form;
  const load = useLoad([id, from, to, turn].join(' '), () => get(supabase.rpc('get_cashbook', { p_school_id: school.id, p_bank_account_id: id, p_from: from || null, p_to: to || null })), setData);
  const box = (key) => ({ type: 'date', value: form[key], onChange: (event) => { setForm({ ...form, [key]: event.target.value }); setPage(1); } });
  const account = accounts.find((one) => one.id === id);
  const isReady = load.status === 'ready';
  const entries = isReady ? data.entries || [] : [];
  const opening = isReady ? Number(data.opening_balance) : 0;
  const closing = entries.length ? Number(entries.at(-1).balance) : opening;
  const at = pageOf(page, entries);
  const sheet = () => ({
    title: `Cashbook — ${account.name} (${from || 'start'} to ${to || 'today'})`, name: `Cashbook ${account.name}`, headings: ['Date', 'Journal', 'Source', 'Details', 'Money In', 'Money Out', 'Balance'],
    rows: [
      [from || '—', '', '', 'Opening balance', null, null, opening],
      ...entries.map((one) => [one.entry_date, one.journal_no, sourceOf(one.source_type), one.narration || '', number(one.money_in), number(one.money_out), Number(one.balance)]),
      [to || '—', '', '', 'Closing balance', null, null, closing],
    ],
  });
  return (
    <>
      <div className="ui-filters">
        <Field as="select" label="Account" value={id} onChange={(event) => { onAccount(event.target.value); setPage(1); }}>{accounts.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</Field>
        <Field label="From" max={to} {...box('from')} />
        <Field label="To" {...box('to')} />
      </div>
      <Section
        title={`Cashbook of ${account.name}`} actions={<SheetButtons school={school} sheet={sheet} disabled={!isReady} />}
        description={isReady && `${from ? `On ${longDate(from)} it started` : 'It started'} with ${kes(opening)}. ${entries.length ? `${money(sum(entries, (one) => Number(one.money_in)))} came in and ${money(sum(entries, (one) => Number(one.money_out)))} went out, in ${count(entries.length, 'entry', 'entries')}. ` : ''}At the end there is ${kes(closing)}.`}
      >
        {!isReady ? <Waiting label="Loading the cashbook" rows={8} failed={load.status === 'failed'} onRetry={load.reload} /> : !entries.length ? <EmptyState icon={ArrowLeftRight} title="Nothing came in or went out in this time" /> : (
          <>
            <Table label="Cashbook" rowKey={(row) => row.seq} rows={onPage(at, entries)} columns={[
              { key: 'what', label: 'What', render: (row) => <>{row.narration || sourceOf(row.source_type)}<span className="ui-small">{longDate(row.entry_date)}, {sourceOf(row.source_type)}, {row.journal_no}</span></> },
              { key: 'in', label: 'In', align: 'right', isWide: true, render: (row) => number(row.money_in) && money(row.money_in) },
              { key: 'out', label: 'Out', align: 'right', isWide: true, render: (row) => number(row.money_out) && money(row.money_out) },
              { key: 'balance', label: 'Balance', align: 'right', render: (row) => <><strong>{money(row.balance)}</strong><span className="ui-small ui-phone-only">{number(row.money_in) ? `+ ${money(row.money_in)}` : `– ${money(row.money_out)}`}</span></> },
            ]} />
            <Pager page={at} atOnce={50} of={entries.length} onPage={setPage} />
          </>
        )}
      </Section>
    </>
  );
}
