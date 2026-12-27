import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { amountOf } from '../../lib/feeWork';
import { count, dayOf, kes } from '../../lib/format';
import { books, SOURCES_TO_CHOOSE, total, wholeIn } from '../../lib/library';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useWindow } from '../../lib/useWindow';
import { Button, Choice, Dialog, Field, IconButton, Notice, useToast } from '../../ui';
import TitlePick from './TitlePick';
import TitleWindow from './TitleWindow';

const FROM = { ministry: 'Who brought them', bought: 'Bookshop or supplier', given: 'Who gave them', unknown: 'From whom, if you know' };
const newLine = (titleId = '') => ({ id: crypto.randomUUID(), titleId, quantity: '', price: '', first: '' });
const isEmpty = (line) => !line.titleId && !line.quantity.trim() && !line.price.trim() && !line.first.trim();

// The window to record books: a delivery, or what was in the school before the app.
//   titleId   the title that it is about, when that is known
//   onSaved   gets the id of the delivery
export default function ReceiveWindow({ open, list, school, titleId, onClose, onSaved }) {
  const say = useToast();
  const [id] = useState(() => crypto.randomUUID()); // the database does nothing twice for one id
  const [adding, setAdding] = useState({ turn: 0 }); // the line that waits for a new title
  const { form, box, set, wrong, busy, isOpen, close, save } = useWindow({
    open, onClose, start: () => ({ isBefore: false, day: dayOf(), source: 'ministry', from: '', reference: '', note: '', hasNumbers: false, lines: [newLine(titleId)] }),
  });
  const { lines, isBefore, hasNumbers } = form;
  const change = (lineId, values) => set({ lines: lines.map((line) => (line.id === lineId ? { ...line, ...values } : line)) });
  const many = total(lines, (line) => wholeIn(line.quantity) || 0);
  const cost = total(lines, (line) => (wholeIn(line.quantity) || 0) * (amountOf(line.price) || 0));

  const send = () => {
    const found = {};
    if (!form.day || form.day > dayOf()) found.day = form.day ? 'This day is still to come.' : 'Choose the day.';
    const used = lines.filter((line, i) => i === 0 || !isEmpty(line)); // a line that is empty is left out
    used.forEach((line) => {
      const what = {};
      if (!line.titleId) what.title = 'Choose the title.';
      if (!(wholeIn(line.quantity) > 0)) what.quantity = 'How many?';
      if (!(amountOf(line.price) === null || amountOf(line.price) >= 0)) what.price = 'Such as 650';
      if (hasNumbers && !line.first.trim()) what.first = 'Which one?';
      else if (hasNumbers && wholeIn(line.quantity) > 1 && !/\d$/.test(line.first.trim())) what.first = 'It has to end with a digit';
      if (Object.keys(what).length) found[line.id] = what;
    });
    save({
      found,
      send: () => get(supabase.rpc('receive_library_books', {
        p_school_id: school.id, p_id: id,
        p_receipt: { received_on: form.day, source: form.source, is_opening: isBefore, from_whom: form.from, reference: form.reference, note: form.note, is_marked: hasNumbers },
        p_lines: used.map((line) => ({ title_id: line.titleId, quantity: wholeIn(line.quantity), price: amountOf(line.price), condition: isBefore ? 'good' : 'new', first_number: hasNumbers ? line.first.trim() : null })),
      })),
      find: async () => (await get(supabase.from('library_receipts').select('id, receipt_no').eq('id', id)))[0],
      done: async ({ answer, found: there }) => {
        await list.refresh();
        say(there ? `${there.receipt_no} is saved.` : `${books(answer.quantity)} ${answer.quantity === 1 ? 'is' : 'are'} in the library now.`);
        onSaved(id);
      },
    });
  };

  return (
    <>
      <Dialog
        open={open} className="ui-dialog-wide" title="Record books" onClose={close} onSubmit={send}
        footer={<><Button type="submit" variant="primary" busy={busy}>{isOpen ? 'Save again' : many ? `Save ${books(many)}` : 'Save'}</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
      >
        {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
        <div className="lb-kinds" role="group" aria-label="What you record">
          <Choice type="radio" name="before" label="They came now" note="They count as received this year" checked={!isBefore} onChange={() => set({ isBefore: false })} />
          <Choice type="radio" name="before" label="They were here before" note="You are counting what the school has already" checked={isBefore} onChange={() => set({ isBefore: true })} />
        </div>
        <div className="ui-form">
          <Field label={isBefore ? 'Day you counted them' : 'Day they came'} type="date" max={dayOf()} {...box('day')} />
          <Field as="select" label="Where they are from" {...box('source')}>{Object.entries(SOURCES_TO_CHOOSE).map(([key, name]) => <option key={key} value={key}>{name}</option>)}</Field>
          {!isBefore && <Field label={FROM[form.source]} {...box('from')} />}
          {!isBefore && <Field label={form.source === 'bought' ? 'Number of the invoice' : 'Number of the delivery note'} {...box('reference')} />}
        </div>
        <div className="lb-kinds" role="group" aria-label="The numbers of the books">
          <Choice type="radio" name="numbers" label="The app gives them numbers" note="You write these in the books, now or later" checked={!hasNumbers} onChange={() => set({ hasNumbers: false })} />
          <Choice type="radio" name="numbers" label="They have numbers already" note="Type the first one of each title" checked={hasNumbers} onChange={() => set({ hasNumbers: true })} />
        </div>
        <div>
          <ol className={`lb-lines${hasNumbers ? ' has-numbers' : ''}`}>
            {lines.map((line, i) => {
              const cell = (key) => ({ value: line[key], error: wrong[line.id]?.[key], autoComplete: 'off', onChange: (event) => change(line.id, { [key]: event.target.value }) });
              const title = list.title(line.titleId);
              return (
                <li key={line.id} aria-label={`Title ${i + 1}`} className={title ? undefined : 'lb-line-open'}>
                  <div className="lb-line-title">
                    <TitlePick
                      titles={list.titles} title={title} taken={lines.map((one) => one.titleId)} error={wrong[line.id]?.title}
                      onChange={(one) => change(line.id, { titleId: one })} onNew={(start) => setAdding((was) => ({ turn: was.turn + 1, isOpen: true, lineId: line.id, start }))}
                    />
                  </div>
                  {title && (
                    <div className="lb-line-boxes">
                      <Field label="How many" inputMode="numeric" {...cell('quantity')} />
                      <Field label="Price of one" inputMode="decimal" {...cell('price')} />
                      {hasNumbers && <Field label="First number" placeholder="BIO-001" {...cell('first')} />}
                    </div>
                  )}
                  {lines.length > 1 && <IconButton icon={X} label={`Remove ${title?.name || `line ${i + 1}`}`} onClick={() => set({ lines: lines.filter((one) => one.id !== line.id) })} />}
                </li>
              );
            })}
          </ol>
          <div className="ui-actions">
            <Button small icon={Plus} onClick={() => set({ lines: [...lines, newLine()] })}>Add another title</Button>
            {many > 0 && <p><strong>{books(many)}</strong> of {count(lines.filter((line) => line.titleId).length, 'title')}{cost > 0 && `, ${kes(cost)}`}</p>}
          </div>
        </div>
        <Field label="Notes" placeholder="Such as two books came torn" {...box('note')} />
      </Dialog>
      {adding.turn > 0 && (
        <TitleWindow
          key={adding.turn} open={!!adding.isOpen} {...{ list, school }} start={adding.start} onClose={() => setAdding((was) => ({ ...was, isOpen: false }))}
          onSaved={(one) => { change(adding.lineId, { titleId: one }); setAdding((was) => ({ ...was, isOpen: false })); }}
        />
      )}
    </>
  );
}
