import './stores.css';
import { dayAfter, dayOf } from '../../lib/format';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { startForm, startOf, wrongInStart } from '../../lib/stores';
import { useWindow } from '../../lib/useWindow';
import { Button, Dialog, Field, Notice, useToast } from '../../ui';
import StartBoxes, { StartSum } from './StartBoxes';

// The window for what there was of one item on the first day: to count it, or to put that right.
//   was  its line in the ledger, or nothing when it is not counted yet
export default function StartWindow({ item, was, school, onClose, onSaved }) {
  const say = useToast();
  const { form, box, wrong, busy, close, save } = useWindow({ open: true, onClose, start: () => ({ ...startForm(item, was), day: was?.day || dayOf() }) });
  const send = () => save({
    found: { ...wrongInStart(form, { isNeeded: true }), ...(!(form.day && form.day <= dayOf()) && { day: 'Today, or an earlier day.' }) },
    send: () => { const { quantity, cost, expires_on } = startOf(item, form, was); return get(supabase.rpc('save_store_start', { p_school_id: school.id, p_day: form.day, p_rows: [{ item_id: item.id, quantity, cost, expires_on }] })); },
    done: async () => {
      await onSaved();
      say('Saved.');
      onClose();
    },
  });
  return (
    <Dialog
      open className="ui-dialog-wide" title={was ? `The first count of ${item.name}` : `Count ${item.name}`} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>Save</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      {was && <p className="ui-note">Change this only when the first count was wrong. The audit log keeps what stood here before.</p>}
      <div className="ui-form">
        <StartBoxes item={item} box={box} />
        <Field label="Counted on" type="date" min={dayAfter(dayOf(), -365)} max={dayOf()} {...box('day')} />
      </div>
      <p className="st-sum" aria-live="polite"><StartSum item={item} form={form} /></p>
    </Dialog>
  );
}
