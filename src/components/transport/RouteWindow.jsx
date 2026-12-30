import { useState } from 'react';
import { ArrowDown, ArrowUp, LocateFixed, Plus, X } from 'lucide-react';
import { count } from '../../lib/format';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { placeFrom, placeInWords } from '../../lib/transport';
import { useWindow } from '../../lib/useWindow';
import { Button, Choice, Dialog, Field, IconButton, Notice, useToast } from '../../ui';

const newStop = () => ({ id: crypto.randomUUID(), name: '', morning: '', afternoon: '', place: '', on: 0, off: 0 });

// The window to make a route, or to change one: its stops in the order of the morning.
//   route  the one to change, or null
export default function RouteWindow({ route, school, onClose, onSaved }) {
  const say = useToast();
  const [id] = useState(() => route?.id || crypto.randomUUID());
  const { form, box, set, wrong, busy, close, save } = useWindow({
    open: true, onClose,
    start: () => ({
      name: route?.name || '', note: route?.note || '', is_stopped: route ? !route.is_active : false,
      stops: route ? route.stops.map((one) => ({ ...one, morning: one.morning || '', afternoon: one.afternoon || '', place: placeInWords(one) })) : [newStop(), newStop()],
    }),
  });
  const [finding, setFinding] = useState('');
  const [lost, setLost] = useState('');
  const { stops } = form;
  const change = (i, values) => set({ stops: stops.map((one, j) => (j === i ? { ...one, ...values } : one)) });
  const move = (i, by) => { const next = [...stops]; [next[i], next[i + by]] = [next[i + by], next[i]]; set({ stops: next }); };
  // Standing at the stop with a phone: where it is comes from the phone itself.
  const here = (stop, i) => {
    setFinding(stop.id);
    setLost('');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => { setFinding(''); change(i, { place: `${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}` }); },
      (error) => { console.error('No place:', error.message); setFinding(''); setLost(error.code === 1 ? 'This device may not say where it is. Allow it for this page, then try again.' : 'This device does not know where it is now. Try again in the open.'); },
      { enableHighAccuracy: true, timeout: 20_000 },
    );
  };
  const filled = stops.filter((one) => one.name.trim());
  // The bus gets to each stop later than to the one before: the other way round in the afternoon.
  const isWrongWay = (key, sign) => { const times = filled.map((one) => one[key]).filter(Boolean); return times.some((time, i) => i > 0 && (time < times[i - 1] ? -1 : time > times[i - 1] ? 1 : sign) !== sign); };
  const muddled = [isWrongWay('morning', 1) && 'morning', isWrongWay('afternoon', -1) && 'afternoon'].filter(Boolean);

  const send = () => {
    const places = filled.map((one) => (one.place.trim() ? placeFrom(one.place) : { latitude: '', longitude: '' }));
    const bad = stops.findIndex((one) => !one.name.trim() && (one.morning || one.afternoon || one.place || one.on || one.off));
    save({
      found: {
        ...(!form.name.trim() && { name: 'Type a name, such as Town and Kapsoya.' }),
        ...(bad >= 0 && { stops: `Stop ${bad + 1} has no name.` }),
        ...(places.includes(null) && { stops: `The place of ${filled[places.indexOf(null)].name.trim()} is not right. Copy the two numbers from the map again, or leave it empty.` }),
      },
      send: () => get(supabase.rpc('save_transport_route', { p_school_id: school.id, p_id: id, p_values: { name: form.name, note: form.note, is_active: !form.is_stopped, stops: filled.map((one, i) => ({ id: one.id, name: one.name, morning: one.morning, afternoon: one.afternoon, ...places[i] })) } })),
      done: async () => {
        await onSaved();
        say(route ? 'Saved.' : `The route “${form.name.trim()}” is made.`);
        onClose();
      },
    });
  };
  return (
    <Dialog
      open className="ui-dialog-wide" title={route ? `Change ${route.name}` : 'Add a route'} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>Save</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <div className="ui-form">
        <Field label="Name" placeholder="Such as Town and Kapsoya" {...box('name')} />
        <div className="ui-form-wide"><Field label="Note" placeholder="Which way it goes" {...box('note')} /></div>
      </div>
      <div className="tr-part">
        <h3>Stops</h3>
        <p className="ui-note">In the order of the morning. The afternoon goes the other way round. The place is for the live map: copy the two numbers from Google Maps, or stand at the stop with your phone and press the round button.</p>
        {wrong.stops && <Notice tone="bad">{wrong.stops}</Notice>}
        {lost && <Notice tone="warn">{lost}</Notice>}
        {stops.map((one, i) => {
          const name = one.name.trim() || `stop ${i + 1}`;
          const used = Math.max(one.on, one.off);
          return (
            <fieldset key={one.id} className="tr-line">
              <legend className="sr-only">Stop {i + 1}</legend>
              <b>{i + 1}</b>
              <Field label="Name of the stop" placeholder="Such as Kapsoya stage" autoComplete="off" value={one.name} onChange={(event) => change(i, { name: event.target.value })} />
              <Field label="Morning" type="time" value={one.morning} onChange={(event) => change(i, { morning: event.target.value })} />
              <Field label="Afternoon" type="time" value={one.afternoon} onChange={(event) => change(i, { afternoon: event.target.value })} />
              <Field label="Place" placeholder="-0.28330, 36.06670" autoComplete="off" value={one.place} onChange={(event) => change(i, { place: event.target.value })} />
              <span>
                {'geolocation' in navigator && <IconButton icon={LocateFixed} label={`I am at ${name} now`} disabled={!!finding} onClick={() => here(one, i)} />}
                <IconButton icon={ArrowUp} label={`Move ${name} up`} disabled={!i} onClick={() => move(i, -1)} />
                <IconButton icon={ArrowDown} label={`Move ${name} down`} disabled={i === stops.length - 1} onClick={() => move(i, 1)} />
                <IconButton icon={X} label={used ? `${count(used, 'learner uses', 'learners use')} ${name}: give them another stop first` : `Take ${name} off`} disabled={used > 0} onClick={() => set({ stops: stops.filter((_, j) => j !== i) })} />
              </span>
            </fieldset>
          );
        })}
        <div><Button small icon={Plus} onClick={() => set({ stops: [...stops, newStop()] })}>Add a stop</Button></div>
        {muddled.length > 0 && <Notice tone="warn">The times of the {muddled.join(' and the ')} do not follow the order of the stops. Look at them again. You can save it like this.</Notice>}
      </div>
      {route && <Choice type="checkbox" label="This route is no longer driven" note="It is left out of the lists. Its past stays." checked={form.is_stopped} onChange={(event) => set({ is_stopped: event.target.checked })} />}
    </Dialog>
  );
}
