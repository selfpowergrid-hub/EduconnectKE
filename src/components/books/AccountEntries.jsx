import { useState } from 'react';
import { BookOpen } from 'lucide-react';
import { sideOf, TYPES } from '../../lib/books';
import { count, longDate, money } from '../../lib/format';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { onPage, pageOf } from '../../lib/useFeeList';
import { useLoad } from '../../lib/useLoad';
import { EmptyState, Section, Table, Waiting } from '../../ui';
import { sourceOf } from '../banking/kinds';
import Pager from '../common/Pager';
import SheetButtons from '../common/SheetButtons';

const number = (amount) => Number(amount) || null;

// The options of a box to choose an account, by their kind.
export function AccountOptions({ accounts }) {
  return Object.entries(TYPES).map(([type, name]) => {
    const some = accounts.filter((one) => one.type === type);
    return some.length > 0 && <optgroup key={type} label={name}>{some.map((one) => <option key={one.id} value={one.id}>{one.code} {one.name}</option>)}</optgroup>;
  });
}

// Every entry on one account, with what stood on it after each.
export default function AccountEntries({ school, book, id, period: { from, to } }) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const account = book.account(id);
  const load = useLoad(account ? `${id} ${from} ${to}` : null, () => get(supabase.rpc('get_gl_account_detail', { p_school_id: school.id, p_account_id: id, p_from: from || null, p_to: to || null })), setData);
  if (!account) return <EmptyState icon={BookOpen} title="Choose an account">You see every entry on it, and what stood on it after each. The other statements open an account here too, when you press its name.</EmptyState>;
  const isReady = load.status === 'ready';
  const entries = isReady ? data.entries || [] : [];
  const opening = isReady ? Number(data.opening_balance) : 0;
  const closing = entries.length ? Number(entries.at(-1).balance) : opening;
  const at = pageOf(page, entries);
  const sheet = () => ({
    title: `General Ledger — ${account.code} ${account.name} (${from || 'start'} to ${to || 'today'})`, name: `Ledger ${account.code} ${account.name}`, headings: ['Date', 'Journal', 'Source', 'Details', 'Debit', 'Credit', 'Balance'],
    rows: [
      [from || '—', '', '', 'Opening balance', null, null, opening],
      ...entries.map((one) => [one.entry_date, one.journal_no, sourceOf(one.source_type), one.narration || '', number(one.debit), number(one.credit), Number(one.balance)]),
      [to || '—', '', '', 'Closing balance', null, null, closing],
    ],
  });
  return (
    <Section
      title={account.name} actions={<SheetButtons school={school} sheet={sheet} disabled={!isReady} />}
      description={isReady && `${TYPES[account.type]}, ${account.code}. It ${from ? `had ${sideOf(opening)} before ${longDate(from)}` : 'began with 0'}, and has ${sideOf(closing)} after ${entries.length ? count(entries.length, 'entry', 'entries') : 'no entry in this time'}.`}
    >
      {!isReady ? <Waiting label="Loading the entries" rows={8} failed={load.status === 'failed'} onRetry={load.reload} /> : !entries.length ? <EmptyState icon={BookOpen} title="No entry in this time" /> : (
        <>
          <Table label={`Entries on ${account.name}`} rowKey={(row) => row.seq} rows={onPage(at, entries)} columns={[
            { key: 'what', label: 'What', render: (row) => <>{row.narration || sourceOf(row.source_type)}<span className="ui-small">{longDate(row.entry_date)}, {sourceOf(row.source_type)}, {row.journal_no}</span></> },
            { key: 'debit', label: 'Debit', align: 'right', isWide: true, render: (row) => number(row.debit) && money(row.debit) },
            { key: 'credit', label: 'Credit', align: 'right', isWide: true, render: (row) => number(row.credit) && money(row.credit) },
            { key: 'balance', label: 'Balance', align: 'right', render: (row) => <><strong>{sideOf(Number(row.balance))}</strong><span className="ui-small ui-phone-only">{number(row.debit) ? `${money(row.debit)} debit` : `${money(row.credit)} credit`}</span></> },
          ]} />
          <Pager page={at} atOnce={50} of={entries.length} onPage={setPage} />
        </>
      )}
    </Section>
  );
}
