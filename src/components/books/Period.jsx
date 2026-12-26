import { dayOf } from '../../lib/format';
import { Field } from '../../ui';

const OTHER = 'other';

// A whole year, or other days.
//   period  { year, from, to }. In this year it is until today
//   isDay   only the last day counts: what there was at the end of it
export default function Period({ years, period, isDay, onChange }) {
  const today = dayOf();
  const pick = (value) => (value === OTHER ? { ...period, year: OTHER } : { year: value, from: `${value}-01-01`, to: value === today.slice(0, 4) ? today : `${value}-12-31` });
  const box = (key) => ({ type: 'date', value: period[key], onChange: (event) => onChange({ ...period, [key]: event.target.value }) });
  return (
    <>
      <Field as="select" label={isDay ? 'At the end of' : 'Time'} value={period.year} onChange={(event) => onChange(pick(event.target.value))}>
        {years.map((year) => <option key={year} value={String(year)}>{isDay && String(year) === today.slice(0, 4) ? 'Today' : year}</option>)}
        <option value={OTHER}>{isDay ? 'Another day' : 'Other days'}</option>
      </Field>
      {period.year === OTHER && (isDay ? <Field label="Day" {...box('to')} /> : <><Field label="From" max={period.to} {...box('from')} /><Field label="To" min={period.from} {...box('to')} /></>)}
    </>
  );
}
