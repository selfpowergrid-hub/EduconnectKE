import { dayAfter, dayOf } from '../../lib/format';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useWindow } from '../../lib/useWindow';
import { Button, Dialog, Field, Notice, useToast } from '../../ui';

const LONGEST = 300;

// The window to write to the parents of a bus, or of every bus.
export default function NoticeWindow({ school, buses, onClose, onSaved }) {
  const say = useToast();
  const today = dayOf();
  const { form, box, wrong, busy, close, save } = useWindow({ open: true, onClose, start: { bus: '', words: '', until: today } });
  const send = () => save({
    found: { ...(!form.words.trim() && { words: 'Write the message.' }), ...((!form.until || form.until < today) && { until: 'Choose the last day.' }) },
    send: () => get(supabase.rpc('save_transport_notice', { p_school_id: school.id, p_bus_id: form.bus || null, p_words: form.words, p_until: form.until })),
    done: async () => { await onSaved(); say('Parents see it now.'); onClose(); },
  });
  return (
    <Dialog open title="Write to parents" onClose={close} onSubmit={send} footer={<><Button type="submit" variant="primary" busy={busy}>Show it to parents</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}>
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <Field as="textarea" label="Message" rows={3} maxLength={LONGEST} placeholder="Such as: Bus 1 has a flat tyre. It comes 20 minutes late." {...box('words')} />
      <div className="ui-form">
        <Field as="select" label="For the parents of" {...box('bus')}><option value="">Every bus</option>{buses.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</Field>
        <Field label="Show it until" type="date" min={today} max={dayAfter(today, 31)} {...box('until')} />
      </div>
      <p className="ui-note">Every family of the bus reads it, so do not name a child.</p>
    </Dialog>
  );
}
