import { useId, useLayoutEffect, useRef } from 'react';
import { LockKeyhole } from 'lucide-react';
import { useUnsent } from '../lib/unsent';
import { Button, PasswordField } from '../ui';
import { LOCK_AFTER } from './device';
import { Brand, Trouble } from './Frame';
import { unlock } from './requests';
import { useForm } from './useForm';
import './signin.css';

// Covers the whole screen until the person who is signed in gives their password. What is
// underneath stays as it was, and goes on: an import, a download, marks being saved.
//   name      if it is known
//   isOpen    whether there is a page underneath
export default function Lock({ email, name, isOpen, onLeave, onForgot }) {
  const box = useRef(null);
  const title = useId();
  const { words: unsent } = useUnsent();
  const { busy, problem, submit } = useForm(({ password }) => unlock(email, password));

  // Not in useEffect: when the lock goes, close() has to run while the window is still on the
  // page. Only then does the browser put the keyboard back where it was.
  useLayoutEffect(() => {
    const dialog = box.current;
    const show = () => { if (!dialog.open) dialog.showModal(); };
    show();
    dialog.querySelector('[name=password]').focus();
    // Esc is refused, but the browser lets a second Esc through.
    const refuse = (event) => event.preventDefault();
    dialog.addEventListener('cancel', refuse);
    dialog.addEventListener('close', show);
    return () => {
      dialog.removeEventListener('cancel', refuse);
      dialog.removeEventListener('close', show);
      dialog.close();
    };
  }, []);

  return (
    <dialog ref={box} className="ui si-lock" aria-labelledby={title}>
      <div className="si-lock-card">
        <Brand />
        <div className="si-head">
          <h1 id={title}><LockKeyhole size={26} />Locked</h1>
          <p>Type your password to go on{isOpen && ' where you were'}.</p>
        </div>
        <p className="si-who"><strong>{name}</strong>{email}</p>
        <form className="si-form" onSubmit={submit}>
          {/* So that a password manager knows whose password to fill in. */}
          <input type="text" name="username" value={email} autoComplete="username" readOnly hidden />
          <PasswordField
            name="password" autoComplete="current-password" required
            aside={<button type="button" className="ui-link" onClick={onForgot}>Forgot it?</button>}
          />
          <Trouble>{problem}</Trouble>
          <Button type="submit" variant="primary" busy={busy}>Unlock</Button>
        </form>
        <button type="button" className="ui-link" onClick={onLeave}>Sign in as someone else</button>
        {unsent && <p className="si-note">Not sent yet: {unsent}. It stays on this device until you sign in here again.</p>}
        <p className="si-note">The app locks when nobody has used it for {LOCK_AFTER / 60000}&nbsp;minutes.</p>
      </div>
    </dialog>
  );
}
