import { LoaderCircle } from 'lucide-react';

// variant: 'primary' (one per screen), 'secondary', 'quiet' (no outline), 'danger'.
// busy: shows that a save is running and blocks a second press.
export function Button({ variant = 'secondary', small = false, icon, busy = false, disabled = false, children, ...rest }) {
  const Icon = busy ? LoaderCircle : icon;
  return (
    <button
      type="button"
      className={`ui-button ui-button-${variant}${small ? ' ui-button-small' : ''}`}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      {...rest}
    >
      {Icon && <Icon size={18} className={busy ? 'ui-spin' : ''} />}
      {children}
    </button>
  );
}

// A button with only a picture. The label is read out and shows on hover.
export function IconButton({ icon, label, ...rest }) {
  const Icon = icon;
  return (
    <button type="button" className="ui-button ui-button-quiet ui-icon-button" aria-label={label} title={label} {...rest}>
      <Icon size={20} />
    </button>
  );
}
