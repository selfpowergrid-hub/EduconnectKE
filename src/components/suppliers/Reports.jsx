import { useState } from 'react';
import { ChartColumn } from 'lucide-react';
import { count, dayOf, longDate, money } from '../../lib/format';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { overdueOn } from '../../lib/useSuppliers';
import { isMore, sum } from '../../modules/finance/amounts';
import { EmptyState, Field, Section, Table, Waiting } from '../../ui';
import SheetButtons from '../common/SheetButtons';

const REPORTS = { statement: 'Statement of a supplier', overdue: 'Bills by how late they are', spending: 'What the money was spent on' };

// Suppliers and bills, Reports: three lists to look at, print, or open in Excel.
export default function Reports({ book, school }) {
  const today = dayOf();
  const [form, setForm] = useState({ report: 'statement', supplier: '', from: '', to: today, day: today, since: `${today.slice(0, 4)}-01-01` });
  const box = (key) => ({ value: form[key], onChange: (event) => setForm({ ...form, [key]: event.target.value }) });
  const { report } = form;
  const Report = { statement: Statement, overdue: Overdue, spending: Spending }[report];
  return (
    <>
      <div className="ui-filters">
        <Field as="select" label="Report" {...box('report')}>{Object.entries(REPORTS).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</Field>
        {report === 'statement' && <Field as="select" label="Supplier" {...box('supplier')}><option value="">Choose</option>{book.suppliers.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</Field>}
        {report === 'overdue' ? <Field label="On" type="date" max={today} {...box('day')} /> : (
          <>
            <Field label={report === 'statement' ? 'From. Empty: the beginning' : 'From'} type="date" max={form.to} {...box(report === 'statement' ? 'from' : 'since')} />
            <Field label="To" type="date" {...box('to')} />
          </>
        )}
      </div>
      <Report {...{ book, school, form }} />
    </>
  );
}

function Statement({ book, school, form: { supplier: id, from, to } }) {
  const [data, setData] = useState(null);
  const supplier = book.supplier(id);
  const load = useLoad(id ? [id, from, to].join(' ') : null, () => get(supabase.rpc('get_supplier_statement', { p_school_id: school.id, p_supplier_id: id, p_from: from || null, p_to: to || null })), setData);
  if (!supplier) return <EmptyState icon={ChartColumn} title="Choose a supplier">You see their bills, what was paid, and what the school owed after each.</EmptyState>;
  const isReady = load.status === 'ready';
  const entries = isReady ? data.entries || [] : [];
  const opening = isReady ? Number(data.opening_balance) : 0;
  const sheet = () => ({
    title: `Supplier Statement — ${supplier.name} (${from || 'start'} to ${to || 'today'})`, name: `Statement ${supplier.name}`, headings: ['Date', 'Document', 'Details', 'Billed', 'Paid', 'Owed'],
    rows: [[from || '—', '', 'Opening balance', null, null, opening], ...entries.map((one) => [one.entry_date, one.doc_no, one.description, Number(one.debit) || null, Number(one.credit) || null, Number(one.balance)])],
  });
  return (
    <Section title={supplier.name} description={isReady ? `${count(entries.length, 'entry', 'entries')}${from ? `. On ${longDate(from)} the school owed ${money(opening)}` : ''}.` : undefined} actions={<SheetButtons school={school} sheet={sheet} disabled={!isReady} />}>
      {!isReady ? <Waiting label="Loading the statement" rows={6} failed={load.status === 'failed'} onRetry={load.reload} /> : !entries.length ? <EmptyState icon={ChartColumn} title="No bill or payment in this time" /> : (
        <Table label="Statement" most={50} rowKey={(row) => row.seq} rows={entries} columns={[
          { key: 'doc', label: 'Document', render: (row) => <>{row.doc_no}<span className="ui-small">{longDate(row.entry_date)}{row.description && `, ${row.description}`}</span></> },
          { key: 'debit', label: 'Billed', align: 'right', isWide: true, render: (row) => Number(row.debit) > 0 && money(row.debit) },
          { key: 'credit', label: 'Paid', align: 'right', isWide: true, render: (row) => Number(row.credit) > 0 && money(row.credit) },
          { key: 'balance', label: 'Owed', align: 'right', render: (row) => <><strong>{money(row.balance)}</strong><span className="ui-small ui-phone-only">{Number(row.debit) > 0 ? `+ ${money(row.debit)}` : `– ${money(row.credit)}`}</span></> },
        ]} />
      )}
    </Section>
  );
}

const LATE = [['current', 'Not due yet', 'Current'], ['d1_30', '1 to 30 days', '1–30 days'], ['d31_60', '31 to 60', '31–60 days'], ['d61_90', '61 to 90', '61–90 days'], ['d90_plus', 'Over 90', 'Over 90'], ['total', 'Together', 'Total']];

function Overdue({ book, school, form: { day } }) {
  const isReady = book.load.status === 'ready' && !!day;
  const rows = day ? overdueOn(day, book) : [];
  const total = Object.fromEntries(LATE.map(([key]) => [key, sum(rows, (row) => row[key])]));
  const sheet = () => ({ title: `Accounts Payable Aging — as of ${day}`, name: `Unpaid bills on ${day}`, headings: ['Supplier', ...LATE.map((one) => one[2])], rows: [...rows.map((row) => [row.name, ...LATE.map(([key]) => row[key])]), ['TOTAL', ...LATE.map(([key]) => total[key])]] });
  return (
    <Section title={`Unpaid bills on ${day ? longDate(day) : '–'}`} description="In days after the day that they were to be paid." actions={<SheetButtons school={school} sheet={sheet} disabled={!isReady || !rows.length} />}>
      {!rows.length ? <EmptyState icon={ChartColumn} title={day ? 'Nothing was owed on this day' : 'Choose a day'} /> : (
        <Table label="Unpaid bills" rows={rows} total={{ id: 'total', name: 'Together', ...total }} columns={[
          { key: 'name', label: 'Supplier', render: (row) => <>{row.name}<span className="ui-small ui-phone-only">{isMore(row.total - row.current) ? `${money(row.total - row.current)} is late` : 'Not due yet'}</span></> },
          ...LATE.map(([key, label]) => ({ key, label, align: 'right', isWide: key !== 'total', render: (row) => (key === 'total' ? <strong>{money(row[key])}</strong> : isMore(row[key]) ? money(row[key]) : '–') })),
        ]} />
      )}
    </Section>
  );
}

function Spending({ school, form: { since: from, to } }) {
  const [rows, setRows] = useState([]);
  const load = useLoad([from, to].join(' '), () => get(supabase.rpc('get_gl_trial_balance', { p_school_id: school.id, p_from: from || null, p_to: to || null })), (all) => setRows((all || []).filter((row) => row.type === 'expense').map((row) => ({ ...row, net: Number(row.debits) - Number(row.credits) }))));
  const isReady = load.status === 'ready';
  const total = sum(rows, (row) => row.net);
  const sheet = () => ({ title: `Expense Summary (${from || 'start'} to ${to || 'today'})`, name: 'Spending', headings: ['Code', 'Expense head', 'Amount (KES)'], rows: [...rows.map((row) => [row.code, row.name, row.net]), ['', 'TOTAL', total]] });
  return (
    <Section title="What the money was spent on" description="Bills, petty cash and salaries, from the ledger." actions={<SheetButtons school={school} sheet={sheet} disabled={!isReady || !rows.length} />}>
      {!isReady ? <Waiting label="Loading the spending" rows={6} failed={load.status === 'failed'} onRetry={load.reload} /> : !rows.length ? <EmptyState icon={ChartColumn} title="Nothing was spent in this time" /> : (
        <Table label="Spending" rows={rows} rowKey={(row) => row.account_id} total={{ name: 'Together', net: total }} columns={[
          { key: 'name', label: 'Account', render: (row) => <>{row.name}{row.code && <span className="ui-small">{row.code}</span>}</> },
          { key: 'net', label: 'Amount', align: 'right', render: (row) => <strong>{money(row.net)}</strong> },
        ]} />
      )}
    </Section>
  );
}
