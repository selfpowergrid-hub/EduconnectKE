import { useState } from 'react';
import { Shirt } from 'lucide-react';
import '../components/library/library.css';
import '../components/sports/sports.css';
import FeeGoods from '../components/finance/FeeGoods';
import LossCharges from '../components/finance/LossCharges';
import { count } from '../lib/format';
import { useWanted } from '../lib/useWanted';
import { Tabs } from '../ui';

const TABS = [{ id: 'charge', label: 'To put on invoices' }, { id: 'goods', label: 'Brought instead of fees' }];
const GIVEN = {
  title: 'Goods from the store', thing: 'What they got', one: 'something from the store', each: 'Each of them', none: 'Nothing from the store was charged this year', icon: Shirt, many: (n) => count(n, 'thing'), isGoods: true,
  department: 'Stores', inText: 'Stores', back: 'These goods are back in the store.', backTitle: 'Came back, and still charged', cameBack: 'Came back on', wasBack: 'came back on',
  reads: 'get_store_charges', charges: 'charge_store_goods', takesOff: 'take_off_store_charge', settles: 'settle_store_goods', idName: 'line_id',
  row: (one) => ({ ...one, number: '', found_on: one.back_on }),
};

// Finance, Goods and fees: what families pay for from the store, such as a uniform, and food that they
// bring in place of fees.
export default function GoodsAndFees({ school, access }) {
  const [wanted] = useWanted('show');
  const [chosen, setTab] = useState(null);
  const tab = chosen || (wanted?.show === 'goods' ? 'goods' : 'charge');
  return (
    <div className="ui ui-page" data-department="finance">
      <Tabs label="What to show" tabs={TABS} value={tab} onChange={setTab}>
        <div className="sp-tabbed">
          {tab === 'goods' ? <FeeGoods school={school} access={access} /> : <LossCharges school={school} access={access} of={GIVEN} />}
        </div>
      </Tabs>
    </div>
  );
}
