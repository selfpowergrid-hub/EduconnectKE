import { useState } from 'react';
import '../../components/transport/transport.css';
import FareList from '../../components/transport/FareList';
import FarePrices from '../../components/transport/FarePrices';
import FareTerm from '../../components/transport/FareTerm';
import { termKey } from '../../lib/busFares';
import { useBusFares } from '../../lib/useBusFares';
import { useWanted } from '../../lib/useWanted';
import { Notice, Tabs, Waiting } from '../../ui';

const TABS = [{ id: 'prices', label: 'Prices' }, { id: 'riders', label: 'Who has paid' }];

// Transport, Fares: what each stop costs for a term. Those who set up Transport also see who has paid.
export default function Fares({ school, access }) {
  const { data, setTerm, setDirty, leave, status, reload } = useBusFares(school.id);
  const [wanted] = useWanted('show');
  const [chosen, setTab] = useState(null);
  const tab = chosen || (wanted?.show === 'riders' ? 'riders' : 'prices');
  if (!data) return <div className="ui ui-page" data-department="transport"><Waiting label="Loading the fares" rows={8} failed={status === 'failed'} onRetry={reload}>The fares did not load.</Waiting></div>;
  const prices = <FarePrices key={`${termKey(data)} ${JSON.stringify(data.routes)}`} {...{ school, data }} mayEdit={access.can('transport.setup') || access.can('finance.edit')} onDirty={setDirty} onSaved={reload} />;
  return (
    <div className="ui ui-page" data-department="transport">
      <div className="ui-filters"><FareTerm data={data} onChange={setTerm} /></div>
      {status === 'failed' && <Waiting failed onRetry={reload}>The fares did not load again, so what you see may be old.</Waiting>}
      {!data.can_charge && <Notice>This school does not use Finance in the app, so nobody is charged here. The prices are for your own use.</Notice>}
      {!data.learners ? prices : (
        <Tabs label="What to show" tabs={TABS} value={tab} onChange={(id) => leave(() => setTab(id))}>
          <div className="tr-tabbed">
            {tab === 'prices' ? prices : <><Notice>Finance puts the fares on the invoices. What a family pays goes to the oldest invoice first, and on an invoice to the school fees before the bus.</Notice><FareList key={termKey(data)} {...{ school, data }} onSaved={reload} /></>}
          </div>
        </Tabs>
      )}
    </div>
  );
}
