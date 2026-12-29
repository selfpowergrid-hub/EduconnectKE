import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useSendId } from '../../lib/useSendId';
import { useWindow } from '../../lib/useWindow';
import { Button, Dialog, Field, Notice, useToast } from '../../ui';

// A ground, a pool or a hall where squads train. venue: null for a new one.
export default function VenueWindow({ venue, school, onClose, onSaved }) {
  const say = useToast();
  const [idFor, arrived] = useSendId();
  const { form, box, wrong, busy, close, save } = useWindow({ open: true, onClose, start: () => ({ name: venue?.name || '', holds: String(venue?.holds || 1) }) });
  const send = (isActive, said) => save({
    found: { ...(!form.name.trim() && { name: 'Type the name of the venue.' }) },
    send: () => get(supabase.rpc('save_sport_venue', { p_school_id: school.id, p_id: venue?.id || idFor(form), p_name: form.name, p_holds: Number(form.holds), p_is_active: isActive })),
    done: async () => { arrived(); await onSaved?.(); say(said); onClose(); },
  });
  const isActive = venue ? venue.is_active : true;
  return (
    <Dialog
      open title={venue ? venue.name : 'Add a venue'} onClose={close} onSubmit={() => send(isActive, venue ? 'Saved.' : 'The venue is added.')}
      footer={<><Button type="submit" variant="primary" busy={busy}>{venue ? 'Save' : 'Add'}</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <div className="ui-form">
        <Field label="Name" placeholder="Such as Main field" maxLength={60} {...box('name')} />
        <Field as="select" label="Squads at once" hint="A hall with two courts takes two" {...box('holds')}>
          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => <option key={n} value={n}>{n}</option>)}
        </Field>
      </div>
      {venue && (
        <div className="sp-part">
          <h3>{venue.is_active ? 'Stop using it' : 'Use it again'}</h3>
          <p className="ui-small">{venue.is_active ? 'What was held there stays. A venue with sessions or fixtures to come cannot be stopped.' : 'It can be booked again.'}</p>
          <div><Button variant={venue.is_active ? 'danger' : 'secondary'} disabled={busy} onClick={() => send(!venue.is_active, venue.is_active ? `${venue.name} is no longer used.` : `${venue.name} is used again.`)}>{venue.is_active ? 'Stop using it' : 'Use it again'}</Button></div>
        </div>
      )}
    </Dialog>
  );
}
