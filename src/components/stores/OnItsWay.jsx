import { toComeOf } from '../../lib/deliveries';
import { count, longDate } from '../../lib/format';
import { Section, Table } from '../../ui';

// The orders of which something is still to come.
//   button  (order) => what stands at the end of its line
export default function OnItsWay({ orders, most, button }) {
  return (
    <Section title="On its way" description={`${count(orders.length, 'order')} of which something is still to come.`}>
      <Table
        label="On its way" rows={orders} most={most}
        columns={[
          { key: 'supplier', label: 'Supplier', render: (one) => <>{one.supplier}<span className="ui-small">{one.lpo_no}, {longDate(one.day)}</span></> },
          { key: 'what', label: 'Still to come', render: (one) => { const open = one.lines.filter((line) => line.to_come > 0); return <>{open.slice(0, 3).map((line) => <span key={line.id} className="st-line">{line.description}: {toComeOf(line)}</span>)}{open.length > 3 && <span className="ui-small">and {open.length - 3} more</span>}</>; } },
          { key: 'memo', label: 'What for', isWide: true, render: (one) => one.memo || '–' },
          ...(button ? [{ key: 'take', label: <span className="sr-only">Take in</span>, align: 'right', render: button }] : []),
        ]}
      />
    </Section>
  );
}
