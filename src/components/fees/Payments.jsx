import { useState } from 'react';
import { ReceiptText, SearchX } from 'lucide-react';
import { PAID_BY } from '../../lib/feeWork';
import { count, kes, longDate, money, nameOf } from '../../lib/format';
import { classOf, isFoundIn, onPage, pageOf } from '../../lib/useFeeList';
import { sum } from '../../modules/finance/amounts';
import { Badge, Button, EmptyState, Field, Section, Table } from '../../ui';
import Pager from '../common/Pager';
import { YearSelect } from './FeeFilters';

const START = { find: '', method: 'all', page: 1 };

// Finance, Payments: every fee payment of the year, the latest first.
export default function Payments({ book, onReceipt }) {
  const [show, setShow] = useState(START);
  const change = (values) => setShow((was) => ({ ...was, page: 1, ...values }));
  const rows = book.payments.filter((one) => (show.method === 'all' || (one.method || 'cash') === show.method)
    && isFoundIn(show.find, book.learner(one.student_id), one.reference || '', book.receiptNo(one) || '', one.payer_name || ''));
  const counting = rows.filter((one) => one.status !== 'voided');
  const page = pageOf(show.page, rows);

  return (
    <>
      <div className="ui-filters-many">
        <div className="ui-filter-long"><Field label="Find" type="search" placeholder="Name, receipt or M-PESA code" value={show.find} onChange={(event) => change({ find: event.target.value })} /></div>
        <Field as="select" label="Paid by" value={show.method} onChange={(event) => change({ method: event.target.value })}>
          <option value="all">Any way</option>
          {Object.entries(PAID_BY).filter(([key]) => key !== 'goods' || book.payments.some((one) => one.method === key)).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </Field>
        <YearSelect book={book} />
      </div>
      <Section title={`Payments of ${book.year}`} description={rows.length > 0 && `${count(counting.length, 'payment')}, together ${kes(sum(counting, (one) => Number(one.amount)))}${rows.length > counting.length ? `. ${rows.length - counting.length} more ${rows.length - counting.length === 1 ? 'is' : 'are'} void` : ''}.`}>
        {!rows.length ? <EmptyState icon={show.find ? SearchX : ReceiptText} title={show.find || show.method !== 'all' ? 'No payment matches' : `No payment in ${book.year} yet`}>{!show.find && show.method === 'all' && 'To record one, press Pay beside a learner in Fee balances.'}</EmptyState> : (
          <>
            <Table label="Payments" rows={onPage(page, rows)} columns={[
              { key: 'learner', label: 'Learner', render: (one) => { const learner = book.learner(one.student_id); return <>{nameOf(learner) || 'No longer on the register'}<span className="ui-small">{learner && `${learner.adm_no}, ${classOf(learner, book)}`}<span className="ui-phone-only">, {longDate(one.paid_at)}</span></span></>; } },
              { key: 'paid_at', label: 'Paid on', isWide: true, render: (one) => <>{longDate(one.paid_at)}<span className="ui-small ui-nowrap">{book.receiptNo(one)}</span></> },
              { key: 'method', label: 'How', isWide: true, render: (one) => <>{PAID_BY[one.method] || one.method || 'Cash'}<span className="ui-small ui-breaks">{[one.reference, one.payer_name && `by ${one.payer_name}`].filter(Boolean).join(', ')}</span></> },
              { key: 'amount', label: 'Amount', align: 'right', render: (one) => (one.status === 'voided' ? <><s>{money(one.amount)}</s> <Badge tone="bad">Void</Badge></> : <strong>{money(one.amount)}</strong>) },
              { key: 'do', label: <span className="sr-only">Receipt</span>, align: 'right', render: (one) => <Button small variant="quiet" icon={ReceiptText} aria-label={`Receipt ${book.receiptNo(one) || ''}`} onClick={() => onReceipt(one)}><span className="fe-word">Receipt</span></Button> },
            ]} />
            <Pager page={page} atOnce={50} of={rows.length} onPage={(next) => change({ page: next })} />
          </>
        )}
      </Section>
    </>
  );
}
