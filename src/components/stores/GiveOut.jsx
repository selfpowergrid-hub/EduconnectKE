import { useState } from 'react';
import { Plus } from 'lucide-react';
import '../sports/sports.css';
import './stores.css';
import { className, dayAfter, dayOf, kes, longDate } from '../../lib/format';
import { amountOf } from '../../lib/feeWork';
import { againOf, givenRow, isEmptyGiven, isPaysWrong, KINDS_OF_TAKER, newGiven, paysFor, TAKERS, wrongInGiven } from '../../lib/issues';
import { get } from '../../lib/saving';
import { byClass } from '../../lib/schoolLevels';
import { namesOf } from '../../lib/stores';
import { supabase } from '../../lib/supabase';
import { oneIssue } from '../../lib/useIssues';
import { useWindow } from '../../lib/useWindow';
import { Button, Dialog, Field, Notice, useToast } from '../../ui';
import FindLearner from '../sports/FindLearner';
import OutLine from './OutLine';

const PLACE = 'place ';
const OTHER = 'another';

// The classes to choose from: a class with streams also as a whole.
function classesOf(rows) {
  const levels = new Map();
  rows.forEach((one) => levels.set(one.level_id, [...(levels.get(one.level_id) || []), one]));
  return [...levels].flatMap(([level, some]) => {
    const streams = some.filter((one) => one.stream_id);
    return [{ id: `${level} `, level_id: level, stream: '', name: streams.length ? `${className(level)}, all of it` : className(level) }, ...streams.map((one) => ({ id: `${level} ${one.stream_id}`, level_id: level, stream: one.stream || '', name: className(level, one.stream) }))];
  }).sort(byClass);
}

