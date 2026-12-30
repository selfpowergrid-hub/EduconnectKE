import { useState } from 'react';
import { ReceiptText, Trophy } from 'lucide-react';
import './finance.css';
import Listing from '../common/Listing';
import SheetButtons from '../common/SheetButtons';
import { amountOf } from '../../lib/feeWork';
import { className, count, kes, longDate } from '../../lib/format';
import { total } from '../../lib/library';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { useSendId } from '../../lib/useSendId';
import { useUnsaved } from '../../lib/useUnsaved';
import { useWindow } from '../../lib/useWindow';
import { PageLink } from '../../shell/Menus';
import { Badge, Button, Dialog, EmptyState, Field, Notice, Section, useAsk, useToast, Waiting } from '../../ui';

const key = ({ year, term }) => `${year}-${term}`;

// The fee of a sport for a term, and who in its squads was charged it. Each charge is a line on the
// invoice of that term.
export default function SportFees({ school, access }) {
  const say = useToast();
  const ask = useAsk();
  const mayEdit = access.can('finance.edit');
  const [term, setTerm] = useState(null); // { year, term }, or null: the one of the invoices now
  const [data, setData] = useState(null);
  const load = useLoad(`${school.id} ${term ? key(term) : ''}`, () => get(supabase.rpc('get_sports_fees', { p_school_id: school.id, p_year: term?.year ?? null, p_term: term?.term ?? null })), setData);
  const [chosenSport, setSport] = useState('');
  const [ticked, setTicked] = useState([]);
  const [excusing, setExcusing] = useState(false);
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState('');
  const [idFor, arrived] = useSendId();
  const isHere = data && (!term || key(term) === key(data));
  if (!isHere) return <Waiting label="Loading the sport fees" rows={8} failed={load.status === 'failed'} onRetry={load.reload}>The sport fees did not load.</Waiting>;

  const { year } = data;
  const terms = [year - 1, year, year + 1].flatMap((y) => [1, 2, 3].map((t) => ({ year: y, term: t }))).filter((one) => Math.abs(one.year * 3 + one.term - data.now.year * 3 - data.now.term) <= 3 || key(one) === key(data));
  const sport = data.sports.find((one) => one.id === chosenSport) || data.sports.find((one) => one.amount && one.athletes.some((who) => !who.outcome)) || data.sports.find((one) => one.amount) || data.sports[0];
  const change = (what) => { setTicked([]); setProblem(''); what(); };
  const pickers = (
    <>
      <Field as="select" label="Term" value={key(data)} disabled={!!busy} onChange={(event) => { const [y, t] = event.target.value.split('-').map(Number); change(() => setTerm({ year: y, term: t })); }}>
        {terms.map((one) => <option key={key(one)} value={key(one)}>Term {one.term} {one.year}{key(one) === key(data.now) ? ' (now)' : ''}</option>)}
      </Field>
      {sport && (
        <Field as="select" label="Sport" value={sport.id} disabled={!!busy} onChange={(event) => { const { value } = event.target; change(() => setSport(value)); }}>
          {data.sports.map((one) => <option key={one.id} value={one.id}>{one.name}{one.amount ? `, ${kes(one.amount)}` : ', no fee'}</option>)}
        </Field>
      )}
    </>
  );
  if (!sport) return <><div className="ui-filters">{pickers}</div><EmptyState icon={Trophy} title="No squads yet">Sport fees are for the learners in the squads. When Sports has made its squads, they show here.</EmptyState></>;

  const where = { p_sport_id: sport.id, p_year: data.year, p_term: data.term };
  const rows = sport.athletes.map((one) => ({ ...one, id: one.student_id }));
  const ready = rows.filter((one) => !one.outcome && one.invoice && one.squads);
  const waiting = rows.filter((one) => !one.outcome);
  const without = waiting.filter((one) => !one.invoice).length;
  const chosen = waiting.filter((one) => ticked.includes(one.id));
  const toCharge = chosen.filter((one) => one.invoice);
  const charged = rows.filter((one) => one.outcome === 'charged');
  const isAll = ready.length > 0 && ready.every((one) => ticked.includes(one.id));
  const act = async (name, send, done) => {
    setBusy(name);
    setProblem('');
    try {
      const answer = await send();
      arrived();
      setTicked([]);
      await load.reload();
      say(done(answer));
    } catch (error) {
      if (error.hint === 'changed') await load.reload();
      setProblem(saveProblem(error));
    }
    setBusy('');
  };
  const charge = async () => {
    const values = { ...where, p_amount: sport.amount, p_student_ids: toCharge.map((one) => one.id).sort() };
    if (!await ask({ title: `Charge ${kes(sport.amount)} to ${count(toCharge.length, 'learner')}?`, action: 'Charge', body: `“Sport fee: ${sport.name}” becomes a line on the invoice of each for Term ${data.term} of ${data.year}: ${kes(sport.amount * toCharge.length)} in all. Parents see it in their portal and on the statement.` })) return;
    act('charge', () => get(supabase.rpc('charge_sport_fee', { p_school_id: school.id, p_id: idFor(values), ...values })), (n) => `${kes(sport.amount)} charged to ${count(n, 'learner')}.`);
  };
  const takeOff = async (one) => {
    if (one.outcome === 'charged' && !await ask({ title: `Take ${kes(one.amount)} off for ${one.name}?`, action: 'Take it off', body: `The line “Sport fee: ${sport.name}” goes from ${one.invoice_no || 'the invoice'}. What was paid for it goes to what they still owe, or waits for the next invoice.` })) return;
    act(one.id, () => get(supabase.rpc('take_off_sport_fee', { p_school_id: school.id, ...where, p_student_id: one.id })), () => (one.outcome === 'charged' ? `${kes(one.amount)} taken off for ${one.name}.` : `${one.name} can be charged again.`));
  };
  const filter = {
    label: 'Show', start: 'all',
    options: {
      all: { name: 'Everyone' }, waiting: { name: 'Not charged yet', test: (one) => !one.outcome, none: 'Everyone is charged, or does not pay.' }, charged: { name: 'Charged', test: (one) => one.outcome === 'charged', none: 'Nobody is charged yet.' },
      excused: { name: 'Do not pay', test: (one) => one.outcome === 'excused', none: 'Everyone pays.' }, quit: { name: 'Charged, and no longer in a squad', test: (one) => one.outcome === 'charged' && !one.squads, none: 'Whoever was charged is still in a squad.' },
    },
  };
  const stateOf = (one) => (one.outcome === 'charged' ? <Badge tone="good">Charged</Badge> : one.outcome === 'excused' ? <Badge>Does not pay</Badge> : one.invoice ? <Badge tone="warn">Not charged</Badge> : <Badge tone="bad">No invoice</Badge>);
  const moreOf = (one) => (one.outcome === 'charged' ? `${kes(one.amount)} on ${one.invoice_no || 'an invoice'}, ${longDate(one.day)}` : one.outcome === 'excused' ? one.reason : !one.invoice ? `For Term ${data.term} of ${data.year}` : '');
  const sheet = (found) => () => ({
    title: `Sport fee, ${sport.name}, Term ${data.term} of ${data.year}`, name: `Sport fee ${sport.name}`, headings: ['Name', 'Adm. no.', 'Class', 'Squad', 'How it stands', 'Invoice', 'Amount'],
    rows: [...found.map((one) => [one.name, one.adm_no, className(one.level_id, one.stream), one.squads, one.outcome === 'charged' ? 'Charged' : one.outcome === 'excused' ? `Does not pay: ${one.reason}` : 'Not charged', one.invoice_no || '', one.outcome === 'charged' ? one.amount : null]),
      ['Together', '', '', '', '', '', total(found.filter((one) => one.outcome === 'charged'), (one) => one.amount)]],
  });
  return (
    <>
      <div className="ui-filters">{pickers}</div>
      {load.status === 'failed' && <Waiting failed onRetry={load.reload}>The list did not load again, so what you see may be old.</Waiting>}
      <FeeOf key={`${sport.id} ${key(data)} ${sport.amount}`} {...{ sport, data, where, school, mayEdit }} hasCharges={charged.length > 0} onSaved={load.reload} />
      <Listing
        key={sport.id} title={`Learners in ${sport.name}`} rows={rows} textOf={(one) => `${one.name} ${one.adm_no} ${one.squads} ${one.invoice_no || ''}`} placeholder="Name, number or squad" filter={filter}
        describe={() => `${charged.length} of ${rows.length} charged${charged.length ? `, ${kes(total(charged, (one) => one.amount))} in all` : ''}.`}
        actions={(found) => <>{mayEdit && sport.amount && ready.length > 1 && <Button disabled={!!busy} onClick={() => { setProblem(''); setTicked(isAll ? [] : ready.map((one) => one.id)); }}>{isAll ? 'Untick all' : `Tick all ${ready.length} to charge`}</Button>}<SheetButtons school={school} disabled={!found.length} sheet={sheet(found)} /></>}
        empty={{ icon: Trophy, title: 'No learner in this sport', text: 'Learners show here once they are in a squad.' }}
        columns={[
          {
            key: 'name', label: 'Learner', render: (one) => {
              const who = <span><strong>{one.name}</strong><span className="ui-small">{[one.adm_no, className(one.level_id, one.stream)].filter(Boolean).join(', ')}</span><span className="ui-small ui-phone-only">{one.squads || 'Not in a squad now'}</span>{one.scholarship && <Badge tone="info">Sports scholarship: {one.scholarship}</Badge>}</span>;
              return mayEdit && !one.outcome ? <label className="sp-tick"><input type="checkbox" disabled={!!busy} checked={ticked.includes(one.id)} onChange={() => { setProblem(''); setTicked((was) => (was.includes(one.id) ? was.filter((id) => id !== one.id) : [...was, one.id])); }} />{who}</label> : who;
            },
          },
          { key: 'squads', label: 'Squad', isWide: true, render: (one) => one.squads || <span className="ui-warn">Not in a squad now</span> },
          { key: 'state', label: 'How it stands', render: (one) => <>{stateOf(one)}<span className="ui-small">{moreOf(one)}</span>{mayEdit && one.outcome && <span className="fi-under"><Button small variant="quiet" busy={busy === one.id} disabled={!!busy} onClick={() => takeOff(one)}>{one.outcome === 'charged' ? 'Take it off' : 'They pay it'}<span className="sr-only">, {one.name}</span></Button></span>}</> },
        ]}
      />
      {without > 0 && sport.amount && <Notice tone="warn">{count(without, 'learner has', 'learners have')} no invoice for Term {data.term} of {data.year}, so the fee cannot go on it yet. <PageLink page={access.find('fee-invoices')} className="ui-link">Make the invoices</PageLink></Notice>}
      {(chosen.length > 0 || problem) && (
        <div className="ui-savebar">
          {toCharge.length > 0 && sport.amount && <Button variant="primary" icon={ReceiptText} busy={busy === 'charge'} disabled={!!busy} onClick={charge}>Charge {count(toCharge.length, 'learner')}</Button>}
          {chosen.length > 0 && <Button disabled={!!busy} onClick={() => setExcusing(true)}>{chosen.length === 1 ? 'Does not pay' : 'They do not pay'}</Button>}
          {chosen.length > 0 && <Button disabled={!!busy} onClick={() => setTicked([])}>Untick them</Button>}
          {problem ? <Notice tone="bad">{problem}</Notice> : <span className="ui-warn">{!sport.amount ? 'Set the fee first, to charge it' : `${kes(sport.amount * toCharge.length)}, not charged yet`}</span>}
        </div>
      )}
      {excusing && <ExcuseWindow learners={chosen} {...{ sport, data, where, school }} onClose={() => setExcusing(false)} onSaved={async () => { setTicked([]); await load.reload(); }} />}
    </>
  );
}

