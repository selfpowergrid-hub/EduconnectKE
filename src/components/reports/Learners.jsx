import { useState } from 'react';
import { CircleCheck, Users } from 'lucide-react';
import { amountOf } from '../../lib/feeWork';
import { className, count, kes, longDate, money, nameOf } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import { classOf, EVERY, ORDERS } from '../../lib/useFeeList';
import { figuresOf, TERM_NUMBERS } from '../../lib/useFeeReports';
import { answer, useLoad } from '../../lib/useLoad';
import { isMore, sum } from '../../modules/finance/amounts';
import { PageLink } from '../../shell/Menus';
import { Field, Waiting } from '../../ui';
import FeeFilters, { TermSelect } from '../fees/FeeFilters';
import Report from './Report';

// The reports about learners: who owes, term by term or with a phone number, who paid ahead,
// and who has paid everything.

const MOST_OWED = { balance: 'Most owed', ...ORDERS };
const MOST_AHEAD = { balance: 'Most paid ahead', ...ORDERS };

// The name of the parent, from the list of guardians when this person may see it.
function useGuardians(schoolId, isWanted) {
  const [names, setNames] = useState(new Map());
  const load = useLoad(isWanted ? schoolId : null, () => answer(supabase.from('student_guardians').select('student_id, full_name, is_primary').eq('school_id', schoolId)), (rows) => {
    const found = new Map();
    (rows || []).forEach((row) => { if (row.full_name && (row.is_primary || !found.has(row.student_id))) found.set(row.student_id, row.full_name); });
    setNames(found);
  });
  return { load, nameFor: (learner) => names.get(learner.id) || learner.parent_name };
}

