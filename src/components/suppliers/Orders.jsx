import { ClipboardList, Plus } from 'lucide-react';
import { count, kes, longDate, money } from '../../lib/format';
import { askedInWords } from '../../lib/requests';
import { GOODS, ORDER } from '../../lib/useSuppliers';
import { sum } from '../../modules/finance/amounts';
import { Badge, Button, Section, Table } from '../../ui';
import Listing from '../common/Listing';

// Suppliers and bills, Orders: what the school asked suppliers to bring (LPOs).
export default function Orders({ book, mayEdit, onOpen }) {
  const nameOf = (one) => book.supplier(one.supplier_id)?.name;
  const state = (one) => {
    const bills = one.status === 'open' ? book.billsOf(one.id) : [];
    return !bills.length ? ORDER[one.status] : bills.some((bill) => bill.status !== 'draft') ? { name: 'Part billed', tone: 'info' } : { name: 'Bill is a draft', tone: 'warn' };
  };
  const goods = (one) => one.status !== 'cancelled' && book.goods.ofOrder(one.id);
  const isUnbilled = (one) => one.status === 'open' && book.goods.waiting.some((delivery) => delivery.order_id === one.id);
  const canOrder = mayEdit && book.suppliers.some((one) => one.is_active);
  const { requests } = book.goods;
  return (
    <>
      {requests.length > 0 && (
        <Section title="The store asks for" description={`${count(requests.length, 'request')} without an order for all of it.`}>
          <Table
            label="The store asks for" rows={requests} most={5}
            columns={[
              { key: 'what', label: 'What', render: (one) => <><button type="button" className="ui-link" onClick={() => onOpen('request', { id: one.id })}>{askedInWords(one.lines, 3)}</button><span className="ui-small">{one.req_no}, {longDate(one.day)}{one.by && `, ${one.by}`}</span></> },
              { key: 'note', label: 'Note', isWide: true, render: (one) => one.note || '–' },
              ...(canOrder ? [{ key: 'make', label: <span className="sr-only">Order it</span>, align: 'right', render: (one) => <Button small aria-label={`Make an order for ${one.req_no}`} onClick={() => onOpen('newOrder', { asked: one.id })}>Make an order</Button> }] : []),
            ]}
          />
        </Section>
      )}
      <Listing
        title="Orders" rows={book.orders} placeholder="Supplier, number or what for" textOf={(one) => [one.lpo_no, nameOf(one), one.memo].join(' ')}
        filter={{ label: 'Show', start: 'all', options: { all: { name: 'All' }, open: { name: 'Not billed yet', test: (one) => one.status === 'open', none: 'Every order is billed.' }, ...(book.goods.isOn && { arrived: { name: 'Arrived, waiting for the bill', test: isUnbilled, none: 'Everything that arrived is billed.' } }), billed: { name: 'Billed', test: (one) => one.status === 'billed', none: 'No order is billed yet.' }, cancelled: { name: 'Cancelled', test: (one) => one.status === 'cancelled', none: 'No order is cancelled.' } } }}
        describe={(rows) => { const open = rows.filter((one) => one.status === 'open'); return `${count(rows.length, 'order')}. ${open.length ? `${open.length === 1 ? '1 is' : `${open.length} are`} not billed yet, for ${kes(sum(open, (one) => Number(one.total)))}.` : 'All that you ordered is billed.'}`; }}
        actions={canOrder && <Button icon={Plus} variant="primary" onClick={() => onOpen('newOrder', {})}>Make an order</Button>}
        empty={{ icon: ClipboardList, title: 'No orders yet', text: 'An order (LPO) tells a supplier what to bring. The school owes nothing until their bill is recorded.' }}
        columns={[
          { key: 'supplier', label: 'Supplier', render: (one) => <><button type="button" className="ui-link" onClick={() => onOpen('order', { id: one.id })}>{nameOf(one)}</button><span className="ui-small">{one.lpo_no}<span className="ui-phone-only">, {longDate(one.order_date)}</span></span></> },
          { key: 'memo', label: 'What for', isWide: true, render: (one) => one.memo || '–' },
          { key: 'date', label: 'Ordered on', isWide: true, render: (one) => longDate(one.order_date) },
          { key: 'total', label: 'Amount', align: 'right', render: (one) => <>{one.status === 'cancelled' ? <s>{money(one.total)}</s> : <strong>{money(one.total)}</strong>}<span className="fi-under"><Badge tone={state(one).tone}>{state(one).name}</Badge></span>{goods(one) && <span className="ui-small">{goods(one).goods === 'not' && !goods(one).is_waiting ? '' : GOODS[goods(one).goods].name}</span>}</> },
        ]}
      />
    </>
  );
}
