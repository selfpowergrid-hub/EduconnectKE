import { count, dayAfter, dayOf, longDate } from '../../lib/format';
import { daysLate, lateInWords } from '../../lib/lending';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useWindow } from '../../lib/useWindow';
import { Button, Dialog, Field, Notice, useToast } from '../../ui';

// The window to give someone more time with a book.
//   loan   { id, title, number, due_on, renewals }     name, isStaff: who has it
//   days   how long a book is lent as a rule, or nothing: then no day is filled in
export default function RenewWindow({ open, loan, name, isStaff, days, school, onClose, onChanged }) {
  const say = useToast();
  const today = dayOf();
  const { form, box, wrong, busy, close, save } = useWindow({ open, onClose, start: { day: days ? dayAfter(today, days) : '' } });
  const send = () => save({
    found: {
      ...(!form.day && !isStaff && { day: 'Choose the day.' }), ...(form.day && form.day < today && { day: 'This day is over.' }), ...(form.day > dayAfter(today, 731) && { day: 'That is more than two years away.' }),
    },
    send: () => get(supabase.rpc('renew_library_loans', { p_school_id: school.id, p_loan_ids: [loan.id], p_due_on: form.day || null })).catch(async (error) => { if (error.hint === 'changed') await onChanged(); throw error; }),
    done: async () => {
      await onChanged();
      say(form.day ? `${name} has ${loan.number} until ${longDate(form.day)} now.` : `${name} keeps ${loan.number}, without a day.`);
      onClose();
    },
  });
  return (
    <Dialog
      open={open} title={`More time for ${loan.number}?`} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>Save</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <p><strong>{loan.title}</strong>, with {name}. {loan.due_on ? `It was due on ${longDate(loan.due_on)}${daysLate(loan) ? `, so it is ${lateInWords(loan)}` : ''}.` : 'It has no day to come back.'}{loan.renewals > 0 && ` They had more time ${loan.renewals === 1 ? 'once' : count(loan.renewals, 'time')} already.`}</p>
      <Field label="Bring it back by" type="date" min={today} hint={isStaff ? 'Leave it empty, and they keep it' : undefined} {...box('day')} />
    </Dialog>
  );
}
