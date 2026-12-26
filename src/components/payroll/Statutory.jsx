import { useState } from 'react';
import { ReceiptText } from 'lucide-react';
import { count, kes, longDate, money } from '../../lib/format';
import { MONTHS } from '../../lib/printPayroll';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { FUNDS } from '../../lib/usePayroll';
import { useVoid } from '../../lib/useVoid';
import { isMore, sum } from '../../modules/finance/amounts';
import { Badge, Button, EmptyState, Notice, Section, Table, useToast, Waiting } from '../../ui';
import Listing from '../common/Listing';
import MonthFields from './MonthFields';

const periodOf = (row) => (row.period_month ? `${MONTHS[row.period_month - 1]} ${row.period_year}` : '');

// Payroll, Tax and funds: what was taken off the salaries of a month for KRA, NSSF and SHA,
// with the part of the school, and what of it is paid.
export default function Statutory({ book, period: { year, month }, onPeriod, onOpen, turn }) {
  const say = useToast();
  const voidIt = useVoid();
  const [rows, setRows] = useState([]);
  const [problem, setProblem] = useState('');
  const load = useLoad([year, month, turn].join(' '), () => get(supabase.rpc('get_statutory_summary', { p_school_id: book.schoolId, p_year: year, p_month: month })), (all) => setRows((all || []).map((row) => ({ kind: row.kind, due: Number(row.due), paid: Number(row.paid), balance: Number(row.balance) }))));
  const run = book.runOf(year, month);
  const name = `${MONTHS[month - 1]} ${year}`;
  const isReady = load.status === 'ready';
  const left = isReady ? sum(rows, (row) => Math.max(0, row.balance)) : 0;
  const cancel = async (one) => {
    setProblem('');
    const { isDone, problem: why } = await voidIt({
      title: `Void this payment of ${FUNDS[one.kind]}?`, action: 'Void the payment', body: `The ${kes(one.amount)} go back to ${book.bank(one.bank_account_id)?.name}, and are to be paid again. It stays in the list, marked void.`,
      send: (reason) => supabase.rpc('void_statutory_payment', { p_school_id: book.schoolId, p_id: one.id, p_reason: reason }),
    });
    if (isDone || why) await Promise.all([book.refresh(), load.reload()]);
    if (why) setProblem(why);
    if (isDone) say(`The payment of ${FUNDS[one.kind]} is void.`);
  };
  const isNothing = isReady && !rows.some((row) => row.due || row.paid);
  return (
    <>
      <div className="ui-filters"><MonthFields book={book} year={year} month={month} onChange={onPeriod} /></div>
      {problem && <Notice tone="bad">{problem}</Notice>}
      <Section title={`Tax and funds of ${name}`} description={isReady && !isNothing ? (isMore(left) ? `${kes(left)} is still to be paid.` : 'All of it is paid.') : undefined}>
        {!isReady ? <Waiting label="Loading the amounts" rows={4} failed={load.status === 'failed'} onRetry={load.reload} /> : isNothing ? (
          <EmptyState icon={ReceiptText} title="Nothing is to be paid">{!run ? `There is no payroll of ${name}.` : run.status === 'draft' ? `The payroll of ${name} is a draft. Approve it first.` : ''}</EmptyState>
        ) : (
          <Table label="Tax and funds" rowKey={(row) => row.kind} rows={rows} columns={[
            { key: 'kind', label: 'What', render: (row) => <>{FUNDS[row.kind]}<span className="ui-small ui-phone-only">{money(row.paid)} of {money(row.due)} paid</span></> },
            { key: 'due', label: 'From the payroll', align: 'right', isWide: true, render: (row) => money(row.due) },
            { key: 'paid', label: 'Paid', align: 'right', isWide: true, render: (row) => money(row.paid) },
            { key: 'balance', label: 'Still to pay', align: 'right', render: (row) => (isMore(row.balance) ? <strong>{money(row.balance)}</strong> : isMore(-row.balance) ? `${money(-row.balance)} too much` : <Badge tone="good">Paid</Badge>) },
            { key: 'pay', label: <span className="sr-only">Record a payment</span>, align: 'right', render: (row) => isMore(row.balance) && <Button small aria-label={`Record a payment of ${FUNDS[row.kind]}`} onClick={() => onOpen('fund', { kind: row.kind, owed: row.balance, year, month })}>Pay</Button> },
          ]} />
        )}
      </Section>
      <Listing
        title="What was paid" rows={book.paid} placeholder="Such as NSSF or a number" textOf={(row) => [FUNDS[row.kind], periodOf(row), row.reference].join(' ')} describe={(some) => `${count(some.length, 'payment')}.`}
        empty={{ icon: ReceiptText, title: 'Nothing is recorded yet' }}
        columns={[
          { key: 'kind', label: 'What', render: (row) => <>{FUNDS[row.kind]} {row.status === 'voided' && <Badge tone="bad">Void</Badge>}<span className="ui-small">{[periodOf(row), `paid on ${longDate(row.paid_at)}`, row.reference].filter(Boolean).join(', ')}{row.status === 'voided' && row.void_reason && `. Void because: ${row.void_reason}`}</span></> },
          { key: 'bank', label: 'From', isWide: true, render: (row) => book.bank(row.bank_account_id)?.name },
          { key: 'amount', label: 'Amount', align: 'right', render: (row) => money(row.amount) },
          { key: 'void', label: <span className="sr-only">Void</span>, align: 'right', render: (row) => row.status === 'active' && <Button small variant="quiet" aria-label={`Void ${FUNDS[row.kind]} of ${periodOf(row)}`} onClick={() => cancel(row)}>Void</Button> },
        ]}
      />
    </>
  );
}
