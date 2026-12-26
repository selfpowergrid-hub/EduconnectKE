import { ORDERS } from '../../lib/textbooks';
import { EVERY } from '../../lib/useClassBooks';
import { Field } from '../../ui';
import ClassSelect from '../common/ClassSelect';

// The boxes to choose a class: the class, its stream, and how its learners stand.
//   books    useClassBooks()       onPick  gets what is chosen, such as { level: 'f3' }
export default function ClassPick({ school, books, onPick, children }) {
  return (
    <div className="ui-filters-many">
      <ClassSelect schoolType={school.schoolType} value={books.level} onChange={(event) => onPick({ level: event.target.value })} />
      {books.streams.length > 0 && (
        <Field as="select" label="Stream" value={books.stream} onChange={(event) => onPick({ stream: event.target.value })}>
          <option value={EVERY}>All streams</option>
          {books.streams.map((one) => <option key={one.stream_id} value={one.stream_id}>{one.stream}</option>)}
        </Field>
      )}
      <Field as="select" label="Order" value={books.order} onChange={(event) => onPick({ order: event.target.value })}>
        {Object.entries(ORDERS).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
      </Field>
      {children}
    </div>
  );
}
