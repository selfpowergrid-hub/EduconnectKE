import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import { IconButton } from './Button';

// A window over the page, built on the browser's own <dialog>: it keeps the
// keyboard inside, closes on Esc, and puts the keyboard back where it was. It begins in the first
// box, or on what has data-first if that comes before it.
//   footer    the buttons; put the main one first
//   onSubmit  makes the content a form; give the main button type="submit"
// Show a failed save as a <Notice> inside: nothing outside an open window can be
// pressed, so a message at the foot of the screen would be out of reach.
export function Dialog({ open, title, onClose, onSubmit, footer, children, className = '' }) {
  const box = useRef(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = box.current;
    if (open && !dialog.open) {
      dialog.showModal();
      dialog.querySelector('.ui-dialog-body :is(input, select, textarea, [data-first])')?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const Frame = onSubmit ? 'form' : 'div';
  // The first box that something is wrong with gets the keyboard.
  const submit = (event) => {
    event.preventDefault();
    onSubmit();
    requestAnimationFrame(() => box.current?.querySelector('[aria-invalid]')?.focus());
  };

  // A file box inside the window sends its own "cancel": only listen to ours.
  const isOurs = (event) => event.target === event.currentTarget;
  const cancel = (event) => { if (isOurs(event)) { event.preventDefault(); onClose(); } };
  // The browser says so a moment later. Opened again in that moment, it stays open.
  const closed = (event) => { if (isOurs(event) && open && !event.currentTarget.open) onClose(); };

  return (
    <dialog ref={box} className={`ui ui-dialog ${className}`} aria-labelledby={titleId} onCancel={cancel} onClose={closed}>
      {open && (
        <Frame className="ui-dialog-frame" onSubmit={onSubmit ? submit : undefined}>
          <div className="ui-dialog-head">
            <h2 id={titleId} className="ui-dialog-title">{title}</h2>
            <IconButton icon={X} label="Close" onClick={onClose} />
          </div>
          <div className="ui-dialog-body">{children}</div>
          {footer && <div className="ui-dialog-foot">{footer}</div>}
        </Frame>
      )}
    </dialog>
  );
}

// The same window along the right-hand side, for forms.
export function Drawer(props) {
  return <Dialog {...props} className="ui-drawer" />;
}
