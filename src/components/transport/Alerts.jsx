import { useState } from 'react';
import { MapPin } from 'lucide-react';
import { ago } from '../../lib/format';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { mapOf, timeOf } from '../../lib/transport';
import { useWindow } from '../../lib/useWindow';
import { Button, Dialog, Field, Notice, Section, useToast } from '../../ui';

// What the buses want someone to look at. Red comes first, and is closed with a word about what
// was done. What was closed on this day stays below, so everyone can see how it ended.
export default function Alerts({ alerts, school, mayEdit, onChange, onTrip, title = 'Look at this now' }) {
  const [closing, setClosing] = useState(null);
  const open = alerts.filter((one) => !one.closed_at);
  const closed = alerts.filter((one) => one.closed_at);
  if (!alerts.length) return null;
  return (
    <Section title={open.length ? title : 'Warnings of this day'}>
      {open.map((one) => (
        <Notice key={one.id} tone={one.is_urgent ? 'bad' : 'warn'} action={mayEdit && <Button small variant={one.is_urgent ? 'danger' : undefined} aria-label={`Close: ${one.message}`} onClick={() => setClosing(one)}>{one.is_urgent ? 'Say what was done' : 'It is all right'}</Button>}>
          <strong>{one.message}.</strong>{' '}
          <span className="tr-more">
            {ago(one.created_at)}
            {one.latitude !== null && <a className="ui-link" href={mapOf(one)} target="_blank" rel="noreferrer"><MapPin size={14} /> See the place</a>}
            {one.trip_id && <button type="button" className="ui-link" onClick={() => onTrip(one.trip_id)}>See the trip</button>}
          </span>
        </Notice>
      ))}
      {closed.length > 0 && (
        <ul className="tr-closed" aria-label="Closed warnings">
          {closed.map((one) => <li key={one.id}>{one.message}. <span>{one.closed_by ? `Closed by ${one.closed_by}` : 'Solved'} at {timeOf(one.closed_at)}{one.note ? `: ${one.note}` : ''}</span></li>)}
        </ul>
      )}
      {closing && <CloseWindow alert={closing} school={school} onClose={() => setClosing(null)} onSaved={onChange} />}
    </Section>
  );
}

function CloseWindow({ alert, school, onClose, onSaved }) {
  const say = useToast();
  const { form, box, wrong, busy, close, save } = useWindow({ open: true, onClose, start: { note: '' } });
  const send = () => save({
    found: alert.is_urgent && !form.note.trim() ? { note: 'Write what was done about it.' } : {},
    send: () => get(supabase.rpc('close_transport_alert', { p_school_id: school.id, p_id: alert.id, p_note: form.note })),
    done: async () => { await onSaved(); say('The warning is closed.'); onClose(); },
  });
  return (
    <Dialog open title={alert.is_urgent ? 'What was done?' : 'Is it all right?'} onClose={close} onSubmit={send} footer={<><Button type="submit" variant="primary" busy={busy}>Close the warning</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}>
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <p>{alert.message}.</p>
      <Field as="textarea" rows={3} maxLength={500} label={alert.is_urgent ? 'What was done' : 'Note, if you like'} placeholder="Such as: I called the assistant, she was already at home" {...box('note')} />
    </Dialog>
  );
}
