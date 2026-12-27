import { useState } from 'react';
import '../finance/finance.css';
import { amountOf } from '../../lib/feeWork';
import { dayOf, kes, longDate } from '../../lib/format';
import { classOfLoss, DECISIONS, decisionsFor, isUnsettled, LOSSES, mayUndo, moreAbout } from '../../lib/followUp';
import { CONDITIONS } from '../../lib/library';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useSendId } from '../../lib/useSendId';
import { useWindow } from '../../lib/useWindow';
import { Badge, Button, Choice, Dialog, Field, Notice, useAsk, useToast } from '../../ui';
import { Facts } from '../common/Paper';
import { Contact } from './Missing';

const BACK = {
  to_charge: 'Finance does not get it any more. You can decide again.', replaced: 'The new copy leaves the stock, as if it had never come. You can decide again.', excused: 'You can decide again.',
  paid: 'You can decide again.', found: 'The book leaves the stock again, as lost.', charge_back: 'The book leaves the stock again, as lost. The charge stays.',
};

// The window with one lost book: what is known about it, and what is done about it.
//   onChanged  asks the page behind it for its figures again
export default function LossWindow({ open, loss, school, access, onClose, onChanged }) {
  const say = useToast();
  const ask = useAsk();
  const today = dayOf();
  const [idFor, arrived] = useSendId();
  const [undoing, setUndoing] = useState({ busy: false, problem: '' });
  const { form, box, set, wrong, busy, close, save } = useWindow({ open, onClose, start: { how: loss.state === 'to_charge' ? 'to_charge' : '', amount: loss.amount || loss.price || '', number: '', condition: 'new', day: today, note: '' } });
  const decisions = decisionsFor(loss, access);
  const how = decisions.includes(form.how) ? form.how : '';
  const needsAmount = how === 'to_charge' || how === 'paid';
  const amount = amountOf(form.amount);
  const isWaiting = busy || undoing.busy;
  const refreshed = async (error) => { if (error.hint === 'changed') await onChanged(); throw error; };

  const send = () => {
    const line = { loan_id: loss.id, ...(needsAmount && { amount }), ...(how === 'replaced' && { number: form.number.trim() || null, condition: form.condition }) };
    const values = { p_how: how, p_lines: [line], p_day: form.day, p_note: form.note.trim() || null };
    setUndoing({ busy: false, problem: '' });
    save({
      found: {
        ...(needsAmount && !(amount > 0) && { amount: 'Type the amount.' }),
        ...((!form.day || form.day > today) && { day: form.day ? 'This day is still to come.' : 'Choose the day.' }),
        ...(how === 'paid' && !form.note.trim() && { note: 'Say how, such as the number of the receipt.' }),
        ...(how === 'excused' && !form.note.trim() && { note: 'Say why. It stays in the history.' }),
      },
      send: () => get(supabase.rpc('settle_library_losses', { p_school_id: school.id, p_id: idFor(values), ...values })).catch(refreshed),
      done: async ({ answer }) => {
        arrived();
        await onChanged();
        say(`${loss.number} ${DECISIONS[how].done}.${answer.numbers.length ? ` Write number ${answer.numbers[0]} in the new book.` : ''}`);
        onClose();
      },
    });
  };
  const undo = async () => {
    if (!await ask({ title: `Undo “${LOSSES[loss.state].name}”?`, action: 'Undo', body: BACK[loss.state] })) return;
    setUndoing({ busy: true, problem: '' });
    try {
      await get(supabase.rpc('undo_library_loss', { p_school_id: school.id, p_loan_id: loss.id }));
      await onChanged();
      say('Undone.');
      onClose();
    } catch (error) {
      if (error.hint === 'changed') await onChanged();
      setUndoing({ busy: false, problem: saveProblem(error) });
    }
  };

  const problem = wrong.save || undoing.problem;
  return (
    <Dialog
      open={open} title={`${loss.title}, ${loss.number}`} onClose={close} onSubmit={decisions.length ? () => { if (how && !isWaiting) send(); } : undefined}
      footer={(
        <>
          {decisions.length > 0 && <Button type="submit" variant="primary" busy={busy} disabled={!how || isWaiting}>Save</Button>}
          {mayUndo(loss, access) && <Button busy={undoing.busy} disabled={isWaiting} onClick={undo}>Undo “{LOSSES[loss.state].name}”</Button>}
          <Button disabled={isWaiting} onClick={close}>Close</Button>
        </>
      )}
    >
      {problem && <Notice tone="bad">{problem}</Notice>}
      <div>
        <p><strong>{loss.name}</strong> <Badge tone={LOSSES[loss.state].tone}>{LOSSES[loss.state].name}</Badge></p>
        <p className="ui-lead">{[classOfLoss(loss), loss.adm_no && `number ${loss.adm_no}`].filter(Boolean).join(', ')}{loss.is_staff ? !loss.staff_id && '. No longer on the list of staff' : !loss.student_id && '. No longer on the register'}</p>
        {moreAbout(loss) && <p>{moreAbout(loss)}.</p>}
      </div>
      <Facts facts={[
        ['Got it on', longDate(loss.given_on)], [loss.how === 'lost' ? 'Lost on' : 'Came back on', longDate(loss.ended_on)], ['Recorded by', loss.said_by], ['Price of a new one', loss.price ? kes(loss.price) : 'Not known'],
        ['Guardian', loss.contact && <Contact contact={loss.contact} />], [loss.state === 'to_charge' ? 'Sent to Finance by' : 'Decided by', loss.by],
      ]} />
      {decisions.length > 0 && (
        <div className="lb-kinds" role="group" aria-label="What happens about it">
          {decisions.map((key) => <Choice key={key} type="radio" name="how" label={DECISIONS[key].name} note={DECISIONS[key].note} checked={how === key} onChange={() => set({ how: key, note: '' })} />)}
        </div>
      )}
      {how && (
        <div className="ui-form">
          {needsAmount && <Field label="Amount (KES)" inputMode="decimal" hint={how === 'to_charge' && !loss.price ? 'This title has no price yet. You can add it in Titles.' : undefined} {...box('amount')} />}
          {how === 'replaced' && <Field label="Number in the new copy" hint="Leave it empty, and the app gives the next number" {...box('number')} />}
          {how === 'replaced' && <Field as="select" label="How it is" {...box('condition')}>{Object.entries(CONDITIONS).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</Field>}
          <Field label="Day" type="date" min={loss.ended_on} max={today} {...box('day')} />
          <div className="ui-form-wide"><Field label={{ excused: 'Why nobody pays', paid: 'How it was paid' }[how] || 'Note, if you like'} placeholder={{ excused: 'Such as damaged by rain in the store', paid: 'Such as cash, receipt 214' }[how]} {...box('note')} /></div>
        </div>
      )}
      {isUnsettled(loss) && !decisions.length && <p className="ui-lead">You can look at it. Someone who works in the library decides what happens.</p>}
    </Dialog>
  );
}
