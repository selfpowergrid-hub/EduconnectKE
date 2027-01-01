import { useState } from 'react';
import './stores.css';
import { givenNow, loosely } from '../../lib/issues';
import { get } from '../../lib/saving';
import { amountInWords, inUnits, isUncounted, many } from '../../lib/stores';
import { askedBoxes, byNeed, isShort, isWaitedFor, isWanting, lastsInWords, missingFor, spanFor, spansOf, termInWords, rateInWords, waitedInWords, wrongInAsked } from '../../lib/requests';
import { supabase } from '../../lib/supabase';
import { oneRequest } from '../../lib/useRequests';
import { useWindow } from '../../lib/useWindow';
import { Button, Choice, Dialog, Field, Notice, useToast } from '../../ui';

const MOST = 6; // of those that only end before the term does

// The window to ask for things: what is low can be ticked, and the app says how much is missing.
//   store   { items, term } of useStores()
//   itemId  what is ticked already, when that is known
export default function AskWindow({ store, school, itemId, onClose, onSaved }) {
  const say = useToast();
  const { items, term } = store;
  const spans = spansOf(term);
  const [id] = useState(() => crypto.randomUUID()); // saving twice then makes one
  const [isAll, setIsAll] = useState(false);
  const itemOf = (one) => items.find((item) => item.id === one);
  const { form, box, set, wrong, busy, isOpen, close, save } = useWindow({
    open: true, onClose,
    start: () => {
      const span = spanFor(term);
      const item = itemOf(itemId);
      return { span, note: '', lines: item ? { [item.id]: askedBoxes(item, spans.find((one) => one.id === span).days) } : {}, added: item ? [item.id] : [] };
    },
  });
  const [wrongLines, setWrongLines] = useState({});
  const { days } = spans.find((one) => one.id === form.span);

  const used = items.filter((one) => one.is_active);
  const low = used.filter(isWanting).sort(byNeed);
  const short = used.filter((one) => !isWanting(one) && isShort(one, term)).sort(byNeed);
  const isListed = (one) => low.includes(one) || short.includes(one);
  const others = form.added.map(itemOf).filter((one) => one && !isListed(one));
  const setLines = (lines, more) => { set({ lines, ...more }); setWrongLines({}); };
  const tick = (item, isOn) => { const { [item.id]: _, ...rest } = form.lines; setLines(isOn ? { ...rest, [item.id]: askedBoxes(item, days) } : rest); };
  // What someone typed stays. The rest follows the time that is chosen.
  const chooseSpan = (span) => { const next = spans.find((one) => one.id === span).days; setLines(Object.fromEntries(Object.entries(form.lines).map(([key, line]) => [key, line.isTyped ? line : askedBoxes(itemOf(key), next)])), { span }); };
  const ticked = [...low, ...short, ...others].filter((one) => form.lines[one.id]);

  const send = () => {
    const inLines = Object.fromEntries(ticked.map((item) => [item.id, wrongInAsked(form.lines[item.id], item)]).filter(([, found]) => Object.keys(found).length));
    setWrongLines(inLines);
    return save({
      found: { ...(!ticked.length && { lines: 'Tick what is to be ordered.' }), ...(Object.keys(inLines).length && { lines: 'Look at the amounts again.' }) },
      send: () => get(supabase.rpc('save_store_request', { p_school_id: school.id, p_id: id, p_note: form.note, p_lines: ticked.map((item) => ({ item_id: item.id, quantity: givenNow(form.lines[item.id], item) })) })),
      find: () => oneRequest(school.id, id),
      done: async ({ answer, found: there }) => {
        await onSaved(id);
        say(`${(there || answer).req_no} is saved.`);
      },
    });
  };
  const list = (title, rows) => (
    <fieldset className="st-asked">
      <legend>{title}</legend>
      <ol>{rows.map((item) => <Line key={item.id} {...{ item, days, busy }} line={form.lines[item.id]} wrong={wrongLines[item.id] || {}} onTick={(isOn) => tick(item, isOn)} onChange={(values) => setLines({ ...form.lines, [item.id]: { ...form.lines[item.id], ...values, isTyped: true } })} />)}</ol>
    </fieldset>
  );
  const shown = isAll ? short : short.filter((one, i) => i < MOST || form.lines[one.id]);
  return (
    <Dialog
      open className="ui-dialog-wide" title="Ask to order" onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>{isOpen ? 'Save again' : ticked.length ? `Ask for ${ticked.length === 1 ? '1 item' : `${ticked.length} items`}` : 'Ask for them'}</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <div className="ui-form">
        <Field as="select" label="It should be enough for" value={form.span} disabled={busy} onChange={(event) => chooseSpan(event.target.value)}>{spans.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</Field>
        <Field label="Note for whoever orders" placeholder="Such as: needed before visiting day" maxLength={300} {...box('note')} />
      </div>
      {low.length > 0 && list('Running low', low)}
      {short.length > 0 && list(`Not enough until the end of ${termInWords(term)}`, shown)}
      {shown.length < short.length && <div className="ui-actions"><Button small onClick={() => setIsAll(true)}>Show {short.length - shown.length} more</Button></div>}
      {others.length > 0 && list('Also', others)}
      {!low.length && !short.length && !others.length && <p>Nothing is running low. You can still ask for something:</p>}
      <div className="ui-form">
        <Field as="select" label="Add something else" value="" disabled={busy} onChange={(event) => { const item = itemOf(event.target.value); setLines({ ...form.lines, [item.id]: askedBoxes(item, days) }, { added: [...form.added, item.id] }); }}>
          <option value="" disabled>Choose an item</option>
          {used.filter((one) => !isListed(one) && !form.added.includes(one.id)).map((one) => <option key={one.id} value={one.id}>{one.name}, {isUncounted(one) ? 'not counted yet' : amountInWords(one, one.quantity)}</option>)}
        </Field>
      </div>
      {wrong.lines && <Notice tone="bad">{wrong.lines}</Notice>}
    </Dialog>
  );
}

// One item: a tick, and how much.
function Line({ item, line, days, wrong, busy, onTick, onChange }) {
  const box = (key) => ({ value: line[key], error: wrong[key], disabled: busy, autoComplete: 'off', onChange: (event) => onChange({ [key]: event.target.value }) });
  const until = item.quantity > 0 && lastsInWords(item);
  const note = [
    isUncounted(item) ? 'Not counted yet' : item.quantity === 0 ? 'Nothing left' : `${amountInWords(item, item.quantity)} left`,
    until && `lasts ${item.days === 0 ? 'less than a day' : item.until ? `until ${until}` : 'more than a year'} at ${rateInWords(item)}`,
  ].filter(Boolean).join(', ');
  const now = line ? givenNow(line, item) : 0;
  const missing = missingFor(item, days);
  return (
    <li className={line ? 'is-typed' : undefined}>
      <Choice type="checkbox" checked={!!line} disabled={busy} onChange={(event) => onTick(event.target.checked)} label={item.name} note={<>{note}.{isWaitedFor(item) && <span className="st-line ui-warn">{waitedInWords(item)} already.</span>}</>} />
      {line && (
        <div className="st-asked-boxes">
          {item.pack && <Field label={`Full ${many(item.pack)}`} inputMode="decimal" aria-label={`Full ${many(item.pack)} of ${item.name}`} {...box('packs')} />}
          <Field label={loosely(item)} inputMode="decimal" aria-label={`${loosely(item)} of ${item.name}`} {...box('loose')} />
          <p className="ui-small" aria-live="polite">{now > 0 ? (item.pack && now >= item.pack_size ? inUnits(now, item.unit) : '') : missing === 0 ? 'There is enough for that time.' : missing === null ? 'The app does not know yet how much is used.' : ''}</p>
        </div>
      )}
    </li>
  );
}
