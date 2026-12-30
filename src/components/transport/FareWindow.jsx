import { changeInWords, isCharged, termInWords } from '../../lib/busFares';
import { amountOf } from '../../lib/feeWork';
import { kes } from '../../lib/format';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useSendId } from '../../lib/useSendId';
import { useWindow } from '../../lib/useWindow';
import { Button, Dialog, Field, Notice, useToast } from '../../ui';

// The window to charge one learner another amount than the fare, or to change what they were charged.
export function AmountWindow({ one, data, school, onClose, onSaved }) {
  const say = useToast();
  const [idFor, arrived] = useSendId();
  const { form, box, wrong, busy, close, save } = useWindow({ open: true, onClose, start: { amount: one.changed && one.fare !== null ? String(Number(one.fare)) : '', reason: '' } });
  const was = isCharged(one) ? Number(one.amount) : null;
  const fare = one.fare === null ? null : Number(one.fare);
  const send = (amount) => {
    const values = { p_year: data.year, p_term: data.term, p_lines: [{ student_id: one.id, amount, fare, was, twice: !!one.twice, reason: form.reason.trim() || null }] };
    save({
      found: {
        ...(!(amount > 0) && { amount: 'Type an amount.' }),
        ...(amount > 0 && amount !== fare && amount !== was && !form.reason.trim() && { reason: 'Say why. It is kept with the charge.' }),
      },
      send: () => get(supabase.rpc('charge_transport_fares', { p_school_id: school.id, p_id: idFor(values), ...values })).catch(async (error) => { if (error.hint === 'changed') await onSaved(); throw error; }),
      done: async () => { arrived(); await onSaved(); say(amount === was ? `${one.name} stays at ${kes(amount)}.` : `${one.name} is charged ${kes(amount)}.`); onClose(); },
    });
  };
  return (
    <Dialog
      open title={was === null ? `Another amount for ${one.name}` : `What ${one.name} pays`} onClose={close} onSubmit={() => send(amountOf(form.amount))}
      footer={(
        <>
          <Button type="submit" variant="primary" busy={busy}>{was === null ? 'Charge it' : 'Change it'}</Button>
          {one.changed && <Button disabled={busy} onClick={() => send(was)}>Leave {kes(was)}</Button>}
          <Button disabled={busy} onClick={close}>Cancel</Button>
        </>
      )}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <p>{[was !== null && `Charged ${kes(was)} for ${one.was_what || 'the bus'}.`, one.changed && `${changeInWords(one)}.`, was === null && (one.what ? `${one.what}${fare === null ? ', without a price' : `: ${kes(fare)}`} for ${termInWords(data)}.` : `Their stop is not written down, so there is no fare for ${termInWords(data)}.`)].filter(Boolean).join(' ')}</p>
      {one.twice && <Notice tone="warn">{kes(one.twice.amount)} for “{one.twice.what}” is on this invoice already. This comes on top of it.</Notice>}
      <div className="ui-form">
        <Field label="Amount (KES)" inputMode="decimal" autoComplete="off" {...box('amount')} />
        <div className="ui-form-wide"><Field label="Why another amount" placeholder="Such as: joined on 1 June" maxLength={200} {...box('reason')} /></div>
      </div>
    </Dialog>
  );
}

// Some learners do not pay for this term, for a reason.
export function LetOffWindow({ learners, data, school, onClose, onSaved }) {
  const say = useToast();
  const [idFor, arrived] = useSendId();
  const { form, box, wrong, busy, close, save } = useWindow({ open: true, onClose, start: { reason: '' } });
  const send = () => {
    const values = { p_year: data.year, p_term: data.term, p_student_ids: learners.map((one) => one.id).sort(), p_reason: form.reason.trim() };
    save({
      found: { ...(!form.reason.trim() && { reason: 'Say why.' }) },
      send: () => get(supabase.rpc('excuse_transport_fares', { p_school_id: school.id, p_id: idFor(values), ...values })).catch(async (error) => { if (error.hint === 'changed') await onSaved(); throw error; }),
      done: async () => { arrived(); await onSaved(); say(learners.length === 1 ? `${learners[0].name} does not pay the fare.` : `${learners.length} learners do not pay the fare.`); onClose(); },
    });
  };
  return (
    <Dialog
      open title={learners.length === 1 ? `${learners[0].name} does not pay` : `${learners.length} learners do not pay`} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>Save</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <p>The bus fare of {termInWords(data)}. It can be undone later.</p>
      <Field label="Why" placeholder="Such as: child of a driver" maxLength={200} {...box('reason')} />
    </Dialog>
  );
}