// onLeave: called when someone opens a learner, so that Back comes to this list again.
export default function Learners({ kind, school, book, list, access, onLeave }) {
  const [least, setLeast] = useState('');
  const { year, people } = book;
  const hasTerm = ['arrears', 'defaulters', 'clearance'].includes(kind);
  const isOwing = ['arrears', 'aged', 'defaulters'].includes(kind);
  const term = hasTerm && list.show.term !== EVERY ? Number(list.show.term) : null;
  const guardians = useGuardians(school.id, kind === 'defaulters');
  const orders = isOwing ? MOST_OWED : kind === 'overpayments' ? MOST_AHEAD : ORDERS;

  const byId = new Map(people.map((one) => [one.id, one]));
  const all = list.rows.filter((learner) => byId.has(learner.id)).map((learner) => { const one = byId.get(learner.id); return { ...one, ...figuresOf(one, term) }; });
  const from = Math.max(amountOf(least) || 0, 0.01);
  const rows = all.filter((row) => (isOwing ? row.owed + 0.005 > from : kind === 'overpayments' ? isMore(row.ahead) : isMore(row.billed) && !isMore(row.owed)));
  if (list.show.sort === 'balance') rows.sort((a, b) => (kind === 'overpayments' ? b.ahead - a.ahead : b.owed - a.owed)); // clearance: all are at nothing
  const together = (of) => sum(rows, of);
  const last = new Map(); // learner -> the day of their last payment
  if (kind === 'defaulters') book.payments.forEach((one) => { if (one.status === 'active' && !last.has(one.student_id)) last.set(one.student_id, one.paid_at); });

  const when = term ? `Term ${term} of ${year}` : `${year}`;
  const tag = `${year}${term ? ` — Term ${term}` : ''}`;
  const who = { key: 'name', label: 'Learner', render: ({ learner }) => <><PageLink page={access.find('fees')} open={{ learner: learner.id, year }} onClick={onLeave} className="ui-link">{nameOf(learner)}</PageLink><span className="ui-small">{learner.adm_no}, {classOf(learner, book)}</span></> };
  const amount = (key, label, more) => ({ key, label, align: 'right', render: (row) => money(row[key]), ...more });
  const strong = (key, label) => amount(key, label, { render: (row) => <strong>{money(row[key])}</strong> });
  const start = (row, stream = true) => [row.learner.adm_no || '', nameOf(row.learner), className(row.learner.level_id), ...(stream ? [book.streamOf(row.learner) || ''] : [])];
  const learnersWho = (text) => `${count(rows.length, 'learner')} ${text}`;
  const noOne = { icon: list.find ? Users : CircleCheck, title: 'Nobody here owes anything', text: isMore(from, 0.02) || list.find ? 'Nobody matches what is chosen above.' : `On the invoices of ${when}. Fees that are on no invoice yet are in Fee balances.` };
  const totals = { billed: together((row) => row.billed), settled: together((row) => row.settled), owed: together((row) => row.owed), ahead: together((row) => row.ahead) };

  const report = {
    arrears: () => ({
      title: 'Arrears', paper: `Arrears Report — ${tag}`, none: noOne, about: `${learnersWho(rows.length === 1 ? 'owes' : 'owe')} ${kes(totals.owed)} on the invoices of ${when}.`,
      columns: [who, amount('billed', 'Billed', { isWide: true }), amount('settled', 'Settled', { isWide: true }), strong('owed', 'Still owed')],
      headings: ['Adm No', 'Student', 'Grade', 'Stream', 'Invoiced (KES)', 'Settled', 'Outstanding'],
      line: (row) => [...start(row), row.billed, row.settled, row.owed], foot: [['', 'TOTAL', '', '', totals.billed, totals.settled, totals.owed]],
    }),
    aged: () => ({
      title: 'Arrears, term by term', paper: `Aged Fee Balances — ${year}`, none: noOne, about: `${learnersWho(rows.length === 1 ? 'owes' : 'owe')} ${kes(totals.owed)} on the invoices of ${year}.`,
      columns: [
        { ...who, render: (row) => <>{who.render(row)}<span className="ui-small ui-phone-only">{TERM_NUMBERS.filter((each) => isMore(row.terms[each].owed)).map((each) => `Term ${each}: ${money(row.terms[each].owed)}`).join(', ')}</span></> },
        ...TERM_NUMBERS.map((each) => ({ key: each, label: `Term ${each}`, align: 'right', isWide: true, render: (row) => (isMore(row.terms[each].owed) ? money(row.terms[each].owed) : '–') })),
        strong('owed', 'Together'),
      ],
      headings: ['Adm No', 'Student', 'Grade', 'Stream', 'Term 1 Due', 'Term 2 Due', 'Term 3 Due', 'Total Due'],
      line: (row) => [...start(row), ...TERM_NUMBERS.map((each) => Math.max(0, row.terms[each].owed)), row.owed],
      foot: [['', 'TOTAL', '', '', ...TERM_NUMBERS.map((each) => together((row) => Math.max(0, row.terms[each].owed))), totals.owed]],
    }),
    defaulters: () => ({
      title: 'Arrears, with phone numbers', paper: `Defaulters & Reminder List — ${tag}`, none: noOne, about: `${learnersWho('to call or to write to')}. Together they owe ${kes(totals.owed)} for ${when}.`,
      columns: [
        who,
        { key: 'parent', label: 'Parent or guardian', render: ({ id, learner }) => <>{learner.parent_phone ? <a href={`tel:${learner.parent_phone.replace(/[^+\d]/g, '')}`}>{learner.parent_phone}</a> : 'No number'}<span className="ui-small">{guardians.nameFor(learner)}<span className="ui-phone-only">{last.has(id) ? ` Last paid on ${longDate(last.get(id))}` : ` Never paid in ${year}`}</span></span></> },
        { key: 'last', label: 'Last paid', isWide: true, render: ({ id }) => (last.has(id) ? longDate(last.get(id)) : 'Never') },
        strong('owed', 'Still owed'),
      ],
      headings: ['Adm No', 'Student', 'Grade', 'Stream', 'Parent/Guardian', 'Phone', 'Balance (KES)', 'Last Payment'],
      line: (row) => [...start(row), guardians.nameFor(row.learner) || '', row.learner.parent_phone || '', row.owed, last.has(row.id) ? new Date(last.get(row.id)).toLocaleDateString() : 'Never'],
      foot: [['', 'TOTAL', '', '', '', '', totals.owed, '']],
    }),
    overpayments: () => ({
      title: 'Paid ahead', paper: `Overpayments / Credit Balances — ${year}`, about: `${learnersWho(`${rows.length === 1 ? 'has' : 'have'} paid more than the invoices of ${year} ask until now`)}, together ${kes(totals.ahead)}. It goes to their next invoice.`,
      none: { title: 'Nobody here has paid ahead', text: `Nobody paid more than the invoices of ${year} ask until now.` },
      columns: [who, amount('billed', 'Billed', { isWide: true }), { key: 'paid', label: 'Settled', align: 'right', isWide: true, render: (row) => money(row.settled + row.ahead) }, strong('ahead', 'Ahead')],
      headings: ['Adm No', 'Student', 'Grade', 'Invoiced (KES)', 'Settled', 'Credit'],
      line: (row) => [...start(row, false), row.billed, row.settled + row.ahead, row.ahead], foot: [['', 'TOTAL', '', totals.billed, totals.settled + totals.ahead, totals.ahead]],
    }),
    clearance: () => ({
      title: 'Fully paid', paper: `Fee Clearance (fully paid) — ${tag}`, about: `${learnersWho(`${rows.length === 1 ? 'owes' : 'owe'} nothing on the invoices of ${when}`)}.`,
      none: { title: 'Nobody here has paid everything', text: `On the invoices of ${when}. A learner without an invoice is not in this list.` },
      columns: [who, amount('billed', 'Billed'), amount('settled', 'Settled', { isWide: true })],
      headings: ['Adm No', 'Student', 'Grade', 'Stream', 'Invoiced (KES)', 'Settled'],
      line: (row) => [...start(row), row.billed, row.settled], foot: [['', 'TOTAL', '', '', totals.billed, totals.settled]],
    }),
  }[kind]();
  const [file] = report.paper.split(' — ');

  return (
    <>
      <FeeFilters {...{ school, list, orders }}>
        {hasTerm && <TermSelect label="Fees of" value={list.show.term} onChange={(event) => list.change({ term: event.target.value })} />}
        {isOwing && <Field label="Owed at least" inputMode="numeric" autoComplete="off" value={least} onChange={(event) => setLeast(event.target.value)} />}
      </FeeFilters>
      {kind === 'defaulters' && guardians.load.status !== 'ready' ? <Waiting label="Loading the phone numbers" rows={8} failed={guardians.load.status === 'failed'} onRetry={guardians.load.reload} /> : (
        <Report key={[kind, term, year, least, ...Object.values(list.address)].join(' ')} school={school} report={{ ...report, rows, file: `${file.replace(/[/&]/g, 'and')} ${tag.replace(' — ', ' ')}` }} />
      )}
    </>
  );
}
