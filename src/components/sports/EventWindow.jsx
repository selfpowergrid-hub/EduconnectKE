import { get } from '../../lib/saving';
import { MEASURED } from '../../lib/sports';
import { supabase } from '../../lib/supabase';
import { useSendId } from '../../lib/useSendId';
import { useWindow } from '../../lib/useWindow';
import { Button, Dialog, Field, Notice, useToast } from '../../ui';

// An event of a sport: a race, a jump, a throw, a round of golf. event: null for a new one of the sport.
export default function EventWindow({ event, sport, school, onClose, onSaved }) {
  const say = useToast();
  const [idFor, arrived] = useSendId();
  const { form, box, set, wrong, busy, close, save } = useWindow({ open: true, onClose, start: () => ({ name: event?.name || '', measured: event?.measured || '', best: event?.measured === 'score' ? event.best : '' }) });
  const send = (isActive, said) => save({
    found: {
      ...(!form.name.trim() && { name: 'Type the name of the event.' }),
      ...(!form.measured && { measured: 'Choose what is measured.' }),
      ...(form.measured === 'score' && !form.best && { best: 'Say which is better.' }),
    },
    send: () => get(supabase.rpc('save_sport_event', {
      p_school_id: school.id, p_id: event?.id || idFor(form),
      p_values: { sport_id: sport.id, name: form.name, measured: form.measured, best: form.best || null, is_active: isActive },
    })),
    done: async () => { arrived(); await onSaved(); say(said); onClose(); },
  });
  const isActive = event ? event.is_active : true;
  return (
    <Dialog
      open title={event ? `${event.name}, ${sport.name}` : `New event of ${sport.name}`} onClose={close} onSubmit={() => send(isActive, event ? 'Saved.' : 'The event is added.')}
      footer={<><Button type="submit" variant="primary" busy={busy}>{event ? 'Save' : 'Add'}</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <Field label="Name of the event" placeholder="Such as 100 m" maxLength={60} {...box('name')} />
      <Field as="select" label="Measured by" hint={event?.used ? 'It has results, so this stays' : undefined} {...box('measured')} disabled={event?.used}>
        <option value="">Choose</option>
        {Object.entries(MEASURED).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </Field>
      {form.measured === 'score' && (
        <fieldset className="sp-chips">
          <legend>Which is better</legend>
          <label className="sp-chip"><input type="radio" name="best" disabled={event?.used} checked={form.best === 'more'} onChange={() => set({ best: 'more' })} />The higher score</label>
          <label className="sp-chip"><input type="radio" name="best" disabled={event?.used} checked={form.best === 'less'} onChange={() => set({ best: 'less' })} />The lower score, as in golf</label>
          {wrong.best && <p className="ui-field-error">{wrong.best}</p>}
        </fieldset>
      )}
      {event && (
        <div className="sp-part">
          <h3>{event.is_active ? 'Stop using it' : 'Use it again'}</h3>
          <p className="ui-small">{event.is_active ? 'Its results and records stay. No one is entered in it from now on.' : 'Athletes can be entered in it again.'}</p>
          <div><Button variant={event.is_active ? 'danger' : 'secondary'} disabled={busy} onClick={() => send(!event.is_active, event.is_active ? `${event.name} is no longer used.` : `${event.name} is used again.`)}>{event.is_active ? 'Stop using it' : 'Use it again'}</Button></div>
        </div>
      )}
    </Dialog>
  );
}
