import { useState } from 'react';
import { amountOf } from '../../lib/feeWork';
import { dayAfter, dayOf, kes, longDate } from '../../lib/format';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useWindow } from '../../lib/useWindow';
import { isRenewal, kmInWords, wholeOf, WORK } from '../../lib/vehicles';
import { Button, Choice, Dialog, Field, Notice, useAsk, useToast } from '../../ui';
import BillPicker from './BillPicker';

const WHAT = { service: 'Such as: oil, filters and brakes', repair: 'Such as: new clutch', tyres: 'Such as: two new at the back', insurance: 'Such as: a year, third party', inspection: 'Such as: yearly inspection', other: 'Such as: washing' };

// The window to write down fuel, or work on a bus: service, repairs, insurance and so on.
//   isFuel   which of the two
//   one      the one to change, or null
//   start    what a new one begins with: { bus_id, kind, title }
//   buses    get_transport_costs().buses
export default function CostWindow({ isFuel, one, start = {}, buses, canLink, seesAll, school, onClose, onSaved }) {
  const say = useToast();
  const ask = useAsk();
  const [id] = useState(() => one?.id || crypto.randomUUID()); // saving twice then makes one
  const [isOdd, setIsOdd] = useState(!!one?.is_new_meter); // the kilometres did not fit the ones before
  const active = buses.filter((bus) => bus.is_active || bus.id === one?.bus_id);
  const text = (value) => (value === null || value === undefined ? '' : String(value));
  const { form, box, set, wrong, busy, close, save } = useWindow({
    open: true, onClose,
    start: () => ({
      bus_id: one?.bus_id || start.bus_id || (active.length === 1 ? active[0].id : ''), day: one?.day || dayOf(), kind: one?.kind || start.kind || 'service', what: one?.what || '', litres: text(one?.litres), amount: text(one?.amount), km: text(one?.km),
      place: one?.place || '', next_day: one?.next_day || '', next_km: text(one?.next_km), note: one?.note || '', bill: one?.paid_with || null, is_new_meter: !!one?.is_new_meter,
    }),
  });
  const [litres, amount, km, nextKm] = [amountOf(form.litres), amountOf(form.amount), wholeOf(form.km), wholeOf(form.next_km)];
  const bus = buses.find((x) => x.id === form.bus_id);
  const renews = !isFuel && isRenewal(form.kind);
  const last = bus?.km !== null && bus?.km !== undefined ? `Last: ${kmInWords(bus.km)}, ${longDate(bus.km_day)}` : 'As on the meter';
  const send = () => {
    const paid = { bill_id: form.bill?.kind === 'bill' ? form.bill.id : null, voucher_id: form.bill?.kind === 'voucher' ? form.bill.id : null };
    const shared = { bus_id: form.bus_id, day: form.day, amount: amount ?? '', km: renews ? '' : km ?? '', is_new_meter: isOdd && form.is_new_meter, place: form.place, note: form.note, ...paid };
    const values = isFuel ? { ...shared, litres } : { ...shared, kind: form.kind, what: form.what, next_day: form.next_day, next_km: nextKm ?? '' };
    save({
      found: {
        ...(!form.bus_id && { bus_id: 'Choose the bus.' }), ...(!form.day && { day: 'Choose the day.' }),
        ...(isFuel && !(litres > 0) && { litres: 'Type how many litres.' }),
        ...((isFuel ? !(amount > 0) : amount !== null && !(amount >= 0)) && { amount: 'Type the amount.' }),
        ...(!renews && Number.isNaN(km) && { km: 'A whole number, such as 45,600.' }),
        ...(!isFuel && !form.what.trim() && { what: 'Say what it was.' }),
        ...(renews && !form.next_day && { next_day: 'Choose until when.' }),
        ...(!isFuel && form.kind === 'service' && Number.isNaN(nextKm) && { next_km: 'A whole number, such as 50,600.' }),
      },
      send: () => get(supabase.rpc(isFuel ? 'save_transport_fuel' : 'save_transport_work', { p_school_id: school.id, p_id: id, p_values: values })).catch((error) => { if (error.hint === 'new_meter') setIsOdd(true); throw error; }),
      done: async () => { await onSaved(); say(one ? 'Saved.' : isFuel ? `Fuel of ${bus.name} is written down.` : `${WORK[form.kind]} of ${bus.name} is written down.`); onClose(); },
    });
  };
  const remove = async () => {
    if (!await ask({ title: 'Remove this?', action: 'Remove', danger: true, body: 'Only when it was wrong. The audit log keeps what it said. A bill in Finance stays as it is.' })) return;
    save({ send: () => get(supabase.rpc('remove_transport_cost', { p_school_id: school.id, p_id: id })), done: async () => { await onSaved(); say('Removed.'); onClose(); } });
  };
  return (
    <Dialog
      open className="ui-dialog-wide" title={start.title || (one ? (isFuel ? 'Change the fuel' : 'Change the work') : isFuel ? 'Write down fuel' : 'Write down work on a bus')} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>Save</Button><Button disabled={busy} onClick={close}>Cancel</Button>{one && <Button variant="danger" disabled={busy} onClick={remove}>Remove</Button>}</>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      {isOdd && !renews && <Choice type="checkbox" label="This is a new meter" note="The old one was replaced, so the kilometres start again from here." checked={form.is_new_meter} onChange={(event) => set({ is_new_meter: event.target.checked })} />}
      <div className="ui-form">
        <Field as="select" label="Bus" {...box('bus_id')}>
          <option value="">Choose the bus</option>
          {active.map((x) => <option key={x.id} value={x.id}>{x.name}, {x.plate}</option>)}
        </Field>
        <Field label="Day" type="date" max={dayOf()} {...box('day')} />
        {isFuel ? <Field label="Litres" inputMode="decimal" {...box('litres')} /> : (
          <Field as="select" label="Kind" {...box('kind')} onChange={(event) => set({ kind: event.target.value, next_day: '', next_km: '' })}>
            {Object.entries(WORK).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </Field>
        )}
        <Field label="Amount (KES)" inputMode="decimal" hint={isFuel ? (litres > 0 && amount > 0 ? `${kes(amount / litres)} a litre` : 'All of it together') : 'Leave it empty until you know'} {...box('amount')} />
      </div>
      {!isFuel && <Field label={renews ? 'What was paid for' : 'What was done'} placeholder={WHAT[form.kind]} maxLength={200} {...box('what')} />}
      <div className="ui-form">
        {!renews && <Field label="Kilometres" inputMode="numeric" hint={last} {...box('km')} />}
        <Field label={isFuel ? 'Station' : renews ? 'Paid to' : 'Garage'} hint={renews ? undefined : 'If it matters'} maxLength={80} {...box('place')} />
        {!isFuel && form.kind === 'service' && <Field label="Next service by" type="date" hint="You are told two weeks before" min={form.day ? dayAfter(form.day, 1) : undefined} {...box('next_day')} />}
        {!isFuel && form.kind === 'service' && <Field label="Or at kilometres" inputMode="numeric" hint={km > 0 ? `Such as ${kmInWords(km + 5000)}` : 'Whichever comes first'} {...box('next_km')} />}
        {renews && <Field label="Good until" type="date" min={form.day ? dayAfter(form.day, 1) : undefined} {...box('next_day')} />}
      </div>
      {canLink && <BillPicker {...{ school, seesAll }} bill={form.bill} onChange={(bill) => set({ bill })} />}
      <Field label="Note" maxLength={300} {...box('note')} />
      {renews && <p className="ui-note">The new day goes to the bus as well, so nobody is warned about the old one.</p>}
    </Dialog>
  );
}
