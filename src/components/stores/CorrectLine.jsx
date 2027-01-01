import './stores.css';
import { countBoxes, countedIn, isDifferent, wrongInBoxes } from '../../lib/counts';
import { dayOf, longDate } from '../../lib/format';
import { get } from '../../lib/saving';
import { amountInWords } from '../../lib/stores';
import { supabase } from '../../lib/supabase';
import { useWindow } from '../../lib/useWindow';
import { Button, Choice, Dialog, Field, Notice, useToast } from '../../ui';
import CountBoxes from './CountBoxes';

// The window to say why something differs, or to put its number right, before the count is finished.
//   one   the count.   line: one of its lines
export default function CorrectLine({ one, line, school, onClose, onSaved }) {
  const say = useToast();
  const { form, box, set, wrong, busy, isOpen, close, save } = useWindow({ open: true, onClose, start: { ...countBoxes(line), reason: line.reason || '', how: 'typed' } });
  const now = Object.keys(wrongInBoxes(form)).length ? null : countedIn(line, form);
  const isChanged = now !== line.counted;
  const isAgain = isChanged && form.how === 'again';
  const send = () => save({
    found: wrongInBoxes(form, { isNeeded: true }),
    send: () => get(supabase.rpc('save_store_count', { p_school_id: school.id, p_id: one.id, p_day: isAgain ? dayOf() : line.day, p_rows: [{ item_id: line.item_id, reason: form.reason, counted: now, again: isAgain }] })),
    done: async () => { await onSaved(); say(`${line.name} is saved.`); onClose(); },
  });
  return (
    <Dialog
      open title={line.name} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>{isOpen ? 'Save again' : 'Save'}</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <p>{amountInWords(line, line.counted)} {line.counted === 1 ? 'was' : 'were'} counted on {longDate(line.day)}. By the app there should be {amountInWords(line, line.expected)}.</p>
      <div className="ui-form"><CountBoxes item={line} box={box} /></div>
      {isChanged && now !== null && (
        <div className="ui-choices" role="group" aria-label="Why the number changes">
          <Choice type="radio" name="how" label="It was typed wrongly" note="This is what was there when it was counted." checked={form.how === 'typed'} onChange={() => set({ how: 'typed' })} />
          <Choice type="radio" name="how" label="It was counted again" note="This is what is there now." checked={form.how === 'again'} onChange={() => set({ how: 'again' })} />
        </div>
      )}
      <Field label="Why it differs" placeholder={isDifferent(line) && line.differs < 0 ? 'Such as eaten by rats, or a voucher that was not written' : 'If you know it'} maxLength={200} {...box('reason')} />
    </Dialog>
  );
}
