import { useState } from 'react';
import { amountOf, isAmount, sendOnce } from '../../lib/feeWork';
import { dayOf, kes, longDate, money } from '../../lib/format';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { GOODS } from '../../lib/useSuppliers';
import { useUnsaved } from '../../lib/useUnsaved';
import { isMore, sum } from '../../modules/finance/amounts';
import { Badge, Button, Choice, Dialog, Field, Notice, Table, useToast } from '../../ui';

const cents = (amount) => Math.round(amount * 100) / 100;
function oldestFirst(amount, bills) {
  let left = amount;
  return bills.map((bill) => { const gets = cents(Math.min(left, bill.open)); left = cents(left - gets); return { ...bill, gets }; });
}

// The window to record a payment to a supplier. bill: the one it is for, when someone pressed
// Pay in the window of that bill.
export default function PayWindow({ open, book, supplierId, bill, onClose, onSaved }) {
  const say = useToast();
  const start = { supplier: bill?.supplier_id || supplierId || '', amount: bill ? String(bill.open) : '', bank: (book.banks.find((one) => one.kind === 'bank') || book.banks[0])?.id || '', paidOn: dayOf(), reference: '', memo: '' };
  const [form, setForm] = useState(start);
  const [isByHand, setIsByHand] = useState(!!bill);
  const [parts, setParts] = useState(bill ? { [bill.id]: String(bill.open) } : {}); // bill id -> what was typed
  const [isChanged, setIsChanged] = useState(false);
  const [wrong, setWrong] = useState({});
  const [busy, setBusy] = useState(false);
  const [isOpen, setIsOpen] = useState(false); // sent, and no answer came
  const [known] = useState(() => new Set(book.payments.map((one) => one.id)));
  const mayLeave = useUnsaved(open && isChanged);
  const close = async () => { if (!busy && await mayLeave()) onClose(); };
  const set = (values) => { setForm({ ...form, ...values }); setIsChanged(true); setWrong({}); };
  const box = (key) => ({ value: form[key], error: wrong[key], autoComplete: 'off', onChange: (event) => set({ [key]: event.target.value }) });

  const supplier = book.supplier(form.supplier);
  const amount = isAmount(form.amount) ? amountOf(form.amount) : 0;
  const reference = form.reference.trim();
  const same = reference && book.payments.find((one) => one.status === 'active' && one.reference?.trim().toLowerCase() === reference.toLowerCase());
  // What each open bill gets: as typed, or the oldest first, as the database does it.
  const bills = book.bills.filter((one) => one.supplier_id === form.supplier && isMore(one.open)).reverse();
  const rows = isByHand ? bills.map((one) => ({ ...one, gets: amountOf(parts[one.id]) || 0 })) : oldestFirst(amount, bills);
  const early = rows.filter((row) => row.gets > 0 && book.goods.isMissing(row.id));
  const left = cents(amount - sum(rows, (row) => row.gets));
  const isTooMuch = (row) => isMore(row.gets, row.open) || Number.isNaN(amountOf(parts[row.id])) || row.gets < 0;

  const save = async () => {
    const found = {};
    if (!form.supplier) found.supplier = 'Choose the supplier.';
    if (!isAmount(form.amount)) found.amount = 'Type the amount, such as 12500.';
    if (!form.bank) found.bank = 'Choose where the money comes from.';
    if (!form.paidOn || form.paidOn > dayOf()) found.paidOn = form.paidOn ? 'This day is still to come.' : 'Choose the day.';
    if (isByHand && rows.some(isTooMuch)) found.parts = 'A bill cannot get more than is open on it.';
    else if (isByHand && left < -0.005) found.parts = `The bills together get ${kes(-left)} more than you paid.`;
    setWrong(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const chosen = rows.filter((row) => row.gets > 0);
      const { answer, found: payment } = await sendOnce({
        isOpen,
        send: () => get(supabase.rpc('record_supplier_payment', {
          p_school_id: book.schoolId, p_supplier_id: form.supplier, p_bank_account_id: form.bank, p_amount: amount, p_paid_at: form.paidOn, p_reference: reference || null, p_memo: form.memo.trim() || null,
          p_allocations: isByHand && chosen.length ? chosen.map((row) => ({ invoice_id: row.id, amount: row.gets })) : null,
        })),
        find: async () => (await book.fresh('supplier_payments')).find((one) => !known.has(one.id) && one.status === 'active' && one.supplier_id === form.supplier && Number(one.amount) === amount && one.paid_at === form.paidOn && (one.reference || '') === reference),
      });
      await book.refresh();
      say(`${(payment || answer).voucher_no} is saved.`);
      onSaved(payment ? payment.id : answer.payment_id);
    } catch (error) {
      setIsOpen(!!error.isOpen);
      setWrong({ save: error.isOpen ? error.message : saveProblem(error) });
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open} className="ui-dialog-wide" title={supplier ? `Pay ${supplier.name}` : 'Pay a supplier'} onClose={close} onSubmit={save}
      footer={<><Button type="submit" variant="primary" busy={busy}>{isOpen ? 'Save again' : 'Save the payment'}</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <div className="ui-form">
        <Field as="select" label="Supplier" {...box('supplier')} onChange={(event) => { set({ supplier: event.target.value }); setParts({}); setIsByHand(false); }}>
          <option value="">Choose</option>
          {book.suppliers.filter((one) => one.is_active || isMore(one.owed) || one.id === form.supplier).map((one) => <option key={one.id} value={one.id}>{one.name}{isMore(one.owed) ? `, owed ${money(one.owed)}` : ''}</option>)}
        </Field>
        <Field label="Amount in shillings" inputMode="decimal" {...box('amount')} />
        <Field as="select" label="Paid from" {...box('bank')}>{!book.banks.length && <option value="">No account yet</option>}{book.banks.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</Field>
        <Field label="Paid on" type="date" max={dayOf()} {...box('paidOn')} />
        <Field label="Cheque number or M-PESA code" {...box('reference')} />
        <Field label="Note, if you want" {...box('memo')} />
      </div>
      {same && <Notice tone="warn">{reference} is recorded already: {same.voucher_no}, {kes(same.amount)} to {book.supplier(same.supplier_id)?.name} on {longDate(same.paid_at)}.</Notice>}
      {supplier && !bills.length && <p>No bill of {supplier.name} is open. What you pay now is kept, and used for their next bill.</p>}
      {bills.length > 0 && (
        <>
          <div className="ui-choices" role="group" aria-label="Which bills it pays">
            <Choice type="radio" name="how" label="The oldest bill first" checked={!isByHand} onChange={() => { setIsByHand(false); setWrong({}); }} />
            <Choice type="radio" name="how" label="I say what each bill gets" checked={isByHand} onChange={() => { setIsByHand(true); setParts(Object.fromEntries(rows.filter((row) => row.gets > 0).map((row) => [row.id, String(row.gets)]))); setWrong({}); }} />
          </div>
          <Table label="Bills that are open" rows={rows} columns={[
            { key: 'bill', label: 'Bill', render: (row) => <>{row.bill_no}<span className="ui-small">{longDate(row.bill_date)}{row.memo && `, ${row.memo}`}</span>{book.goods.isMissing(row.id) && <span className="fi-under"><Badge tone={GOODS.not.tone}>{GOODS[book.goods.ofBill(row.id).goods].name}</Badge></span>}</> },
            { key: 'open', label: 'Open', align: 'right', render: (row) => money(row.open) },
            { key: 'gets', label: 'Gets', align: 'right', render: (row) => (isByHand ? <input className="ui-input fi-part" inputMode="decimal" aria-label={`For ${row.bill_no}`} aria-invalid={isTooMuch(row) || undefined} value={parts[row.id] || ''} onChange={(event) => { setParts({ ...parts, [row.id]: event.target.value }); setIsChanged(true); setWrong({}); }} /> : money(row.gets)) },
          ]} />
          {early.length > 0 && <Notice tone="warn">The store has not accepted all the goods of {early.map((row) => row.bill_no).join(', ')} yet. Pay only when the school agreed to pay before.</Notice>}
          {wrong.parts && <Notice tone="bad">{wrong.parts}</Notice>}
          {amount > 0 && left > 0.005 && <p><strong>{kes(left)}</strong> is not for one of these bills. It is kept, and used for the next one.</p>}
        </>
      )}
    </Dialog>
  );
}
