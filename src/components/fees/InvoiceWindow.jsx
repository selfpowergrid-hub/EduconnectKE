import { useState } from 'react';
import { invoiceSums, STATUSES, statusOf } from '../../lib/feeWork';
import { kes, longDate, money, nameOf } from '../../lib/format';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { classOf } from '../../lib/useFeeList';
import { useLoad } from '../../lib/useLoad';
import { sum } from '../../modules/finance/amounts';
import { Badge, Button, Dialog, Notice, Table, useAsk, useToast, Waiting } from '../../ui';
import ChargeWindow from './ChargeWindow';
import DiscountWindow from './DiscountWindow';

// The window with one invoice: what is on it, and what can be done with it.
export default function InvoiceWindow({ open, invoice, book, mayEdit, onClose }) {
  const say = useToast();
  const ask = useAsk();
  const learner = book.learner(invoice.student_id);
  const [items, setItems] = useState([]);
  const load = useLoad(`${invoice.id} ${invoice.total}`, () => get(supabase.from('fee_invoice_items').select('*').eq('invoice_id', invoice.id).order('created_at', { ascending: true })), setItems);
  const [doing, setDoing] = useState({ turn: 0 }); // what: 'charge' or 'discount'
  const start = (what) => setDoing((was) => ({ turn: was.turn + 1, what }));
  const stop = () => setDoing((was) => ({ ...was, what: null }));
  const [problem, setProblem] = useState('');
  const sums = invoiceSums(book.facts.lines)(invoice.id);
  const isCancelled = invoice.status === 'cancelled';
  const { name, tone } = STATUSES[statusOf(invoice, sums)];

  const cancel = async () => {
    setProblem('');
    // A discount was given on this invoice, so it cannot go to another one. Money can.
    const discount = sum(book.facts.adjustments.filter((one) => one.invoice_id === invoice.id && one.status === 'active'), (one) => Number(one.amount));
    if (discount > 0.005) { setProblem(`${kes(discount)} is taken off on this invoice. Void that discount first, in Discounts and bursaries. Then you can cancel the invoice.`); return; }
    const stays = sums.paid > 0.005 && ` The ${kes(sums.paid)} that is settled on it stays with the learner: it goes to their other invoices, or waits for the next one. Receipts stay as they are.`;
    const reason = await ask({ title: `Cancel ${invoice.invoice_no}?`, action: 'Cancel the invoice', danger: true, input: { label: 'Why' }, body: `It stays in the list, marked as cancelled. You can make a new one for this term afterwards.${stays || ''}` });
    if (!reason) return;
    try {
      await get(supabase.rpc('cancel_fee_invoice', { p_invoice_id: invoice.id, p_reason: reason }));
      await book.refresh(invoice.student_id);
      say(`${invoice.invoice_no} is cancelled.`);
      onClose();
    } catch (error) {
      setProblem(saveProblem(error));
    }
  };

  return (
    <>
      <Dialog
        open={open} title={invoice.invoice_no} onClose={onClose}
        footer={(
          <>
            {mayEdit && !isCancelled && <><Button disabled={sums.open <= 0.005} onClick={() => start('discount')}>Give a discount</Button><Button onClick={() => start('charge')}>Add a charge</Button><Button variant="quiet" onClick={cancel}>Cancel the invoice</Button></>}
            <Button onClick={onClose}>Close</Button>
          </>
        )}
      >
        {problem && <Notice tone="bad">{problem}</Notice>}
        <div>
          <p><strong>{nameOf(learner) || 'No longer on the register'}</strong> <Badge tone={tone}>{name}</Badge></p>
          <p className="ui-lead">{learner && `${learner.adm_no}, ${classOf(learner, book)}. `}Term {invoice.term} of {invoice.year}, made on {longDate(invoice.issue_date)}{invoice.due_date && `, to be paid by ${longDate(invoice.due_date)}`}.</p>
        </div>
        {isCancelled && <Notice tone="warn">Cancelled{invoice.cancelled_at && ` on ${longDate(invoice.cancelled_at)}`}. {invoice.cancel_reason || 'No reason was written down.'}</Notice>}
        {load.status !== 'ready' ? <Waiting label="Loading the invoice" failed={load.status === 'failed'} onRetry={load.reload}>What is on this invoice did not load.</Waiting> : (
          <Table label="What is on it" rows={items} columns={[{ key: 'description', label: 'For', render: (row) => <>{row.description}{row.is_custom && <span className="ui-small">Added by hand</span>}</> }, { key: 'amount', label: 'Amount', align: 'right', render: (row) => money(row.amount) }]} total={{ description: 'Total', amount: invoice.total }} />
        )}
        {!isCancelled && <p>{sums.cash > 0.005 && `${kes(sums.cash)} is paid. `}{sums.off > 0.005 && `${kes(sums.off)} is taken off. `}<strong>{kes(sums.open)}</strong> is still open.</p>}
      </Dialog>
      {doing.turn > 0 && <ChargeWindow key={`charge ${doing.turn}`} open={doing.what === 'charge'} {...{ invoice, book }} onClose={stop} />}
      {doing.turn > 0 && <DiscountWindow key={`discount ${doing.turn}`} open={doing.what === 'discount'} {...{ invoice, book }} onClose={stop} />}
    </>
  );
}
