import { useState } from 'react';
import { ArrowLeft, ClipboardCheck, PackageOpen, Printer, SearchX } from 'lucide-react';
import '../../components/stores/stores.css';
import StartBoxes, { StartSum } from '../../components/stores/StartBoxes';
import { count, dayAfter, dayOf } from '../../lib/format';
import { printCountSheet } from '../../lib/printStores';
import { get, saveProblem } from '../../lib/saving';
import { isEmptyStart, isUncounted, packInWords, startForm, startOf, usedWords, wrongInStart } from '../../lib/stores';
import { supabase } from '../../lib/supabase';
import { useStores } from '../../lib/useStores';
import { useLogo } from '../../lib/useTransport';
import { useUnsaved } from '../../lib/useUnsaved';
import { PageLink } from '../../shell/Menus';
import { Button, EmptyState, Field, Notice, Section, useToast, Waiting } from '../../ui';

const AT_ONCE = 200;
const EMPTY = startForm(null);

// Stores, First count: every item that is not counted yet, with boxes for how much there is. What is
// typed is saved in one go; the others wait.
export default function FirstCount({ school, access }) {
  const say = useToast();
  const { items, status, reload } = useStores(school.id);
  const { logo, isReady } = useLogo(school.id);
  const [only, setOnly] = useState({ kind: '', place: '', find: '' });
  const [typed, setTyped] = useState({}); // by item
  const [day, setDay] = useState(dayOf());
  const [isChecked, setIsChecked] = useState(false); // Save was pressed, so what is wrong shows
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const waiting = items.filter(isUncounted);
  const filled = waiting.filter((one) => typed[one.id] && !isEmptyStart(typed[one.id]));
  const half = waiting.filter((one) => typed[one.id] && isEmptyStart(typed[one.id]) && (typed[one.id].price.trim() || typed[one.id].expires_on));
  const wrongOf = (one) => (typed[one.id] ? wrongInStart(typed[one.id], { isNeeded: half.includes(one) }) : {});
  const wrong = [...filled, ...half].filter((one) => Object.keys(wrongOf(one)).length);
  const isRightDay = !!day && day <= dayOf() && day >= dayAfter(dayOf(), -365);
  useUnsaved(filled.length + half.length > 0);
  const stock = access.find('stores-stock');
  const back = <PageLink page={stock} className="st-back"><ArrowLeft size={18} />All items</PageLink>;

  if (status !== 'ready' && !items.length) return <div className="ui ui-page" data-department="stores">{back}<Waiting label="Loading the items" rows={8} failed={status === 'failed'} onRetry={reload}>The items did not load.</Waiting></div>;
  if (!waiting.length) {
    return (
      <div className="ui ui-page" data-department="stores">
        {back}
        {items.some((one) => one.is_active) ? <EmptyState icon={ClipboardCheck} title="Everything is counted" action={<PageLink page={stock} className="ui-button ui-button-primary">See the stock</PageLink>}>A new item that is not counted shows here.</EmptyState>
          : <EmptyState icon={PackageOpen} title="Nothing is in the store list yet" action={<PageLink page={stock} open={{ add: 'one' }} className="ui-button ui-button-primary">Add an item</PageLink>}>First write down what the school keeps. Then count it here.</EmptyState>}
      </div>
    );
  }

  const words = only.find.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = waiting.filter((one) => (!only.kind || one.kind === only.kind) && (!only.place || one.place === only.place) && words.every((word) => `${one.name} ${one.kind} ${one.place || ''}`.toLowerCase().includes(word)));
  const pick = (key, label, all) => {
    const names = usedWords(waiting, key);
    return (names.length > 1 || only[key]) && <Field as="select" label={label} value={only[key]} onChange={(event) => setOnly((was) => ({ ...was, [key]: event.target.value }))}><option value="">{all}</option>{names.map((one) => <option key={one} value={one}>{one}</option>)}</Field>;
  };
  const change = (one, values) => { setProblem(''); setTyped((was) => ({ ...was, [one.id]: { ...EMPTY, ...was[one.id], ...values } })); };
  const box = (one) => (key) => ({
    value: typed[one.id]?.[key] || '', error: isChecked ? wrongOf(one)[key] : undefined, disabled: busy, autoComplete: 'off', onChange: (event) => change(one, { [key]: event.target.value }),
  });
  const save = async () => {
    setIsChecked(true);
    if (wrong.length || !isRightDay) { setProblem(!isRightDay ? 'Choose the day on which you counted.' : `Look at ${wrong[0].name} again${wrong.length > 1 ? `, and ${count(wrong.length - 1, 'more item')}` : ''}.`); return; }
    setBusy(true);
    setProblem('');
    let saved = 0;
    try {
      // The same again changes nothing, so after a problem all of it can be sent once more.
      for (let i = 0; i < filled.length; i += AT_ONCE) {
        const part = filled.slice(i, i + AT_ONCE);
        await get(supabase.rpc('save_store_start', { p_school_id: school.id, p_day: day, p_rows: part.map((one) => ({ item_id: one.id, ...startOf(one, typed[one.id]) })) }));
        saved += part.length;
      }
      await reload();
      setTyped({});
      setIsChecked(false);
      say(`${count(saved, 'item is', 'items are')} counted.`);
    } catch (error) {
      setProblem(`${saved ? `The first ${count(saved, 'item')} are saved, the others not. ` : ''}${saveProblem(error)}`);
      if (saved) await reload();
    }
    setBusy(false);
  };
  const print = () => {
    if (!printCountSheet({ school, logo, items: shown, about: `${count(shown.length, 'item')}.` })) say('The browser did not open the window to print. Allow pop-up windows for this page, then press Print again.', 'bad');
  };
  return (
    <div className="ui ui-page" data-department="stores">
      {back}
      <div className="ui-filters-many ui-find-first">
        <Field label="Find" type="search" placeholder="Name, kind or place" value={only.find} onChange={(event) => setOnly((was) => ({ ...was, find: event.target.value }))} />
        {pick('kind', 'Kind', 'Every kind')}
        {pick('place', 'Kept in', 'Every place')}
        <Field label="Counted on" type="date" min={dayAfter(dayOf(), -365)} max={dayOf()} value={day} error={isRightDay ? undefined : 'Today, or an earlier day.'} onChange={(event) => setDay(event.target.value)} />
      </div>
      <Section
        title={count(shown.length, 'item to count', 'items to count')} description="Type what you counted. 0 when there is none. Leave empty what you have not counted."
        actions={<Button icon={Printer} disabled={!isReady || !shown.length} onClick={print}>Sheet to count with</Button>}
      >
        {!shown.length ? <EmptyState icon={SearchX} title="Nothing matches">Look for another word, or in all of them.</EmptyState> : (
          <ul className="st-count">
            {shown.map((one) => (
              <li key={one.id} className={filled.includes(one) || half.includes(one) ? 'is-typed' : undefined} role="group" aria-label={one.name}>
                <div><strong>{one.name}</strong><span className="ui-small">{[one.kind, one.place, packInWords(one)].filter(Boolean).join(', ')}</span><span className="ui-small" aria-live="polite">{typed[one.id] && <StartSum item={one} form={typed[one.id]} />}</span></div>
                <div className="st-boxes"><StartBoxes item={one} box={box(one)} /></div>
              </li>
            ))}
          </ul>
        )}
      </Section>
      {filled.length + half.length > 0 && (
        <div className="ui-savebar">
          <Button variant="primary" busy={busy} onClick={save}>Save</Button>
          <Button disabled={busy} onClick={() => { setTyped({}); setProblem(''); setIsChecked(false); }}>Undo</Button>
          {problem ? <Notice tone="bad">{problem}</Notice> : <span className="ui-warn">{count(filled.length + half.length, 'item')} not saved yet</span>}
        </div>
      )}
    </div>
  );
}