// The window to give something out.
//   store   { items } of useStores()
//   people  of useTakers()
//   itemId  what goes out, when that is known
//   again   a voucher to type again, or to give the same again. isSame: the second of these, so for today
export default function GiveOut({ store, people, school, access, itemId, again, isSame, onClose, onSaved }) {
  const say = useToast();
  const { items } = store;
  const [id] = useState(() => crypto.randomUUID()); // saving twice then makes one
  const places = namesOf(people.takers.map((one) => one.name), TAKERS);
  const classes = classesOf(people.classes);
  const { form, box, set, wrong, busy, isOpen, close, save } = useWindow({
    open: true, onClose,
    start: () => {
      const kind = again?.to_kind;
      const lines = again ? againOf(again, items) : [];
      return {
        to: !again ? '' : kind === 'place' ? `${PLACE}${again.to}` : kind, name: '', staff: (kind === 'staff' && again.staff_id) || '', klass: kind === 'class' ? `${again.level_id} ${again.stream_id || ''}` : '', bus: (kind === 'bus' && again.bus_id) || '',
        learner: kind === 'learner' && again.student_id ? { student_id: again.student_id, name: again.to } : null,
        day: again && !isSame ? again.day : dayOf(), taken_by: again?.taken_by || '', offered: '', what_for: again?.what_for || '', book_no: (!isSame && again?.book_no) || '',
        lines: lines.length ? lines : [newGiven({ item: itemId || '', kit: people.kit_of[itemId] || '' })],
      };
    },
  });
  const [wrongLines, setWrongLines] = useState({});
  const kind = form.to.startsWith(PLACE) || form.to === OTHER ? 'place' : form.to;
  const isSports = kind === 'sports';
  const mayPay = kind === 'learner' && access.uses('finance');
  const itemOf = (line) => items.find((one) => one.id === line.item);
  const filled = form.lines.filter((line) => !isEmptyGiven(line));
  const missing = again ? again.lines.length - againOf(again, items).length : 0;
  const setLines = (lines) => { set({ lines }); setWrongLines({}); };
  const change = (line, values) => setLines(form.lines.map((one) => (one.id === line.id ? { ...one, ...values, ...('item' in values && { packs: '', loose: '', kit: people.kit_of[values.item] || '', pays: '', isPaysTyped: false }) } : one)));
  const payable = mayPay ? filled.reduce((sum, line) => sum + (amountOf(paysFor(line, itemOf(line))) || 0), 0) : 0;
  // Who took it the last time stands there, until someone types another name.
  const choose = (values, name = '') => set({ ...values, ...((!form.taken_by.trim() || form.taken_by === form.offered) && { taken_by: name, offered: name }) });
  const chooseTo = (to) => choose({ to, name: '', staff: '', klass: '', bus: '', learner: null }, people.takers.find((one) => `${PLACE}${one.name}` === to)?.last_by || '');

  const send = () => {
    const inLines = Object.fromEntries((filled.length ? filled : form.lines.slice(0, 1)).map((line) => [line.id, { ...wrongInGiven(line, itemOf(line), filled, isSports), ...(mayPay && isPaysWrong(paysFor(line, itemOf(line))) && { pays: 'Type an amount, or leave it empty.' }) }]).filter(([, found]) => Object.keys(found).length));
    setWrongLines(inLines);
    const [level, stream] = form.klass.split(' ');
    const found = {
      ...(!form.to && { to: 'Choose who gets it.' }),
      ...(form.to === OTHER && !form.name.trim() && { name: 'Type the name of the place.' }),
      ...(kind === 'staff' && !form.staff && { staff: 'Choose who gets it.' }), ...(kind === 'class' && !form.klass && { klass: 'Choose the class.' }),
      ...(kind === 'learner' && !form.learner && { learner: 'Choose the learner.' }), ...(kind === 'bus' && !form.bus && { bus: 'Choose the bus.' }),
      ...(!(form.day && form.day <= dayOf()) && { day: 'Today, or an earlier day.' }),
      ...(Object.keys(inLines).length && { lines: filled.length ? 'Look at the lines again.' : 'Type what goes out.' }),
    };
    return save({
      found,
      send: () => get(supabase.rpc('save_store_issue', {
        p_school_id: school.id, p_id: id,
        p_issue: {
          day: form.day, to_kind: kind, to: form.to === OTHER ? form.name : form.to.slice(PLACE.length), staff_id: form.staff || null, level_id: kind === 'class' ? level : null, stream_id: stream || null, student_id: form.learner?.student_id || null, bus_id: form.bus || null,
          taken_by: form.taken_by, what_for: form.what_for, book_no: form.book_no,
        },
        p_lines: filled.map((line) => givenRow(line, itemOf(line), isSports, mayPay)),
      })),
      find: () => oneIssue(school.id, id),
      done: async ({ answer, found: there }) => {
        await onSaved(id);
        say(`${(there || answer).siv_no} is saved.`);
      },
    });
  };

  return (
    <Dialog
      open className="ui-dialog-wide" title={!again ? 'Give out' : isSame ? 'Give the same again' : `Enter ${again.siv_no} again`} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>{isOpen ? 'Save again' : 'Save'}</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      {missing > 0 && <Notice tone="warn">{missing === 1 ? 'One item' : `${missing} items`} of {again.siv_no} {missing === 1 ? 'is' : 'are'} no longer used, so {missing === 1 ? 'it is' : 'they are'} not here.</Notice>}
      <div className="ui-form">
        <Field as="select" label="Who gets it" value={form.to} error={wrong.to} onChange={(event) => chooseTo(event.target.value)}>
          <option value="" disabled>Choose</option>
          <optgroup label="A place">{places.map((name) => <option key={name} value={`${PLACE}${name}`}>{name}</option>)}<option value={OTHER}>Another place…</option></optgroup>
          <optgroup label="Someone, or something else">{Object.entries(KINDS_OF_TAKER).filter(([key]) => (key === 'bus' ? people.buses.length > 0 : key === 'sports' ? people.has_sports : key === 'class' ? classes.length > 0 : true)).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</optgroup>
        </Field>
        {form.to === OTHER && <Field label="Name of the place" placeholder="Such as School farm" maxLength={40} {...box('name')} />}
        {kind === 'staff' && <Field as="select" label="Member of staff" {...box('staff')} onChange={(event) => choose({ staff: event.target.value }, people.staff.find((one) => one.id === event.target.value)?.name)}><option value="" disabled>Choose</option>{people.staff.map((one) => <option key={one.id} value={one.id}>{one.name}{one.job && `, ${one.job}`}</option>)}</Field>}
        {kind === 'class' && <Field as="select" label="Class" {...box('klass')}><option value="" disabled>Choose</option>{classes.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</Field>}
        {kind === 'bus' && <Field as="select" label="Bus" {...box('bus')}><option value="" disabled>Choose</option>{people.buses.map((one) => <option key={one.id} value={one.id}>{one.name}, {one.plate}</option>)}</Field>}
        <Field label="Day" type="date" min={dayAfter(dayOf(), -365)} max={dayOf()} {...box('day')} />
        <Field label="Taken by" placeholder="Who signs for it" maxLength={100} {...box('taken_by')} />
        <Field label="What for" placeholder={kind === 'bus' ? 'Such as a new battery' : 'Such as supper'} maxLength={200} {...box('what_for')} />
        <Field label="Page in the signed book" placeholder="If you keep one" maxLength={40} {...box('book_no')} />
      </div>
      {kind === 'learner' && <FindLearner who={form.learner} schoolId={school.id} error={wrong.learner} by="find_store_learners" onChoose={(learner) => choose({ learner }, learner?.name)} />}
      {form.day && form.day < dayOf() && <p className="ui-note">This is written in for {longDate(form.day)}.</p>}
      {isSports && <p className="ui-note">{people.kits.length ? 'Say what a thing is in Sports, and it is added to the kit there.' : 'Sports has no kinds of kit yet. Add them there first when these should be counted as kit.'}</p>}

      <ol className="st-taken" aria-label="What goes out">
        {form.lines.map((line, i) => <OutLine key={line.id} {...{ line, items, busy }} item={itemOf(line)} lines={form.lines} number={i + 1} kits={isSports ? people.kits : []} mayPay={mayPay} wrong={wrongLines[line.id] || {}} onChange={(values) => change(line, values)} onRemove={form.lines.length > 1 ? () => setLines(form.lines.filter((one) => one.id !== line.id)) : null} />)}
      </ol>
      <div className="ui-actions"><Button small icon={Plus} onClick={() => setLines([...form.lines, newGiven()])}>Add a line</Button></div>
      {payable > 0 && <p aria-live="polite"><strong>{kes(payable)}</strong> goes to Finance, who puts it on the invoice of {form.learner?.name || 'the learner'}.</p>}
      {wrong.lines && <Notice tone="bad">{wrong.lines}</Notice>}
    </Dialog>
  );
}
