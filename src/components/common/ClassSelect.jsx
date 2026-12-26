import { GRADE_NAME_TO_CODE, gradesByLevelForSchool } from '../../lib/schoolLevels';
import { Field } from '../../ui';

// To choose one of the classes that the school teaches, under the name of its level.
// value: a code, such as 'g8'. children: choices above the classes.
// only: the codes to choose from, for a teacher who has some classes.
export default function ClassSelect({ schoolType, label = 'Class', only, children, ...rest }) {
  return (
    <Field as="select" label={label} {...rest}>
      {children}
      {Object.entries(gradesByLevelForSchool(schoolType)).map(([level, all]) => [level, only ? all.filter((name) => only.includes(GRADE_NAME_TO_CODE[name])) : all]).filter(([, classes]) => classes.length).map(([level, classes]) => (
        <optgroup key={level} label={level}>
          {classes.map((name) => <option key={name} value={GRADE_NAME_TO_CODE[name]}>{name}</option>)}
        </optgroup>
      ))}
    </Field>
  );
}
