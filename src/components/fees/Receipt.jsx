import { useState } from 'react';
import { Printer } from 'lucide-react';
import { PAID_BY } from '../../lib/feeWork';
import { kes, longDate, money, nameOf } from '../../lib/format';
import { amountInWords, printReceipt } from '../../lib/printFees';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { answer, useLoad } from '../../lib/useLoad';
import { Badge, Button, Dialog, Notice, Table, useAsk, useToast, Waiting } from '../../ui';

// The window with a receipt. payment: one from the list, whose lines are asked for here.
// fresh: the receipt of a payment that was recorded just now. Here a payment is made void too.
export default function Receipt({ open, onClose, payment, fresh, book, school, mayEdit }) {
  const say = useToast();
  const ask = useAsk();
  const [receipt, setReceipt] = useState(fresh || null);
  const [blocked, setBlocked] = useState(false);
  const [problem, setProblem] = useState('');
  const load = useLoad(fresh ? null : payment.id, async () => {
    const [rows, goods] = await Promise.all([
      answer(supabase.from('fee_payment_allocations').select('amount, fee_invoice_items(description), fee_invoices(invoice_no)').eq('payment_id', payment.id)),
      payment.method === 'goods' ? answer(supabase.from('fee_payments').select('narration').eq('id', payment.id).maybeSingle()) : null, // what a family brought in place of money
    ]);
    return { rows, goods: goods?.narration || '' };
  }, ({ rows, goods }) => {
    const allocations = (rows || []).map((row) => ({ description: row.fee_invoice_items?.description || '—', invoice_no: row.fee_invoices?.invoice_no || '', amount: row.amount }));
    setReceipt({
      receiptNo: book.receiptNo(payment) || '(no receipt — recorded before receipting)', student: book.learner(payment.student_id), amount: Number(payment.amount), allocations,
      credit: Number(payment.amount) - allocations.reduce((sum, row) => sum + Number(row.amount), 0),
      method: payment.method, reference: payment.reference || '', payerName: payment.payer_name || '', paidAt: payment.paid_at, isVoid: payment.status === 'voided', goods,
    });
  });
  const isReady = !!receipt && book.load.status === 'ready'; // the balance has to include this payment
  const learner = receipt?.student;
  const balance = isReady && learner ? book.fees.balanceFor(learner) : null;
  const ahead = receipt?.coming ? receipt.prepayNext : receipt?.credit;
  const lines = receipt && [
    ...receipt.allocations.map((row, i) => ({ id: `paid ${i}`, name: row.description, note: row.invoice_no, amount: Number(row.amount) })),
    ...(receipt.coming || []).map((row, i) => ({ id: `coming ${i}`, name: row.description, note: `Term ${row.term}, not invoiced yet`, amount: row.amount })),
    ...(ahead > 0.005 ? [{ id: 'ahead', name: receipt.coming ? `Kept for ${book.year + 1}` : 'Kept for what comes next', amount: ahead }] : []),
  ];
  const print = () => setBlocked(!printReceipt({ school, receipt: { ...receipt, virtualAllocations: receipt.coming }, year: book.year, balance }));

  const recorded = payment || book.payments.find((one) => fresh && book.receiptNo(one) === fresh.receiptNo);
  const cancel = async () => {
    setProblem('');
    const reason = await ask({
      title: `Void the payment of ${kes(recorded.amount)}?`, action: 'Void the payment', danger: true, input: { label: 'Why', placeholder: 'Such as: typed for the wrong learner' },
      body: `${nameOf(learner) || 'The learner'} will owe this amount again. The receipt stays in the list, marked void.`,
    });
    if (!reason) return;
    try {
      await get(supabase.rpc('void_fee_payment', { p_payment_id: recorded.id, p_reason: reason }));
      await book.refresh(recorded.student_id);
      say('The payment is void.');
      onClose();
    } catch (error) {
      setProblem(saveProblem(error));
    }
  };
  return (
    <Dialog
      open={open} title={receipt?.receiptNo.startsWith('(') ? 'Payment without a receipt' : receipt?.receiptNo || 'Receipt'} onClose={onClose}
      footer={<><Button icon={Printer} variant="primary" disabled={!isReady} onClick={print}>Print</Button>{mayEdit && recorded && recorded.status !== 'voided' && <Button variant="quiet" onClick={cancel}>Void the payment</Button>}<Button onClick={onClose}>Close</Button></>}
    >
      {!receipt ? <Waiting label="Loading the receipt" failed={load.status === 'failed'} onRetry={load.reload}>The receipt did not load.</Waiting> : (
        <>
          {problem && <Notice tone="bad">{problem}</Notice>}
          {blocked && <Notice tone="bad">The browser did not open the receipt. Allow pop-up windows for this page, then press Print again.</Notice>}
          <p>
            <strong className="fe-amount">KES {money(receipt.amount)}</strong> {receipt.isVoid && <Badge tone="bad">Void</Badge>}
            <span className="ui-small">{amountInWords(receipt.amount)}</span>
          </p>
          <p className="ui-breaks">
            {learner ? <>From <strong>{nameOf(learner)}</strong>, {learner.adm_no}, on</> : 'Received on'} {longDate(receipt.paidAt)}, {receipt.method === 'goods' ? 'in goods' : `by ${PAID_BY[receipt.method] || receipt.method || 'cash'}`}{receipt.reference && ` (${receipt.reference})`}.
            {receipt.payerName && ` Paid by ${receipt.payerName}.`}{receipt.goods && ` They brought: ${receipt.goods}.`}
          </p>
          {lines.length > 0 && (
            <Table label="What it paid for" rows={lines} columns={[
              { key: 'name', label: 'Paid for', render: (row) => <>{row.name}{row.note && <span className="ui-small">{row.note}</span>}</> },
              { key: 'amount', label: 'Amount', align: 'right', render: (row) => money(row.amount) },
            ]} />
          )}
          {balance !== null && <p>{balance < -0.005 ? `Paid ahead for ${book.year}: ` : `Still owed for ${book.year}: `}<strong>KES {money(Math.abs(balance))}</strong></p>}
          {book.load.status === 'failed' && <Waiting failed onRetry={book.load.reload}>The balance did not load.</Waiting>}
        </>
      )}
    </Dialog>
  );
}
