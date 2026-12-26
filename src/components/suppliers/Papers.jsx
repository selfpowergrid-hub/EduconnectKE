import { useState } from 'react';
import { count, dayOf, kes, longDate, money } from '../../lib/format';
import { printOrder, printPettyVoucher, printVoucher } from '../../lib/printBooks';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { BILL, ORDER } from '../../lib/useSuppliers';
import { useVoid } from '../../lib/useVoid';
import { isMore } from '../../modules/finance/amounts';
import { Badge, Button, Notice, Table, useToast } from '../../ui';
import Paper, { Facts } from '../common/Paper';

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
  const [items, setItems] = useState([]);
  const load = useLoad(bill.id, () => get(supabase.from('supplier_invoice_items').select('*').eq('invoice_id', bill.id).order('created_at')), setItems);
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
    <Paper
      open={open} className="ui-dialog-wide" title={bill.bill_no} load={load} loading="Loading the bill" problem={problem} onClose={onClose}
      actions={mayEdit && (
        <>
          {isDraft && <Button variant="primary" busy={busy} disabled={load.status !== 'ready'} onClick={post}>Put it in the books</Button>}
          {isMore(bill.open) && <Button variant="primary" onClick={() => onOpen('pay', { billId: bill.id })}>Pay this bill</Button>}
          {['draft', 'posted'].includes(bill.status) && <Button variant="quiet" disabled={busy} onClick={() => cancel({ title: `Void ${bill.bill_no}?`, action: 'Void the bill', body: isDraft ? 'It is not in the books yet. It stays in the list, marked void.' : `The school will not owe these ${kes(bill.total)} any more, and they no longer count as spending. The bill stays in the list, marked void.`, done: `${bill.bill_no} is void.`, send: (reason) => supabase.rpc('void_supplier_bill', { p_school_id: book.schoolId, p_bill_id: bill.id, p_reason: reason }) })}>Void the bill</Button>}
        </>
      )}
    >
      <p><strong className="fi-amount">KES {money(bill.total)}</strong> <Badge tone={state.tone}>{state.name}</Badge>{bill.status === 'part_paid' && <span className="ui-small">{kes(bill.open)} is still open</span>}</p>
      <Facts facts={[
        ['From', book.supplier(bill.supplier_id)?.name], ['Their number', bill.supplier_ref], ['Day of the bill', longDate(bill.bill_date)], ['To be paid by', longDate(bill.due_date || bill.bill_date)],
        ['What for', bill.memo], ['Order', order?.lpo_no], ['Void because', bill.status === 'void' && (bill.void_reason || 'No reason given')],
      ]} />
      <Table label="Lines of the bill" rows={items} columns={[
        { key: 'what', label: 'What', render: (row) => <>{row.description}<span className="ui-small">{book.head(row.gl_account_id)?.name}</span><span className="ui-small ui-phone-only">{manyOf(row)}</span></> },
        { key: 'price', label: 'How many', isWide: true, align: 'right', render: manyOf },
        { key: 'amount', label: 'Amount', align: 'right', render: (row) => money(row.amount) },
      ]} />
      {paid.length > 0 && (
        <Table label="Payments of this bill" rows={paid} columns={[
          { key: 'no', label: 'Paid with', render: (one) => <><button type="button" className="ui-link" onClick={() => onOpen('payment', { id: one.id })}>{one.voucher_no}</button><span className="ui-small">{longDate(one.paid_at)}</span></> },
          { key: 'gave', label: 'Amount', align: 'right', render: (one) => money(one.gave) },
        ]} />
      )}
      {['part_paid', 'paid'].includes(bill.status) && mayEdit && <p className="ui-small">To correct this bill, void the payment first.</p>}
    </Paper>
  );
}

export function PaymentView({ open, payment, book, school, mayEdit, onOpen, onClose }) {
  const [cancel, problem] = useCancel(book, onClose);
  const supplier = book.supplier(payment.supplier_id)?.name;
  const bank = book.bank(payment.bank_account_id)?.name;
  const bills = payment.supplier_payment_allocations.map((part) => ({ ...book.bill(part.invoice_id), amount: Number(part.amount) })).sort((a, b) => (a.bill_date < b.bill_date ? -1 : 1));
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
          { key: 'bill', label: 'Bill', render: (bill) => <><button type="button" className="ui-link" onClick={() => onOpen('bill', { id: bill.id })}>{bill.bill_no}</button><span className="ui-small">{longDate(bill.bill_date)}</span></> },
          { key: 'amount', label: 'Amount', align: 'right', render: (bill) => money(bill.amount) },
        ]} />
      )}
      {isMore(payment.ahead) && <p><strong>{kes(payment.ahead)}</strong> of it is paid ahead. The next bill of {supplier} uses it.</p>}
    </Paper>
  );
}

export function OrderView({ open, order, book, school, mayEdit, onOpen, onClose }) {
  const [cancel, problem] = useCancel(book, onClose);
  const [items, setItems] = useState([]);
  const load = useLoad(order.id, () => get(supabase.from('purchase_order_items').select('*').eq('po_id', order.id).order('created_at')), setItems);
  const supplier = book.supplier(order.supplier_id);
  const bill = book.billOf(order.id);
  const state = ORDER[order.status];
  return (
    <Paper
      open={open} className="ui-dialog-wide" title={order.lpo_no} load={load} loading="Loading the order" problem={problem} onClose={onClose} onPrint={() => printOrder({ school, order, supplier, items })}
      actions={mayEdit && order.status === 'open' && !bill && (
        <>
          {supplier?.is_active && <Button disabled={load.status !== 'ready'} onClick={() => onOpen('newBill', { order, items })}>The bill came</Button>}
          <Button variant="quiet" onClick={() => cancel({ title: `Cancel ${order.lpo_no}?`, action: 'Cancel the order', body: 'It stays in the list, marked cancelled. Tell the supplier too.', done: `${order.lpo_no} is cancelled.`, send: (reason) => supabase.rpc('cancel_purchase_order', { p_school_id: book.schoolId, p_po_id: order.id, p_reason: reason }) })}>Cancel the order</Button>
        </>
      )}
    >
      <p><strong className="fi-amount">KES {money(order.total)}</strong> <Badge tone={state.tone}>{state.name}</Badge></p>
      <Facts facts={[
        ['From', supplier?.name], ['Ordered on', longDate(order.order_date)], ['What for', order.memo], ['Cancelled because', order.status === 'cancelled' && order.cancel_reason],
        ['Bill', bill && <button type="button" className="ui-link" onClick={() => onOpen('bill', { id: bill.id })}>{bill.bill_no}{bill.status === 'draft' && ', still a draft'}</button>],
      ]} />
      <Table label="Lines of the order" rows={items} columns={[
        { key: 'what', label: 'What', render: (row) => <>{row.description}{row.gl_account_id && <span className="ui-small">{book.head(row.gl_account_id)?.name}</span>}<span className="ui-small ui-phone-only">{manyOf(row)}</span></> },
        { key: 'price', label: 'How many', isWide: true, align: 'right', render: manyOf },
        { key: 'amount', label: 'Amount', align: 'right', render: (row) => money(row.amount) },
      ]} />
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
