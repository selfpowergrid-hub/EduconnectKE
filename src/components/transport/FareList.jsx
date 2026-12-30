import { useState } from 'react';
import { Bus, ReceiptText } from 'lucide-react';
import './transport.css';
import { AT_ONCE, changeInWords, fareSheet, isCharged, isReady, isWaiting, left, missing, standing, sumInWords, termInWords } from '../../lib/busFares';
import { className, count, kes } from '../../lib/format';
import { total } from '../../lib/library';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useSendId } from '../../lib/useSendId';
import { Badge, Button, Field, Notice, useAsk, useToast } from '../../ui';
import Listing from '../common/Listing';
import SheetButtons from '../common/SheetButtons';
import { AmountWindow, LetOffWindow } from './FareWindow';

// Everyone on a bus with their fare for a term, and how it stands.
//   data     from get_transport_fares()
//   mayEdit  puts fares on the invoices: for Finance. Transport sees who has paid, and changes nothing
export default function FareList({ school, data, mayEdit = false, start = 'all', onSaved }) {
  const say = useToast();
  const ask = useAsk();
  const [bus, setBus] = useState('');
  const [ticked, setTicked] = useState([]);
  const [open, setOpen] = useState(null); // { amount: a learner } or { off: learners }
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState('');
  const [idFor, arrived] = useSendId();
  const buses = [...new Set(data.learners.map((one) => one.bus).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  const rows = bus ? data.learners.filter((one) => one.bus === bus) : data.learners;
  const ready = rows.filter(isReady).slice(0, AT_ONCE);
  const chosen = rows.filter((one) => isWaiting(one) && ticked.includes(one.id));
  const toCharge = chosen.filter((one) => !missing(one));
  const isAll = ready.length > 0 && ready.every((one) => ticked.includes(one.id));
  const sum = total(toCharge, (one) => Number(one.fare));
  const term = { p_year: data.year, p_term: data.term };
  const tick = (ids) => { setProblem(''); setTicked(ids); };
  const act = async (name, send, done) => {
    setBusy(name);
    setProblem('');
    try {
      const answer = await send();
      arrived();
      setTicked([]);
      await onSaved();
      say(done(answer));
    } catch (error) {
      if (error.hint === 'changed') await onSaved();
      setProblem(saveProblem(error));
    }
    setBusy('');
  };
  const charge = async () => {
    const lines = toCharge.map((one) => ({ student_id: one.id, amount: Number(one.fare), fare: Number(one.fare), was: null, twice: !!one.twice })).sort((a, b) => a.student_id.localeCompare(b.student_id));
    const twice = toCharge.filter((one) => one.twice);
    if (!await ask({
      title: `Charge the bus fare to ${count(toCharge.length, 'learner')}?`, action: 'Charge',
      body: `Each gets a line “Bus fare” on the invoice of ${termInWords(data)}: ${kes(sum)} in all. Parents see it in their portal and on the statement.${twice.length ? ` ${twice.length === 1 ? `${twice[0].name} pays` : `${twice.length} of them pay`} for transport on that invoice already, and would pay both.` : ''}`,
    })) return;
    const values = { ...term, p_lines: lines };
    act('charge', () => get(supabase.rpc('charge_transport_fares', { p_school_id: school.id, p_id: idFor(values), ...values })), (n) => `${kes(sum)} charged to ${count(n, 'learner')}.`);
  };
  const takeOff = async (one) => {
    if (isCharged(one) && !await ask({ title: `Take ${kes(one.amount)} off for ${one.name}?`, action: 'Take it off', body: `The line “Bus fare” goes from ${one.invoice_no || 'the invoice'}. What was paid for it goes to what they still owe, or waits for the next invoice.` })) return;
    act(one.id, () => get(supabase.rpc('take_off_transport_fare', { p_school_id: school.id, ...term, p_student_id: one.id })), () => (isCharged(one) ? `${kes(one.amount)} taken off for ${one.name}.` : `${one.name} can be charged again.`));
  };
  const filter = {
    label: 'Show', start,
    options: {
      all: { name: 'Everyone' },
      waiting: { name: 'Not charged yet', test: isWaiting, none: 'Everyone is charged, or does not pay.' },
      unpaid: { name: 'Not paid in full', test: (one) => left(one) > 0, sort: (a, b) => left(b) - left(a), none: 'Whoever was charged has paid.' },
      paid: { name: 'Paid', test: (one) => isCharged(one) && left(one) <= 0, none: 'Nobody has paid it all yet.' },
      changed: { name: 'Rides another way now', test: (one) => !!one.changed, none: 'Everyone rides as they were charged for.' },
      missing: { name: 'Cannot be charged yet', test: (one) => !!missing(one), none: 'Nothing is missing.' },
      excused: { name: 'Do not pay', test: (one) => one.outcome === 'excused', none: 'Everyone pays.' },
    },
  };
  const buttons = (one) => (
    <span className="tr-fare-buttons">
      {isCharged(one) && <Button small variant={one.changed ? 'secondary' : 'quiet'} disabled={!!busy} onClick={() => setOpen({ amount: one })}>Change<span className="sr-only"> what {one.name} pays</span></Button>}
      <Button small variant="quiet" busy={busy === one.id} disabled={!!busy} onClick={() => takeOff(one)}>{isCharged(one) ? 'Take it off' : 'They pay it'}<span className="sr-only">, {one.name}</span></Button>
    </span>
  );
  return (
    <>
      <Listing
        title="Learners on the buses" rows={rows} textOf={(one) => `${one.name} ${one.adm_no} ${one.bus || ''} ${one.what || ''} ${one.invoice_no || ''}`} placeholder="Name, number or stop" filter={filter}
        first={buses.length > 1 && <Field as="select" label="Bus" value={bus} disabled={!!busy} onChange={(event) => { tick([]); setBus(event.target.value); }}><option value="">Every bus</option>{buses.map((one) => <option key={one}>{one}</option>)}</Field>}
        describe={sumInWords}
        actions={(found) => <>{mayEdit && ready.length > 1 && <Button disabled={!!busy} onClick={() => tick(isAll ? [] : ready.map((one) => one.id))}>{isAll ? 'Untick all' : `Tick all ${ready.length} to charge`}</Button>}<SheetButtons school={school} disabled={!found.length} sheet={() => fareSheet(found, data, bus)} /></>}
        empty={{ icon: Bus, title: 'Nobody has a seat on a bus', text: 'Learners show here once Transport has given them a seat, in Bus lists.' }}
        columns={[
          {
            key: 'name', label: 'Learner', render: (one) => {
              const who = <span><strong>{one.name}</strong><span className="ui-small">{[one.adm_no, className(one.level_id, one.stream)].filter(Boolean).join(', ')}</span><span className="ui-small ui-phone-only">{[one.bus, isCharged(one) ? one.was_what : one.what].filter(Boolean).join(', ')}</span></span>;
              return mayEdit && isWaiting(one) ? <label className="tr-tick"><input type="checkbox" disabled={!!busy} checked={ticked.includes(one.id)} onChange={() => tick(ticked.includes(one.id) ? ticked.filter((id) => id !== one.id) : [...ticked, one.id])} />{who}</label> : who;
            },
          },
          { key: 'what', label: 'How they ride', isWide: true, render: (one) => <>{(isCharged(one) ? one.was_what : one.what) || 'No stop yet'}<span className="ui-small">{one.bus || 'No seat now'}</span></> },
          { key: 'fare', label: 'Fare', align: 'right', render: (one) => (isCharged(one) ? <span className="tr-nowrap">{kes(one.amount)}</span> : one.outcome || one.fare === null ? <span className="ui-small">None</span> : <span className="tr-nowrap">{kes(one.fare)}</span>) },
          {
            key: 'state', label: 'How it stands', render: (one) => {
              const { label, tone, note } = standing(one);
              return <><Badge tone={tone}>{label}</Badge>{note && <span className="ui-small">{note}</span>}{one.changed && <span className="ui-small ui-warn">{changeInWords(one)}</span>}{mayEdit && one.outcome && buttons(one)}</>;
            },
          },
        ]}
      />
      {(chosen.length > 0 || problem) && (
        <div className="ui-savebar">
          {toCharge.length > 0 && <Button variant="primary" icon={ReceiptText} busy={busy === 'charge'} disabled={!!busy || toCharge.length > AT_ONCE} onClick={charge}>Charge {count(toCharge.length, 'learner')}</Button>}
          {chosen.length === 1 && chosen[0].invoice_no && <Button disabled={!!busy} onClick={() => setOpen({ amount: chosen[0] })}>Another amount</Button>}
          {chosen.length > 0 && <Button disabled={!!busy} onClick={() => setOpen({ off: chosen })}>{chosen.length === 1 ? 'Does not pay' : 'They do not pay'}</Button>}
          {chosen.length > 0 && <Button disabled={!!busy} onClick={() => tick([])}>Untick them</Button>}
          {problem ? <Notice tone="bad">{problem}</Notice> : <span className="ui-warn">{toCharge.length ? `${kes(sum)}, not charged yet` : `${standing(chosen[0]).label}: the fare cannot go on the invoice yet`}</span>}
        </div>
      )}
      {open?.amount && <AmountWindow one={open.amount} {...{ data, school, onSaved }} onClose={() => { setOpen(null); setTicked([]); }} />}
      {open?.off && <LetOffWindow learners={open.off} {...{ data, school }} onClose={() => setOpen(null)} onSaved={async () => { setTicked([]); await onSaved(); }} />}
    </>
  );
}
