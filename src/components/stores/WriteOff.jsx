import { useState } from 'react';
import { Plus } from 'lucide-react';
import './stores.css';
import { HOW, isLost, offRow, wrongInOff } from '../../lib/counts';
import { dayAfter, dayOf } from '../../lib/format';
import { givenRow, isEmptyGiven, newGiven, wrongInGiven } from '../../lib/issues';
import { get } from '../../lib/saving';
import { WHY } from '../../lib/stores';
import { supabase } from '../../lib/supabase';
import { oneWriteOff } from '../../lib/useCounts';
import { useWindow } from '../../lib/useWindow';
import { Button, Choice, Dialog, Field, Notice, useToast } from '../../ui';
import OutLine from './OutLine';

// The window to write something off: spoilt, expired, broken, lost, stolen, or not needed any more.
//   items     of useStores().   itemId: what it is about, when that is known
//   mayAgree  has full control, so it can leave the stock at once
export default function WriteOff({ items, itemId, school, mayAgree, onClose, onSaved }) {
  const say = useToast();
  const [id] = useState(() => crypto.randomUUID()); // saving twice then makes one
  const today = dayOf();
  const { form, box, set, wrong, busy, isOpen, close, save } = useWindow({
    open: true, onClose,
    start: () => {
      const item = items.find((one) => one.id === itemId);
      return { why: item?.expires_on && item.expires_on < today ? 'expired' : '', how: '', day: today, to_whom: '', valued_at: '', valued_by: '', got: '', receipt_no: '', decided_by: '', note: '', is_agreed: mayAgree, lines: [newGiven({ item: itemId || '' })] };
    },
  });
  const [wrongLines, setWrongLines] = useState({});
  const itemOf = (line) => items.find((one) => one.id === line.item);
  const filled = form.lines.filter((line) => !isEmptyGiven(line));
  const isOut = !isLost(form.why) && (form.how === 'sold' || form.how === 'given');
  const setLines = (lines) => { set({ lines }); setWrongLines({}); };
  const change = (line, values) => setLines(form.lines.map((one) => (one.id === line.id ? { ...one, ...values, ...('item' in values && { packs: '', loose: '' }) } : one)));

  const send = () => {
    const inLines = Object.fromEntries((filled.length ? filled : form.lines.slice(0, 1)).map((line) => [line.id, wrongInGiven(line, itemOf(line), filled, false)]).filter(([, found]) => Object.keys(found).length));
    setWrongLines(inLines);
    return save({
      found: { ...wrongInOff(form, today), ...(Object.keys(inLines).length && { lines: filled.length ? 'Look at the lines again.' : 'Type what is written off.' }) },
      send: () => get(supabase.rpc('save_store_write_off', { p_school_id: school.id, p_id: id, p_off: offRow(form), p_lines: filled.map((line) => { const { item_id, quantity } = givenRow(line, itemOf(line), false); return { item_id, quantity }; }), p_agree: mayAgree && form.is_agreed })),
      find: () => oneWriteOff(school.id, id),
      done: async ({ answer, found }) => { await onSaved(id); say(`${(found || answer).off_no} is saved.`); },
    });
  };
  return (
    <Dialog
      open className="ui-dialog-wide" title="Write something off" onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>{isOpen ? 'Save again' : mayAgree && form.is_agreed ? 'Write it off' : 'Save'}</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <div className="ui-form">
        <Field as="select" label="Why" {...box('why')}><option value="" disabled>Choose</option>{Object.entries(WHY).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</Field>
        {form.why && !isLost(form.why) && <Field as="select" label="What happens to it" {...box('how')}><option value="" disabled>Choose</option>{Object.entries(HOW).filter(([key]) => key !== 'gone').map(([key, name]) => <option key={key} value={key}>{name}</option>)}</Field>}
        <Field label="Day" type="date" min={dayAfter(today, -365)} max={today} {...box('day')} />
        {isOut && <Field label={form.how === 'sold' ? 'Who buys it' : 'Who gets it'} placeholder="Such as a farmer" maxLength={100} {...box('to_whom')} />}
        {isOut && <Field label="What it is still worth" inputMode="decimal" placeholder="KES, if it was valued" {...box('valued_at')} />}
        {isOut && <Field label="Who valued it" placeholder="Such as the works officer" maxLength={100} {...box('valued_by')} />}
        {isOut && form.how === 'sold' && <Field label="What it was sold for" inputMode="decimal" placeholder="KES" {...box('got')} />}
        {isOut && form.how === 'sold' && <Field label="Receipt number" placeholder="Of the money" maxLength={40} {...box('receipt_no')} />}
        <Field label="Who decided it" placeholder="Names, with commas" maxLength={600} {...box('decided_by')} />
        <Field label="What happened" placeholder="Such as rain came in" maxLength={300} {...box('note')} />
      </div>
      {isOut && form.how === 'sold' && <p className="ui-note">The money itself is received in Finance. Nothing is booked from here.</p>}

      <ol className="st-taken" aria-label="What is written off">
        {form.lines.map((line, i) => <OutLine key={line.id} {...{ line, items, busy }} item={itemOf(line)} lines={form.lines} number={i + 1} wrong={wrongLines[line.id] || {}} onChange={(values) => change(line, values)} onRemove={form.lines.length > 1 ? () => setLines(form.lines.filter((one) => one.id !== line.id)) : null} />)}
      </ol>
      <div className="ui-actions"><Button small icon={Plus} onClick={() => setLines([...form.lines, newGiven()])}>Add a line</Button></div>
      {wrong.lines && <Notice tone="bad">{wrong.lines}</Notice>}
      {mayAgree ? <Choice type="checkbox" label="I agree, so it leaves the stock now" note="Without this it waits, such as for the committee." checked={form.is_agreed} onChange={(event) => set({ is_agreed: event.target.checked })} />
        : <p className="ui-note">It stays in the stock until someone with full control, such as the head, agrees.</p>}
    </Dialog>
  );
}
