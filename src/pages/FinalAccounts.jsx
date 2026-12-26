import { useState } from 'react';
import AccountEntries, { AccountOptions } from '../components/books/AccountEntries';
import ByHand from '../components/books/ByHand';
import Period from '../components/books/Period';
import { BalanceSheet, IncomeStatement, TrialBalance } from '../components/books/Statements';
import YearEnd from '../components/books/YearEnd';
import '../components/finance/finance.css';
import { useBooks } from '../lib/books';
import { dayOf } from '../lib/format';
import { Field, Tabs, Waiting } from '../ui';

const TABS = [{ id: 'trial', label: 'Trial balance' }, { id: 'income', label: 'Income and expenditure' }, { id: 'balance', label: 'Balance sheet' }, { id: 'account', label: 'One account' }, { id: 'entries', label: 'Entries by hand' }, { id: 'year', label: 'End of the year' }];
const STATEMENTS = { trial: TrialBalance, income: IncomeStatement, balance: BalanceSheet };

// Finance, Final accounts: the statements that a school has to make, all from the ledger. The
// time that is chosen stays when someone goes from one statement to the next.
export default function FinalAccounts({ school, access }) {
  const book = useBooks(school.id);
  const today = dayOf();
  const [tab, setTab] = useState('trial');
  const [period, setPeriod] = useState({ year: today.slice(0, 4), from: `${today.slice(0, 4)}-01-01`, to: today });
  const [account, setAccount] = useState('');
  const Statement = STATEMENTS[tab];
  const isThere = !!book.accounts;
  return (
    <div className="ui ui-page" data-department="finance">
      {book.load.status === 'failed' && <Waiting failed onRetry={book.load.reload}>{isThere ? 'The accounts did not load again, so what you see may be old.' : 'The accounts did not load.'}</Waiting>}
      {!isThere && book.load.status !== 'failed' && <Waiting label="Loading the accounts" rows={8} />}
      {isThere && (
        <Tabs label="Final accounts" tabs={TABS} value={tab} onChange={setTab}>
          {(Statement || tab === 'account') && (
            <div className="ui-filters">
              {tab === 'account' && <Field as="select" label="Account" value={account} onChange={(event) => setAccount(event.target.value)}><option value="">Choose</option><AccountOptions accounts={book.accounts} /></Field>}
              <Period years={book.years} period={period} isDay={tab === 'trial' || tab === 'balance'} onChange={setPeriod} />
            </div>
          )}
          {Statement && <Statement {...{ school, book, period }} onAccount={(id) => { setAccount(id); setTab('account'); }} />}
          {tab === 'account' && <AccountEntries key={`${account} ${period.from} ${period.to}`} {...{ school, book, period }} id={account} />}
          {tab === 'entries' && <ByHand book={book} mayEdit={access.can('finance.edit')} />}
          {tab === 'year' && <YearEnd book={book} isAdmin={access.can('settings')} />}
        </Tabs>
      )}
    </div>
  );
}
