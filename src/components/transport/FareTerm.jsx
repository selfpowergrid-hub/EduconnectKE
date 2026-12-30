import { termKey, termsAround } from '../../lib/busFares';
import { Field } from '../../ui';

// The term whose fares are shown.
export default function FareTerm({ data, disabled, onChange }) {
  return (
    <Field as="select" label="Term" value={termKey(data)} disabled={disabled} onChange={(event) => { const [year, term] = event.target.value.split('-').map(Number); onChange({ year, term }); }}>
      {termsAround(data).map((one) => <option key={termKey(one)} value={termKey(one)}>Term {one.term} {one.year}{termKey(one) === termKey(data.now) ? ' (now)' : ''}</option>)}
    </Field>
  );
}
