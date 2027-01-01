import { Children, useId } from 'react';
import { CircleAlert } from 'lucide-react';

// The longest text among the options of a select.
const longest = (options) => Math.max(0, ...Children.toArray(options).map((one) => {
  const inside = one?.props?.children;
  if (one?.type !== 'option') return longest(inside);
  return Children.toArray(inside).join('').length;
}));
const SHORT = 15; // how many letters half the width of a phone has room for

// A labelled box to fill in. as: 'input', 'select' (options go inside) or
// 'textarea'. Anything else (type, value, onChange...) goes to the box itself.
//   aside   a small button or link at the end of the label's line
//   inside  a button inside the box, at its end
// The keyboard reaches both after the box, so Tab goes from one box to the next.
export default function Field({ as = 'input', label, aside, hint, error, inside, children, ...box }) {
  const id = useId();
  const Box = as;
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ');
  const isLong = (as === 'select' ? longest(children) : box.placeholder?.length) > SHORT;
  return (
    <div className={`ui-field${isLong ? ' ui-field-long' : ''}`}>
      <label htmlFor={id}>{label}</label>
      {hint && <p id={`${id}-hint`} className="ui-field-hint">{hint}</p>}
      <div className="ui-field-box">
        <Box id={id} className="ui-input" aria-invalid={error ? true : undefined} aria-describedby={describedBy || undefined} {...box}>
          {children}
        </Box>
        {inside}
      </div>
      {error && <p id={`${id}-error`} className="ui-field-error"><CircleAlert size={17} />{error}</p>}
      {aside && <div className="ui-field-aside">{aside}</div>}
    </div>
  );
}
