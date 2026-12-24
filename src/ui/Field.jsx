import { useId } from 'react';
import { CircleAlert } from 'lucide-react';

// A labelled box to fill in. as: 'input', 'select' (options go inside) or
// 'textarea'. Anything else (type, value, onChange...) goes to the box itself.
export default function Field({ as = 'input', label, hint, error, children, ...box }) {
  const id = useId();
  const Box = as;
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ');
  return (
    <div className="ui-field">
      <label htmlFor={id}>{label}</label>
      {hint && <p id={`${id}-hint`} className="ui-field-hint">{hint}</p>}
      <Box id={id} className="ui-input" aria-invalid={error ? true : undefined} aria-describedby={describedBy || undefined} {...box}>
        {children}
      </Box>
      {error && <p id={`${id}-error`} className="ui-field-error"><CircleAlert size={17} />{error}</p>}
    </div>
  );
}
