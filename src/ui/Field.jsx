import { useId } from 'react';
import { CircleAlert } from 'lucide-react';

// A labelled box to fill in. as: 'input', 'select' (options go inside) or
// 'textarea'. Anything else (type, value, onChange...) goes to the box itself.
//   aside   a small button or link at the end of the label's line
//   inside  a button inside the box, at its end
// The keyboard reaches both after the box, so Tab goes from one box to the next.
export default function Field({ as = 'input', label, aside, hint, error, inside, children, ...box }) {
  const id = useId();
  const Box = as;
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ');
  return (
    <div className="ui-field">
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
