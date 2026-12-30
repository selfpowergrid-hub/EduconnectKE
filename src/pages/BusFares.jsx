import { useState } from 'react';
import FareList from '../components/transport/FareList';
import FarePrices from '../components/transport/FarePrices';
import FareTerm from '../components/transport/FareTerm';
import { isWaiting, termInWords, termKey } from '../lib/busFares';
import { count, inWords } from '../lib/format';
import { useBusFares } from '../lib/useBusFares';
import { useWanted } from '../lib/useWanted';
import { PageLink } from '../shell/Menus';
import { Notice, Tabs, Waiting } from '../ui';

const TABS = [{ id: 'charge', label: 'Charge' }, { id: 'prices', label: 'Prices' }];

// Finance, Bus fares: the fare of each learner on a bus goes on the invoice of the term.
export default function BusFares({ school, access }) {
  const { data, setTerm, setDirty, leave, status, reload } = useBusFares(school.id);
  const [wanted] = useWanted('show');
  const [chosen, setTab] = useState(null);
  const mayEdit = access.can('finance.edit');
  if (!data) return <div className="ui ui-page" data-department="finance"><Waiting label="Loading the bus fares" rows={8} failed={status === 'failed'} onRetry={reload}>The bus fares did not load.</Waiting></div>;
  const hasPrices = data.routes.some((route) => route.stops.some((stop) => stop.one_way !== null || stop.both_ways !== null));
  const tab = chosen || (hasPrices || data.learners.some((one) => one.outcome) ? 'charge' : 'prices');
  const without = data.learners.filter((one) => isWaiting(one) && !one.invoice_no).length;
  const invoices = access.find('fee-invoices');
  return (
    <div className="ui ui-page" data-department="finance">
      <div className="ui-filters"><FareTerm data={data} onChange={setTerm} /></div>
      {status === 'failed' && <Waiting failed onRetry={reload}>The fares did not load again, so what you see may be old.</Waiting>}
      {data.structure.length > 0 && <Notice tone="warn">Your fees for {termInWords(data)} already have {inWords(data.structure.map((one) => `“${one}”`))}. Whoever has it on their invoice is marked “Pays already”{mayEdit && ' and left out of “Tick all”'}, so that nobody pays twice.</Notice>}
      <Tabs label="What to show" tabs={TABS} value={tab} onChange={(id) => leave(() => setTab(id))}>
        <div className="tr-tabbed">
          {tab === 'prices' ? <FarePrices key={`${termKey(data)} ${JSON.stringify(data.routes)}`} {...{ school, data, mayEdit }} onDirty={setDirty} onSaved={reload} /> : (
            <>
              {without > 0 && <Notice tone="warn">{count(without, 'learner has', 'learners have')} no invoice for {termInWords(data)}, so the fare cannot go on it yet. {invoices && <PageLink page={invoices} className="ui-link">Make the invoices</PageLink>}</Notice>}
              <FareList key={termKey(data)} {...{ school, data, mayEdit }} start={wanted?.show === 'changed' ? 'changed' : 'all'} onSaved={reload} />
            </>
          )}
        </div>
      </Tabs>
    </div>
  );
}
