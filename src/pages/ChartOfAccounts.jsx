import { useState } from 'react';
import { Plus } from 'lucide-react';
import { count, kes } from '../lib/format';
import { get, saveProblem } from '../lib/saving';
import { supabase } from '../lib/supabase';
import { answer, answers, useLoad } from '../lib/useLoad';
import { sum } from '../modules/finance/amounts';
import { Badge, Button, Choice, Dialog, Field, Notice, Section, Table, useAsk, useToast, Waiting } from '../ui';

const TYPES = { asset: ['Assets', 'What the school has'], liability: ['Liabilities', 'What the school owes'], equity: ['Equity', 'What is the school’s own'], income: ['Income', 'What comes in'], expense: ['Expenses', 'What is spent'] };

// The accounts of the general ledger, in a tab of Finance settings. The ones that the app
// posts to by itself can get another name, and no more: the database sees to that too.
export default function ChartOfAccounts({ school }) {
  const [accounts, setAccounts] = useState([]);
  const [books, setBooks] = useState(null); // the debits and credits of every account, or null: not known
  const [window, setWindow] = useState({ turn: 0 });
  const load = useLoad(school.id, () => answers({
    accounts: supabase.from('gl_accounts').select('id, code, name, type, subtype, is_system, is_active').eq('school_id', school.id).order('code'),
    books: supabase.rpc('get_gl_trial_balance', { p_school_id: school.id }),
  }), (got) => { setAccounts(got.accounts || []); setBooks(Array.isArray(got.books) ? got.books : null); });
  const show = (account) => setWindow((was) => ({ turn: was.turn + 1, account, isOpen: true }));
  const change = (next) => setAccounts((was) => next(was).sort((a, b) => a.code.localeCompare(b.code, 'en', { numeric: true })));
  if (load.status !== 'ready') return <Waiting label="Loading the accounts" rows={8} failed={load.status === 'failed'} onRetry={load.reload}>The accounts did not load.</Waiting>;

  const [debits, credits] = ['debits', 'credits'].map((side) => sum(books || [], (one) => Number(one[side])));
  const isEven = Math.abs(debits - credits) < 0.005;
  return (
    <div className="ui-page">
      <Section title={count(accounts.length, 'account')} description="Every fee, bill, salary and voucher is posted to them. The final accounts are made from them." actions={<Button icon={Plus} onClick={() => show(null)}>Add an account</Button>}>
        {books && books.length > 0 && <p>{isEven ? <Badge tone="good">The books balance</Badge> : <Badge tone="bad">The books do not balance</Badge>} {isEven ? `${kes(debits)} on each side.` : `${kes(debits)} on the debit side and ${kes(credits)} on the credit side. Ask for help before you close the year.`}</p>}
      </Section>
      {Object.entries(TYPES).map(([type, [title, about]]) => {
        const rows = accounts.filter((one) => one.type === type);
        return rows.length > 0 && (
          <Section key={type} title={title} description={about}>
            <Table label={title} rows={rows} columns={[
              { key: 'name', label: 'Account', render: (one) => <><button type="button" className="ui-link" onClick={() => show(one)}>{one.name}</button>{!one.is_active && <> <Badge>Not in use</Badge></>}</> },
              { key: 'code', label: 'Code', align: 'right', width: '96px' },
            ]} />
          </Section>
        );
      })}
      {window.turn > 0 && <AccountWindow key={window.turn} open={!!window.isOpen} school={school} account={window.account} change={change} onClose={() => setWindow((was) => ({ ...was, isOpen: false }))} />}
    </div>
  );
}

function AccountWindow({ open, school, account, change, onClose }) {
  const say = useToast();
  const ask = useAsk();
  const [id] = useState(() => account?.id || crypto.randomUUID()); // saving twice then makes one
  const [form, setForm] = useState({ code: account?.code || '', name: account?.name || '', type: account?.type || 'expense', is_active: account?.is_active ?? true });
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState('');
  const set = (values) => { setForm((was) => ({ ...was, ...values })); setProblem(''); };
  const code = form.code.trim();
  const name = form.name.trim();

  const save = async () => {
    setTried(true);
    if (!code || !name) return;
    setBusy('save');
    try {
      const saved = await get((account
        ? supabase.from('gl_accounts').update({ code, name, is_active: form.is_active }).eq('id', id)
        : supabase.from('gl_accounts').upsert({ id, school_id: school.id, code, name, type: form.type, is_system: false, is_active: true }, { onConflict: 'id' })
      ).select('id, code, name, type, subtype, is_system, is_active').single());
      change((was) => [...was.filter((one) => one.id !== id), saved]);
      say(`${name} is saved.`);
      onClose();
    } catch (error) {
      setProblem(saveProblem(error, { same: `There is an account with the code ${code} already.` }));
      setBusy('');
    }
  };
  const remove = async () => {
    if (!await ask({ title: `Delete ${account.name}?`, action: 'Delete it', danger: true, body: 'That is only possible while nothing is posted to it. Otherwise take it out of use.' })) return;
    setBusy('remove');
    setProblem('');
    try {
      await get(supabase.from('gl_accounts').delete().eq('id', id));
      change((was) => was.filter((one) => one.id !== id));
      say(`${account.name} is deleted.`);
      onClose();
    } catch (error) {
      setProblem(error.code === '23503' || /ledger entries/.test(error.message) ? 'Something is posted to this account already, so it has to stay. You can take it out of use.' : saveProblem(error));
      setBusy('');
    }
  };

  return (
    <Dialog
      open={open} title={account ? account.name : 'Add an account'} onClose={() => { if (!busy) onClose(); }} onSubmit={save}
      footer={(
        <>
          <Button type="submit" variant="primary" busy={busy === 'save'} disabled={!!busy}>Save</Button>
          <Button disabled={!!busy} onClick={onClose}>Cancel</Button>
          {account && !account.is_system && <Button variant="quiet" busy={busy === 'remove'} disabled={!!busy} onClick={remove}>Delete it</Button>}
        </>
      )}
    >
      {problem && <Notice tone="bad">{problem}</Notice>}
      <Field label="Name" placeholder="Such as Examination expenses" autoComplete="off" error={tried && !name ? 'Type a name' : undefined} value={form.name} onChange={(event) => set({ name: event.target.value })} />
      <Field label="Code" placeholder="Such as 5950" autoComplete="off" error={tried && !code ? 'Type a code' : undefined} value={form.code} onChange={(event) => set({ code: event.target.value })} />
      {!account && (
        <Field as="select" label="Kind" value={form.type} onChange={(event) => set({ type: event.target.value })}>
          {Object.entries(TYPES).map(([type, [title, about]]) => <option key={type} value={type}>{title}: {about.toLowerCase()}</option>)}
        </Field>
      )}
      {account && <div className="ui-choices"><Choice type="checkbox" label="In use" note="Accounts that are not in use cannot be chosen for new entries." checked={form.is_active} onChange={(event) => set({ is_active: event.target.checked })} /></div>}
      {account?.is_system && <p className="ui-lead">The app posts to this account by itself, so it cannot be deleted.</p>}
    </Dialog>
  );
}
