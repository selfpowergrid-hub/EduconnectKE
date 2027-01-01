import './stores.css';
import { amountOf } from '../../lib/feeWork';
import { kes } from '../../lib/format';
import { CHARGES, givenOf, isPaysWrong, moreOfCharge } from '../../lib/issues';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useWindow } from '../../lib/useWindow';
import { Badge, Button, Dialog, Field, Notice, useToast } from '../../ui';

// The window for what a family pays for the things on a voucher that was saved before. What is on an
// invoice already is left to Finance.
export default function FamilyPays({ issue, school, onClose, onSaved }) {
  const say = useToast();
  const { form, box, wrong, busy, close, save } = useWindow({ open: true, onClose, start: () => Object.fromEntries(issue.lines.map((line) => [line.id, line.charge ? String(line.charge.amount) : ''])) });
  const open = issue.lines.filter((line) => line.charge?.state !== 'charged');
  // Asked again when Finance sent it back or noted it as paid, and someone typed another amount.
  const changed = open.filter((line) => (amountOf(form[line.id]) || null) !== (line.charge?.amount ?? null));
  const again = open.filter((line) => line.charge?.state === 'sent_back' && !changed.includes(line) && amountOf(form[line.id]) > 0);
  const send = (lines) => save({
    found: Object.fromEntries(open.filter((line) => isPaysWrong(form[line.id])).map((line) => [line.id, 'Type an amount, or leave it empty.'])),
    send: () => get(supabase.rpc('ask_store_charges', { p_school_id: school.id, p_issue_id: issue.id, p_lines: lines.map((line) => ({ line_id: line.id, amount: amountOf(form[line.id]) || null })) }))
      .catch(async (error) => { if (error.hint === 'changed') await onSaved(); throw error; }),
    done: async () => { await onSaved(); say(lines.some((line) => amountOf(form[line.id]) > 0) ? 'Finance sees it now.' : 'The family pays nothing for it.'); onClose(); },
  });
  return (
    <Dialog
      open title={`What the family of ${issue.to} pays`} onClose={close} onSubmit={() => { if (changed.length) send(changed); }}
      footer={<><Button type="submit" variant="primary" busy={busy} disabled={!changed.length}>Save</Button>{again.length > 0 && !changed.length && <Button disabled={busy} onClick={() => send(again)}>Ask Finance again</Button>}<Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <p>Finance puts it on the invoice. Leave it empty when they pay nothing for it.</p>
      <ul className="st-taken" aria-label={`What ${issue.to} got`}>
        {issue.lines.map((line) => (
          <li key={line.id}>
            <div className="st-taken-boxes">
              <p className="st-taken-item">{line.name}<span className="ui-small">{givenOf(line)}</span></p>
              {line.charge?.state === 'charged' ? <p>{kes(line.charge.amount)}</p> : <Field label="The family pays (KES)" inputMode="decimal" placeholder="Nothing" disabled={busy} {...box(line.id)} />}
            </div>
            {line.charge && <p className="st-sum"><Badge tone={CHARGES[line.charge.state].tone}>{CHARGES[line.charge.state].name}</Badge><span className="ui-small">{moreOfCharge(line.charge)}</span></p>}
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
