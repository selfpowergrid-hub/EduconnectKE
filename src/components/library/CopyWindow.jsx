import { useState } from 'react';
import { dayOf, longDate } from '../../lib/format';
import { dueInWords, placeOfReader, readerId } from '../../lib/lending';
import { CONDITIONS, ENDS, MOVES, SOURCES, STATES } from '../../lib/library';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { useWindow } from '../../lib/useWindow';
import { Badge, Button, Choice, Dialog, Field, Notice, useToast, Waiting } from '../../ui';
import { Due } from './Missing';

// What happened to a book, the latest first: it came, someone had it, it was lost.
function pastOf({ came, moves, loans }) {
  // Lost by a reader: that is said in the line of the reader already.
  const steps = moves.filter((move) => !loans.some((loan) => loan.ended_how === move.kind && loan.ended_on === move.day)).map((move) => {
    const isFirst = move.kind === 'received';
    return { id: move.id, day: move.day, at: isFirst ? '' : move.created_at, what: isFirst && came.is_opening ? 'Here before the app' : MOVES[move.kind], more: isFirst ? [came.receipt_no, came.from_whom || SOURCES[came.source]].join(', ') : move.reason };
  });
  const readers = loans.map((loan) => ({
    id: loan.id, day: loan.given_on, at: loan.given_at, what: loan.name,
    more: [placeOfReader(loan), loan.ended_on ? `${ENDS[loan.ended_how].name.toLowerCase()} on ${longDate(loan.ended_on)}` : ['has it now', dueInWords(loan)].filter(Boolean).join(', '), loan.found_on && `found on ${longDate(loan.found_on)}`].filter(Boolean).join(', '),
  }));
  return [...steps, ...readers].sort((a, b) => (a.at < b.at ? 1 : -1));
}

// The window with one book of a title: its number, how it is, who has it, and what happened to it.
export default function CopyWindow({ open, title, copy, access, onTakeOut, onPutBack, onReader, onClose, onSaved }) {
  const say = useToast();
  const [past, setPast] = useState(null);
  const load = useLoad(copy.id, async () => {
    const [[came], moves, loans] = await Promise.all([
      get(supabase.from('library_receipts').select('id, receipt_no, received_on, source, is_opening, from_whom').eq('id', copy.receipt_id)),
      get(supabase.from('library_moves').select('id, day, kind, change, reason, created_at').eq('copy_id', copy.id).order('created_at', { ascending: false })),
      get(supabase.rpc('get_library_copy', { p_copy_id: copy.id })),
    ]);
    return { came, moves, loans };
  }, setPast);
  const mayEdit = access.can('library.edit');
  const maySetUp = access.can('library.setup');
  const isHere = copy.state === 'in' || copy.state === 'out';
  const { form, box, set, wrong, busy, close, save } = useWindow({ open, onClose, start: { number: copy.number, condition: copy.condition, isMarked: copy.is_marked } });
  const isChanged = form.number.trim() !== copy.number || form.condition !== copy.condition || form.isMarked !== copy.is_marked;
  const send = () => save({
    found: { ...(!form.number.trim() && { number: 'Type the number.' }) },
    send: async () => {
      if (form.number.trim() !== copy.number) await get(supabase.rpc('renumber_library_copy', { p_copy_id: copy.id, p_number: form.number }));
      if (form.condition !== copy.condition || form.isMarked !== copy.is_marked) await get(supabase.rpc('change_library_copies', { p_title_id: title.id, p_copy_ids: [copy.id], p_is_marked: form.isMarked, p_condition: form.condition }));
    },
    done: async () => { await onSaved(); say('Saved.'); onClose(); },
  });
  return (
    <Dialog
      open={open} title={`Book ${copy.number}`} onClose={close} onSubmit={mayEdit && isHere ? send : undefined}
      footer={(
        <>
          {mayEdit && isHere && <Button type="submit" variant="primary" busy={busy} disabled={!isChanged}>Save</Button>}
          {maySetUp && !isHere && <Button variant="primary" onClick={onPutBack}>Put it back</Button>}
          <Button disabled={busy} onClick={close}>Close</Button>
          {maySetUp && copy.state === 'in' && <Button variant="quiet" disabled={busy || isChanged} onClick={onTakeOut}>Take it out</Button>}
        </>
      )}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <p>{title.name} <Badge tone={STATES[copy.state].tone}>{STATES[copy.state].name}</Badge></p>
      {copy.reader && (
        <div className="lb-picked">
          <p><strong>{copy.reader.name}</strong> has it since {longDate(copy.reader.given_on)}<span className="ui-small">{placeOfReader(copy.reader)}</span><Due loan={copy.reader} /></p>
          {mayEdit && readerId(copy.reader) && <Button small disabled={busy || isChanged} onClick={onReader}>Take back</Button>}
        </div>
      )}
      {mayEdit && isHere && (
        <>
          <Field label="Its number" hint="As it is written in the book" {...box('number')} />
          <Field as="select" label="How it is" {...box('condition')}>{Object.entries(CONDITIONS).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</Field>
          <Choice type="checkbox" label="The number is written in the book" checked={form.isMarked} onChange={(event) => set({ isMarked: event.target.checked })} />
        </>
      )}
      {load.status !== 'ready' ? <Waiting label="Loading what happened to it" rows={2} failed={load.status === 'failed'} onRetry={load.reload}>What happened to it did not load.</Waiting> : (
        <ul className="lb-past" aria-label="What happened to it">
          {pastOf(past).map((one) => <li key={one.id}><span>{longDate(one.day)}</span><span>{one.what}{one.more && <span className="ui-small">{one.more}</span>}</span></li>)}
        </ul>
      )}
    </Dialog>
  );
}

// The window for a book that is back: found again, or taken out by mistake.
export function PutBackWindow({ open, title, copy, onClose, onSaved }) {
  const say = useToast();
  const [id] = useState(() => crypto.randomUUID());
  const { form, box, set, wrong, busy, isOpen, close, save } = useWindow({ open, onClose, start: { kind: 'found', day: dayOf(), why: '' } });
  const send = () => save({
    found: { ...((!form.day || form.day > dayOf()) && { day: form.day ? 'This day is still to come.' : 'Choose the day.' }) },
    send: () => get(supabase.rpc('put_back_library_books', { p_id: id, p_title_id: title.id, p_copy_ids: [copy.id], p_kind: form.kind, p_day: form.day, p_reason: form.why.trim() || null })),
    find: async () => (await get(supabase.from('library_moves').select('id').eq('batch_id', id).limit(1)))[0],
    done: async () => { await onSaved(); say(`Book ${copy.number} is on the shelf again.`); onClose(); },
  });
  return (
    <Dialog
      open={open} title={`Put back book ${copy.number}`} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>{isOpen ? 'Save again' : 'Put it back'}</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <div className="ui-choices" role="group" aria-label="Why it is back">
        <Choice type="radio" name="kind" label="It was found" checked={form.kind === 'found'} onChange={() => set({ kind: 'found' })} />
        <Choice type="radio" name="kind" label="It was taken out by mistake" checked={form.kind === 'corrected'} onChange={() => set({ kind: 'corrected' })} />
      </div>
      <Field label="Day" type="date" max={dayOf()} {...box('day')} />
      <Field label="More about it, if you want" placeholder="Such as in the science lab" {...box('why')} />
    </Dialog>
  );
}
