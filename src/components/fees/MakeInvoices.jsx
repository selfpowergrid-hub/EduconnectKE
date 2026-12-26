import { useState } from 'react';
import { count, dayOf, kes } from '../../lib/format';
import { get, saveProblem } from '../../lib/saving';
import { gradeCodesForSchool, levelNamesForSchool } from '../../lib/schoolLevels';
import { supabase } from '../../lib/supabase';
import { EVERY } from '../../lib/useFeeList';
import { sum } from '../../modules/finance/amounts';
import { Button, Dialog, Field, Notice } from '../../ui';
import ClassSelect from '../common/ClassSelect';
import { TermSelect } from './FeeFilters';

// The bands that invoices can be made for at once, as the database knows them.
const BANDS = [
  { id: 'pp', level: 'Pre-Primary', name: 'PP1 and PP2', codes: ['pp1', 'pp2'] },
  { id: 'lower_pri', level: 'Primary', name: 'Grade 1 to 3', codes: ['g1', 'g2', 'g3'] },
  { id: 'upper_pri', level: 'Primary', name: 'Grade 4 to 6', codes: ['g4', 'g5', 'g6'] },
  { id: 'jss', level: 'Junior Secondary', name: 'Grade 7 to 9', codes: ['g7', 'g8', 'g9'] },
];

// The window to bill many learners at once. It says how many and how much before it does.
export default function MakeInvoices({ open, school, book, onClose }) {
  const { fees, year } = book;
  const [form, setForm] = useState({ term: String(book.term), who: EVERY, stream: EVERY, due: '' });
  const set = (values) => { setForm((was) => ({ ...was, ...values })); setResult(null); };
  const [result, setResult] = useState(null); // what the database made, or { problem }
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0); // how many are made while it goes on
  const levels = levelNamesForSchool(school.schoolType);
  const bands = BANDS.filter((one) => levels.includes(one.level));
  const band = bands.find((one) => one.id === form.who);
  const isClass = gradeCodesForSchool(school.schoolType).includes(form.who);
  const streams = isClass ? book.streams.filter((one) => book.students.some((learner) => learner.level_id === form.who && learner.stream_id === one.id)) : [];
  const stream = streams.find((one) => one.id === form.stream);

  const term = Number(form.term);
  const chosen = book.students.filter((one) => (form.who === EVERY || (band ? band.codes.includes(one.level_id) : one.level_id === form.who)) && (!stream || one.stream_id === stream.id));
  const have = chosen.filter((one) => fees.invoicedTermsFor(one).has(term));
  const amounts = chosen.filter((one) => !fees.invoicedTermsFor(one).has(term)).map((one) => sum(fees.effectiveRowsFor(one), (row) => Number(row[`t${term}`]) || 0));
  const toBill = amounts.filter((amount) => amount > 0);
  const nothing = amounts.length - toBill.length;

  const make = async () => {
    setBusy(true);
    setResult(null);
    let created = 0;
    let billed = 0;
    try {
      // The database makes as many as it can in one go, and says when there are more.
      for (let more = true; more;) {
        const made = await get(supabase.rpc('generate_invoices', {
          p_school_id: school.id, p_year: year, p_term: term, ...(band && { p_fee_level: band.id }), ...(isClass && { p_level_id: form.who }), ...(stream && { p_stream_id: stream.id }), ...(form.due && { p_due_date: form.due }),
        }));
        const before = created;
        created += made.created;
        billed += Number(made.total_billed);
        setDone(created);
        more = made.more && made.created > 0;
        if (!more) setResult({ created, billed, had: made.skipped_existing - before, nothing: made.skipped_no_structure });
      }
    } catch (error) {
      const problem = error.code ? saveProblem(error) : 'No answer came. Check your internet connection.';
      setResult({ problem: `${problem} ${created ? `${count(created, 'invoice')} ${created === 1 ? 'is' : 'are'} made. ` : ''}Press the button again to go on: whoever has an invoice for this term is left out.` });
    }
    await book.refresh();
    setBusy(false);
    setDone(0);
  };

  const isDone = result && !result.problem;
  return (
    <Dialog
      open={open} title="Make invoices" onClose={() => { if (!busy) onClose(); }} onSubmit={isDone ? onClose : make}
      footer={isDone ? <Button type="submit" variant="primary">Close</Button> : (
        <>
          <Button type="submit" variant="primary" busy={busy} disabled={!toBill.length || book.load.status !== 'ready'}>{toBill.length ? `Make ${count(toBill.length, 'invoice')}` : 'Make invoices'}</Button>
          <Button disabled={busy} onClick={onClose}>Cancel</Button>
        </>
      )}
    >
      {busy && done > 0 && <p role="status">{count(done, 'invoice')} made so far. Keep this window open.</p>}
      {result?.problem && <Notice tone="bad">{result.problem}</Notice>}
      {isDone ? (
        <>
          <Notice tone="good">{count(result.created, 'invoice')} made for Term {term}, together {kes(result.billed)}.</Notice>
          {result.had > 0 && <p>{count(result.had, 'learner')} had an invoice for this term already.</p>}
          {result.nothing > 0 && <p>{count(result.nothing, 'learner')} got none, because there are no published fees for them in this term.</p>}
        </>
      ) : (
        <>
          <TermSelect every={null} value={form.term} onChange={(event) => set({ term: event.target.value })} />
          <ClassSelect schoolType={school.schoolType} label="For" value={form.who} onChange={(event) => set({ who: event.target.value, stream: EVERY })}>
            <option value={EVERY}>The whole school</option>
            {bands.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
          </ClassSelect>
          {streams.length > 0 && (
            <Field as="select" label="Stream" value={form.stream} onChange={(event) => set({ stream: event.target.value })}>
              <option value={EVERY}>All streams</option>
              {streams.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
            </Field>
          )}
          <Field label="To be paid by, if you want it on the invoice" type="date" min={dayOf()} value={form.due} onChange={(event) => set({ due: event.target.value })} />
          {book.load.status === 'ready' && (
            <p>
              {toBill.length ? <><strong>{count(toBill.length, 'learner')}</strong> will be billed for Term {term} of {year}, together <strong className="ui-nowrap">{kes(sum(toBill, (amount) => amount))}</strong>.</> : 'Nobody will be billed.'}
              {have.length > 0 && ` ${count(have.length, 'learner')} ${have.length === 1 ? 'has' : 'have'} an invoice for this term already.`}
              {nothing > 0 && ` For ${count(nothing, 'learner')} no fees are published in this term. See Fee structure.`}
            </p>
          )}
        </>
      )}
    </Dialog>
  );
}