// What the sport costs for this term.
function FeeOf({ sport, data, where, school, mayEdit, hasCharges, onSaved }) {
  const say = useToast();
  const was = sport.amount ? String(sport.amount) : '';
  const [text, setText] = useState(was);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState('');
  useUnsaved(text.trim() !== was);
  const amount = text.trim() ? amountOf(text) : null;
  const save = async (event) => {
    event.preventDefault();
    if (text.trim() && !(amount > 0)) { setWrong('Type an amount, or leave it empty for no fee.'); return; }
    setBusy(true);
    try {
      await get(supabase.rpc('save_sport_fee', { p_school_id: school.id, ...where, p_amount: amount }));
      await onSaved();
      say(amount ? `${sport.name} costs ${kes(amount)} in Term ${data.term}.` : `${sport.name} has no fee in Term ${data.term}.`);
    } catch (error) {
      setWrong(saveProblem(error));
    }
    setBusy(false);
  };
  if (!mayEdit) return <Section title={`Fee for ${sport.name}`}><p>{sport.amount ? `${kes(sport.amount)} for Term ${data.term} of ${data.year}.` : `No fee for Term ${data.term} of ${data.year}.`}</p></Section>;
  return (
    <Section title={`Fee for ${sport.name}, Term ${data.term} of ${data.year}`} description={hasCharges ? 'A new amount is for those who are charged from now on. What was charged stays as it is.' : 'It goes on the invoice of each learner whom you tick below.'}>
      <form className="fi-fee" onSubmit={save} noValidate>
        <Field label="Amount for the term (KES)" inputMode="decimal" autoComplete="off" hint={sport.amount ? undefined : 'Leave it empty when this sport costs nothing extra.'} value={text} error={wrong || undefined} onChange={(event) => { setText(event.target.value); setWrong(''); }} />
        <Button type="submit" busy={busy} disabled={text.trim() === was}>Save the fee</Button>
      </form>
    </Section>
  );
}

