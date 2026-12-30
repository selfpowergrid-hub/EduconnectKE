import { useEffect, useState } from 'react';
import { count } from '../../lib/format';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { useWindow } from '../../lib/useWindow';
import { aroundMatch, bookingTime, partsOf, wholeOf } from '../../lib/vehicles';
import { Button, Choice, Dialog, Field, Notice, useToast, Waiting } from '../../ui';

// The window to book a bus, to change a booking, or to give a bus to who asked for one. It asks which
// buses are free as soon as the times are known.
//   booking  the one to change or to answer, or null
//   match    the match that a new one is for: one of get_transport_bookings().matches
export default function BookingWindow({ booking, match, school, onClose, onSaved }) {
  const say = useToast();
  const [id] = useState(() => booking?.id || crypto.randomUUID()); // saving twice then makes one
  const isAsked = booking?.state === 'asked';
  const { form, box, set, wrong, busy, close, save } = useWindow({
    open: true, onClose,
    start: () => {
      const [from, until] = [partsOf(booking?.starts), partsOf(booking?.ends)];
      const around = match && aroundMatch(match);
      return {
        what: booking?.what || match?.what || '', place: booking?.place || match?.place || '', day: from.day || match?.day || '', from: from.time || around?.from || '', last: until.day || match?.day || '', until: until.time || around?.until || '',
        people: String(booking?.people || match?.picked || ''), contact: booking?.contact || '', note: booking?.note || '', bus_id: booking?.bus_id || '', driver_id: booking?.driver_id || '', is_sure: false,
      };
    },
  });
  const [mind, setMind] = useState(null); // what the database wants a yes for
  const [free, setFree] = useState(null);
  const people = wholeOf(form.people);
  const last = form.last || form.day;
  const isTimed = !!(form.day && form.from && last && form.until) && `${form.day}T${form.from}` < `${last}T${form.until}`;
  const [asked, setAsked] = useState(null);
  const wanted = isTimed ? JSON.stringify([`${form.day}T${form.from}`, `${last}T${form.until}`, people > 0 ? people : null]) : null;
  useEffect(() => { const timer = setTimeout(() => setAsked(wanted), 250); return () => clearTimeout(timer); }, [wanted]);
  const load = useLoad(asked, async () => { const [starts, ends, n] = JSON.parse(asked); return { asked, ...await get(supabase.rpc('get_transport_free', { p_school_id: school.id, p_id: id, p_starts: starts, p_ends: ends, p_people: n })) }; }, setFree);
  const isThere = free && wanted && free.asked === wanted;
  const bus = isThere ? free.buses.find((one) => one.id === form.bus_id && !one.no.length) : null;
  const toMind = mind || (bus?.mind.length ? bus.mind : null);
  const choose = (values) => { setMind(null); set({ is_sure: false, ...values }); };
  const send = () => save({
    found: {
      ...(!form.what.trim() && { what: 'Say what it is for.' }), ...(!form.day && { day: 'Choose the day.' }), ...(!form.from && { from: 'Type when it leaves.' }), ...(!form.until && { until: 'Type when it is back.' }),
      ...(form.day && form.from && form.until && !isTimed && { until: 'It is back later than it leaves.' }), ...(Number.isNaN(people) && { people: 'A number, such as 25.' }),
      ...(isTimed && !bus && { bus_id: 'Choose a bus that is free.' }), ...(bus && toMind && !form.is_sure && { is_sure: 'Tick this first.' }),
    },
    send: () => get(supabase.rpc('save_transport_booking', { p_school_id: school.id, p_id: id, p_values: {
      fixture_id: booking?.fixture_id || match?.id || null, what: form.what, place: form.place, starts: `${form.day}T${form.from}`, ends: `${last}T${form.until}`, people: people ?? '', contact: form.contact, note: form.note, bus_id: form.bus_id, driver_id: form.driver_id, is_sure: form.is_sure } }))
      .catch(async (error) => { if (error.hint === 'sure') setMind(error.message.split('. ')); if (error.hint === 'taken') await load.reload(); if (error.hint === 'changed') await onSaved(); throw error; }),
    done: async () => { await onSaved(); say(`${bus.name} is booked: ${bookingTime({ starts: `${form.day}T${form.from}`, ends: `${last}T${form.until}` })}.`); onClose(); },
  });
  return (
    <Dialog
      open className="ui-dialog-wide" title={isAsked ? 'Give a bus' : booking ? 'Change the booking' : 'Book a bus'} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>{booking && !isAsked ? 'Save' : 'Book it'}</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && !(mind && !form.is_sure) && <Notice tone="bad">{wrong.save}</Notice>}
      {isAsked && booking.note && <Notice>{booking.asked_by || 'The coach'} wrote: {booking.note}</Notice>}
      <Field label="What for" placeholder="Such as: Grade 7 to the museum" maxLength={160} {...box('what')} />
      <div className="ui-form">
        <Field label="Leaves on" type="date" {...box('day')} onChange={(event) => choose({ day: event.target.value, ...((!form.last || form.last === form.day || form.last < event.target.value) && { last: event.target.value }) })} />
        <Field label="At" type="time" {...box('from')} onChange={(event) => choose({ from: event.target.value })} />
        <Field label="Back on" type="date" min={form.day || undefined} {...box('last')} onChange={(event) => choose({ last: event.target.value })} />
        <Field label="Back at" type="time" {...box('until')} onChange={(event) => choose({ until: event.target.value })} />
      </div>
      <div className="ui-form">
        <Field label="Place" maxLength={80} {...box('place')} />
        <Field label="How many travel" inputMode="numeric" hint="With their teachers" {...box('people')} onChange={(event) => choose({ people: event.target.value })} />
        <Field label="Who goes along" hint="A name and a phone number" maxLength={80} {...box('contact')} />
        <Field as="select" label="Driver" {...box('driver_id')} onChange={(event) => choose({ driver_id: event.target.value })} hint="May be said later">
          <option value="">Not said</option>
          {(isThere ? free.drivers : []).map((one) => <option key={one.id} value={one.id} disabled={one.no.length > 0}>{one.name}{one.no.length ? ', away then' : ''}</option>)}
          {!isThere && form.driver_id && <option value={form.driver_id}>{booking?.driver || 'As chosen'}</option>}
        </Field>
      </div>
      {!isTimed ? <p className="ui-note">Type the day and the times first. Then you see which buses are free.</p> : !isThere ? <Waiting label="Looking which buses are free" rows={3} failed={load.status === 'failed'} onRetry={load.reload}>It is not known which buses are free.</Waiting>
        : !free.buses.length ? <Notice>There is no bus in use. Add one under Buses.</Notice> : (
          <div className="tr-found">
            <h3 className="tr-ask">Which bus?</h3>
            <div role="radiogroup" aria-label="Which bus" className="tr-found">
              {free.buses.map((one) => (
                <Choice
                  key={one.id} type="radio" name="bus" checked={bus?.id === one.id} disabled={one.no.length > 0} label={`${one.name}, ${count(one.seats, 'seat')}`} note={one.no[0] || one.mind.join('. ') || 'Free'}
                  onChange={() => choose({ bus_id: one.id, ...((!form.driver_id || free.buses.some((x) => x.driver_id === form.driver_id)) && { driver_id: free.drivers.some((d) => d.id === one.driver_id && !d.no.length) ? one.driver_id : '' }) })}
                />
              ))}
            </div>
            {wrong.bus_id && <p className="ui-small ui-warn" role="alert">{wrong.bus_id}</p>}
            {bus && toMind && (
              <>
                <Choice type="checkbox" label="Book it all the same" note={`${toMind.join('. ')}. Someone has seen to this.`} checked={form.is_sure} onChange={(event) => set({ is_sure: event.target.checked })} />
                {wrong.is_sure && <p className="ui-small ui-warn" role="alert">{wrong.is_sure}</p>}
              </>
            )}
          </div>
        )}
      <Field label="Note" maxLength={300} {...box('note')} />
    </Dialog>
  );
}
