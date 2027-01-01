import { useState } from 'react';
import { howInWords, OFF, valueInWords, whyInWords } from '../../lib/counts';
import { longDate, money } from '../../lib/format';
import { costsOf, givenOf } from '../../lib/issues';
import { printWriteOff } from '../../lib/printStores';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { oneWriteOff } from '../../lib/useCounts';
import { useLoad } from '../../lib/useLoad';
import { useLogo } from '../../lib/useTransport';
import { useVoid } from '../../lib/useVoid';
import { PageLink } from '../../shell/Menus';
import { Badge, Button, Notice, Table, useAsk, useToast } from '../../ui';
import Paper, { Facts } from '../common/Paper';

// The window with one thing that is written off, or that someone asks to write off.
//   onChanged  after someone agreed to it, or took it back
export default function WriteOffView({ id, school, access, onClose, onChanged }) {
  const say = useToast();
  const ask = useAsk();
  const voidIt = useVoid();
  const [off, setOff] = useState(null);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const { logo, isReady } = useLogo(school.id);
  const load = useLoad(id, () => oneWriteOff(school.id, id), setOff);
  if (load.status === 'ready' && !off) return <Paper open title="Written off" onClose={onClose}><p>This is not here. The address may not be complete.</p></Paper>;
  const one = off || { off_no: 'Written off', state: 'waiting', lines: [], decided_by: [] };
  const { cost, unpriced } = costsOf(one.lines);
  const isRegister = one.lines.some((line) => line.asset_id);
  const [from, place] = !isRegister ? ['the stock', 'in the stock'] : one.lines.every((line) => line.asset_id) ? ['the register', 'on the register'] : ['the stock and the register', 'in the stock and on the register'];
  const after = () => Promise.all([load.reload(), onChanged()]);
  const agree = async () => {
    setProblem('');
    if (!await ask({ title: `Agree to ${one.off_no}?`, action: 'Write it off', body: `It then leaves ${from}. You can take it back later.` })) return;
    setBusy(true);
    try {
      await get(supabase.rpc('approve_store_write_off', { p_school_id: school.id, p_id: id }));
      await after();
      say(`${one.off_no} is written off.`);
    } catch (error) { setProblem(saveProblem(error)); await after(); }
    setBusy(false);
  };
  const takeBack = async () => {
    setProblem('');
    const isDoneNow = one.state === 'done';
    const { isDone, problem: why } = await voidIt({
      title: isDoneNow ? `Take ${one.off_no} back?` : `Is ${one.off_no} not to be written off?`, action: isDoneNow ? 'Take it back' : 'Do not write it off', body: isDoneNow ? `${isRegister ? 'It is there again' : 'Its goods are in the stock again'}. It keeps its number, marked as taken back.` : `Nothing changes in ${from}. It keeps its number, marked as taken back.`,
      send: (reason) => supabase.rpc('void_store_write_off', { p_school_id: school.id, p_id: id, p_reason: reason }),
    });
    if (why) setProblem(why);
    if (isDone || why) await after();
    if (isDone) say(`${one.off_no} is taken back.`);
  };
  return (
    <Paper
      open className="ui-dialog-wide" title={one.off_no} load={{ ...load, status: load.status === 'ready' && !isReady ? 'loading' : load.status }} loading="Loading the paper" problem={problem} onClose={onClose} onPrint={() => printWriteOff({ school, logo, off })}
      actions={<>{one.may_approve && <Button busy={busy} onClick={agree}>Agree to it</Button>}{one.may_void && <Button variant="quiet" disabled={busy} onClick={takeBack}>{one.state === 'done' ? 'Take it back' : 'Do not write it off'}</Button>}</>}
    >
      {one.is_void && <Notice tone="warn">This was taken back, so {isRegister ? 'it is there again' : 'its goods are in the stock'}. Why: {one.void_reason}</Notice>}
      {one.state === 'waiting' && off && <Notice>{one.may_approve ? `It is still ${place}. It leaves ${from} when you agree.` : `It is still ${place}, until someone with full control agrees.`}</Notice>}
      <p><Badge tone={OFF[one.state].tone}>{OFF[one.state].name}</Badge></p>
      <Facts facts={[
        ['Why', off && whyInWords(one)], ['What happens to it', off && howInWords(one)], ['Valued at', off && valueInWords(one)], ['Day', one.day && longDate(one.day)], ['What happened', one.note], ['Decided by', one.decided_by.join(', ')],
        ['Written by', one.by], ['Agreed by', one.approved_on && [one.approved_by, longDate(one.approved_on)].filter(Boolean).join(', ')],
      ]} />
      <Table
        label="What is written off" rows={one.lines} total={cost > 0 ? { id: 'all', isAll: true } : undefined}
        columns={[
          { key: 'name', label: 'What', render: (line) => (line.isAll ? 'Together' : <><PageLink page={access.find(line.asset_id ? 'stores-assets' : 'stores-item')} open={line.asset_id ? { asset: line.asset_id } : { item: line.item_id }} className="ui-link">{line.name}</PageLink><span className="ui-small">{[line.asset_no, line.kind, line.room].filter(Boolean).join(', ')}</span></>) },
          { key: 'quantity', label: 'How much', render: (line) => !line.isAll && givenOf(line) },
          { key: 'cost', label: 'Cost (KES)', align: 'right', render: (line) => (line.isAll ? <strong>{money(cost)}</strong> : line.cost === null ? '–' : money(line.cost)) },
        ]}
      />
      {off && !one.is_void && <p className="ui-note">{one.state === 'done' ? (isRegister ? 'The cost is what was paid.' : 'The cost is what was paid, with the oldest used first.') : isRegister ? 'The cost is the price on the register.' : 'The cost is at the last price.'}{unpriced > 0 && ' Where there is none, the price is not known.'}</p>}
    </Paper>
  );
}
