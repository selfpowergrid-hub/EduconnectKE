import { useState } from 'react';
import { amountOf, isAmount } from '../../lib/feeWork';
import { count, dayOf, kes, longDate, money } from '../../lib/format';
import { MONTHS, printPayslip } from '../../lib/printPayroll';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { FUNDS } from '../../lib/usePayroll';
import { useWindow } from '../../lib/useWindow';
import { isMore } from '../../modules/finance/amounts';
import { Button, Dialog, Field, Notice, Table, useToast } from '../../ui';
import Paper from '../common/Paper';

const Banks = ({ book, ...box }) => <Field as="select" label="Paid from" {...box}>{!book.banks.length && <option value="">No account yet</option>}{book.banks.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</Field>;

// One payslip, to look at and to print.
export function SlipView({ open, school, run, slip, onClose }) {
  const [lines, setLines] = useState([]);
  const load = useLoad(slip.id, () => get(supabase.from('payslip_lines').select('kind, label, amount, sort_order').eq('payslip_id', slip.id).order('sort_order')), setLines);
  const off = Number(slip.gross_pay) - Number(slip.net_pay);
  const part = (kind, name, amount) => [...lines.filter((one) => one.kind === kind).map((one) => ({ id: kind + one.label, label: one.label, amount: one.amount })), ...(name ? [{ id: name, label: <strong>{name}</strong>, amount, isStrong: true }] : [])];
  const columns = [{ key: 'label', label: 'What' }, { key: 'amount', label: 'Amount', align: 'right', render: (row) => (row.isStrong ? <strong>{money(row.amount)}</strong> : money(row.amount)) }];
  return (
    <Paper open={open} title={slip.staff_name} load={load} loading="Loading the payslip" onClose={onClose} onPrint={() => printPayslip({ school, run, slip, lines })}>
      <p>{MONTHS[run.month - 1]} {run.year}. Gets <strong className="fi-amount">KES {money(slip.net_pay)}</strong></p>
      {run.status === 'draft' && <Notice>This is a draft. It can still change until the payroll is approved.</Notice>}
      <Table label="What is earned" columns={columns} rows={part('earning', 'Before tax', slip.gross_pay)} />
      <Table label="What is taken off" columns={columns} rows={part('deduction', 'Taken off', off)} />
      <h3>Paid by the school on top</h3>
      <Table label="Paid by the school on top" columns={columns} rows={part('employer')} />
    </Paper>
  );
}

// Records that the salaries of a month were paid. The books take the day of today.
export function SalariesWindow({ open, book, run, net, people, onClose }) {
  const say = useToast();
  const { box, form, wrong, busy, isOpen, close, save } = useWindow({ open, onClose, start: { bank: book.mainBank } });
  const name = `${MONTHS[run.month - 1]} ${run.year}`;
  const submit = () => save({
    found: form.bank ? {} : { bank: 'Choose where the money comes from.' },
    send: () => get(supabase.rpc('pay_payroll_run', { p_school_id: book.schoolId, p_run_id: run.id, p_bank_account_id: form.bank })),
    find: async () => { const now = await book.fresh(run.year, run.month); return now?.status === 'paid' && now; },
    done: async () => { await book.refresh(); say(`The salaries of ${name} are recorded as paid.`); onClose(); },
  });
  return (
    <Dialog open={open} title={`Salaries of ${name}`} onClose={close} onSubmit={submit} footer={<><Button type="submit" variant="primary" busy={busy}>{isOpen ? 'Save again' : 'They are paid'}</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}>
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <p><strong>{kes(net)}</strong> to {count(people, 'employee')}. The app does not send this money: pay it at the bank first.</p>
      <Banks book={book} {...box('bank')} />
      <p>It is booked as paid today, {longDate(dayOf())}, and cannot be taken back.</p>
    </Dialog>
  );
}

// Records that PAYE, NSSF, SHIF or the Housing Levy of a month was paid.
export function FundWindow({ open, book, kind, year, month, owed, onClose, onSaved }) {
  const say = useToast();
  const { box, form, wrong, busy, isOpen, close, save } = useWindow({ open, onClose, start: { amount: isMore(owed) ? String(owed) : '', bank: book.mainBank, day: dayOf(), reference: '' } });
  const [known] = useState(() => new Set(book.paid.map((one) => one.id)));
  const amount = amountOf(form.amount);
  const submit = () => {
    const found = {};
    if (!isAmount(form.amount)) found.amount = 'Type the amount, such as 12500.';
    if (!form.bank) found.bank = 'Choose where the money comes from.';
    if (!form.day || form.day > dayOf()) found.day = form.day ? 'This day is still to come.' : 'Choose the day.';
    save({
      found,
      send: () => get(supabase.rpc('pay_statutory', { p_school_id: book.schoolId, p_kind: kind, p_bank_account_id: form.bank, p_amount: amount, p_paid_at: form.day, p_period_year: year, p_period_month: month, p_reference: form.reference.trim() || null, p_memo: null })),
      find: async () => (await get(supabase.from('statutory_payments').select('*').eq('school_id', book.schoolId).eq('kind', kind))).find((one) => !known.has(one.id) && one.status === 'active' && one.period_year === year && one.period_month === month && Number(one.amount) === amount),
      done: async () => { await onSaved(); say(`${FUNDS[kind]} of ${MONTHS[month - 1]} ${year} is saved.`); onClose(); },
    });
  };
  return (
    <Dialog open={open} title={`${FUNDS[kind]} of ${MONTHS[month - 1]} ${year}`} onClose={close} onSubmit={submit} footer={<><Button type="submit" variant="primary" busy={busy}>{isOpen ? 'Save again' : 'Save the payment'}</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}>
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <Field label="Amount in shillings" inputMode="decimal" hint={isMore(owed) ? `Still to pay: ${kes(owed)}` : undefined} {...box('amount')} />
      {isMore(amount || 0, Math.max(0, owed)) && <Notice tone="warn">That is more than is still to pay for this month.</Notice>}
      <Banks book={book} {...box('bank')} />
      <Field label="Paid on" type="date" max={dayOf()} {...box('day')} />
      <Field label="Number of the payment slip" {...box('reference')} />
    </Dialog>
  );
}
