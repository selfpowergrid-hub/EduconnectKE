import { useRef } from 'react';
import { amountOf, isAmount } from '../../lib/feeWork';
import { dayOf, kes, money } from '../../lib/format';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useWindow } from '../../lib/useWindow';
import { isMore } from '../../modules/finance/amounts';
import { Button, Dialog, Field, Notice, useToast } from '../../ui';

// The window to record that money was moved from one account to another.
export default function TransferWindow({ open, school, accounts, from, onClose, onSaved }) {
  const say = useToast();
  const { form, box, wrong, busy, isOpen, close, save } = useWindow({ open, onClose, start: { from: from || '', to: '', amount: '', day: dayOf(), memo: '' } });
  const known = useRef({}); // the transfers of that account and day, before this one was sent
  const active = accounts.filter((one) => one.is_active);
  const source = active.find((one) => one.id === form.from);
  const amount = amountOf(form.amount);

  // The transfers of this day out of the account it comes from.
  const sent = async () => (await get(supabase.rpc('get_cashbook', { p_school_id: school.id, p_bank_account_id: form.from, p_from: form.day, p_to: form.day }))).entries.filter((one) => one.source_type === 'bank_transfer' && Number(one.money_out) > 0);
  const submit = () => {
    const found = {};
    if (!form.from) found.from = 'Choose where the money was.';
    if (!form.to) found.to = 'Choose where it went.';
    else if (form.to === form.from) found.to = 'Choose another account than the first.';
    if (!isAmount(form.amount)) found.amount = 'Type the amount, such as 20000.';
    if (!form.day || form.day > dayOf()) found.day = form.day ? 'This day is still to come.' : 'Choose the day.';
    save({
      found,
      send: async () => {
        known.current = { of: form.from + form.day, all: new Set((await sent()).map((one) => one.journal_no)) };
        return get(supabase.rpc('record_bank_transfer', { p_school_id: school.id, p_from_id: form.from, p_to_id: form.to, p_amount: amount, p_date: form.day, p_memo: form.memo.trim() || null }));
      },
      find: async () => (known.current.of === form.from + form.day ? (await sent()).find((one) => !known.current.all.has(one.journal_no) && Number(one.money_out) === amount) : null),
      done: async () => { await onSaved(form.from); say(`${kes(amount)} moved to ${active.find((one) => one.id === form.to).name}.`); onClose(); },
    });
  };
  const options = active.map((one) => <option key={one.id} value={one.id}>{one.name}</option>);
  return (
    <Dialog open={open} title="Move money between accounts" onClose={close} onSubmit={submit} footer={<><Button type="submit" variant="primary" busy={busy}>{isOpen ? 'Save again' : 'Save'}</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}>
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <p>Record it here after the money was moved, such as cash that was brought to the bank.</p>
      <Field as="select" label="From" hint={source && `The books say ${kes(source.balance)}`} {...box('from')}><option value="">Choose</option>{options}</Field>
      <Field as="select" label="To" {...box('to')}><option value="">Choose</option>{options}</Field>
      <Field label="Amount in shillings" inputMode="decimal" {...box('amount')} />
      <Field label="Day" type="date" max={dayOf()} {...box('day')} />
      <Field label="Note, if you want" {...box('memo')} />
      {source && isMore(amount || 0, source.balance) && <Notice tone="warn">That is more than the books say is in {source.name}: {money(source.balance)}. You can still save it, but look whether something is not recorded yet.</Notice>}
    </Dialog>
  );
}
