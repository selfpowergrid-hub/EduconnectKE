import { useState } from 'react';
import './stores.css';
import { countName, isOpen } from '../../lib/counts';
import { count } from '../../lib/format';
import { get } from '../../lib/saving';
import { isUncounted, usedWords } from '../../lib/stores';
import { supabase } from '../../lib/supabase';
import { oneCount } from '../../lib/useCounts';
import { useWindow } from '../../lib/useWindow';
import { Button, Dialog, Field, Notice, useToast } from '../../ui';

// The window to begin a stock count: of everything, of one kind, or of one store.
//   items   of useStores().   counts: of useCounts(), to say what is being counted already
//   onSaved (id) of the new count
export default function StartCount({ school, items, counts, onClose, onSaved }) {
  const say = useToast();
  const [id] = useState(() => crypto.randomUUID()); // saving twice then makes one
  const { form, box, wrong, busy, isOpen: isSent, close, save } = useWindow({ open: true, onClose, start: { kind: '', place: '', note: '' } });
  const used = items.filter((one) => one.is_active);
  const isHere = (one) => (!form.kind || one.kind === form.kind) && (!form.place || one.place === form.place);
  const some = used.filter((one) => one.is_counted && isHere(one));
  const never = used.filter((one) => isUncounted(one) && isHere(one));
  const open = counts.filter(isOpen);
  const pick = (key, label, all) => {
    const names = usedWords(used.filter((one) => one.is_counted), key);
    return names.length > 0 && <Field as="select" label={label} {...box(key)}><option value="">{all}</option>{names.map((name) => <option key={name} value={name}>{name}</option>)}</Field>;
  };
  const send = () => save({
    found: some.length ? {} : { kind: 'There is nothing to count there.' },
    send: () => get(supabase.rpc('start_store_count', { p_school_id: school.id, p_id: id, p_kind: form.kind || null, p_place: form.place || null, p_note: form.note })),
    find: () => oneCount(school.id, id),
    done: async ({ answer, found }) => { say(`${(found || answer).count_no} is started.`); onSaved(id); },
  });
  return (
    <Dialog
      open title="Start a count" onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>{isSent ? 'Start again' : 'Start'}</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      {open.length > 0 && <Notice>{open.map((one) => `${one.count_no}, the count of ${countName(one).slice(9)},`).join(' and ')} {open.length === 1 ? 'is' : 'are'} not finished yet. An item can be in one count at a time.</Notice>}
      <div className="ui-form">
        {pick('kind', 'Kind', 'Every kind')}
        {pick('place', 'Kept in', 'Every place')}
        <Field label="Note" placeholder="Such as end of Term 2" maxLength={200} {...box('note')} />
      </div>
      <p>{some.length ? `${count(some.length, 'item')} to count. The app does not show how much it expects until the numbers are in.` : 'There is nothing to count there.'}</p>
      {never.length > 0 && <p className="ui-note">{count(never.length, 'item was', 'items were')} never counted, so {never.length === 1 ? 'it is' : 'they are'} not in it. {never.length === 1 ? 'It has' : 'They have'} the first count, under Stock.</p>}
    </Dialog>
  );
}
