import { useState } from 'react';
import { dayAfter } from '../../lib/format';
import { AWAY, dayInWords, firstAway, openHalves } from '../../lib/parentBus';
import { wordsOf } from '../../signin/requests';
import { Button, Dialog, Field, Notice, useToast } from '../../ui';

// A parent says that their child does not take the bus, on one day or on several.
export default function ParentAway({ bus, name, ask, onClose }) {
  const say = useToast();
  const [form, setForm] = useState(() => { const day = firstAway(bus); return { from: day, to: day, when: '', reason: '' }; });
  const [wrong, setWrong] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (values) => { setForm((was) => ({ ...was, ...values })); setWrong({}); };
  // What can still be chosen: on one day, the halves whose bus has not come yet.
  const open = form.from && form.from === form.to ? openHalves(bus, form.from) : ['morning', 'afternoon'].filter((half) => bus[half]);
  const choices = open.length === 2 ? ['both', ...open] : open;
  const when = choices.includes(form.when) ? form.when : choices[0];

  const send = async () => {
    const found = { ...(!form.from && { from: 'Choose the day.' }), ...((!form.to || form.to < form.from) && { to: 'The last day comes later than the first.' }) };
    setWrong(found);
    if (Object.keys(found).length || !when) return;
    setBusy(true);
    try {
      await ask('bus-away', { from: form.from, to: form.to, morning: when !== 'afternoon', afternoon: when !== 'morning', reason: form.reason });
      say(form.from === form.to ? `${bus.bus} does not wait for ${name} on ${dayInWords(form.from)}.` : `${bus.bus} does not wait for ${name} on these days.`);
      onClose();
    } catch (error) { setWrong({ save: wordsOf(error) }); setBusy(false); }
  };
  const box = (key) => ({ value: form[key], error: wrong[key], onChange: (event) => set({ [key]: event.target.value }) });
  return (
    <Dialog
      open title={`${name} does not take the bus`} onClose={() => { if (!busy) onClose(); }} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy} disabled={!when}>Tell the school</Button><Button disabled={busy} onClick={onClose}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <div className="ui-form">
        <Field label="From" type="date" min={bus.day} max={dayAfter(bus.day, 90)} {...box('from')} onChange={(event) => set({ from: event.target.value, ...(form.to < event.target.value && { to: event.target.value }) })} />
        <Field label="Until" type="date" min={form.from} max={form.from ? dayAfter(form.from, 31) : undefined} {...box('to')} />
        {when && <Field as="select" label="When" value={when} onChange={(event) => set({ when: event.target.value })}>{choices.map((key) => <option key={key} value={key}>{AWAY[key]}</option>)}</Field>}
      </div>
      {!when && <Notice tone="warn">{name} is on that bus already, or its trip is over. Choose another day.</Notice>}
      <Field label="Why, if you like" maxLength={200} placeholder="Such as: ill" {...box('reason')} />
      <p className="ui-note">The crew of the bus and the school office see this at once.</p>
    </Dialog>
  );
}
