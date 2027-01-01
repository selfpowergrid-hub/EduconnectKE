import { useState } from 'react';
import { goodsInWords } from '../../lib/deliveries';
import { count, dayOf, kes, longDate, money } from '../../lib/format';
import { printOrder, printPettyVoucher, printVoucher } from '../../lib/printBooks';
import { get, saveProblem } from '../../lib/saving';
import { figure } from '../../lib/stores';
import { supabase } from '../../lib/supabase';
import { answer, useLoad } from '../../lib/useLoad';
import { BILL, GOODS, ORDER } from '../../lib/useSuppliers';
import { useVoid } from '../../lib/useVoid';
import { isMore } from '../../modules/finance/amounts';
import { Badge, Button, Notice, Table, useAsk, useToast } from '../../ui';
import Paper, { Facts } from '../common/Paper';
import { BillGoodsWindow } from './BillGoods';

// The windows with what was recorded for suppliers. In each of them it can be made void.
// onOpen(what, values) opens another window.

const manyOf = (row) => `${Number(row.quantity).toLocaleString('en-KE')} at ${money(row.unit_cost)}`;

// Asks for the reason, makes it void, and gets the lists again.
function useCancel(book, onClose) {
  const say = useToast();
  const voidIt = useVoid();
  const [problem, setProblem] = useState('');
  const cancel = async ({ done, ...question }) => {
    setProblem('');
    const { isDone, problem: why } = await voidIt(question);
    if (isDone || why) await book.refresh(); // it may be void already
    if (why) setProblem(why);
    if (isDone) { say(done); onClose(); }
  };
  return [cancel, problem, setProblem];
}

export function SupplierView({ open, supplier: one, book, mayEdit, onOpen, onClose }) {
  const bills = book.bills.filter((bill) => bill.supplier_id === one.id && isMore(bill.open)).reverse();
  const today = dayOf();
  return (
    <Paper
      open={open} title={one.name} onClose={onClose}
      actions={mayEdit && <>{(isMore(one.owed) || one.is_active) && <Button variant="primary" onClick={() => onOpen('pay', { supplierId: one.id })}>Pay</Button>}{one.is_active && <Button onClick={() => onOpen('newBill', { supplierId: one.id })}>Record a bill</Button>}<Button onClick={() => onOpen('edit', { id: one.id })}>Change</Button></>}
    >
      {!one.is_active && <Notice tone="warn">You no longer use this supplier.</Notice>}
      <p>{isMore(one.owed) ? <>You owe <strong>{kes(one.owed)}</strong>.</> : 'All their bills are paid.'}{isMore(one.ahead) && <> <strong>{kes(one.ahead)}</strong> was paid ahead, for their next bill.</>}</p>
      <Facts facts={[
        ['Sells', one.category], ['Phone', one.phone], ['Email', one.email], ['KRA PIN', one.kra_pin], ['Days to pay', count(one.terms_days, 'day')],
        ['Bank', [one.bank_name, one.bank_account_no].filter(Boolean).join(', ')], ['M-PESA', one.mpesa_no], ['Notes', one.notes],
      ]} />
      {bills.length > 0 && (
        <Table label="Bills that are open" most={8} rows={bills} columns={[
          { key: 'bill', label: 'Bill', render: (bill) => <><button type="button" className="ui-link" onClick={() => onOpen('bill', { id: bill.id })}>{bill.bill_no}</button><span className="ui-small">To be paid by {longDate(bill.due_date || bill.bill_date)}</span></> },
          { key: 'open', label: 'Open', align: 'right', render: (bill) => <>{money(bill.open)}{bill.due_date < today && <span className="fi-under"><Badge tone="bad">Overdue</Badge></span>}</> },
        ]} />
      )}
    </Paper>
  );
}

