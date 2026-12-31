import { useState } from 'react';
import { Field } from '../../ui';

const OTHER = ' other';

// A box to choose a word in, or to type one that is not in the list.
//   options  the words to choose from
//   none     what stands there when nothing is chosen. isOptional: that is a choice too
//   other    the last line of the list, such as 'Another kind'
export default function NameField({ label, options, none = 'Choose', isOptional, other, value, onChange, ...rest }) {
  const [isTyping, setIsTyping] = useState(false);
  if (isTyping) {
    return (
      <Field
        label={label} autoFocus autoComplete="off" value={value} onChange={(event) => onChange(event.target.value)} {...rest}
        aside={<button type="button" className="ui-link" onClick={() => { setIsTyping(false); onChange(''); }}>From the list</button>}
      />
    );
  }
  const all = !value || options.includes(value) ? options : [value, ...options];
  return (
    <Field as="select" label={label} value={value} onChange={(event) => { if (event.target.value === OTHER) { setIsTyping(true); onChange(''); } else onChange(event.target.value); }} {...rest}>
      <option value="" disabled={!isOptional}>{none}</option>
      {all.map((one) => <option key={one} value={one}>{one}</option>)}
      <option value={OTHER}>{other}…</option>
    </Field>
  );
}
