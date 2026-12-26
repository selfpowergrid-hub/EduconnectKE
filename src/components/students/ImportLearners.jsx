import { useMemo, useRef, useState } from 'react';
import { FileSpreadsheet, FileUp } from 'lucide-react';
import { count, inWords } from '../../lib/format';
import { numberKey } from '../../lib/learners';
import { get, saveProblem } from '../../lib/saving';
import { gradeNamesForSchool } from '../../lib/schoolLevels';
import { checkRows, readList, rowsToSave, saveEmptyList } from '../../lib/studentImport';
import { supabase } from '../../lib/supabase';
import { Button, Dialog, Field, Notice, Section, Table } from '../../ui';

// The window that brings in a list of learners from an Excel or CSV file. First it shows what
// it makes of every row; nothing is saved before Add is pressed.
//   learners  everyone on the register    room: how many more the plan of the school allows
//   onAdded   the list has to be asked for again

const AT_ONCE = 100;
const isAre = (n) => (n === 1 ? 'is' : 'are');

export default function ImportLearners({ open, onClose, school, streams, dorms, learners, room, onAdded }) {
  const chooser = useRef(null);
  const [list, setList] = useState(null); // what readList() gives, and the name of the file
  const [usual, setUsual] = useState({ class: '', stream: '', gender: '' });
  const [taken, setTaken] = useState(() => new Set(learners.map((one) => numberKey(one.adm_no))));
  const [busy, setBusy] = useState(null); // 'reading', or how many are in
  const [problem, setProblem] = useState('');
  const [added, setAdded] = useState(0);
  const [isDone, setIsDone] = useState(false);

  const names = useMemo(() => ({ classes: gradeNamesForSchool(school.schoolType), streams: streams.map((one) => one.name), dorms: dorms.map((one) => one.name) }), [school.schoolType, streams, dorms]);
  const rows = useMemo(() => (list ? checkRows(list.rows, { ...names, taken, usual }) : []), [list, names, taken, usual]);
  const good = rows.filter((row) => !row.wrong.length);
  const bad = rows.filter((row) => row.wrong.length);
  // The rows that do not say it, whatever is chosen for them.
  const silent = useMemo(() => {
    const plain = list ? checkRows(list.rows, { ...names, taken: new Set(), usual: {} }) : [];
    return { class: (list?.rows || []).filter((row) => !row.class).length, stream: plain.filter((row, i) => !row.stream && !list.rows[i].stream).length, gender: (list?.rows || []).filter((row) => !row.gender).length };
  }, [list, names]);
  const isTooMany = good.length > room;

  const emptyList = async () => {
    setProblem('');
    try {
      await saveEmptyList({ schoolName: school.schoolName, ...names });
    } catch (error) {
      console.error('The empty list was not made:', error);
      setProblem('The file was not made. Check your internet connection, then try again.');
    }
  };

  const choose = async (file) => {
    if (!file) return;
    setBusy('reading');
    setProblem('');
    setList(null);
    try {
      const found = await readList(file);
      if (found.missing.length) setProblem(`There is no column for the ${found.missing.join(' and the ')} in ${file.name}. Give the columns the headings Adm No and Full Name, or start from the empty list.`);
      else if (!found.rows.length) setProblem(`There are no learners in ${file.name}.`);
      else setList({ ...found, file: file.name });
    } catch (error) {
      console.error('The file could not be read:', error);
      setProblem('This file could not be read. Save it as an Excel file (.xlsx) and choose it again.');
    }
    setBusy(null);
  };

  const askTaken = async () => new Set((await get(supabase.from('students').select('id, adm_no').eq('school_id', school.id))).map((one) => numberKey(one.adm_no)));

  const add = async () => {
    setProblem('');
    setBusy(0);
    let n = 0;
    try {
      // Someone may have admitted one of them in the meantime. After a dropped line, a part of
      // the list may be in already.
      const now = await askTaken();
      if (good.some((row) => now.has(numberKey(row.adm_no)))) {
        setTaken(now);
        setProblem('Some of these learners are on the register by now. They are left out. Look at the list, then press Add again.');
        setBusy(null);
        return;
      }
      const toSave = rowsToSave(good, { schoolId: school.id, streams, dorms });
      for (let i = 0; i < toSave.length; i += AT_ONCE) {
        await get(supabase.from('students').insert(toSave.slice(i, i + AT_ONCE)).select('id'));
        n += Math.min(AT_ONCE, toSave.length - i);
        setBusy(n);
      }
      setIsDone(true);
    } catch (error) {
      const why = error.code === '23502' && /gender/.test(error.message) ? 'Every learner needs a gender. Choose it above, or fill it in in the file.' : saveProblem(error, { same: 'One of the admission numbers is in use already.' });
      setProblem(`${n ? `${count(n, 'learner')} ${n === 1 ? 'was' : 'were'} added, the others not. ` : ''}${why}`);
      await askTaken().then(setTaken, () => {});
    }
    setAdded((was) => was + n);
    setBusy(null);
    if (n) onAdded();
  };

  const missing = [['phone', 'no phone number of a parent'], ['gender', 'no gender']].map(([key, words]) => [good.filter((row) => !row[key]).length, words]).filter(([n]) => n);
  const pick = (key, label, choices, none) => silent[key] > 0 && (
    <Field as="select" label={label} hint={silent[key] === rows.length ? 'The file does not say it.' : `For the ${count(silent[key], 'row')} without one.`} value={usual[key]} onChange={(event) => setUsual({ ...usual, [key]: event.target.value })}>
      <option value="">{none}</option>
      {choices.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
    </Field>
  );
  const same = (all) => all.map((name) => [name, name]);
  const isSaving = typeof busy === 'number';

  return (
    <Dialog
      open={open} className="ui-dialog-wide" title="Import from Excel" onClose={() => { if (!isSaving) onClose(); }}
      footer={isDone ? <Button variant="primary" onClick={onClose}>Close</Button> : (
        <>
          <Button variant="primary" busy={isSaving} disabled={!good.length || isTooMany} onClick={add}>{isSaving ? `${busy} of ${good.length} added` : good.length ? `Add ${count(good.length, 'learner')}` : 'Add'}</Button>
          <Button disabled={isSaving} onClick={onClose}>{added ? 'Close' : 'Cancel'}</Button>
        </>
      )}
    >
      <div className="ln-form">
        {problem && <Notice tone="bad">{problem}</Notice>}
        {isDone ? (
          <>
            <Notice tone="good">{count(added, 'learner')} {isAre(added)} on the register now.</Notice>
            {bad.length > 0 && <Rows title={`${count(bad.length, 'row')} left out`} rows={bad} description={`Correct them in ${list.file} and choose it again. Those who are in already are left out by themselves.`} />}
          </>
        ) : (
          <>
            <Section level={3} title="The file" description="Any list with an admission number and a name in each row will do, also one that you have already. The class, stream, gender, a parent's phone and more are read too.">
              <div className="ui-actions">
                <Button icon={FileUp} variant={list ? 'secondary' : 'primary'} busy={busy === 'reading'} disabled={isSaving} onClick={() => chooser.current.click()}>{list ? 'Choose another file' : 'Choose the file'}</Button>
                {!list && <Button icon={FileSpreadsheet} onClick={emptyList}>Get an empty list to fill in</Button>}
              </div>
              <input ref={chooser} type="file" accept=".xlsx,.xls,.csv" hidden onChange={(event) => { choose(event.target.files[0]); event.target.value = ''; }} />
              {list && (
                <p>
                  <strong>{list.file}</strong> has {count(rows.length, 'learner')}. Read from it: {list.columns.map((one) => `${one.name.toLowerCase().replace('upi', 'UPI').replace('kcpe', 'KCPE')} (“${one.heading}”)`).join(', ')}.
                  {list.unused.length > 0 && ` Not used: ${inWords(list.unused.map((one) => `“${one}”`), 6)}.`}
                </p>
              )}
            </Section>
            {list && (
              <>
                {(silent.class > 0 || silent.gender > 0 || (streams.length > 0 && silent.stream > 0)) && (
                  <Section level={3} title="What the file leaves open">
                    <div className="ui-form">
                      {pick('class', 'Class', same(names.classes), 'Choose')}
                      {streams.length > 0 && pick('stream', 'Stream', same(names.streams), 'No stream')}
                      {pick('gender', 'Gender', [['F', 'All girls'], ['M', 'All boys']], 'Fill it in later')}
                    </div>
                  </Section>
                )}
                {isTooMany && <Notice tone="bad">Your plan has room for {count(room, 'more learner', 'more learners')}, and this is {good.length}. Choose a larger plan, or a shorter list.</Notice>}
                {bad.length > 0 && <Rows title={`${count(bad.length, 'row')} cannot be added`} rows={bad} description="Correct them in the file and choose it again, or add the others now." />}
                {good.length > 0 && (
                  <Rows title={`${count(good.length, 'learner')} can be added`} rows={good} description={missing.length ? `${missing.map(([n, words]) => `${n} ${n === 1 ? 'has' : 'have'} ${words}`).join(', and ')}. That can be filled in later.` : undefined} />
                )}
              </>
            )}
          </>
        )}
      </div>
    </Dialog>
  );
}

function Rows({ title, description, rows }) {
  return (
    <Section level={3} {...{ title, description }}>
      <Table
        label={title} rows={rows} rowKey={(row) => row.line} most={12}
        columns={[
          { key: 'name', label: 'Learner', render: (row) => <>{row.name || 'No name'}<span className="ui-small">{row.adm_no || 'No number'}</span></> },
          { key: 'class', label: 'Class', render: (row) => [row.class, row.stream].filter(Boolean).join(' ') || '–' },
          { key: 'notes', label: 'To look at', render: (row) => (row.wrong.length || row.notes.length ? <>{row.wrong.length > 0 && <strong>{row.wrong.join('. ')}. </strong>}{row.notes.join('. ')}</> : '–') },
          { key: 'line', label: 'Row', align: 'right', isWide: true },
        ]}
      />
    </Section>
  );
}
