import { useState } from 'react';
import { ArrowDownToLine, ArrowUpFromLine, HandCoins, Printer } from 'lucide-react';
import { count, kes, longDate, money, nameOf } from '../../lib/format';
import { printPocketStatement } from '../../lib/printPocket';
import { supabase } from '../../lib/supabase';
import { classOf } from '../../lib/useFeeList';
import { howOf } from '../../lib/usePocket';
import { useVoid } from '../../lib/useVoid';
import { Badge, Button, Dialog, EmptyState, Notice, Table, useToast } from '../../ui';

// The pocket money of one learner: what there is, and everything that went in and out.
export default function PocketWindow({ open, school, book, learner, mayEdit, onMoney, onClose }) {
  const say = useToast();
  const voidIt = useVoid();
  const [problem, setProblem] = useState('');
  const moves = book.moves.filter((one) => one.student_id === learner.id);
  const active = moves.filter((one) => one.status === 'active');
  const after = new Map(); // what there was after each of them
  let has = 0;
  [...active].reverse().forEach((one) => { has += one.kind === 'deposit' ? one.amount : -one.amount; after.set(one.id, has); });

  const cancel = async (move) => {
    setProblem('');
    const { isDone, problem: why } = await voidIt({
      title: `Void these ${kes(move.amount)}?`, action: 'Void it', body: `${move.kind === 'deposit' ? 'Put in' : 'Given out'} on ${longDate(move.txn_at)}. It no longer counts, and stays in the list, marked void.`,
      send: (reason) => supabase.rpc('void_pocket_txn', { p_txn_id: move.id, p_reason: reason }),
    });
    if (isDone || why) await book.refresh();
    if (why) setProblem(why);
    if (isDone) say(`The ${kes(move.amount)} are void.`);
  };
  const print = () => setProblem(printPocketStatement({ school, info: book.info, learner, rows: [...active].reverse() }) ? '' : 'The browser did not open the window to print. Allow pop-up windows for this page, then press Print again.');
  return (
    <Dialog
      open={open} className="ui-dialog-wide" title={nameOf(learner)} onClose={onClose}
      footer={<>{mayEdit && <><Button variant="primary" icon={ArrowDownToLine} onClick={() => onMoney('deposit')}>Put money in</Button><Button icon={ArrowUpFromLine} disabled={has <= 0.005} onClick={() => onMoney('withdrawal')}>Give money out</Button></>}<Button icon={Printer} disabled={book.load.status !== 'ready'} onClick={print}>Print</Button><Button onClick={onClose}>Close</Button></>}
    >
      {problem && <Notice tone="bad">{problem}</Notice>}
      <p><strong className="fi-amount">KES {money(has)}</strong> <span className="ui-small">{learner.adm_no}, {classOf(learner, book)}. {count(active.length, 'entry', 'entries')}</span></p>
      {!moves.length ? <EmptyState icon={HandCoins} title="No pocket money yet" /> : (
        <Table label="Pocket money" most={50} rows={moves} columns={[
          { key: 'what', label: 'What', render: (row) => <>{row.kind === 'deposit' ? 'Put in' : 'Given out'} {row.status !== 'active' && <Badge tone="bad">Void</Badge>}<span className="ui-small">{longDate(row.txn_at)}{howOf(row) && `, ${howOf(row)}`}{row.status !== 'active' && row.void_reason && `. Void because: ${row.void_reason}`}</span></> },
          { key: 'amount', label: 'Amount', align: 'right', render: (row) => <>{row.kind === 'deposit' ? '+' : '–'} {money(row.amount)}{after.has(row.id) && <span className="ui-small ui-phone-only">{money(after.get(row.id))} left</span>}</> },
          { key: 'after', label: 'Then there is', align: 'right', isWide: true, render: (row) => (after.has(row.id) ? money(after.get(row.id)) : '–') },
          ...(mayEdit ? [{ key: 'void', label: <span className="sr-only">Void</span>, align: 'right', render: (row) => row.status === 'active' && <Button small variant="quiet" aria-label={`Void ${money(row.amount)} of ${longDate(row.txn_at)}`} onClick={() => cancel(row)}>Void</Button> }] : []),
        ]} />
      )}
    </Dialog>
  );
}
