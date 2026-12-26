import { useState } from 'react';
import '../components/finance/finance.css';
import { get, saveProblem } from '../lib/saving';
import { supabase } from '../lib/supabase';
import { answer, useLoad } from '../lib/useLoad';
import { Button, Choice, Field, Notice, Section, Tabs, useAsk, useToast, Waiting } from '../ui';
import ChartOfAccounts from './ChartOfAccounts';

const TABS = [{ id: 'defaults', label: 'Year, receipts and payments' }, { id: 'accounts', label: 'Accounts' }];
const MODES = [
  { id: 'priority', label: 'The most important first', note: 'In the order of the voteheads in Fee structure. Tuition 2,000 and lunch 1,000 are owed: of 1,500, all goes to tuition.' },
  { id: 'percentage', label: 'Each its part', note: 'Shared out over everything that is owed. Tuition 2,000 and lunch 1,000 are owed: of 1,500, tuition gets 1,000 and lunch 500.' },
];
const receiptNo = (year, n) => `RCT-${year}-${String(n).padStart(6, '0')}`;

// Finance, Finance settings: what goes for the whole school, and the list of accounts.
export default function FinanceSettings({ school }) {
  const [tab, setTab] = useState('defaults');
  return (
    <div className="ui ui-page" data-department="finance">
      <Tabs label="Finance settings" tabs={TABS} value={tab} onChange={setTab}>
        {tab === 'accounts' ? <ChartOfAccounts school={school} /> : <Defaults school={school} />}
      </Tabs>
    </div>
  );
}

// Each choice is saved by itself, at once.
function Defaults({ school }) {
  const say = useToast();
  const thisYear = new Date().getFullYear();
  const [settings, setSettings] = useState({ allocation_mode: 'priority', working_year: null, current_term: null });
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');
  const load = useLoad(school.id, () => answer(supabase.from('fee_settings').select('allocation_mode, working_year, current_term').eq('school_id', school.id).maybeSingle()), (found) => { if (found) setSettings(found); });
  if (load.status !== 'ready') return <Waiting label="Loading the settings" rows={6} failed={load.status === 'failed'} onRetry={load.reload}>The settings did not load.</Waiting>;

  // Only what was changed is sent, so that it never puts back something that someone else chose.
  const save = async (values, done) => {
    const before = settings;
    setSettings({ ...settings, ...values });
    setSaving(true);
    setProblem('');
    try {
      const userId = (await supabase.auth.getSession()).data.session?.user.id || null;
      await get(supabase.from('fee_settings').upsert({ school_id: school.id, ...values, updated_at: new Date().toISOString(), updated_by: userId }, { onConflict: 'school_id' }));
      say(done);
    } catch (error) {
      setSettings(before);
      setProblem(saveProblem(error));
    }
    setSaving(false);
  };
  const number = (text) => (text ? Number(text) : null);
  const year = settings.working_year || thisYear;
  const years = [...new Set([thisYear + 1, thisYear, thisYear - 1, year])].sort((a, b) => b - a);

  return (
    <div className="ui-page">
      {problem && <Notice tone="bad">{problem}</Notice>}
      <Section title="The year and term you work in" description="The Finance pages open with them. Set the term when a new one begins.">
        <div className="ui-filters">
          <Field as="select" label="Year" disabled={saving} value={settings.working_year || ''} onChange={(event) => save({ working_year: number(event.target.value) }, event.target.value ? `The Finance pages open with ${event.target.value} now.` : 'The year follows the calendar now.')}>
            <option value="">By the calendar: {thisYear}</option>
            {years.map((one) => <option key={one} value={one}>{one}</option>)}
          </Field>
          <Field as="select" label="Term" disabled={saving} value={settings.current_term || ''} onChange={(event) => save({ current_term: number(event.target.value) }, event.target.value ? `Term ${event.target.value} is the working term now.` : 'The term follows the calendar now.')}>
            <option value="">By the calendar</option>
            {[1, 2, 3].map((term) => <option key={term} value={term}>Term {term}</option>)}
          </Field>
        </div>
      </Section>
      <Section title="When a payment does not cover everything" description="Which voteheads it clears. You can choose otherwise for one payment.">
        <div className="ui-choices" role="group" aria-label="When a payment does not cover everything">
          {MODES.map(({ id, ...one }) => <Choice key={id} type="radio" name="mode" {...one} disabled={saving} checked={settings.allocation_mode === id} onChange={() => save({ allocation_mode: id }, 'New payments are shared out like that.')} />)}
        </div>
      </Section>
      <ReceiptNumbers key={year} school={school} year={year} />
    </div>
  );
}

function ReceiptNumbers({ school, year }) {
  const say = useToast();
  const ask = useAsk();
  const [next, setNext] = useState(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState('');
  const [problem, setProblem] = useState('');
  const load = useLoad(`${school.id} ${year}`, () => answer(supabase.rpc('get_next_receipt_no', { p_school_id: school.id, p_year: year })), setNext);

  const save = async (event) => {
    event.preventDefault();
    const typed = text.trim();
    const to = Number(typed);
    if (!/^\d{1,6}$/.test(typed) || to < 1) { setWrong('Type a whole number, such as 251'); return; }
    if (next && to < next) { setWrong(`It can only go up: ${receiptNo(year, next)} is the next one`); return; }
    if (!await ask({ title: `Go on from ${receiptNo(year, to)}?`, action: 'Go on from there', body: 'The next receipt gets this number. It cannot go back to a lower one afterwards.' })) return;
    setBusy(true);
    setProblem('');
    try {
      const done = await get(supabase.rpc('set_receipt_counter', { p_school_id: school.id, p_year: year, p_next_no: to }));
      setNext(done.next_no);
      setText('');
      say(`The next receipt is ${receiptNo(year, done.next_no)}.`);
    } catch (error) {
      setProblem(saveProblem(error));
    }
    setBusy(false);
  };

  return (
    <Section title={`Receipt numbers of ${year}`} description="Each payment gets the next number by itself. To go on from a paper receipt book, set where to start.">
      {problem && <Notice tone="bad">{problem}</Notice>}
      {load.status !== 'ready' ? <Waiting label="Loading the next number" rows={1} failed={load.status === 'failed'} onRetry={load.reload}>The next number did not load.</Waiting> : (
        <>
          <p>The next receipt is <strong className="ui-nowrap">{next ? receiptNo(year, next) : '–'}</strong>.</p>
          <form className="fi-next" noValidate onSubmit={save}>
            <Field label="Go on from number" inputMode="numeric" autoComplete="off" error={wrong || undefined} disabled={busy} value={text} onChange={(event) => { setText(event.target.value); setWrong(''); }} />
            <Button type="submit" busy={busy} disabled={!text.trim()}>Set</Button>
          </form>
        </>
      )}
    </Section>
  );
}
