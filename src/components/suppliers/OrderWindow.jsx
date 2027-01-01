import { useState } from 'react';
import { sendOnce } from '../../lib/feeWork';
import { dayOf } from '../../lib/format';
import { linesAsked, newLine, readLines, totalOf } from '../../lib/purchases';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useUnsaved } from '../../lib/useUnsaved';
import { Button, Dialog, Field, Notice, useToast } from '../../ui';
import Lines from './Lines';

// The window to make an order (LPO). Nothing goes into the books until the bill comes.
//   request  what the store asks for, when the order is made from that
export default function OrderWindow({ open, book, request, onClose, onSaved }) {
  const say = useToast();
  const [form, setForm] = useState({ supplier: '', date: dayOf(), memo: request?.note || '', egp: '' });
  const [lines, setLines] = useState(() => (request ? linesAsked(request, book.goods.items) : [newLine()]));
  const [isChanged, setIsChanged] = useState(false);
  const [wrong, setWrong] = useState({});
  const [wrongLines, setWrongLines] = useState({});
  const [busy, setBusy] = useState(false);
  const [isOpen, setIsOpen] = useState(false); // sent, and no answer came
  const [known] = useState(() => new Set(book.orders.map((one) => one.id)));
  const mayLeave = useUnsaved(open && isChanged);
  const close = async () => { if (!busy && await mayLeave()) onClose(); };
  const box = (key) => ({ value: form[key], error: wrong[key], autoComplete: 'off', onChange: (event) => { setForm({ ...form, [key]: event.target.value }); setIsChanged(true); setWrong({}); } });

  const save = async () => {
    const found = {};
    if (!form.supplier) found.supplier = 'Choose the supplier.';
    if (!form.date) found.date = 'Choose the day of the order.';
    const { items, wrong: inLines } = readLines(lines, { needsHead: false, items: book.goods.items });
    setWrong(found);
    setWrongLines(inLines);
    if (Object.keys(found).length || Object.keys(inLines).length) return;
    setBusy(true);
    const [total, memo] = [totalOf(lines), form.memo.trim()];
    try {
      const { answer, found: order } = await sendOnce({
        isOpen,
        send: () => get(supabase.rpc('create_purchase_order', { p_school_id: book.schoolId, p_supplier_id: form.supplier, p_order_date: form.date, p_memo: memo || null, p_items: items, ...(form.egp.trim() && { p_egp_no: form.egp.trim() }) })),
        find: async () => (await book.fresh('purchase_orders')).find((one) => !known.has(one.id) && one.supplier_id === form.supplier && one.order_date === form.date && (one.memo || '') === memo && Number(one.total) === total),
      });
      await book.refresh();
      say(`${(order || answer).lpo_no} is ready to print.`);
      onSaved(order ? order.id : answer.po_id);
    } catch (error) {
      setIsOpen(!!error.isOpen);
      setWrong({ save: error.isOpen ? error.message : saveProblem(error) });
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} className="ui-dialog-wide" title={request ? `Make an order for ${request.req_no}` : 'Make an order'} onClose={close} onSubmit={save} footer={<><Button type="submit" variant="primary" busy={busy}>Save the order</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}>
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      {request && <Notice>This is what the store asks for, at the last price. Take out what another supplier brings. It then waits for an order of its own.</Notice>}
      <div className="ui-form">
        <Field as="select" label="Supplier" {...box('supplier')}>
          <option value="">Choose</option>
          {book.suppliers.filter((one) => one.is_active).map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
        </Field>
        <Field label="Day of the order" type="date" {...box('date')} />
        <Field label="What it is for" placeholder="Such as food for August" {...box('memo')} />
        <Field label="e-GP number, if it has one" placeholder="From the government’s buying system" maxLength={60} {...box('egp')} />
      </div>
      <Lines lines={lines} wrong={wrongLines} heads={book.heads} items={book.goods.items} isOptional onChange={(next) => { setLines(next); setIsChanged(true); setWrongLines({}); }} />
    </Dialog>
  );
}
