import { useState } from 'react';
import './stores.css';
import { checkName, isGoing, isHere } from '../../lib/assets';
import { count } from '../../lib/format';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { oneAssetCheck } from '../../lib/useAssets';
import { useWindow } from '../../lib/useWindow';
import { Button, Dialog, Field, Notice, useToast } from '../../ui';

// The window to begin the yearly check: of the whole school, or of one room.
//   assets  of useAssets().   checks: of useAssetChecks(), to say what goes on already
//   onSaved (id) of the new check
export default function StartAssetCheck({ school, assets, checks, onClose, onSaved }) {
  const say = useToast();
  const [id] = useState(() => crypto.randomUUID()); // saving twice then makes one
  const { form, box, wrong, busy, isOpen, close, save } = useWindow({ open: true, onClose, start: { room: '', note: '' } });
  const here = assets.filter(isHere);
  const rooms = [...new Set(here.map((one) => one.room).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const some = here.filter((one) => !form.room || one.room === form.room);
  const going = checks.filter(isGoing);
  const send = () => save({
    send: () => get(supabase.rpc('start_store_asset_check', { p_school_id: school.id, p_id: id, p_room: form.room || null, p_note: form.note })),
    find: () => oneAssetCheck(school.id, id),
    done: async ({ answer, found }) => { say(`${(found || answer).check_no} is started.`); onSaved(id); },
  });
  return (
    <Dialog
      open title="Start a check" onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>{isOpen ? 'Start again' : 'Start'}</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      {going.length > 0 && <Notice>{going.map((one) => `${one.check_no}, the ${checkName(one).toLowerCase()},`).join(' and ')} {going.length === 1 ? 'is' : 'are'} not finished yet. A thing can be in one check at a time.</Notice>}
      <div className="ui-form">
        <Field as="select" label="Where" {...box('room')}><option value="">The whole school, room by room</option>{rooms.map((one) => <option key={one} value={one}>Only {one}</option>)}</Field>
        <Field label="Note" placeholder="Such as end of the year" maxLength={200} {...box('note')} />
      </div>
      <p>{count(some.length, 'line')} to look at{form.room ? '' : `, in ${count(rooms.length, 'room')}`}. Several people can work in it at once, each in another room.</p>
    </Dialog>
  );
}
