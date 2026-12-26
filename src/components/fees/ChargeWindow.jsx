import { useState } from 'react';
import { amountOf, isAmount, sendOnce } from '../../lib/feeWork';
import { kes } from '../../lib/format';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { Button, Dialog, Field, Notice, useToast } from '../../ui';

// One more line on an invoice, such as a lost book.
export default function ChargeWindow({ open, invoice, book, onClose }) {
  const say = useToast();
  const [form, setForm] = useState({ what: '', amount: '' });
  const [wrong, setWrong] = useState({});
  const [isOpen, setIsOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [began] = useState(() => new Date(Date.now() - 600000).toISOString()); // the clock here may be ahead of the server's
  const box = (key) => ({ value: form[key], error: wrong[key], autoComplete: 'off', onChange: (event) => { setForm({ ...form, [key]: event.target.value }); setWrong({}); } });
  const what = form.what.trim();

  const save = async () => {
    const found = { ...(!what && { what: 'Type what it is for.' }), ...(!isAmount(form.amount) && { amount: 'Type the amount, such as 500.' }) };
    setWrong(found);
    if (Object.keys(found).length) return;
    const amount = amountOf(form.amount);
    setBusy(true);
    try {
      await sendOnce({
        isOpen, send: () => get(supabase.rpc('add_invoice_item', { p_invoice_id: invoice.id, p_description: what, p_amount: amount })),
        find: async () => (await get(supabase.from('fee_invoice_items').select('id, amount, description, is_custom').eq('invoice_id', invoice.id).gte('created_at', began))).find((row) => row.is_custom && row.description === what && Number(row.amount) === amount),
      });
      await book.refresh(invoice.student_id);
      say(`${kes(amount)} is added to ${invoice.invoice_no}.`);
      onClose();
    } catch (error) {
      setIsOpen(!!error.isOpen);
      setWrong({ save: error.isOpen ? error.message : saveProblem(error) });
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} title="Add a charge" onClose={() => { if (!busy) onClose(); }} onSubmit={save} footer={<><Button type="submit" variant="primary" busy={busy}>{isOpen ? 'Save again' : 'Add'}</Button><Button disabled={busy} onClick={onClose}>Cancel</Button></>}>
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <p>It is added to {invoice.invoice_no}, only for this learner.</p>
      <Field label="What it is for" placeholder="Such as a lost library book" {...box('what')} />
      <Field label="Amount in shillings" inputMode="decimal" {...box('amount')} />
    </Dialog>
  );
}
