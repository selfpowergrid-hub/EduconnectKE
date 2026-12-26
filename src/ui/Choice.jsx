// One of several things to choose, as a line that can be pressed anywhere. type: 'radio' for
// one of them, 'checkbox' for any number. Anything else (value, checked, onChange...) goes to
// the box itself. Put them in an element with role="group" and a name.
export function Choice({ label, note, ...box }) {
  return (
    <label className="ui-choice">
      <input {...box} />
      <span><strong>{label}</strong>{note}</span>
    </label>
  );
}

// On or off, at once. label: what it switches, for screen readers.
export function Switch({ on, label, onChange, ...rest }) {
  return (
    <button type="button" role="switch" className="ui-switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} {...rest}>
      <span />
    </button>
  );
}
