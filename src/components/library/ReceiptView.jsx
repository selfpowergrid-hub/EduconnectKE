import { useState } from 'react';
import { count, kes, longDate, money } from '../../lib/format';
import { books, placeOf, SOURCES, span, total } from '../../lib/library';
import { printDelivery } from '../../lib/printLibrary';
import { supabase } from '../../lib/supabase';
import { useVoid } from '../../lib/useVoid';
import { PageLink } from '../../shell/Menus';
import { Badge, Button, Notice, Table, useToast } from '../../ui';
import Paper, { Facts } from '../common/Paper';

// The window with one delivery: its titles, and the numbers that the books got.
export default function ReceiptView({ open, receipt, list, school, access, onClose }) {
  const say = useToast();
  const voidIt = useVoid();
  const [problem, setProblem] = useState('');
  const { is_void: isVoid, lines } = receipt;
  const many = total(lines, (line) => line.quantity);
  const cost = total(lines, (line) => line.quantity * (line.price || 0));
  const page = access.find('library-title');
  const takeBack = async () => {
    setProblem('');
    const { isDone, problem: why } = await voidIt({
      title: `Take back ${receipt.receipt_no}?`, action: 'Take it back', body: `The ${books(many)} go out of the stock, as if they had never come. Do this only when the delivery was typed wrong. It stays in the list with the reason.`,
      send: (reason) => supabase.rpc('void_library_receipt', { p_id: receipt.id, p_reason: reason }),
    });
    if (isDone || why) await list.refresh();
    if (why) setProblem(why);
    if (isDone) { say(`${receipt.receipt_no} is taken back.`); onClose(); }
  };
  return (
    <Paper
      open={open} className="ui-dialog-wide" title={receipt.receipt_no} problem={problem} onClose={onClose}
      onPrint={() => printDelivery({ school, logo: list.logo, receipt, title: list.title })}
      actions={access.can('library.setup') && !isVoid && <Button variant="quiet" onClick={takeBack}>Take it back</Button>}
    >
      {isVoid && <Notice tone="warn">This delivery was taken back on {longDate(receipt.voided_at)}{receipt.voided_by_name && ` by ${receipt.voided_by_name}`}: {receipt.void_reason}. Its books are not in the stock.</Notice>}
      <p><strong className="fi-amount">{books(many)}</strong> {receipt.is_opening && <Badge>Here before the app</Badge>}{lines.length > 1 && <span className="ui-small">of {count(lines.length, 'title')}</span>}</p>
      <Facts facts={[
        [receipt.is_opening ? 'Counted on' : 'Came on', longDate(receipt.received_on)], ['Where from', SOURCES[receipt.source]], ['By', receipt.from_whom], ['Delivery note or invoice', receipt.reference],
        ['Cost', cost > 0 && kes(cost)], ['Recorded by', receipt.who], ['Notes', receipt.note],
      ]} />
      <Table
        label="Titles of the delivery" rows={lines} most={15}
        columns={[
          { key: 'title', label: 'Title', render: (line) => { const one = list.title(line.title_id); return <><PageLink page={page} open={{ title: line.title_id }} className="ui-link">{one?.name || 'A title'}</PageLink><span className="ui-small">{one && placeOf(one)}</span><span className="ui-small ui-phone-only">{span(line.first, line.last)}</span></>; } },
          { key: 'numbers', label: 'Numbers', isWide: true, render: (line) => <span className="lb-number">{span(line.first, line.last)}</span> },
          { key: 'price', label: 'Price of one', isWide: true, align: 'right', render: (line) => (line.price === null ? '–' : money(line.price)) },
          { key: 'many', label: 'Books', align: 'right', render: (line) => <strong>{money(line.quantity)}</strong> },
        ]}
      />
    </Paper>
  );
}
