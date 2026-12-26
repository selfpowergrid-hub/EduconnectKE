import { useState } from 'react';
import { ReceiptText } from 'lucide-react';
import { KINDS, METHODS } from '../../lib/feeWork';
import { className, count, dayOf, kes, longDate, money, nameOf, percent } from '../../lib/format';
import { GRADE_NAME_TO_CODE, LEVELS } from '../../lib/schoolLevels';
import { classOf, EVERY } from '../../lib/useFeeList';
import { byVotehead, TERM_NUMBERS, together } from '../../lib/useFeeReports';
import { useLoad } from '../../lib/useLoad';
import { isMore, sum } from '../../modules/finance/amounts';
import { Badge, EmptyState, Field, Section, Table, Waiting } from '../../ui';
import SheetButtons from '../common/SheetButtons';
import { TermSelect } from '../fees/FeeFilters';
import Report from './Report';

// The reports about money: what was billed and what came in, by term and class, by day, by
// person, by votehead, and what was taken off.

const CLASSES = Object.values(LEVELS).flat().map((name) => GRADE_NAME_TO_CODE[name]);
const amountsOf = (row) => [row.billed, row.cash, row.off, row.before, row.owed];
const isVoid = (payment) => payment.status === 'voided';
const active = (payments) => payments.filter((one) => !isVoid(one));
const added = (payments) => sum(active(payments), (one) => Number(one.amount));
const howOf = (payment) => METHODS[payment.method] || payment.method || 'Cash';
// From the first to the last, each with what had come in until then.
function addedUp(payments) {
  let paid = 0;
  return [...payments].sort((a, b) => (a.paid_at > b.paid_at) - (a.paid_at < b.paid_at)).map((one) => { paid += isVoid(one) ? 0 : Number(one.amount); return { ...one, paid }; });
}
const Amount = ({ payment }) => (isVoid(payment) ? <><s>{money(payment.amount)}</s> <Badge tone="bad">Void</Badge></> : <strong>{money(payment.amount)}</strong>);

export function Summary({ school, book }) {
  const { year, people } = book;
  const terms = TERM_NUMBERS.map((term) => ({ id: term, name: `Term ${term}`, ...together(people, term) }));
  const here = people.filter((one) => TERM_NUMBERS.some((term) => isMore(one.terms[term].billed)));
  const classes = [...new Set(here.map((one) => one.learner?.level_id))].sort((a, b) => CLASSES.indexOf(a) - CLASSES.indexOf(b))
    .map((level) => ({ id: level || 'none', name: className(level) || 'Not in a class', ...together(here.filter((one) => one.learner?.level_id === level)) }));
  const whole = { id: 'year', name: 'Together', ...together(people) };
  const waiting = sum(people, (one) => one.waiting);
  const columns = (label) => [
    { key: 'name', label, render: (row) => <>{row.name}<span className="ui-small">{isMore(row.billed) ? `${percent(row.settled, row.billed)} settled` : 'No invoices yet'}</span></> },
    ...[['billed', 'Billed'], ['cash', 'Received'], ['off', 'Taken off'], ['before', `Paid before ${year}`]].map(([key, name]) => ({ key, label: name, align: 'right', isWide: true, render: (row) => (isMore(row[key]) ? money(row[key]) : '–') })),
    { key: 'owed', label: 'Still owed', align: 'right', render: (row) => <><strong>{money(row.owed)}</strong><span className="ui-small ui-phone-only">of {money(row.billed)}</span></> },
  ];
  const sheet = () => ({
    title: `Fee Collection Summary — ${year}`, name: `Fee Collection Summary ${year}`, write: money,
    headings: ['Scope', 'Expected (KES)', 'Cash Collected', 'Concessions', `Paid before ${year}`, 'Outstanding'],
    rows: [
      ...terms.map((row) => [row.name, ...amountsOf(row)]), ...(isMore(waiting) ? [['Paid, on no invoice yet', null, waiting, null, null, null]] : []),
      [`Year ${year}`, whole.billed, whole.cash + waiting, whole.off, whole.before, whole.owed], ...classes.map((row) => [row.name, ...amountsOf(row)]),
    ],
  });
  return (
    <>
      <Section
        title={`Billed and received in ${year}`} actions={<SheetButtons school={school} sheet={sheet} disabled={!isMore(whole.billed)} />}
        description={isMore(whole.billed) && `By the invoices of ${year}.${isMore(waiting) ? ` ${kes(waiting)} more was paid that no invoice has asked for yet.` : ''}`}
      >
        {!isMore(whole.billed) ? <EmptyState icon={ReceiptText} title={`No invoices for ${year} yet`}>What each learner owes by the fee structure is in Fee balances.</EmptyState> : <Table label="By term" rows={terms} total={whole} columns={columns('Term')} />}
      </Section>
      {classes.length > 0 && <Section title="By class" description="Each learner counts in the class where they are now."><Table label="By class" rows={classes} columns={columns('Class')} /></Section>}
    </>
  );
}