export function BillView({ open, bill, book, mayEdit, onOpen, onClose }) {
  const say = useToast();
  const [cancel, problem, setProblem] = useCancel(book, onClose);
  const [busy, setBusy] = useState(false);
  const [{ items, deliveries }, setFound] = useState({ items: [], deliveries: [] });
  const [isChoosing, setIsChoosing] = useState(false);
  const { goods } = book;
  const load = useLoad(bill.id, async () => {
    const [lines, came] = await Promise.all([
      get(supabase.from('supplier_invoice_items').select('*').eq('invoice_id', bill.id).order('seq')),
      goods.isOn ? answer(supabase.rpc('get_goods_of', { p_school_id: book.schoolId, p_bill_id: bill.id })) : null,
    ]);
    return { items: lines, deliveries: came?.deliveries || [] };
  }, setFound);
  const mayChoose = mayEdit && goods.isOn && bill.status !== 'void' && (deliveries.length > 0 || goods.waiting.some((one) => one.supplier_id === bill.supplier_id));
  const mustWait = goods.isRule && goods.isMissing(bill.id);
  const paid = bill.supplier_payment_allocations.map((part) => ({ ...book.payments.find((one) => one.id === part.payment_id), gave: Number(part.amount) }));
  const state = BILL[bill.status];
  const order = bill.purchase_order_id && book.order(bill.purchase_order_id);
  const post = async () => {
    setBusy(true);
    setProblem('');
    try {
      await get(supabase.rpc('post_supplier_bill', { p_school_id: book.schoolId, p_bill_id: bill.id }));
      say(`${bill.bill_no} is in the books.`);
    } catch (error) {
      setProblem(saveProblem(error));
    }
    await book.refresh();
    setBusy(false);
  };
  const isDraft = bill.status === 'draft';
  return (
    <>
    <Paper
      open={open} className="ui-dialog-wide" title={bill.bill_no} load={load} loading="Loading the bill" problem={problem} onClose={onClose}
      actions={mayEdit && (
        <>
          {isDraft && <Button variant="primary" busy={busy} disabled={load.status !== 'ready' || mustWait} onClick={post}>Put it in the books</Button>}
          {isMore(bill.open) && <Button variant="primary" onClick={() => onOpen('pay', { billId: bill.id })}>Pay this bill</Button>}
          {mayChoose && <Button disabled={load.status !== 'ready'} onClick={() => setIsChoosing(true)}>{deliveries.length ? 'Change the deliveries' : 'Say for which delivery'}</Button>}
          {['draft', 'posted'].includes(bill.status) && <Button variant="quiet" disabled={busy} onClick={() => cancel({ title: `Void ${bill.bill_no}?`, action: 'Void the bill', body: isDraft ? 'It is not in the books yet. It stays in the list, marked void.' : `The school will not owe these ${kes(bill.total)} any more, and they no longer count as spending. The bill stays in the list, marked void.`, done: `${bill.bill_no} is void.`, send: (reason) => supabase.rpc('void_supplier_bill', { p_school_id: book.schoolId, p_bill_id: bill.id, p_reason: reason }) })}>Void the bill</Button>}
        </>
      )}
    >
      <p><strong className="fi-amount">KES {money(bill.total)}</strong> <Badge tone={state.tone}>{state.name}</Badge>{bill.status === 'part_paid' && <span className="ui-small">{kes(bill.open)} is still open</span>} {bill.status !== 'void' && goods.ofBill(bill.id)?.goods && <Badge tone={GOODS[goods.ofBill(bill.id).goods].tone}>{GOODS[goods.ofBill(bill.id).goods].name}</Badge>}</p>
      {mustWait && isDraft && <Notice tone="warn">The store has not accepted all of these goods yet. In this school, a bill waits as a draft until then.</Notice>}
      <Facts facts={[
        ['From', book.supplier(bill.supplier_id)?.name], ['Their number', bill.supplier_ref], ['Day of the bill', longDate(bill.bill_date)], ['To be paid by', longDate(bill.due_date || bill.bill_date)],
        ['What for', bill.memo], ['Order', order && <button type="button" className="ui-link" onClick={() => onOpen('order', { id: order.id })}>{order.lpo_no}</button>], ['Is more than the order because', bill.over_reason], ['Void because', bill.status === 'void' && (bill.void_reason || 'No reason given')],
      ]} />
      <Table label="Lines of the bill" rows={items} columns={[
        { key: 'what', label: 'What', render: (row) => <>{row.description}<span className="ui-small">{book.head(row.gl_account_id)?.name}</span><span className="ui-small ui-phone-only">{manyOf(row)}</span></> },
        { key: 'price', label: 'How many', isWide: true, align: 'right', render: manyOf },
        { key: 'amount', label: 'Amount', align: 'right', render: (row) => money(row.amount) },
      ]} />
      <Deliveries rows={deliveries} />
      {paid.length > 0 && (
        <Table label="Payments of this bill" rows={paid} columns={[
          { key: 'no', label: 'Paid with', render: (one) => <><button type="button" className="ui-link" onClick={() => onOpen('payment', { id: one.id })}>{one.voucher_no}</button><span className="ui-small">{longDate(one.paid_at)}</span></> },
          { key: 'gave', label: 'Amount', align: 'right', render: (one) => money(one.gave) },
        ]} />
      )}
      {['part_paid', 'paid'].includes(bill.status) && mayEdit && <p className="ui-small">To correct this bill, void the payment first.</p>}
    </Paper>
    {isChoosing && <BillGoodsWindow bill={bill} book={book} own={deliveries} onClose={() => setIsChoosing(false)} onSaved={() => Promise.all([book.refresh(), load.reload()])} />}
    </>
  );
}

