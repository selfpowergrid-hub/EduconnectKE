import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import './stores.css';
import { count, dayOf, kes, longDate } from '../../lib/format';
import { givenNow, givenRow, isEmptyGiven, leftAfter, loosely, newGiven, TAKERS, wrongInGiven } from '../../lib/issues';
import { aboutCost, DAYS, expectedInWords, expectedOf, mealName, neededBoxes, neededFor, outOf, peopleOf, rationInWords, weekdayOf, whyNotOut } from '../../lib/kitchen';
import { get } from '../../lib/saving';
import { amountInWords, inUnits, many, namesOf, quantityOf } from '../../lib/stores';
import { supabase } from '../../lib/supabase';
import { oneIssue } from '../../lib/useIssues';
import { useWindow } from '../../lib/useWindow';
import { Badge, Button, Choice, Field, IconButton, Notice, Section, Table, useToast } from '../../ui';
import NameField from './NameField';
import OutLine from './OutLine';

// The food of one day: who eats, what that takes, and what goes out of the store for it.
//   kitchen  of get_store_kitchen() for that day
//   items    of useStores()
//   takers   the places that get things, when someone may give out
// Nothing that the app fills in is kept in the form: only what someone typed over. So it follows when more is known.
export default function FoodForm({ kitchen, items, takers, school, day, mayEdit, onView, onSaved }) {
  const say = useToast();
  const [id] = useState(() => crypto.randomUUID()); // saving twice then makes one
  const { meals, given, counts } = kitchen;
  const { form, set, box, wrong, busy, isOpen, save } = useWindow({ open: true, start: { on: {}, people: {}, added: [], more: [], boxes: {}, lines: [], to: kitchen.to, taken_by: kitchen.last_by || '', book_no: '' } });
  const itemOf = (one) => items.find((item) => item.id === one);
  const isGiven = (meal) => given.some((one) => one.meal_id === meal.id);

  const rows = [
    ...meals.filter((meal) => !isGiven(meal) && (meal.days.includes(weekdayOf(day)) || form.added.includes(meal.id))).map((meal) => ({ meal, isMore: false, isOn: form.on[meal.id] ?? (form.added.includes(meal.id) || !kitchen.is_holiday) })),
    ...meals.filter((meal) => isGiven(meal) && form.more.includes(meal.id)).map((meal) => ({ meal, isMore: true, isOn: true })),
  ].map((row) => {
    const expected = expectedOf(row.meal, counts);
    const text = form.people[row.meal.id] ?? (row.isMore || !expected ? '' : String(expected));
    return { ...row, text, people: peopleOf(text) };
  });
  const ticked = rows.filter((row) => row.isOn);
  const needed = neededFor(ticked);
  const others = meals.filter((meal) => !isGiven(meal) && !rows.some((row) => row.meal.id === meal.id));
  const asLines = needed.map((one) => { const item = itemOf(one.item_id); return { one, item, line: { id: one.item_id, item: one.item_id, kit: '', ...(whyNotOut(item) ? { packs: '', loose: '' } : form.boxes[one.item_id] || neededBoxes(one, item)) } }; });
  const allLines = [...asLines.map(({ line }) => line), ...form.lines];
  const out = asLines.map(({ one, item }) => ({ item_id: one.item_id, name: one.name, n: outOf(one, item, form.boxes[one.item_id]) })).concat(form.lines.filter((line) => line.item).map((line) => ({ item_id: line.item, name: itemOf(line.item)?.name, n: givenNow(line, itemOf(line.item)) }))).filter((one) => one.n > 0);
  const about = aboutCost(out, items);
  const plates = ticked.reduce((sum, row) => sum + (row.people || 0), 0);
  const registers = ticked.filter((row) => !row.isMore && row.meal.eaters !== 'none').map((row) => counts[row.meal.eaters].unmarked);
  const unmarked = kitchen.keeps_registers && day <= dayOf() && Math.max(0, ...registers);
  const put = (key, one, value) => set({ [key]: { ...form[key], [one]: value } });
  const setLines = (lines) => set({ lines });

  const send = () => {
    const filled = form.lines.filter((line) => !isEmptyGiven(line));
    const inPeople = Object.fromEntries(ticked.filter((row) => !(row.people > 0 || (row.isMore && !row.people && !Number.isNaN(row.people)))).map((row) => [row.meal.id, 'Type how many.']));
    const inBoxes = Object.fromEntries(asLines.filter(({ line }) => !isEmptyGiven({ ...line, item: '' })).map(({ line, item }) => [line.id, givenNow(line, item) === 0 && ![line.packs, line.loose].some((text) => Number.isNaN(quantityOf(text))) ? {} : wrongInGiven(line, item, allLines, false)]).filter(([, found]) => Object.keys(found).length));
    const inLines = Object.fromEntries(filled.map((line) => [line.id, wrongInGiven(line, itemOf(line.item), allLines, false)]).filter(([, found]) => Object.keys(found).length));
    const has = (found) => Object.keys(found).length > 0;
    return save({
      found: {
        ...(!ticked.length && { meals: 'Tick the meal that it is for.' }), ...(has(inPeople) && { inPeople }), ...(has(inBoxes) && { inBoxes }), ...(has(inLines) && { inLines }),
        ...(!form.to.trim() && { to: 'Choose who gets it.' }),
        ...(has(inBoxes) || has(inLines) || has(inPeople) ? { lines: 'Look at the numbers again.' } : ticked.length > 0 && !out.length && { lines: 'Type what goes out.' }),
      },
      send: () => get(supabase.rpc('save_store_food', {
        p_school_id: school.id, p_id: id, p_food: { day, to: form.to, taken_by: form.taken_by, book_no: form.book_no },
        p_meals: ticked.map((row) => ({ meal_id: row.meal.id, people: row.people || 0, is_more: row.isMore })),
        p_lines: [...asLines.filter(({ line, item }) => item && givenNow(line, item) > 0).map(({ line, item }) => givenRow(line, item, false)), ...filled.map((line) => givenRow(line, itemOf(line.item), false))],
      })),
      find: () => oneIssue(school.id, id),
      done: async ({ answer, found }) => { await onSaved(id); say(`${(found || answer).siv_no} is saved.`); },
    });
  };

  return (
    <form className="st-item" noValidate onSubmit={(event) => { event.preventDefault(); send(); }}>
      {kitchen.is_holiday && !given.length && <Notice>By the term dates it is a holiday on this day, so {rows.some((row) => !row.isOn) ? 'no meal is ticked. Tick it when there is food all the same.' : 'look twice at how many eat.'}</Notice>}
      {given.length > 0 && (
        <Section title="Given out already">
          <Table
            label="Given out already" rows={given}
            columns={[
              { key: 'meal', label: 'Meal', render: (one) => <>{mealName(one)}{one.is_more && <span className="ui-small">more of it</span>}</> },
              { key: 'people', label: 'For', align: 'right', render: (one) => one.people || '–' },
              { key: 'voucher', label: 'Voucher', render: (one) => <button type="button" className="ui-link" onClick={() => onView(one.issue_id)}>{one.siv_no}</button> },
              ...(mayEdit ? [{ key: 'more', label: <span className="sr-only">Give more</span>, align: 'right', render: (one) => !one.is_more && meals.some((meal) => meal.id === one.meal_id) && !form.more.includes(one.meal_id) && <Button small disabled={busy} aria-label={`Give more for ${mealName(one)}`} onClick={() => set({ more: [...form.more, one.meal_id] })}>Give more</Button> }] : []),
            ]}
          />
        </Section>
      )}

      {(rows.length > 0 || !given.length || mayEdit) && (
        <Section title={given.length ? 'Still to give out' : 'Who eats'} description={rows.length > 0 && mayEdit ? 'The app counts who is here. Type another number when you know better.' : undefined}>
          {!rows.length && <p>{given.length ? 'Nothing more is on the menu for this day.' : `Nothing is on the menu for ${DAYS[weekdayOf(day) - 1]}.`}</p>}
          {rows.length > 0 && (
            <ol className="st-meals" aria-label="Meals">
              {rows.map((row) => <Meal key={`${row.meal.id} ${row.isMore}`} {...{ row, counts, mayEdit, busy }} wrong={wrong.inPeople?.[row.meal.id]} onTick={(isOn) => put('on', row.meal.id, isOn)} onPeople={(text) => put('people', row.meal.id, text)} onDrop={() => set({ more: form.more.filter((one) => one !== row.meal.id) })} />)}
            </ol>
          )}
          {wrong.meals && <Notice tone="bad">{wrong.meals}</Notice>}
          {unmarked > 0 && <Notice>{count(unmarked, 'learner is', 'learners are')} in no register of this day yet, and {unmarked === 1 ? 'counts' : 'count'} as here.</Notice>}
          {mayEdit && others.length > 0 && (
            <div className="ui-form">
              <Field as="select" label="Another meal of the menu" value="" disabled={busy} onChange={(event) => set({ added: [...form.added, event.target.value], on: { ...form.on, [event.target.value]: true } })}>
                <option value="" disabled>Choose</option>
                {others.map((meal) => <option key={meal.id} value={meal.id}>{mealName(meal)}</option>)}
              </Field>
            </div>
          )}
        </Section>
      )}

      {!mayEdit && needed.length > 0 && (
        <Section title="What it takes" description="By the ration in the menu.">
          <Table
            label="What it takes" rows={asLines.map(({ one, item }) => ({ ...one, id: one.item_id, item }))}
            columns={[
              { key: 'name', label: 'Item', render: (one) => one.name },
              { key: 'need', label: 'The ration', render: (one) => (one.item ? amountInWords(one.item, one.need) : inUnits(one.need, one.unit)) },
              { key: 'left', label: 'In store', render: (one) => (whyNotOut(one.item) ? <Badge tone="warn">{whyNotOut(one.item)}</Badge> : <>{amountInWords(one.item, one.item.quantity)}{one.need > one.item.quantity && <span className="fi-under"><Badge tone="warn">Not enough</Badge></span>}</>) },
            ]}
          />
        </Section>
      )}

      {mayEdit && ticked.length > 0 && (
        <Section title="What goes out" description="The app fills in the ration. Type over it when you weigh out more or less.">
          {needed.length > 0 && (
            <ol className="st-count st-food" aria-label="By the ration">
              {asLines.map(({ one, item, line }) => <Need key={one.item_id} {...{ one, item, line, busy }} lines={allLines} isTyped={!!form.boxes[one.item_id]} wrong={wrong.inBoxes?.[one.item_id] || {}} onChange={(values) => put('boxes', one.item_id, { packs: line.packs, loose: line.loose, ...values })} onReset={() => put('boxes', one.item_id, undefined)} />)}
            </ol>
          )}
          {form.lines.length > 0 && (
            <ol className="st-taken" aria-label="What else goes out">
              {form.lines.map((line, i) => (
                <OutLine
                  key={line.id} {...{ line, busy }} items={items.filter((item) => !needed.some((one) => one.item_id === item.id) || item.id === line.item)} item={itemOf(line.item)} lines={allLines} number={i + 1} wrong={wrong.inLines?.[line.id] || {}}
                  onChange={(values) => setLines(form.lines.map((each) => (each.id === line.id ? { ...each, ...values, ...('item' in values && { packs: '', loose: '' }) } : each)))} onRemove={() => setLines(form.lines.filter((each) => each.id !== line.id))}
                />
              ))}
            </ol>
          )}
          <div className="ui-actions"><Button small icon={Plus} disabled={busy} onClick={() => setLines([...form.lines, newGiven()])}>Something else too</Button></div>
          <div className="ui-form">
            <NameField label="Given to" other="Another place" maxLength={40} disabled={busy} options={namesOf(takers, TAKERS)} value={form.to} error={wrong.to} onChange={(to) => set({ to })} />
            <Field label="Taken by" placeholder="Who signs for it" maxLength={100} disabled={busy} {...box('taken_by')} />
            <Field label="Page in the signed book" placeholder="If you keep one" maxLength={40} disabled={busy} {...box('book_no')} />
          </div>
          {out.length > 0 && <p className="st-sum" aria-live="polite">{about.cost > 0 && <>About {kes(Math.round(about.cost))} at the last price{plates > 0 && `, ${kes(about.cost / plates)} for each plate`}. </>}{about.unpriced.length > 0 && <span className="ui-small">{about.unpriced.length === 1 ? `${about.unpriced[0]} has no price` : `${about.unpriced.length} items have no price`}, so {about.unpriced.length === 1 ? 'it is' : 'they are'} not in it.</span>}</p>}
          {day > dayOf() && <p className="ui-note">It is eaten on {longDate(day)}. It leaves the store today, so the voucher is of today.</p>}
          {day < dayOf() && <p className="ui-note">This is written in for {longDate(day)}.</p>}
          {wrong.lines && <Notice tone="bad">{wrong.lines}</Notice>}
          {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
          <div className="ui-actions"><Button type="submit" variant="primary" busy={busy}>{isOpen ? 'Save again' : 'Give it out'}</Button></div>
        </Section>
      )}
    </form>
  );
}

// One meal: a tick, and how many eat.
function Meal({ row, counts, mayEdit, busy, wrong, onTick, onPeople, onDrop }) {
  const { meal, isMore, isOn, text } = row;
  const name = mealName(meal);
  const note = <>{isMore ? 'More of it than was given out already.' : `${expectedInWords(meal, counts)}.`}<span className="st-line ui-small">For one: {rationInWords(meal.lines)}</span></>;
  return (
    <li className={isOn && mayEdit ? 'is-typed' : undefined} aria-label={isMore ? `More for ${name}` : name}>
      {mayEdit && !isMore ? <Choice type="checkbox" checked={isOn} disabled={busy} label={name} note={note} onChange={(event) => onTick(event.target.checked)} /> : <p className="st-meal"><strong>{isMore ? `More for ${name}` : name}</strong>{note}</p>}
      {isOn && mayEdit && (
        <div className="st-meal-people">
          <Field label={isMore ? 'For how many more' : 'How many eat'} aria-label={`${isMore ? 'For how many more' : 'How many eat'}: ${name}`} placeholder={isMore ? 'If anyone' : undefined} inputMode="numeric" autoComplete="off" maxLength={6} value={text} error={wrong} disabled={busy} onChange={(event) => onPeople(event.target.value)} />
          {isMore && <IconButton icon={X} label={`No more for ${name}`} disabled={busy} onClick={onDrop} />}
        </div>
      )}
    </li>
  );
}

// One item that the ration asks for, with how much of it goes out.
function Need({ one, item, line, lines, isTyped, wrong, busy, onChange, onReset }) {
  const why = whyNotOut(item);
  const ration = item ? amountInWords(item, one.need) : inUnits(one.need, one.unit);
  const box = (key) => ({ value: line[key], error: wrong[key], disabled: busy, autoComplete: 'off', inputMode: 'decimal', onChange: (event) => onChange({ [key]: event.target.value }) });
  const now = why ? 0 : givenNow(line, item);
  const left = why ? 0 : leftAfter(item, lines);
  return (
    <li aria-label={one.name}>
      <div>
        <strong>{one.name}</strong>
        <span className="ui-small">{one.need ? `The ration is ${ration}` : 'Type how much more'}{item?.pack && one.need >= item.pack_size && `: ${inUnits(one.need, one.unit)}`}</span>
      </div>
      {why ? <p><Badge tone="warn">{why}</Badge><span className="ui-small">None of it goes out.</span></p> : (
        <div className="st-boxes">
          {item.pack && <Field label={`Full ${many(item.pack)}`} aria-label={`Full ${many(item.pack)} of ${one.name}`} {...box('packs')} />}
          <Field label={loosely(item)} aria-label={`${loosely(item)} of ${one.name}`} {...box('loose')} />
          <p className="ui-small" aria-live="polite">
            {left < 0 ? <span className="ui-warn">There is only {amountInWords(item, item.quantity)}.</span> : now < one.need && item.quantity < one.need ? <span className="ui-warn">Not enough: there is only {amountInWords(item, item.quantity)}.</span> : <span className={item.low_at !== null && left <= item.low_at ? 'ui-warn' : undefined}>{left === 0 ? 'Nothing is left after this.' : `${amountInWords(item, left)} left after this${item.low_at !== null && left <= item.low_at ? ', so it is time to order' : ''}.`}</span>}
            {isTyped && one.need > 0 && <> <button type="button" className="ui-link" disabled={busy} onClick={onReset}>As the ration</button></>}
          </p>
        </div>
      )}
    </li>
  );
}
