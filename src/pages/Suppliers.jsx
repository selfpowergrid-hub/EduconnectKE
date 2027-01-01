import { useState } from 'react';
import '../components/finance/finance.css';
import Bills from '../components/suppliers/Bills';
import BillWindow from '../components/suppliers/BillWindow';
import Orders from '../components/suppliers/Orders';
import OrderWindow from '../components/suppliers/OrderWindow';
import { BillView, OrderView, PaymentView, PettyView, SupplierView } from '../components/suppliers/Papers';
import RequestView from '../components/stores/RequestView';
import Payments from '../components/suppliers/Payments';
import PayWindow from '../components/suppliers/PayWindow';
import PettyCash from '../components/suppliers/PettyCash';
import PettyWindow from '../components/suppliers/PettyWindow';
import Reports from '../components/suppliers/Reports';
import SupplierList from '../components/suppliers/SupplierList';
import SupplierWindow from '../components/suppliers/SupplierWindow';
import { useSuppliers } from '../lib/useSuppliers';
import { useWanted } from '../lib/useWanted';
import { Button, Tabs, Waiting } from '../ui';

const TABS = [{ id: 'suppliers', label: 'Suppliers' }, { id: 'bills', label: 'Bills' }, { id: 'payments', label: 'Payments' }, { id: 'lpos', label: 'Orders' }, { id: 'petty', label: 'Petty cash' }, { id: 'reports', label: 'Reports' }];
const LISTS = { suppliers: SupplierList, bills: Bills, payments: Payments, lpos: Orders, petty: PettyCash, reports: Reports };

// Finance, Suppliers and bills: what the school buys and owes.
export default function Suppliers({ school, access }) {
  const book = useSuppliers(school.id);
  const mayEdit = access.can('finance.edit');
  const [tab, setTab] = useState('suppliers');
  const [wanted, opened] = useWanted('show', 'request'); // the overview opens the bills, and Stores a request

  // One window at a time: what is opened from another one takes its place.
  const [window, setWindow] = useState({ turn: 0 });
  const show = (what, values) => setWindow((was) => ({ turn: was.turn + 1, what, isOpen: true, ...values }));
  if (wanted) {
    opened();
    if (wanted.request) { setTab('lpos'); show('newOrder', { asked: wanted.request }); } else if (LISTS[wanted.show]) setTab(wanted.show);
  }
  const hide = () => setWindow((was) => ({ ...was, isOpen: false }));
  const { what, id, turn } = window;
  const common = { open: window.isOpen, book, school, mayEdit, onClose: hide, onOpen: show };
  const row = { supplier: book.supplier, edit: book.supplier, bill: book.bill, order: book.order, payment: (one) => book.payments.find((all) => all.id === one), petty: (one) => book.vouchers.find((all) => all.id === one) }[what]?.(id);
  const View = { supplier: SupplierView, bill: BillView, payment: PaymentView, order: OrderView, petty: PettyView }[what];
  const list = { newBill: 'bill', pay: 'payment', newOrder: 'order', newPetty: 'petty' }[what]; // what was just made is shown

  // A request to make an order from. When all of it is ordered by now, it is only shown.
  const asked = what === 'request' ? id : window.asked;
  const request = asked && book.goods?.requests.find((one) => one.id === asked);
  const isDone = what === 'newOrder' && window.asked && !request;
  const List = LISTS[tab];
  const isThere = !!book.suppliers;
  return (
    <div className="ui ui-page" data-department="finance">
      {book.load.status === 'failed' && <Waiting failed onRetry={book.load.reload}>{isThere ? 'The lists did not load again, so what you see may be old.' : 'The suppliers did not load.'}</Waiting>}
      {!isThere && book.load.status !== 'failed' && <Waiting label="Loading the suppliers" rows={8} />}
      {isThere && <Tabs label="Suppliers and bills" tabs={TABS} value={tab} onChange={setTab}><List key={tab} {...{ book, school, mayEdit }} onOpen={show} /></Tabs>}
      {View && row && <View key={turn} {...common} {...{ [what === 'petty' ? 'voucher' : what]: row }} />}
      {what === 'edit' && <SupplierWindow key={turn} {...common} supplier={row} onSaved={(one) => show('supplier', { id: one })} />}
      {what === 'newBill' && <BillWindow key={turn} {...common} order={window.order} items={window.items} done={window.done} supplierId={window.supplierId} onSaved={(one) => show(list, { id: one })} />}
      {what === 'pay' && <PayWindow key={turn} {...common} supplierId={window.supplierId} bill={book.bill(window.billId)} onSaved={(one) => show(list, { id: one })} />}
      {isThere && (what === 'request' || isDone) && (
        <RequestView
          key={turn} id={asked} school={school} mayClose={mayEdit} onClose={hide} onChanged={book.refresh}
          order={mayEdit && request && <Button onClick={() => show('newOrder', { asked })}>Make an order</Button>}
          orderLink={(order) => <button type="button" className="ui-link" onClick={() => show('order', { id: order.id })}>{order.lpo_no}</button>}
        />
      )}
      {isThere && what === 'newOrder' && !isDone && <OrderWindow key={turn} {...common} request={request} onSaved={(one) => show(list, { id: one })} />}
      {what === 'newPetty' && <PettyWindow key={turn} {...common} onSaved={(one) => show(list, { id: one })} />}
    </div>
  );
}