export function PaymentView({ open, payment, book, school, mayEdit, onOpen, onClose }) {
  const [cancel, problem] = useCancel(book, onClose);
  const supplier = book.supplier(payment.supplier_id)?.name;
  const bank = book.bank(payment.bank_account_id)?.name;
  const bills = payment.supplier_payment_allocations.map((part) => ({ ...book.bill(part.invoice_id), amount: Number(part.amount), order_no: book.order(book.bill(part.invoice_id)?.purchase_order_id)?.lpo_no, notes: book.goods.ofBill(part.invoice_id)?.notes || [] })).sort((a, b) => (a.bill_date < b.bill_date ? -1 : 1));
  const isVoid = payment.status === 'voided';
  return (
    <Paper
      open={open} title={payment.voucher_no} load={book.load} loading="Loading the payment" problem={problem} onClose={onClose} onPrint={() => printVoucher({ school, payment, supplier, bank, bills, ahead: payment.ahead })}
      actions={mayEdit && !isVoid && <Button variant="quiet" onClick={() => cancel({ title: `Void ${payment.voucher_no}?`, action: 'Void the payment', body: `The ${kes(payment.amount)} go back to ${bank}, and the bills that were paid with it are open again. The voucher stays in the list, marked void.`, done: `${payment.voucher_no} is void.`, send: (reason) => supabase.rpc('void_supplier_payment', { p_school_id: book.schoolId, p_payment_id: payment.id, p_reason: reason }) })}>Void the payment</Button>}
    >
      <p><strong className="fi-amount">KES {money(payment.amount)}</strong> {isVoid && <Badge tone="bad">Void</Badge>}</p>
      <Facts facts={[['Paid to', supplier], ['Paid on', longDate(payment.paid_at)], ['Paid from', bank], ['Reference', payment.reference], ['Note', payment.memo], ['Void because', isVoid && payment.void_reason]]} />
      {bills.length > 0 && (
        <Table label="Bills that it paid" rows={bills} columns={[
          { key: 'bill', label: 'Bill', render: (bill) => <><button type="button" className="ui-link" onClick={() => onOpen('bill', { id: bill.id })}>{bill.bill_no}</button><span className="ui-small">{[longDate(bill.bill_date), bill.order_no, ...bill.notes].filter(Boolean).join(', ')}</span></> },
          { key: 'amount', label: 'Amount', align: 'right', render: (bill) => money(bill.amount) },
        ]} />
      )}
      {isMore(payment.ahead) && <p><strong>{kes(payment.ahead)}</strong> of it is paid ahead. The next bill of {supplier} uses it.</p>}
    </Paper>
  );
}

// What came for an order or a bill.
const Deliveries = ({ rows, isBill }) => rows.length > 0 && (
  <Table label="Deliveries" rows={rows} columns={[
    { key: 'no', label: 'Goods received', render: (one) => <>{one.grn_no}<span className="ui-small">{goodsInWords(one)}</span>{one.lines.some((line) => line.rejected > 0) && <span className="ui-small">Rejected: {one.lines.filter((line) => line.rejected > 0).map((line) => `${line.name}, ${line.reason}`).join('. ')}</span>}</> },
    ...(isBill ? [{ key: 'bill', label: 'Bill', align: 'right', render: isBill }] : []),
  ]} />
);

