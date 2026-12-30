import { useState } from 'react';
import { Bus } from 'lucide-react';
import { count, dayOf } from '../../lib/format';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { useWindow } from '../../lib/useWindow';
import { aroundMatch, BOOKING_STATES, bookingTime, matchTrouble, partsOf, wholeOf } from '../../lib/vehicles';
import { Badge, Button, Dialog, Field, Notice, Section, useAsk, useToast } from '../../ui';

// The bus of a match: what the coach asked for, and what the transport office answered. Shows nothing in a
// school without buses in the app, and for a match at school.
export default function FixtureBus({ fixture, school }) {
  const ask = useAsk();
  const say = useToast();
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(null); // { booking }: the one to change, or null for a new one
  const { reload } = useLoad(`${school.id} ${fixture.id} ${fixture.day} ${fixture.cancelled}`, () => get(supabase.rpc('get_transport_fixture', { p_school_id: school.id, p_fixture_id: fixture.id })), setData);
  if (!data || (!data.may_ask && !data.bookings.length)) return null;
  const { bookings, may_ask: mayAsk } = data;
  const isOpen = bookings.some((one) => one.state === 'asked');
  const takeBack = async (one) => {
    if (!await ask({ title: 'No bus needed after all?', action: 'Take it back', body: 'The transport office then no longer looks for one.' })) return;
    try { await get(supabase.rpc('withdraw_transport_ask', { p_school_id: school.id, p_id: one.id })); say('The transport office knows that you need no bus.'); } catch (error) { say(saveProblem(error), 'bad'); }
    await reload();
  };
  return (
    <Section title="Bus" actions={mayAsk && !isOpen && <Button icon={Bus} onClick={() => setOpen({ booking: null })}>{bookings.some((one) => one.state === 'booked') ? 'Ask for another bus' : 'Ask for a bus'}</Button>}>
      {!bookings.length ? <p>No bus is booked for this match. The transport office gives you one when you ask for it here.</p> : (
        <ul className="sp-buses">
          {bookings.map((one) => (
            <li key={one.id}>
              <div>
                <Badge tone={BOOKING_STATES[one.state].tone}>{one.state === 'booked' ? `${one.bus} is booked` : BOOKING_STATES[one.state].label}</Badge>
                <p>{bookingTime(one)}{one.people ? `, for ${count(one.people, 'person', 'people')}` : ''}.{one.state === 'booked' && ` Number plate ${one.plate}.`}{one.reason && ` ${one.reason}.`}</p>
                {one.driver && <p className="ui-small">{one.driver} drives{one.driver_phone && <>: <a className="ui-link" href={`tel:${one.driver_phone.replace(/\s/g, '')}`}>{one.driver_phone}</a></>}</p>}
                {matchTrouble(one) && <p className="ui-small ui-warn">{matchTrouble(one)}. Tell the transport office.</p>}
              </div>
              {one.state === 'asked' && mayAsk && <div className="ui-actions"><Button small onClick={() => setOpen({ booking: one })}>Change</Button><Button small onClick={() => takeBack(one)}>Take it back</Button></div>}
            </li>
          ))}
        </ul>
      )}
      {open && <AskWindow {...open} {...{ fixture, school }} onClose={() => setOpen(null)} onSaved={reload} />}
    </Section>
  );
}

function AskWindow({ booking, fixture, school, onClose, onSaved }) {
  const say = useToast();
  const [id] = useState(() => booking?.id || crypto.randomUUID()); // sending twice then asks once
  const { form, box, set, wrong, busy, close, save } = useWindow({
    open: true, onClose,
    start: () => {
      const around = aroundMatch(fixture);
      const [from, until] = [partsOf(booking?.starts), partsOf(booking?.ends)];
      return { day: from.day || around.day, from: from.time || around.from, last: until.day || around.day, until: until.time || around.until, people: String(booking?.people || fixture.picked || ''), note: booking?.note || '' };
    },
  });
  const people = wholeOf(form.people);
  const [starts, ends] = [`${form.day}T${form.from}`, `${form.last}T${form.until}`];
  const send = () => save({
    found: {
      ...(!form.day && { day: 'Choose the day.' }), ...(form.day && form.day < dayOf() && { day: 'That day has passed.' }), ...(!form.from && { from: 'Type when you leave.' }), ...(!form.last && { last: 'Choose the day.' }), ...(!form.until && { until: 'Type when you are back.' }),
      ...(form.day && form.from && form.last && form.until && ends <= starts && { until: 'You are back later than you leave.' }), ...(!(people > 0) && { people: 'Say how many, such as 22.' }),
    },
    send: () => get(supabase.rpc('ask_transport_bus', { p_school_id: school.id, p_id: id, p_fixture_id: fixture.id, p_values: { starts, ends, people, note: form.note } })).catch(async (error) => { if (error.hint === 'changed') await onSaved(); throw error; }),
    done: async () => { await onSaved(); say(booking ? 'Saved.' : 'The transport office sees that you need a bus. Their answer shows here.'); onClose(); },
  });
  return (
    <Dialog open className="ui-dialog-wide" title="Ask for a bus" onClose={close} onSubmit={send} footer={<><Button type="submit" variant="primary" busy={busy}>{booking ? 'Save' : 'Ask'}</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}>
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <div className="ui-form">
        <Field label="Leaves on" type="date" min={dayOf()} {...box('day')} onChange={(event) => set({ day: event.target.value, ...((form.last === form.day || form.last < event.target.value) && { last: event.target.value }) })} />
        <Field label="At" type="time" {...box('from')} />
        <Field label="Back on" type="date" min={form.day || undefined} {...box('last')} />
        <Field label="Back at" type="time" {...box('until')} />
        <Field label="How many travel" inputMode="numeric" hint="With coaches and teachers" {...box('people')} />
        <Field label="Note" placeholder="Such as: we carry the kit" maxLength={300} {...box('note')} />
      </div>
    </Dialog>
  );
}
