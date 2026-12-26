import { useState } from 'react';
import { BadgePercent, FileText, Receipt, Scale, Wallet } from 'lucide-react';
import { Bars } from '../components/Bars';
import '../components/finance/finance.css';
import { YearSelect } from '../components/fees/FeeFilters';
import { receiptOf } from '../lib/feeBalance';
import { METHODS } from '../lib/feeWork';
import { className, count, kes, longDate, money, nameOf, percent, shortKes } from '../lib/format';
import { supabase } from '../lib/supabase';
import { answer, answers, useLoad } from '../lib/useLoad';
import { NOT_YET } from '../lib/useParts';
import { sum } from '../modules/finance/amounts';
import { PageLink } from '../shell/Menus';
import { Badge, EmptyState, Notice, Section, StatTile, Table, Waiting } from '../ui';

const ACCOUNTS = { AR: 'Owed by learners', FEE_INCOME: 'Fees billed', CASH: 'Money received', CONCESSION: 'Discounts and waivers', BURSARY: 'Bursaries' };
const LATEST = 8;

// What the school earned and spent, from the general ledger.
function resultOf(accounts) {
  const net = (type) => sum(accounts.filter((one) => one.type === type), (one) => Number(one.debits) - Number(one.credits));
  const [income, expense] = [-net('income'), net('expense')];
  return { income, expense, left: income - expense };
}

