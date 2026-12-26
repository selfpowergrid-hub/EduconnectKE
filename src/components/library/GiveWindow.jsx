import { useState } from 'react';
import { count, inWords, longDate } from '../../lib/format';
import { books, byNumber, runs } from '../../lib/library';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { givenBy, linesOf } from '../../lib/textbooks';
import { useWindow } from '../../lib/useWindow';
import { Button, Choice, Dialog, Notice } from '../../ui';

// The last look before books are given to a class.
//   chosen     the titles, from planClass()
//   onRefresh  asks for the class again: someone else changed something in the meantime
//   onSaved    gets the id of what was given in one go
export default function GiveWindow({ open, school, name, day, chosen, onRefresh, onClose, onSaved }) {
  const [id] = useState(() => crypto.randomUUID()); // the database gives nothing twice for one id
  const { form, set, wrong, busy, isOpen, close, save } = useWindow({ open, onClose, start: { isMarked: false } });
  const many = givenBy(chosen);
  const sharing = chosen.flatMap((one) => one.shares).length;
  const without = chosen.filter((one) => one.without.length);
  const isUnmarked = chosen.some((one) => one.title.unmarked > 0 && one.lines.length);
  const { lines, shares } = linesOf(chosen);
  const send = () => save({
    send: () => get(supabase.rpc('give_library_books', { p_school_id: school.id, p_id: id, p_day: day, p_lines: lines, p_shares: shares, p_is_marked: form.isMarked })).catch(async (error) => {
      if (error.hint === 'changed') await onRefresh();
      throw error;
    }),
    find: async () => (await get(supabase.from('library_loans').select('id').eq('given_batch', id).limit(1)))[0] || (shares.length > 0 && (await get(supabase.from('library_sharers').select('id').eq('batch_id', id).limit(1)))[0]),
    done: () => onSaved(id),
  });
  return (
    <Dialog
      open={open} title={many ? `Give ${books(many)} to ${name}` : `Let ${count(sharing, 'learner')} share`} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>{isOpen ? 'Save again' : many ? `Give ${books(many)}` : 'Save'}</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <p>On {longDate(day)}. {many ? 'Put the books in this order, and hand them out one after the other.' : 'Each reads with someone who has the book, until you give them their own.'}</p>
      <ul className="lb-sum">
        {chosen.map((one) => (
          <li key={one.id}>
            <span><strong>{one.title.name}</strong><span className="ui-small lb-number">{inWords(runs(one.lines.map((row) => ({ number: row.number })).sort(byNumber).map((row) => row.number)), 4)}</span></span>
            <strong>{many ? one.lines.length : one.shares.length}</strong>
          </li>
        ))}
      </ul>
      {sharing > 0 && many > 0 && <p>{count(sharing, 'learner reads', 'learners read')} with someone else.</p>}
      {without.map((one) => <Notice key={one.id} tone="warn">{one.without.length === 1 ? `${one.without[0].learner.name} gets` : `${one.without.length} learners get`} no “{one.title.name}”: there {one.numbers.length === 1 ? 'is' : 'are'} too few.</Notice>)}
      {isUnmarked && <Choice type="checkbox" label="The numbers are written in these books" note="Leave it open if you still have to write them in. The list that you can print next has them." checked={form.isMarked} onChange={(event) => set({ isMarked: event.target.checked })} />}
    </Dialog>
  );
}
