import { Component, useEffect, useState } from 'react';
import { CloudOff, TriangleAlert } from 'lucide-react';
import { Button, EmptyState, Skeleton } from '../ui';
import { fetchPage, pageIfHere } from './pageFiles';

// Shows the page that load fetches, and passes on everything else. A page that is
// already open keeps what is on it when load stays the same.
export default function PageLoader({ load, ...props }) {
  const [state, setState] = useState(() => ({ load, Page: pageIfHere(load), failures: 0 }));
  const [attempt, setAttempt] = useState(0);
  if (state.load !== load) setState({ load, Page: pageIfHere(load), failures: 0 });

  useEffect(() => {
    let wanted = true;
    fetchPage(load).then(
      (Page) => { if (wanted) setState((was) => (was.Page === Page ? was : { load, Page, failures: 0 })); },
      (error) => {
        console.error('The page did not load:', error);
        if (wanted) setState((was) => ({ load, Page: null, failures: was.failures + 1 }));
      },
    );
    return () => { wanted = false; };
  }, [load, attempt]);

  const { Page, failures } = state;
  const failed = !Page && failures > 0;

  // Try again by itself when the internet comes back.
  useEffect(() => {
    if (!failed) return undefined;
    const again = () => setAttempt((n) => n + 1);
    window.addEventListener('online', again);
    return () => window.removeEventListener('online', again);
  }, [failed]);

  // The frame moves the keyboard to the title of a new page (Shell.jsx). If the page was not
  // here yet and shows its title itself, the keyboard waits on main: move it on now.
  const isHere = !!Page;
  useEffect(() => {
    const at = document.activeElement;
    if (isHere && at?.id === 'page') at.querySelector('h1')?.focus({ preventScroll: true });
  }, [isHere]);

  if (Page) return <Page {...props} />;
  if (!failed) return <div className="ui"><Skeleton label="Opening the page" rows={5} /></div>;
  return (
    <div className="ui" role="alert">
      <EmptyState
        icon={CloudOff}
        title="This page did not load"
        action={(
          <div className="ui-actions">
            <Button variant="primary" onClick={() => setAttempt((n) => n + 1)}>Try again</Button>
            {failures > 1 && <Button onClick={() => window.location.reload()}>Load the app again</Button>}
          </div>
        )}
      >
        {failures > 1
          ? 'It is still not loading. If your internet works, there may be a newer version of the app: load the app again.'
          : 'Check your internet connection, then try again.'}
      </EmptyState>
    </div>
  );
}

// Keeps the menus working when something on a page breaks. at: what is open; when it
// changes, the page gets a new start.
export class PageGuard extends Component {
  state = { at: this.props.at, broken: false };

  static getDerivedStateFromProps({ at }, state) {
    return at === state.at ? null : { at, broken: false };
  }

  static getDerivedStateFromError() {
    return { broken: true };
  }

  componentDidCatch(error) {
    console.error('The page stopped working:', error);
  }

  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <div className="ui" role="alert">
        <EmptyState
          icon={TriangleAlert}
          title="Something went wrong on this page"
          action={<Button variant="primary" onClick={() => this.setState({ broken: false })}>Open it again</Button>}
        >
          Anything you typed here and had not saved is lost. The other pages still work.
        </EmptyState>
      </div>
    );
  }
}
