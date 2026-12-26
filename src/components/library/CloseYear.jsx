import { useState } from 'react';
import { count, dayOf, money } from '../../lib/format';
import { books, wholeIn } from '../../lib/library';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { together } from '../../lib/textbookReport';
import { useWindow } from '../../lib/useWindow';
import { Button, Dialog, Field, Notice, Section, useToast } from '../../ui';

// The window that closes a year: its report is kept as it is now. The learners of each class can be
// corrected, because they are what a reader looks at first.
//   report   readReport().   onDone  asks for it again
export default function CloseYear({ open, school, report, onDone, onClose }) {
  const say = useToast();
  const { year, classes } = report;
  const [id] = useState(() => crypto.randomUUID());
  const { form, box, wrong, busy, close, save } = useWindow({ open, onClose, start: () => Object.fromEntries(classes.map((one) => [one.id, String(one.learners ?? '')])) });
  const sum = together(classes);
  const isOver = year < Number(dayOf().slice(0, 4));
  const send = () => {
    const typed = classes.map((one) => ({ one, learners: wholeIn(form[one.id]) }));
    save({
      found: Object.fromEntries(typed.filter(({ learners }) => !(learners >= 0 && learners <= 10000)).map(({ one }) => [one.id, 'A number'])),
      send: () => get(supabase.rpc('close_library_year', { p_school_id: school.id, p_id: id, p_year: year, p_rolls: typed.filter(({ one, learners }) => learners !== one.learners).map(({ one, learners }) => ({ level_id: one.level_id, stream: one.stream, learners })) })),
      done: async () => { await onDone(); say(`${year} is closed.`); onClose(); },
    });
  };
  return (
    <Dialog
      open={open} title={`Close ${year}?`} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>Close {year}</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      <div className="lb-form">
        {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
        <div className="lb-part">
          <p>The report of {year} is kept as it is now: <strong>{books(sum.issued || 0)}</strong> given out, <strong>{money(sum.returned)}</strong> returned and <strong>{money(sum.lost)}</strong> lost. It no longer changes when learners move to another class.</p>
          {sum.out > 0 && <p><strong>{books(sum.out)}</strong> {sum.out === 1 ? 'is' : 'are'} not back yet. {sum.out === 1 ? 'It stays' : 'They stay'} with the learners, you can still take {sum.out === 1 ? 'it' : 'them'} back, and the next report shows {sum.out === 1 ? 'it' : 'them'} as from an earlier year.</p>}
          <p>{isOver ? `After this no textbook can be given out on a day in ${year}.` : `After this no more textbooks can be given out in ${year}, so do it when the school year is over.`} If you have to correct something, open the year again.</p>
        </div>
        <Section level={3} title="Learners in each class" description={isOver ? `Counted from who had a book or marks in ${year}. Correct what is wrong.` : `${count(sum.learners || 0, 'learner')} on the register today. Correct a class if it is wrong.`}>
          <div className="lb-rolls">
            {classes.map((one) => <Field key={one.id} label={one.name} inputMode="numeric" {...box(one.id)} />)}
          </div>
        </Section>
      </div>
    </Dialog>
  );
}
