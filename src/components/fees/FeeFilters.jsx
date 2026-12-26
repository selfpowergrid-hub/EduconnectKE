import { EVERY, LEVEL } from '../../lib/useFeeList';
import { Button, Field } from '../../ui';
import ClassSelect from '../common/ClassSelect';

// Above every fee page: what to find, and the year. With list (useFeeList) also the class.
export function YearSelect({ book }) {
  const last = Math.max(new Date().getFullYear() + 1, book.year); // a parent may pay for next year
  const years = Array.from({ length: last - Math.min(2024, book.year) + 1 }, (_, i) => last - i);
  return (
    <Field as="select" label="Year" value={book.year} onChange={(event) => book.setYear(Number(event.target.value))}>
      {years.map((year) => <option key={year} value={year}>{year}</option>)}
    </Field>
  );
}

export function TermSelect({ label = 'Term', every = 'Whole year', ...box }) {
  return (
    <Field as="select" label={label} {...box}>
      {every && <option value={EVERY}>{every}</option>}
      {[1, 2, 3].map((term) => <option key={term} value={String(term)}>Term {term}</option>)}
    </Field>
  );
}

// book: the years to choose from. Without it, the page itself has that box.
export default function FeeFilters({ school, book, list, orders, children }) {
  const { show, change } = list;
  return (
    <div className="ui-filters-many fe-filters">
      <div className="ui-filter-long"><Field label="Find" type="search" placeholder="Name or admission number" value={show.find} onChange={(event) => change({ find: event.target.value })} /></div>
      <ClassSelect schoolType={school.schoolType} label="Classes" value={show.classes} onChange={(event) => change({ classes: event.target.value, stream: EVERY })}>
        <option value={EVERY}>Every class</option>
        {list.levels.length > 1 && list.levels.map((one) => <option key={one} value={LEVEL + one}>All of {one}</option>)}
      </ClassSelect>
      {list.streamsHere.length > 0 && (
        <Field as="select" label="Stream" value={list.stream?.id || EVERY} onChange={(event) => change({ stream: event.target.value })}>
          <option value={EVERY}>All streams</option>
          {list.streamsHere.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
        </Field>
      )}
      {children}
      {orders && (
        <Field as="select" label="In order of" value={show.sort in orders ? show.sort : 'adm'} onChange={(event) => change({ sort: event.target.value })}>
          {Object.entries(orders).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </Field>
      )}
      {book && <YearSelect book={book} />}
    </div>
  );
}

// For an empty list: the name may be in another class.
export const LookEverywhere = ({ list }) => (list.elsewhere > 0 ? <Button onClick={() => list.change({ classes: EVERY, stream: EVERY })}>Look in the whole school ({list.elsewhere})</Button> : null);
