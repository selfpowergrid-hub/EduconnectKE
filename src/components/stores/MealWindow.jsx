import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import './stores.css';
import { kes } from '../../lib/format';
import { aboutCost, DAYS, daysInWords, EATERS, filledParts, forOneLabel, mealForm, mealRow, newPart, partRow, TIMES, wrongInMeal } from '../../lib/kitchen';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useWindow } from '../../lib/useWindow';
import { Button, Choice, Dialog, Field, IconButton, Notice, useToast } from '../../ui';

const WEEK = [1, 2, 3, 4, 5, 6, 7];

// The window of one meal of the menu: when it is eaten, who eats it, and what one person gets.
//   meal    the one to change, or null.   isCopy: a new one that begins like it
//   items   of useStores()
export default function MealWindow({ meal, isCopy, items, school, onClose, onSaved }) {
  const say = useToast();
  const [id] = useState(() => (meal && !isCopy ? meal.id : crypto.randomUUID())); // saving twice then makes one
  const { form, box, set, wrong, busy, close, save } = useWindow({ open: true, onClose, start: () => mealForm(meal, isCopy) });
  const itemOf = (line) => items.find((one) => one.id === line.item);
  const there = items.filter((one) => one.is_active || form.lines.some((line) => line.item === one.id));
  const kinds = [...new Set(there.map((one) => one.kind))].sort((a, b) => (b === 'Food') - (a === 'Food') || a.localeCompare(b));
  const right = filledParts(form).filter((line) => itemOf(line) && partRow(line, items).per_head > 0);
  const costOf = (lines) => aboutCost(lines.map((line) => ({ item_id: line.item, name: itemOf(line).name, n: partRow(line, items).per_head })), items);
  const { cost, unpriced } = costOf(right);
  const setDays = (days) => set({ days });
  const change = (line, values) => set({ lines: form.lines.map((one) => (one.id === line.id ? { ...one, ...values } : one)) });
  const send = () => {
    const { found, inLines } = wrongInMeal(form, items);
    return save({
      found: { ...found, ...(Object.keys(inLines).length && { inLines }) },
      send: () => get(supabase.rpc('save_store_meal', { p_school_id: school.id, p_id: id, p_meal: mealRow(form), p_lines: filledParts(form).map((line) => partRow(line, items)) })),
      done: async () => { await onSaved(); say(meal && !isCopy ? 'Saved.' : `${form.name.trim()} is in the menu.`); onClose(); },
    });
  };
  return (
    <Dialog
      open className="ui-dialog-wide" title={!meal ? 'Add a meal' : isCopy ? `Another meal like ${meal.name}` : `Change ${meal.name}`} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>Save</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <div className="ui-form">
        <Field as="select" label="Time" {...box('time')}><option value="" disabled>Choose</option>{Object.entries(TIMES).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</Field>
        <Field label="What there is" placeholder="Such as Githeri" maxLength={60} {...box('name')} />
        <Field as="select" label="Who eats it" {...box('eaters')}><option value="" disabled>Choose</option>{Object.entries(EATERS).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</Field>
        <Field label={form.eaters === 'none' ? 'How many of the staff' : 'And how many of the staff'} inputMode="numeric" placeholder="Such as 12" maxLength={4} {...box('staff')} />
      </div>
      <fieldset className="st-asked">
        <legend>On which days</legend>
        <div className="st-days">{WEEK.map((n) => <Choice key={n} type="checkbox" label={DAYS[n - 1]} checked={form.days.includes(n)} disabled={busy} onChange={(event) => setDays(event.target.checked ? [...form.days, n] : form.days.filter((one) => one !== n))} />)}</div>
        <p className="st-days-all"><button type="button" className="ui-link" disabled={busy} onClick={() => setDays(WEEK)}>Every day</button><button type="button" className="ui-link" disabled={busy} onClick={() => setDays(WEEK.slice(0, 5))}>Monday to Friday</button>{form.days.length > 0 && <button type="button" className="ui-link" disabled={busy} onClick={() => setDays([])}>None</button>}<span className="ui-small">{form.days.length ? daysInWords(form.days) : 'Without a day it waits in the list, to choose when it is needed'}.</span></p>
      </fieldset>
      <fieldset className="st-asked">
        <legend>What one person gets</legend>
        <ol className="st-parts">
          {form.lines.map((line, i) => {
            const item = itemOf(line);
            const name = item?.name || `line ${i + 1}`;
            const isRight = right.includes(line);
            const own = isRight && costOf([line]);
            const mistakes = wrong.inLines?.[line.id] || {};
            return (
              <li key={line.id} aria-label={name}>
                <Field as="select" label="Item" value={line.item} error={mistakes.item} disabled={busy} onChange={(event) => change(line, { item: event.target.value })}>
                  <option value="" disabled>Choose</option>
                  {kinds.map((kind) => <optgroup key={kind} label={kind}>{there.filter((one) => one.kind === kind).map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</optgroup>)}
                </Field>
                <Field label={forOneLabel(item)} placeholder="150, or 1/4" autoComplete="off" maxLength={12} value={line.amount} error={mistakes.amount} disabled={busy} onChange={(event) => change(line, { amount: event.target.value })} />
                <p className="ui-small">{own ? own.unpriced.length ? 'No price yet' : kes(own.cost) : ''}</p>
                {form.lines.length > 1 && <IconButton icon={X} label={`Remove ${name}`} disabled={busy} onClick={() => set({ lines: form.lines.filter((one) => one.id !== line.id) })} />}
              </li>
            );
          })}
        </ol>
      </fieldset>
      <div className="ui-actions"><Button small icon={Plus} disabled={busy} onClick={() => set({ lines: [...form.lines, newPart()] })}>Add a line</Button></div>
      {wrong.lines && <Notice tone="bad">{wrong.lines}</Notice>}
      {right.length > 0 && <p className="st-sum" aria-live="polite">{cost > 0 && `${kes(cost)} for one, at the last price. `}{unpriced.length > 0 && <span className="ui-small">{unpriced.join(', ')}: the price is not known.</span>}</p>}
      <p className="ui-note">An item that is missing here is added under Stock first. What is counted in kg is typed in grams, and litres in millilitres. One loaf for four people is 1/4.</p>
    </Dialog>
  );
}
