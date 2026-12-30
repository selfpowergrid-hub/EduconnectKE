import { useState } from 'react';
import { Shirt } from 'lucide-react';
import '../components/sports/sports.css';
import LossCharges from '../components/finance/LossCharges';
import SportFees from '../components/finance/SportFees';
import { count } from '../lib/format';
import { kitInWords } from '../lib/sportsKit';
import { useWanted } from '../lib/useWanted';
import { Tabs } from '../ui';

const TABS = [{ id: 'fees', label: 'Sport fees' }, { id: 'kit', label: 'Lost kit' }];
const KIT = {
  title: 'Lost sports kit', thing: 'Kit', one: 'lost kit', each: 'Each loss', none: 'No lost kit was charged this year', icon: Shirt, many: (n) => count(n, 'loss', 'losses'),
  department: 'Sports', inText: 'Sports', back: 'This kit is back in the store.',
  reads: 'get_sports_charges', charges: 'charge_sport_kit', takesOff: 'take_off_sport_kit_charge', settles: 'settle_sport_kit',
  row: (one) => ({ ...one, title: kitInWords(one), number: '', note: one.reason }),
};

// Finance, Sports charges: the fee of a sport for a term, and kit that a family pays for.
export default function SportsCharges({ school, access }) {
  const [wanted] = useWanted('show');
  const [chosen, setTab] = useState(null);
  const tab = chosen || (wanted?.show === 'kit' ? 'kit' : 'fees');
  return (
    <div className="ui ui-page" data-department="finance">
      <Tabs label="What to show" tabs={TABS} value={tab} onChange={setTab}>
        <div className="sp-tabbed">
          {tab === 'fees' ? <SportFees school={school} access={access} /> : <LossCharges school={school} access={access} of={KIT} />}
        </div>
      </Tabs>
    </div>
  );
}
