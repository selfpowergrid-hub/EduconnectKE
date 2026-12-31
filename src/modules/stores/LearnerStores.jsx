import { longDate } from '../../lib/format';
import { givenOf } from '../../lib/issues';
import { PageLink } from '../../shell/Menus';
import { Section, Table } from '../../ui';

// What the page of a learner shows for Stores. The figures come from learner.js.
export default function LearnerStores({ figures: { lines }, find }) {
  return (
    <Section title="From the store">
      <Table
        label="From the store" rows={lines} most={6}
        columns={[
          { key: 'name', label: 'What', render: (line) => <>{line.name}{line.what_for && <span className="ui-small">{line.what_for}</span>}</> },
          { key: 'quantity', label: 'How much', render: givenOf },
          { key: 'day', label: 'Day', render: (line) => <><span className="ui-nowrap">{longDate(line.day)}</span><span className="ui-small"><PageLink page={find('stores-give')} open={{ issue: line.issue_id }} className="ui-link">{line.siv_no}</PageLink></span></> },
        ]}
      />
    </Section>
  );
}
