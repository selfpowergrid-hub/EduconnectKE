import { useState } from 'react';
import { Megaphone } from 'lucide-react';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { useSendId } from '../../lib/useSendId';
import { useWindow } from '../../lib/useWindow';
import { Button, Dialog, Field, Notice, useToast, Waiting } from '../../ui';
import FindLearner from './FindLearner';

// "Look at this one": a learner is named for the talent list, with what was seen.
//   learner  { student_id, name }, when it is opened for one. Otherwise they are found by name
export default function NominateWindow({ learner, schoolId, onClose, onSaved }) {
  const say = useToast();
  const [idFor, arrived] = useSendId();
  const { form, box, set, wrong, busy, close, save } = useWindow({ open: true, onClose, start: () => ({ sport: '', said: '', who: learner || null }) });
  const [sports, setSports] = useState([]);
  const names = useLoad(schoolId, () => get(supabase.rpc('get_sports_names', { p_school_id: schoolId })), setSports);

  const send = () => save({
    found: { ...(!form.who && { who: 'Choose the learner.' }), ...(!form.said.trim() && { said: 'Say what you saw.' }) },
    send: () => get(supabase.rpc('nominate_for_sport', { p_school_id: schoolId, p_id: idFor({ who: form.who.student_id, sport: form.sport, said: form.said }), p_student_id: form.who.student_id, p_sport_id: form.sport || null, p_said: form.said })),
    done: async () => {
      arrived();
      await onSaved?.();
      say(`${form.who.name} is on the talent list.`);
      onClose();
    },
  });

  return (
    <Dialog
      open title="Name a learner" onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" icon={Megaphone} busy={busy}>Name for the talent list</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <FindLearner who={form.who} schoolId={schoolId} error={wrong.who} onChoose={learner ? undefined : (who) => set({ who })} />
      <Field as="textarea" label="What did you see?" rows={3} maxLength={500} hint="Such as: won the house race by a long way. Do not write about health or family." {...box('said')} />
      {names.status !== 'ready' ? <Waiting label="Loading the sports" rows={1} failed={names.status === 'failed'} onRetry={names.reload} /> : (
        <Field as="select" label="Sport" {...box('sport')}>
          <option value="">Not sure which</option>
          {sports.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
        </Field>
      )}
    </Dialog>
  );
}
