import { useState } from 'react';
import { kes, longDate, money } from '../../lib/format';
import { CHARGES, costsOf, givenOf, isBack, moreOfCharge, payableIn, toOf } from '../../lib/issues';
import { servedInWords } from '../../lib/kitchen';
import { printIssue } from '../../lib/printStores';
import { supabase } from '../../lib/supabase';
import { oneIssue } from '../../lib/useIssues';
import { useLoad } from '../../lib/useLoad';
import { useVoid } from '../../lib/useVoid';
import { useLogo } from '../../lib/useTransport';
import { PageLink } from '../../shell/Menus';
import { Badge, Button, Notice, Table, useToast } from '../../ui';
import Paper, { Facts } from '../common/Paper';
import FamilyPays from './FamilyPays';

// The window with one issue voucher.
//   onChanged  after it was taken back
//   onAgain    (issue, isSame) => types it again, or gives the same again. Food of the menu is given out under Kitchen
export default function IssueView({ id, school, access, onClose, onChanged, onAgain }) {
  const say = useToast();
  const voidIt = useVoid();
  const [issue, setIssue] = useState(null);
  const [problem, setProblem] = useState('');
  const [isAsking, setIsAsking] = useState(false);
  const { logo, isReady } = useLogo(school.id);
  const load = useLoad(id, () => oneIssue(school.id, id), setIssue);
  if (load.status === 'ready' && !issue) return <Paper open title="Voucher" onClose={onClose}><p>This voucher is not here. The address may not be complete.</p></Paper>;
  const one = issue || { siv_no: 'Voucher', lines: [] };
  const back = isBack(one);
  const meals = one.meals || []; // it was given out under Kitchen, for these
  const { cost, unpriced } = costsOf(one.lines);
  const payable = payableIn(one.lines);
  const takeBack = async () => {
    setProblem('');
    const { isDone, problem: why } = await voidIt({
      title: `Take ${one.siv_no} back?`, action: 'Take it back', body: `Do this when it was written down wrongly. Its goods are in the stock again${one.lines.some((line) => line.kit_id) ? ', and no longer in the kit of Sports' : ''}. ${one.lines.some((line) => line.charge?.state === 'charged') ? 'Finance sees that the charge has to come off the invoice. ' : ''}The voucher keeps its number, marked as taken back.`,
      send: (reason) => supabase.rpc('void_store_issue', { p_school_id: school.id, p_id: id, p_reason: reason }),
    });
    if (why) setProblem(why);
    if (isDone || why) await Promise.all([load.reload(), onChanged()]);
    if (isDone) say(`${one.siv_no} is taken back.`);
  };
  if (isAsking) return <FamilyPays issue={one} school={school} onClose={() => setIsAsking(false)} onSaved={() => Promise.all([load.reload(), onChanged()])} />;
  return (
    <Paper
      open className="ui-dialog-wide" title={one.siv_no} load={{ ...load, status: load.status === 'ready' && !isReady ? 'loading' : load.status }} loading="Loading the voucher" problem={problem} onClose={onClose} onPrint={() => printIssue({ school, logo, issue })}
      actions={access.can('stores.edit') && <>{!back && !meals.length && onAgain && <Button onClick={() => onAgain(issue, !one.is_void)}>{one.is_void ? 'Enter it again' : 'Give the same again'}</Button>}{one.may_ask && !one.lines.every((line) => line.charge?.state === 'charged') && <Button onClick={() => setIsAsking(true)}>What the family pays</Button>}{one.may_void && <Button variant="quiet" onClick={takeBack}>Take it back</Button>}</>}
    >
      {one.is_void && <Notice tone="warn">This was taken back, so its goods are in the stock. Why: {one.void_reason}</Notice>}
      <Facts facts={[
        [back ? 'Back to' : 'Given to', toOf(one)], ['Day', one.day && longDate(one.day)], ...(meals.length ? [['Eaten on', meals[0].day !== one.day && longDate(meals[0].day)], ['What for', meals.map((meal) => <span key={servedInWords(meal)} className="st-line">{servedInWords(meal)}</span>)]] : [[back ? 'Why' : 'What for', one.what_for]]), ['Taken by', one.taken_by || 'nobody was named'],
        ['It came with', back && <><PageLink page={access.find('stores-deliveries')} open={{ delivery: one.delivery_id }} className="ui-link">{one.grn_no}</PageLink>{one.lpo_no && `, ${one.lpo_no}`}</>], ['Page in the signed book', one.book_no], ['Given out by', one.by],
      ]} />
      <Table
        label={back ? 'What went back' : 'What was given out'} rows={one.lines} total={cost > 0 ? { id: 'all', isAll: true } : undefined}
        columns={[
          { key: 'name', label: 'What', render: (line) => (line.isAll ? 'Together' : <><PageLink page={access.find('stores-item')} open={{ item: line.item_id }} className="ui-link">{line.name}</PageLink>{line.kit && <span className="ui-small">in Sports: {line.kit}</span>}{line.charge && <span className="fi-under"><Badge tone={CHARGES[line.charge.state].tone}>{CHARGES[line.charge.state].name}</Badge><span className="ui-small">{[kes(line.charge.amount), moreOfCharge(line.charge)].filter(Boolean).join(', ')}</span></span>}</>) },
          { key: 'quantity', label: 'How much', render: (line) => !line.isAll && givenOf(line) },
          { key: 'cost', label: 'Cost (KES)', align: 'right', render: (line) => (line.isAll ? <strong>{money(cost)}</strong> : line.cost === null ? '–' : money(line.cost)) },
        ]}
      />
      {payable > 0 && one.lines.some((line) => line.charge?.state === 'charged') && one.is_void && <Notice tone="warn">A part of it is still on the invoice. Finance takes it off.</Notice>}
      {!one.is_void && <p className="ui-note">{back ? 'The cost is that of the delivery that it came with.' : 'The cost is what was paid, with the oldest used first.'}{unpriced > 0 && ' Where there is none, the price is not known yet.'}</p>}
    </Paper>
  );
}
