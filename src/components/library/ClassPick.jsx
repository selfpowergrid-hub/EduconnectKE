import { className } from '../../lib/format';
import { ORDERS } from '../../lib/textbooks';
import { EVERY } from '../../lib/useClassBooks';
import { Field } from '../../ui';
import ClassSelect from '../common/ClassSelect';
import Folded from '../common/Folded';

// The boxes to choose a class: the class, its stream, and how its learners stand.
//   books    useClassBooks()       onPick  gets what is chosen, such as { level: 'f3' }
export default function ClassPick({ school, books, onPick, children }) {
  return (
    <Folded chosen={[className(books.level, books.streams.find((one) => one.stream_id === books.stream)?.stream), 'The class, the order and the day']}>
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
    </Folded>
  );
}
