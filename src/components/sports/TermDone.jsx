import { longDate } from '../../lib/format';
import { figureWithUnit, markInWords, ownResult } from '../../lib/sports';
import { Badge, Section, Table } from '../../ui';

// What an athlete did in a term: bests, results and tests. For the school and for parents.
//   data   a report from sport_term_report()
//   title  (result) => what stands for the match or meet, such as a link to it
export default function TermDone({ data, title = (one) => one.title }) {
  return (
    <>
      <Section title="Matches and meets">
        {!data.results.length ? <p>None with a result in this term.</p> : (
          <>
            {data.bests.length > 0 && (
              <Table
                label="Best of the term" rows={data.bests} rowKey={(one) => one.event_id} most={6}
                columns={[
                  { key: 'event', label: 'Event', render: (one) => <>{one.event}<span className="ui-small">{one.sport}</span></> },
                  { key: 'value', label: 'Best this term', align: 'right', render: (one) => <>{markInWords(one.value, one.measured)}<span className="ui-small">{longDate(one.day)}</span></> },
                  { key: 'before', label: 'Best before', align: 'right', render: (one) => (one.before === null ? '–' : markInWords(one.before, one.measured)) },
                  { key: 'is_best', label: 'Personal best', isWide: true, render: (one) => (one.is_best ? <Badge tone="good">New</Badge> : '–') },
                ]}
              />
            )}
            <Table
              label="Results of the term" rows={data.results.map((one, i) => ({ ...one, id: i }))} most={8}
              columns={[
                { key: 'title', label: 'Match or meet', render: (one) => <>{title(one)}<span className="ui-small">{[one.event || one.sport, longDate(one.day)].join(', ')}</span></> },
                { key: 'result', label: 'Result', render: ownResult },
              ]}
            />
          </>
        )}
      </Section>
      {data.tests.length > 0 && (
        <Section title="Fitness tests">
          <Table
            label="Fitness tests of the term" rows={data.tests} rowKey={(one) => one.test}
            columns={[{ key: 'test', label: 'Test' }, { key: 'value', label: 'Result', align: 'right', render: (one) => figureWithUnit(one.value, one.unit) }, { key: 'day', label: 'On', align: 'right', render: (one) => longDate(one.day) }]}
          />
        </Section>
      )}
    </>
  );
}
