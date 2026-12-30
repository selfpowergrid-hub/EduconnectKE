import { useState } from 'react';
import { Pencil } from 'lucide-react';
import { count, dayOf, kes } from '../../lib/format';
import { get, saveProblem } from '../../lib/saving';
import { fullDate } from '../../lib/sports';
import { CHANGES, ENDS, kitInWords, MOVES } from '../../lib/sportsKit';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { useSendId } from '../../lib/useSendId';
import { useWindow } from '../../lib/useWindow';
import { Button, Choice, Dialog, Field, Notice, useToast, Waiting } from '../../ui';

const endInWords = (loan) => ENDS.find((one) => one.id === loan.how).label;

// One kind of kit: how many there are, what came and went, and who had it.
//   kit  a line of get_sports_kit().kit
export function KitPast({ kit, school, mayEdit, onClose, onChange, onStock, onChanged }) {
  const say = useToast();
  const [past, setPast] = useState(null);
  const load = useLoad(kit.id, () => get(supabase.rpc('get_sports_kit_past', { p_school_id: school.id, p_kit_id: kit.id })), setPast);
  const [busy, setBusy] = useState('');
  const store = kit.held - kit.out;
  const reopen = async (loan) => {
    setBusy(loan.id);
    try {
      await get(supabase.rpc('reopen_sport_kit', { p_school_id: school.id, p_loan_id: loan.id }));
      await onChanged();
      await load.reload();
      say(`${loan.name} has it again.`);
    } catch (error) {
      say(saveProblem(error), 'bad');
    }
    setBusy('');
  };
  return (
    <Dialog
      open title={kit.name} onClose={onClose}
      footer={<>{mayEdit && kit.is_active && <Button variant="primary" onClick={onStock}>Change the number</Button>}{mayEdit && <Button icon={Pencil} onClick={onChange}>Change the details</Button>}<Button onClick={onClose}>Close</Button></>}
    >
      <dl className="sp-facts">
        <dt>In the store</dt><dd>{store}</dd>
        <dt>Out</dt><dd>{kit.out}</dd>
        <dt>Together</dt><dd>{kit.held}</dd>
        <dt>Sport</dt><dd>{kit.sport || 'For every sport'}</dd>
        {kit.price && <><dt>Price of a new one</dt><dd>{kes(kit.price)}</dd></>}
        {kit.place && <><dt>Kept in</dt><dd>{kit.place}</dd></>}
      </dl>
      {!past ? <Waiting label="Loading what happened to it" rows={4} failed={load.status === 'failed'} onRetry={load.reload}>What happened to it did not load.</Waiting> : (
        <>
          <div className="sp-part">
            <h3>Came and went</h3>
            {!past.moves.length ? <p>Nothing yet.</p> : (
              <ul className="sp-rows" aria-label="Came and went">
                {past.moves.map((one) => (
                  <li key={one.id}>
                    <span>{MOVES[one.kind]}{one.whose && `, ${one.whose}`}<span className="ui-small">{[fullDate(one.day), one.note, one.by && `By ${one.by}`].filter(Boolean).join('. ')}</span></span>
                    <strong className={one.change < 0 ? 'ui-warn' : undefined}>{one.change > 0 ? `+${one.change}` : one.change === 0 ? 'Right' : `−${-one.change}`}</strong>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="sp-part">
            <h3>Who had it</h3>
            {!past.loans.length ? <p>Nothing has come back yet.</p> : (
              <ul className="sp-rows" aria-label="Who had it">
                {past.loans.map((one) => (
                  <li key={one.id}>
                    <span>{one.name}{(one.number || one.quantity > 1) && `, ${one.number ? `number ${one.number}` : count(one.quantity, 'piece')}`}<span className="ui-small">{fullDate(one.given_on)} to {fullDate(one.ended_on)}. {endInWords(one)}.</span></span>
                    {mayEdit && one.how === 'returned' && one.at_school && <Button small variant="quiet" busy={busy === one.id} disabled={!!busy} aria-label={`${one.name} still has ${kitInWords(one)}`} onClick={() => reopen(one)}>Not back</Button>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </Dialog>
  );
}

// More came, some went, or the store was counted.
export function StockWindow({ kit, school, onClose, onSaved }) {
  const say = useToast();
  const [idFor, arrived] = useSendId();
  const { form, box, set, wrong, busy, close, save } = useWindow({ open: true, onClose, start: { kind: 'bought', number: '', day: dayOf(), note: '' } });
  const store = kit.held - kit.out;
  const change = CHANGES.find((one) => one.id === form.kind);
  const n = /^\d{1,5}$/.test(form.number.trim()) ? Number(form.number) : null;
  const send = () => {
    const values = { p_kit_id: kit.id, p_kind: form.kind, p_number: n, p_day: form.day || null, p_note: form.note };
    save({
      found: {
        ...((n === null || (!n && form.kind !== 'counted')) && { number: 'Type how many.' }),
        ...(form.kind === 'thrown' && n > store && { number: store ? `Only ${store} in the store.` : 'None is in the store.' }),
        ...(!form.day && { day: 'Choose the day.' }), ...(form.day > dayOf() && { day: 'That day has not come yet.' }),
      },
      send: () => get(supabase.rpc('change_sport_kit_stock', { p_school_id: school.id, p_id: idFor(values), ...values })).catch(async (error) => { if (error.hint === 'changed') await onSaved(); throw error; }),
      done: async ({ answer }) => { arrived(); await onSaved(); say(`${kit.name}: ${answer} in the store now.`); onClose(); },
    });
  };
  return (
    <Dialog
      open title={`How many: ${kit.name}`} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>Save</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <p>{store} in the store now{kit.out ? `, and ${kit.out} out` : ''}.</p>
      <div className="sp-kinds" role="group" aria-label="What happened">
        {CHANGES.map((one) => <Choice key={one.id} type="radio" name="kind" label={one.name} note={one.note} checked={form.kind === one.id} onChange={() => set({ kind: one.id })} />)}
      </div>
      <div className="ui-form">
        <Field label={change.box} inputMode="numeric" hint={form.kind === 'counted' ? 'Without those that someone has.' : undefined} {...box('number')} />
        <Field label="Day" type="date" max={dayOf()} {...box('day')} />
      </div>
      <Field label="Note" placeholder="Such as the number of the delivery note" maxLength={200} {...box('note')} />
      {form.kind === 'bought' && <p className="ui-small">This is the count of Sports. The bill is recorded in Finance.</p>}
    </Dialog>
  );
}
