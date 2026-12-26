import { MONTHS } from '../../lib/printPayroll';
import { RUN, yearsOf } from '../../lib/usePayroll';
import { Field } from '../../ui';

// The month of a payroll. Behind each month is how far its payroll is. A month that is still
// to come cannot be chosen.
export default function MonthFields({ book, year, month, onChange }) {
  const now = new Date();
  const [thisYear, thisMonth] = [now.getFullYear(), now.getMonth() + 1];
  const months = (of) => MONTHS.map((name, i) => ({ name, month: i + 1, run: book.runOf(of, i + 1) })).filter((one) => one.run || of < thisYear || (of === thisYear && one.month <= thisMonth));
  const go = (of) => { const all = months(of); onChange(of, (all.find((one) => one.month === month) || all.at(-1)).month); };
  return (
    <>
      <Field as="select" label="Month" value={month} onChange={(event) => onChange(year, Number(event.target.value))}>
        {months(year).map((one) => <option key={one.month} value={one.month}>{one.name}{one.run ? `: ${RUN[one.run.status].name.toLowerCase()}` : ''}</option>)}
      </Field>
      <Field as="select" label="Year" value={year} onChange={(event) => go(Number(event.target.value))}>{yearsOf(book).map((one) => <option key={one} value={one}>{one}</option>)}</Field>
    </>
  );
}
