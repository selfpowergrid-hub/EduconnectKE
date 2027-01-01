import { useState } from 'react';
import './stores.css';
import { brokenAmong, placeInWords, ROOMS, wrongInMove } from '../../lib/assets';
import { dayAfter, dayOf } from '../../lib/format';
import { get } from '../../lib/saving';
import { namesOf, quantityOf } from '../../lib/stores';
import { supabase } from '../../lib/supabase';
import { useWindow } from '../../lib/useWindow';
import { Button, Dialog, Field, Notice, useToast } from '../../ui';
import NameField from './NameField';

// The window to bring something to another room, or to give it to someone else. Of many on one line, some can go.
//   register  of useAssets()
// onSaved gets the id of what was moved: of the new line, when it was only some of them.
export default function MoveAsset({ asset, register, school, onClose, onSaved }) {
  const say = useToast();
  const [id] = useState(() => crypto.randomUUID()); // saving twice then moves them once
  const { form, box, set, wrong, busy, close, save } = useWindow({ open: true, onClose, start: { quantity: String(asset.quantity), broken: '', room: asset.room || '', holder: asset.holder || '', day: dayOf(), note: '' } });
  const name = (key) => ({ value: form[key], error: wrong[key], onChange: (value) => set({ [key]: value }) });
  const today = dayOf();
  const n = quantityOf(form.quantity);
  const isPart = n >= 1 && n < asset.quantity;
  const asksBroken = isPart && asset.broken > 0;
  const send = () => save({
    found: wrongInMove(form, asset, today),
    send: () => get(supabase.rpc('move_store_asset', { p_school_id: school.id, p_id: asset.id, p_new_id: id, p_day: form.day, p_quantity: isPart ? n : null, p_broken: asksBroken ? quantityOf(form.broken) || 0 : null, p_room: form.room, p_holder: form.holder, p_note: form.note })),
    done: async ({ answer }) => { await onSaved(answer.id); say(isPart ? `${n} are moved. They have the number ${answer.asset_no} now.` : 'Saved.'); },
  });
  return (
    <Dialog
      open title={`Move ${asset.name}`} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>Save</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <p>{asset.asset_no}, now in {asset.room ? asset.room : placeInWords(asset).toLowerCase()}.</p>
      <div className="ui-form">
        {asset.quantity > 1 && <Field label={`How many of the ${asset.quantity}`} inputMode="numeric" {...box('quantity')} />}
        {asksBroken && <Field label="Of those, broken" inputMode="numeric" placeholder={String(brokenAmong(asset, n)[0])} {...box('broken')} />}
        <NameField label="To which room" none="Not said" isOptional other="Another room" maxLength={60} options={namesOf(register.rooms.map((one) => one.name), ROOMS)} {...name('room')} />
        <NameField label="Who answers for it" none="Nobody in particular" isOptional other="Someone else" maxLength={80} options={register.people} {...name('holder')} />
        <Field label="Day" type="date" min={dayAfter(today, -365)} max={today} {...box('day')} />
        <Field label="Note" placeholder="Such as for the exams" maxLength={200} {...box('note')} />
      </div>
      {isPart && <p className="ui-note">They become a line of their own, with a new number. {asset.quantity - n} stay on {asset.asset_no}.</p>}
    </Dialog>
  );
}
