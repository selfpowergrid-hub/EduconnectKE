import { GRADE_NAME_TO_CODE, gradesByLevelForSchool } from '../../lib/schoolLevels';
import { Field } from '../../ui';

// To choose one of the classes that the school teaches, under the name of its level.
// value: a code, such as 'g8'. children: choices above the classes.
export default function ClassSelect({ schoolType, label = 'Class', children, ...rest }) {
  return (
    <Field as="select" label={label} {...rest}>
      {children}
      {Object.entries(gradesByLevelForSchool(schoolType)).map(([level, classes]) => (
        <optgroup key={level} label={level}>
          {classes.map((name) => <option key={name} value={GRADE_NAME_TO_CODE[name]}>{name}</option>)}
        </optgroup>
      ))}
    </Field>
  );
}
