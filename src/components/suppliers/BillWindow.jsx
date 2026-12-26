import { useState } from 'react';
import { sendOnce } from '../../lib/feeWork';
import { dayAfter, dayOf, kes, longDate } from '../../lib/format';
import { linesOf, newLine, readLines, totalOf } from '../../lib/purchases';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useUnsaved } from '../../lib/useUnsaved';
import { isMore } from '../../modules/finance/amounts';
import { Button, Dialog, Field, Notice, useToast } from '../../ui';
import Lines from './Lines';

// The window to record what a supplier bills. order and items: the order that it is for, with
// its lines. supplierId: who it is from, when that is known.
export default function BillWindow({ open, book, order, items, supplierId, onClose, onSaved }) {
  const say = useToast();
  const [form, setForm] = useState(() => ({ supplier: order?.supplier_id || supplierId || '', number: '', billDate: dayOf(), dueDate: '', memo: order ? [`For ${order.lpo_no}`, order.memo].filter(Boolean).join(': ') : '' }));
  const [lines, setLines] = useState(() => (items?.length ? linesOf(items) : [newLine()]));
  const [isChanged, setIsChanged] = useState(!!order);
  const [wrong, setWrong] = useState({});
  const [wrongLines, setWrongLines] = useState({});
  const [busy, setBusy] = useState('');
  const [isOpen, setIsOpen] = useState(false); // sent, and no answer came
  const [known] = useState(() => new Set(book.bills.map((bill) => bill.id)));
  const mayLeave = useUnsaved(open && isChanged);
  const close = async () => { if (!busy && await mayLeave()) onClose(); };
  const box = (key) => ({ value: form[key], error: wrong[key], autoComplete: 'off', onChange: (event) => { setForm({ ...form, [key]: event.target.value }); setIsChanged(true); setWrong({}); } });

  const supplier = book.supplier(form.supplier);
  const number = form.number.trim();
  const same = number && book.bills.find((bill) => bill.supplier_id === form.supplier && bill.status !== 'void' && bill.supplier_ref?.trim().toLowerCase() === number.toLowerCase());

  const save = async (post) => {
    const found = {};
    if (!form.supplier) found.supplier = 'Choose the supplier.';
    if (!form.billDate || form.billDate > dayOf()) found.billDate = form.billDate ? 'This day is still to come.' : 'Choose the day of the bill.';
    if (form.dueDate && form.dueDate < form.billDate) found.dueDate = 'This is before the day of the bill.';
    const { items: rows, wrong: inLines } = readLines(lines, { needsHead: true });
    setWrong(found);
    setWrongLines(inLines);
    if (Object.keys(found).length || Object.keys(inLines).length) return;
    setBusy(post ? 'post' : 'draft');
    const total = totalOf(lines);
    try {
      const { answer, found: bill } = await sendOnce({
        isOpen,
        send: () => get(supabase.rpc('create_supplier_bill', {
          p_school_id: book.schoolId, p_supplier_id: form.supplier, p_supplier_ref: number || null, p_bill_date: form.billDate, p_due_date: form.dueDate || null, p_memo: form.memo.trim() || null,
          p_items: rows, p_post: post, p_purchase_order_id: order?.id || null,
        })),
        find: async () => (await book.fresh('supplier_invoices')).find((one) => !known.has(one.id) && one.supplier_id === form.supplier && one.bill_date === form.billDate && (one.supplier_ref || '') === number && Number(one.total) === total),
      });
      await book.refresh();
      const saved = bill || answer;
      say(saved.status === 'draft' ? `${saved.bill_no} is kept as a draft.` : `${saved.bill_no} is in the books.`);
      onSaved(bill ? bill.id : answer.bill_id);
    } catch (error) {
      setIsOpen(!!error.isOpen);
      setWrong({ save: error.isOpen ? error.message : saveProblem(error) });
      setBusy('');
    }
  };

  return (
    <Dialog
      open={open} className="ui-dialog-wide" title={order ? `Bill for ${order.lpo_no}` : 'Record a bill'} onClose={close} onSubmit={() => save(true)}
      footer={<><Button type="submit" variant="primary" busy={busy === 'post'} disabled={!!busy}>Save in the books</Button><Button busy={busy === 'draft'} disabled={!!busy} onClick={() => save(false)}>Keep as a draft</Button><Button variant="quiet" disabled={!!busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <div className="ui-form">
        <Field as="select" label="Supplier" {...box('supplier')} disabled={!!order}>
          <option value="">Choose</option>
          {book.suppliers.filter((one) => one.is_active || one.id === form.supplier).map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
        </Field>
        <Field label="Number on their invoice, if any" {...box('number')} />
        <Field label="Day of the bill" type="date" max={dayOf()} {...box('billDate')} />
        <Field label={!form.dueDate && supplier && form.billDate ? `To be paid by. Empty: ${longDate(dayAfter(form.billDate, supplier.terms_days))}` : 'To be paid by'} type="date" min={form.billDate} {...box('dueDate')} />
        <div className="ui-form-wide"><Field label="What it is for" placeholder="Such as food for March" {...box('memo')} /></div>
      </div>
      {same && <Notice tone="warn">Their invoice {number} is recorded already: {same.bill_no} of {longDate(same.bill_date)}, {kes(same.total)}. Go on only if this is another one.</Notice>}
      <Lines lines={lines} wrong={wrongLines} heads={book.heads} onChange={(next) => { setLines(next); setIsChanged(true); setWrongLines({}); }} />
      {supplier && isMore(supplier.ahead) && <p><strong>{kes(supplier.ahead)}</strong> was paid ahead to {supplier.name}. It is used for this bill when it is in the books.</p>}
      <p className="ui-small">In the books, the bill counts as spending, and the school owes it. To correct it later, you make it void. A draft does not count yet.</p>
    </Dialog>
  );
}
