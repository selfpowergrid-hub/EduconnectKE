import { FileText, Plus } from 'lucide-react';
import { count, dayOf, kes, longDate, money } from '../../lib/format';
import { BILL, GOODS } from '../../lib/useSuppliers';
import { isMore, sum } from '../../modules/finance/amounts';
import { Badge, Button } from '../../ui';
import Listing from '../common/Listing';

const byDue = (a, b) => ((a.due_date || a.bill_date) < (b.due_date || b.bill_date) ? -1 : 1);

// Suppliers and bills, Bills: what the school has to pay first, and all the bills there were.
export default function Bills({ book, mayEdit, onOpen }) {
  const today = dayOf();
  const isLate = (bill) => isMore(bill.open) && bill.due_date < today;
  const nameOf = (bill) => book.supplier(bill.supplier_id)?.name;
  const describe = (rows) => {
    const open = sum(rows, (bill) => bill.open);
    const late = rows.filter(isLate);
    return `${count(rows.length, 'bill')}. ${isMore(open) ? `Still to pay: ${kes(open)}${late.length ? `, of which ${kes(sum(late, (bill) => bill.open))} is overdue` : ''}.` : ''}`.trim();
  };
  return (
    <Listing
      title="Bills" rows={book.bills} placeholder="Supplier, number or what for" describe={describe}
      textOf={(bill) => [bill.bill_no, bill.supplier_ref, nameOf(bill), bill.memo].join(' ')}
      filter={{ label: 'Show', start: 'todo', options: {
        todo: { name: 'Drafts and unpaid bills', test: (bill) => bill.status === 'draft' || isMore(bill.open), sort: byDue, none: 'Everything is paid.' },
        late: { name: 'Overdue', test: isLate, sort: byDue, none: 'No bill is overdue.' },
        draft: { name: 'Drafts', test: (bill) => bill.status === 'draft', none: 'No bill is waiting as a draft.' },
        paid: { name: 'Paid', test: (bill) => bill.status === 'paid', none: 'No bill is paid yet.' }, void: { name: 'Void', test: (bill) => bill.status === 'void', none: 'No bill is void.' }, all: { name: 'All' },
      } }}
      actions={mayEdit && book.suppliers.some((one) => one.is_active) && <Button icon={Plus} variant="primary" onClick={() => onOpen('newBill', {})}>Record a bill</Button>}
      empty={{ icon: FileText, title: 'No bills yet', text: book.suppliers.length ? 'When a supplier sends an invoice, record it here. Then you see what is to be paid, and when.' : 'Add the supplier first. Then you can record what they bill.' }}
      columns={[
        { key: 'bill', label: 'Supplier', render: (bill) => <><button type="button" className="ui-link" onClick={() => onOpen('bill', { id: bill.id })}>{nameOf(bill)}</button><span className="ui-small">{bill.bill_no}{bill.supplier_ref && `, their number ${bill.supplier_ref}`}</span></> },
        { key: 'memo', label: 'What for', isWide: true, render: (bill) => bill.memo || '–' },
        { key: 'due', label: 'To be paid by', isWide: true, render: (bill) => <>{longDate(bill.due_date || bill.bill_date)}<span className="ui-small">Bill of {longDate(bill.bill_date)}</span></> },
        { key: 'amount', label: 'Amount', align: 'right', render: (bill) => (
          <>
            {bill.status === 'void' ? <s>{money(bill.total)}</s> : <strong>{money(bill.total)}</strong>} {bill.status === 'part_paid' && <span className="ui-small">{money(bill.open)} is open</span>}
            <span className="fi-under">{isLate(bill) ? <Badge tone="bad">Overdue</Badge> : <Badge tone={BILL[bill.status].tone}>{BILL[bill.status].name}</Badge>}</span>
            {book.goods.isMissing(bill.id) && bill.status !== 'void' && <span className="ui-small">{GOODS[book.goods.ofBill(bill.id).goods].name}</span>}
          </>
        ) },
      ]}
    />
  );
}
