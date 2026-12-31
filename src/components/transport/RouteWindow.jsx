import { useState } from 'react';
import { ArrowDown, ArrowUp, MapPin, MapPinCheck, Plus, X } from 'lucide-react';
import { count } from '../../lib/format';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { placeFrom, placeInWords } from '../../lib/transport';
import { useLoad } from '../../lib/useLoad';
import { useWindow } from '../../lib/useWindow';
import { Button, Choice, Dialog, Field, IconButton, Notice, useToast } from '../../ui';
import PlaceWindow from './PlaceWindow';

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
  const [placing, setPlacing] = useState(null); // the stop that is put on the map
  // Where the school is, to go by on the map. Without it the map works too.
  const [gate, setGate] = useState(null);
  useLoad(school.id, () => get(supabase.rpc('get_transport_settings', { p_school_id: school.id })), setGate);
  const { stops } = form;
  const change = (i, values) => set({ stops: stops.map((one, j) => (j === i ? { ...one, ...values } : one)) });
  const move = (i, by) => { const next = [...stops]; [next[i], next[i + by]] = [next[i + by], next[i]]; set({ stops: next }); };
  const nameOf = (one, i) => one.name.trim() || `stop ${i + 1}`;
  const spot = stops.findIndex((one) => one.id === placing);
  // The stop before it first: the next one is not far from there.
  const around = () => [
    ...stops.map((one, i) => ({ i, name: nameOf(one, i), ...placeFrom(one.place) })).filter((one) => one.latitude && one.i !== spot).sort((a, b) => Math.abs(a.i - spot + 0.1) - Math.abs(b.i - spot + 0.1)),
    ...(placeInWords(gate || {}) ? [{ name: 'School', isSchool: true, latitude: gate.latitude, longitude: gate.longitude }] : []),
  ];
  const filled = stops.filter((one) => one.name.trim());
  // The bus gets to each stop later than to the one before: the other way round in the afternoon.
  const isWrongWay = (key, sign) => { const times = filled.map((one) => one[key]).filter(Boolean); return times.some((time, i) => i > 0 && (time < times[i - 1] ? -1 : time > times[i - 1] ? 1 : sign) !== sign); };
  const muddled = [isWrongWay('morning', 1) && 'morning', isWrongWay('afternoon', -1) && 'afternoon'].filter(Boolean);

  const send = () => {
    const places = filled.map((one) => placeFrom(one.place) || { latitude: '', longitude: '' });
    const bad = stops.findIndex((one) => !one.name.trim() && (one.morning || one.afternoon || one.place || one.on || one.off));
    save({
      found: {
        ...(!form.name.trim() && { name: 'Type a name, such as Town and Kapsoya.' }),
        ...(bad >= 0 && { stops: `Stop ${bad + 1} has no name.` }),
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
    <>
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
          <p className="ui-note">In the order of the morning. The afternoon goes the other way round. Put each stop on the map: the live map and the bus app go by it.</p>
          {wrong.stops && <Notice tone="bad">{wrong.stops}</Notice>}
          {stops.map((one, i) => {
            const name = nameOf(one, i);
            const used = Math.max(one.on, one.off);
            return (
              <fieldset key={one.id} className="tr-line">
                <legend className="sr-only">Stop {i + 1}</legend>
                <b>{i + 1}</b>
                <Field label="Name of the stop" placeholder="Such as Kapsoya stage" autoComplete="off" value={one.name} onChange={(event) => change(i, { name: event.target.value })} />
                <Field label="Morning" type="time" value={one.morning} onChange={(event) => change(i, { morning: event.target.value })} />
                <Field label="Afternoon" type="time" value={one.afternoon} onChange={(event) => change(i, { afternoon: event.target.value })} />
                <Button data-placed={!!one.place} icon={one.place ? MapPinCheck : MapPin} aria-label={one.place ? `${name} is on the map. Change its place` : `Put ${name} on the map`} onClick={() => setPlacing(one.id)}>{one.place ? 'On the map' : 'Put on the map'}</Button>
                <span>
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
      {spot >= 0 && (
        <PlaceWindow
          what={nameOf(stops[spot], spot)} place={placeFrom(stops[spot].place)} others={around()} onClose={() => setPlacing(null)}
          onPick={(place) => { change(spot, { place: place ? placeInWords(place) : '' }); setPlacing(null); }}
        />
      )}
    </>
  );
}
