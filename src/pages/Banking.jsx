import { useState } from 'react';
import { ArrowLeftRight, Landmark, Plus } from 'lucide-react';
import AccountWindow from '../components/banking/AccountWindow';
import Cashbook from '../components/banking/Cashbook';
import { KINDS } from '../components/banking/kinds';
import TransferWindow from '../components/banking/TransferWindow';
import '../components/finance/finance.css';
import { money } from '../lib/format';
import { get } from '../lib/saving';
import { supabase } from '../lib/supabase';
import { useLoad } from '../lib/useLoad';
import { Badge, Button, EmptyState, Notice, Section, Waiting } from '../ui';

const ORDER = Object.keys(KINDS);

// Finance, Banking and cash: the accounts of the school, what is in them by the books, and
// everything that came in and went out.
export default function Banking({ school, access }) {
  const mayEdit = access.can('finance.edit');
  const [accounts, setAccounts] = useState(null);
  const [chosen, setChosen] = useState(null);
  const [moved, setMoved] = useState(0);
  const [window, setWindow] = useState({ turn: 0 });
  const show = (what, account) => setWindow((was) => ({ turn: was.turn + 1, what, account, isOpen: true }));
  const load = useLoad(school.id, async () => {
    const [all, ledger] = await Promise.all([
      get(supabase.from('bank_accounts').select('id, name, kind, bank_name, branch, account_no, gl_account_id, is_default, is_active').eq('school_id', school.id).order('created_at')),
      get(supabase.rpc('get_gl_trial_balance', { p_school_id: school.id })),
    ]);
    const inBooks = new Map((ledger || []).map((row) => [row.account_id, Number(row.debits) - Number(row.credits)]));
    return all.map((one) => ({ ...one, balance: inBooks.get(one.gl_account_id) || 0 })).sort((a, b) => b.is_active - a.is_active || ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || b.is_default - a.is_default);
  }, setAccounts);

  const id = accounts?.some((one) => one.id === chosen) ? chosen : accounts?.[0]?.id;
  const common = { open: window.isOpen, school, accounts, onClose: () => setWindow((was) => ({ ...was, isOpen: false })) };
  return (
    <div className="ui ui-page" data-department="finance">
      {load.status === 'failed' && <Waiting failed onRetry={load.reload}>{accounts ? 'The accounts did not load again, so what you see may be old.' : 'The accounts did not load.'}</Waiting>}
      {!accounts && load.status !== 'failed' && <Waiting label="Loading the accounts" rows={8} />}
      {accounts && (
        <>
          <Section
            title="Accounts" description="What is in them by the books of the school. Compare it with the statement of the bank."
            actions={mayEdit && <><Button icon={Plus} onClick={() => show('account')}>Add an account</Button>{accounts.filter((one) => one.is_active).length > 1 && <Button icon={ArrowLeftRight} variant="primary" onClick={() => show('transfer')}>Move money</Button>}</>}
          >
            {!accounts.length ? <EmptyState icon={Landmark} title="There is no account yet" /> : (
              <ul className="fi-accounts">
                {accounts.map((one) => {
                  const { icon: Icon, name } = KINDS[one.kind];
                  return (
                    <li key={one.id} className={one.is_active ? undefined : 'fi-stopped'}>
                      <span className="fi-account-name"><Icon size={20} aria-hidden="true" /><strong>{one.name}</strong></span>
                      <span className="ui-small">{[name, one.bank_name, one.branch, one.account_no].filter(Boolean).join(', ')}</span>
                      <span className="fi-amount"><strong>KES {money(one.balance)}</strong></span>
                      {!one.is_active ? <Badge>Not used</Badge> : one.is_default && <span className="ui-small">{KINDS[one.kind].fees}</span>}
                      <span className="fi-account-foot">
                        <button type="button" className="ui-link" aria-current={one.id === id || undefined} onClick={() => setChosen(one.id)}>{one.id === id ? 'Its cashbook is below' : 'Show the cashbook'}</button>
                        {mayEdit && <Button small variant="quiet" aria-label={`Change ${one.name}`} onClick={() => show('account', one)}>Change</Button>}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
            {accounts.some((one) => one.balance < -0.005) && <Notice tone="warn">An account has less than nothing by the books. Most often money that came in is not recorded yet, or was recorded on another account.</Notice>}
          </Section>
          {id && <Cashbook {...{ school, accounts, id }} turn={moved} onAccount={setChosen} />}
        </>
      )}
      {window.what === 'account' && <AccountWindow {...common} key={window.turn} account={window.account} onSaved={load.reload} />}
      {window.what === 'transfer' && <TransferWindow {...common} key={window.turn} from={id} onSaved={async (from) => { setChosen(from); setMoved((n) => n + 1); await load.reload(); }} />}
    </div>
  );
}
