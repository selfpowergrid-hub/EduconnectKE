import { useState } from 'react';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { JOBS } from '../../lib/transport';
import { useLoad } from '../../lib/useLoad';
import { useWindow } from '../../lib/useWindow';
import { Button, Dialog, Field, Notice, useAsk, useToast, Waiting } from '../../ui';

// The window to put someone of the staff in the crew, or to change what they do.
//   member  the one to change, or null
export default function CrewWindow({ member, setup, school, onClose, onSaved }) {
  const say = useToast();
  const ask = useAsk();
  const { form, box, wrong, busy, close, save } = useWindow({
    open: true, onClose,
    start: () => ({ staff_id: member?.staff_id || '', job: member?.job || '', bus_id: member?.bus_id || '', licence_no: member?.licence_no || '', licence_until: member?.licence_until || '', badge_no: member?.badge_no || '', badge_until: member?.badge_until || '' }),
  });
  const [staff, setStaff] = useState([]);
  const load = useLoad(member ? null : school.id, () => get(supabase.rpc('get_transport_staff', { p_school_id: school.id })), setStaff);
  const buses = setup.buses.filter((one) => one.is_active);
  const there = form.job && form.bus_id && buses.find((one) => one.id === form.bus_id)?.[form.job];
  const other = there && there.id !== form.staff_id ? there : null;
  const name = member?.name || staff.find((one) => one.id === form.staff_id)?.name;
  const send = (values) => save({
    found: values === null ? {} : { ...(!form.staff_id && { staff_id: 'Choose who it is.' }), ...(!form.job && { job: 'Choose what they do.' }) },
    send: () => get(supabase.rpc('save_transport_crew', { p_school_id: school.id, p_staff_id: form.staff_id, p_values: values })),
    done: async ({ answer }) => {
      await onSaved();
      say(values === null ? `${name} is no longer in the crew.` : answer.freed ? `${name} is saved. ${answer.freed} has no bus now.` : `${name} is saved.`);
      onClose();
    },
  });
  const remove = async () => {
    if (await ask({ title: `Take ${name} out of the crew?`, action: 'Take out', danger: true, body: 'They stay on the staff list. Their licence and badge are removed from here.' })) send(null);
  };
  return (
    <Dialog
      open className="ui-dialog-wide" title={member ? member.name : 'Add to the crew'} onClose={close} onSubmit={() => send({ job: form.job, bus_id: form.bus_id, licence_no: form.licence_no, licence_until: form.licence_until, badge_no: form.badge_no, badge_until: form.badge_until })}
      footer={<><Button type="submit" variant="primary" busy={busy} disabled={!member && load.status !== 'ready'}>Save</Button><Button disabled={busy} onClick={close}>Cancel</Button>{member && <Button variant="quiet" disabled={busy} onClick={remove}>Take out of the crew</Button>}</>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      {!member && load.status !== 'ready' ? <Waiting label="Loading the staff" rows={3} failed={load.status === 'failed'} onRetry={load.reload}>The staff did not load.</Waiting> : (
        <>
          <div className="ui-form">
            {!member && (
              <Field as="select" label="Who" {...box('staff_id')}>
                <option value="">Choose from the staff</option>
                {staff.map((one) => <option key={one.id} value={one.id}>{one.name}{one.job ? `, ${one.job}` : ''}</option>)}
              </Field>
            )}
            <Field as="select" label="What they do" {...box('job')}>
              <option value="">Choose</option>
              {Object.entries(JOBS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </Field>
            <Field as="select" label="Bus" {...box('bus_id')}>
              <option value="">None now</option>
              {buses.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
            </Field>
          </div>
          {!member && !staff.length && <Notice>Everyone on the staff list is in the crew already. Add someone new in People, Staff.</Notice>}
          {other && <Notice tone="warn">{other.name} is the {JOBS[form.job].toLowerCase()} of this bus now. If you save, they have no bus.</Notice>}
          <div className="ui-form">
            {form.job === 'driver' && <Field label="Driving licence number" {...box('licence_no')} />}
            {form.job === 'driver' && <Field label="Licence runs out on" type="date" {...box('licence_until')} />}
            <Field label="PSV badge number" {...box('badge_no')} />
            <Field label="Badge runs out on" type="date" {...box('badge_until')} />
          </div>
        </>
      )}
    </Dialog>
  );
}
