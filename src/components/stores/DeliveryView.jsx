import { useState } from 'react';
import { useNavigate } from 'react-router';
import { acceptedOf, costOf, deliveredOf, inspectedInWords, orderedOf, priceOf, rejectedOf } from '../../lib/deliveries';
import { kes, longDate, money } from '../../lib/format';
import { canGoBack, feesInWords } from '../../lib/issues';
import { printReceived } from '../../lib/printStores';
import { amountInWords, measureOf, SOURCES } from '../../lib/stores';
import { supabase } from '../../lib/supabase';
import { oneDelivery } from '../../lib/useDeliveries';
import { useLoad } from '../../lib/useLoad';
import { useVoid } from '../../lib/useVoid';
import { useLogo } from '../../lib/useTransport';
import { addressOf } from '../../modules';
import { PageLink } from '../../shell/Menus';
import { Badge, Button, Notice, Table, useToast } from '../../ui';
import Paper, { Facts } from '../common/Paper';
import SendBack from './SendBack';

// The window with one delivery: its goods received note.
//   onChanged  after it was taken back
//   onAgain    (delivery) => types it again
export default function DeliveryView({ id, school, access, onClose, onChanged, onAgain }) {
  const say = useToast();
  const voidIt = useVoid();
  const [delivery, setDelivery] = useState(null);
  const [problem, setProblem] = useState('');
  const [isSending, setIsSending] = useState(false);
  const navigate = useNavigate();
  const { logo, isReady } = useLogo(school.id);
  const load = useLoad(id, () => oneDelivery(school.id, id), setDelivery);
  const takeBack = async () => {
    setProblem('');
    const { isDone, problem: why } = await voidIt({
      title: `Take ${delivery.grn_no} back?`, action: 'Take it back', body: 'Do this when it was written down wrongly. What was accepted leaves the stock. The note keeps its number, marked as taken back, and you can enter the delivery again.',
      send: (reason) => supabase.rpc('void_store_delivery', { p_school_id: school.id, p_id: id, p_reason: reason }),
    });
    if (why) setProblem(why);
    if (isDone || why) await Promise.all([load.reload(), onChanged()]);
    if (isDone) say(`${delivery.grn_no} is taken back.`);
  };
  if (load.status === 'ready' && !delivery) return <Paper open title="Delivery" onClose={onClose}><p>This delivery is not here. The address may not be complete.</p></Paper>;
  const one = delivery || { grn_no: 'Delivery', lines: [], inspected_by: [] };
  const cost = costOf(one.lines);
  const unpriced = one.lines.filter((line) => line.item_id && line.cost === null && line.delivered > line.rejected).length;
  const mayGoBack = !one.is_void && ['supplier', 'bought'].includes(one.source) && one.lines.some((line) => canGoBack(line) > 0);
  // Its voucher opens, to print it.
  if (isSending) return <SendBack delivery={one} school={school} onClose={() => setIsSending(false)} onSaved={(voucher) => navigate(addressOf(access.find('stores-give'), { issue: voucher }))} />;
  return (
    <Paper
      open className="ui-dialog-wide" title={one.grn_no} load={{ ...load, status: load.status === 'ready' && !isReady ? 'loading' : load.status }} loading="Loading the delivery" problem={problem} onClose={onClose} onPrint={() => printReceived({ school, logo, delivery })}
      actions={access.can('stores.edit') && <>{one.is_void && <Button onClick={() => onAgain(delivery)}>Enter it again</Button>}{mayGoBack && <Button onClick={() => setIsSending(true)}>Some goes back</Button>}{one.may_void && !one.is_billed && one.fees?.state !== 'counted' && <Button variant="quiet" onClick={takeBack}>Take it back</Button>}</>}
    >
      {one.is_void && <Notice tone="warn">This was taken back, so it is not in the stock. Why: {one.void_reason}</Notice>}
      <Facts facts={[
        ['From', one.source === 'fees' ? `${one.from}, instead of fees` : one.from || SOURCES[one.source]], ['Came on', one.day && longDate(one.day)], ['Order', one.source !== 'fees' && (one.lpo_no || 'without an order')], [one.source === 'bought' ? 'Receipt' : 'Delivery note', one.note_no], ['Inspected by', inspectedInWords(one.inspected_by)],
        ['Taken in by', one.by], ['Bill', one.is_billed ? 'is on a bill in Finance' : one.supplier_id && !one.is_void && 'none yet'], ['Fees', one.fees?.state && feesInWords(one.fees)], ['Note', one.note],
      ]} />
      <Table
        label="What came" rows={one.lines} total={cost > 0 ? { id: 'all', isAll: true } : undefined}
        columns={[
          { key: 'name', label: 'What', render: (line) => (line.isAll ? 'Together' : <>{line.item_id ? <PageLink page={access.find('stores-item')} open={{ item: line.item_id }} className="ui-link">{line.name}</PageLink> : line.name}{!line.item_id && !one.is_void && line.delivered > line.rejected && access.can('stores.edit') && <span className="ui-small"><PageLink page={access.find('stores-assets')} open={{ from: id, line: line.id }} className="ui-link">Put it on the asset register</PageLink></span>}<span className="ui-small">{[!line.item_id && 'not kept in the store', orderedOf(line) && `ordered ${orderedOf(line)}`, line.expires_on && `expires ${longDate(line.expires_on)}`].filter(Boolean).join(', ')}</span></>) },
          { key: 'delivered', label: 'Came', isWide: true, render: (line) => !line.isAll && deliveredOf(line) },
          { key: 'accepted', label: 'Accepted', render: (line) => !line.isAll && <>{line.delivered > line.rejected ? acceptedOf(line) : 'none'}{line.rejected > 0 && <span className="fi-under"><Badge tone="warn">{rejectedOf(line)} rejected</Badge><span className="ui-small">{line.reason}</span></span>}{line.sent_back > 0 && <span className="fi-under"><Badge tone="warn">{amountInWords(line, line.sent_back)} went back later</Badge></span>}</> },
          { key: 'price', label: 'Price of one', align: 'right', isWide: true, render: (line) => !line.isAll && (priceOf(line) === null ? '–' : <>{money(priceOf(line))}<span className="ui-small">{line.item_id && measureOf(line)}</span></>) },
          { key: 'cost', label: 'Cost (KES)', align: 'right', render: (line) => (line.isAll ? <strong>{money(cost)}</strong> : line.cost === null ? '–' : money(line.cost)) },
        ]}
      />
      {unpriced > 0 && one.source !== 'fees' && <p className="ui-note">What has no price yet gets one when its bill is in the books.</p>}
      {one.fees?.state === 'counted' && one.may_void && <p className="ui-note">To take it back, Finance first makes the receipt void.</p>}
      {one.fees?.state === 'declined' && one.may_void && <p className="ui-note">If the family takes it home again, take the delivery back.</p>}
      {one.is_billed && one.may_void && <p className="ui-note">To take it back, Finance first takes it off its bill. {cost > 0 && `The cost of ${kes(cost)} is what was billed, once the bill is in the books.`}</p>}
    </Paper>
  );
}
