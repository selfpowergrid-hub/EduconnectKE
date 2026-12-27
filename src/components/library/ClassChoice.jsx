import { choicesFrom } from '../../lib/classChoice';
import { className } from '../../lib/format';
import { Field } from '../../ui';

// One box to choose a class, or a class with all its streams.
//   classes   get_library_classes().   value  a key, see lib/classChoice.js
//   children  choices above the classes
export default function ClassChoice({ classes, children, ...rest }) {
  return (
    <Field as="select" label="Class" {...rest}>
      {children}
      {choicesFrom(classes).map(({ level, options }) => (options.length > 1
        ? <optgroup key={level} label={className(level)}>{options.map((one) => <option key={one.key} value={one.key}>{one.name}</option>)}</optgroup>
        : <option key={level} value={options[0].key}>{options[0].name}</option>))}
    </Field>
  );
}
