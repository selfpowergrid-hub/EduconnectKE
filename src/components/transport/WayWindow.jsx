import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { classOf, wayForm, wayRow } from '../../lib/transport';
import { useWindow } from '../../lib/useWindow';
import { Button, Dialog, Notice, useToast } from '../../ui';
import WayFields from './WayFields';

// The window for how one learner comes and goes.
//   learner  { id, name, adm_no, level_id, stream, come_by, go_by, ... }
export default function WayWindow({ learner, setup, school, onClose, onSaved }) {
  const say = useToast();
  const { form, set, wrong, busy, close, save } = useWindow({ open: true, onClose, start: () => wayForm(learner) });
  const send = () => save({
    send: () => get(supabase.rpc('save_transport_ways', { p_school_id: school.id, p_rows: [wayRow(learner.id, form)] })),
    done: async () => {
      await onSaved();
      say(`${learner.name} is saved.`);
      onClose();
    },
  });
  return (
    <Dialog
      open className="ui-dialog-wide" title={learner.name} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>Save</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <p className="ui-note">{[learner.adm_no, classOf(learner)].filter(Boolean).join(', ')}</p>
      <WayFields form={form} onChange={set} setup={setup} />
    </Dialog>
  );
}
