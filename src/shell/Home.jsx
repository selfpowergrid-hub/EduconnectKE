import { useState } from 'react';
import { ChevronRight, GraduationCap, School, Users, X } from 'lucide-react';
import { Button, EmptyState, IconButton, PageHeader, StatTile } from '../ui';
import { PageLink, PageRows } from './Menus';
import PageLoader from './PageLoader';
import { greeting } from './words';

// The first page after signing in. Someone who works in one department gets its front
// page here. The admin gets a way into every department.
export default function Home(props) {
  const { access, school, person } = props;
  const [hello] = useState(() => greeting());
  const front = access.works.length === 1 && access.works[0].pages.find((page) => page.overview);
  return (
    <>
      <div className="ui sh-title"><PageHeader title={person.name ? `${hello}, ${person.name}` : hello} description={school.schoolName} /></div>
      {front && <PageLoader load={front.load} initialTab={front.tab} {...props} />}
      {access.works.length > 1 && <Departments {...props} />}
      {!access.works.length && (
        <div className="ui">
          <EmptyState icon={School} title="No pages are open to you yet">Ask the school’s admin to choose what you work on.</EmptyState>
        </div>
      )}
    </>
  );
}

function Departments({ access, setup, go, studentCount, staffCount }) {
  return (
    <div className="ui sh-home">
      <SetupCard setup={setup} go={go} />
      <div className="ui-tiles" data-department="people">
        <StatTile icon={GraduationCap} label="Learners" value={studentCount} note="On the register" onClick={() => go('students')} />
        <StatTile icon={Users} label="Staff" value={staffCount} note="Teaching and non-teaching" onClick={() => go('teachers')} />
      </div>
      <div className="sh-cards">
        {access.departments.map((d) => {
          const Icon = d.icon;
          const pages = d.groups.flatMap((group) => group.pages).filter((page) => !page.overview);
          const main = pages.filter((page) => page.main);
          return (
            <section key={d.key} className="sh-card" data-department={d.key}>
              <PageLink page={d.groups[0].pages[0]} className="sh-card-head">
                <span className="ui-link-tile-icon"><Icon size={21} /></span>
                <span>
                  <h2>{d.label}</h2>
                  <span className="sh-row-about">{d.about}</span>
                </span>
                <ChevronRight size={19} />
              </PageLink>
              <PageRows pages={main.length ? main : pages} />
            </section>
          );
        })}
      </div>
    </div>
  );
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
