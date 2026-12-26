import { useState } from 'react';
import { amountOf, isAmount, METHODS } from '../../lib/feeWork';
import { kes, longDate, money, nameOf } from '../../lib/format';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { classOf } from '../../lib/useFeeList';
import { useWindow } from '../../lib/useWindow';
import { isMore } from '../../modules/finance/amounts';
import { Button, Dialog, Field, Notice, useToast } from '../../ui';

// The window to put pocket money in, or to give some of it to the learner.
// kind: 'deposit' or 'withdrawal'.
export default function MoneyWindow({ open, book, learner, kind, onClose, onSaved }) {
  const say = useToast();
  const isIn = kind === 'deposit';
  const { form, box, wrong, busy, isOpen, close, save } = useWindow({ open, onClose, start: { amount: '', method: isIn ? 'mpesa' : 'cash', reference: '', party: '', notes: '' } });
  const [known] = useState(() => new Set(book.moves.map((one) => one.id)));
  const has = book.balanceOf(learner.id);
  const amount = amountOf(form.amount);
  const reference = form.reference.trim();
  const same = isIn && reference && book.moves.find((one) => one.status === 'active' && one.reference?.trim().toLowerCase() === reference.toLowerCase());
  const submit = () => {
    const found = {};
    if (!isAmount(form.amount)) found.amount = 'Type the amount, such as 200.';
    else if (!isIn && isMore(amount, has)) found.amount = `There is only ${kes(has)}.`;
    save({
      found,
      send: () => get(supabase.rpc('record_pocket_txn', { p_school_id: book.schoolId, p_student_id: learner.id, p_kind: kind, p_amount: amount, p_method: form.method, p_reference: reference || null, p_party: form.party.trim() || null, p_notes: form.notes.trim() || null })),
      find: async () => (await book.ofLearner(learner.id)).find((one) => !known.has(one.id) && one.status === 'active' && one.kind === kind && Number(one.amount) === amount),
      done: async () => { await book.refresh(); say(isIn ? `${kes(amount)} is put in for ${nameOf(learner)}.` : `${kes(amount)} is given out to ${nameOf(learner)}.`); onSaved(); },
    });
  };
  return (
    <Dialog open={open} title={isIn ? 'Put money in' : 'Give money out'} onClose={close} onSubmit={submit} footer={<><Button type="submit" variant="primary" busy={busy}>{isOpen ? 'Save again' : 'Save'}</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}>
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <p><strong>{nameOf(learner)}</strong>, {learner.adm_no}, {classOf(learner, book)}. There is {kes(has)} now.</p>
      <Field label="Amount in shillings" inputMode="decimal" {...box('amount')} />
      <Field as="select" label="How" {...box('method')}>{Object.entries(METHODS).filter(([key]) => key !== 'cheque').map(([key, name]) => <option key={key} value={key}>{name}</option>)}</Field>
      <Field label={isIn ? 'Who brought it' : 'Who got it'} placeholder={isIn ? 'Such as the mother' : 'If it is not the learner'} {...box('party')} />
      {form.method !== 'cash' && <Field label={form.method === 'mpesa' ? 'M-PESA code' : 'Number of the slip'} {...box('reference')} />}
      {same && <Notice tone="warn">{reference} is recorded already: {money(same.amount)} for {nameOf(same.learner)} on {longDate(same.txn_at)}.</Notice>}
      <Field label="Note, if you want" {...box('notes')} />
    </Dialog>
  );
}
