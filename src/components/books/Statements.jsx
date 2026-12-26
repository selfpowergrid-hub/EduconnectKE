import { useState } from 'react';
import { Coins, Landmark, Scale, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import { netOf, resultOf, sideOf, totalsQuery, TYPES, withoutClosings } from '../../lib/books';
import { kes, longDate, money, shortKes } from '../../lib/format';
import { get } from '../../lib/saving';
import { useLoad } from '../../lib/useLoad';
import { sum } from '../../modules/finance/amounts';
import { Badge, Choice, EmptyState, Notice, Section, StatTile, Table, Waiting } from '../../ui';
import SheetButtons from '../common/SheetButtons';

// The three statements that are made from the ledger. In each of them, an account opens its
// entries: onAccount(id).

const EMPTY = 'Fees, bills, salaries and vouchers come here by themselves when someone records them.';
const code = (row) => row.code && <span className="ui-small">{row.code}</span>;

// What stands on every account. from: only what these days brought.
function useTotals(book, from, to) {
  const [rows, setRows] = useState([]);
  const load = useLoad(to ? `${from} ${to}` : null, () => get(totalsQuery(book.schoolId, from, to)), (got) => setRows(got || []));
  return { rows, load, isReady: load.status === 'ready' && !!to };
}
function Body({ load, isAsked, children }) {
  if (!isAsked) return <EmptyState icon={Scale} title="Choose the day" />;
  if (load.status !== 'ready') return <Waiting label="Loading the statement" rows={8} failed={load.status === 'failed'} onRetry={load.reload} />;
  return children();
}
const link = (onAccount) => (row) => (row.account_id ? <><button type="button" className="ui-link" onClick={() => onAccount(row.account_id)}>{row.name}</button>{code(row)}</> : row.name);

export function TrialBalance({ school, book, period: { to }, onAccount }) {
  const [isBefore, setIsBefore] = useState(false);
  const { rows: all, load, isReady } = useTotals(book, null, to);
  const closing = to && book.closed.find((one) => one.entry_date === to); // that year was closed on this day
  const rows = (closing && isBefore ? withoutClosings(all, book.closings.filter((one) => one.entry_date === to), null, to) : all).filter((row) => netOf(row) !== 0);
  const [debit, credit] = [1, -1].map((side) => sum(rows, (row) => Math.max(side * netOf(row), 0)));
  const isEven = Math.abs(debit - credit) < 0.01;
  const sheet = () => ({
    title: `Trial Balance as at ${to}${closing && isBefore ? ' (before the year was closed)' : ''}`, name: `Trial balance ${to}`, headings: ['Code', 'Account', 'Type', 'Debit', 'Credit'],
    rows: [...rows.map((row) => { const net = netOf(row); return [row.code, row.name, row.type, net > 0 ? net : null, net < 0 ? -net : null]; }), ['', 'TOTALS', '', debit, credit]],
  });
  return (
    <Section title="Trial balance" description={to && `Every account at the end of ${longDate(to)}. Both sides must come to the same.`} actions={<SheetButtons school={school} sheet={sheet} disabled={!isReady || !rows.length} />}>
      <Body load={load} isAsked={!!to}>{() => (
        <>
          {closing && <div role="group" aria-label="Closing"><Choice type="checkbox" label={`As it was before ${to.slice(0, 4)} was closed`} note="With what was earned and spent in that year. An auditor may ask for it." checked={isBefore} onChange={(event) => setIsBefore(event.target.checked)} /></div>}
          {!rows.length ? <EmptyState icon={Scale} title="Nothing is in the books yet">{EMPTY}</EmptyState> : (
            <>
              <p>{isEven ? <Badge tone="good">The books balance</Badge> : <Badge tone="bad">The two sides are {money(Math.abs(debit - credit))} apart. Ask for help before you use these figures</Badge>}</p>
              <Table label="Trial balance" rows={rows} rowKey={(row) => row.account_id} total={{ name: 'Together', debit, credit }} columns={[
                { key: 'name', label: 'Account', render: link(onAccount) },
                { key: 'type', label: 'Kind', isWide: true, render: (row) => TYPES[row.type] },
                { key: 'debit', label: 'Debit', align: 'right', isWide: true, render: (row) => { const net = row.debit ?? netOf(row); return net > 0 && money(net); } },
                { key: 'credit', label: 'Credit', align: 'right', isWide: true, render: (row) => { const net = row.credit ?? -netOf(row); return net > 0 && money(net); } },
                { key: 'balance', label: 'Balance', align: 'right', isPhone: true, render: (row) => (row.debit === undefined ? sideOf(netOf(row)) : <>{sideOf(row.debit)}<br />{sideOf(-row.credit)}</>) },
              ]} />
            </>
          )}
        </>
      )}</Body>
    </Section>
  );
}

// side: 1 for accounts that are on the debit side, -1 for the others
const Amounts = ({ label, rows, side, total, onAccount }) => (
  <Table label={label} rows={rows} rowKey={(row) => row.account_id || row.name} total={{ name: 'Together', amount: total }} columns={[
    { key: 'name', label: 'Account', render: link(onAccount) },
    { key: 'amount', label: 'Amount', align: 'right', render: (row) => money(row.amount ?? side * netOf(row)) },
  ]} />
);

export function IncomeStatement({ school, book, period: { from, to }, onAccount }) {
  const { rows, load, isReady } = useTotals(book, from, to);
  const { income, expense, earned, spent, left } = resultOf(withoutClosings(rows, book.closings, from, to));
  const isShort = left < -0.005;
  const isEmpty = !income.length && !expense.length;
  const days = to && `${from ? longDate(from) : 'The beginning'} to ${longDate(to)}`;
  const sheet = () => ({
    title: `Income & Expenditure Statement (${from || 'start'} to ${to})`, name: `Income and expenditure ${from} to ${to}`, headings: ['Code', 'Line', 'Amount (KES)'],
    rows: [
      ['', 'INCOME', null], ...income.map((row) => [row.code, row.name, -netOf(row)]), ['', 'Total income', earned],
      ['', 'EXPENDITURE', null], ...expense.map((row) => [row.code, row.name, netOf(row)]), ['', 'Total expenditure', spent],
      ['', isShort ? 'DEFICIT' : 'SURPLUS', Math.abs(left)],
    ],
  });
  return (
    <Section title="Income and expenditure" description={days && `${days}. Fees count as earned when they are invoiced, and bills as spent when they come in, also when nobody has paid yet.`} actions={<SheetButtons school={school} sheet={sheet} disabled={!isReady || isEmpty} />}>
      <Body load={load} isAsked={!!to}>{() => (isEmpty ? <EmptyState icon={TrendingUp} title="Nothing was earned or spent in this time">{EMPTY}</EmptyState> : (
        <>
          <div className="ui-tiles">
            <StatTile icon={TrendingUp} label="Earned" value={shortKes(earned)} />
            <StatTile icon={TrendingDown} label="Spent" value={shortKes(spent)} />
            <StatTile icon={Wallet} label={isShort ? 'Short' : 'Left over'} value={shortKes(Math.abs(left))} note={isShort ? 'more was spent than earned' : 'more was earned than spent'} />
          </div>
          <div className="fi-two">
            <Section level={3} title="Income"><Amounts label="Income" rows={income} side={-1} total={earned} onAccount={onAccount} /></Section>
            <Section level={3} title="Spending"><Amounts label="Spending" rows={expense} side={1} total={spent} onAccount={onAccount} /></Section>
          </div>
        </>
      ))}</Body>
    </Section>
  );
}

export function BalanceSheet({ school, book, period: { to }, onAccount }) {
  const { rows, load, isReady } = useTotals(book, null, to);
  const of = (type) => rows.filter((row) => row.type === type && netOf(row) !== 0);
  const [assets, debts, fund] = ['asset', 'liability', 'equity'].map(of);
  const [has, owes, saved] = [sum(assets, netOf), -sum(debts, netOf), -sum(fund, netOf)];
  const { left } = resultOf(rows); // of the years that are not closed
  const own = saved + left;
  const isEven = Math.abs(has - owes - own) < 0.01;
  const sheet = () => ({
    title: `Balance Sheet as at ${to}`, name: `Balance sheet ${to}`, headings: ['Code', 'Line', 'Amount (KES)'],
    rows: [
      ['', 'ASSETS', null], ...assets.map((row) => [row.code, row.name, netOf(row)]), ['', 'Total assets', has],
      ['', 'LIABILITIES', null], ...debts.map((row) => [row.code, row.name, -netOf(row)]), ['', 'Total liabilities', owes],
      ['', 'ACCUMULATED FUND', null], ...fund.map((row) => [row.code, row.name, -netOf(row)]), ['', 'Surplus/(deficit) to date', left],
      ['', 'Total fund', own], ['', 'Liabilities + fund', owes + own],
    ],
  });
  return (
    <Section title="Balance sheet" description={to && `What the school has and what it owes at the end of ${longDate(to)}.`} actions={<SheetButtons school={school} sheet={sheet} disabled={!isReady || !rows.length} />}>
      <Body load={load} isAsked={!!to}>{() => (!rows.length ? <EmptyState icon={Landmark} title="Nothing is in the books yet">{EMPTY}</EmptyState> : (
        <>
          <div className="ui-tiles">
            <StatTile icon={Landmark} label="It has" value={shortKes(has)} />
            <StatTile icon={Coins} label="It owes" value={shortKes(owes)} />
            <StatTile icon={Wallet} label="Its own" value={shortKes(own)} note="what is left when all is paid" />
          </div>
          {isEven ? <p><Badge tone="good">It balances: {kes(has)} on both sides</Badge></p> : <Notice tone="bad">It does not balance: what the school has is {kes(has)}, and what it owes and its own come to {kes(owes + own)}. Ask for help before you use these figures.</Notice>}
          <div className="fi-two">
            <Section level={3} title="What it has"><Amounts label="What it has" rows={assets} side={1} total={has} onAccount={onAccount} /></Section>
            <div className="fi-under-each">
              <Section level={3} title="What it owes">{debts.length ? <Amounts label="What it owes" rows={debts} side={-1} total={owes} onAccount={onAccount} /> : <p>Nothing.</p>}</Section>
              <Section level={3} title="Its own"><Amounts label="Its own" rows={[...fund, { name: 'Left over in the years that are not closed', amount: left }]} side={-1} total={own} onAccount={onAccount} /></Section>
            </div>
          </div>
        </>
      ))}</Body>
    </Section>
  );
}
