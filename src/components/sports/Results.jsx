import { figure, ordinal } from '../../lib/sports';
import { Table } from '../../ui';

const shortDay = (day) => new Date(`${day}T00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: day.slice(0, 4) === String(new Date().getFullYear()) ? undefined : '2-digit' });

// The results of one learner: each test, by testing day, newest first, with the place that
// day among those of their sex and age.
//   form  from get_sports_form: { days, tests }
export default function Results({ form, days = 3 }) {
  if (!form.days.length) return <p>Not tested yet.</p>;
  const shown = form.days.slice(0, days);
  const cell = (test, day) => {
    const result = test.results[day.id];
    if (!result) return '–';
    return <>{figure(result.value, test.unit)}{result.place && <span className="ui-small">{result.of === 1 ? 'alone' : `${ordinal(result.place)} of ${result.of}`}</span>}</>;
  };
  return (
    <>
      <Table
        label="Results of the testing days" rows={form.tests}
        columns={[
          { key: 'test', label: 'Test', render: (one) => <>{one.name}<span className="ui-small">{one.unit === 'min' ? 'minutes' : one.unit === 'count' || one.unit === 'level' ? '' : one.unit}</span></> },
          ...shown.map((day, i) => ({ key: day.id, label: shortDay(day.day), align: 'right', isWide: i > 0, render: (one) => cell(one, day) })),
        ]}
      />
      <p className="ui-small">
        The place is among those of the same sex and age tested that day.
        {form.days.length > shown.length ? ` ${form.days.length - shown.length} earlier testing days are not shown.` : ''}
      </p>
    </>
  );
}
