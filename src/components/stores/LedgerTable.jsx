import { longDate, money } from '../../lib/format';
import { figure, MOVES, remarkOf, unitCost } from '../../lib/stores';
import { Table } from '../../ui';

// The ledger of one item: every change with what was left after it, the oldest first.
//   ledger  one of get_store_ledger()
export default function LedgerTable({ ledger }) {
  const isIn = (line) => line.quantity > 0 || line.kind === 'start';
  const opening = ledger.opening ? [{ id: 'opening', isOpening: true, balance: ledger.opening }] : [];
  return (
    <Table
      label={`Ledger of ${ledger.name}`} rows={[...opening, ...ledger.lines]} most={60}
      columns={[
        { key: 'day', label: 'Day', render: (line) => (line.isOpening ? 'Brought forward' : <><span className="ui-nowrap">{longDate(line.day)}</span><span className="ui-small ui-phone-only">{remarkOf(line)}</span></>) },
        { key: 'what', label: 'What happened', isWide: true, render: (line) => (line.isOpening ? '' : <>{MOVES[line.kind]}<span className="ui-small">{[line.expires_on && `Expires ${longDate(line.expires_on)}`, line.by && `by ${line.by}`].filter(Boolean).join(', ')}</span></>) },
        { key: 'in', label: 'Received', align: 'right', render: (line) => (line.isOpening ? '' : isIn(line) ? figure(line.quantity) : '') },
        { key: 'cost', label: 'Unit cost', align: 'right', isWide: true, render: (line) => (line.isOpening || !isIn(line) ? '' : unitCost(line) === null ? '–' : money(unitCost(line))) },
        { key: 'total', label: 'Total (KES)', align: 'right', isWide: true, render: (line) => (line.isOpening || !isIn(line) ? '' : line.cost === null ? '–' : money(line.cost)) },
        { key: 'out', label: 'Issued', align: 'right', render: (line) => (line.isOpening || isIn(line) ? '' : figure(-line.quantity)) },
        { key: 'balance', label: 'Balance', align: 'right', render: (line) => <strong>{figure(line.balance)}</strong> },
      ]}
    />
  );
}
