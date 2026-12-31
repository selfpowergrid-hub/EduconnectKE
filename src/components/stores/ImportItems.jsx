import { useMemo, useRef, useState } from 'react';
import { FileSpreadsheet, FileUp } from 'lucide-react';
import { count, dayAfter, dayOf, inWords, kes } from '../../lib/format';
import { checkItems, importRow, readItems, saveItemList } from '../../lib/itemImport';
import { get, saveProblem } from '../../lib/saving';
import { amountInWords } from '../../lib/stores';
import { supabase } from '../../lib/supabase';
import { Button, Dialog, Field, Notice, Section, Table } from '../../ui';

const AT_ONCE = 200; // the database takes 500 in one go

// The window that brings in the items, and what there is of them, from an Excel or CSV file. First it
// shows what it makes of every row; nothing is saved before Save is pressed.
export default function ImportItems({ store, school, onClose, onSaved }) {
  const chooser = useRef(null);
  const ids = useRef(new Map()); // the id that each new item gets: the same when it is sent again
  const [file, setFile] = useState(null); // { rows (as checked), columns, unused, name }
  const [day, setDay] = useState(dayOf());
  const [busy, setBusy] = useState(''); // 'reading', 'saving' or 'list'
  const [problem, setProblem] = useState('');
  const [done, setDone] = useState(null); // how many were saved
  const rows = useMemo(() => file?.rows || [], [file]);
  const bad = rows.filter((row) => row.wrong.length);
  const good = rows.filter((row) => !row.wrong.length && !row.isSame);
  const kept = rows.filter((row) => row.isSame && row.isKept && !row.wrong.length);
  const same = rows.length - bad.length - good.length - kept.length;
  const counted = good.filter((row) => row.start).length;
  const isRightDay = !counted || (day && day <= dayOf() && day >= dayAfter(dayOf(), -365));

  const list = async () => {
    setBusy('list');
    setProblem('');
    try {
      await saveItemList({ schoolName: school.schoolName, ...store });
    } catch (error) {
      console.error('The list was not made:', error);
      setProblem('The file was not made. Check your internet connection, then try again.');
    }
    setBusy('');
  };
  const newId = (name) => { if (!ids.current.has(name)) ids.current.set(name, crypto.randomUUID()); return ids.current.get(name); };
  const choose = async (chosen) => {
    if (!chosen) return;
    setBusy('reading');
    setProblem('');
    setFile(null);
    setDone(null);
    try {
      const found = await readItems(chosen);
      if (found.missing.length) setProblem(`There is no column with the names of the items in ${chosen.name}. Give it the heading Item, or start from the list of the app.`);
      else if (!found.rows.length) setProblem(`There are no items in ${chosen.name}.`);
      else setFile({ ...found, rows: checkItems(found.rows, { items: store.items, newId }), name: chosen.name });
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
        await get(supabase.rpc('save_store_items', { p_school_id: school.id, p_rows: part.map((row) => importRow(row, day)) }));
        saved += part.length;
      }
      await onSaved();
      setDone(saved);
    } catch (error) {
      setProblem(`${saved ? `The first ${count(saved, 'item')} are saved, the others not. ` : ''}${saveProblem(error)}`);
      if (saved) await onSaved();
    }
    setBusy('');
  };

  const shown = (some) => (
    <Table
      label="Rows of the file" rows={some} rowKey={(row) => row.line} most={12}
      columns={[
        { key: 'name', label: 'Item', render: (row) => <>{row.name}<span className="ui-small">Row {row.line}, {row.form.kind}{row.form.place && `, ${row.form.place}`}</span></> },
        { key: 'what', label: some === bad ? 'What is wrong' : 'In store', render: (row) => (some === bad ? <span className="ui-warn">{row.wrong.join('. ')}</span> : (
          <>{row.start && <>{amountInWords(row.item, row.start.quantity)}{row.start.cost !== null && <span className="ui-small">{kes(row.start.cost)}</span>}</>}{row.warn.length > 0 && <span className="ui-small ui-warn">{row.warn.join('. ')}</span>}</>
        )) },
      ]}
    />
  );
  return (
    <Dialog
      open className="ui-dialog-wide" title="Items from Excel" onClose={() => { if (busy !== 'saving') onClose(); }}
      footer={done !== null ? <Button variant="primary" onClick={onClose}>Close</Button> : (
        <>
          <Button variant="primary" busy={busy === 'saving'} disabled={!good.length || !isRightDay} onClick={save}>{good.length ? `Save ${count(good.length, 'item')}` : 'Save'}</Button>
          <Button disabled={busy === 'saving'} onClick={onClose}>Cancel</Button>
        </>
      )}
    >
      {problem && <Notice tone="bad">{problem}</Notice>}
      {done !== null ? <Notice tone="good">{count(done, 'item is', 'items are')} saved.</Notice> : (
        <>
          <Section level={3} title="The file" description="Easiest is the list of the app, with a sheet that says what to type in each column. Your own list will do too, when it has the name of an item in each row.">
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
          {good.length > 0 && (
            <Section level={3} title={`${count(good.length, 'item')} to save`} description={[`${good.filter((row) => row.isNew).length} new, and ${counted} with a count.`, same > 0 && `${count(same, 'is as it was', 'are as they were')}.`].filter(Boolean).join(' ')}>
              {counted > 0 && <div className="ui-form"><Field label="Counted on" type="date" min={dayAfter(dayOf(), -365)} max={dayOf()} value={day} error={isRightDay ? undefined : 'Today, or an earlier day.'} onChange={(event) => setDay(event.target.value)} /></div>}
              {shown(good)}
            </Section>
          )}
          {kept.length > 0 && <Section level={3} title={count(kept.length, 'item keeps its count', 'items keep their count')} description="They are counted already, and the file says something else. If the first count was wrong, correct it on the page of the item.">{shown(kept)}</Section>}
          {file && !good.length && !bad.length && !kept.length && <Notice>Everything in this file is known already.</Notice>}
        </>
      )}
    </Dialog>
  );
}
