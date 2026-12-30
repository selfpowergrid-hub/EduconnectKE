import { dayOf } from '../../lib/format';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { PAPERS } from '../../lib/transport';
import { useWindow } from '../../lib/useWindow';
import { Button, Dialog, Field, Notice, useToast } from '../../ui';

// The window to renew the licence or the PSV badge of someone in the crew.
//   paper  a row of papersOf()
export default function RenewWindow({ paper, school, onClose, onSaved }) {
  const say = useToast();
  const { form, box, wrong, busy, close, save } = useWindow({ open: true, onClose, start: { until: '', number: paper.number } });
  const send = () => save({
    found: { ...(!form.until && { until: 'Choose the new day.' }), ...(form.until && form.until < dayOf() && { until: 'That day has passed.' }) },
    send: () => get(supabase.rpc('renew_transport_paper', { p_school_id: school.id, p_staff_id: paper.staff_id, p_kind: paper.kind, p_until: form.until, p_no: form.number })),
    done: async () => { await onSaved(); say(`${PAPERS[paper.kind]} of ${paper.whose} is renewed.`); onClose(); },
  });
  return (
    <Dialog open title={`${PAPERS[paper.kind]} of ${paper.whose}`} onClose={close} onSubmit={send} footer={<><Button type="submit" variant="primary" busy={busy}>Save</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}>
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <div className="ui-form">
        <Field label="Good until" type="date" min={dayOf()} {...box('until')} />
        <Field label="Number" maxLength={40} {...box('number')} />
      </div>
    </Dialog>
  );
}
