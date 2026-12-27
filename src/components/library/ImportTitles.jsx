import { useMemo, useRef, useState } from 'react';
import { FileSpreadsheet, FileUp } from 'lucide-react';
import { checkBooks, deliveriesOf, readBooks, saveEmptyBooks } from '../../lib/bookImport';
import { className, count, dayOf, inWords, money, subjectName } from '../../lib/format';
import { bookClasses, books, isSchoolBook, KINDS, placeOf, SOURCES_TO_CHOOSE, subjectsFor, total } from '../../lib/library';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { Button, Choice, Dialog, Field, Notice, Section, Table } from '../../ui';

// The window that brings in a list of books from an Excel or CSV file. First it shows what it
// makes of every row; nothing is saved before Add is pressed.
export default function ImportTitles({ open, list, school, onClose }) {
  const chooser = useRef(null);
  const [file, setFile] = useState(null); // what readBooks() gives, and the name of the file
  const [usual, setUsual] = useState({ kind: 'textbook', source: 'ministry', level: '' });
  const [form, setForm] = useState({ isBefore: true, day: dayOf(), withThere: false });
  const [sent, setSent] = useState(null); // the deliveries, once Add is pressed: they are sent as they are, also again
  const [busy, setBusy] = useState(''); // 'reading' or 'saving'
  const [problem, setProblem] = useState('');
  const [saved, setSaved] = useState([]); // the answers

  const { titles, subjects: ofSchool } = list;
  const subjects = useMemo(() => subjectsFor({ kind: 'textbook', level_ids: bookClasses(school.schoolType) }, { titles, subjects: ofSchool }), [school.schoolType, titles, ofSchool]);
  const rows = useMemo(() => (file ? checkBooks(file.rows, { usual, list: { titles, subjects: ofSchool }, subjects, schoolType: school.schoolType }) : []), [file, usual, titles, ofSchool, subjects, school.schoolType]);
  const bad = rows.filter((row) => row.wrong.length);
  const fine = rows.filter((row) => !row.wrong.length);
  const fresh = fine.filter((row) => !row.there);
  const there = fine.filter((row) => row.there);
  const withBooks = there.filter((row) => row.quantity > 0);
  const good = form.withThere ? [...fresh, ...withBooks] : fresh;
  const many = total(good, (row) => row.quantity);
  const newTitles = new Set(fresh.map((row) => row.id)).size;
  const hasNot = (key) => rows.some((row, i) => !file.rows[i][key]);
  const isDone = !!sent && saved.length === sent.length;
  const isSaving = busy === 'saving';
  const isLocked = isSaving || !!sent;

  const emptyList = async () => {
    setProblem('');
    try {
      await saveEmptyBooks({ schoolName: school.schoolName, schoolType: school.schoolType, subjects: subjects.map(subjectName) });
    } catch (error) {
      console.error('The empty list was not made:', error);
      setProblem('The file was not made. Check your internet connection, then try again.');
    }
  };

  const choose = async (chosen) => {
    if (!chosen) return;
    setBusy('reading');
    setProblem('');
    setFile(null);
    setSent(null);
    setSaved([]);
    try {
      const found = await readBooks(chosen);
      if (found.missing.length) setProblem(`There is no column for the title in ${chosen.name}. Give it the heading Title, or start from the empty list.`);
      else if (!found.rows.length) setProblem(`There are no books in ${chosen.name}.`);
      else setFile({ ...found, name: chosen.name });
    } catch (error) {
      console.error('The file could not be read:', error);
      setProblem('This file could not be read. Save it as an Excel file (.xlsx) and choose it again.');
    }
    setBusy('');
  };

  const add = async () => {
    if (!form.day || form.day > dayOf()) { setProblem(form.day ? 'The day is still to come.' : 'Choose the day.'); return; }
    const parts = sent || deliveriesOf(good);
    setSent(parts);
    setBusy('saving');
    setProblem('');
    const answers = [...saved];
    try {
      for (const part of parts.slice(answers.length)) {
        answers.push(await get(supabase.rpc('import_library_titles', {
          p_school_id: school.id, p_id: part.id, p_rows: part.rows,
          p_receipt: { received_on: form.day, source: part.source, is_opening: form.isBefore, from_whom: null, reference: null, note: `From the file ${file.name}`, is_marked: part.hasNumbers },
        })));
        setSaved([...answers]);
      }
    } catch (error) {
      // The database said no: that part is not in, and another file or choice may be. Without an
      // answer the same is sent again, which does nothing twice.
      const isRefused = error.code === 'P0001' || error.code === '42501';
      setProblem(`${answers.length ? `The first ${books(total(answers, (one) => one.quantity))} are in, the others not. ` : ''}${saveProblem(error)}`);
      if (isRefused) { setSent(null); setSaved([]); }
    }
    if (answers.length) await list.refresh();
    setBusy('');
  };

  const pick = (key, label, choices, none) => (
    <Field as="select" label={label} hint="For the rows that do not say it" disabled={isLocked} value={usual[key]} onChange={(event) => setUsual({ ...usual, [key]: event.target.value })}>
      {none && <option value="">{none}</option>}
      {choices.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
    </Field>
  );

  return (
    <Dialog
      open={open} className="ui-dialog-wide" title="Import books from Excel" onClose={() => { if (!isSaving || isDone) onClose(); }}
      footer={isDone ? <Button variant="primary" onClick={onClose}>Close</Button> : (
        <>
          <Button variant="primary" busy={isSaving} disabled={!sent && !good.length} onClick={add}>{sent && !isSaving ? 'Add the rest' : many ? `Add ${books(many)}` : newTitles ? `Add ${count(newTitles, 'title')}` : 'Add'}</Button>
          <Button disabled={isSaving} onClick={onClose}>Cancel</Button>
        </>
      )}
    >
      <div className="lb-form">
        {problem && <Notice tone="bad">{problem}</Notice>}
        {isDone ? <Done {...{ saved, bad, file }} titles={new Set(sent.flatMap((part) => part.rows.filter((row) => row.is_new).map((row) => row.id))).size} hasNumbers={sent.every((part) => part.hasNumbers)} /> : (
          <>
            <Section level={3} title="The file" description="Any list with a title in each row will do, also one that you have already. The subject, class, author, ISBN, price, how many there are and more are read too.">
              <div className="ui-actions">
                <Button icon={FileUp} variant={file ? 'secondary' : 'primary'} busy={busy === 'reading'} disabled={isLocked} onClick={() => chooser.current.click()}>{file ? 'Choose another file' : 'Choose the file'}</Button>
                {!file && <Button icon={FileSpreadsheet} onClick={emptyList}>Get an empty list to fill in</Button>}
              </div>
              <input ref={chooser} type="file" accept=".xlsx,.xls,.csv" hidden onChange={(event) => { choose(event.target.files[0]); event.target.value = ''; }} />
              {file && (
                <p>
                  <strong>{file.name}</strong> has {count(rows.length, 'row')}. Read from it: {file.columns.map((one) => `${one.name === 'ISBN' ? 'ISBN' : one.name.toLowerCase()} (“${one.heading}”)`).join(', ')}.
                  {file.unused.length > 0 && ` Not used: ${inWords(file.unused.map((one) => `“${one}”`), 6)}.`}
                </p>
              )}
            </Section>
            {file && (
              <>
                <Section level={3} title="About these books">
                  <div className="lb-kinds" role="group" aria-label="When they came">
                    <Choice type="radio" name="before" label="They were here before" note="This is what the school has already" disabled={isLocked} checked={form.isBefore} onChange={() => setForm({ ...form, isBefore: true })} />
                    <Choice type="radio" name="before" label="They came now" note="They count as received this year" disabled={isLocked} checked={!form.isBefore} onChange={() => setForm({ ...form, isBefore: false })} />
                  </div>
                  <div className="ui-form">
                    <Field label={form.isBefore ? 'Day you counted them' : 'Day they came'} type="date" max={dayOf()} disabled={isLocked} value={form.day} onChange={(event) => setForm({ ...form, day: event.target.value })} />
                    {hasNot('source') && pick('source', 'Where they are from', Object.entries(SOURCES_TO_CHOOSE))}
                    {hasNot('kind') && pick('kind', 'Kind of book', Object.entries(KINDS).map(([key, kind]) => [key, kind.name]))}
                    {hasNot('classes') && isSchoolBook(usual) && pick('level', 'Class', bookClasses(school.schoolType).map((code) => [code, className(code)]), 'Choose')}
                  </div>
                </Section>
                {there.length > 0 && !sent && (
                  <Section level={3} title={`${count(there.length, 'title is', 'titles are')} in the library already`}>
                    <div className="lb-kinds" role="group" aria-label="Titles that are there already">
                      <Choice type="radio" name="there" label="Leave them out" note="You brought in this list before" checked={!form.withThere} onChange={() => setForm({ ...form, withThere: false })} />
                      <Choice type="radio" name="there" label="Add their books too" note={withBooks.length ? `${books(total(withBooks, (row) => row.quantity))} more, on top of what is there` : 'The file has no books of them'} disabled={!withBooks.length} checked={form.withThere} onChange={() => setForm({ ...form, withThere: true })} />
                    </div>
                  </Section>
                )}
                {bad.length > 0 && <Rows title={`${count(bad.length, 'row')} cannot be added`} rows={bad} description="Correct them in the file and choose it again, or add the others now." />}
                {good.length > 0 && <Rows title={`${count(good.length, 'row')} can be added`} rows={good} description={[newTitles && count(newTitles, 'new title'), many ? `${books(many)} in all` : 'no books yet'].filter(Boolean).join(', ')} />}
              </>
            )}
          </>
        )}
      </div>
    </Dialog>
  );
}

function Done({ saved, bad, titles, file, hasNumbers }) {
  const many = total(saved, (one) => one.quantity);
  const numbers = saved.map((one) => one.receipt_no).filter(Boolean);
  return (
    <>
      <Notice tone="good">
        {[titles && count(titles, 'new title'), many && books(many)].filter(Boolean).join(' and ')} {titles + many === 1 ? 'is' : 'are'} in the library now.
        {numbers.length > 0 && ` They are in Books received, as ${inWords(numbers, 4)}.`}
      </Notice>
      {many > 0 && !hasNumbers && <p>The app gave every book a number. Open the delivery in Books received to see and print them, and write them in the books.</p>}
      {bad.length > 0 && <Rows title={`${count(bad.length, 'row')} left out`} rows={bad} description={`Correct them in ${file.name} and choose it again. The titles that are in already are left out by themselves.`} />}
    </>
  );
}

function Rows({ title, description, rows }) {
  return (
    <Section level={3} {...{ title, description }}>
      <Table
        label={title} rows={rows} rowKey={(row) => row.line} most={12}
        columns={[
          { key: 'name', label: 'Title', render: (row) => <>{row.title.name || row.there?.name || 'No title'}<span className="ui-small">{[KINDS[row.title.kind].name, placeOf(row.title)].filter(Boolean).join(', ')}</span></> },
          { key: 'quantity', label: 'Books', align: 'right', render: (row) => (row.quantity ? money(row.quantity) : '–') },
          { key: 'notes', label: 'To look at', render: (row) => (row.wrong.length || row.notes.length ? <>{row.wrong.length > 0 && <strong>{row.wrong.join('. ')}. </strong>}{row.notes.join('. ')}</> : '–') },
          { key: 'line', label: 'Row', align: 'right', isWide: true },
        ]}
      />
    </Section>
  );
}
