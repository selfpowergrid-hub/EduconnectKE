import { useState } from 'react';
import { Copy, CookingPot, Pencil, Plus, Printer, Trash2 } from 'lucide-react';
import '../../components/stores/stores.css';
import MealWindow from '../../components/stores/MealWindow';
import { dayOf, kes, money } from '../../lib/format';
import { byTime, costOfDay, costOfOne, DAYS, daysInWords, eatersInWords, mealName, rationInWords, TIMES, weekdayOf } from '../../lib/kitchen';
import { printMenu } from '../../lib/printStores';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useKitchen } from '../../lib/useKitchen';
import { together } from '../../lib/useLoad';
import { useStores } from '../../lib/useStores';
import { useLogo } from '../../lib/useTransport';
import { useWanted } from '../../lib/useWanted';
import { Button, EmptyState, IconButton, Notice, Section, Table, useAsk, useToast, Waiting } from '../../ui';

// Stores, Menu and ration: what is eaten on each day of the week, and how much one person gets.
export default function Menu({ school, access }) {
  const say = useToast();
  const ask = useAsk();
  const mayEdit = access.can('stores.setup');
  const kitchen = useKitchen(school.id);
  const store = useStores(school.id);
  const { logo, isReady } = useLogo(school.id);
  const [wanted, opened] = useWanted('add');
  const [window, setWindow] = useState(null); // { meal, isCopy }; meal is null for a new one
  const [problem, setProblem] = useState('');
  const { status, reload } = together(kitchen, store);
  const open = window || (wanted && mayEdit && status === 'ready' ? { meal: null } : null);
  const close = () => { setWindow(null); if (wanted) opened(); };
  if (!kitchen.data || (status !== 'ready' && !store.items.length)) return <div className="ui ui-page" data-department="stores"><Waiting label="Loading the menu" rows={6} failed={status === 'failed'} onRetry={reload}>The menu did not load.</Waiting></div>;
  const { items } = store;
  const meals = [...kitchen.data.meals].sort(byTime);
  const hasItems = items.some((one) => one.is_active);
  const remove = async (meal) => {
    if (!await ask({ title: `Remove ${meal.name}?`, action: 'Remove', danger: true, body: 'It is no longer in the menu. What was given out for it stays in the reports. When it only rests for a while, take its days away instead.' })) return;
    setProblem('');
    try {
      await get(supabase.rpc('remove_store_meal', { p_school_id: school.id, p_id: meal.id }));
      await kitchen.reload();
      say(`${meal.name} is removed.`);
    } catch (error) {
      setProblem(saveProblem(error));
    }
  };
  const print = () => setProblem(printMenu({ school, logo, meals, items }) ? '' : 'The browser did not open the window to print. Allow pop-up windows for this page, then press Print again.');
  return (
    <div className="ui ui-page" data-department="stores">
      {problem && <Notice tone="bad">{problem}</Notice>}
      {!meals.length ? (
        <EmptyState icon={CookingPot} title="There is no menu yet" action={mayEdit && hasItems && <Button icon={Plus} variant="primary" onClick={() => setWindow({ meal: null })}>Add a meal</Button>}>
          {!mayEdit ? 'Someone with full control of Stores, such as the head, writes what is eaten on each day and how much one learner gets.' : hasItems ? 'Begin with one meal, such as the lunch of Monday: what there is, who eats it, and how much one learner gets. A meal that is eaten on more days is typed once.' : 'The menu is made of what is in the store. Write that down first, under Stock.'}
        </EmptyState>
      ) : (
        <>
          <Section title="The week" actions={<><Button icon={Printer} disabled={!isReady} onClick={print}>Print</Button>{mayEdit && <Button icon={Plus} variant="primary" onClick={() => setWindow({ meal: null })}>Add a meal</Button>}</>}>
            <ol className="st-week">{DAYS.map((name, i) => <Day key={name} name={name} meals={meals.filter((meal) => meal.days.includes(i + 1))} items={items} isToday={weekdayOf(dayOf()) === i + 1} />)}</ol>
            <p className="ui-note">What it costs is for one person who eats all of it, at the last price.</p>
          </Section>
          <Section title="The ration" description={mayEdit ? 'How much one person gets. What was given out already does not change when you change this.' : 'How much one person gets.'}>
            <Table
              label="The ration" rows={meals}
              columns={[
                { key: 'name', label: 'Meal', render: (meal) => <>{mealName(meal)}<span className="ui-small">{daysInWords(meal.days)}. {eatersInWords(meal)}</span></> },
                { key: 'lines', label: 'For one', render: (meal) => rationInWords(meal.lines) },
                { key: 'cost', label: 'Cost for one (KES)', align: 'right', isWide: true, render: (meal) => { const { cost, unpriced } = costOfOne(meal, items); return <>{cost ? money(cost) : '–'}{unpriced.length > 0 && <span className="ui-small">without {unpriced.join(', ')}</span>}</>; } },
                ...(mayEdit ? [{ key: 'edit', label: <span className="sr-only">Change</span>, align: 'right', render: (meal) => <span className="ui-nowrap"><IconButton icon={Trash2} label={`Remove ${meal.name}`} onClick={() => remove(meal)} /><IconButton icon={Copy} label={`Another meal like ${meal.name}`} onClick={() => setWindow({ meal, isCopy: true })} /><IconButton icon={Pencil} label={`Change ${meal.name}`} onClick={() => setWindow({ meal })} /></span> }] : []),
              ]}
            />
          </Section>
        </>
      )}
      {open && <MealWindow key={`${open.meal?.id} ${open.isCopy}`} {...open} {...{ items, school }} onClose={close} onSaved={kitchen.reload} />}
    </div>
  );
}

// What is eaten on one day of the week, and what it costs for one.
function Day({ name, meals, items, isToday }) {
  const { cost, unpriced } = costOfDay(meals, items);
  return (
    <li className={isToday ? 'is-today' : undefined}>
      <h3>{name}{isToday && <span className="ui-small">today</span>}</h3>
      {!meals.length ? <p className="ui-small">Nothing is on the menu</p> : <dl>{meals.map((meal) => <div key={meal.id}><dt>{TIMES[meal.time]}</dt><dd>{meal.name}{meal.eaters !== 'all' && <span className="ui-small">{eatersInWords(meal)}</span>}</dd></div>)}</dl>}
      {cost > 0 && <p className="st-week-cost">{kes(cost)}{unpriced.length > 0 && <span className="ui-small">without {unpriced.join(', ')}</span>}</p>}
    </li>
  );
}
