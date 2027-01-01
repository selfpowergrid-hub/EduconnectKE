import { useState } from 'react';
import './finance.css';
import { broughtOf, isWorthWrong, startOfWorth, worthAt } from '../../lib/feeGoods';
import { amountOf } from '../../lib/feeWork';
import { className, kes, longDate } from '../../lib/format';
import { FEE_STATES } from '../../lib/issues';
import { get } from '../../lib/saving';
import { measureOf } from '../../lib/stores';
import { supabase } from '../../lib/supabase';
import { useWindow } from '../../lib/useWindow';
import { PageLink } from '../../shell/Menus';
import { Badge, Button, Choice, Dialog, Field, Notice, Table, useToast } from '../../ui';
import { Facts } from '../common/Paper';

const WAYS = { count: { name: 'It counts as fees', note: 'With a receipt for the family' }, decline: { name: 'It does not count', note: 'The storekeeper sees why' } };

// The window with what one family brought: what it is worth, or why it does not count.
//   one   a row of get_store_fee_goods()
//   data  { year, term, accounts }
export default function FeeGoodsWindow({ one, data, school, access, mayEdit, onClose, onChanged }) {
  const say = useToast();
  const [paymentId] = useState(() => crypto.randomUUID()); // saving twice then makes one
  const [how, setHow] = useState(one.state === 'waiting' ? 'count' : '');
  const food = data.accounts.find((account) => account.code === '5100' || /food/i.test(account.name));
  const { form, box, set, wrong, busy, close, save } = useWindow({ open: true, onClose, start: () => ({ ...startOfWorth(one.lines), account: one.head || food?.id || '', reason: '' }) });
  const isDecided = one.state === 'counted';
  const isOpen = mayEdit && !isDecided;
  const sum = one.lines.reduce((all, line) => all + (amountOf(form[line.id]) || 0), 0);
  const isFromPrice = one.lines.some((line) => line.cost === null && line.last && form[line.id] === String(worthAt(line)));
  const refreshed = async (error) => { if (error.hint === 'changed') await onChanged(); throw error; };
  const send = () => (how === 'decline' ? save({
    found: form.reason.trim() ? {} : { reason: 'Say why. The storekeeper sees it.' },
    send: () => get(supabase.rpc('decline_store_goods', { p_school_id: school.id, p_delivery_id: one.id, p_reason: form.reason })).catch(refreshed),
    done: async () => { await onChanged(); say(`What ${one.name} brought does not count as fees.`); onClose(); },
  }) : save({
    found: {
      ...Object.fromEntries(one.lines.filter((line) => isWorthWrong(form[line.id])).map((line) => [line.id, 'Type an amount, or 0.'])),
      ...(!form.account && { account: 'Choose what it is booked as.' }), ...(!(sum > 0) && one.lines.every((line) => !isWorthWrong(form[line.id])) && { [one.lines[0].id]: 'When it is worth nothing, say why it does not count.' }),
    },
    send: () => get(supabase.rpc('count_store_goods', { p_school_id: school.id, p_id: paymentId, p_delivery_id: one.id, p_lines: one.lines.map((line) => ({ line_id: line.id, amount: amountOf(form[line.id]) })), p_account_id: form.account })).catch(refreshed),
    // The list has it as decided then, and this window shows the receipt.
    done: async (got) => { await onChanged(); say(`${kes(got.answer.amount)} counts as fees of ${one.name}. Receipt ${got.answer.receipt_no}.`); },
  }));
  return (
    <Dialog
      open className="ui-dialog-wide" title={`What ${one.name} brought`} onClose={close} onSubmit={isOpen ? () => { if (how) send(); } : undefined}
      footer={<>{isOpen && <Button type="submit" variant="primary" busy={busy} disabled={!how}>{how === 'decline' ? 'Save' : 'Count it as fees'}</Button>}<Button disabled={busy} onClick={close}>Close</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <p><Badge tone={FEE_STATES[one.state].tone}>{FEE_STATES[one.state].name}</Badge> {one.reason}</p>
      <Facts facts={[
        ['Learner', <>{one.student_id && access.find('finance-learner') ? <PageLink page={access.find('finance-learner')} open={{ learner: one.student_id }} className="ui-link">{one.name}</PageLink> : one.name}</>], ['Class', className(one.level_id, one.stream)], ['Admission number', one.adm_no], ['Came on', longDate(one.day)], ['Goods received note', one.grn_no], ['Taken in by', one.by],
        ['Receipt', isDecided && <PageLink page={access.find('fee-payments')} open={{ receipt: one.payment_id, year: one.payment_year }} className="ui-link">{one.receipt_no}</PageLink>], ['Booked as', one.account], [one.decided_on && 'Decided on', one.decided_on && longDate(one.decided_on)], ['Decided by', one.decided_by], ['Note', one.note],
      ]} />
      {!isOpen && (
        <Table
          label="What came" rows={one.lines} total={isDecided ? { id: 'all', isAll: true } : undefined}
          columns={[
            { key: 'name', label: 'What', render: (line) => (line.isAll ? 'Together' : line.name) }, { key: 'quantity', label: 'How much', render: (line) => !line.isAll && broughtOf(line) },
            { key: 'cost', label: 'Worth', align: 'right', render: (line) => (line.isAll ? <strong>{kes(one.amount)}</strong> : line.cost === null ? '–' : kes(line.cost)) },
          ]}
        />
      )}
      {isOpen && !one.student_id && <Notice tone="warn">This learner is no longer on the register, so it cannot count as fees.</Notice>}
      {isOpen && (
        <div className="lb-kinds" role="group" aria-label="What is decided">
          {Object.entries(WAYS).map(([key, way]) => <Choice key={key} type="radio" name="way" label={way.name} note={way.note} disabled={busy || (key === 'count' && !one.student_id)} checked={how === key} onChange={() => { setHow(key); set({}); }} />)}
        </div>
      )}
      {isOpen && how === 'count' && (
        <>
          <ul className="fi-goods" aria-label="What it is worth">
            {one.lines.map((line) => (
              <li key={line.id}>
                <p>{line.name}<span className="ui-small">{broughtOf(line)}</span></p>
                <Field label={`Worth of ${line.name} (KES)`} inputMode="decimal" disabled={busy} hint={line.last ? `The school last paid ${kes(line.last)} for one ${line.unit ? measureOf(line) : ''}.` : undefined} {...box(line.id)} />
              </li>
            ))}
          </ul>
          <Field as="select" label="Booked in the accounts as" {...box('account')}><option value="" disabled>Choose</option>{data.accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</Field>
          <p aria-live="polite">{sum > 0 ? <><strong>{kes(sum)}</strong> is taken off what {one.name} owes in Term {data.term} of {data.year}. </> : 'Type what it is worth. That is taken off what they owe. '}It is no money: cash and bank stay as they are.</p>
          {isFromPrice && <p className="ui-note">The amounts are what the school paid the last time. Type over them when something else was agreed.</p>}
        </>
      )}
      {isOpen && how === 'decline' && <Field label="Why it does not count" placeholder="Such as: a gift to the school" maxLength={200} {...box('reason')} />}
      {isDecided && mayEdit && <p className="ui-lead">If this is wrong, open the receipt and make the payment void. It then waits here again.</p>}
    </Dialog>
  );
}
