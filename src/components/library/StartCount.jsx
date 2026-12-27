import { useState } from 'react';
import { count, money, subjectName, className } from '../../lib/format';
import { bookClasses, books, KINDS, total } from '../../lib/library';
import { get } from '../../lib/saving';
import { inTitles, nameFor } from '../../lib/stockCount';
import { supabase } from '../../lib/supabase';
import { useWindow } from '../../lib/useWindow';
import { Button, Dialog, Field, Notice, useToast } from '../../ui';

// The window that begins a stock count: which titles are in it, and what it is called.
//   counts     get_library_counts(): titles that are being counted already are left out
//   onStarted  (id of the count)
export default function StartCount({ open, school, list, counts, onStarted, onClose }) {
  const say = useToast();
  const [id] = useState(() => crypto.randomUUID());
  const titles = list.titles.filter((one) => one.stock + one.left > 0); // those that ever had books
  const kinds = Object.keys(KINDS).filter((kind) => titles.some((one) => one.kind === kind));
  const { form, box, set, wrong, busy, close, save } = useWindow({ open, onClose, start: { kinds, level: '', subject: '', shelf: '', name: null } });
  const ofKinds = titles.filter((one) => form.kinds.includes(one.kind));
  const classes = bookClasses(school.schoolType).filter((code) => ofKinds.some((one) => one.level_ids.includes(code)));
  const subjects = [...new Map(ofKinds.filter((one) => one.subject).map((one) => [one.subject.toLowerCase(), one.subject])).values()].sort((a, b) => a.localeCompare(b));
  const shelves = [...new Set(ofKinds.map((one) => one.shelf).filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const level = classes.includes(form.level) ? form.level : '';
  const subject = subjects.includes(form.subject) ? form.subject : '';
  const shelf = shelves.includes(form.shelf) ? form.shelf : '';
  const wanted = ofKinds.filter((one) => (!level || one.level_ids.includes(level)) && (!subject || one.subject?.toLowerCase() === subject.toLowerCase()) && (!shelf || one.shelf === shelf));
  const taken = new Map(counts.filter((one) => one.title_ids).flatMap((one) => one.title_ids.map((title) => [title, one.name])));
  const some = wanted.filter((one) => !taken.has(one.id));
  const elsewhere = [...new Set(wanted.filter((one) => taken.has(one.id)).map((one) => taken.get(one.id)))];
  const name = form.name ?? nameFor({ kinds: form.kinds.length ? form.kinds : kinds, level, subject: subject && subjectName(subject), shelf, all: kinds.length });
  const onShelf = total(some, (one) => one.shelf_count);
  const send = () => save({
    found: { ...(!name.trim() && { name: 'Give it a name.' }), ...(!some.length && { save: 'Choose at least one title.' }) },
    send: () => get(supabase.rpc('start_library_count', { p_school_id: school.id, p_id: id, p_name: name, p_title_ids: some.map((one) => one.id) })),
    done: async () => { say('The count has begun.'); await onStarted(id); },
  });
  const pick = (key, label, choices) => choices.length > 1 && <Field as="select" label={label} {...box(key)}><option value="">All</option>{choices.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</Field>;
  return (
    <Dialog
      open={open} title="Start a stock count" onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy} disabled={!some.length}>Start</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <p>Choose what you count. A part at a time is fine, such as one shelf or one class.</p>
      {kinds.length > 1 && (
        <fieldset className="lb-chips">
          <legend>Which books</legend>
          {kinds.map((kind) => <label key={kind} className="lb-chip"><input type="checkbox" checked={form.kinds.includes(kind)} onChange={(event) => set({ kinds: event.target.checked ? kinds.filter((one) => one === kind || form.kinds.includes(one)) : form.kinds.filter((one) => one !== kind) })} />{KINDS[kind].many}</label>)}
        </fieldset>
      )}
      <div className="lb-two">
        {pick('level', 'Class', classes.map((code) => [code, className(code)]))}
        {pick('subject', 'Subject or section', subjects.map((one) => [one, subjectName(one)]))}
        {pick('shelf', 'Shelf', shelves.map((one) => [one, one]))}
      </div>
      <p><strong>{inTitles(some.length)}</strong>{some.length > 0 && `, with ${books(onShelf)} on the shelf`}. {onShelf < total(some, (one) => one.stock) && `${money(total(some, (one) => one.stock) - onShelf)} more are given out. They are not looked for.`}</p>
      {elsewhere.length > 0 && <Notice>{count(wanted.length - some.length, 'title is', 'titles are')} left out, because {wanted.length - some.length === 1 ? 'it is' : 'they are'} in “{elsewhere.join('” and “')}” already.</Notice>}
      <Field label="Name of the count" {...box('name')} value={name} />
    </Dialog>
  );
}
