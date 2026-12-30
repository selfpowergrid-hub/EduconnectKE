import { useMemo, useRef, useState } from 'react';
import { FileSpreadsheet, FileUp } from 'lucide-react';
import { count, inWords } from '../../lib/format';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { isSameWay, wayForm, wayInWords, wayRow } from '../../lib/transport';
import { checkWays, readWays, saveWayList } from '../../lib/wayImport';
import { Button, Dialog, Notice, Section, Table } from '../../ui';

const AT_ONCE = 500; // what the database takes in one go

// The window that brings in how learners come and go from an Excel or CSV file. First it shows
// what it makes of every row; nothing is saved before Save is pressed.
export default function ImportWays({ learners, setup, school, onClose, onSaved }) {
  const chooser = useRef(null);
  const [file, setFile] = useState(null); // what readWays() gives, and the name of the file
  const [busy, setBusy] = useState(''); // 'reading', 'saving' or 'list'
  const [problem, setProblem] = useState('');
  const [done, setDone] = useState(null); // how many were saved
  const rows = useMemo(() => (file && done === null ? checkWays(file.rows, { learners, setup }) : []), [file, learners, setup, done]);
  const byId = useMemo(() => new Map(learners.map((one) => [one.id, one])), [learners]);
  const bad = rows.filter((row) => row.wrong.length);
  const good = rows.filter((row) => !row.wrong.length && !isSameWay(row.form, wayForm(byId.get(row.id))));
  const same = rows.length - bad.length - good.length;
  const warned = good.filter((row) => row.warn.length);

  const list = async () => {
    setBusy('list');
    setProblem('');
    try {
      await saveWayList({ schoolName: school.schoolName, learners, setup });
    } catch (error) {
      console.error('The list was not made:', error);
      setProblem('The file was not made. Check your internet connection, then try again.');
    }
    setBusy('');
  };
  const choose = async (chosen) => {
    if (!chosen) return;
    setBusy('reading');
    setProblem('');
    setFile(null);
    setDone(null);
    try {
      const found = await readWays(chosen);
      if (found.missing.length) setProblem(`There is no column for the admission number in ${chosen.name}. Give it the heading Adm No, or start from the list of the app.`);
      else if (!found.rows.length) setProblem(`There are no learners in ${chosen.name}.`);
      else setFile({ ...found, name: chosen.name });
    } catch (error) {
      console.error('The file could not be read:', error);
      setProblem('This file could not be read. Save it as an Excel file (.xlsx) and choose it again.');
    }
    setBusy('');
  };
  const save = async () => {
    setBusy('saving');
    setProblem('');
    let saved = 0;
    try {
      // Saving the same twice changes nothing, so after a problem all of it can be sent again.
      for (let i = 0; i < good.length; i += AT_ONCE) {
        const part = good.slice(i, i + AT_ONCE);
        await get(supabase.rpc('save_transport_ways', { p_school_id: school.id, p_rows: part.map((row) => wayRow(row.id, row.form)) }));
        saved += part.length;
      }
      await onSaved();
      setDone(saved);
    } catch (error) {
      setProblem(`${saved ? `The first ${count(saved, 'learner')} are saved, the others not. ` : ''}${saveProblem(error)}`);
      if (saved) await onSaved();
    }
    setBusy('');
  };

  const shown = (some) => (
    <Table
      label="Rows of the file" rows={some} rowKey={(row) => row.line} most={12}
      columns={[
        { key: 'name', label: 'Learner', render: (row) => <>{row.name || row.adm_no}<span className="ui-small">Row {row.line}{row.name && `, ${row.adm_no}`}</span></> },
        { key: 'what', label: some === bad ? 'What is wrong' : 'How they come and go', render: (row) => (some === bad ? <span className="ui-warn">{row.wrong.join('. ')}</span> : <>{wayInWords(row.form)}{row.warn.length > 0 && <span className="ui-small ui-warn">{row.warn.join(', ')}</span>}</>) },
      ]}
    />
  );
  return (
    <Dialog
      open className="ui-dialog-wide" title="Ways to school from Excel" onClose={() => { if (busy !== 'saving') onClose(); }}
      footer={done !== null ? <Button variant="primary" onClick={onClose}>Close</Button> : (
        <>
          <Button variant="primary" busy={busy === 'saving'} disabled={!good.length} onClick={save}>{good.length ? `Save ${count(good.length, 'learner')}` : 'Save'}</Button>
          <Button disabled={busy === 'saving'} onClick={onClose}>Cancel</Button>
        </>
      )}
    >
      {problem && <Notice tone="bad">{problem}</Notice>}
      {done !== null ? <Notice tone="good">{count(done, 'learner is', 'learners are')} saved.</Notice> : (
        <>
          <Section level={3} title="The file" description="Easiest is the list of the app: every day scholar is in it, with what is known. Fill in what is missing and bring it back. Your own list will do too, when it has the admission number in each row.">
            <div className="ui-actions">
              <Button icon={FileUp} variant={file ? 'secondary' : 'primary'} busy={busy === 'reading'} disabled={busy === 'saving'} onClick={() => chooser.current.click()}>{file ? 'Choose another file' : 'Choose the file'}</Button>
              {!file && <Button icon={FileSpreadsheet} busy={busy === 'list'} onClick={list}>Get the list to fill in</Button>}
            </div>
            <input ref={chooser} type="file" accept=".xlsx,.xls,.csv" hidden aria-label="The file" onChange={(event) => { choose(event.target.files[0]); event.target.value = ''; }} />
            {file && (
              <p>
                <strong>{file.name}</strong> has {count(rows.length, 'row')}. Read from it: {file.columns.map((one) => `${one.name.toLowerCase()} (“${one.heading}”)`).join(', ')}.
                {file.unused.length > 0 && ` Not used: ${inWords(file.unused.map((one) => `“${one}”`), 6)}.`} An empty cell changes nothing.
              </p>
            )}
          </Section>
          {bad.length > 0 && <Section level={3} title={`${count(bad.length, 'row')} cannot be saved`} description="Correct them in the file and choose it again, or save the others now.">{shown(bad)}</Section>}
          {good.length > 0 && <Section level={3} title={`${count(good.length, 'learner')} to save`} description={[warned.length && `${warned.length} take the bus and still need a seat or a stop.`, same > 0 && `${same} are as they were.`].filter(Boolean).join(' ') || undefined}>{shown(good)}</Section>}
          {file && !good.length && !bad.length && <Notice>Everything in this file is known already.</Notice>}
        </>
      )}
    </Dialog>
  );
}
