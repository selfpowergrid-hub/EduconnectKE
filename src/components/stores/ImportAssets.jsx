import { useMemo, useRef, useState } from 'react';
import { FileSpreadsheet, FileUp } from 'lucide-react';
import { assetsInWords, stateInWords } from '../../lib/assets';
import { checkAssets, importAsset, readAssets, saveAssetList } from '../../lib/assetImport';
import { count, dayOf, inWords, kes } from '../../lib/format';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { Button, Dialog, Notice, Section, Table } from '../../ui';

const AT_ONCE = 200; // the database takes 500 in one go

// The window that brings in the asset register from an Excel or CSV file. First it shows what it makes of every row;
// nothing is saved before Save is pressed.
export default function ImportAssets({ register, school, onClose, onSaved }) {
  const chooser = useRef(null);
  const ids = useRef(new Map()); // the id that each new thing gets: the same when it is sent again
  const [file, setFile] = useState(null); // { rows (as checked), columns, unused, name }
  const [busy, setBusy] = useState(''); // 'reading', 'saving' or 'list'
  const [problem, setProblem] = useState('');
  const [done, setDone] = useState(null); // how many were saved
  const rows = useMemo(() => file?.rows || [], [file]);
  const bad = rows.filter((row) => row.wrong.length);
  const good = rows.filter((row) => !row.wrong.length && !row.isSame);
  const fresh = good.filter((row) => row.isNew);
  const same = rows.length - bad.length - good.length;
  const nameless = fresh.filter((row) => !row.asset_no).length;

  const list = async () => {
    setBusy('list');
    setProblem('');
    try {
      await saveAssetList({ schoolName: school.schoolName, ...register });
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
    ids.current = new Map(); // another file has other rows
    try {
      const found = await readAssets(chosen);
      const newId = (key) => { if (!ids.current.has(key)) ids.current.set(key, crypto.randomUUID()); return ids.current.get(key); };
      if (found.missing.length) setProblem(`There is no column in ${chosen.name} that says what each thing is. Give it the heading Name, or start from the list of the app.`);
      else if (!found.rows.length) setProblem(`There is nothing in ${chosen.name}.`);
      else setFile({ ...found, rows: checkAssets(found.rows, { assets: register.assets, today: dayOf(), newId }), name: chosen.name });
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
        await get(supabase.rpc('save_store_assets', { p_school_id: school.id, p_rows: part.map(importAsset) }));
        saved += part.length;
      }
      await onSaved();
      setDone(saved);
    } catch (error) {
      setProblem(`${saved ? `The first ${count(saved, 'row')} are saved, the others not. ` : ''}${saveProblem(error)}`);
      if (saved) await onSaved();
    }
    setBusy('');
  };

  const stateOf = ({ row, was }) => stateInWords({ quantity: was?.quantity ?? row.quantity, condition: row.condition ?? was?.condition, broken: row.broken ?? was?.broken ?? 0, missing: was?.missing });
  const shown = (some) => (
    <Table
      label="Rows of the file" rows={some} rowKey={(row) => row.line} most={12}
      columns={[
        { key: 'name', label: 'What', render: (row) => <>{row.name}<span className="ui-small">Row {row.line}, {[row.asset_no || 'gets a number', row.row.room || row.was?.room].filter(Boolean).join(', ')}</span></> },
        { key: 'what', label: some === bad ? 'What is wrong' : 'How it is', render: (row) => (some === bad ? <span className="ui-warn">{row.wrong.join('. ')}</span> : (
          <>{(row.was?.quantity ?? row.row.quantity) > 1 && `${row.was?.quantity ?? row.row.quantity}: `}{stateOf(row)}{(row.row.price ?? null) !== null && <span className="ui-small">{kes(row.row.price)} each</span>}{row.warn.length > 0 && <span className="ui-small ui-warn">{row.warn.join('. ')}</span>}</>
        )) },
      ]}
    />
  );
  return (
    <Dialog
      open className="ui-dialog-wide" title="Register from Excel" onClose={() => { if (busy !== 'saving') onClose(); }}
      footer={done !== null ? <Button variant="primary" onClick={onClose}>Close</Button> : (
        <>
          <Button variant="primary" busy={busy === 'saving'} disabled={!good.length} onClick={save}>{good.length ? `Save ${count(good.length, 'row')}` : 'Save'}</Button>
          <Button disabled={busy === 'saving'} onClick={onClose}>Cancel</Button>
        </>
      )}
    >
      {problem && <Notice tone="bad">{problem}</Notice>}
      {done !== null ? <Notice tone="good">{count(done, 'row is', 'rows are')} saved.</Notice> : (
        <>
          <Section level={3} title="The file" description="Easiest is the list of the app, with a sheet that says what to type in each column. Your own list will do too, when each row says what the thing is.">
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
            <Section level={3} title={`${count(good.length, 'row')} to save`} description={[fresh.length ? `New: ${assetsInWords(fresh.map(({ row }) => ({ price: null, broken: 0, missing: 0, ...row })))}.` : 'Nothing new.', good.length > fresh.length && `${count(good.length - fresh.length, 'row changes', 'rows change')}.`, same > 0 && `${count(same, 'is as it was', 'are as they were')}.`].filter(Boolean).join(' ')}>
              {nameless > 0 && <Notice>{count(nameless, 'row has', 'rows have')} no number, so {nameless === 1 ? 'it is' : 'they are'} always something new. Do not bring in the same file twice.</Notice>}
              {shown(good)}
            </Section>
          )}
          {file && !good.length && !bad.length && <Notice>Everything in this file is known already.</Notice>}
        </>
      )}
    </Dialog>
  );
}