// Some learners do not pay it, for a reason.
function ExcuseWindow({ learners, sport, data, where, school, onClose, onSaved }) {
  const say = useToast();
  const [idFor, arrived] = useSendId();
  const { form, box, wrong, busy, close, save } = useWindow({ open: true, onClose, start: { reason: '' } });
  const send = () => {
    const values = { ...where, p_student_ids: learners.map((one) => one.id).sort(), p_reason: form.reason.trim() };
    save({
      found: { ...(!form.reason.trim() && { reason: 'Say why.' }) },
      send: () => get(supabase.rpc('excuse_sport_fee', { p_school_id: school.id, p_id: idFor(values), ...values })).catch(async (error) => { if (error.hint === 'changed') await onSaved(); throw error; }),
      done: async () => { arrived(); await onSaved(); say(learners.length === 1 ? `${learners[0].name} does not pay it.` : `${count(learners.length, 'learner')} do not pay it.`); onClose(); },
    });
  };
  return (
    <Dialog
      open title={learners.length === 1 ? `${learners[0].name} does not pay` : `${learners.length} learners do not pay`} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>Save</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <p>The fee for {sport.name} in Term {data.term} of {data.year}. It can be undone later.</p>
      <Field label="Why" placeholder="Such as a sports scholarship" maxLength={200} {...box('reason')} />
    </Dialog>
  );
}
