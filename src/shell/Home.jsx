import { useEffect, useState } from 'react';
import { ChevronRight, School, X } from 'lucide-react';
import { ago } from '../lib/format';
import { Button, EmptyState, IconButton, Notice, PageHeader, Skeleton, StatTile } from '../ui';
import { PageLink } from './Menus';
import { greeting, numberWord } from './words';

const NEWEST = 6;

// The first page after signing in: how things stand, what needs this person, and what has
// happened. Every department adds its own parts (home in src/modules). figures: what they
// gave back so far (lib/useParts).
export default function Home({ access, figures, setup, school, person, go }) {
  const now = useNow();
  const hello = greeting(now);
  const parts = access.home.map((part) => ({ ...part, ...figures.of(part.id) }));
  const isWaiting = figures.isWaiting && !figures.isSlow; // the lists come in one go, unless it takes long

  // Someone who works in many departments sees one tile for each.
  const isShort = access.works.length > 2;
  const without = (status) => ({ value: null, note: status === 'failed' ? 'Did not load' : figures.isSlow ? 'Still loading' : 'Loading' });
  const tiles = parts.flatMap((part) => (part.tiles || []).filter((tile) => tile.main || !isShort).map((tile) => ({
    ...tile, id: `${part.id} ${tile.id}`, department: part.department,
    ...(part.figures ? part.figures.tiles[tile.id] : without(part.status)),
    ...(isShort && { label: part.department.label }),
  })));
  const all = (what) => parts.flatMap((part) => (part.figures?.[what] || []).map((row) => ({ ...row, id: `${part.id} ${row.id}`, department: part.department })));
  const needs = all('needs');
  const news = all('news').sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, NEWEST);

  let line = school.schoolName;
  if (!isWaiting && !setup.remind) {
    if (needs.length) line = `${numberWord(needs.length)} ${needs.length === 1 ? 'thing needs' : 'things need'} you today.`;
    else if (parts.length && parts.every((part) => part.figures?.needs)) line = 'Nothing needs you today.';
  }

  return (
    <div className="ui sh-home">
      <PageHeader title={person.name ? `${hello}, ${person.name}` : hello} description={line} />
      {!access.works.length && (
        <EmptyState icon={School} title="No pages are open to you yet">Ask the school’s administrator to choose what you work on.</EmptyState>
      )}
      {figures.hasFailed && (
        <Notice tone="bad" action={<Button small onClick={figures.retry}>Try again</Button>}>
          Not everything on this page could be loaded. Check your internet connection.
        </Notice>
      )}
      <SetupCard setup={setup} go={go} />
      {tiles.length > 0 && (
        <div className="sh-tiles">
          {tiles.map(({ id, department, label, value, note, page, open }) => (
            <StatTile key={id} icon={department.icon} data-department={department.key} {...{ label, value, note }} {...(access.find(page) && { as: PageLink, page: access.find(page), open })} />
          ))}
        </div>
      )}
      <div className="sh-lists">
        {isWaiting && <section><h2>Needs you today</h2><Skeleton /></section>}
        {!isWaiting && needs.length > 0 && (
          <section>
            <h2>Needs you today</h2>
            <ul>{needs.map((row) => <li key={row.id}><Need {...row} target={access.find(row.page)} /></li>)}</ul>
          </section>
        )}
        {!isWaiting && news.length > 0 && (
          <section>
            <h2>Latest</h2>
            <ul>{news.map((row) => <li key={row.id}><News {...row} target={access.find(row.page)} when={ago(row.at, now)} /></li>)}</ul>
          </section>
        )}
      </div>
      {figures.isWaiting && figures.isSlow && <p role="status">The rest is still loading.</p>}
    </div>
  );
}

// The time, to the minute, for the greeting and for "8 minutes ago".
function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60 * 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

// The whole row opens the page. On a wide screen it ends in what looks like a button.
function Need({ department, title, note, button, target, open }) {
  const Icon = department.icon;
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
  const row = <>{title}<span className="sh-row-about">{when}</span></>;
  return target ? <PageLink page={target} open={open} className="sh-news">{row}</PageLink> : <div className="sh-news">{row}</div>;
}

// How far the school is with setting up. It goes away when everything is done, or when
// it is closed; the guide itself stays under Help and in the account box.
function SetupCard({ setup, go }) {
  if (!setup.remind) return null;
  return (
    <section className="sh-setup-card" aria-label="Setting up">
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
