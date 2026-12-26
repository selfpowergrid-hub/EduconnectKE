import { useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { entriesByHand } from '../../lib/books';
import { amountOf, isAmount } from '../../lib/feeWork';
import { dayOf, longDate, money } from '../../lib/format';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useWindow } from '../../lib/useWindow';
import { sum } from '../../modules/finance/amounts';
import { Button, Dialog, Field, IconButton, Notice, useToast } from '../../ui';
import { AccountOptions } from './AccountEntries';

const cents = (amount) => Math.round((Number(amount) || 0) * 100) / 100;
const newLine = (values) => ({ id: crypto.randomUUID(), account: '', note: '', debit: '', credit: '', ...values });
const isEmpty = (line) => !line.account && !line.note.trim() && !line.debit.trim() && !line.credit.trim();
// The same lines in any order give the same text.
const textOf = (lines) => lines.map((line) => [line.account_id, cents(line.debit), cents(line.credit), line.narration || ''].join('|')).sort().join('\n');

// The window to put something in the books by hand. back: an entry that is taken back with this
// one: the same lines, with their sides changed.
export default function EntryWindow({ open, book, back, onClose, onSaved }) {
  const say = useToast();
  const { form, set, box, wrong, busy, isOpen, close, save } = useWindow({ open, onClose, start: { day: dayOf(), memo: back ? `Takes back ${back.journal_no}${back.memo ? `: ${back.memo}` : ''}` : '' } });
  const [lines, setLines] = useState(() => (back
    ? back.gl_journal_lines.map((line) => newLine({ account: line.account_id, note: line.narration || '', debit: Number(line.credit) ? String(Number(line.credit)) : '', credit: Number(line.debit) ? String(Number(line.debit)) : '' }))
    : [newLine(), newLine()]));
  const [wrongLines, setWrongLines] = useState({});
  const known = useRef({}); // the entries of that day, before this one was sent
  const change = (next) => { setLines(next); setWrongLines({}); set({}); };
  const [debit, credit] = ['debit', 'credit'].map((side) => cents(sum(lines, (line) => (isAmount(line[side]) ? amountOf(line[side]) : 0))));
  const apart = cents(debit - credit);
  const active = book.accounts.filter((one) => one.is_active || lines.some((line) => line.account === one.id));

  const submit = () => {
    const [found, inLines] = [{}, {}];
    const used = lines.filter((line) => !isEmpty(line));
    used.forEach((line) => {
      const own = {};
      if (!line.account) own.account = 'Choose the account.';
      if (!line.debit.trim() && !line.credit.trim()) own.debit = 'Type an amount on one of the two sides.';
      ['debit', 'credit'].forEach((side) => { if (line[side].trim() && !isAmount(line[side])) own[side] = 'Type an amount, such as 1500.'; });
      if (Object.keys(own).length) inLines[line.id] = own;
    });
    if (!form.memo.trim()) found.memo = 'Type what it is for. Later nobody remembers.';
    if (!form.day) found.day = 'Choose the day.';
    else if (book.lockedTo && form.day <= book.lockedTo) found.day = `The books are locked up to ${longDate(book.lockedTo)}.`;
    if (used.length < 2) found.lines = 'An entry needs two lines or more.';
    else if (!Object.keys(inLines).length && apart) found.lines = `The two sides are ${money(Math.abs(apart))} apart. They must come to the same.`;
    setWrongLines(inLines);
    if (Object.keys(inLines).length) found.inLines = true;
    const rows = used.map((line) => ({ account_id: line.account, narration: line.note.trim() || null, debit: amountOf(line.debit) || 0, credit: amountOf(line.credit) || 0 }));
    const [memo, text] = [form.memo.trim(), textOf(rows)];
    save({
      found,
      send: async () => {
        known.current = { day: form.day, all: new Set((await entriesByHand(book.schoolId, form.day)).map((one) => one.id)) };
        return get(supabase.rpc('post_gl_journal', { p_school_id: book.schoolId, p_entry_date: form.day, p_memo: memo, p_lines: rows }));
      },
      find: async () => (known.current.day === form.day ? (await entriesByHand(book.schoolId, form.day)).find((one) => !known.current.all.has(one.id) && one.memo === memo && textOf(one.gl_journal_lines) === text) : null),
      done: async ({ answer, found: entry }) => { await onSaved(); say(`${(entry || answer).journal_no} is in the books.`); onClose(); },
    });
  };
  return (
    <Dialog open={open} className="ui-dialog-wide" title={back ? `Take back ${back.journal_no}` : 'An entry by hand'} onClose={close} onSubmit={submit} footer={<><Button type="submit" variant="primary" busy={busy}>{isOpen ? 'Save again' : 'Put it in the books'}</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}>
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <p>{back ? 'This is the same entry with its two sides changed. Together they come to nothing, and both stay in the books.' : 'For what the app does not record by itself, such as electricity of December that is billed in January. Money that comes in and spending are debit. Money that goes out and income are credit.'}</p>
      <div className="ui-form">
        <Field label="Day" type="date" {...box('day')} />
        <div className="ui-form-wide"><Field label="What it is for" placeholder="Such as electricity of December" {...box('memo')} /></div>
      </div>
      {form.day > dayOf() && <Notice tone="warn">This day is still to come. The entry counts from then on.</Notice>}
      <div className="fi-lines fi-entry">
        <ol>
          {lines.map((line, i) => {
            const own = (key, clears) => ({ value: line[key], error: wrongLines[line.id]?.[key], autoComplete: 'off', onChange: (event) => change(lines.map((one) => (one.id === line.id ? { ...one, [key]: event.target.value, ...(clears && event.target.value && { [clears]: '' }) } : one))) });
            return (
              <li key={line.id} aria-label={`Line ${i + 1}`}>
                <div className="fi-line-what"><Field as="select" label="Account" {...own('account')}><option value="">Choose</option><AccountOptions accounts={active} /></Field></div>
                <div className="fi-line-head"><Field label="Note, if you want" {...own('note')} /></div>
                <Field label="Debit" inputMode="decimal" {...own('debit', 'credit')} />
                <Field label="Credit" inputMode="decimal" {...own('credit', 'debit')} />
                {lines.length > 2 && <IconButton icon={X} label={`Remove line ${i + 1}`} onClick={() => change(lines.filter((one) => one.id !== line.id))} />}
              </li>
            );
          })}
        </ol>
        <div className="fi-lines-foot">
          <Button small icon={Plus} onClick={() => change([...lines, newLine()])}>Add a line</Button>
          <p>Debit <strong>{money(debit)}</strong>, credit <strong>{money(credit)}</strong>{apart ? `: ${money(Math.abs(apart))} apart` : debit ? ': the same' : ''}</p>
        </div>
        {wrong.lines && <Notice tone="bad">{wrong.lines}</Notice>}
      </div>
    </Dialog>
  );
}
