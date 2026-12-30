import { useState } from 'react';
import { count } from '../../lib/format';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useWindow } from '../../lib/useWindow';
import { Button, Choice, Dialog, Field, Notice, useAsk, useToast } from '../../ui';

// The window to add a bus, or to change one.
//   bus  the one to change, or null
export default function BusWindow({ bus, setup, school, onClose, onSaved }) {
  const say = useToast();
  const ask = useAsk();
  const [id] = useState(() => bus?.id || crypto.randomUUID()); // saving twice then makes one
  const { form, box, set, wrong, busy, close, save } = useWindow({
    open: true, onClose,
    start: () => ({ name: bus?.name || '', plate: bus?.plate || '', seats: bus ? String(bus.seats) : '', route_id: bus?.route_id || '', insurance_until: bus?.insurance_until || '', inspection_until: bus?.inspection_until || '', is_stopped: bus ? !bus.is_active : false }),
  });
  const routes = setup.routes.filter((one) => one.is_active);
  const send = async () => {
    const seats = form.seats.trim();
    const found = {
      ...(!form.name.trim() && { name: 'Type a name, such as Bus 1.' }),
      ...(!form.plate.trim() && { plate: 'Type the number plate.' }),
      ...(!(/^\d+$/.test(seats) && Number(seats) >= 1 && Number(seats) <= 120) && { seats: 'Type a number from 1 to 120.' }),
    };
    const losesStops = bus?.route_id && bus.learners > 0 && form.route_id !== bus.route_id && !form.is_stopped;
    if (!Object.keys(found).length && losesStops && !await ask({ title: 'Change the route?', action: 'Change it', body: `${count(bus.learners, 'learner')} on ${bus.name} will lose their stops, because they are on the old route. They keep their seats. Choose the new stops in Bus lists.` })) return;
    save({
      found,
      send: () => get(supabase.rpc('save_transport_bus', { p_school_id: school.id, p_id: id, p_values: { name: form.name, plate: form.plate, seats, route_id: form.route_id, insurance_until: form.insurance_until, inspection_until: form.inspection_until, is_active: !form.is_stopped } })),
      done: async ({ answer }) => {
        await onSaved();
        say(answer.cleared ? `Saved. ${count(answer.cleared, 'learner needs', 'learners need')} a new stop.` : bus ? 'Saved.' : `${form.name.trim()} is added.`);
        onClose();
      },
    });
  };
  return (
    <Dialog
      open className="ui-dialog-wide" title={bus ? `Change ${bus.name}` : 'Add a bus'} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>Save</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <div className="ui-form">
        <Field label="Name" placeholder="Such as Bus 1" {...box('name')} />
        <Field label="Number plate" placeholder="Such as KDA 456X" {...box('plate')} />
        <Field label="Seats for learners" inputMode="numeric" {...box('seats')} />
        <Field as="select" label="Route" {...box('route_id')}>
          <option value="">{routes.length ? 'None yet' : 'No routes yet'}</option>
          {routes.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
        </Field>
        <Field label="Insurance runs out on" type="date" {...box('insurance_until')} />
        <Field label="Inspection runs out on" type="date" {...box('inspection_until')} />
      </div>
      <p className="ui-note">Do not count the seats of the driver and the assistant. The app never gives away more seats than there are, and warns 30 days before a paper runs out.</p>
      {bus && <Choice type="checkbox" label="This bus is no longer used" note="Sold, or off the road for good. What it did stays." checked={form.is_stopped} onChange={(event) => set({ is_stopped: event.target.checked })} />}
    </Dialog>
  );
}
