import { useState } from 'react';
import { ReceiptText } from 'lucide-react';
import './finance.css';
import '../library/library.css';
import Listing from '../common/Listing';
import SheetButtons from '../common/SheetButtons';
import ChargeLossWindow from './ChargeLossWindow';
import { amountOf } from '../../lib/feeWork';
import { byClassOnPaper, classOfLoss, inOrder } from '../../lib/followUp';
import { count, dayOf, kes, longDate, money } from '../../lib/format';
import { total } from '../../lib/library';
import { printList, shortDay } from '../../lib/printLibrary';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { useSendId } from '../../lib/useSendId';
import { useUnsaved } from '../../lib/useUnsaved';
import { PageLink } from '../../shell/Menus';
import { Button, EmptyState, Field, Notice, Section, Table, useAsk, useToast, Waiting } from '../../ui';

const Who = ({ loss, onOpen }) => <>{onOpen ? <button type="button" className="ui-link" onClick={() => onOpen(loss)}>{loss.name}</button> : loss.name}<span className="ui-small">{[loss.adm_no, classOfLoss(loss)].filter(Boolean).join(', ')}</span></>;
const Thing = ({ loss }) => <>{loss.title}<span className="ui-small lb-number">{[loss.number, loss.how === 'worn_out' && 'came back damaged'].filter(Boolean).join(', ')}</span></>;
const nameOf = (loss) => loss.number || loss.title;

