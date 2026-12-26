import { Plus, Truck } from 'lucide-react';
import { count, kes, money } from '../../lib/format';
import { isMore, sum } from '../../modules/finance/amounts';
import { Badge, Button } from '../../ui';
import Listing from '../common/Listing';

// Suppliers and bills, Suppliers: who the school buys from, and what it owes each of them.
export default function SupplierList({ book, mayEdit, onOpen }) {
  return (
    <Listing
      title="Suppliers" rows={book.suppliers} placeholder="Name, phone or what they sell" textOf={(one) => [one.name, one.phone, one.category, one.kra_pin].join(' ')}
      filter={{ label: 'Show', start: 'used', options: { used: { name: 'Those you buy from', test: (one) => one.is_active }, owed: { name: 'Those you owe', test: (one) => isMore(one.owed), none: 'All bills are paid.' }, old: { name: 'No longer used', test: (one) => !one.is_active, none: 'You still use all of them.' }, all: { name: 'All' } } }}
      describe={(rows) => { const owed = sum(rows, (one) => one.owed); return `${count(rows.length, 'supplier')}. ${isMore(owed) ? `You owe ${rows.length > 1 ? 'them ' : ''}${kes(owed)}${rows.length > 1 ? ' in all' : ''}.` : 'All their bills are paid.'}`; }}
      actions={mayEdit && <Button icon={Plus} variant="primary" onClick={() => onOpen('edit', {})}>Add a supplier</Button>}
      empty={{ icon: Truck, title: 'No suppliers yet', text: 'Add each shop or company that the school buys from on a bill. Small things that are paid in cash go under Petty cash.' }}
      columns={[
        { key: 'name', label: 'Supplier', render: (one) => <><button type="button" className="ui-link" onClick={() => onOpen('supplier', { id: one.id })}>{one.name}</button> {!one.is_active && <Badge>No longer used</Badge>}<span className="ui-small">{one.category}</span></> },
        { key: 'phone', label: 'Phone', isWide: true, render: (one) => one.phone || '–' },
        { key: 'kra', label: 'KRA PIN', isWide: true, render: (one) => one.kra_pin || '–' },
        { key: 'owed', label: 'You owe', align: 'right', render: (one) => <><strong>{money(one.owed)}</strong>{isMore(one.ahead) && <span className="ui-small">{money(one.ahead)} paid ahead</span>}</> },
      ]}
    />
  );
}
