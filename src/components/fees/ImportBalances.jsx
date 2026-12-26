import { useRef, useState } from 'react';
import { FileSpreadsheet, FileUp } from 'lucide-react';
import { matchBalances, readSheets } from '../../lib/balanceImport';
import { saveExcel } from '../../lib/excel';
import { count, inWords, kes, money, nameOf } from '../../lib/format';
import { sum } from '../../modules/finance/amounts';
import { Button, Dialog, Field, Notice, Table } from '../../ui';

// The window that reads opening balances from an Excel or CSV file. It only fills them in on
// the page: nothing is saved before Save is pressed there.
//   learners  everyone in the school: a file may have more classes than the page shows
//   listed    who is on the page now, for the empty list
export default function ImportBalances({ open, learners, listed, where, onUse, onClose }) {
  const chooser = useRef(null);
  const [file, setFile] = useState(null); // { name, sheets }
  const [pick, setPick] = useState({}); // sheet, number, balance: which of them is used
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  const openSheet = (sheets, at) => setPick({ sheet: at, number: sheets[at].number, balance: sheets[at].balance });
  const choose = async (chosen) => {
    if (!chosen) return;
    setBusy(true);
    setProblem('');
    setFile(null);
    try {
      const sheets = await readSheets(chosen);
      if (sheets.length) { setFile({ name: chosen.name, sheets }); openSheet(sheets, 0); } else setProblem(`There is nothing in ${chosen.name}.`);
    } catch (error) {
      console.error('The file could not be read:', error);
      setProblem('This file could not be read. Save it as an Excel file (.xlsx) and choose it again.');
    }
    setBusy(false);
  };
  const emptyList = async () => {
    setProblem('');
    try {
      await saveExcel({ name: `Opening balances ${where}`, sheet: 'Balances', headings: ['Adm No', 'Learner', 'Balance'], rows: listed.map((one) => [one.adm_no, nameOf(one), '']) });
    } catch (error) {
      console.error('The empty list was not made:', error);
      setProblem('The file was not made. Check your internet connection, then try again.');
    }
  };

  const sheet = file?.sheets[pick.sheet];
  const isRead = sheet && pick.number >= 0 && pick.balance >= 0;
  const { found, unknown, twice, unclear } = isRead ? matchBalances(sheet, pick, learners) : { found: [], unknown: [], twice: [], unclear: [] };
  const column = (key, label) => (
    <Field as="select" label={label} value={pick[key]} onChange={(event) => setPick({ ...pick, [key]: Number(event.target.value) })}>
      <option value={-1}>Choose the column</option>
      {sheet.headings.map((name, i) => <option key={i} value={i}>{name}</option>)}
    </Field>
  );
  const left = [
    unknown.length && `${count(unknown.length, 'number is', 'numbers are')} not on the register: ${inWords(unknown, 5)}`,
    twice.length && `${count(twice.length, 'learner is', 'learners are')} in the file more than once: ${inWords(twice, 5)}`,
    unclear.length && `${count(unclear.length, 'row has', 'rows have')} no amount that can be read: ${inWords(unclear, 5)}`,
  ].filter(Boolean);
  const owing = found.filter((one) => one.amount > 0);
  const ahead = found.filter((one) => one.amount < 0);

  return (
    <Dialog
      open={open} className="ui-dialog-wide" title="Import opening balances" onClose={onClose}
      footer={<><Button variant="primary" disabled={!found.length} onClick={() => { onUse(found); onClose(); }}>{found.length ? `Fill in ${count(found.length, 'balance')}` : 'Fill in'}</Button><Button onClick={onClose}>Cancel</Button></>}
    >
      {problem && <Notice tone="bad">{problem}</Notice>}
      <p>Any list with an admission number and an amount in each row will do, for one class or the whole school. An amount with a minus or in brackets was paid ahead.</p>
      <div className="ui-actions">
        <Button icon={FileUp} variant={file ? 'secondary' : 'primary'} busy={busy} onClick={() => chooser.current.click()}>{file ? 'Choose another file' : 'Choose the file'}</Button>
        {!file && listed.length > 0 && <Button icon={FileSpreadsheet} onClick={emptyList}>Get an empty list of {where}</Button>}
      </div>
      <input ref={chooser} type="file" accept=".xlsx,.xls,.csv" hidden onChange={(event) => { choose(event.target.files[0]); event.target.value = ''; }} />
      {sheet && (
        <>
          <p><strong>{file.name}</strong> has {count(sheet.rows.length, 'row')}{file.sheets.length > 1 && ` on the sheet ${sheet.name}`}.</p>
          <div className="ui-form">
            {file.sheets.length > 1 && <Field as="select" label="Sheet" value={pick.sheet} onChange={(event) => openSheet(file.sheets, Number(event.target.value))}>{file.sheets.map((one, i) => <option key={one.name} value={i}>{one.name}</option>)}</Field>}
            {column('number', 'Admission numbers are in')}
            {column('balance', 'Balances are in')}
          </div>
          {left.length > 0 && <Notice tone="warn">Left out: {left.join('. ')}.</Notice>}
          {isRead && !found.length && <Notice tone="bad">None of these rows can be used. Look whether the two columns are the right ones.</Notice>}
          {found.length > 0 && (
            <>
              <p>{owing.length > 0 && `${count(owing.length, 'learner owes', 'learners owe')} ${kes(sum(owing, (one) => one.amount))}. `}{ahead.length > 0 && `${count(ahead.length, 'learner has', 'learners have')} paid ${kes(-sum(ahead, (one) => one.amount))} ahead. `}Nothing is saved yet: look at them on the page, then press Save there.</p>
              <Table label="Read from the file" most={12} rows={found} rowKey={(one) => one.learner.id} columns={[
                { key: 'name', label: 'Learner', render: ({ learner }) => <>{nameOf(learner)}<span className="ui-small">{learner.adm_no}</span></> },
                { key: 'amount', label: 'Balance', align: 'right', render: ({ amount }) => (amount < 0 ? `${money(-amount)} ahead` : money(amount)) },
              ]} />
            </>
          )}
        </>
      )}
    </Dialog>
  );
}
