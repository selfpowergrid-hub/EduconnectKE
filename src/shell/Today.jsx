import { ChevronRight, X } from 'lucide-react';
import { ago } from '../lib/format';
import { useParts } from '../lib/useParts';
import { Button, IconButton, Notice, Skeleton, StatTile } from '../ui';
import { PageLink } from './Menus';
import { useNow } from './useNow';

const NEWEST = 6;

// The front page of a module: what needs this person today, the page itself (children), and
// what has happened. The module adds its own parts (today in src/modules).
//   aboutNow   what the parts need to ask: see useParts
//   isActive   false while the lock covers the page
export default function Today({ access, aboutNow, isActive, children }) {
  const { department, find } = access;
  const figures = useParts(department.today, aboutNow, { refresh: isActive });
  const now = useNow();
  const parts = department.today.map((part) => ({ ...part, ...figures.of(part.id) }));
  const isWaiting = figures.isWaiting && !figures.isSlow; // the list comes in one go, unless it takes long

  const without = (status) => ({ value: null, note: status === 'failed' ? 'Did not load' : figures.isSlow ? 'Still loading' : 'Loading' });
  const tiles = parts.flatMap((part) => (part.tiles || []).map((tile) => ({
    ...tile, id: `${part.id} ${tile.id}`, ...(part.figures ? part.figures.tiles[tile.id] : without(part.status)),
  })));
  const all = (what) => parts.flatMap((part) => (part.figures?.[what] || []).map((row) => ({ ...row, id: `${part.id} ${row.id}` })));
  const needs = all('needs');
  const news = all('news').sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, NEWEST);
  const isCalm = !isWaiting && parts.length > 0 && parts.every((part) => part.figures?.needs) && !needs.length;

  return (
    <>
      {parts.length > 0 && (
        <div className="ui sh-today">
          {figures.hasFailed && (
            <Notice tone="bad" action={<Button small onClick={figures.retry}>Try again</Button>}>
              Not everything on this page could be loaded. Check your internet connection.
            </Notice>
          )}
          {isWaiting && <section aria-label="Needs you today"><h2>Needs you today</h2><Skeleton /></section>}
          {!isWaiting && needs.length > 0 && (
            <section aria-label="Needs you today">
              <h2>Needs you today</h2>
              <ul>{needs.map((row) => <li key={row.id}><Need {...row} department={department} target={find(row.page)} /></li>)}</ul>
            </section>
          )}
          {isCalm && <p className="sh-calm">Nothing needs you today.</p>}
          {tiles.length > 0 && (
            <div className="sh-tiles">
              {tiles.map(({ id, label, value, note, page, open }) => (
                <StatTile key={id} icon={find(page)?.icon || department.icon} data-department={department.key} {...{ label, value, note }} {...(find(page) && { as: PageLink, page: find(page), open })} />
              ))}
            </div>
          )}
          {figures.isWaiting && figures.isSlow && <p role="status">The rest is still loading.</p>}
        </div>
      )}
      {children}
      {!isWaiting && news.length > 0 && (
        <section className="ui sh-latest" aria-label="Latest">
          <h2>Latest</h2>
          <ul>{news.map((row) => <li key={row.id}><News {...row} target={find(row.page)} when={ago(row.at, now)} /></li>)}</ul>
        </section>
      )}
    </>
  );
}

// The whole row opens the page. On a wide screen it ends in what looks like a button.
function Need({ department, title, note, button, target, open }) {
  const Icon = target?.icon || department.icon;
  const row = (
    <>
      <span className="ui-link-tile-icon"><Icon size={21} /></span>
      <span className="sh-need-text"><span className="sh-row-label">{title}</span><span className="sh-row-about">{note}</span></span>
      {target && <span className="ui-button ui-button-secondary ui-button-small">{button}</span>}
      {target && <ChevronRight size={19} />}
    </>
  );
  if (!target) return <div className="sh-need" data-department={department.key}>{row}</div>;
  return <PageLink page={target} open={open} className="sh-need" data-department={department.key}>{row}</PageLink>;
}

function News({ title, when, target, open }) {
  const row = <><span className="sh-news-dot" aria-hidden="true" />{title}<span className="sh-row-about">{when}</span></>;
  return target ? <PageLink page={target} open={open} className="sh-news">{row}</PageLink> : <div className="sh-news">{row}</div>;
}

// How far the school is with setting up. It goes away when everything is done, or when
// it is closed; the guide itself stays in the menu of Settings and in the account box.
export function SetupCard({ setup, go }) {
  if (!setup.remind) return null;
  return (
    <section className="ui sh-setup-card" aria-label="Setting up">
      <div className="sh-setup-text">
        <h2>Finish setting up your school</h2>
        <p>{setup.done} of {setup.total} steps are done. Next: {setup.next.title.toLowerCase()}.</p>
        <progress value={setup.done} max={setup.total} aria-label="Steps done" />
      </div>
      <div className="ui-actions">
        <Button variant="primary" onClick={() => go(setup.next.page)}>{setup.next.title}</Button>
        <Button onClick={() => go('getting-started')}>See all steps</Button>
      </div>
      <IconButton icon={X} label="Hide this" onClick={setup.stopReminding} />
    </section>
  );
}
