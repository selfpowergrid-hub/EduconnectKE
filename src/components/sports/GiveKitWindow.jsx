import { useState } from 'react';
import { PackageOpen } from 'lucide-react';
import { className, count, dayOf } from '../../lib/format';
import { get } from '../../lib/saving';
import { sportYear } from '../../lib/sports';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { useSendId } from '../../lib/useSendId';
import { useWindow } from '../../lib/useWindow';
import { Badge, Button, Dialog, Field, Notice, useToast, Waiting } from '../../ui';
import FindLearner from './FindLearner';

const TO = [{ id: 'squad', label: 'A squad' }, { id: 'learner', label: 'A learner' }, { id: 'staff', label: 'Staff' }];
const isCount = (text) => /^\d{1,4}$/.test(text.trim()) && Number(text) > 0;

// Kit goes to a squad, to one learner, or to a coach with the balls. One kind at a time.
//   data  what get_sports_kit() gave
export default function GiveKitWindow({ data, school, onClose, onSaved }) {
  const say = useToast();
  const [idFor, arrived] = useSendId();
  const { form, box, set, wrong, busy, close, save } = useWindow({
    open: true, onClose,
    start: () => ({ kit: '', to: data.squads.length ? 'squad' : 'learner', squad: '', ticked: null, numbers: {}, who: null, staff: '', quantity: '1', number: '', day: dayOf(), due: '', note: '' }),
  });
  const kinds = data.kit.filter((one) => one.is_active);
  const kit = kinds.find((one) => one.id === form.kit);
  const store = kit ? kit.held - kit.out : 0;
  // The squads of the sport of this kit first: a rugby jersey seldom goes to the netball team.
  const squads = kit?.sport_id ? [...data.squads.filter((one) => one.sport_id === kit.sport_id), ...data.squads.filter((one) => one.sport_id !== kit.sport_id)] : data.squads;

  const [squad, setSquad] = useState(null);
  const members = useLoad(form.to === 'squad' && form.squad ? form.squad : null, () => get(supabase.rpc('get_sports_squad', { p_school_id: school.id, p_squad_id: form.squad, p_year: sportYear() })), setSquad);
  const here = squad?.id === form.squad ? squad : null;
  const [staff, setStaff] = useState(null);
  const people = useLoad(form.to === 'staff' ? school.id : null, () => get(supabase.rpc('get_sports_kit_staff', { p_school_id: school.id })), setStaff);

  const has = (student) => data.out.filter((one) => one.kit_id === form.kit && one.student_id === student).reduce((sum, one) => sum + one.quantity, 0);
  // Nobody ticked anything yet: everyone who has none of it.
  const ticked = form.ticked || (here ? here.members.filter((one) => !has(one.student_id)).map((one) => one.student_id) : []);
  const flip = (id) => set({ ticked: ticked.includes(id) ? ticked.filter((one) => one !== id) : [...ticked, id] });
  const chosen = here ? here.members.filter((one) => ticked.includes(one.student_id)) : [];
  const lines = form.to === 'squad' ? chosen.map((one) => ({ student_id: one.student_id, quantity: 1, number: (form.numbers[one.student_id] || '').trim() || null }))
    : [{ ...(form.to === 'learner' ? { student_id: form.who?.student_id } : { staff_id: form.staff }), quantity: Number(form.quantity) || 0, number: form.number.trim() || null }];
  const many = lines.reduce((sum, one) => sum + one.quantity, 0);

  const send = () => {
    const values = { kit_id: form.kit, squad_id: form.to === 'squad' ? form.squad : '', given_on: form.day, due_on: form.due, note: form.note };
    const twice = lines.map((one) => one.number?.toLowerCase()).filter(Boolean).find((one, i, all) => all.indexOf(one) !== i);
    save({
      found: {
        ...(!kit && { kit: 'Choose the kit.' }),
        ...(form.to === 'squad' && !form.squad && { squad: 'Choose the squad.' }),
        ...(form.to === 'squad' && form.squad && !here && { members: 'The members have not loaded yet.' }),
        ...(form.to === 'squad' && here && !chosen.length && { members: 'Tick at least one learner.' }),
        ...(twice && { members: `Number ${twice} is there twice.` }),
        ...(form.to === 'learner' && !form.who && { who: 'Choose the learner.' }),
        ...(form.to === 'staff' && !form.staff && { staff: 'Choose who gets it.' }),
        ...(form.to !== 'squad' && !isCount(form.quantity) && { quantity: 'Type how many.' }),
        ...(form.to !== 'squad' && form.number.trim() && Number(form.quantity) > 1 && { number: 'A piece with a number is given one at a time.' }),
        ...(kit && many > store && { [form.to === 'squad' ? 'members' : 'quantity']: store ? `Only ${store} in the store, and this is ${many}.` : 'None is in the store.' }),
        ...(!form.day && { day: 'Choose the day.' }), ...(form.day > dayOf() && { day: 'That day has not come yet.' }),
        ...(form.due && form.day && form.due < form.day && { due: 'That is before it is given.' }),
      },
      send: () => get(supabase.rpc('give_sport_kit', { p_school_id: school.id, p_id: idFor({ values, lines }), p_values: values, p_lines: lines })).catch(async (error) => { if (error.hint === 'changed') await onSaved(); throw error; }),
      done: async ({ answer }) => { arrived(); await onSaved(); say(`${count(answer, 'piece')} given out: ${kit.name}.`); onClose(); },
    });
  };

  return (
    <Dialog
      open className="ui-dialog-wide" title="Give out kit" onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" icon={PackageOpen} busy={busy}>{kit && many > 0 ? `Give out ${many}` : 'Give out'}</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <Field as="select" label="Kit" hint={kit ? `${store} in the store.` : undefined} {...box('kit')} onChange={(event) => set({ kit: event.target.value, ticked: null })}>
        <option value="">Choose</option>
        {kinds.map((one) => <option key={one.id} value={one.id}>{[one.sport, one.name].filter(Boolean).join(', ')} ({one.held - one.out} in the store)</option>)}
      </Field>
      <div className="sp-yesno" role="radiogroup" aria-label="Who gets it">
        {TO.map((one) => <label key={one.id} className="sp-chip"><input type="radio" name="to" checked={form.to === one.id} onChange={() => set({ to: one.id })} />{one.label}</label>)}
      </div>
      {form.to === 'squad' && (
        <>
          <Field as="select" label="Squad" {...box('squad')} onChange={(event) => set({ squad: event.target.value, ticked: null, numbers: {} })}>
            <option value="">Choose</option>
            {squads.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
          </Field>
          {form.squad && !here && <Waiting label="Loading the members" rows={4} failed={members.status === 'failed'} onRetry={members.reload}>The members did not load.</Waiting>}
          {wrong.members && <Notice tone="bad">{wrong.members}</Notice>}
          {here && (!here.members.length ? <p>This squad has no members yet.</p> : (
            <div className="sp-part">
              <div className="sp-pick-head">
                <p>{count(chosen.length, 'learner')} ticked. Each gets one.</p>
                <Button small variant="quiet" onClick={() => set({ ticked: chosen.length === here.members.length ? [] : here.members.map((one) => one.student_id) })}>{chosen.length === here.members.length ? 'Untick all' : 'Tick all'}</Button>
              </div>
              <ul className="sp-rows sp-sheet" aria-label="Members">
                {here.members.map((one) => (
                  <li key={one.student_id}>
                    <label className="sp-tick"><input type="checkbox" checked={ticked.includes(one.student_id)} onChange={() => flip(one.student_id)} /><span><strong>{one.name}</strong><span className="ui-small">{[one.adm_no, className(one.level_id, one.stream)].filter(Boolean).join(', ')}</span>{has(one.student_id) > 0 && <Badge tone="info">Has {has(one.student_id)} already</Badge>}</span></label>
                    {ticked.includes(one.student_id) && <span className="sp-marks"><label className="sp-numbered">Number<input className="ui-input" aria-label={`Number on the kit of ${one.name}`} maxLength={20} autoComplete="off" value={form.numbers[one.student_id] || ''} onChange={(event) => set({ numbers: { ...form.numbers, [one.student_id]: event.target.value } })} /></label></span>}
                  </li>
                ))}
              </ul>
              <p className="ui-small">The number is the one on a jersey or a racquet. Leave it empty when there is none.</p>
            </div>
          ))}
        </>
      )}
      {form.to === 'learner' && <FindLearner who={form.who} schoolId={school.id} error={wrong.who} onChoose={(who) => set({ who })} />}
      {form.to === 'staff' && (!staff ? <Waiting label="Loading the staff" rows={2} failed={people.status === 'failed'} onRetry={people.reload}>The staff did not load.</Waiting> : (
        <Field as="select" label="Member of staff" {...box('staff')}>
          <option value="">Choose</option>
          {staff.map((one) => <option key={one.id} value={one.id}>{[one.name, one.job].filter(Boolean).join(', ')}</option>)}
        </Field>
      ))}
      <div className="ui-form">
        {form.to !== 'squad' && <Field label="How many" inputMode="numeric" {...box('quantity')} />}
        {form.to !== 'squad' && <Field label="Number on it" hint="If it has one." maxLength={20} {...box('number')} />}
        <Field label="Given on" type="date" max={dayOf()} {...box('day')} />
        <Field label="Back by" type="date" hint="Leave it empty if no day was said." {...box('due')} />
      </div>
      <Field label="Note" placeholder="Such as for the county games" maxLength={200} {...box('note')} />
    </Dialog>
  );
}
