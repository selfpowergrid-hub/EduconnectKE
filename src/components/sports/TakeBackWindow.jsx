import { PackageCheck } from 'lucide-react';
import { count, dayOf } from '../../lib/format';
import { get } from '../../lib/saving';
import { ENDS, kitInWords, pieces } from '../../lib/sportsKit';
import { supabase } from '../../lib/supabase';
import { useSendId } from '../../lib/useSendId';
import { useWindow } from '../../lib/useWindow';
import { Button, Dialog, Field, Notice, useToast } from '../../ui';

const BOXES = { returned: 'Came back', worn_out: 'Broken', lost: 'Lost' };
const whole = (text) => (/^\d{0,4}$/.test(text.trim()) ? Number(text || 0) : NaN);

// What came back, what is broken, and what was lost. One piece: one of the three. Several: how many
// of each, and the rest stays with them.
//   loans  lines of get_sports_kit().out
export default function TakeBackWindow({ loans, school, onClose, onSaved }) {
  const say = useToast();
  const [idFor, arrived] = useSendId();
  const { form, box, set, wrong, busy, close, save } = useWindow({
    open: true, onClose,
    start: () => ({ day: dayOf(), how: Object.fromEntries(loans.map((one) => [one.id, one.quantity === 1 ? 'returned' : { returned: String(one.quantity), worn_out: '', lost: '' }])) }),
  });
  const numbersOf = (loan) => { const how = form.how[loan.id]; return loan.quantity === 1 ? { [how]: 1 } : { returned: whole(how.returned), worn_out: whole(how.worn_out), lost: whole(how.lost) }; };
  const sumOf = (loan) => Object.values(numbersOf(loan)).reduce((sum, n) => sum + n, 0);
  const send = () => {
    const lines = loans.map((one) => ({ loan_id: one.id, ...numbersOf(one) }));
    const bad = loans.filter((one) => !(sumOf(one) > 0 && sumOf(one) <= one.quantity));
    save({
      found: {
        ...Object.fromEntries(bad.map((one) => [one.id, sumOf(one) > one.quantity ? `${one.name} has only ${one.quantity}.` : 'Type how many.'])),
        ...(!form.day && { day: 'Choose the day.' }), ...(form.day > dayOf() && { day: 'That day has not come yet.' }),
      },
      send: () => get(supabase.rpc('take_back_sport_kit', { p_school_id: school.id, p_id: idFor({ lines, day: form.day }), p_day: form.day, p_lines: lines })).catch(async (error) => { if (error.hint === 'changed') await onSaved(); throw error; }),
      done: async ({ answer }) => {
        arrived();
        await onSaved();
        say(`${[answer.returned && `${count(answer.returned, 'piece')} back in the store`, answer.worn_out && `${answer.worn_out} broken`, answer.lost && `${answer.lost} lost`].filter(Boolean).join(', ')}.${answer.lost ? ' Say under “Lost and damaged” what happens about it.' : ''}`);
        onClose();
      },
    });
  };
  return (
    <Dialog
      open title={loans.length === 1 ? `Take back from ${loans[0].name}` : `Take back ${count(pieces(loans), 'piece')}`} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" icon={PackageCheck} busy={busy}>Save</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <ul className="sp-rows sp-back-rows" aria-label="What came back">
        {loans.map((one) => {
          const left = one.quantity - sumOf(one);
          return (
            <li key={one.id}>
              <span><strong>{loans.length === 1 ? kitInWords(one) : one.name}</strong>{loans.length > 1 && <span className="ui-small">{kitInWords(one)}</span>}</span>
              {one.quantity === 1 ? (
                <div className="sp-yesno" role="radiogroup" aria-label={`${kitInWords(one)} of ${one.name}`}>
                  {ENDS.map((end) => <label key={end.id} className="sp-chip"><input type="radio" name={one.id} checked={form.how[one.id] === end.id} onChange={() => set({ how: { ...form.how, [one.id]: end.id } })} />{end.label}</label>)}
                </div>
              ) : (
                <div className="sp-counts">
                  {Object.entries(BOXES).map(([key, label]) => <Field key={key} label={label} inputMode="numeric" autoComplete="off" value={form.how[one.id][key]} onChange={(event) => set({ how: { ...form.how, [one.id]: { ...form.how[one.id], [key]: event.target.value } } })} />)}
                  {left > 0 && left < one.quantity && <p className="ui-small">{left === 1 ? '1 stays' : `${left} stay`} with {one.name}.</p>}
                </div>
              )}
              {wrong[one.id] && <p className="ui-field-error">{wrong[one.id]}</p>}
            </li>
          );
        })}
      </ul>
      <Field label="Day" type="date" max={dayOf()} {...box('day')} />
      <p className="ui-small">What is broken or lost leaves the stock.</p>
    </Dialog>
  );
}
