import { useState } from 'react';
import { PencilLine, Plus } from 'lucide-react';
import { entriesByHand } from '../../lib/books';
import { count, longDate, money } from '../../lib/format';
import { useLoad } from '../../lib/useLoad';
import { sum } from '../../modules/finance/amounts';
import { Button, Table, Waiting } from '../../ui';
import Listing from '../common/Listing';
import Paper, { Facts } from '../common/Paper';
import EntryWindow from './EntryWindow';

const amountOf = (entry) => sum(entry.gl_journal_lines, (line) => Number(line.debit));

// What was put in the books by hand, and the window to do that. An entry stays for ever: a
// mistake is taken back with another one.
export default function ByHand({ book, mayEdit }) {
  const [entries, setEntries] = useState(null);
  const [window, setWindow] = useState({ turn: 0 });
  const show = (what, entry) => setWindow((was) => ({ turn: was.turn + 1, what, entry, isOpen: true }));
  const close = () => setWindow((was) => ({ ...was, isOpen: false }));
  const load = useLoad(book.schoolId, () => entriesByHand(book.schoolId), (rows) => setEntries(rows.sort((a, b) => (a.entry_date === b.entry_date ? (a.created_at < b.created_at ? 1 : -1) : a.entry_date < b.entry_date ? 1 : -1))));
  const { entry } = window;
  const nameOf = (id) => book.account(id)?.name || 'An account';
  return (
    <>
      {load.status === 'failed' && <Waiting failed onRetry={load.reload}>{entries ? 'The entries did not load again, so what you see may be old.' : 'The entries did not load.'}</Waiting>}
      {!entries && load.status !== 'failed' && <Waiting label="Loading the entries" rows={8} />}
      {entries && (
        <Listing
          title="Entries by hand" rows={entries} placeholder="What it is for, a number or an account" describe={(rows) => `${count(rows.length, 'entry', 'entries')}${book.lockedTo ? `. The books are locked up to ${longDate(book.lockedTo)}` : ''}.`}
          textOf={(row) => [row.journal_no, row.memo, money(amountOf(row)), ...row.gl_journal_lines.flatMap((line) => [nameOf(line.account_id), line.narration])].join(' ')}
          actions={mayEdit && <Button icon={Plus} variant="primary" onClick={() => show('new')}>Add an entry</Button>}
          empty={{ icon: PencilLine, title: 'Nothing was put in by hand', text: 'Most schools need this only for corrections, and for what they had before they began with the app.' }}
          columns={[
            { key: 'what', label: 'What', render: (row) => <><button type="button" className="ui-link" onClick={() => show('entry', row)}>{row.memo || row.journal_no}</button><span className="ui-small">{longDate(row.entry_date)}, {row.journal_no}</span></> },
            { key: 'lines', label: 'Accounts', isWide: true, render: (row) => [...new Set(row.gl_journal_lines.map((line) => nameOf(line.account_id)))].join(', ') },
            { key: 'amount', label: 'Amount', align: 'right', render: (row) => <strong>{money(amountOf(row))}</strong> },
          ]}
        />
      )}
      {window.what === 'entry' && (
        <Paper key={window.turn} open={window.isOpen} title={entry.journal_no} className="ui-dialog-wide" onClose={close} actions={mayEdit && <Button onClick={() => show('back', entry)}>Take it back</Button>}>
          <Facts facts={[['What it is for', entry.memo], ['Day', longDate(entry.entry_date)], ['Put in by', book.nameOfUser(entry.posted_by).replace(/^t/, 'T')]]} />
          <Table label="Lines" rows={entry.gl_journal_lines} columns={[
            { key: 'account', label: 'Account', render: (line) => <>{nameOf(line.account_id)}{line.narration && <span className="ui-small">{line.narration}</span>}</> },
            { key: 'debit', label: 'Debit', align: 'right', render: (line) => Number(line.debit) > 0 && money(line.debit) },
            { key: 'credit', label: 'Credit', align: 'right', render: (line) => Number(line.credit) > 0 && money(line.credit) },
          ]} />
        </Paper>
      )}
      {(window.what === 'new' || window.what === 'back') && <EntryWindow key={window.turn} open={window.isOpen} book={book} back={window.what === 'back' ? entry : null} onClose={close} onSaved={() => Promise.all([load.reload(), book.refresh()])} />}
    </>
  );
}
