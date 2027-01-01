import { count } from '../../lib/format';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useWindow } from '../../lib/useWindow';
import { Button, Dialog, Field, Notice, useToast } from '../../ui';

// The window to say that the counting is over. From then on the differences show.
//   one  the count, of get_store_counts()
export default function HandIn({ one, school, mayFinish, onClose, onSaved }) {
  const say = useToast();
  const { box, wrong, busy, isOpen, close, save } = useWindow({ open: true, onClose, start: { counted_with: '' } });
  const left = one.items - one.counted;
  const send = () => save({
    send: () => get(supabase.rpc('hand_in_store_count', { p_school_id: school.id, p_id: one.id, p_counted_with: box('counted_with').value })),
    done: async () => { await onSaved(); say('The numbers are in.'); },
  });
  return (
    <Dialog
      open title="Are all the numbers in?" onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>{isOpen ? 'Send again' : 'The numbers are in'}</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      {left > 0 && <Notice tone="warn">{count(left, 'item is', 'items are')} not counted. {left === 1 ? 'It stays' : 'They stay'} as the app has {left === 1 ? 'it' : 'them'}.</Notice>}
      <p>After this the app shows what differs. {mayFinish ? 'Nothing changes in the stock until you finish the count.' : 'Nothing changes in the stock until someone with full control, such as the head, finishes the count.'}</p>
      <Field label="Who counted with you" placeholder="Such as the deputy, or a member of the committee" maxLength={200} {...box('counted_with')} />
    </Dialog>
  );
}
