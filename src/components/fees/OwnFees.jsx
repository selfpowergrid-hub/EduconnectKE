import { useState } from 'react';
import { RotateCcw, Trash2 } from 'lucide-react';
import { amountOf, saveOwnFees, TERM_KEYS } from '../../lib/feeWork';
import { inWords, kes, money, nameOf } from '../../lib/format';
import { saveProblem } from '../../lib/saving';
import { useUnsaved } from '../../lib/useUnsaved';
import { Button, Dialog, Field, IconButton, Notice, useToast } from '../../ui';

const textOf = (row) => Object.fromEntries(TERM_KEYS.map((key) => [key, String(Number(row?.[key]) || 0)]));
const total = (row) => TERM_KEYS.reduce((sum, key) => sum + (amountOf(row[key]) || 0), 0);

// The window with what one learner pays for each votehead. What is the same as for their class
// is not kept, so that they go along when the fee structure changes.
export default function OwnFees({ open, learner, book, schoolId, onClose }) {
  const say = useToast();
  const { facts, year } = book;
  const own = facts.studentCharges.filter((row) => row.student_id === learner.id && facts.voteheads[row.votehead_id]?.is_active !== false);
  const opening = facts.openingBalances.filter((row) => row.student_id === learner.id);
  const theirClass = book.fees.baseRowsFor(learner); // votehead -> { t1, t2, t3 }, without an opening balance
  const order = (a, b) => (facts.voteheads[a.id]?.priority ?? 999) - (facts.voteheads[b.id]?.priority ?? 999);
  const [start] = useState(() => [...new Set([...theirClass.keys(), ...own.map((row) => row.votehead_id)])].filter((id) => facts.voteheads[id] && facts.voteheads[id].is_active !== false).map((id) => {
    const mine = own.find((row) => row.votehead_id === id);
    return { id, ...textOf(mine || theirClass.get(id)), notes: mine?.notes || '' };
  }).sort(order));
  const [rows, setRows] = useState(start);
  const [wrong, setWrong] = useState('');
  const [busy, setBusy] = useState(false);
  const mayLeave = useUnsaved(open && JSON.stringify(rows) !== JSON.stringify(start));
  const close = async () => { if (!busy && await mayLeave()) onClose(); };
  const change = (id, values) => { setRows(rows.map((row) => (row.id === id ? { ...row, ...values } : row))); setWrong(''); };

  // What is on an invoice stays as it is there.
  const billed = (term, id) => facts.lines.some((line) => line.student_id === learner.id && line.status !== 'cancelled' && Number(line.term) === term && Number(line.billed[id]) > 0);
  const isLikeClass = (row) => { const base = theirClass.get(row.id); return !!base && TERM_KEYS.every((key) => (amountOf(row[key]) || 0) === (Number(base[key]) || 0)); };
  const isWrong = (text) => { const amount = amountOf(text); return Number.isNaN(amount) || amount < 0; };
  const others = Object.values(facts.voteheads).filter((one) => one.is_active !== false && !rows.some((row) => row.id === one.id)).sort(order);
  const classTotal = [...theirClass.values()].reduce((sum, row) => sum + total(row), 0);
  const ownTotal = rows.reduce((sum, row) => sum + total(row), 0);
  const invoiced = [...book.fees.invoicedTermsFor(learner)].sort();
  const instead = opening.some((row) => row.mode === 'replace');

  const save = async () => {
    if (rows.some((row) => TERM_KEYS.some((key) => isWrong(row[key])))) { setWrong('One of the amounts is not a number from 0 up.'); return; }
    setBusy(true);
    try {
      const different = rows.filter((row) => !isLikeClass(row) && (total(row) > 0 || theirClass.has(row.id)));
      await saveOwnFees({
        schoolId, learnerId: learner.id, year, before: own,
        rows: different.map((row) => ({ votehead_id: row.id, ...Object.fromEntries(TERM_KEYS.map((key) => [key, amountOf(row[key]) || 0])), notes: row.notes.trim() || null })),
      });
      await book.refresh(learner.id);
      say(`The fees of ${nameOf(learner)} are saved.`);
      onClose();
    } catch (error) {
      setWrong(saveProblem(error));
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open} className="ui-dialog-wide" title={`What ${nameOf(learner)} pays`} onClose={close} onSubmit={save}
      footer={<><Button type="submit" variant="primary" busy={busy}>Save</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong && <Notice tone="bad">{wrong}</Notice>}
      <p>Only for this learner, in {year}. Type 0 for what they do not have to pay.{invoiced.length > 0 && ` What is on the invoice of ${inWords(invoiced.map((term) => `Term ${term}`))} stays as it is. To lower it, give a discount.`}</p>
      {opening.length > 0 && (
        <Notice tone="warn">
          {instead ? `These amounts do not count now: an opening balance of ${kes(opening.reduce((sum, row) => sum + Number(row.amount), 0))} takes their place. Change that in Opening balances.` : `An opening balance of ${kes(opening.reduce((sum, row) => sum + Number(row.amount), 0))} comes on top of these amounts.`}
        </Notice>
      )}
      <ul className="fe-own">
        {rows.map((row) => {
          const { description } = facts.voteheads[row.id];
          const base = theirClass.get(row.id);
          const isOwn = !isLikeClass(row);
          // Not when that would change what is on an invoice already.
          const isFixed = [1, 2, 3].some((term) => billed(term, row.id) && (amountOf(row[`t${term}`]) || 0) !== (Number(base?.[`t${term}`]) || 0));
          return (
            <li key={row.id}>
              <div className="fe-own-name">
                <strong>{description}</strong>
                <span className="ui-small">{!base ? 'Only this learner' : isOwn ? `The class pays ${TERM_KEYS.map((key) => money(base[key])).join(', ')}` : 'As the class'}</span>
              </div>
              {TERM_KEYS.map((key, i) => (
                <Field key={key} label={<>Term {i + 1}<span className="sr-only">, {description}</span></>} inputMode="decimal" autoComplete="off" disabled={billed(i + 1, row.id)} error={isWrong(row[key]) ? 'Not a number' : undefined} value={row[key]} onChange={(event) => change(row.id, { [key]: event.target.value })} />
              ))}
              {base ? <IconButton icon={RotateCcw} label={`${description}: as the class`} disabled={!isOwn || isFixed} onClick={() => change(row.id, { ...textOf(base), notes: '' })} />
                : <IconButton icon={Trash2} label={`Remove ${description}`} disabled={isFixed} onClick={() => setRows(rows.filter((other) => other.id !== row.id))} />}
              {isOwn && <div className="fe-own-note"><Field label={<>Note<span className="sr-only">, {description}</span></>} placeholder="Such as the bus route" autoComplete="off" value={row.notes} onChange={(event) => change(row.id, { notes: event.target.value })} /></div>}
            </li>
          );
        })}
      </ul>
      {others.length > 0 && (
        <Field as="select" label="Add something that only this learner pays" value="" onChange={(event) => setRows([...rows, { id: event.target.value, ...textOf(), notes: '' }])}>
          <option value="">Choose a votehead</option>
          {others.map((one) => <option key={one.id} value={one.id}>{one.description}</option>)}
        </Field>
      )}
      <p>{ownTotal === classTotal ? <>As the class: <strong>{kes(ownTotal)}</strong> for the year.</> : <>This learner pays <strong>{kes(ownTotal)}</strong> for the year, and the class {kes(classTotal)}.</>}</p>
    </Dialog>
  );
}
