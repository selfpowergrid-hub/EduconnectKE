import { useState } from 'react';
import { ClipboardList } from 'lucide-react';
import TermResults from '../../components/common/TermResults';
import { className } from '../../lib/format';
import { nameOfTerm } from '../../lib/termResults';
import { EmptyState, Field, Section } from '../../ui';

// results: from lib/termResults.js, the latest term first.
export default function ParentResults({ results, levelNow, yearNow }) {
  const [chosen, setChosen] = useState(null);
  const result = results.find((one) => one.id === chosen) || results[0];
  if (!result) return <EmptyState icon={ClipboardList} title="No marks yet">They show here as soon as the school enters them.</EmptyState>;
  return (
    <Section title={`Results of ${nameOfTerm(result, yearNow)}`}>
      {results.length > 1 && (
        <div className="ui-filters">
          <Field as="select" label="Term" value={result.id} onChange={(event) => setChosen(event.target.value)}>
            {results.map((one) => <option key={one.id} value={one.id}>{one.term} {one.year}{one.level !== levelNow && `, ${className(one.level)}`}</option>)}
          </Field>
        </div>
      )}
      <TermResults result={result} levelNow={levelNow} yearNow={yearNow} />
    </Section>
  );
}
