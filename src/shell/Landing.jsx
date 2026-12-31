import { ArrowRight, CalendarDays, ListChecks, School } from 'lucide-react';
import { termNow } from '../lib/format';
import { EmptyState } from '../ui';
import ModuleArt from '../ui/ModuleArt';
import { CompassRose } from './CompassRose';
import { PageLink } from './Menus';
import { greeting } from './words';
import { useNow } from './useNow';
import './landing.css';

const WIDE = ['people', 'settings'];
const SHORTCUTS = 3;

// The page after signing in, for someone with more than one module: a card for each, with the
// pages that people need most.
//   counts   { learners, staff }, null while they are not known
//   setup    how far the setup of the school is. On a phone it stands here, not in the top bar
export default function Landing({ access, person, counts, setup }) {
  const now = useNow();
  const hello = greeting(now);
  const { departments } = access;
  const between = departments.filter((d) => !WIDE.includes(d.key)).length;
  return (
    <div className="ui sh-landing">
      <header className="sh-hero">
        <CompassRose className="sh-hero-rose" />
        <p className="sh-hero-day"><CalendarDays size={18} />{now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}<span>{termNow(now)}</span></p>
        <h1 className="ui-page-title" tabIndex={-1}>{person.name ? `${hello}, ${person.name}` : hello}</h1>
        {setup.remind && <PageLink page={access.find('getting-started')} className="sh-hero-setup"><ListChecks size={17} />Setup {setup.done} of {setup.total}</PageLink>}
        {departments.length > 0 && <p className="sh-hero-ask">Where would you like to work today?</p>}
      </header>
      {!departments.length ? (
        <EmptyState icon={School} title="No module is open to you yet">Ask the school’s administrator to choose what you work on.</EmptyState>
      ) : (
        <nav aria-label="Modules">
          <ul className={`sh-cards${between > 4 ? ' has-many' : ''}${between > 5 ? ' has-six' : ''}`} style={{ '--beside': between > 5 ? 3 : between || 1, '--beside-less': between > 4 ? 3 : between || 1 }}>
            {departments.map((d) => (
              <li key={d.key} className={`sh-card${WIDE.includes(d.key) ? ' sh-card-wide' : ''}`} data-department={d.key}>
                <PageLink page={d.front} className="sh-card-open">
                  <ModuleArt name={d.key} size={72} className="sh-card-art" />
                  <span className="sh-card-text"><strong>{d.label}</strong><span>{d.card}</span></span>
                  {d.key === 'people' && <Counts {...counts} />}
                  {d.key === 'settings' && <span className="sh-card-note">Administrators only</span>}
                  <span className="sh-card-go"><ArrowRight size={20} /></span>
                </PageLink>
                <Shortcuts department={d} />
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}

// Straight to a page of the module, past its front page.
function Shortcuts({ department: { label, front, pages } }) {
  const others = pages.filter((page) => page !== front && !page.hidden);
  const most = others.filter((page) => page.main);
  const shown = (most.length ? most : others).slice(0, SHORTCUTS);
  if (!shown.length) return null;
  return (
    <ul className="sh-card-pages" aria-label={`Pages of ${label}`}>
      {shown.map((page) => {
        const Icon = page.icon;
        return <li key={page.id}><PageLink page={page}>{Icon && <Icon size={18} />}{page.label}</PageLink></li>;
      })}
    </ul>
  );
}

// A dash while a number is not known: never a 0 that is not true.
function Counts({ learners, staff }) {
  const one = (number, singular, many) => <span><b>{number === null ? '–' : number.toLocaleString('en-KE')}</b> {number === 1 ? singular : many}</span>;
  return <span className="sh-card-counts">{one(learners, 'learner', 'learners')}{one(staff, 'on the staff', 'staff')}</span>;
}
