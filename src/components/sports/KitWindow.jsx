import { get } from '../../lib/saving';
import { amountOf } from '../../lib/feeWork';
import { supabase } from '../../lib/supabase';
import { useSendId } from '../../lib/useSendId';
import { useWindow } from '../../lib/useWindow';
import { Button, Dialog, Field, Notice, Switch, useToast } from '../../ui';

// A kind of kit: a new one, or its name, sport, price and place.
//   kit  a line of get_sports_kit().kit, or null. sports: [{ id, name }]
export default function KitWindow({ kit, sports, school, onClose, onSaved }) {
  const say = useToast();
  const [idFor, arrived] = useSendId();
  const { form, box, set, wrong, busy, close, save } = useWindow({
    open: true, onClose,
    start: () => ({ name: kit?.name || '', sport: kit?.sport_id || '', price: kit?.price ? String(kit.price) : '', place: kit?.place || '', start: '', active: kit ? kit.is_active : true }),
  });
  const send = () => {
    const values = { name: form.name, sport_id: form.sport, price: form.price.trim() ? amountOf(form.price) : '', place: form.place, is_active: form.active, ...(!kit && { start: form.start.trim() }) };
    save({
      found: {
        ...(!form.name.trim() && { name: 'Type what it is.' }),
        ...(form.price.trim() && !(amountOf(form.price) > 0) && { price: 'Type an amount, or leave it empty.' }),
        ...(form.start.trim() && !/^\d{1,5}$/.test(form.start.trim()) && { start: 'Type a whole number.' }),
      },
      send: () => get(supabase.rpc('save_sport_kit', { p_school_id: school.id, p_id: kit?.id || idFor(values), p_values: values })),
      done: async () => { arrived(); await onSaved(); say(kit ? 'The kit is changed.' : `${form.name.trim()} is in the list.`); onClose(); },
    });
  };
  const choices = kit?.sport_id && !sports.some((one) => one.id === kit.sport_id) ? [...sports, { id: kit.sport_id, name: kit.sport }] : sports;
  return (
    <Dialog
      open title={kit ? `Change ${kit.name}` : 'Add kit'} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>{kit ? 'Save' : 'Add'}</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <Field label="What it is" placeholder="Such as Match jersey, blue" maxLength={80} {...box('name')} />
      <div className="ui-form">
        <Field as="select" label="Sport" {...box('sport')}>
          <option value="">For every sport</option>
          {choices.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
        </Field>
        {!kit && <Field label="How many there are now" inputMode="numeric" hint="With those that someone has." {...box('start')} />}
        <Field label="Price of a new one (KES)" inputMode="decimal" hint="For when one is lost." {...box('price')} />
        <Field label="Where it is kept" placeholder="Such as Games store, shelf 2" maxLength={80} {...box('place')} />
      </div>
      {kit && (
        <div className="sp-answer">
          <p>In use<span className="ui-small">Switch it off when the school no longer has any. What happened to it stays.</span></p>
          <Switch on={form.active} label="In use" onChange={(active) => set({ active })} />
        </div>
      )}
    </Dialog>
  );
}
