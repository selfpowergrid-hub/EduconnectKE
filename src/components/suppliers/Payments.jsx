import { Banknote, HandCoins } from 'lucide-react';
import { count, kes, longDate, money } from '../../lib/format';
import { isMore, sum } from '../../modules/finance/amounts';
import { Badge, Button } from '../../ui';
import Listing from '../common/Listing';

// Suppliers and bills, Payments: what was paid to suppliers, each with its voucher.
export default function Payments({ book, mayEdit, onOpen }) {
  const nameOf = (one) => book.supplier(one.supplier_id)?.name;
  const describe = (rows) => { const real = rows.filter((one) => one.status === 'active'); return `${count(real.length, 'payment')}, together ${kes(sum(real, (one) => one.amount))}${rows.length > real.length ? `. ${rows.length - real.length} more ${rows.length - real.length === 1 ? 'is' : 'are'} void` : ''}.`; };
  return (
    <Listing
      title="Payments to suppliers" rows={book.payments} placeholder="Supplier, voucher or cheque number" describe={describe}
      textOf={(one) => [one.voucher_no, nameOf(one), one.reference, one.memo].join(' ')}
      actions={mayEdit && book.suppliers.length > 0 && <Button icon={HandCoins} variant="primary" onClick={() => onOpen('pay', {})}>Pay a supplier</Button>}
      empty={{ icon: Banknote, title: 'No payments yet', text: 'When you pay a supplier, record it here. It settles their bills, and you can print the voucher.' }}
      columns={[
        { key: 'supplier', label: 'Paid to', render: (one) => <><button type="button" className="ui-link" onClick={() => onOpen('payment', { id: one.id })}>{nameOf(one)}</button><span className="ui-small">{one.voucher_no}<span className="ui-phone-only">, {longDate(one.paid_at)}</span></span></> },
        { key: 'paid_at', label: 'Paid on', isWide: true, render: (one) => longDate(one.paid_at) },
        { key: 'bank', label: 'From', isWide: true, render: (one) => <>{book.bank(one.bank_account_id)?.name}<span className="ui-small ui-breaks">{one.reference}</span></> },
        { key: 'amount', label: 'Amount', align: 'right', render: (one) => (one.status === 'voided' ? <><s>{money(one.amount)}</s> <Badge tone="bad">Void</Badge></> : <><strong>{money(one.amount)}</strong>{isMore(one.ahead) && <span className="ui-small">{money(one.ahead)} ahead</span>}</>) },
      ]}
    />
  );
}