// What a department asks Finance to charge for something that was lost, and charges for what was found
// again. For library books (src/pages/LostBookCharges.jsx) and sports kit (src/pages/SportsCharges.jsx), and
// for what the store gave to a learner who pays for it (src/pages/GoodsAndFees.jsx).
//   of  how it is called, and the functions of the database: see those pages
export default function LossCharges({ school, access, of }) {
  const { many, idName = 'loan_id' } = of;
  const say = useToast();
  const ask = useAsk();
  const mayEdit = access.can('finance.edit');
  const [data, setData] = useState(null); // { year, term, rows, logo }
  const load = useLoad(school.id, async () => {
    const [found, info] = await Promise.all([
      get(supabase.rpc(of.reads, { p_school_id: school.id })),
      supabase.from('school_information').select('logo_url').eq('school_id', school.id).maybeSingle(), // the paper is good without it
    ]);
    return { ...found, rows: found.rows.map(of.row), logo: info.data?.logo_url };
  }, setData);
  const [ticked, setTicked] = useState([]);
  const [amounts, setAmounts] = useState({}); // loan: what was typed in place of the amount that was asked
  const [viewed, setViewed] = useState({ turn: 0 });
  const [idFor, arrived] = useSendId();
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState('');
  const isTyped = (loss) => amounts[loss.id] !== undefined && amounts[loss.id] !== String(loss.amount);
  useUnsaved((data?.rows || []).some(isTyped));

  const rows = data?.rows || [];
  const waiting = rows.filter((one) => one.state === 'to_charge');
  const back = rows.filter((one) => one.state === 'charge_back');
  const charged = rows.filter((one) => one.state === 'charged');
  const typed = (loss) => amounts[loss.id] ?? String(loss.amount);
  const isGood = (loss) => amountOf(typed(loss)) > 0;
  const chosen = waiting.filter((one) => one.invoice && ticked.includes(one.id));
  const without = waiting.filter((one) => !one.invoice).length;
  const ready = waiting.filter((one) => one.invoice);
  const isAll = ready.length > 0 && chosen.length === ready.length;
  const open = (loss) => setViewed((was) => ({ turn: was.turn + 1, id: loss.id, isOpen: true }));
  const loss = rows.find((one) => one.id === viewed.id);
  const act = async (name, send, done) => {
    setBusy(name);
    setProblem('');
    try {
      const answer = await send();
      arrived();
      setTicked([]);
      setAmounts({});
      say(done(answer));
      await load.reload();
    } catch (error) {
      if (error.hint === 'changed') await load.reload();
      setProblem(saveProblem(error));
    }
    setBusy('');
  };

  const charge = async () => {
    const lines = chosen.map((one) => ({ [idName]: one.id, amount: amountOf(typed(one)) }));
    const sum = total(lines, (one) => one.amount);
    if (!await ask({ title: `Charge ${kes(sum)} for ${many(lines.length)}?`, action: 'Charge', body: `${of.each} becomes a line on the invoice of its learner for Term ${data.term} of ${data.year}. Parents see it in their portal and on the statement.` })) return;
    act('charge', () => get(supabase.rpc(of.charges, { p_school_id: school.id, p_id: idFor(lines), p_lines: lines })), (answer) => `${many(answer.done)} charged on ${count(answer.invoices, 'invoice')}.`);
  };
  const takeOff = async (one) => {
    if (!await ask({ title: `Take ${kes(one.amount)} off?`, action: 'Take it off', body: `“${one.title}” of ${one.name} ${of.wasBack || 'was found on'} ${longDate(one.found_on)}. The line goes from ${one.invoice_no || 'the invoice'}. What was paid for it goes to what they still owe, or waits for the next invoice.` })) return;
    act(one.id, () => get(supabase.rpc(of.takesOff, { p_school_id: school.id, [`p_${idName}`]: one.id })), () => `${kes(one.amount)} taken off for ${one.name}.`);
  };

  const invoicePage = access.find('fee-invoices');
  return (
    <>
      {load.status === 'failed' && <Waiting failed onRetry={load.reload}>{data ? 'The list did not load again, so what you see may be old.' : `${of.title} did not load.`}</Waiting>}
      {!data ? load.status !== 'failed' && <Waiting label={of.isGoods ? 'Loading what was given out' : 'Loading what was lost'} rows={8} /> : (
        <>
          <Section
            title="To charge" description={waiting.length > 0 && `${many(waiting.length)}, ${kes(total(waiting, (one) => one.amount))} in all. ${of.department} asks for it. They go on the invoices of Term ${data.term}, ${data.year}.`}
            actions={mayEdit && ready.length > 1 && <Button disabled={!!busy} onClick={() => { setProblem(''); setTicked(isAll ? [] : ready.map((one) => one.id)); }}>{isAll ? 'Untick all' : `Tick all ${ready.length}`}</Button>}
          >
            {without > 0 && <Notice tone="warn">{many(without)} cannot be charged yet, because the learner has no invoice for Term {data.term} of {data.year}. <PageLink page={invoicePage} className="ui-link">Make the invoices</PageLink></Notice>}
            {!waiting.length ? <EmptyState icon={ReceiptText} title="Nothing to charge">When {of.inText} asks a family to pay for {of.one}, it comes here.</EmptyState> : (
              <Table
                label="To charge" rows={waiting}
                columns={[
                  {
                    key: 'name', label: 'Learner', render: (one) => (
                      <span className="lb-choose">
                        {mayEdit && <input type="checkbox" aria-label={`Charge ${one.name} for ${nameOf(one)}`} checked={!!one.invoice && ticked.includes(one.id)} disabled={!one.invoice || !!busy} onChange={(event) => { const { checked } = event.target; setProblem(''); setTicked((was) => (checked ? [...was, one.id] : was.filter((id) => id !== one.id))); }} />}
                        <span><Who loss={one} onOpen={open} /><span className="ui-small ui-phone-only">{[one.title, one.number].filter(Boolean).join(', ')}</span>{!one.invoice && <span className="ui-small lb-few">No invoice for Term {data.term}</span>}</span>
                      </span>
                    ),
                  },
                  { key: 'title', label: of.thing, isWide: true, render: (one) => <Thing loss={one} /> },
                  { key: 'asked', label: 'Asked for', isWide: true, render: (one) => <>{longDate(one.day)}<span className="ui-small">{[one.asked_by && `by ${one.asked_by}`, one.note].filter(Boolean).join('. ')}</span></> },
                  {
                    key: 'amount', label: 'Amount', align: 'right', render: (one) => (mayEdit && one.invoice
                      ? <div className="lb-amount"><Field label={`Amount for ${nameOf(one)} of ${one.name}`} inputMode="decimal" autoComplete="off" disabled={!!busy} value={typed(one)} error={isGood(one) ? undefined : 'Type an amount.'} onChange={(event) => { const { value } = event.target; setProblem(''); setAmounts((was) => ({ ...was, [one.id]: value })); setTicked((was) => (was.includes(one.id) ? was : [...was, one.id])); }} /></div>
                      : money(one.amount)),
                  },
                ]}
              />
            )}
          </Section>
          {back.length > 0 && (
            <Section title={of.backTitle || 'Found again, and still charged'} description={`${of.back} Take the charge off, so that the family does not pay for it.`}>
              <Table
                label={of.backTitle || 'Found again, and still charged'} rows={back}
                columns={[
                  { key: 'name', label: 'Learner', render: (one) => <Who loss={one} /> },
                  { key: 'title', label: of.thing, render: (one) => <><Thing loss={one} /><span className="ui-small">{of.cameBack || 'Found on'} {longDate(one.found_on)}</span></> },
                  { key: 'invoice', label: 'Invoice', isWide: true, render: (one) => one.invoice_no },
                  { key: 'amount', label: 'Amount', align: 'right', render: (one) => <>{money(one.amount)}{mayEdit && <span className="fi-under"><Button small busy={busy === one.id} disabled={!!busy} onClick={() => takeOff(one)}>Take it off<span className="sr-only"> for {one.name}</span></Button></span>}</> },
                ]}
              />
            </Section>
          )}
          <Listing
            title={`Charged in ${dayOf().slice(0, 4)}`} label="Charged" rows={charged} placeholder={`Name, ${of.thing.toLowerCase()} or invoice number`}
            textOf={(one) => [one.name, one.adm_no, classOfLoss(one), one.title, one.number, one.invoice_no].join(' ')}
            describe={(some) => `${many(some.length)}, ${kes(total(some, (one) => one.amount))} in all.`}
            actions={(some) => (
              <SheetButtons
                school={school} disabled={!some.length} sheet={() => ({
                  name: `${of.title} charged`, headings: ['Learner', 'Admission number', 'Class', of.thing, ...(of.isNumbered ? ['Number'] : []), 'Charged on', 'By', 'Invoice', 'Amount'],
                  rows: [...some.map((one) => [one.name, one.adm_no, classOfLoss(one), one.title, ...(of.isNumbered ? [one.number] : []), one.day, one.by, one.invoice_no, one.amount]), ['Together', '', '', '', '', '', '', ...(of.isNumbered ? [''] : []), total(some, (one) => one.amount)]],
                  onPrint: () => printList({
                    school, logo: data.logo, corner: 'Finance', title: `${of.title} charged in ${dayOf().slice(0, 4)}`, about: `${many(some.length)}, ${kes(total(some, (one) => one.amount))} in all.`, isCounted: true, sign: ['Accounts office (name, sign, date)', 'Head of institution (sign, stamp)'],
                    rows: byClassOnPaper(inOrder(some), (group) => `${many(group.length)}, ${kes(total(group, (one) => one.amount))}`, classOfLoss), all: { sum: 'Together', amount: total(some, (one) => one.amount) },
                    columns: [
                      { label: 'Learner', value: (one) => one.name, under: (one) => one.adm_no },
                      { label: of.thing, value: (one) => one.title, under: (one) => one.number },
                      { label: 'Charged on', value: (one) => shortDay(one.day), under: (one) => one.by && `by ${one.by}` },
                      { label: 'Invoice', is: 'code', value: (one) => one.invoice_no },
                      { label: 'Amount (KES)', is: 'num', value: (one) => one.amount },
                    ],
                  }),
                })}
              />
            )}
            empty={{ icon: of.icon, title: of.none }}
            columns={[
              { key: 'name', label: 'Learner', render: (one) => <Who loss={one} onOpen={open} /> },
              { key: 'title', label: of.thing, render: (one) => <Thing loss={one} /> },
              { key: 'day', label: 'Charged on', isWide: true, render: (one) => <>{longDate(one.day)}<span className="ui-small">{one.invoice_no}</span></> },
              { key: 'amount', label: 'Amount', align: 'right', render: (one) => <strong>{money(one.amount)}</strong> },
            ]}
          />
        </>
      )}
      {(chosen.length > 0 || problem) && (
        <div className="ui-savebar">
          {chosen.length > 0 && <Button variant="primary" icon={ReceiptText} busy={busy === 'charge'} disabled={!!busy || !chosen.every(isGood)} onClick={charge}>Charge {many(chosen.length)}</Button>}
          {chosen.length > 0 && <Button disabled={!!busy} onClick={() => { setTicked([]); setAmounts({}); }}>Untick them</Button>}
          {problem ? <Notice tone="bad">{problem}</Notice> : chosen.every(isGood) && <span className="ui-warn">{kes(total(chosen, (one) => amountOf(typed(one))))}, not charged yet</span>}
        </div>
      )}
      {loss && viewed.turn > 0 && <ChargeLossWindow key={viewed.turn} open={!!viewed.isOpen} {...{ loss, school, mayEdit, of }} onClose={() => setViewed((was) => ({ ...was, isOpen: false }))} onChanged={load.reload} />}
    </>
  );
}
