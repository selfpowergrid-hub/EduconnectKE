import { useState } from 'react';
import { beyondInvoices, amountOf, isAmount, METHODS, sendOnce, sharePayment } from '../../lib/feeWork';
import { count, dayOf, kes, longDate, money, nameOf } from '../../lib/format';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { classOf } from '../../lib/useFeeList';
import { useUnsaved } from '../../lib/useUnsaved';
import { Button, Dialog, Field, Notice, Table } from '../../ui';

// The window to record a payment of one learner.
//   onSaved(receipt, payment)   what was recorded: a new receipt, or a payment that turned out
//                               to be in the database already after the line had dropped
export default function PaymentWindow({ open, learner, book, onClose, onSaved }) {
  const { year, facts, fees } = book;
  const [form, setForm] = useState({ amount: '', paidOn: dayOf(), method: 'mpesa', reference: '', payer: '', term: String(book.term), mode: '' });
  const set = (values) => { setForm((was) => ({ ...was, ...values })); setWrong({}); };
  const [wrong, setWrong] = useState({});
  const [busy, setBusy] = useState(false);
  const [isOpen, setIsOpen] = useState(false); // sent, and no answer came
  const [known] = useState(() => new Set(book.payments.filter((one) => one.student_id === learner.id).map((one) => one.id)));
  const mayLeave = useUnsaved(open && !!(form.amount || form.reference || form.payer));
  const close = async () => { if (!busy && await mayLeave()) onClose(); };
  const box = (key) => ({ value: form[key], error: wrong[key], autoComplete: 'off', onChange: (event) => set({ [key]: event.target.value }) });

  const amount = isAmount(form.amount) ? amountOf(form.amount) : 0;
  const reference = form.reference.trim();
  const breakdown = fees.breakdownFor(learner);
  const { balance } = breakdown.year;
  const share = sharePayment(amount, form.mode || facts.allocationMode, breakdown, facts.voteheads);
  const same = reference && book.payments.filter((one) => one.status !== 'voided' && one.reference?.trim().toLowerCase() === reference.toLowerCase());

  const save = async () => {
    const found = {};
    if (!isAmount(form.amount)) found.amount = 'Type the amount, such as 12500.';
    if (!form.paidOn || form.paidOn > dayOf()) found.paidOn = 'This day is still to come.';
    setWrong(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    const isToday = form.paidOn === dayOf();
    try {
      const { answer, found: payment } = await sendOnce({
        isOpen,
        send: () => get(supabase.rpc('record_fee_payment', {
          p_school_id: book.schoolId, p_student_id: learner.id, p_amount: amount, p_year: year, p_method: form.method, p_reference: reference || null,
          p_payer_name: form.payer.trim() || null, p_term: form.term === 'all' ? null : Number(form.term), p_allocation_mode: form.mode || null, ...(isToday ? {} : { p_paid_on: form.paidOn }),
        })),
        find: async () => (await book.paymentsOf(learner.id)).find((one) => !known.has(one.id) && one.status !== 'voided' && Number(one.amount) === amount && (one.reference || '') === reference),
      });
      await book.refresh(learner.id);
      if (payment) return onSaved(null, payment);
      const { coming, ahead } = beyondInvoices(Number(answer.credit || 0), share.rows);
      return onSaved({
        receiptNo: answer.receipt_no, student: learner, amount: Number(answer.amount), allocations: answer.allocations || [], coming, prepayNext: ahead, credit: Number(answer.credit || 0),
        method: form.method, reference, payerName: form.payer.trim(), paidAt: isToday ? new Date().toISOString() : `${form.paidOn}T00:00`, isVoid: false,
      });
    } catch (error) {
      setIsOpen(!!error.isOpen);
      setWrong({ save: error.isOpen ? error.message : saveProblem(error) });
      return setBusy(false);
    }
  };

  const gets = share.rows.filter((row) => row.gets > 0.005);
  return (
    <Dialog
      open={open} className="ui-dialog-wide" title={`Payment for ${nameOf(learner)}`} onClose={close} onSubmit={save}
      footer={<><Button type="submit" variant="primary" busy={busy}>{isOpen ? 'Save again' : 'Save and make the receipt'}</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <p>{learner.adm_no}, {classOf(learner, book)}. {balance > 0.005 ? <>Still owes <strong>{kes(balance)}</strong> for {year}.</> : balance < -0.005 ? <>Has paid <strong>{kes(-balance)}</strong> ahead.</> : `Owes nothing for ${year}.`}</p>
      <div className="ui-form">
        <Field label="Amount in shillings" inputMode="decimal" {...box('amount')} />
        <Field label="Paid on" type="date" max={dayOf()} {...box('paidOn')} />
        <Field as="select" label="How it was paid" {...box('method')}>{Object.entries(METHODS).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</Field>
        <Field label={form.method === 'mpesa' ? 'M-PESA code' : 'Reference, if any'} {...box('reference')} />
        <Field label="Who paid, if you want it on the receipt" {...box('payer')} />
        <Field as="select" label="Paid for" {...box('term')}>
          <option value="all">The whole year</option>
          {[1, 2, 3].map((term) => <option key={term} value={String(term)}>Term {term}</option>)}
        </Field>
        <Field as="select" label="Share it out" {...box('mode')}>
          <option value="">As the school does: {facts.allocationMode === 'percentage' ? 'a part to each' : 'the first votehead first'}</option>
          <option value="priority">The first votehead first</option>
          <option value="percentage">A part to each votehead</option>
        </Field>
      </div>
      {same.length > 0 && (
        <Notice tone="warn">
          {reference} is recorded already: {kes(same[0].amount)} for {nameOf(book.learner(same[0].student_id)) || 'a learner'} on {longDate(same[0].paid_at)}{same.length > 1 && `, and ${count(same.length - 1, 'more payment')}`}. Go on only if one payment was for several learners.
        </Notice>
      )}
      {amount > 0 && (
        <>
          {gets.length > 0 && (
            <Table label="What this payment is for" most={6} rows={gets} columns={[
              { key: 'label', label: 'Goes to', render: (row) => <>{row.label}<span className="ui-small">Term {row.term}{!row.isInvoiced && ', not invoiced yet'}</span></> },
              { key: 'open', label: 'Open', align: 'right', render: (row) => money(row.open) },
              { key: 'gets', label: 'Gets', align: 'right', render: (row) => money(row.gets) },
            ]} />
          )}
          <p>
            {balance - amount > 0.005 ? <>After this, <strong>{kes(balance - amount)}</strong> is still owed for {year}.</> : `After this, nothing is owed for ${year}.`}
            {share.ahead > 0.005 && <> <strong>{kes(share.ahead)}</strong> is kept, and used when {year + 1} is billed.</>}
          </p>
        </>
      )}
    </Dialog>
  );
}
