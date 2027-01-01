import { kes, longDate } from '../../lib/format';
import { CHARGES, FEE_STATES, givenOf } from '../../lib/issues';
import { PageLink } from '../../shell/Menus';
import { Badge, Section, Table } from '../../ui';

// What the page of a learner shows for Stores. The figures come from learner.js.
export default function LearnerStores({ figures: { lines, brought }, find }) {
  return (
    <Section title="From the store">
      {lines.length > 0 && <Table
        label="From the store" rows={lines} most={6}
        columns={[
          { key: 'name', label: 'What', render: (line) => <>{line.name}{line.what_for && <span className="ui-small">{line.what_for}</span>}</> },
          { key: 'quantity', label: 'How much', render: (line) => <>{givenOf(line)}{line.charge && <span className="ui-small">{kes(line.charge.amount)} <Badge tone={CHARGES[line.charge.state].tone}>{CHARGES[line.charge.state].name}</Badge></span>}</> },
          { key: 'day', label: 'Day', render: (line) => <><span className="ui-nowrap">{longDate(line.day)}</span><span className="ui-small"><PageLink page={find('stores-give')} open={{ issue: line.issue_id }} className="ui-link">{line.siv_no}</PageLink></span></> },
        ]}
      />}
      {brought.length > 0 && <Table
        label="Brought instead of fees" rows={brought} most={6}
        columns={[
          { key: 'what', label: 'Brought instead of fees', render: (one) => one.what },
          { key: 'state', label: 'Counts as fees', render: (one) => <><Badge tone={FEE_STATES[one.state].tone}>{FEE_STATES[one.state].name}</Badge>{(one.amount || one.reason) && <span className="ui-small">{one.amount ? kes(one.amount) : one.reason}</span>}</> },
          { key: 'day', label: 'Day', render: (one) => <><span className="ui-nowrap">{longDate(one.day)}</span><span className="ui-small"><PageLink page={find('stores-deliveries')} open={{ delivery: one.id }} className="ui-link">{one.grn_no}</PageLink></span></> },
        ]}
      />}
    </Section>
  );
}
