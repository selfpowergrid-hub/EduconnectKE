import { useState } from 'react';
import { amountOf, invoiceSums, isAmount, KINDS, sendOnce } from '../../lib/feeWork';
import { kes } from '../../lib/format';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { Button, Dialog, Field, Notice, useToast } from '../../ui';
import LearnerPick from './LearnerPick';

// Takes something off an invoice. Without invoice, the learner and the invoice are chosen here.
export default function DiscountWindow({ open, invoice: given, book, onClose }) {
  const say = useToast();
  const { facts } = book;
  const [form, setForm] = useState({ learner: given?.student_id || '', invoice: given?.id || '', kind: 'discount', calc: 'fixed', value: '', reason: '' });
  const [wrong, setWrong] = useState({});
  const [isOpen, setIsOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [known] = useState(() => new Set(facts.adjustments.map((one) => one.id)));
  const set = (values) => { setForm({ ...form, ...values }); setWrong({}); };
  const box = (key) => ({ value: form[key], error: wrong[key], autoComplete: 'off', onChange: (event) => set({ [key]: event.target.value }) });

  const sums = invoiceSums(facts.lines);
  const invoices = facts.invoices.filter((one) => one.student_id === form.learner && one.status !== 'cancelled' && sums(one.id).open > 0.005).sort((a, b) => a.term - b.term);
  const invoice = given || invoices.find((one) => one.id === form.invoice) || invoices[0];
  const { billed, open: left } = sums(invoice?.id);
  const isPart = form.calc === 'percentage';
  const value = isAmount(form.value) ? amountOf(form.value) : 0;
  const amount = isPart ? Math.round(billed * value) / 100 : value;

  const save = async () => {
    const found = {
      ...(!form.learner && { learner: 'Choose the learner.' }), ...(form.learner && !invoice && { save: 'This learner has no invoice with something still open.' }),
      ...(!value ? { value: isPart ? 'Type a number from 1 to 100.' : 'Type the amount, such as 500.' } : isPart && value > 100 ? { value: 'It cannot be more than 100.' } : amount - left > 0.005 && { value: `Only ${kes(left)} is still open on this invoice.` }),
      ...(form.reason.trim().length < 3 && { reason: 'Type why. It stays in the records.' }),
    };
    setWrong(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    const reason = form.reason.trim();
    try {
      await sendOnce({
        isOpen, send: () => get(supabase.rpc('apply_fee_adjustment', { p_invoice_id: invoice.id, p_kind: form.kind, p_calc: form.calc, p_value: value, p_reason: reason })),
        find: async () => (await get(supabase.from('fee_adjustments').select('*').eq('invoice_id', invoice.id))).find((one) => !known.has(one.id) && one.kind === form.kind && one.reason === reason),
      });
      await book.refresh(invoice.student_id);
      say(`${kes(amount)} is taken off ${invoice.invoice_no}.`);
      onClose();
    } catch (error) {
      setIsOpen(!!error.isOpen);
      setWrong({ save: error.isOpen ? error.message : saveProblem(error) });
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} title="Give a discount" onClose={() => { if (!busy) onClose(); }} onSubmit={save} footer={<><Button type="submit" variant="primary" busy={busy}>{isOpen ? 'Save again' : 'Take it off'}</Button><Button disabled={busy} onClick={onClose}>Cancel</Button></>}>
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      {!given && <LearnerPick book={book} value={form.learner} error={wrong.learner} onChange={(learner) => set({ learner, invoice: '' })} />}
      {!given && form.learner && (invoices.length ? (
        <Field as="select" label="From which invoice" value={invoice.id} onChange={(event) => set({ invoice: event.target.value })}>
          {invoices.map((one) => <option key={one.id} value={one.id}>Term {one.term}, {one.invoice_no}: {kes(sums(one.id).open)} open</option>)}
        </Field>
      ) : <Notice tone="warn">This learner has no invoice with something still open. A discount is taken off an invoice.</Notice>)}
      {given && <p>{kes(left)} of {kes(billed)} is still open on {given.invoice_no}.</p>}
      <Field as="select" label="Kind" {...box('kind')}>{Object.entries(KINDS).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</Field>
      <Field as="select" label="How much" {...box('calc')}>
        <option value="fixed">An amount in shillings</option>
        <option value="percentage">A percentage of the invoice</option>
      </Field>
      <Field label={isPart ? 'Percentage' : 'Amount in shillings'} inputMode="decimal" hint={isPart && value && invoice ? `This is ${kes(amount)}.` : undefined} {...box('value')} />
      <Field label="Why" placeholder="Such as: two children in the school" {...box('reason')} />
    </Dialog>
  );
}
