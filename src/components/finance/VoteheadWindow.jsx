import { useState } from 'react';
import { SCOPES } from '../../lib/feeSheets';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { Button, Choice, Dialog, Field, Notice, useAsk, useToast } from '../../ui';

const NOTES = { all: '', boarders: ' Such as boarding.', day: ' Such as lunch at school.' };
// Where a votehead can be in use. Deleting it would take the first three along.
const USES = ['fee_structures', 'student_votehead_charges', 'student_opening_balances', 'fee_invoice_items', 'fee_adjustments'];

// The window to add a votehead, or to change one. place: at the end of the list.
export default function VoteheadWindow({ open, school, votehead, place, change, onClose }) {
  const say = useToast();
  const ask = useAsk();
  const [id] = useState(() => votehead?.id || crypto.randomUUID()); // saving twice then makes one
  const [form, setForm] = useState({ code: votehead?.code || '', description: votehead?.description || '', applies_to: votehead?.applies_to || 'all' });
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState('');
  const set = (values) => { setForm((was) => ({ ...was, ...values })); setProblem(''); };
  const code = form.code.trim().toUpperCase();
  const description = form.description.trim();

  const save = async () => {
    setTried(true);
    if (!code || !description) return;
    setBusy('save');
    try {
      const values = { code, description, applies_to: form.applies_to };
      const query = votehead ? supabase.from('voteheads').update(values).eq('id', id) : supabase.from('voteheads').upsert({ id, school_id: school.id, ...values, is_active: true, display_order: place, priority: place }, { onConflict: 'id' });
      const saved = await get(query.select().single());
      change('voteheads', (was) => (votehead ? was.map((one) => (one.id === id ? saved : one)) : [...was.filter((one) => one.id !== id), saved]));
      say(`${description} is saved.`);
      onClose();
    } catch (error) {
      setProblem(saveProblem(error, { same: `There is a votehead with the code ${code} already.` }));
      setBusy('');
    }
  };

  // One that is used anywhere is kept, and no longer charged: what was billed must stay as it is.
  const remove = async () => {
    setBusy('remove');
    setProblem('');
    try {
      const found = await Promise.all(USES.map((name) => get(supabase.from(name).select('id').eq('votehead_id', id).limit(1))));
      const isUsed = found.some((rows) => rows.length > 0);
      const sure = await ask(isUsed
        ? { title: `Stop charging ${votehead.description}?`, action: 'Stop charging it', danger: true, body: 'It is in a fee structure, or on an invoice, so it is kept for the records. From now on nobody is charged for it, and balances go down where it was not on an invoice yet. You can charge it again later.' }
        : { title: `Delete ${votehead.description}?`, action: 'Delete it', danger: true, body: 'It is not used anywhere.' });
      if (!sure) { setBusy(''); return; }
      await get(isUsed ? supabase.from('voteheads').update({ is_active: false }).eq('id', id) : supabase.from('voteheads').delete().eq('id', id));
      change('voteheads', (was) => (isUsed ? was.map((one) => (one.id === id ? { ...one, is_active: false } : one)) : was.filter((one) => one.id !== id)));
      say(isUsed ? `${votehead.description} is no longer charged.` : `${votehead.description} is deleted.`);
      onClose();
    } catch (error) {
      setProblem(saveProblem(error));
      setBusy('');
    }
  };

  return (
    <Dialog
      open={open} title={votehead ? votehead.description : 'Add a votehead'} onClose={() => { if (!busy) onClose(); }} onSubmit={save}
      footer={(
        <>
          <Button type="submit" variant="primary" busy={busy === 'save'} disabled={!!busy}>Save</Button>
          <Button disabled={!!busy} onClick={onClose}>Cancel</Button>
          {votehead && <Button variant="quiet" busy={busy === 'remove'} disabled={!!busy} onClick={remove}>Stop charging it</Button>}
        </>
      )}
    >
      {problem && <Notice tone="bad">{problem}</Notice>}
      <Field label="What it is for" placeholder="Such as Tuition" autoComplete="off" error={tried && !description ? 'Type what it is for' : undefined} value={form.description} onChange={(event) => set({ description: event.target.value })} />
      <Field label="Short code" hint="A few letters. It stands on statements and reports." autoComplete="off" maxLength={12} error={tried && !code ? 'Type a short code, such as TUI' : undefined} value={form.code} onChange={(event) => set({ code: event.target.value.toUpperCase() })} />
      <div className="ui-choices" role="group" aria-label="Who is charged for it">
        {Object.entries(SCOPES).map(([key, name]) => <Choice key={key} type="radio" name="applies_to" label={name} note={NOTES[key]} checked={form.applies_to === key} onChange={() => set({ applies_to: key })} />)}
      </div>
      {votehead && form.applies_to !== (votehead.applies_to || 'all') && <Notice tone="warn">This changes what learners owe at once. Invoices that are there stay as they are.</Notice>}
    </Dialog>
  );
}