export function OrderView({ open, order, book, school, mayEdit, onOpen, onClose }) {
  const say = useToast();
  const ask = useAsk();
  const [cancel, problem, setProblem] = useCancel(book, onClose);
  const [{ items, done, deliveries }, setFound] = useState({ items: [], done: {}, deliveries: [] });
  const load = useLoad(order.id, async () => {
    const [lines, came] = await Promise.all([
      get(supabase.from('purchase_order_items').select('*, store_request_lines(store_requests(id, req_no))').eq('po_id', order.id).order('seq')),
      answer(supabase.rpc('get_goods_of', { p_school_id: book.schoolId, p_order_id: order.id })),
    ]);
    return { items: lines, done: Object.fromEntries((came?.lines || []).map((line) => [line.order_item_id, line])), deliveries: came?.deliveries || [] };
  }, setFound);
  const supplier = book.supplier(order.supplier_id);
  const asked = [...new Map(items.map((row) => row.store_request_lines?.store_requests).filter(Boolean).map((one) => [one.id, one])).values()];
  const bills = book.billsOf(order.id);
  const last = bills.find((bill) => bill.closes_order !== false);
  const isOpen = order.status === 'open';
  const hasGoods = book.goods.isOn && order.status !== 'cancelled' && (deliveries.length > 0 || isOpen);
  const isParts = bills.length > 1 || (bills.length > 0 && !last);
  const change = async (question, query, words) => {
    if (question && !await ask(question)) return;
    setProblem('');
    try {
      await get(query);
      say(words);
    } catch (error) {
      setProblem(saveProblem(error));
    }
    await Promise.all([book.refresh(), load.reload()]);
  };
  const close = (isClosed) => supabase.rpc('close_purchase_order', { p_school_id: book.schoolId, p_po_id: order.id, p_is_closed: isClosed });
  const setNumber = async () => {
    const number = await ask({ title: `The number of ${order.lpo_no} in e-GP`, action: 'Save', body: 'When the order was made in the government’s own buying system too, type its number there. It is printed on the order.', input: { label: 'e-GP number', maxLength: 60 } });
    if (number) await change(null, supabase.rpc('save_order_egp_no', { p_school_id: book.schoolId, p_po_id: order.id, p_egp_no: number }), 'The number is saved.');
  };
  const state = ORDER[order.status];
  return (
    <Paper
      open={open} className="ui-dialog-wide" title={order.lpo_no} load={load} loading="Loading the order" problem={problem} onClose={onClose} onPrint={() => printOrder({ school, order, supplier, items })}
      actions={mayEdit && order.status !== 'cancelled' && (
        <>
          {isOpen && !last && supplier?.is_active && <Button disabled={load.status !== 'ready'} onClick={() => onOpen('newBill', { order, items, done })}>{bills.length ? 'Another bill came' : 'The bill came'}</Button>}
          {isOpen && !last && bills.length > 0 && <Button disabled={load.status !== 'ready'} onClick={() => change({ title: `Close ${order.lpo_no}?`, action: 'Close the order', body: 'Do this when nothing more will come, and no other bill. You can open it again.' }, close(true), `${order.lpo_no} is closed.`)}>Nothing more will come</Button>}
          {last && <Button variant="quiet" disabled={load.status !== 'ready'} onClick={() => change({ title: `Open ${order.lpo_no} again?`, action: 'Open it again', body: `${last.bill_no} is then not the last bill of this order, and another one can be recorded.` }, close(false), `${order.lpo_no} is open again.`)}>Another bill will come</Button>}
          <Button variant="quiet" disabled={load.status !== 'ready'} onClick={setNumber}>{order.egp_no ? 'Change the e-GP number' : 'e-GP number'}</Button>
          {isOpen && !bills.length && !deliveries.length && <Button variant="quiet" onClick={() => cancel({ title: `Cancel ${order.lpo_no}?`, action: 'Cancel the order', body: 'It stays in the list, marked cancelled. Tell the supplier too.', done: `${order.lpo_no} is cancelled.`, send: (reason) => supabase.rpc('cancel_purchase_order', { p_school_id: book.schoolId, p_po_id: order.id, p_reason: reason }) })}>Cancel the order</Button>}
        </>
      )}
    >
      <p><strong className="fi-amount">KES {money(order.total)}</strong> <Badge tone={state.tone}>{state.name}</Badge></p>
      <Facts facts={[
        ['From', supplier?.name], ['Ordered on', longDate(order.order_date)], ['What for', order.memo], ['Cancelled because', order.status === 'cancelled' && order.cancel_reason],
        ['e-GP number', order.egp_no], ['Asked for by the store', asked.length > 0 && asked.map((one) => <span key={one.id} className="fi-each"><button type="button" className="ui-link" onClick={() => onOpen('request', { id: one.id })}>{one.req_no}</button></span>)],
        [bills.length > 1 ? 'Bills' : 'Bill', bills.length > 0 && bills.map((bill) => <span key={bill.id} className="fi-each"><button type="button" className="ui-link" onClick={() => onOpen('bill', { id: bill.id })}>{bill.bill_no}</button>{bill.status === 'draft' && ', still a draft'}</span>)],
      ]} />
      <Table label="Lines of the order" rows={items} columns={[
        { key: 'what', label: 'What', render: (row) => <>{row.description}{row.gl_account_id && <span className="ui-small">{book.head(row.gl_account_id)?.name}</span>}<span className="ui-small ui-phone-only">{manyOf(row)}</span></> },
        { key: 'price', label: 'How many', isWide: true, align: 'right', render: manyOf },
        ...(hasGoods ? [{ key: 'came', label: 'Accepted', align: 'right', render: (row) => <>{figure(done[row.id]?.accepted || 0)} of {figure(row.quantity)}{done[row.id]?.rejected > 0 && <span className="ui-small">{figure(done[row.id].rejected)} rejected</span>}</> }] : []),
        ...(isParts ? [{ key: 'billed', label: 'Billed', isWide: true, align: 'right', render: (row) => figure(done[row.id]?.billed || 0) }] : []),
        { key: 'amount', label: 'Amount', align: 'right', render: (row) => money(row.amount) },
      ]} />
      {book.goods.isOn && <Deliveries rows={deliveries} isBill={(one) => { const bill = one.bill_id && book.bill(one.bill_id); return bill ? <button type="button" className="ui-link" onClick={() => onOpen('bill', { id: bill.id })}>{bill.bill_no}</button> : 'none yet'; }} />}
    </Paper>
  );
}

