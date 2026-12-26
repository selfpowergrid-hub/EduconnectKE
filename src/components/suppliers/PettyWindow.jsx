import { useState } from 'react';
import { amountOf, isAmount, sendOnce } from '../../lib/feeWork';
import { dayOf } from '../../lib/format';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useUnsaved } from '../../lib/useUnsaved';
import { Button, Dialog, Field, Notice, useToast } from '../../ui';
import { HeadOptions } from './Lines';

// The window to record something small that was paid at once, without a bill.
export default function PettyWindow({ open, book, onClose, onSaved }) {
  const say = useToast();
  const [form, setForm] = useState({ payee: '', description: '', head: '', amount: '', bank: (book.banks.find((one) => one.kind === 'petty_cash') || book.banks[0])?.id || '', date: dayOf() });
  const [isChanged, setIsChanged] = useState(false);
  const [wrong, setWrong] = useState({});
  const [busy, setBusy] = useState(false);
  const [isOpen, setIsOpen] = useState(false); // sent, and no answer came
  const [known] = useState(() => new Set(book.vouchers.map((one) => one.id)));
  const mayLeave = useUnsaved(open && isChanged);
  const close = async () => { if (!busy && await mayLeave()) onClose(); };
  const box = (key) => ({ value: form[key], error: wrong[key], autoComplete: 'off', onChange: (event) => { setForm({ ...form, [key]: event.target.value }); setIsChanged(true); setWrong({}); } });

  const save = async () => {
    const [payee, description] = [form.payee.trim(), form.description.trim()];
    const found = {};
    if (!payee) found.payee = 'Type who got the money.';
    if (!description) found.description = 'Type what it was for.';
    if (!isAmount(form.amount)) found.amount = 'Type the amount, such as 350.';
    if (!form.head) found.head = 'Choose what it is booked on.';
    if (!form.bank) found.bank = 'Choose where the money comes from.';
    if (!form.date || form.date > dayOf()) found.date = form.date ? 'This day is still to come.' : 'Choose the day.';
    setWrong(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    const amount = amountOf(form.amount);
    try {
      const { answer, found: voucher } = await sendOnce({
        isOpen,
        send: () => get(supabase.rpc('record_expense_voucher', { p_school_id: book.schoolId, p_bank_account_id: form.bank, p_gl_account_id: form.head, p_payee: payee, p_description: description, p_amount: amount, p_expense_date: form.date })),
        find: async () => (await book.fresh('expense_vouchers')).find((one) => !known.has(one.id) && one.status === 'active' && one.payee === payee && one.description === description && one.expense_date === form.date && Number(one.amount) === amount),
      });
      await book.refresh();
      say(`${(voucher || answer).voucher_no} is saved.`);
      onSaved(voucher ? voucher.id : answer.voucher_id);
    } catch (error) {
      setIsOpen(!!error.isOpen);
      setWrong({ save: error.isOpen ? error.message : saveProblem(error) });
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} className="ui-dialog-wide" title="Record an expense" onClose={close} onSubmit={save} footer={<><Button type="submit" variant="primary" busy={busy}>{isOpen ? 'Save again' : 'Save the voucher'}</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}>
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <div className="ui-form">
        <Field label="Paid to" {...box('payee')} />
        <Field label="Amount in shillings" inputMode="decimal" {...box('amount')} />
        <div className="ui-form-wide"><Field label="What for" placeholder="Such as a new padlock for the gate" {...box('description')} /></div>
        <Field as="select" label="Booked on" {...box('head')}><option value="">Choose</option><HeadOptions heads={book.heads} /></Field>
        <Field as="select" label="Paid from" {...box('bank')}>{book.banks.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</Field>
        <Field label="Paid on" type="date" max={dayOf()} {...box('date')} />
      </div>
    </Dialog>
  );
}