export function Daily({ school, book }) {
  const today = dayOf();
  const [form, setForm] = useState({ from: today, to: today });
  const [rows, setRows] = useState([]);
  const { from, to } = form;
  const isAsked = !!from && !!to && from <= to;
  const load = useLoad(isAsked ? `${from} ${to}` : null, () => book.paidBetween(from, to), setRows);
  const box = (key) => ({ type: 'date', max: today, value: form[key], onChange: (event) => setForm({ ...form, [key]: event.target.value }) });
  const methods = [...new Set(active(rows).map(howOf))].map((name) => [name, added(rows.filter((one) => howOf(one) === name))]).sort((a, b) => b[1] - a[1]);
  const days = from === to ? longDate(from || today) : `${longDate(from || today)} to ${longDate(to || today)}`;
  const report = {
    title: `Payments of ${days}`, rows, none: { icon: ReceiptText, title: 'No payment in this time', text: 'It goes by the day that the money was paid, not the day that someone recorded it.' },
    about: `${count(active(rows).length, 'payment')}, together ${kes(added(rows))}${methods.length > 1 ? `: ${methods.map(([name, amount]) => `${money(amount)} by ${name}`).join(', ')}` : methods.length ? `, all by ${methods[0][0]}` : ''}.`,
    columns: [
      { key: 'who', label: 'Learner', render: (one) => { const learner = book.learner(one.student_id); return <>{nameOf(learner) || 'No longer on the register'}<span className="ui-small">{[learner?.adm_no, classOf(learner, book), one.year !== new Date(one.paid_at).getFullYear() && `for ${one.year}`].filter(Boolean).join(', ')}</span><span className="ui-small ui-phone-only">{howOf(one)}, {book.receiptNo(one)}</span></>; } },
      { key: 'at', label: 'Paid', isWide: true, render: (one) => <>{longDate(one.paid_at)}<span className="ui-small ui-nowrap">{book.receiptNo(one)}</span></> },
      { key: 'how', label: 'How', isWide: true, render: (one) => <>{howOf(one)}<span className="ui-small ui-breaks">{one.reference}</span></> },
      { key: 'by', label: 'Recorded by', isWide: true, render: book.recordedBy },
      { key: 'amount', label: 'Amount', align: 'right', render: (one) => <Amount payment={one} /> },
    ],
    paper: `Daily Collections ${from}${to !== from ? ` to ${to}` : ''}`, file: `Daily Collections ${from}${to !== from ? ` to ${to}` : ''}`, headings: ['Date', 'Receipt', 'Student', 'Amount (KES)', 'Method', 'Reference', 'Recorded By', 'Status'],
    line: (one) => [new Date(one.paid_at).toLocaleString(), book.receiptNo(one) || '', nameOf(book.learner(one.student_id)), Number(one.amount), (one.method || '').toUpperCase(), one.reference || '', book.recordedBy(one), isVoid(one) ? 'VOID' : 'OK'],
    foot: [...methods.map(([name, amount]) => ['', '', `Paid by ${name}`, amount, '', '', '', '']), ['', '', 'TOTAL', added(rows), '', '', '', '']],
  };
  return (
    <>
      <div className="ui-filters"><Field label="From" {...box('from')} /><Field label="To" {...box('to')} /></div>
      {!isAsked ? <EmptyState icon={ReceiptText} title="Choose the days">{from && to && 'The first day is after the last.'}</EmptyState>
        : load.status !== 'ready' ? <Waiting label="Loading the payments" rows={8} failed={load.status === 'failed'} onRetry={load.reload} /> : <Report key={`${from} ${to}`} {...{ school, report }} />}
    </>
  );
}

