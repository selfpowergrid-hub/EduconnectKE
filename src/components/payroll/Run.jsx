import { useState } from 'react';
import { Calculator, Printer } from 'lucide-react';
import { count, kes, longDate, money } from '../../lib/format';
import { MONTHS, printRegister } from '../../lib/printPayroll';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { allowancesOf, grossOf, RUN } from '../../lib/usePayroll';
import { sum } from '../../modules/finance/amounts';
import { Badge, Button, EmptyState, Notice, Section, Table, useAsk, useToast, Waiting } from '../../ui';
import MonthFields from './MonthFields';

const BLOCKED = 'The browser did not open the window to print. Allow pop-up windows for this page, then press Print again.';

// Payroll, Payroll of a month: work it out, look at it, approve it, and record that it is paid.
export default function Run({ school, book, period: { year, month }, onPeriod, onOpen }) {
  const say = useToast();
  const ask = useAsk();
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState('');
  const [turn, setTurn] = useState(0); // goes up when the payslips were made again
  const [slips, setSlips] = useState([]);
  const run = book.runOf(year, month);
  const load = useLoad(run ? `${run.id} ${turn}` : null, () => get(supabase.from('payslips').select('*').eq('run_id', run.id).order('staff_name')), (rows) => setSlips(rows || []));
  const name = `${MONTHS[month - 1]} ${year}`;
  const isReady = !!run && load.status === 'ready';
  const isStale = book.load.status !== 'ready'; // it did not load again after a change
  const of = (key) => sum(slips, (row) => Number(row[key]));
  const net = of('net_pay');
  const onTop = of('nssf_employer') + of('housing_levy_employer');
  const started = isReady && slips.length ? slips.reduce((first, row) => (row.created_at < first ? row.created_at : first), slips[0].created_at) : null;
  const isOld = run?.status === 'draft' && started && book.profiles.some((one) => one.updated_at > started); // the pay of someone was changed since
  const payable = book.staff.filter((one) => one.pay?.is_active && grossOf(one.pay) > 0).length;

  // Sends it. When no answer comes, what the database says now tells whether it was done.
  const send = async (what, query, isDone, done) => {
    setBusy(what);
    setProblem('');
    let why = '';
    try {
      await get(query);
    } catch (error) {
      why = saveProblem(error);
      if (!error.code) {
        const now = await book.fresh(year, month).catch(() => undefined);
        if (now !== undefined && isDone(now)) why = '';
      }
    }
    await book.refresh();
    setTurn((n) => n + 1);
    setProblem(why);
    if (!why) say(done);
    setBusy('');
  };
  const p = { p_school_id: school.id };
  const make = () => send('make', supabase.rpc('generate_payroll_run', { ...p, p_year: year, p_month: month }), () => false, `The payroll of ${name} is worked out. Look at it before you approve it.`);
  const approve = async () => {
    if (await ask({ title: `Approve the payroll of ${name}?`, action: 'Approve', body: `${count(slips.length, 'employee')}, ${kes(net)} to pay out. From then on the figures cannot be changed, and the salaries count as spending of ${MONTHS[month - 1]}.` })) {
      await send('approve', supabase.rpc('approve_payroll_run', { ...p, p_run_id: run.id }), (now) => now?.status === 'approved', `The payroll of ${name} is approved.`);
    }
  };
  const discard = async () => {
    if (await ask({ title: `Throw this draft away?`, action: 'Throw it away', danger: true, body: `Nothing of ${name} is in the books yet. You can work it out again at any time.` })) {
      await send('discard', supabase.rpc('delete_payroll_run', { ...p, p_run_id: run.id }), (now) => !now, 'The draft is thrown away.');
    }
  };
  const print = () => setProblem(printRegister({ school, run, slips }) ? '' : BLOCKED);
  const blocked = !isReady || isStale || !!busy;

  return (
    <>
      <div className="ui-filters"><MonthFields book={book} year={year} month={month} onChange={(...next) => { setProblem(''); onPeriod(...next); }} /></div>
      {problem && <Notice tone="bad">{problem}</Notice>}
      <Section
        title={name}
        description={!run ? undefined : <><Badge tone={RUN[run.status].tone}>{RUN[run.status].name}</Badge> {run.status === 'paid' ? `On ${longDate(run.paid_at)}, from ${book.bank(run.bank_account_id)?.name || 'an account'}.` : run.status === 'approved' ? `On ${longDate(run.approved_at)}.` : 'Nothing of it is in the books yet.'}</>}
        actions={run && (
          <>
            {isReady && slips.length > 0 && <Button icon={Printer} onClick={print}>Print the list</Button>}
            {!isReady && <Button icon={Printer} disabled>Print the list</Button>}
            {run.status === 'approved' && <Button variant="primary" disabled={blocked} onClick={() => onOpen('salaries', { run, net, people: slips.length })}>Record that it is paid</Button>}
            {run.status === 'draft' && slips.length > 0 && <Button variant="primary" busy={busy === 'approve'} disabled={blocked || !!isOld} onClick={approve}>Approve</Button>}
          </>
        )}
      >
        {!run ? (
          <EmptyState icon={Calculator} title={`There is no payroll of ${name} yet`} action={payable > 0 && <Button variant="primary" busy={busy === 'make'} disabled={isStale} onClick={make}>Work it out</Button>}>
            {payable ? `For ${count(payable, 'employee')}. You can look at it before anything is in the books.` : 'Nobody is on the payroll. Set up under Employees what each is paid.'}
          </EmptyState>
        ) : !isReady ? <Waiting label="Loading the payslips" rows={8} failed={load.status === 'failed'} onRetry={load.reload} /> : (
          <>
            {isOld && <Notice tone="warn">The pay of someone was changed after this was worked out. Work it out again before you approve it.</Notice>}
            {!slips.length ? <EmptyState icon={Calculator} title="Nobody is in this payroll">Set up under Employees what each is paid, then work it out again.</EmptyState> : (
              <>
                <Table
                  label={`Payslips of ${name}`} rows={slips} total={{ id: 'total', staff_name: 'Together', isTotal: true, ...Object.fromEntries(['basic_salary', 'house_allowance', 'transport_allowance', 'other_allowances', 'gross_pay', 'nssf_employee', 'shif', 'housing_levy_employee', 'paye', 'net_pay'].map((key) => [key, of(key)])) }}
                  columns={[
                    { key: 'name', label: 'Employee', render: (row) => (row.isTotal ? 'Together' : <><button type="button" className="ui-link" onClick={() => onOpen('slip', { run, slip: row })}>{row.staff_name}</button><span className="ui-small ui-phone-only">of {money(row.gross_pay)}</span></>) },
                    { key: 'basic', label: 'Basic', align: 'right', isWide: true, render: (row) => money(row.basic_salary) },
                    { key: 'more', label: 'Allowances', align: 'right', isWide: true, render: (row) => money(allowancesOf(row)) },
                    ...[['paye', 'PAYE'], ['nssf_employee', 'NSSF'], ['shif', 'SHIF'], ['housing_levy_employee', 'Levy']].map(([key, label]) => ({ key, label, align: 'right', isWide: true, render: (row) => money(row[key]) })),
                    { key: 'net', label: 'Gets', align: 'right', render: (row) => <strong>{money(row.net_pay)}</strong> },
                  ]}
                />
                <p>On top of the {kes(of('gross_pay'))} the school pays {kes(onTop)} itself for NSSF and the Housing Levy. The month costs {kes(of('gross_pay') + onTop)}.</p>
              </>
            )}
            {run.status === 'draft' && <div className="ui-actions"><Button busy={busy === 'make'} disabled={isStale || !!busy} onClick={make}>Work it out again</Button><Button variant="quiet" busy={busy === 'discard'} disabled={isStale || !!busy} onClick={discard}>Throw the draft away</Button></div>}
          </>
        )}
      </Section>
    </>
  );
}
