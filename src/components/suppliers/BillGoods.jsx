import { useState } from 'react';
import { goodsInWords } from '../../lib/deliveries';
import { count } from '../../lib/format';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useWindow } from '../../lib/useWindow';
import { Button, Choice, Dialog, Notice, useToast } from '../../ui';

// Which deliveries a bill charges for.
//   deliveries  those to choose from. chosen: their ids
export function GoodsChoice({ deliveries, chosen, disabled, onChange }) {
  return (
    <div className="ui-choices" role="group" aria-label="Which deliveries it is for">
      {deliveries.map((one) => <Choice key={one.id} type="checkbox" label={one.grn_no} note={goodsInWords(one)} disabled={disabled} checked={chosen.includes(one.id)} onChange={(event) => onChange(event.target.checked ? [...chosen, one.id] : chosen.filter((id) => id !== one.id))} />)}
    </div>
  );
}

// Where the bill and the goods differ. isRule: such a bill cannot go into the books.
export function GoodsNotice({ differences, isRule, hasNone }) {
  if (!differences.length) return null;
  const isShort = differences.some((one) => one.isShort);
  return (
    <Notice tone={isShort ? 'warn' : 'info'}>
      {isShort ? (hasNone ? 'The store has not accepted these goods yet. ' : 'The bill has more than the store accepted. ') : 'The store accepted more than is on the bill. '}
      {differences.map((one) => one.words).join('. ')}.
      {isShort && isRule && ' Until the goods are accepted, it can only be kept as a draft.'}
    </Notice>
  );
}

// The window to say later which deliveries a bill is for.
export function BillGoodsWindow({ bill, book, own, onClose, onSaved }) {
  const say = useToast();
  const { form, set, wrong, busy, close, save } = useWindow({ open: true, onClose, start: { chosen: own.map((one) => one.id) } });
  const [deliveries] = useState(() => [...own, ...book.goods.waiting.filter((one) => one.supplier_id === bill.supplier_id)]);
  const send = () => save({
    send: () => get(supabase.rpc('save_bill_goods', { p_school_id: book.schoolId, p_bill_id: bill.id, p_delivery_ids: form.chosen })),
    done: async () => { await onSaved(); say(form.chosen.length ? `${bill.bill_no} is for ${count(form.chosen.length, 'delivery', 'deliveries')}.` : `${bill.bill_no} is for no delivery now.`); onClose(); },
  });
  return (
    <Dialog
      open title={`Deliveries of ${bill.bill_no}`} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>Save</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <p>Tick what this bill charges for. In the books, the stock then counts at the prices on this bill.</p>
      <GoodsChoice deliveries={deliveries} chosen={form.chosen} disabled={busy} onChange={(chosen) => set({ chosen })} />
    </Dialog>
  );
}