export function Receipts({ school, book }) {
  const { year } = book;
  const order = addedUp(book.payments);
  const paid = order.at(-1)?.paid || 0;
  const report = {
    title: `Receipts of ${year}`, rows: [...order].reverse(), order, about: `${count(active(order).length, 'receipt')}, together ${kes(paid)}. The last one is first here, and last on paper.`, none: { icon: ReceiptText, title: `No receipts for ${year} yet` },
    columns: [
      { key: 'no', label: 'Receipt', render: (one) => <>{book.receiptNo(one) || 'No number'}<span className="ui-small">{nameOf(book.learner(one.student_id))}</span><span className="ui-small ui-phone-only">{longDate(one.paid_at)}, {howOf(one)}</span></> },
      { key: 'at', label: 'Paid', isWide: true, render: (one) => <>{longDate(one.paid_at)}<span className="ui-small">{howOf(one)}</span></> },
      { key: 'by', label: 'Recorded by', isWide: true, render: book.recordedBy },
      { key: 'amount', label: 'Amount', align: 'right', render: (one) => <Amount payment={one} /> },
      { key: 'paid', label: 'Until then', align: 'right', isWide: true, render: (one) => (isVoid(one) ? '–' : money(one.paid)) },
    ],
    paper: `Receipts Register / Cash Book — ${year}`, file: `Receipts Register ${year}`, headings: ['Receipt No', 'Date', 'Student', 'Amount (KES)', 'Method', 'Recorded By', 'Status', 'Running Total'],
    line: (one) => [book.receiptNo(one) || '—', new Date(one.paid_at).toLocaleString(), nameOf(book.learner(one.student_id)), Number(one.amount), (one.method || '').toUpperCase(), book.recordedBy(one), isVoid(one) ? 'VOID' : 'OK', isVoid(one) ? null : one.paid],
  };
  return <Report {...{ school, report }} />;
}

export function Cashiers({ school, book }) {
  const { year } = book;
  const people = new Map();
  active(book.payments).forEach((one) => {
    const id = one.recorded_by || 'unknown';
    if (!people.has(id)) people.set(id, { id, name: book.recordedBy(one), count: 0, total: 0 });
    Object.assign(people.get(id), { count: people.get(id).count + 1, total: people.get(id).total + Number(one.amount) });
  });
  const rows = [...people.values()].sort((a, b) => b.total - a.total);
  const all = { id: 'all', name: 'Together', count: sum(rows, (row) => row.count), total: sum(rows, (row) => row.total) };
  const report = {
    title: `Who recorded the payments of ${year}`, rows, total: all, about: 'Without the payments that were made void.', none: { icon: ReceiptText, title: `No payments for ${year} yet` },
    columns: [{ key: 'name', label: 'Recorded by' }, { key: 'count', label: 'Receipts', align: 'right', render: (row) => row.count.toLocaleString('en-KE') }, { key: 'total', label: 'Amount', align: 'right', render: (row) => <strong>{money(row.total)}</strong> }],
    paper: `Cashier Summary — ${year}`, file: `Cashier Summary ${year}`, headings: ['Cashier', 'Receipts', 'Total Collected (KES)'], line: (row) => [row.name, row.count, row.total], foot: [['TOTAL', all.count, all.total]],
  };
  return <Report {...{ school, report }} />;
}

export function Voteheads({ school, book, list }) {
  const { year } = book;
  const term = list.show.term === EVERY ? null : Number(list.show.term);
  const { before } = together(book.people, term);
  const waiting = term ? 0 : sum(book.people, (one) => one.waiting);
  const rows = byVotehead(book.standing, book.voteheads, term);
  const all = { id: 'all', code: '', name: 'Together', ...Object.fromEntries(['billed', 'cash', 'off', 'owed'].map((key) => [key, sum(rows, (row) => row[key])])) };
  const tag = `${year}${term ? ` — Term ${term}` : ''}`;
  const report = {
    title: `By votehead, ${term ? `Term ${term} of ` : ''}${year}`, rows, total: all, none: { icon: ReceiptText, title: `No invoices for ${term ? `Term ${term} of ` : ''}${year} yet` },
    about: [
      'By the invoices, and how each payment was shared out over them.', isMore(waiting) && `${kes(waiting)} more was paid that no invoice has asked for yet.`,
      isMore(before) && `${kes(before)} that was paid before ${year} is not shared out over voteheads, so learners owe that much less than it says here.`,
    ].filter(Boolean).join(' '),
    columns: [
      { key: 'name', label: 'Votehead', render: (row) => <>{row.name}{row.code && <span className="ui-small">{row.code}</span>}</> },
      ...[['billed', 'Billed'], ['cash', 'Received'], ['off', 'Taken off']].map(([key, label]) => ({ key, label, align: 'right', isWide: key !== 'cash', render: (row) => (isMore(row[key]) ? money(row[key]) : '–') })),
      { key: 'owed', label: 'Still owed', align: 'right', render: (row) => <strong>{money(row.owed)}</strong> },
    ],
    paper: `Votehead Collections — ${tag}`, file: `Votehead Collections ${tag.replace(' — ', ' ')}`, headings: ['Votehead', 'Expected (KES)', 'Cash Collected', 'Concessions', 'Outstanding'],
    line: (row) => [row.code ? `${row.code} — ${row.name}` : row.name, row.billed, row.cash, row.off, row.owed],
    foot: [
      ...(isMore(waiting) ? [['Paid, on no invoice yet', null, waiting, null, null]] : []), ...(isMore(before) ? [[`Paid before ${year}`, null, null, null, -before]] : []),
      ['TOTAL', all.billed, all.cash + waiting, all.off, all.owed - before],
    ],
  };
  return <><div className="ui-filters"><TermSelect label="Fees of" value={list.show.term} onChange={(event) => list.change({ term: event.target.value })} /></div><Report key={tag} {...{ school, report }} /></>;
}

