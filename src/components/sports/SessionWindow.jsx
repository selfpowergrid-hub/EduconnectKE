import { useState } from 'react';
import { CalendarPlus } from 'lucide-react';
import { get } from '../../lib/saving';
import { count, dayAfter, dayOf, longDate } from '../../lib/format';
import { EFFORTS, LENGTHS, lengthInWords, squadName, weekdayOf } from '../../lib/sports';
import { supabase } from '../../lib/supabase';
import { useSendId } from '../../lib/useSendId';
import { useWindow } from '../../lib/useWindow';
import { Button, Dialog, Field, Notice, useToast } from '../../ui';

// Books a training session, or changes one.
//   session  null for a new one. squad, day: what a new one starts with
export default function SessionWindow({ session, squads, venues, school, squad, day, onClose, onSaved }) {
  const say = useToast();
  const [idFor, arrived] = useSendId();
  const mine = squads.filter((one) => one.may_work);
  const places = venues.filter((one) => one.is_active || one.id === session?.venue_id);
  const { form, box, wrong, busy, close, save } = useWindow({
    open: true, onClose,
    start: () => (session
      ? { squad: session.squad_id, day: session.day, starts: session.starts, minutes: String(session.minutes), venue: session.venue_id || '', effort: session.effort, note: session.note || '', until: '' }
      : { squad: squad || (mine.length === 1 ? mine[0].id : ''), day: day || dayOf(), starts: '16:00', minutes: '90', venue: '', effort: 'moderate', note: '', until: '' }),
  });
  const [made, setMade] = useState(null); // a run of weeks of which some were taken
  const lengths = LENGTHS.includes(Number(form.minutes)) ? LENGTHS : [...LENGTHS, Number(form.minutes)].sort((a, b) => a - b);

  const send = () => {
    const values = { squad_id: form.squad, day: form.day, starts: form.starts, minutes: form.minutes, venue_id: form.venue, effort: form.effort, note: form.note, repeat_until: session ? '' : form.until };
    save({
      found: {
        ...(!form.squad && { squad: 'Choose the squad.' }),
        ...(!form.day && { day: 'Choose the day.' }),
        ...(!form.starts && { starts: 'Give the time it starts.' }),
        ...(!session && form.until && form.until < form.day && { until: 'The last week cannot be before the first.' }),
      },
      send: () => get(supabase.rpc('save_sport_session', { p_school_id: school.id, p_id: session?.id || idFor(values), p_values: values })),
      done: async ({ answer }) => {
        arrived();
        await onSaved?.();
        if (answer.skipped.length) return setMade(answer);
        say(session ? 'The session is changed.' : answer.made > 1 ? `${count(answer.made, 'session')} booked.` : 'The session is booked.');
        return onClose();
      },
    });
  };

  if (made) {
    return (
      <Dialog open title="Booked, but not every week" onClose={onClose} footer={<Button variant="primary" onClick={onClose}>Close</Button>}>
        <p>{count(made.made, 'session is', 'sessions are')} booked. These weeks are not:</p>
        <ul className="sp-rows">
          {made.skipped.map((one) => <li key={one.day}><span>{weekdayOf(one.day)} {longDate(one.day)}<span className="ui-small">{one.why}</span></span></li>)}
        </ul>
      </Dialog>
    );
  }

  return (
    <Dialog
      open title={session ? 'Change the session' : 'New training session'} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" icon={CalendarPlus} busy={busy}>{session ? 'Save' : 'Book'}</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      {session ? <p><strong>{squadName(session)}</strong></p> : (
        <Field as="select" label="Squad" {...box('squad')}>
          <option value="">Choose a squad</option>
          {mine.map((one) => <option key={one.id} value={one.id}>{squadName(one)}</option>)}
        </Field>
      )}
      <div className="ui-form">
        <Field type="date" label="Day" max={dayAfter(dayOf(), 370)} {...box('day')} />
        <Field type="time" label="Starts" {...box('starts')} />
        <Field as="select" label="How long" {...box('minutes')}>
          {lengths.map((one) => <option key={one} value={one}>{lengthInWords(one)}</option>)}
        </Field>
        <Field as="select" label="How hard" {...box('effort')}>
          {EFFORTS.map((one) => <option key={one.id} value={one.id}>{one.label}</option>)}
        </Field>
      </div>
      <Field as="select" label="Where" hint={places.length ? undefined : 'Venues are added in Sports settings'} {...box('venue')}>
        <option value="">Not said</option>
        {places.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
      </Field>
      <Field label="Note" placeholder="Such as bring bibs" maxLength={200} {...box('note')} />
      {!session && <Field type="date" label="Every week until" hint="Leave it empty for one session" min={form.day} {...box('until')} />}
    </Dialog>
  );
}
