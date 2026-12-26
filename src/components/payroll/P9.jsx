import { useState } from 'react';
import { FileText, Printer } from 'lucide-react';
import { money } from '../../lib/format';
import { MONTHS, printP9 } from '../../lib/printPayroll';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { yearsOf } from '../../lib/usePayroll';
import { sum } from '../../modules/finance/amounts';
import { Button, EmptyState, Field, Notice, Section, Table, Waiting } from '../../ui';

const COLUMNS = [['gross', 'Before tax'], ['pension', 'NSSF'], ['shif', 'SHIF'], ['housing_levy', 'Levy'], ['taxable', 'Taxable'], ['relief', 'Relief'], ['paye', 'PAYE']];

// Payroll, P9 cards: what one employee earned in a year and the tax that was taken off, for
// their own tax return.
export default function P9({ school, book }) {
  const years = yearsOf(book);
  const [form, setForm] = useState({ id: '', year: years.find((year) => book.runs.some((run) => run.year === year && run.status !== 'draft')) || years[0] });
  const [card, setCard] = useState(null);
  const [isBlocked, setIsBlocked] = useState(false);
  const load = useLoad(form.id ? `${form.id} ${form.year}` : null, () => get(supabase.rpc('get_p9', { p_school_id: school.id, p_staff_id: form.id, p_year: form.year })), setCard);
  const person = book.staff.find((one) => one.id === form.id);
  const isReady = !!person && load.status === 'ready';
  const months = isReady ? card.months || [] : [];
  return (
    <>
      <div className="ui-filters">
        <Field as="select" label="Employee" value={form.id} onChange={(event) => { setForm({ ...form, id: event.target.value }); setIsBlocked(false); }}><option value="">Choose</option>{book.staff.map((one) => <option key={one.id} value={one.id}>{one.full_name}</option>)}</Field>
        <Field as="select" label="Year" value={form.year} onChange={(event) => setForm({ ...form, year: Number(event.target.value) })}>{years.map((year) => <option key={year} value={year}>{year}</option>)}</Field>
      </div>
      {isBlocked && <Notice tone="bad">The browser did not open the window to print. Allow pop-up windows for this page, then press Print again.</Notice>}
      {!person ? <EmptyState icon={FileText} title="Choose an employee">You see what they earned in the year and the tax that was taken off. They need it for their own tax return.</EmptyState> : (
        <Section title={person.full_name} description={isReady && months.length ? `KRA PIN ${card.kra_pin || 'is missing: put it in under Employees'}. Only payrolls that are approved are on the card.` : undefined} actions={<Button icon={Printer} disabled={!months.length} onClick={() => setIsBlocked(!printP9({ school, p9: card }))}>Print</Button>}>
          {!isReady ? <Waiting label="Loading the card" rows={6} failed={load.status === 'failed'} onRetry={load.reload} /> : !months.length ? <EmptyState icon={FileText} title={`Not in an approved payroll of ${form.year}`} /> : (
            <Table
              label={`P9 card ${form.year}`} rowKey={(row) => row.month} rows={months} total={{ month: 0, ...Object.fromEntries(COLUMNS.map(([key]) => [key, sum(months, (row) => Number(row[key]))])) }}
              columns={[
                { key: 'month', label: 'Month', render: (row) => <>{row.month ? MONTHS[row.month - 1] : 'Together'}<span className="ui-small ui-phone-only">Earned {money(row.gross)}</span></> },
                ...COLUMNS.map(([key, label]) => ({ key, label, align: 'right', isWide: key !== 'paye', render: (row) => (key === 'paye' ? <strong>{money(row[key])}</strong> : money(row[key])) })),
              ]}
            />
          )}
        </Section>
      )}
    </>
  );
}
