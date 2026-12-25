import { count, longDate, money } from '../../lib/format';
import { PageLink } from '../../shell/Menus';
import { Section, Table } from '../../ui';
import { isMore, sum } from './amounts';

// What the page of a learner shows for Finance. The figures come from learner.js.

const TAKES_MONEY = ['admin', 'accountant', 'bursar']; // an auditor can only look
const LATEST = 5; // payments
const METHODS = { mpesa: 'M-PESA', cash: 'Cash', bank: 'Bank', cheque: 'Cheque' };

const owed = (amount) => (isMore(-amount) ? `${money(-amount)} ahead` : money(isMore(amount) ? amount : 0));

export default function Fees({ figures, about, find }) {
  const { year, term, terms, all, payments } = figures;
  const { learner, role } = about;
  const balances = find('fees');
  const list = [1, 2, 3].map((n) => ({ id: n, name: `Term ${n}`, isLater: n > term, ...terms[n] }));
  // What is not used for a term, so that the lines add up to the total.
  const paid = all.paid - sum(list, (row) => row.paid);
  const concession = all.concession - sum(list, (row) => row.concession);
  const rows = [
    ...list,
    ...(isMore(all.credit) ? [{ id: 'credit', name: 'From before', owed: 0, paid: all.credit, concession: 0, balance: -all.credit }] : []),
    ...(isMore(paid) || isMore(concession) ? [{ id: 'ahead', name: 'Not used yet', owed: 0, paid, concession, balance: -paid - concession }] : []),
  ];
  const columns = [
    { key: 'name', label: String(year), render: (row) => <>{row.name}{row.isLater && isMore(row.owed) && <span className="ui-small">Still to come</span>}</> },
    { key: 'owed', label: 'Billed', align: 'right', render: (row) => money(row.owed) },
    { key: 'paid', label: 'Paid', align: 'right', render: (row) => money(row.paid) },
    ...(isMore(all.concession) ? [{ key: 'concession', label: 'Taken off', align: 'right', render: (row) => money(row.concession) }] : []),
    { key: 'balance', label: 'Still owed', align: 'right', render: (row) => owed(row.balance) },
  ];
  const button = 'ui-button ui-button-small ui-button-';
  return (
    <Section
      title="Fees"
      actions={(
        <>
          {TAKES_MONEY.includes(role) && <PageLink page={balances} open={{ learner: learner.id, year, pay: 1 }} className={`${button}primary`}>Record a payment</PageLink>}
          <PageLink page={balances} open={{ learner: learner.id, year }} className={`${button}secondary`}>Statement and details</PageLink>
        </>
      )}
    >
      <Table label={`Fees of ${year}`} columns={columns} rows={rows} total={{ id: 'all', name: 'Whole year', owed: all.owed, paid: all.paid + all.credit, concession: all.concession, balance: all.balance }} />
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
