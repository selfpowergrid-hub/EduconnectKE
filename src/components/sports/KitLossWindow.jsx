import { useState } from 'react';
import { amountOf } from '../../lib/feeWork';
import { LOSSES } from '../../lib/followUp';
import { className, dayOf } from '../../lib/format';
import { get } from '../../lib/saving';
import { fullDate } from '../../lib/sports';
import { costOf, DECISIONS, decisionsFor, kitInWords, mayUndo, moreAboutKit, priceInWords } from '../../lib/sportsKit';
import { supabase } from '../../lib/supabase';
import { useSendId } from '../../lib/useSendId';
import { useWindow } from '../../lib/useWindow';
import { Badge, Button, Choice, Dialog, Field, Notice, useToast } from '../../ui';

const NOTES = {
  paid: { label: 'How it was paid', example: 'Such as cash, receipt 214', empty: 'Say how, such as the number of the receipt.' },
  excused: { label: 'Why nobody pays', example: 'Such as torn in a match', empty: 'Say why.' },
  to_charge: { label: 'Note for Finance', example: '' }, found: { label: 'Note', example: '' }, replaced: { label: 'Note', example: '' },
};

// What happens about something that was lost or came back broken.
//   loss  a line of get_sports_kit().lost
export default function KitLossWindow({ loss, canCharge, school, access, onClose, onSaved }) {
  const say = useToast();
  const [idFor, arrived] = useSendId();
  const [how, setHow] = useState('');
  const { form, box, set, wrong, busy, close, save } = useWindow({ open: true, onClose, start: () => ({ amount: loss.amount ? String(loss.amount) : costOf(loss), note: '', day: dayOf() }) });
  const choices = decisionsFor(loss, access, canCharge);
  const withAmount = how === 'to_charge' || how === 'paid';
  const refreshed = async (error) => { if (error.hint === 'changed') await onSaved(); throw error; };
  const settle = () => {
    const values = { p_how: how, p_lines: [{ loan_id: loss.id, ...(withAmount && { amount: amountOf(form.amount) }) }], p_day: form.day, p_note: form.note.trim() || null };
    save({
      found: {
        ...(withAmount && !(amountOf(form.amount) > 0) && { amount: 'Type the amount.' }),
        ...(NOTES[how].empty && !form.note.trim() && { note: NOTES[how].empty }),
        ...(!form.day && { day: 'Choose the day.' }), ...(form.day > dayOf() && { day: 'That day has not come yet.' }), ...(form.day && form.day < loss.ended_on && { day: 'It was lost after that day.' }),
      },
      send: () => get(supabase.rpc('settle_sport_kit', { p_school_id: school.id, p_id: idFor(values), ...values })).catch(refreshed),
      done: async () => { arrived(); await onSaved(); say(`${kitInWords(loss)} ${DECISIONS[how].done}.`); onClose(); },
    });
  };
  const undo = (name, done) => save({
    send: () => get(supabase.rpc(name, { p_school_id: school.id, p_loan_id: loss.id })).catch(refreshed),
    done: async () => { await onSaved(); say(done); onClose(); },
  });
  const canReopen = access.can('sports.edit') && (loss.state === 'open' || loss.state === 'worn_out');
  return (
    <Dialog
      open title={kitInWords(loss)} onClose={close} onSubmit={choices.length ? () => { if (how && !busy) settle(); } : undefined}
      footer={(
        <>
          {choices.length > 0 && <Button type="submit" variant="primary" busy={busy} disabled={!how}>Save</Button>}
          {mayUndo(loss, access, canCharge) && <Button disabled={busy} onClick={() => undo('undo_sport_kit', 'That is undone.')}>Undo “{LOSSES[loss.state].name}”</Button>}
          {canReopen && <Button disabled={busy} onClick={() => undo('reopen_sport_kit', `${loss.name} has it again.`)}>They still have it</Button>}
          <Button disabled={busy} onClick={close}>Close</Button>
        </>
      )}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <div>
        <p><strong>{loss.name}</strong> <Badge tone={LOSSES[loss.state].tone}>{LOSSES[loss.state].name}</Badge></p>
        <p className="ui-lead">{loss.is_staff ? 'Member of staff' : [className(loss.level_id, loss.stream), loss.adm_no].filter(Boolean).join(', ')}</p>
      </div>
      <p>{loss.how === 'lost' ? 'Lost' : 'Came back broken'} on {fullDate(loss.ended_on)}, given on {fullDate(loss.given_on)}. {priceInWords(loss)}</p>
      {moreAboutKit(loss) && <p>{moreAboutKit(loss)}.</p>}
      {loss.state === 'charged' && <Notice>It is on an invoice. When it is found, say so here. Otherwise only Finance can take it off.</Notice>}
      {choices.length > 0 && (
        <>
          <div className="sp-kinds" role="group" aria-label="What happens about it">
            {choices.map((key) => <Choice key={key} type="radio" name="how" label={DECISIONS[key].name} note={DECISIONS[key].note} checked={how === key} onChange={() => { setHow(key); set({}); }} />)}
          </div>
          {how && (
            <div className="ui-form">
              {withAmount && <Field label="Amount (KES)" inputMode="decimal" {...box('amount')} />}
              <Field label="Day" type="date" max={dayOf()} {...box('day')} />
              <div className="ui-form-wide"><Field label={NOTES[how].label} placeholder={NOTES[how].example} maxLength={200} {...box('note')} /></div>
            </div>
          )}
        </>
      )}
    </Dialog>
  );
}
