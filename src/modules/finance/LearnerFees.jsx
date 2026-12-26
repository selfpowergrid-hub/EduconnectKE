import YearTable from '../../components/fees/YearTable';
import { METHODS } from '../../lib/feeWork';
import { count, longDate, money } from '../../lib/format';
import { PageLink } from '../../shell/Menus';
import { Section, Table } from '../../ui';

// What the page of a learner shows for Finance. The figures come from learner.js.

const LATEST = 5; // payments

export default function Fees({ figures, about, find }) {
  const { year, term, terms, all, payments } = figures;
  const { learner, can } = about;
  const balances = find('fees');
  const button = 'ui-button ui-button-small ui-button-';
  return (
    <Section
      title="Fees"
      actions={(
        <>
          {can('finance.edit') && <PageLink page={balances} open={{ learner: learner.id, year, pay: 1 }} className={`${button}primary`}>Record a payment</PageLink>}
          <PageLink page={balances} open={{ learner: learner.id, year }} className={`${button}secondary`}>Statement and details</PageLink>
        </>
      )}
    >
      <YearTable year={year} term={term} breakdown={{ terms, year: all }} />
      <Payments payments={payments} year={year} page={find('fee-payments')} />
    </Section>
  );
}

function Payments({ payments, year, page }) {
  if (!payments.length) return <p className="ui-lead">No payment in {year} yet.</p>;
  const columns = [
    { key: 'paid_at', label: 'Paid on', render: (p) => <>{longDate(p.paid_at)}<span className="ui-small"><PageLink page={page} open={{ receipt: p.id, year }} className="lr-line">{p.receipt || 'Open'}</PageLink></span></> },
    { key: 'method', label: 'By', render: (p) => <>{METHODS[p.method] || p.method}{p.reference && <span className="ui-small">{p.reference}</span>}</> },
    { key: 'amount', label: 'Amount', align: 'right', render: (p) => money(p.amount) },
  ];
  return (
    <>
      <h3>{payments.length > LATEST ? `The latest ${LATEST} of ${count(payments.length, 'payment')}` : 'Payments'}</h3>
      <Table label="Payments" columns={columns} rows={payments.slice(0, LATEST)} />
    </>
  );
}