// Finance, Overview: money in, money out and what is still owed. The database adds it up.
export default function FinanceDashboard({ school, access }) {
  const thisYear = new Date().getFullYear();
  const [chosen, setYear] = useState(null); // null: the working year of the school, from Finance settings
  const [got, setGot] = useState({ year: null });
  const id = school.id;
  const load = useLoad(`${id} ${chosen || 'working year'}`, async () => {
    const year = chosen || (await answer(supabase.from('fee_settings').select('working_year').eq('school_id', id).maybeSingle()))?.working_year || thisYear;
    const inYear = { p_school_id: id, p_from: `${year}-01-01`, p_to: `${year}-12-31` };
    return { year, ...await answers({
      fees: supabase.rpc('get_fee_overview', { p_school_id: id, p_year: year }),
      payments: supabase.from('fee_payments').select('id, amount, year, method, paid_at, students(first_name, last_name), fee_receipts(receipt_no)')
        .eq('school_id', id).eq('year', year).eq('status', 'active').order('paid_at', { ascending: false }).order('created_at', { ascending: false }).limit(LATEST),
      ledger: supabase.rpc('get_fee_ledger_totals', inYear),
      books: supabase.rpc('get_gl_trial_balance', inYear),
    }) };
  }, setGot);
  const year = chosen || got.year || thisYear;
  const filters = <div className="ui-filters"><YearSelect book={{ year, setYear }} /></div>;
  if (load.status !== 'ready') return <div className="ui ui-page" data-department="finance">{filters}<Waiting label="Loading the figures" rows={8} failed={load.status === 'failed'} onRetry={load.reload}>The figures did not load.</Waiting></div>;

  const { fees } = got; // null: the database does not have this function yet
  const payments = got.payments || [];
  const ledger = got.ledger || [];
  const books = Array.isArray(got.books) ? got.books : [];
  const { income, expense, left } = resultOf(books);
  const [debits, credits] = ['debits', 'credits'].map((side) => sum(ledger, (one) => Number(one[side])));
  const isEven = Math.abs(debits - credits) < 0.01;
  const page = (name) => access.find(name);
  const tile = (name, icon, label, figures, open) => <StatTile as={PageLink} page={page(name)} open={open} {...{ icon, label }} {...(fees ? figures : NOT_YET)} />;
  const owing = (fees?.classes || []).filter((one) => one.owed > 0.005);
  const { invoices = 0 } = fees || {};
  const byInvoice = (figures) => (invoices ? figures : { value: null, note: `No invoices for ${year} yet` });

  return (
    <div className="ui ui-page" data-department="finance">
      {filters}
      <div className="ui-tiles">
        {tile('fee-invoices', FileText, 'Billed', byInvoice({ value: fees && shortKes(fees.billed), note: `on ${count(invoices, 'invoice')}` }))}
        {tile('fee-payments', Wallet, 'Received', { value: fees && shortKes(fees.received), note: fees?.receipts ? `on ${count(fees.receipts, 'receipt')}` : 'no payments yet' })}
        {tile('fee-discounts', BadgePercent, 'Taken off', byInvoice({ value: fees && shortKes(fees.taken_off), note: 'by discounts and bursaries' }))}
        {tile('fee-reports', Scale, 'Still owed', byInvoice({ value: fees && shortKes(fees.owed), note: fees?.owing ? `by ${count(fees.owing, 'learner')}` : 'nobody owes anything' }), { report: 'arrears' })}
      </div>
      {fees && !invoices && <Notice>What is owed goes by invoices, and there are none for {year} yet. <PageLink page={page('fee-invoices')}>Make them in Invoices</PageLink>. What each learner owes by the fee structure is in <PageLink page={page('fees')}>Fee balances</PageLink>.</Notice>}

      {invoices > 0 && (
        <div className="fi-two">
          <Section title="How far each term is settled" description="Paid, or taken off by a discount or bursary.">
            <Bars label="How far each term is settled" rows={fees.terms.map((one) => { const part = one.billed > 0 ? (one.settled / one.billed) * 100 : 0; return { key: one.term, label: `Term ${one.term}`, value: part, text: `${percent(one.settled, one.billed)} of ${shortKes(one.billed)}` }; })} />
          </Section>
          <Section title="Still owed by class">
            {!owing.length ? <p>Nobody owes anything on the invoices of {year}.</p> : (
              <Bars label="Still owed by class" most={owing[0].owed} rows={owing.map((one) => ({ key: one.level_id, label: className(one.level_id), value: one.owed, text: `${shortKes(one.owed)}, ${count(one.owing, 'learner')}` }))} />
            )}
          </Section>
        </div>
      )}

      <Section title="Latest payments">
        {!payments.length ? <EmptyState icon={Receipt} title={`No payments for ${year} yet`} /> : (
          <Table label="Latest payments" rows={payments} columns={[
            { key: 'name', label: 'Learner', render: (one) => <><PageLink className="ui-link" page={page('fee-payments')} open={{ receipt: one.id, year: one.year }}>{nameOf(one.students) || 'No longer on the register'}</PageLink><span className="ui-small">{longDate(one.paid_at)}, {METHODS[one.method] || one.method || 'not said how'}</span></> },
            { key: 'receipt', label: 'Receipt', isWide: true, render: (one) => receiptOf(one)?.receipt_no },
            { key: 'amount', label: 'Amount', align: 'right', render: (one) => money(one.amount) },
          ]} />
        )}
      </Section>

      <Section title={`The books of ${year}`} description="Every invoice, payment, bill, salary and voucher is in them.">
        {!books.length && !ledger.length ? <p>There is nothing in the books of {year} yet.</p> : (
          <>
            {(income !== 0 || expense !== 0) && <p>Earned <strong>{kes(income)}</strong> and spent <strong>{kes(expense)}</strong>: <strong>{kes(Math.abs(left))}</strong> {left < 0 ? 'short' : 'left over'}. More of this is in <PageLink page={page('final-accounts')}>Final accounts</PageLink>.</p>}
            {ledger.length > 0 && (
              <>
                <p>{isEven ? <Badge tone="good">The fee books balance</Badge> : <Badge tone="bad">The fee books do not balance: ask for help before you close the year</Badge>}</p>
                <Table
                  label="The fee books" rows={ledger} rowKey={(one) => one.account} total={{ account: null, debits, credits }}
                  columns={[
                    { key: 'account', label: 'Account', render: (one) => (one.account ? ACCOUNTS[one.account] || one.account : 'Together') },
                    { key: 'debits', label: 'Debit', align: 'right', render: (one) => money(one.debits) },
                    { key: 'credits', label: 'Credit', align: 'right', render: (one) => money(one.credits) },
                  ]}
                />
              </>
            )}
          </>
        )}
      </Section>
    </div>
  );
}
