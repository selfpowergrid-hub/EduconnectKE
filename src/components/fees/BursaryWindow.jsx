import { useState } from 'react';
import { amountOf, isAmount, sendOnce } from '../../lib/feeWork';
import { kes, nameOf } from '../../lib/format';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { EVERY } from '../../lib/useFeeList';
import { Button, Dialog, Field, Notice, useToast } from '../../ui';
import { TermSelect } from './FeeFilters';
import LearnerPick from './LearnerPick';

// Money from a sponsor for one learner.
export default function BursaryWindow({ open, book, onClose }) {
  const say = useToast();
  const [form, setForm] = useState({ learner: '', sponsor: book.sponsors.length === 1 ? book.sponsors[0].id : '', amount: '', term: EVERY, reference: '' });
  const [wrong, setWrong] = useState({});
  const [isOpen, setIsOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [known] = useState(() => new Set(book.facts.bursaries.map((one) => one.id)));
  const set = (values) => { setForm({ ...form, ...values }); setWrong({}); };
  const box = (key) => ({ value: form[key], error: wrong[key], autoComplete: 'off', onChange: (event) => set({ [key]: event.target.value }) });

  const save = async () => {
    const found = { ...(!form.learner && { learner: 'Choose the learner.' }), ...(!form.sponsor && { sponsor: 'Choose who gives it.' }), ...(!isAmount(form.amount) && { amount: 'Type the amount, such as 8000.' }) };
    setWrong(found);
    if (Object.keys(found).length) return;
    const amount = amountOf(form.amount);
    setBusy(true);
    try {
      const { answer } = await sendOnce({
        isOpen,
        send: () => get(supabase.rpc('award_fee_bursary', { p_school_id: book.schoolId, p_student_id: form.learner, p_sponsor_id: form.sponsor, p_year: book.year, p_amount: amount, p_term: form.term === EVERY ? null : Number(form.term), p_reference: form.reference.trim() || null })),
        find: async () => (await get(supabase.from('fee_bursary_awards').select('id, amount, sponsor_id').eq('student_id', form.learner).eq('year', book.year))).find((one) => !known.has(one.id) && one.sponsor_id === form.sponsor && Number(one.amount) === amount),
      });
      await book.refresh(form.learner);
      const later = Number(answer?.unapplied) > 0.005 ? ` ${kes(answer.unapplied)} of it waits for the next invoice.` : '';
      say(`${nameOf(book.learner(form.learner))} gets ${kes(amount)}.${later}`);
      onClose();
    } catch (error) {
      setIsOpen(!!error.isOpen);
      setWrong({ save: error.isOpen ? error.message : saveProblem(error) });
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} title="Give a bursary" onClose={() => { if (!busy) onClose(); }} onSubmit={save} footer={<><Button type="submit" variant="primary" busy={busy}>{isOpen ? 'Save again' : 'Save'}</Button><Button disabled={busy} onClick={onClose}>Cancel</Button></>}>
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <LearnerPick book={book} value={form.learner} error={wrong.learner} onChange={(learner) => set({ learner })} />
      <Field as="select" label="Who gives it" {...box('sponsor')}>
        <option value="">Choose the sponsor</option>
        {book.sponsors.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
      </Field>
      <Field label="Amount in shillings" inputMode="decimal" {...box('amount')} />
      <TermSelect label="For" {...box('term')} />
      <Field label="Reference, if any" placeholder="Number of the cheque or letter" {...box('reference')} />
    </Dialog>
  );
}
