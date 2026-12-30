import { ArrowRight, School } from 'lucide-react';
import { EmptyState } from '../ui';
import { PageLink } from './Menus';
import { greeting } from './words';
import { useNow } from './useNow';

const WIDE = ['people', 'settings'];

// The page after signing in, for someone with more than one module: a card for each.
//   counts   { learners, staff }, null while they are not known
export default function Landing({ access, person, counts }) {
  const hello = greeting(useNow());
  const { departments } = access;
  return (
    <div className="ui sh-landing">
      <header>
        <h1 className="ui-page-title" tabIndex={-1}>{person.name ? `${hello}, ${person.name}` : hello}</h1>
        {departments.length > 0 && <p>Where would you like to work today?</p>}
      </header>
      {!departments.length ? (
        <EmptyState icon={School} title="No module is open to you yet">Ask the school’s administrator to choose what you work on.</EmptyState>
      ) : (
        <nav aria-label="Modules">
          <ul className="sh-cards">
            {departments.map((d) => {
              const Icon = d.icon;
              return (
                <li key={d.key} className={WIDE.includes(d.key) ? 'sh-card-wide' : undefined}>
                  <PageLink page={d.front} className="sh-card" data-department={d.key}>
                    <span className="sh-card-icon"><Icon size={26} strokeWidth={1.8} /></span>
                    <span className="sh-card-text"><strong>{d.label}</strong><span>{d.card}</span></span>
                    {d.key === 'people' && <Counts {...counts} />}
                    {d.key === 'settings' && <span className="sh-card-note">Administrators only</span>}
                    <ArrowRight size={20} className="sh-card-go" />
                  </PageLink>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </div>
  );
}

// A dash while a number is not known: never a 0 that is not true.
function Counts({ learners, staff }) {
  const one = (number, singular, many) => <span><b>{number === null ? '–' : number.toLocaleString('en-KE')}</b> {number === 1 ? singular : many}</span>;
  return <span className="sh-card-counts">{one(learners, 'learner', 'learners')}{one(staff, 'on the staff', 'staff')}</span>;
}
