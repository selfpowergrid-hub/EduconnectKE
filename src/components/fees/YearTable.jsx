import { money } from '../../lib/format';
import { isMore, sum } from '../../modules/finance/amounts';
import { Table } from '../../ui';

const owed = (amount) => (isMore(-amount) ? `${money(-amount)} ahead` : money(isMore(amount) ? amount : 0));

// The fees of one learner for a year, term by term. breakdown: from feeBalance.js. term: the
// one it is now.
export default function YearTable({ year, term, breakdown: { terms, year: all } }) {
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
    { key: 'name', label: String(year), render: (row) => <>{row.name}{row.isLater && isMore(row.owed) && <span className="ui-small">Still to come</span>}{isMore(row.concession) && <span className="ui-phone-only"><span className="ui-small">{money(row.concession)} taken off</span></span>}</> },
    { key: 'owed', label: 'Billed', align: 'right', render: (row) => money(row.owed) },
    { key: 'paid', label: 'Paid', align: 'right', render: (row) => money(row.paid) },
    ...(isMore(all.concession) ? [{ key: 'concession', label: 'Taken off', align: 'right', isWide: true, render: (row) => money(row.concession) }] : []),
    { key: 'balance', label: 'Still owed', align: 'right', render: (row) => owed(row.balance) },
  ];
  return <Table label={`Fees of ${year}`} columns={columns} rows={rows} total={{ id: 'all', name: 'Whole year', owed: all.owed, paid: all.paid + all.credit, concession: all.concession, balance: all.balance }} />;
}
