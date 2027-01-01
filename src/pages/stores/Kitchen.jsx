import { useState } from 'react';
import { CookingPot } from 'lucide-react';
import '../../components/finance/finance.css';
import '../../components/stores/stores.css';
import FoodForm from '../../components/stores/FoodForm';
import IssueView from '../../components/stores/IssueView';
import { dayAfter, dayOf } from '../../lib/format';
import { AHEAD } from '../../lib/kitchen';
import { useTakers } from '../../lib/useIssues';
import { useKitchen } from '../../lib/useKitchen';
import { together } from '../../lib/useLoad';
import { useStores } from '../../lib/useStores';
import { isUnsaved, LEAVE } from '../../lib/useUnsaved';
import { PageLink } from '../../shell/Menus';
import { EmptyState, Field, useAsk, Waiting } from '../../ui';

// Stores, Kitchen: the food of a day, by the menu and by how many learners are here.
export default function Kitchen({ school, access }) {
  const ask = useAsk();
  const mayEdit = access.can('stores.edit');
  const [day, setDay] = useState(dayOf);
  const [turn, setTurn] = useState(0); // after something is given out the boxes begin again
  const [view, setView] = useState(null);
  const kitchen = useKitchen(school.id, day);
  const store = useStores(school.id);
  const people = useTakers(school.id, mayEdit);
  const { status, reload } = mayEdit ? together(kitchen, store, people) : together(kitchen, store);
  const isRight = !!day && day <= dayAfter(dayOf(), AHEAD);
  const refresh = () => Promise.all([kitchen.reload(), store.reload(), ...(mayEdit ? [people.reload()] : [])]);
  const isThere = kitchen.data && (status === 'ready' || store.items.length > 0);
  const choose = async (next) => { if (!isUnsaved() || await ask(LEAVE)) setDay(next); };
  return (
    <div className="ui ui-page" data-department="stores">
      <div className="ui-filters"><Field label="Eaten on" type="date" min={dayAfter(dayOf(), -365)} max={dayAfter(dayOf(), AHEAD)} value={day} onChange={(event) => choose(event.target.value)} /></div>
      {!isRight ? <p>Choose today, an earlier day, or one in the next {AHEAD} days.</p> : !isThere ? <Waiting label="Loading the menu" rows={6} failed={status === 'failed'} onRetry={reload}>The menu did not load.</Waiting>
        : !kitchen.data.meals.length && !kitchen.data.given.length ? (
          <EmptyState icon={CookingPot} title="There is no menu yet" action={access.can('stores.setup') && <PageLink page={access.find('stores-menu')} open={{ add: 'one' }} className="ui-button ui-button-primary">Write the menu</PageLink>}>
            Write down once what is eaten on each day, and how much one learner gets. The app then works out every day what the kitchen needs.{!access.can('stores.setup') && ' Someone with full control of Stores, such as the head, writes it.'}
          </EmptyState>
        ) : <FoodForm key={`${day} ${turn}`} kitchen={kitchen.data} items={store.items} takers={people.takers.map((one) => one.name)} {...{ school, day, mayEdit }} onView={setView} onSaved={async (id) => { await refresh(); setTurn((was) => was + 1); setView(id); }} />}
      {view && <IssueView key={view} id={view} {...{ school, access }} onClose={() => setView(null)} onChanged={refresh} />}
    </div>
  );
}
