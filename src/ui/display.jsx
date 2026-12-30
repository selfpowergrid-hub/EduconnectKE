import { useId } from 'react';
import { ChevronRight, CircleAlert, CircleCheck, Info, TriangleAlert } from 'lucide-react';
import { Button } from './Button';
import ModuleArt from './ModuleArt';

// The pieces that only show things.
// tone: 'good', 'warn', 'bad', 'info' or 'neutral'. Each comes with its own
// picture, so nothing depends on colour alone.
const TONE_ICONS = { good: CircleCheck, warn: TriangleAlert, bad: CircleAlert, info: Info };

// The title of the page that is open. The frame shows it (src/shell/Shell.jsx), and moves
// the keyboard to it when a page is opened from a menu.
export function PageHeader({ title, description, children }) {
  return (
    <div className="ui-page-head">
      <div>
        <h1 className="ui-page-title" tabIndex={-1}>{title}</h1>
        {description && <p className="ui-lead">{description}</p>}
      </div>
      {children && <div className="ui-actions">{children}</div>}
    </div>
  );
}

export function Section({ title, description, level = 2, actions, children }) {
  const id = useId();
  const Heading = `h${level}`;
  return (
    <section className="ui-section" aria-labelledby={id}>
      <div className="ui-section-head">
        <div>
          <Heading id={id} className="ui-section-title">{title}</Heading>
          {description && <p className="ui-lead">{description}</p>}
        </div>
        {actions && <div className="ui-actions">{actions}</div>}
      </div>
      {children}
    </section>
  );
}

export function Badge({ tone = 'neutral', children }) {
  const Icon = TONE_ICONS[tone];
  return <span className={`ui-badge ui-tone-${tone}`}>{Icon && <Icon size={15} />}{children}</span>;
}

// A message that stays on the page. action: an optional button.
export function Notice({ tone = 'info', action, children }) {
  const Icon = TONE_ICONS[tone] || Info;
  return (
    <div className={`ui-notice ui-tone-${tone}`} role={tone === 'bad' ? 'alert' : undefined}>
      <Icon size={19} />
      <div>{children}</div>
      {action}
    </div>
  );
}

// One figure. Leave value as null until it is known: it shows a dash, never a 0
// that only means "not loaded yet". With onClick, or as={a link} and what that link
// needs, the tile opens a page. art: the picture of this module, in place of an icon.
export function StatTile({ icon, art, label, value, note, as, ...rest }) {
  const Icon = icon;
  const Tile = as || (rest.onClick ? 'button' : 'div');
  const opens = Tile !== 'div';
  return (
    <Tile className="ui-stat" type={Tile === 'button' ? 'button' : undefined} {...rest}>
      <span className="ui-stat-label">{art ? <ModuleArt name={art} size={42} /> : <Icon size={21} />}{label}{opens && <ChevronRight size={19} className="ui-stat-go" />}</span>
      <span>
        <span className="ui-stat-value">{typeof value === 'number' ? value.toLocaleString('en-KE') : value ?? '–'}</span>
        {note && <span className="ui-stat-note">{note}</span>}
      </span>
    </Tile>
  );
}

// A way into another page.
export function LinkTile({ icon, label, note, onClick }) {
  const Icon = icon;
  return (
    <button type="button" className="ui-link-tile" onClick={onClick}>
      <span className="ui-link-tile-icon"><Icon size={21} /></span>
      <span>
        <span className="ui-link-tile-label">{label}</span>
        <span className="ui-link-tile-note">{note}</span>
      </span>
    </button>
  );
}

// For a list with nothing in it: say why, and give the next step as a button.
export function EmptyState({ icon, title, children, action }) {
  const Icon = icon;
  return (
    <div className="ui-empty">
      {Icon && <Icon size={30} strokeWidth={1.7} />}
      <p className="ui-empty-title">{title}</p>
      {children && <p className="ui-empty-text">{children}</p>}
      {action}
    </div>
  );
}

// In place of figures that are not here: grey lines while they load, or a way to ask for
// them again when they did not arrive. children: what did not load, as a sentence.
export function Waiting({ label, rows, failed, onRetry, children = 'This did not load.' }) {
  if (!failed) return <Skeleton label={label} rows={rows} />;
  return <Notice tone="bad" action={<Button small onClick={onRetry}>Try again</Button>}>{children} Check your internet connection.</Notice>;
}

// Grey lines while a list loads.
export function Skeleton({ label = 'Loading', rows = 3 }) {
  return (
    <div className="ui-skeleton" role="status" aria-label={label}>
      {Array.from({ length: rows }, (_, i) => <span key={i} />)}
    </div>
  );
}
