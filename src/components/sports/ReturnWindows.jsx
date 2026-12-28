import { NotebookPen, ShieldCheck } from 'lucide-react';
import { get } from '../../lib/saving';
import { dayAfter, dayOf, longDate } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import { useSendId } from '../../lib/useSendId';
import { useWindow } from '../../lib/useWindow';
import { Button, Dialog, Field, Notice, useToast } from '../../ui';

// An athlete is fit again, and who decided it. record: one of get_sports_not_fit, with name.
export function ClearWindow({ record, school, onClose, onSaved }) {
  const say = useToast();
  const latest = dayAfter(dayOf(), 14);
  const earliest = record.earliest_back || record.from_day;
  const tooSoon = earliest > latest;
  const start = () => ({ day: earliest > dayOf() ? earliest : dayOf(), name: '' });
  const { form, box, wrong, busy, close, save } = useWindow({ open: true, onClose, start });
  const send = () => save({
    found: { ...(!form.day && { day: 'Choose the day.' }), ...(form.day && record.earliest_back && form.day < record.earliest_back && { day: `Not before ${longDate(record.earliest_back)}.` }), ...(!form.name.trim() && { name: 'Say who decided it.' }) },
    send: () => get(supabase.rpc('clear_sport_unfit', { p_school_id: school.id, p_id: record.id, p_day: form.day, p_name: form.name })),
    done: async () => {
      await onSaved?.();
      say(`${record.name} is fit again from ${longDate(form.day)}.`);
      onClose();
    },
  });
  return (
    <Dialog
      open title={`${record.name}: fit again`} onClose={close} onSubmit={tooSoon ? undefined : send}
      footer={tooSoon ? <Button onClick={close}>Close</Button> : <><Button type="submit" variant="primary" icon={ShieldCheck} busy={busy}>Fit again</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      {record.earliest_back && <Notice tone="warn">After a knock to the head: not before {longDate(record.earliest_back)}, and only after a health worker has seen them.</Notice>}
      {tooSoon ? <p>Come back nearer that day.</p> : (
        <>
          <Field type="date" label="Fit again from" min={earliest} max={latest} {...box('day')} />
          <Field label="Who decided that they are fit" placeholder="Such as Dr Achieng, county hospital" maxLength={100} {...box('name')} />
        </>
      )}
    </Dialog>
  );
}

// Something more about the trouble, such as what a doctor said. Only for the head of sports.
export function NoteWindow({ record, school, onClose, onSaved }) {
  const say = useToast();
  const [idFor, arrived] = useSendId();
  const { form, box, wrong, busy, close, save } = useWindow({ open: true, onClose, start: () => ({ note: '' }) });
  const send = () => save({
    found: { ...(!form.note.trim() && { note: 'Type the note.' }) },
    send: () => get(supabase.rpc('add_sport_health_note', { p_school_id: school.id, p_id: idFor(form), p_unfit_id: record.id, p_note: form.note })),
    done: async () => {
      arrived();
      await onSaved?.();
      say('The note is added.');
      onClose();
    },
  });
  return (
    <Dialog
      open title={`${record.name}: add a note`} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" icon={NotebookPen} busy={busy}>Add the note</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <Field as="textarea" label="Note" rows={3} maxLength={500} hint="Only the head of sports reads it." {...box('note')} />
    </Dialog>
  );
}
