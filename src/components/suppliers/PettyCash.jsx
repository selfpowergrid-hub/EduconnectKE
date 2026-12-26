import { Coins, Plus } from 'lucide-react';
import { count, kes, longDate, money } from '../../lib/format';
import { sum } from '../../modules/finance/amounts';
import { Badge, Button } from '../../ui';
import Listing from '../common/Listing';

// Suppliers and bills, Petty cash: small things that are paid at once, without a bill.
export default function PettyCash({ book, mayEdit, onOpen }) {
  const describe = (rows) => { const real = rows.filter((one) => one.status === 'active'); return `${count(real.length, 'voucher')}, together ${kes(sum(real, (one) => Number(one.amount)))}${rows.length > real.length ? `. ${rows.length - real.length} more ${rows.length - real.length === 1 ? 'is' : 'are'} void` : ''}.`; };
  return (
    <Listing
      title="Petty cash" rows={book.vouchers} placeholder="Who, what for, or voucher" describe={describe}
      textOf={(one) => [one.voucher_no, one.payee, one.description, book.head(one.gl_account_id)?.name].join(' ')}
      actions={mayEdit && book.banks.length > 0 && <Button icon={Plus} variant="primary" onClick={() => onOpen('newPetty', {})}>Record an expense</Button>}
      empty={{ icon: Coins, title: 'No petty cash yet', text: 'For small things without a supplier’s bill: a boda ride, airtime, a repair.' }}
      columns={[
        { key: 'payee', label: 'Paid to', render: (one) => <><button type="button" className="ui-link" onClick={() => onOpen('petty', { id: one.id })}>{one.payee}</button><span className="ui-small">{one.description}</span><span className="ui-small ui-phone-only">{one.voucher_no}, {longDate(one.expense_date)}</span></> },
        { key: 'date', label: 'Paid on', isWide: true, render: (one) => <>{longDate(one.expense_date)}<span className="ui-small ui-nowrap">{one.voucher_no}</span></> },
        { key: 'head', label: 'Booked on', isWide: true, render: (one) => <>{book.head(one.gl_account_id)?.name || '–'}<span className="ui-small">from {book.bank(one.bank_account_id)?.name}</span></> },
        { key: 'amount', label: 'Amount', align: 'right', render: (one) => (one.status === 'voided' ? <><s>{money(one.amount)}</s> <Badge tone="bad">Void</Badge></> : <strong>{money(one.amount)}</strong>) },
      ]}
    />
  );
}
