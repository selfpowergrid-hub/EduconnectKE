import { UserPlus } from 'lucide-react';
import { count } from '../../lib/format';
import { byClass } from '../../lib/schoolLevels';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { classOf, hasNoSeat, seatsLeft, stopsFor, wayForm, wayInWords, wayRow } from '../../lib/transport';
import { useWindow } from '../../lib/useWindow';
import { Button, Dialog, Field, Notice, useToast } from '../../ui';

const AT_ONCE = 60; // more than this is not looked through: they are found by name
const TIMES = { both: 'Both ways', morning: 'Morning only', afternoon: 'Afternoon only' };

// The window that gives learners a seat on one bus: found by name or class, ticked, and saved in
// one go. Who is waiting for a seat comes first.
export default function AddRiders({ bus, learners, setup, school, onClose, onSaved }) {
  const say = useToast();
  const { form, box, set, wrong, busy, close, save } = useWindow({ open: true, onClose, start: () => ({ find: '', klass: '', times: 'both', stop: '', picked: [] }) });
  const free = learners.filter((one) => one.bus_id !== bus.id);
  const classes = [...new Map([...free].sort(byClass).map((one) => [`${one.level_id} ${one.stream_id || ''}`, one]))];
  const words = form.find.toLowerCase().split(/\s+/).filter(Boolean);
  const found = free.filter((one) => (!form.klass || `${one.level_id} ${one.stream_id || ''}` === form.klass) && words.every((word) => `${one.name} ${one.adm_no}`.toLowerCase().includes(word)))
    .sort((a, b) => hasNoSeat(b) - hasNoSeat(a));
  const stops = stopsFor(setup, bus.id);
  const busName = (id) => setup.buses.find((one) => one.id === id)?.name;
  const picked = new Set(form.picked);
  const flip = (id) => set({ picked: picked.has(id) ? form.picked.filter((one) => one !== id) : [...form.picked, id] });

  const send = () => {
    const [on, off] = [form.times !== 'afternoon', form.times !== 'morning'];
    const rows = free.filter((one) => picked.has(one.id)).map((one) => {
      const was = wayForm(one);
      const other = (way) => (way === 'bus' ? '' : way); // no longer by another bus
      return wayRow(one.id, { ...was, bus_id: bus.id, come_by: on ? 'bus' : other(was.come_by), go_by: off ? 'bus' : other(was.go_by), on_stop_id: on ? form.stop : '', off_stop_id: off ? form.stop : '' });
    });
    save({
      found: !rows.length ? { picked: 'Tick at least one learner.' } : {},
      send: () => get(supabase.rpc('save_transport_ways', { p_school_id: school.id, p_rows: rows })),
      done: async () => {
        await onSaved();
        say(`${rows.length === 1 ? free.find((one) => picked.has(one.id)).name : count(rows.length, 'learner')} ${rows.length === 1 ? 'has' : 'have'} a seat on ${bus.name}.`);
        onClose();
      },
    });
  };

  return (
    <Dialog
      open className="ui-dialog-wide" title={`Give learners a seat on ${bus.name}`} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" icon={UserPlus} busy={busy}>{picked.size ? `Give ${count(picked.size, 'learner')} a seat` : 'Give a seat'}</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <p className="ui-note">{bus.name} has {count(bus.seats, 'seat')}. {seatsLeft(bus) > 0 ? `${seatsLeft(bus)} ${seatsLeft(bus) === 1 ? 'is' : 'are'} free now.` : 'It is full now.'}</p>
      <div className="ui-form">
        <Field label="Find" type="search" placeholder="Name or number" {...box('find')} />
        <Field as="select" label="Class" {...box('klass')}>
          <option value="">All classes</option>
          {classes.map(([key, one]) => <option key={key} value={key}>{classOf(one)}</option>)}
        </Field>
        <Field as="select" label="When" {...box('times')}>{Object.entries(TIMES).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</Field>
        <Field as="select" label="Stop" {...box('stop')}>
          <option value="">Choose later</option>
          {stops.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
        </Field>
      </div>
      {wrong.picked && <Notice tone="bad">{wrong.picked}</Notice>}
      {!found.length ? <p>{free.length ? 'Nobody matches.' : 'Every day scholar is on this bus already.'}</p> : (
        <ul className="tr-pick" aria-label="Learners">
          {found.slice(0, AT_ONCE).map((one) => (
            <li key={one.id}>
              <label className="tr-tick">
                <input type="checkbox" checked={picked.has(one.id)} onChange={() => flip(one.id)} />
                <span><strong>{one.name}</strong><span className="ui-small">{[one.adm_no, classOf(one), hasNoSeat(one) ? 'waits for a seat' : one.bus_id ? `on ${busName(one.bus_id)} now` : wayInWords(one).toLowerCase()].filter(Boolean).join(', ')}</span></span>
              </label>
            </li>
          ))}
        </ul>
      )}
      {found.length > AT_ONCE && <p className="ui-small">The first {AT_ONCE} of {found.length} are shown. Type a name or choose a class to see the others.</p>}
    </Dialog>
  );
}
