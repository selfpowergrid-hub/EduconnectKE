import { useState } from 'react';
import './stores.css';
import { dayOf } from '../../lib/format';
import { allBack, canGoBack, givenNow, loosely, wrongInBack } from '../../lib/issues';
import { get } from '../../lib/saving';
import { amountInWords, many } from '../../lib/stores';
import { supabase } from '../../lib/supabase';
import { oneIssue } from '../../lib/useIssues';
import { useWindow } from '../../lib/useWindow';
import { Button, Dialog, Field, Notice, useToast } from '../../ui';

// The window to send goods back to the supplier that were accepted before. It makes an issue voucher.
//   delivery  the one that they came with
export default function SendBack({ delivery, school, onClose, onSaved }) {
  const say = useToast();
  const [id] = useState(() => crypto.randomUUID()); // saving twice then makes one
  const lines = delivery.lines.filter((line) => canGoBack(line) > 0);
  const { form, box, set, wrong, busy, isOpen, close, save } = useWindow({ open: true, onClose, start: { day: dayOf(), why: '', taken_by: '', boxes: Object.fromEntries(lines.map((line) => [line.id, { packs: '', loose: '' }])) } });
  const change = (line, values) => set({ boxes: { ...form.boxes, [line.id]: { ...form.boxes[line.id], ...values } } });
  const send = () => {
    const bad = Object.fromEntries(lines.map((line) => [line.id, wrongInBack(form.boxes[line.id], line)]).filter(([, why]) => why));
    const some = lines.filter((line) => givenNow(form.boxes[line.id], line) > 0);
    return save({
      found: {
        ...(Object.keys(bad).length ? { boxes: bad } : !some.length && { lines: 'Type how much goes back.' }), ...(!form.why.trim() && { why: 'Say why.' }),
        ...(!(form.day && form.day <= dayOf() && form.day >= delivery.day) && { day: 'Today, or an earlier day after it came.' }),
      },
      send: () => get(supabase.rpc('save_store_issue', {
        p_school_id: school.id, p_id: id, p_issue: { day: form.day, to_kind: 'supplier', delivery_id: delivery.id, what_for: form.why, taken_by: form.taken_by },
        p_lines: some.map((line) => ({ item_id: line.item_id, delivery_line_id: line.id, quantity: givenNow(form.boxes[line.id], line) })),
      })),
      find: () => oneIssue(school.id, id),
      done: async ({ answer, found }) => { await onSaved(id); say(`${(found || answer).siv_no} is saved.`); },
    });
  };
  return (
    <Dialog
      open className="ui-dialog-wide" title={`Send back from ${delivery.grn_no}`} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>{isOpen ? 'Save again' : 'Save'}</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <p>For what was accepted and turned out bad later. It leaves the stock{delivery.order_id ? ', and its order waits for it again' : ''}.</p>
      <ol className="st-taken" aria-label="What goes back">
        {lines.map((line) => {
          const form1 = form.boxes[line.id];
          const why = wrong.boxes?.[line.id];
          const field = (key, label) => <Field label={label} inputMode="decimal" autoComplete="off" value={form1[key]} error={key === 'loose' ? why : undefined} disabled={busy} onChange={(event) => change(line, { [key]: event.target.value })} />;
          return (
            <li key={line.id} aria-label={line.name} className={givenNow(form1, line) > 0 ? 'is-typed' : undefined}>
              <div className="st-taken-head">
                <div><strong>{line.name}</strong><span className="ui-small">{amountInWords(line, canGoBack(line))} can go back</span></div>
                <button type="button" className="ui-link" disabled={busy} onClick={() => change(line, allBack(line))}>All of it</button>
              </div>
              <div className="st-taken-boxes">{line.pack && field('packs', `Full ${many(line.pack)}`)}{field('loose', loosely(line))}</div>
            </li>
          );
        })}
      </ol>
      {wrong.lines && <Notice tone="bad">{wrong.lines}</Notice>}
      <div className="ui-form">
        <Field label="Why it goes back" placeholder="Such as weevils in it" maxLength={200} {...box('why')} />
        <Field label="Day" type="date" min={delivery.day} max={dayOf()} {...box('day')} />
        <Field label="Taken by" placeholder="Such as the driver of the supplier" maxLength={100} {...box('taken_by')} />
      </div>
      {delivery.is_billed && <p className="ui-note">This delivery is on a bill already. Tell the bursar, so that the supplier takes it off or gives the money back.</p>}
    </Dialog>
  );
}
