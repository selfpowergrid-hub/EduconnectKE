import { useState } from 'react';
import { dayOf, inWords } from '../../lib/format';
import { books, copiesIn, REASONS, wholeIn } from '../../lib/library';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useWindow } from '../../lib/useWindow';
import { Button, Choice, Dialog, Field, Notice, useToast } from '../../ui';

// The window for books that leave for good: worn out, lost or given away.
//   copies   those of the title.   copy: the one that it is about, when that is chosen
export default function TakeOutWindow({ open, title, copies, copy, onClose, onSaved }) {
  const say = useToast();
  const [id] = useState(() => crypto.randomUUID());
  const here = copies.filter((one) => one.state === 'in');
  const { form, box, set, wrong, busy, isOpen, close, save } = useWindow({ open, onClose, start: { kind: 'worn_out', how: here.some((one) => one.is_marked) ? 'numbers' : 'any', many: '', numbers: copy?.number || '', day: dayOf(), why: '' } });
  const kind = REASONS[form.kind];
  const isAny = !copy && form.how === 'any';
  const read = copy ? { found: [copy], unknown: [], unclear: [] } : copiesIn(form.numbers, copies);
  const away = read.found.filter((one) => one.state !== 'in');
  const many = isAny ? wholeIn(form.many) || 0 : read.found.length;

  const send = () => {
    const numbers = !form.numbers.trim() ? 'Type the numbers of the books.'
      : read.unknown.length ? `This title has no book with number ${inWords(read.unknown)}.`
        : read.unclear.length ? `More than one book has number ${inWords(read.unclear)}. Type all of it.`
          : away.length && `${inWords(away.map((one) => one.number))} ${away.length === 1 ? 'is' : 'are'} not on the shelf.`;
    save({
      found: {
        ...(isAny ? !(many > 0) ? { many: 'Type how many.' } : many > here.length && { many: `There ${here.length === 1 ? 'is' : 'are'} only ${here.length} on the shelf.` } : numbers && { numbers }),
        ...((!form.day || form.day > dayOf()) && { day: form.day ? 'This day is still to come.' : 'Choose the day.' }),
        ...(!form.why.trim() && { why: 'Say it in a few words. It stays in the history.' }),
      },
      send: () => get(supabase.rpc('take_out_library_books', { p_id: id, p_title_id: title.id, p_copy_ids: isAny ? null : read.found.map((one) => one.id), p_quantity: isAny ? many : null, p_kind: form.kind, p_day: form.day, p_reason: form.why.trim() })),
      find: async () => (await get(supabase.from('library_moves').select('id').eq('batch_id', id).limit(1)))[0],
      done: async () => {
        await onSaved();
        say(`${books(many)} taken out of the stock.`);
        onClose();
      },
    });
  };

  return (
    <Dialog
      open={open} title={copy ? `Take out book ${copy.number}` : 'Take books out'} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="danger" busy={busy}>{isOpen ? 'Save again' : many ? `Take out ${books(many)}` : 'Take out'}</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <p>They leave the stock of “{title.name}” for good.</p>
      <div className="ui-choices" role="group" aria-label="Why they leave">
        {Object.entries(REASONS).map(([key, one]) => <Choice key={key} type="radio" name="kind" label={one.name} note={one.note} checked={form.kind === key} onChange={() => set({ kind: key })} />)}
      </div>
      {!copy && (
        <Field as="select" label="Which books" {...box('how')}>
          <option value="numbers">I know their numbers</option>
          <option value="any">I only know how many</option>
        </Field>
      )}
      {!copy && !isAny && <Field label="Their numbers" hint="One after the other, or from one to another: 12, 15-20" {...box('numbers')} />}
      {isAny && <Field label="How many" hint={`${here.length} on the shelf. Those without a number in them go first.`} inputMode="numeric" {...box('many')} />}
      <Field label={kind.why} placeholder={kind.example} {...box('why')} />
      <Field label="Day" type="date" max={dayOf()} {...box('day')} />
    </Dialog>
  );
}
