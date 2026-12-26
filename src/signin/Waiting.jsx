import { useEffect, useState } from 'react';
import { Button } from '../ui';
import { Brand } from './Frame';
import './signin.css';

// Between signing in and the app.

export function Waiting() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 8000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div className="ui si-wait" role="status" aria-label="Loading">
      <span className="si-turn" />
      {slow && <p>This is taking longer than usual. Check your internet connection.</p>}
    </div>
  );
}

// Something keeps this person from getting on.
function Stop({ title, children, onTryAgain, onLeave }) {
  // Without internet it fails at once. The turning circle shows that it was tried.
  const [trying, setTrying] = useState(false);
  useEffect(() => {
    if (!trying) return undefined;
    const timer = setTimeout(() => setTrying(false), 1500);
    return () => clearTimeout(timer);
  }, [trying]);
  return (
    <main className="ui si-stop">
      <Brand />
      <div className="si-head">
        <h1>{title}</h1>
        {children}
      </div>
      <div className="ui-actions">
        <Button variant="primary" busy={trying} onClick={() => { setTrying(true); onTryAgain(); }}>Try again</Button>
        <Button onClick={onLeave}>Sign out</Button>
      </div>
    </main>
  );
}

export const NoAnswer = (actions) => (
  <Stop title="We cannot reach your school’s records" {...actions}>
    <p>Check your internet connection. The app goes on by itself when it is back. You are still signed in.</p>
  </Stop>
);

export const NotLinked = (actions) => (
  <Stop title="Your sign-in belongs to no school" {...actions}>
    <p>You are not on the school’s staff list any more. Ask your school’s admin.</p>
  </Stop>
);

export const Closed = ({ school, ...actions }) => (
  <Stop title="Your sign-in is switched off" {...actions}>
    <p>{school.schoolName} has taken it away. If you still need it, ask your school’s administrator.</p>
  </Stop>
);

export const Outdated = (actions) => (
  <Stop title="The app is being updated" {...actions}>
    <p>It is newer than the database it works with. Nothing is lost. Try again in a few minutes, or ask whoever looks after the app.</p>
  </Stop>
);
