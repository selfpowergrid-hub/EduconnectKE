import { useState } from 'react';
import { closingsQuery, netOf, resultOf, totalsQuery } from '../../lib/books';
import { sendOnce } from '../../lib/feeWork';
import { count, dayOf, kes, longDate } from '../../lib/format';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { answer, useLoad } from '../../lib/useLoad';
import { useWindow } from '../../lib/useWindow';
import { sum } from '../../modules/finance/amounts';
import { Badge, Button, Dialog, Field, Notice, Section, Table, useAsk, useToast, Waiting } from '../../ui';

const endOf = (year) => `${year}-12-31`;
const inWords = (left) => (left < -0.005 ? `${kes(-left)} short` : `${kes(left)} left over`);

// Whether a year is closed now: for when the answer got lost.
async function isClosed(schoolId, year) {
  const all = await get(closingsQuery(schoolId));
  return all.some((one) => one.source_type === 'year_close' && one.entry_date === endOf(year) && !all.some((other) => other.source_id === one.id));
}

// Final accounts, End of the year: close a year, open it again, and lock the books.
export default function YearEnd({ book, isAdmin }) {
  const say = useToast();
  const ask = useAsk();
  const [window, setWindow] = useState({ turn: 0 });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const show = (what, year) => { setProblem(''); setWindow((was) => ({ turn: was.turn + 1, what, year, isOpen: true })); };
  const common = { open: window.isOpen, book, onClose: () => setWindow((was) => ({ ...was, isOpen: false })) };
  const closingOf = (year) => book.closed.find((one) => one.entry_date === endOf(year));
  const last = Number(book.closed[0]?.entry_date.slice(0, 4)) || 0;
  const next = Math.min(...book.years.filter((year) => year > last)); // the oldest that is open

  const openAgain = async (year) => {
    setProblem('');
    if (!await ask({ title: `Open ${year} again?`, action: `Open ${year} again`, danger: true, body: `What was left over goes back out of the Accumulated Fund, and things of ${year} can be recorded and changed again. Do this only for a correction, and close the year again after it.` })) return;
    setBusy(true);
    try {
      await sendOnce({ send: () => get(supabase.rpc('reopen_fiscal_year', { p_school_id: book.schoolId, p_year: year })), find: async () => !await isClosed(book.schoolId, year) });
      say(`${year} is open again.`);
    } catch (error) {
      setProblem(error.isOpen ? `The connection dropped. Look below whether ${year} is open again.` : saveProblem(error));
    }
    await book.refresh();
    setBusy(false);
  };

  const rows = book.years.map((year) => {
    const closing = closingOf(year);
    return { id: year, closing, left: closing && sum(closing.gl_journal_lines.filter((line) => ['income', 'expense'].includes(book.account(line.account_id)?.type)), (line) => Number(line.debit) - Number(line.credit)) };
  });
  return (
    <>
      {problem && <Notice tone="bad">{problem}</Notice>}
      <Section title="Years" description="When everything of a year is in the books, close it. What was left over goes to the Accumulated Fund, and nothing of that year can change any more.">
        <Table label="Years" rows={rows} columns={[
          { key: 'year', label: 'Year', render: ({ id, closing }) => <>{id}{closing && <span className="ui-small">Closed on {longDate(closing.created_at)}<span className="ui-wide-only"> by {book.nameOfUser(closing.posted_by)}</span></span>}</> },
          { key: 'left', label: 'Result', isWide: true, render: ({ closing, left }) => (closing ? inWords(left) : '–') },
          { key: 'state', label: 'State', render: ({ id, closing }) => (closing ? <Badge tone="good">Closed</Badge> : id < last ? <Badge>In the year after it</Badge> : id === book.thisYear ? <Badge>Not over</Badge> : <Badge tone="warn">Open</Badge>) },
          ...(isAdmin ? [{ key: 'do', label: <span className="sr-only">Do</span>, align: 'right', render: ({ id, closing }) => (
            closing && id === last ? <Button small variant="quiet" busy={busy} onClick={() => openAgain(id)}>Open again</Button> : id === next && id < book.thisYear && <Button small variant="primary" disabled={busy} onClick={() => show('close', id)}>Close {id}</Button>
          ) }] : []),
        ]} />
        {!isAdmin && <p>Only an administrator can close a year or lock the books.</p>}
      </Section>
      <Section
        title="Lock the books" description="Nothing can be recorded or changed on a day that is locked: no payment, bill, salary or entry. Use it when a term is checked and done."
        actions={isAdmin && <Button onClick={() => show('lock')}>{book.lockedTo ? 'Change the lock' : 'Lock the books'}</Button>}
      >
        <p>{book.lockedTo ? <>The books are locked up to and with <strong>{longDate(book.lockedTo)}</strong>.</> : 'The books are not locked.'}</p>
      </Section>
      {window.what === 'close' && <CloseWindow key={window.turn} {...common} year={window.year} />}
      {window.what === 'lock' && <LockWindow key={window.turn} {...common} />}
    </>
  );
}

