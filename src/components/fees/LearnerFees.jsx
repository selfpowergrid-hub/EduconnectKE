import { useState } from 'react';
import { FileText, Plus, ReceiptText, SlidersHorizontal } from 'lucide-react';
import { categoryOf, PAID_BY, termsInWords } from '../../lib/feeWork';
import { isBoarder } from '../../lib/feeBalance';
import { kes, longDate, money, nameOf } from '../../lib/format';
import { printStatement } from '../../lib/printFees';
import { supabase } from '../../lib/supabase';
import { classOf } from '../../lib/useFeeList';
import { answer } from '../../lib/useLoad';
import { PageLink } from '../../shell/Menus';
import { Badge, Button, Dialog, Notice, Section, Table } from '../../ui';
import YearTable from './YearTable';

// The window with the fees of one learner: how the balance is made up, and what can be done.
//   page   the page of a learner, and link: what a link to it needs, to come back to this list
export default function LearnerFees({ open, learner, book, school, page, link, mayEdit, onPay, onChange, onReceipt, onClose }) {
  const { facts, fees, year } = book;
  const breakdown = fees.breakdownFor(learner);
  const category = categoryOf(learner, facts, isBoarder(learner));
  const payments = book.payments.filter((one) => one.student_id === learner.id);
  const [state, setState] = useState(''); // 'busy', or what went wrong with the statement
  const balance = breakdown.year.balance;

  const print = async () => {
    setState('busy');
    try {
      const info = await answer(supabase.from('school_information').select('logo_url, motto, principal_name, website').eq('school_id', school.id).maybeSingle()) || {}; // a school need not have filled these in
      const isThere = printStatement({
        school, info, learner, stream: book.streamOf(learner), category: category.name, year, breakdown, invoices: facts.invoices, payments, adjustments: facts.adjustments, bursaries: facts.bursaries, receiptNo: book.receiptNo,
      });
      setState(isThere ? '' : 'The browser did not open the statement. Allow pop-up windows for this page, then press Statement again.');
    } catch (error) {
      console.error('The statement did not load:', error);
      setState('The statement did not load. Check your internet connection, then try again.');
    }
  };

  const columns = [
    { key: 'description', label: 'Votehead', render: (row) => <>{row.description}{row.concession > 0.005 && <span className="ui-small">{money(row.concession)} taken off</span>}</> },
    { key: 'owed', label: 'Billed', align: 'right', render: (row) => money(row.owed) },
    { key: 'paid', label: 'Paid', align: 'right', render: (row) => money(row.paid) },
    { key: 'balance', label: 'Still owed', align: 'right', render: (row) => money(row.balance) },
  ];
  return (
    <Dialog
      open={open} className="ui-dialog-wide" title={nameOf(learner)} onClose={onClose}
      footer={(
        <>
          {mayEdit && <Button icon={Plus} variant="primary" onClick={onPay}>Record a payment</Button>}
          <Button icon={FileText} busy={state === 'busy'} disabled={book.load.status !== 'ready'} onClick={print}>Statement</Button>
          {mayEdit && <Button icon={SlidersHorizontal} onClick={onChange}>Change the fees</Button>}
          <Button onClick={onClose}>Close</Button>
        </>
      )}
    >
      {state && state !== 'busy' && <Notice tone="bad">{state}</Notice>}
      <div>
        <p>{balance < -0.005 ? <>Paid ahead for {year}: <strong className="fe-amount">{kes(-balance)}</strong></> : balance > 0.005 ? <>Still owes for {year}: <strong className="fe-amount">{kes(balance)}</strong></> : <strong className="fe-amount">Cleared for {year}</strong>}</p>
        <p className="ui-lead">{learner.adm_no}, {classOf(learner, book)}, {category.name}{category.terms && ` for ${termsInWords(category.terms)}`}. <PageLink page={page} open={{ learner: learner.id }} {...link}>Open their page</PageLink></p>
      </div>
      <YearTable year={year} term={book.term} breakdown={breakdown} />
      {[1, 2, 3].filter((n) => breakdown.terms[n].rows.length).map((n) => {
        const term = breakdown.terms[n];
        return (
          <Section key={n} level={3} title={`Term ${n}`} description={term.isReal ? 'Invoiced' : 'Not invoiced yet. This comes from the fee structure.'}>
            <Table label={`Term ${n}`} columns={columns} rows={term.rows} rowKey={(row) => row.vhId} total={{ description: `Term ${n}`, owed: term.owed, paid: term.paid, concession: term.concession, balance: term.balance }} />
          </Section>
        );
      })}
      <Section level={3} title="Payments">
        {!payments.length ? <p className="ui-lead">No payment in {year} yet.</p> : (
          <Table label="Payments" rows={payments} most={6} columns={[
            { key: 'paid_at', label: 'Paid on', render: (one) => <>{longDate(one.paid_at)}<span className="ui-small ui-breaks">{PAID_BY[one.method] || one.method}{one.reference && `, ${one.reference}`}</span></> },
            { key: 'amount', label: 'Amount', align: 'right', render: (one) => <>{money(one.amount)}{one.status === 'voided' && <> <Badge tone="bad">Void</Badge></>}</> },
            { key: 'receipt', label: <span className="sr-only">Receipt</span>, align: 'right', render: (one) => <Button small variant="quiet" icon={ReceiptText} aria-label={`Receipt ${book.receiptNo(one) || ''}`} onClick={() => onReceipt(one)}>Receipt</Button> },
          ]} />
        )}
      </Section>
    </Dialog>
  );
}
