import { get } from '../../lib/saving';
import { markInWords, readMark, sportYear } from '../../lib/sports';
import { supabase } from '../../lib/supabase';
import { useSendId } from '../../lib/useSendId';
import { useWindow } from '../../lib/useWindow';
import { Button, Dialog, Field, Notice, useToast } from '../../ui';

// A school record from before the app. events: [{ id, sport, name, measured, lowest, highest }]
export default function RecordWindow({ events, school, onClose, onSaved }) {
  const say = useToast();
  const [idFor, arrived] = useSendId();
  const { form, box, set, wrong, busy, close, save } = useWindow({ open: true, onClose, start: () => ({ event: '', sex: '', value: '', holder: '', year: '', note: '' }) });
  const event = events.find((one) => one.id === form.event);
  const read = event && form.value.trim() ? readMark(form.value, event) : null;
  const sports = [...new Set(events.map((one) => one.sport))];
  const send = () => {
    const values = { event_id: form.event, sex: form.sex, value: read?.value === null || read?.value === undefined ? '' : String(read.value), holder: form.holder, year: form.year.trim(), note: form.note };
    const id = idFor(values);
    save({
      found: {
        ...(!event && { event: 'Choose the event.' }),
        ...(!form.sex && { sex: 'Choose girls or boys.' }),
        ...(!form.value.trim() ? { value: 'Type the record.' } : read?.error && { value: read.error }),
        ...(!form.holder.trim() && { holder: 'Type who holds it.' }),
        ...(form.year.trim() && !(/^\d{4}$/.test(form.year.trim()) && form.year.trim() >= '1900' && Number(form.year) <= sportYear()) && { year: 'Type the year, such as 2015.' }),
      },
      send: () => get(supabase.rpc('save_sport_record', { p_school_id: school.id, p_id: id, p_values: values })),
      done: async () => { arrived(); await onSaved(); say('The record is added.'); onClose(); },
    });
  };
  return (
    <Dialog
      open title="Add a record from before" onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>Add</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <div className="ui-form">
        <Field as="select" label="Event" {...box('event')}>
          <option value="">Choose the event</option>
          {sports.map((sport) => <optgroup key={sport} label={sport}>{events.filter((one) => one.sport === sport).map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</optgroup>)}
        </Field>
      </div>
      <fieldset className="sp-chips">
        <legend>For</legend>
        <label className="sp-chip"><input type="radio" name="sex" checked={form.sex === 'F'} onChange={() => set({ sex: 'F' })} />Girls</label>
        <label className="sp-chip"><input type="radio" name="sex" checked={form.sex === 'M'} onChange={() => set({ sex: 'M' })} />Boys</label>
        {wrong.sex && <p className="ui-field-error">{wrong.sex}</p>}
      </fieldset>
      <div className="ui-form">
        <Field label="Record" placeholder={event?.measured === 'distance' ? 'Such as 4.52' : event?.measured === 'score' ? 'Such as 72' : 'Such as 12.4 or 2:05.3'} hint={read && !read.error ? markInWords(read.value, event.measured) : undefined} {...box('value')} />
        <Field label="Held by" placeholder="The name, or names of a relay" maxLength={120} {...box('holder')} />
        <Field label="Year" placeholder="Such as 2015" inputMode="numeric" maxLength={4} {...box('year')} />
        <Field label="Note" maxLength={200} {...box('note')} />
      </div>
    </Dialog>
  );
}
