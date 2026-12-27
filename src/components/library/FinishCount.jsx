import { count, kes } from '../../lib/format';
import { books, total } from '../../lib/library';
import { get } from '../../lib/saving';
import { hasDifference, isToCount, sumOf, worthOf } from '../../lib/stockCount';
import { supabase } from '../../lib/supabase';
import { useSendId } from '../../lib/useSendId';
import { useWindow } from '../../lib/useWindow';
import { Button, Dialog, Field, Notice, useToast } from '../../ui';

// The window that ends a count: the stock becomes what was counted.
//   leave      the ids of titles for which the stock stays as it is
//   onChanged  someone counted on in the meantime: asks for the figures again
export default function FinishCount({ open, school, stockCount, rows, leave, onChanged, onDone, onClose }) {
  const say = useToast();
  const [idFor, arrived] = useSendId();
  const { box, form, wrong, busy, close, save } = useWindow({ open, onClose, start: { note: '' } });
  const taken = rows.filter((row) => row.counted !== null && !leave.has(row.id));
  const sum = sumOf(taken);
  const left = rows.filter((row) => leave.has(row.id) && hasDifference(row));
  const open2 = rows.filter(isToCount);
  const send = () => save({
    found: { ...(form.note.trim().length > 1000 && { note: 'This is too long.' }) },
    send: async () => {
      const values = { p_leave: [...leave], p_note: form.note.trim() || null, p_sees: { missing: sum.missing, found: sum.found, back: sum.back } };
      try {
        return await get(supabase.rpc('finish_library_count', { p_school_id: school.id, p_count_id: stockCount.id, p_id: idFor(values), ...values }));
      } catch (error) {
        if (error.hint === 'changed' || error.hint === 'closed') await onChanged();
        throw error;
      }
    },
    done: async () => { arrived(); await onDone(); say('The count is finished, and the stock is up to date.'); onClose(); },
  });
  return (
    <Dialog
      open={open} title="Finish the count?" onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>Finish the count</Button><Button disabled={busy} onClick={close}>Not yet</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      {sum.missing + sum.found + sum.back > 0 ? (
        <>
          <p>The stock becomes what was counted:</p>
          <ul className="lb-notes">
            {sum.missing > 0 && <li><strong>{books(sum.missing)}</strong> {sum.missing === 1 ? 'is' : 'are'} missing and {sum.missing === 1 ? 'leaves' : 'leave'} the stock{worthOf(taken) > 0 && `, worth ${kes(worthOf(taken))}`}.</li>}
            {sum.found > 0 && <li><strong>{books(sum.found)}</strong> that had left {sum.found === 1 ? 'is' : 'are'} in the stock again.</li>}
            {sum.back > 0 && <li><strong>{books(sum.back)}</strong> on the shelf {sum.back === 1 ? 'is' : 'are'} taken back from whoever had {sum.back === 1 ? 'it' : 'them'}.</li>}
          </ul>
        </>
      ) : <p>Nothing in the stock changes: every book that was counted is where it should be.</p>}
      {left.length > 0 && <p>{count(left.length, 'title stays', 'titles stay')} as {left.length === 1 ? 'it is' : 'they are'}, because you took the tick away.</p>}
      {sum.extra > 0 && <p>{books(sum.extra)} too many {sum.extra === 1 ? 'is' : 'are'} only noted in the report. Record {sum.extra === 1 ? 'it' : 'them'} under Books received.</p>}
      {open2.length > 0 && <Notice tone="warn">{count(open2.length, 'title was', 'titles were')} not counted, with {books(total(open2, (row) => row.expected))}. {open2.length === 1 ? 'It stays' : 'They stay'} as {open2.length === 1 ? 'it is' : 'they are'}. Is there no book at all of one? Then type 0 first.</Notice>}
      <Field as="textarea" label="Remark, if you want" placeholder="Such as who helped, or why books are missing" {...box('note')} />
      <p>You can undo all of it as long as nothing else happens to these books.</p>
    </Dialog>
  );
}
