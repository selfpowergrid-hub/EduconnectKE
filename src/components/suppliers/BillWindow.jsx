import { useState } from 'react';
import { sendOnce } from '../../lib/feeWork';
import { dayAfter, dayOf, kes, longDate } from '../../lib/format';
import { besideGoods, isAllBilled, isEmptyLine, linesFrom, linesOf, newLine, readLines, totalOf } from '../../lib/purchases';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useUnsaved } from '../../lib/useUnsaved';
import { isMore, sum } from '../../modules/finance/amounts';
import { Button, Choice, Dialog, Field, Notice, useToast } from '../../ui';
import { GoodsChoice, GoodsNotice } from './BillGoods';
import Lines from './Lines';

// The window to record what a supplier bills. order and items: the order that it is for, with
// its lines. done: how much of each line is billed already. supplierId: who it is from, when that
// is known. In a school that uses Stores, the bill also says for which deliveries it is.
export default function BillWindow({ open, book, order, items, done, supplierId, onClose, onSaved }) {
  const say = useToast();
  const [form, setForm] = useState(() => ({ supplier: order?.supplier_id || supplierId || '', number: '', billDate: dayOf(), dueDate: '', memo: order ? [`For ${order.lpo_no}`, order.memo].filter(Boolean).join(': ') : '' }));
  const [chosen, setChosen] = useState(() => (order ? book.goods.waiting.filter((one) => one.order_id === order.id).map((one) => one.id) : []));
  const waiting = book.goods.waiting.filter((one) => one.supplier_id === form.supplier).sort((a, b) => (b.order_id === order?.id) - (a.order_id === order?.id));
  const goodsOf = (ids) => book.goods.waiting.filter((one) => ids.includes(one.id));
  const linesFor = (ids) => { const some = linesOf(items, { done, deliveries: goodsOf(ids).filter((one) => one.order_id === order.id), head: (item) => book.goods.item(item.store_item_id)?.head }); return some.length ? some : [newLine()]; };
  const [lines, setLines] = useState(() => (items?.length ? linesFor(chosen) : [newLine()]));
  const [isTyped, setIsTyped] = useState(false); // someone changed the lines
  const [last, setLast] = useState(null); // whether it is the last bill of the order: null as the lines say
  const [why, setWhy] = useState('');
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

  const isLast = !order || (last ?? isAllBilled(lines, items, done));
  const earlier = order ? sum(book.billsOf(order.id), (bill) => bill.total) : 0;
  const over = order ? earlier + totalOf(lines) - Number(order.total) : 0;
  const differences = book.goods.isOn ? besideGoods(lines, goodsOf(chosen), book.goods.items) : [];
  const mustWait = book.goods.isRule && differences.some((one) => one.isShort);
  // Another delivery is ticked: the lines follow, until someone has typed in them.
  const choose = (ids) => {
    setChosen(ids);
    setIsChanged(true);
    setWrongLines({});
    if (order ? !isTyped : lines.every(isEmptyLine) || !isTyped) {
      const next = order ? linesFor(ids) : linesFrom(goodsOf(ids), book.goods.items);
      setLines(next.length ? next : [newLine()]);
    }
  };

  const save = async (post) => {
    const found = {};
    if (!form.supplier) found.supplier = 'Choose the supplier.';
    if (!form.billDate || form.billDate > dayOf()) found.billDate = form.billDate ? 'This day is still to come.' : 'Choose the day of the bill.';
    if (form.dueDate && form.dueDate < form.billDate) found.dueDate = 'This is before the day of the bill.';
    if (isMore(over) && !why.trim()) found.why = 'Say why.';
    const { items: rows, wrong: inLines } = readLines(lines, { needsHead: true, items: book.goods.items });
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
          ...(order && { p_closes_order: isLast, p_over_reason: isMore(over) ? why.trim() : null }), ...(chosen.length && { p_delivery_ids: chosen }),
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
      footer={<><Button type="submit" variant="primary" busy={busy === 'post'} disabled={!!busy || mustWait}>Save in the books</Button><Button busy={busy === 'draft'} disabled={!!busy} onClick={() => save(false)}>Keep as a draft</Button><Button variant="quiet" disabled={!!busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <div className="ui-form">
        <Field as="select" label="Supplier" {...box('supplier')} disabled={!!order} onChange={(event) => { box('supplier').onChange(event); setChosen([]); if (!isTyped) setLines([newLine()]); }}>
          <option value="">Choose</option>
          {book.suppliers.filter((one) => one.is_active || one.id === form.supplier).map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
        </Field>
        <Field label="Number on their invoice, if any" {...box('number')} />
        <Field label="Day of the bill" type="date" max={dayOf()} {...box('billDate')} />
        <Field label={!form.dueDate && supplier && form.billDate ? `To be paid by. Empty: ${longDate(dayAfter(form.billDate, supplier.terms_days))}` : 'To be paid by'} type="date" min={form.billDate} {...box('dueDate')} />
        <div className="ui-form-wide"><Field label="What it is for" placeholder="Such as food for March" {...box('memo')} /></div>
      </div>
      {same && <Notice tone="warn">Their invoice {number} is recorded already: {same.bill_no} of {longDate(same.bill_date)}, {kes(same.total)}. Go on only if this is another one.</Notice>}
      {waiting.length > 0 && <><h3>Which deliveries it is for</h3><GoodsChoice deliveries={waiting} chosen={chosen} disabled={!!busy} onChange={choose} /></>}
      <Lines lines={lines} wrong={wrongLines} heads={book.heads} items={book.goods.items} onChange={(next) => { setLines(next); setIsTyped(true); setIsChanged(true); setWrongLines({}); }} />
      <GoodsNotice differences={differences} isRule={book.goods.isRule} hasNone={!chosen.length} />
      {order && <Choice type="checkbox" label={`This is the last bill for ${order.lpo_no}`} note="Leave it open when more will be billed on this order." checked={isLast} disabled={!!busy} onChange={(event) => { setLast(event.target.checked); setIsChanged(true); }} />}
      {isMore(over) && (
        <>
          <Notice tone="warn">{earlier ? `With the bills before it, ${kes(earlier)}, this` : 'This'} comes to {kes(over)} more than was ordered.</Notice>
          <Field label="Why it is more than the order" placeholder="Such as a new price, agreed with the head" maxLength={300} value={why} error={wrong.why} autoComplete="off" onChange={(event) => { setWhy(event.target.value); setIsChanged(true); setWrong({}); }} />
        </>
      )}
      {supplier && isMore(supplier.ahead) && <p><strong>{kes(supplier.ahead)}</strong> was paid ahead to {supplier.name}. It is used for this bill when it is in the books.</p>}
      <p className="ui-small">In the books, the bill counts as spending, and the school owes it. To correct it later, you make it void. A draft does not count yet.</p>
    </Dialog>
  );
}
