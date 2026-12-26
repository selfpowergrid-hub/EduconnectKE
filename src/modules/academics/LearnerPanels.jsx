import { useState } from 'react';
import { ClipboardList } from 'lucide-react';
import TermResults from '../../components/common/TermResults';
import { count, longDate } from '../../lib/format';
import { nameOfTerm } from '../../lib/termResults';
import { PageLink } from '../../shell/Menus';
import { EmptyState, Section, Tabs } from '../../ui';

// What the page of a learner shows for Academics. The figures come from learner.js.

export function Marks({ figures: results, about, find }) {
  const { learner, seesAll, year } = about;
  const [chosen, setChosen] = useState(results[0]?.id);
  const result = results.find((one) => one.id === chosen) || results[0];
  const card = find('reports');
  const description = seesAll ? undefined : 'Only the subjects that you teach this class.';
  if (!result) {
    return (
      <Section title="Marks" description={description}>
        <EmptyState icon={ClipboardList} title="No marks yet">They show here as soon as they are entered.</EmptyState>
      </Section>
    );
  }
  const table = <TermResults result={result} levelNow={learner.level_id} yearNow={year} hasAverage={seesAll} />;
  // Report cards are made for the class that a learner is in now.
  const open = card && result.level === learner.level_id && { learner: learner.id, class: result.level, term: result.term, year: result.year };
  return (
    <Section
      title="Marks" description={description}
      actions={open && <PageLink page={card} open={open} className="ui-button ui-button-secondary ui-button-small">Report card</PageLink>}
    >
      {results.length > 1 ? (
        <Tabs label="Term" tabs={results.map((one) => ({ id: one.id, label: nameOfTerm(one, year) }))} value={result.id} onChange={setChosen}>
          {table}
        </Tabs>
      ) : table}
    </Section>
  );
}

const SHOWN = 5; // days of one kind, the latest first

export function Attendance({ figures, about, find }) {
  const { learner, term } = about;
  const page = find('attendance');
  const kinds = [['Present', figures.present], ['Late', figures.late], ['Absent', figures.absent]];
  return (
    <Section
      title="Attendance" description={term}
      actions={page && <PageLink page={page} open={{ class: learner.level_id, stream: learner.stream_id }} className="ui-button ui-button-secondary ui-button-small">Register</PageLink>}
    >
      {!figures.marked ? <p className="ui-lead">This learner is not in any register of this term yet.</p> : (
        <dl className="lr-facts">
          {kinds.map(([name, days]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>
                {count(days.length, 'day')}
                {name !== 'Present' && days.length > 0 && (
                  <span className="ui-small">{days.slice(0, SHOWN).map((day) => longDate(day)).join(', ')}{days.length > SHOWN && ` and ${days.length - SHOWN} more`}</span>
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </Section>
  );
}
