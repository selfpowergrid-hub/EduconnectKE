import { useState } from 'react';
import { FileText, Plus, SearchX } from 'lucide-react';
import { invoiceSums, STATUSES, statusOf } from '../../lib/feeWork';
import { count, kes, longDate, money, nameOf } from '../../lib/format';
import { classOf, EVERY, isFoundIn, onPage, pageOf } from '../../lib/useFeeList';
import { sum } from '../../modules/finance/amounts';
import { Badge, Button, EmptyState, Field, Section, Table } from '../../ui';
import Pager from '../common/Pager';
import { TermSelect, YearSelect } from './FeeFilters';
import InvoiceWindow from './InvoiceWindow';
import MakeInvoices from './MakeInvoices';

// Finance, Invoices: what was billed, invoice by invoice.
export default function Invoices({ school, book, mayEdit }) {
  const [show, setShow] = useState({ find: '', term: EVERY, status: EVERY, page: 1 });
  const change = (values) => setShow((was) => ({ ...was, page: 1, ...values }));
  const [making, setMaking] = useState({ turn: 0 });
  const [viewing, setViewing] = useState({}); // id: the invoice in the window
  const invoices = book.facts.invoices;
  const sums = invoiceSums(book.facts.lines);
  const rows = invoices.filter((one) => (show.term === EVERY || String(one.term) === show.term) && (show.status === EVERY || statusOf(one, sums(one.id)) === show.status) && isFoundIn(show.find, book.learner(one.student_id), one.invoice_no || ''));
  const counting = rows.filter((one) => one.status !== 'cancelled');
  const page = pageOf(show.page, rows);
  const opened = invoices.find((one) => one.id === viewing.id);
  const make = mayEdit && <Button icon={Plus} variant="primary" onClick={() => setMaking((was) => ({ turn: was.turn + 1, isOpen: true }))}>Make invoices</Button>;

  return (
    <>
      <div className="ui-filters-many">
        <div className="ui-filter-long"><Field label="Find" type="search" placeholder="Name or invoice number" value={show.find} onChange={(event) => change({ find: event.target.value })} /></div>
        <TermSelect value={show.term} every="Every term" onChange={(event) => change({ term: event.target.value })} />
        <Field as="select" label="Show" value={show.status} onChange={(event) => change({ status: event.target.value })}>
          <option value={EVERY}>All of them</option>
          {Object.entries(STATUSES).map(([key, { name }]) => <option key={key} value={key}>{name}</option>)}
        </Field>
        <YearSelect book={book} />
      </div>
      <Section
        title={`Invoices of ${book.year}`} actions={make}
        description={rows.length > 0 && `${count(counting.length, 'invoice')}, together ${kes(sum(counting, (one) => Number(one.total)))}. Of this, ${kes(sum(counting, (one) => sums(one.id).paid))} is settled.`}
      >
        {!rows.length ? (
          <EmptyState icon={invoices.length ? SearchX : FileText} title={invoices.length ? 'No invoice matches' : `No invoices for ${book.year} yet`}>{!invoices.length && 'They are made from the fee structure, for a class or the whole school at once.'}</EmptyState>
        ) : (
          <>
            <Table label="Invoices" rows={onPage(page, rows)} columns={[
              { key: 'learner', label: 'Learner', render: (one) => { const learner = book.learner(one.student_id); return <><button type="button" className="ui-link" onClick={() => setViewing({ id: one.id, isOpen: true })}>{nameOf(learner) || 'No longer on the register'}</button><span className="ui-small">{learner && `${learner.adm_no}, ${classOf(learner, book)}`}</span></>; } },
              { key: 'no', label: 'Invoice', isWide: true, render: (one) => <>{one.invoice_no}<span className="ui-small">{longDate(one.issue_date)}</span></> },
              { key: 'term', label: 'Term', align: 'right', render: (one) => one.term },
              { key: 'total', label: 'Total', align: 'right', render: (one) => (one.status === 'cancelled' ? <s>{money(one.total)}</s> : <strong>{money(one.total)}</strong>) },
              { key: 'status', label: 'Now', isWide: true, render: (one) => { const { name, tone } = STATUSES[statusOf(one, sums(one.id))]; return <Badge tone={tone}>{name}</Badge>; } },
            ]} />
            <Pager page={page} atOnce={50} of={rows.length} onPage={(next) => change({ page: next })} />
          </>
        )}
      </Section>
      {making.turn > 0 && <MakeInvoices key={making.turn} open={!!making.isOpen} {...{ school, book }} onClose={() => setMaking((was) => ({ ...was, isOpen: false }))} />}
      {opened && <InvoiceWindow key={opened.id} open={viewing.isOpen} invoice={opened} {...{ book, mayEdit }} onClose={() => setViewing({ id: opened.id, isOpen: false })} />}
    </>
  );
}