function CloseWindow({ open, book, year, onClose }) {
  const say = useToast();
  const [data, setData] = useState(null);
  const { wrong, busy, isOpen, close, save } = useWindow({ open, onClose, start: {} });
  const { schoolId } = book;
  const load = useLoad(String(year), async () => {
    const [rows, bills, payrolls] = await Promise.all([
      get(totalsQuery(schoolId, null, endOf(year))),
      get(supabase.from('supplier_invoices').select('id').eq('school_id', schoolId).eq('status', 'draft').lte('bill_date', endOf(year))),
      answer(supabase.from('payroll_runs').select('id, month').eq('school_id', schoolId).eq('year', year).eq('status', 'draft')), // null: this person may not see payroll
    ]);
    // Years that are closed are at nothing, so this is what the year itself brought.
    return { rows: rows || [], result: resultOf(rows || []), bills: bills.length, payrolls: payrolls?.length || 0 };
  }, setData);
  const isReady = load.status === 'ready';
  const isEven = isReady && Math.abs(sum(data.rows, netOf)) < 0.01;
  const submit = () => save({
    send: () => get(supabase.rpc('close_fiscal_year', { p_school_id: schoolId, p_year: year })),
    find: () => isClosed(schoolId, year),
    done: async () => { await book.refresh(); say(`${year} is closed.`); onClose(); },
  });
  return (
    <Dialog open={open} title={`Close ${year}?`} onClose={close} onSubmit={submit} footer={<><Button type="submit" variant="primary" disabled={!isEven} busy={busy}>{isOpen ? 'Try again' : `Close ${year}`}</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}>
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      {!isReady ? <Waiting label="Looking at the year" rows={4} failed={load.status === 'failed'} onRetry={load.reload} /> : (
        <>
          <p>The school earned <strong>{kes(data.result.earned)}</strong> and spent <strong>{kes(data.result.spent)}</strong>. {data.result.left < -0.005 ? <><strong>{kes(-data.result.left)}</strong> is taken from</> : <><strong>{kes(data.result.left)}</strong> goes to</>} the Accumulated Fund.</p>
          <p>From then on nothing dated {longDate(endOf(year))} or before can be recorded or changed. The statements of {year} stay as they are now, and you can always print them.</p>
          {!isEven && <Notice tone="bad">The books do not balance, so they cannot be closed. Ask for help first.</Notice>}
          {data.bills > 0 && <Notice tone="warn">{count(data.bills, 'bill')} of {year} or before {data.bills === 1 ? 'is' : 'are'} still a draft, and not in these figures. Look at {data.bills === 1 ? 'it' : 'them'} first, in Suppliers and bills.</Notice>}
          {data.payrolls > 0 && <Notice tone="warn">The payroll of {count(data.payrolls, 'month')} of {year} is not approved yet, so those salaries are not in these figures.</Notice>}
        </>
      )}
    </Dialog>
  );
}

function LockWindow({ open, book, onClose }) {
  const say = useToast();
  const closedTo = book.closed[0]?.entry_date;
  const { form, box, wrong, busy, close, save } = useWindow({ open, onClose, start: { day: book.lockedTo || '' } });
  const send = (day) => save({
    found: day === null ? {} : !day ? { day: 'Choose the day.' } : day > dayOf() ? { day: 'This day is still to come.' } : closedTo && day < closedTo ? { day: `${closedTo.slice(0, 4)} is closed, so it stays locked up to ${longDate(closedTo)}.` } : {},
    send: () => get(supabase.rpc('set_fiscal_lock', { p_school_id: book.schoolId, p_locked_through: day })),
    done: async () => { await book.refresh(); say(day ? `The books are locked up to ${longDate(day)}.` : 'The books are not locked any more.'); onClose(); },
  });
  return (
    <Dialog
      open={open} title="Lock the books" onClose={close} onSubmit={() => send(form.day)}
      footer={<><Button type="submit" variant="primary" busy={busy}>Lock</Button>{book.lockedTo && !closedTo && <Button disabled={busy} onClick={() => send(null)}>Take the lock away</Button>}<Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <p>Up to and with this day, nobody can record or change anything. An administrator can move it later.</p>
      <Field label="Locked up to" type="date" {...box('day')} />
    </Dialog>
  );
}