export function PettyView({ open, voucher, book, school, mayEdit, onClose }) {
  const [cancel, problem] = useCancel(book, onClose);
  const [head, bank] = [book.head(voucher.gl_account_id), book.bank(voucher.bank_account_id)?.name];
  const isVoid = voucher.status === 'voided';
  return (
    <Paper
      open={open} title={voucher.voucher_no} problem={problem} onClose={onClose} onPrint={() => printPettyVoucher({ school, voucher, head, bank })}
      actions={mayEdit && !isVoid && <Button variant="quiet" onClick={() => cancel({ title: `Void ${voucher.voucher_no}?`, action: 'Void the voucher', body: `The ${kes(voucher.amount)} go back to ${bank}, and no longer count as spending. The voucher stays in the list, marked void.`, done: `${voucher.voucher_no} is void.`, send: (reason) => supabase.rpc('void_expense_voucher', { p_school_id: book.schoolId, p_voucher_id: voucher.id, p_reason: reason }) })}>Void the voucher</Button>}
    >
      <p><strong className="fi-amount">KES {money(voucher.amount)}</strong> {isVoid && <Badge tone="bad">Void</Badge>}</p>
      <Facts facts={[['Paid to', voucher.payee], ['What for', voucher.description], ['Paid on', longDate(voucher.expense_date)], ['Booked on', head && `${head.code} ${head.name}`], ['Paid from', bank], ['Void because', isVoid && voucher.void_reason]]} />
    </Paper>
  );
}
