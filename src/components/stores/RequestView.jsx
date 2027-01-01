import { useState } from 'react';
import { longDate, money } from '../../lib/format';
import { printRequest } from '../../lib/printStores';
import { aboutCosts, askedOf, cameOf, isWaiting, lastPrice, leftThen, REQUEST } from '../../lib/requests';
import { measureOf } from '../../lib/stores';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { oneRequest } from '../../lib/useRequests';
import { useLogo } from '../../lib/useTransport';
import { useVoid } from '../../lib/useVoid';
import { Badge, Button, Notice, Table, useToast } from '../../ui';
import Paper, { Facts } from '../common/Paper';
import './stores.css';

// The window with one request to order, in Stores and in Finance.
//   mayAsk    may take it back, and say that nothing more of it is needed
//   mayClose  may only say the second
//   itemLink  (line) => the name of an item, when it leads somewhere
//   orderLink (order) => the same for an order
//   order     the button to make an order from it, for whoever may
//   onChanged after it was taken back or closed
export default function RequestView({ id, school, mayAsk, mayClose, itemLink = (line) => line.name, orderLink = (order) => order.lpo_no, order, onClose, onChanged }) {
  const say = useToast();
  const voidIt = useVoid();
  const [request, setRequest] = useState(null);
  const [problem, setProblem] = useState('');
  const { logo, isReady } = useLogo(school.id);
  const load = useLoad(id, () => oneRequest(school.id, id), setRequest);
  if (load.status === 'ready' && !request) return <Paper open title="Request" onClose={onClose}><p>This request is not here. The address may not be complete.</p></Paper>;
  const one = request || { req_no: 'Request', state: 'waiting', lines: [] };
  const waits = !!request && isWaiting(one);
  const { cost, unpriced } = aboutCosts(one.lines);
  const change = async (question, name, done) => {
    setProblem('');
    const { isDone, problem: why } = await voidIt({ ...question, send: (reason) => supabase.rpc(name, { p_school_id: school.id, p_id: id, p_reason: reason }) });
    if (why) setProblem(why);
    if (isDone || why) await Promise.all([load.reload(), onChanged()]);
    if (isDone) say(done);
  };
  const takeBack = () => change({ title: `Take ${one.req_no} back?`, action: 'Take it back', body: 'Do this when it was written down wrongly. It keeps its number, marked as taken back.' }, 'void_store_request', `${one.req_no} is taken back.`);
  const stop = () => change({ title: `Is nothing more of ${one.req_no} to be ordered?`, action: 'Nothing more', body: one.state === 'part' ? 'What is on an order stays on it. The rest no longer waits.' : 'It no longer waits for an order. Such as when it was bought another way, or there is no money for it now.' }, 'close_store_request', `${one.req_no} no longer waits.`);
  return (
    <Paper
      open className="ui-dialog-wide" title={one.req_no} load={{ ...load, status: load.status === 'ready' && !isReady ? 'loading' : load.status }} loading="Loading the request" problem={problem} onClose={onClose} onPrint={() => printRequest({ school, logo, request })}
      actions={waits && <>{order}{(mayAsk || mayClose) && <Button variant="quiet" onClick={stop}>Nothing more is needed</Button>}{mayAsk && one.state === 'waiting' && <Button variant="quiet" onClick={takeBack}>Take it back</Button>}</>}
    >
      {one.is_void && <Notice tone="warn">This was taken back. Why: {one.void_reason}</Notice>}
      <p><Badge tone={REQUEST[one.state].tone}>{REQUEST[one.state].name}</Badge></p>
      <Facts facts={[['Asked on', one.day && longDate(one.day)], ['Asked by', one.by], ['Note', one.note], ['The rest is not ordered', one.close_reason && [one.close_reason, one.closed_by, longDate(one.closed_on)].filter(Boolean).join(', ')]]} />
      <Table
        label="What is asked for" rows={one.lines} total={cost > 0 ? { id: 'all', isAll: true } : undefined}
        columns={[
          { key: 'name', label: 'What', render: (line) => (line.isAll ? 'Together, about' : <>{itemLink(line)}<span className="ui-small">{leftThen(line)}{line.left_then !== null && ' left on that day'}</span></>) },
          { key: 'quantity', label: 'How much', render: (line) => (line.isAll ? <strong className="ui-phone-only">KES {money(cost)}</strong> : <>{askedOf(line)}{!one.is_void && <span className="ui-phone-only"><span className="fi-under"><Became {...{ line, orderLink }} /></span></span>}</>) },
          { key: 'price', label: 'Last price', align: 'right', isWide: true, render: (line) => !line.isAll && (lastPrice(line) === null ? '–' : <>{money(lastPrice(line))}<span className="ui-small">{[measureOf(line), line.brought_by].filter(Boolean).join(', ')}</span></>) },
          { key: 'cost', label: 'About (KES)', align: 'right', isWide: true, render: (line) => (line.isAll ? <strong>{money(cost)}</strong> : lastPrice(line) === null ? '–' : money(line.price * line.quantity)) },
          ...(one.is_void ? [] : [{ key: 'came', label: 'What became of it', isWide: true, render: (line) => !line.isAll && <Became {...{ line, orderLink }} /> }]),
        ]}
      />
      {cost > 0 && <p className="ui-note">What it would cost at the last price{unpriced > 0 && ', without what has no price yet'}.</p>}
    </Paper>
  );
}

function Became({ line, orderLink }) {
  const { tone, words } = cameOf(line);
  return <><Badge tone={tone}>{words}</Badge>{line.orders.map((order) => <span key={order.id} className="ui-small">{orderLink(order)}, {order.supplier}</span>)}</>;
}
