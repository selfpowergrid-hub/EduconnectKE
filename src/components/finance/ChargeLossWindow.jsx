import { useState } from 'react';
import { amountOf } from '../../lib/feeWork';
import { dayOf, kes, longDate } from '../../lib/format';
import { classOfLoss, LOSSES } from '../../lib/followUp';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useSendId } from '../../lib/useSendId';
import { useWindow } from '../../lib/useWindow';
import { Badge, Button, Choice, Dialog, Field, Notice, useToast } from '../../ui';
import { Facts } from '../common/Paper';

const waysOf = (of) => ({
  sent_back: { name: 'Do not charge it', note: `It goes back to ${of.inText}, with your reason`, label: 'Why it is not charged', example: 'Such as the family has a full bursary', empty: `Say why. ${of.department} sees it.`, done: `goes back to ${of.inText}` },
  paid: { name: 'It is paid already', note: 'In another way than on the invoice', label: 'How it was paid', example: 'Such as cash, receipt 214', empty: 'Say how, such as the number of the receipt.', done: 'is paid' },
});

// The window for Finance with something that was lost: before it is charged, a way to send it back; after
// that, a way to take the charge off.
export default function ChargeLossWindow({ open, loss, school, mayEdit, of, onClose, onChanged }) {
  const WAYS = waysOf(of);
  const idName = of.idName || 'loan_id';
  const name = loss.number || loss.title;
  const say = useToast();
  const [idFor, arrived] = useSendId();
  const [how, setHow] = useState('');
  const { form, box, set, wrong, busy, close, save } = useWindow({ open, onClose, start: { note: '', amount: loss.amount } });
  const isCharged = loss.state === 'charged';
  const amount = amountOf(form.amount);
  const refreshed = async (error) => { if (error.hint === 'changed') await onChanged(); throw error; };
  const settle = () => {
    const values = { p_how: how, p_lines: [{ [idName]: loss.id, ...(how === 'paid' && { amount }) }], p_day: dayOf(), p_note: form.note.trim() || null };
    save({
      found: { ...(!form.note.trim() && { note: WAYS[how].empty }), ...(how === 'paid' && !(amount > 0) && { amount: 'Type the amount.' }) },
      send: () => get(supabase.rpc(of.settles, { p_school_id: school.id, p_id: idFor(values), ...values })).catch(refreshed),
      done: async () => { arrived(); await onChanged(); say(`${name} ${WAYS[how].done}.`); onClose(); },
    });
  };
  const takeOff = () => save({
    send: () => get(supabase.rpc(of.takesOff, { p_school_id: school.id, [`p_${idName}`]: loss.id })).catch(refreshed),
    done: async () => { await onChanged(); say(`${kes(loss.amount)} taken off. It waits under “To charge” again.`); onClose(); },
  });
  return (
    <Dialog
      open={open} title={[loss.title, loss.number].filter(Boolean).join(', ')} onClose={close} onSubmit={mayEdit && !isCharged ? () => { if (how && !busy) settle(); } : undefined}
      footer={(
        <>
          {mayEdit && (isCharged ? <Button busy={busy} onClick={takeOff}>Take the charge off</Button> : <Button type="submit" variant="primary" busy={busy} disabled={!how}>Save</Button>)}
          <Button disabled={busy} onClick={close}>Close</Button>
        </>
      )}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <div>
        <p><strong>{loss.name}</strong> <Badge tone={LOSSES[loss.state].tone}>{isCharged ? 'Charged' : 'To charge'}</Badge></p>
        <p className="ui-lead">{[classOfLoss(loss), loss.adm_no && `number ${loss.adm_no}`].filter(Boolean).join(', ')}</p>
      </div>
      <Facts facts={[
        ['Amount', kes(loss.amount)], ['Price of a new one', loss.price && kes(loss.price)], ['Invoice', isCharged && loss.invoice_no], ['Got it on', longDate(loss.given_on)],
        of.isGoods ? ['Issue voucher', loss.siv_no] : [loss.how === 'lost' ? 'Lost on' : 'Came back damaged on', longDate(loss.ended_on)], ['Asked for by', loss.asked_by], [isCharged && 'Charged on', isCharged && longDate(loss.day)], [isCharged && 'Charged by', isCharged && loss.by], ['Note', loss.note],
      ]} />
      {mayEdit && !isCharged && (
        <>
          <p>To charge it, tick it in the list. Or choose:</p>
          <div className="lb-kinds" role="group" aria-label="What else can be done">
            {Object.entries(WAYS).map(([key, one]) => <Choice key={key} type="radio" name="way" label={one.name} note={one.note} checked={how === key} onChange={() => { setHow(key); set({ note: form.note }); }} />)}
          </div>
          {how && <div className="ui-form">{how === 'paid' && <Field label="Amount (KES)" inputMode="decimal" {...box('amount')} />}<div className="ui-form-wide"><Field label={WAYS[how].label} placeholder={WAYS[how].example} {...box('note')} /></div></div>}
        </>
      )}
      {mayEdit && isCharged && <p className="ui-lead">Take it off when it should not have been charged. The line leaves the invoice, and what was paid for it goes to what they still owe.</p>}
    </Dialog>
  );
}
