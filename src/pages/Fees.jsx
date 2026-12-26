import { useState } from 'react';
import { useNavigate } from 'react-router';
import Balances from '../components/fees/Balances';
import Categories from '../components/fees/Categories';
import Discounts from '../components/fees/Discounts';
import Invoices from '../components/fees/Invoices';
import LearnerFees from '../components/fees/LearnerFees';
import OpeningBalances from '../components/fees/OpeningBalances';
import OwnCharges from '../components/fees/OwnCharges';
import OwnFees from '../components/fees/OwnFees';
import Payments from '../components/fees/Payments';
import PaymentWindow from '../components/fees/PaymentWindow';
import Receipt from '../components/fees/Receipt';
import '../components/fees/fees.css';
import { useFeeList } from '../lib/useFeeList';
import { useFees } from '../lib/useFees';
import { useWanted } from '../lib/useWanted';
import { addressOf } from '../modules';
import { Notice, Waiting } from '../ui';

// Seven pages of Finance, under one roof: what is loaded for one of them is there for the
// others too, and so are the windows of a learner, a payment and a receipt.
// initialTab: which of them, from src/modules/finance.
const PAGES = { balances: Balances, invoices: Invoices, transactions: Payments, concessions: Discounts, student_charges: OwnCharges, categories: Categories, student_balances: OpeningBalances };

export default function Fees({ school, access, initialTab }) {
  const book = useFees(school.id);
  const { load, year } = book;
  const list = useFeeList({ school, students: book.students, streams: book.streams });
  const mayEdit = access.can('finance.edit');
  const [missing, setMissing] = useState(''); // what the address asks for, and is not there

  // The windows. They can lie over each other: a payment is recorded from the window of a
  // learner, and its receipt comes after it. what: 'learner', 'pay', 'receipt' or 'own'.
  const [windows, setWindows] = useState({ turn: 0 });
  const show = (what, values) => setWindows((was) => ({ ...was, turn: was.turn + 1, [what]: { ...values, turn: was.turn + 1, isOpen: true } }));
  const hide = (what) => setWindows((was) => ({ ...was, [what]: { ...was[what], isOpen: false } }));
  const { learner: viewed, pay, receipt, own } = windows;

  // What the address asks for: the fees of one learner, or with pay a payment for them; one
  // receipt, in the year it was paid; or a class, as when someone comes back to this list.
  const [wanted, opened] = useWanted('learner', 'receipt', 'class', 'level');
  const wantedYear = Number(wanted?.year) || year;
  if (wanted && wantedYear !== year) {
    book.setYear(wantedYear);
  } else if (wanted && load.status === 'ready') {
    opened();
    if (wanted.class || wanted.level) list.open(wanted);
    const learner = book.learner(wanted.learner);
    const payment = book.payments.find((one) => one.id === wanted.receipt);
    setMissing(wanted.learner && !learner ? 'That learner is not on the register, or you may not see them.' : wanted.receipt && !payment ? `That receipt is not among the payments of ${year}.` : '');
    if (learner) show(wanted.pay && mayEdit ? 'pay' : 'learner', { id: learner.id });
    if (payment) show('receipt', { payment });
  }

  // The address that shows this list again, with the learner whose window is open.
  const navigate = useNavigate();
  const thisList = addressOf(access.find('fees'), { ...list.address, year, learner: viewed?.isOpen ? viewed.id : null });
  const link = { state: { list: thisList }, onClick: () => navigate(thisList, { replace: true }) };

  const Page = PAGES[initialTab] || Balances;
  const of = (window) => window && book.learner(window.id);
  return (
    <div className="ui ui-page" data-department="finance">
      {missing && <Notice tone="warn">{missing}</Notice>}
      {load.status !== 'ready' ? <Waiting label="Loading the fees" rows={8} failed={load.status === 'failed'} onRetry={load.reload}>The fees did not load.</Waiting> : (
        <Page
          key={initialTab} {...{ school, book, list, mayEdit }} onOpen={(learner) => show('learner', { id: learner.id })} onPay={(learner) => show('pay', { id: learner.id })}
          onReceipt={(payment) => show('receipt', { payment })} onChange={(learner) => show('own', { id: learner.id })}
        />
      )}
      {of(viewed) && (
        <LearnerFees
          key={`learner ${viewed.turn}`} open={viewed.isOpen} learner={of(viewed)} {...{ book, school, mayEdit, link }} page={access.find('learner')} onClose={() => hide('learner')}
          onPay={() => show('pay', { id: viewed.id })} onChange={() => show('own', { id: viewed.id })} onReceipt={(payment) => show('receipt', { payment })}
        />
      )}
      {of(pay) && <PaymentWindow key={`pay ${pay.turn}`} open={pay.isOpen} learner={of(pay)} book={book} onClose={() => hide('pay')} onSaved={(fresh, payment) => { hide('pay'); show('receipt', { fresh, payment }); }} />}
      {of(own) && <OwnFees key={`own ${own.turn}`} open={own.isOpen} learner={of(own)} book={book} schoolId={school.id} onClose={() => hide('own')} />}
      {receipt && <Receipt key={`receipt ${receipt.turn}`} open={receipt.isOpen} payment={receipt.payment} fresh={receipt.fresh} {...{ book, school, mayEdit }} onClose={() => hide('receipt')} />}
    </div>
  );
}
