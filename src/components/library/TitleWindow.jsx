import { useState } from 'react';
import { className, dayOf, subjectName } from '../../lib/format';
import { amountOf } from '../../lib/feeWork';
import { bookClasses, isbnIn, isSchoolBook, KINDS, subjectsFor, wholeIn } from '../../lib/library';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useWindow } from '../../lib/useWindow';
import { Button, Choice, Dialog, Field, Notice, useToast } from '../../ui';

const BOXES = ['name', 'subject', 'author', 'publisher', 'edition', 'published_year', 'isbn', 'call_number', 'shelf', 'price', 'notes'];
const same = (a, b) => (a || '').trim().toLowerCase() === (b || '').trim().toLowerCase();

// The window to add a title, or to change one.
//   list    the titles that are there, and the subjects: useTitles
//   start   what is known of a new one: { name: 'Secondary Bio' }
export default function TitleWindow({ open, title, start = {}, list, school, onClose, onSaved }) {
  const say = useToast();
  const [id] = useState(() => title?.id || crypto.randomUUID()); // saving twice then makes one
  const { form, box, set, wrong, busy, close, save } = useWindow({
    open, onClose,
    start: () => ({ ...Object.fromEntries(BOXES.map((key) => [key, String(title?.[key] ?? '')])), kind: title?.kind || 'textbook', level_ids: title?.level_ids || [], ...start }),
  });
  const isSchool = isSchoolBook(form);
  const classes = bookClasses(school.schoolType);
  const all = [...classes, ...form.level_ids.filter((code) => !classes.includes(code))];
  const subjects = subjectsFor(form, list);
  const others = list.titles.filter((one) => one.id !== id);
  const alike = form.name.trim() && others.find((one) => same(one.name, form.name) && one.kind === form.kind);
  const flip = (code) => set({ level_ids: form.level_ids.includes(code) ? form.level_ids.filter((one) => one !== code) : [...form.level_ids, code] });

  const send = () => {
    const isbn = isbnIn(form.isbn);
    const price = amountOf(form.price);
    const year = wholeIn(form.published_year);
    const owner = isbn && others.find((one) => one.isbn === isbn);
    save({
      found: {
        ...(!form.name.trim() && { name: 'Type the title, as it is on the cover.' }),
        ...(isSchool && !form.subject && { subject: 'Choose the subject. The reports count textbooks by subject.' }),
        ...(isSchool && !form.level_ids.length && { classes: 'Choose at least one class.' }),
        ...(isbn === null ? { isbn: 'This is not an ISBN. Look at the digits again: there are 10 or 13.' } : owner && { isbn: `“${owner.name}” has this ISBN already.` }),
        ...(!(price === null || price >= 0) && { price: 'Type an amount, such as 650.' }),
        ...(year !== null && !(year >= 1800 && year <= Number(dayOf().slice(0, 4)) + 1) && { published_year: 'Type a year, such as 2018.' }),
      },
      send: () => get(supabase.rpc('save_library_title', { p_school_id: school.id, p_id: id, p_values: { ...form, isbn, price, published_year: year } })),
      done: async () => {
        await list.refresh();
        say(title ? 'Saved.' : `“${form.name.trim()}” is added.`);
        onSaved(id);
      },
    });
  };

  return (
    <Dialog
      open={open} className="ui-dialog-wide" title={title ? `Change “${title.name}”` : 'Add a title'} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>Save</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <div className="ui-form">
        <div className="ui-form-wide"><Field label="Title" placeholder="As it is on the cover" {...box('name')} /></div>
      </div>
      {alike && <Notice tone="warn">There is a {KINDS[form.kind].name.toLowerCase()} with this title already{alike.author ? `, by ${alike.author}` : ''}{alike.level_ids.length > 0 && `, for ${alike.level_ids.map((code) => className(code)).join(', ')}`}. Go on only if this is another one, such as another edition.</Notice>}
      <div className="lb-kinds" role="group" aria-label="Kind of book">
        {Object.entries(KINDS).map(([key, kind]) => <Choice key={key} type="radio" name="kind" label={kind.name} note={kind.about} checked={form.kind === key} onChange={() => set({ kind: key, ...(kind.isSchool !== isSchool && { subject: '' }) })} />)}
      </div>
      <fieldset className="lb-chips" aria-describedby={wrong.classes ? 'lb-classes' : undefined}>
        <legend>{isSchool ? 'For which classes' : 'For which classes, if not for everyone'}</legend>
        {all.map((code) => <label key={code} className="lb-chip"><input type="checkbox" checked={form.level_ids.includes(code)} onChange={() => flip(code)} aria-invalid={wrong.classes ? true : undefined} />{className(code)}</label>)}
      </fieldset>
      {wrong.classes && <p id="lb-classes" className="ui-field-error">{wrong.classes}</p>}
      <div className="ui-form">
        {isSchool ? (
          <Field as="select" label="Subject" {...box('subject')}>
            <option value="">Choose</option>
            {subjects.map((name) => <option key={name} value={name}>{subjectName(name)}</option>)}
          </Field>
        ) : (
          <>
            <Field label="Section" list="lb-sections" placeholder="Such as Fiction" {...box('subject')} />
            <datalist id="lb-sections">{subjects.map((name) => <option key={name} value={name} />)}</datalist>
          </>
        )}
        <Field label="Author" {...box('author')} />
        <Field label="Publisher" {...box('publisher')} />
        <Field label="Edition" placeholder="Such as 3rd" {...box('edition')} />
        <Field label="Year it was published" inputMode="numeric" {...box('published_year')} />
        <Field label="ISBN" hint="Under the bars on the back. A scanner can type it." inputMode="numeric" {...box('isbn')} />
        <Field label="Price of a new one, in shillings" hint="What a learner who loses it is charged" inputMode="decimal" {...box('price')} />
        <Field label="Shelf" hint="Where it stands" placeholder="Such as B3" {...box('shelf')} />
        {!isSchool && <Field label="Call number" hint="Its class, if you use Dewey" placeholder="Such as 823 OGO" {...box('call_number')} />}
        <div className="ui-form-wide"><Field label="Notes" {...box('notes')} /></div>
      </div>
    </Dialog>
  );
}