export function Concessions({ school, book }) {
  const { year } = book;
  const termOf = new Map(book.standing.map((line) => [line.invoice_id, line.term]));
  const rows = [
    ...book.adjustments.filter((one) => one.status === 'active').map((one) => ({ ...one, type: KINDS[one.kind] || one.kind, from: '', why: one.reason || '', term: termOf.get(one.invoice_id) })),
    ...book.bursaries.filter((one) => one.status === 'active').map((one) => ({ ...one, type: 'Bursary', from: one.fee_sponsors?.name || 'Sponsor', why: one.reference || '' })),
  ].map((one) => ({ ...one, amount: Number(one.amount), learner: book.learner(one.student_id) })).sort((a, b) => b.amount - a.amount);
  const of = (key) => { const all = new Map(); rows.forEach((row) => row[key] && all.set(row[key], (all.get(row[key]) || 0) + row.amount)); return [...all].sort((a, b) => b[1] - a[1]); };
  const sponsors = of('from');
  const total = sum(rows, (row) => row.amount);
  const report = {
    title: `Discounts and bursaries of ${year}`, rows, about: `${kes(total)} was taken off: ${of('type').map(([type, amount]) => `${money(amount)} by ${{ Discount: 'discounts', Waiver: 'waivers', Bursary: 'bursaries', 'Credit note': 'credit notes' }[type] || type}`).join(', ')}.`,
    none: { title: `Nothing was taken off in ${year}`, text: 'You give a discount or a bursary under Discounts and bursaries.' },
    columns: [
      { key: 'who', label: 'Learner', render: (row) => <>{nameOf(row.learner)}<span className="ui-small">{[row.learner?.adm_no, classOf(row.learner, book)].filter(Boolean).join(', ')}</span><span className="ui-small ui-phone-only">{[row.type, row.from].filter(Boolean).join(', ')}</span></> },
      { key: 'type', label: 'What', isWide: true, render: (row) => <>{row.type}<span className="ui-small">{row.term ? `Term ${row.term}` : 'The whole year'}</span></> },
      { key: 'why', label: 'From, and why', isWide: true, render: (row) => <>{row.from || row.why}{row.from && <span className="ui-small">{row.why}</span>}</> },
      { key: 'amount', label: 'Amount', align: 'right', render: (row) => <strong>{money(row.amount)}</strong> },
    ],
    paper: `Concessions Register — ${year}`, file: `Concessions Register ${year}`, headings: ['Type', 'Student', 'Sponsor', 'Detail / Reason', 'Term', 'Amount (KES)'],
    line: (row) => [row.type, nameOf(row.learner), row.from || '—', row.why, row.term ? `T${row.term}` : 'All', row.amount], foot: [['TOTAL', '', '', '', '', total]],
  };
  return (
    <>
      <Report {...{ school, report }} />
      {sponsors.length > 1 && <Section title="By sponsor"><Table label="By sponsor" rowKey={(row) => row[0]} rows={sponsors} columns={[{ key: 'name', label: 'Sponsor', render: (row) => row[0] }, { key: 'amount', label: 'Amount', align: 'right', render: (row) => <strong>{money(row[1])}</strong> }]} /></Section>}
    </>
  );
}
