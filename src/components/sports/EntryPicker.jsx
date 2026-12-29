import { get } from '../../lib/saving';
import { className, count, dayOf, inWords } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import { useWindow } from '../../lib/useWindow';
import { Button, Dialog, Field, Notice, useToast } from '../../ui';

// The window to put athletes in the events of a meet, one event at a time, as many events as
// wanted before saving. Who may not take part is shown with the reason and cannot be ticked,
// unless the meet has passed.
export default function EntryPicker({ fixture, event: first, school, onClose, onSaved }) {
  const say = useToast();
  const past = fixture.day < dayOf();
  const offered = fixture.events.filter((one) => one.is_active || fixture.entries.some((e) => e.event_id === one.id));
  const was = (eventId) => fixture.entries.filter((one) => one.event_id === eventId).map((one) => one.student_id);
  const { form, box, set, wrong, busy, close, save } = useWindow({ open: true, onClose, start: () => ({ event: first || offered[0]?.id || '', picks: {} }) });
  const ticked = form.picks[form.event] || was(form.event);
  const people = [
    ...fixture.candidates,
    ...fixture.entries.filter((one) => one.event_id === form.event && !fixture.candidates.some((c) => c.student_id === one.student_id)),
  ].sort((a, b) => a.name.localeCompare(b.name));
  const flip = (id) => set({ picks: { ...form.picks, [form.event]: ticked.includes(id) ? ticked.filter((one) => one !== id) : [...ticked, id] } });
  // The other events that they are in, as it would be saved.
  const others = (id) => fixture.events.filter((one) => one.id !== form.event && (form.picks[one.id] || was(one.id)).includes(id)).map((one) => one.name);
  const changed = Object.entries(form.picks).filter(([id, list]) => JSON.stringify([...list].sort()) !== JSON.stringify([...was(id)].sort()));
  const send = () => save({
    send: async () => {
      for (const [eventId, list] of changed) {
        await get(supabase.rpc('save_sport_event_entries', { p_school_id: school.id, p_fixture_id: fixture.id, p_event_id: eventId, p_student_ids: list }));
      }
    },
    done: async () => { await onSaved(); say(changed.length > 1 ? `${changed.length} events saved.` : 'Saved.'); onClose(); },
  });

  return (
    <Dialog
      open className="ui-dialog-wide" title={`Athletes for ${fixture.title}`} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy} disabled={!changed.length}>Save</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      {!offered.length ? <p>This sport has no events yet. They are added in Sports settings.</p> : (
        <>
          <div className="ui-form">
            <Field as="select" label="Event" {...box('event')}>
              {offered.map((one) => <option key={one.id} value={one.id}>{one.name}{(form.picks[one.id] || was(one.id)).length ? ` (${(form.picks[one.id] || was(one.id)).length})` : ''}</option>)}
            </Field>
          </div>
          <p role="status"><strong>{count(ticked.length, 'athlete')}</strong> in this event{changed.length > 0 && `, ${inWords(changed.map(([id]) => offered.find((one) => one.id === id)?.name || ''), 3)} not saved yet`}</p>
          {past && <Notice>This meet has passed: tick who took part. The page says who should not have.</Notice>}
          {!people.length ? <p>Nobody is in a squad of this sport yet.</p> : (
            <ul className="sp-pick" aria-label="Athletes">
              {people.map((one) => {
                const isIn = ticked.includes(one.student_id);
                const barred = !past && one.reasons?.length > 0;
                const also = others(one.student_id);
                return (
                  <li key={one.student_id}>
                    <label className="sp-tick">
                      <input type="checkbox" checked={isIn} disabled={busy || (barred && !isIn)} onChange={() => flip(one.student_id)} />
                      <span>
                        <strong>{one.name}</strong>
                        <span className="ui-small">{[one.gender === 'M' ? 'Boy' : one.gender === 'F' ? 'Girl' : null, className(one.level_id, one.stream), also.length ? `also ${also.join(', ')}` : null].filter(Boolean).join(', ')}</span>
                        {one.reasons?.length > 0 && <span className="ui-warn ui-small">{one.reasons.join('. ')}</span>}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </Dialog>
  );
}
