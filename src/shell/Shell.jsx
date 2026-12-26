import { useEffect, useMemo, useRef, useState } from 'react';
import { matchPath, useLocation, useNavigate } from 'react-router';
import { Compass, Eye } from 'lucide-react';
import PlanGate from '../components/common/PlanGate';
import { dayOf, termNow } from '../lib/format';
import { planMeetsRequirement } from '../lib/planConfig';
import { gradeCodesForSchool } from '../lib/schoolLevels';
import { useParts } from '../lib/useParts';
import { isUnsaved, LEAVE } from '../lib/useUnsaved';
import { addressOf, isAboutOne, setupSteps } from '../modules';
import { Button, Drawer, EmptyState, PageHeader, useAsk } from '../ui';
import Header from './Header';
import { helpFor } from './helpLoader';
import Home from './Home';
import { BottomBar, DepartmentBar, PageMenu, PageRows } from './Menus';
import { fetchPage } from './pageFiles';
import PageLoader, { PageGuard } from './PageLoader';
import Search from './Search';
import { useSetup } from './useSetup';
import './shell.css';

const WEEK = 7 * 24 * 60 * 60 * 1000;

// The frame around every page, for whoever is signed in: menus, the top bar, search and
// help. Which page is open follows from the address.
//   person     { name, email, roles }, such as ['bursar', 'teacher']
//   access     what they can open and do: accessFor in src/modules
//   locked     the lock covers all this, so Ctrl K must not open anything on top of it
//   pageProps  what every page gets
export default function Shell({ school, person, access, plan, studentCount, locked, pageProps, onLock, onSignOut }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const page = access.at(pathname);
  const department = access.departments.find((d) => d.key === page?.department) || null;

  // Something on this page may not be saved yet: ask first.
  const ask = useAsk();
  const leaveFor = async (address) => {
    if (!isUnsaved() || await ask(LEAVE)) navigate(address);
  };
  const onLink = (event) => {
    const link = event.target.closest('a[href]');
    if (!link || !isUnsaved() || event.button || event.ctrlKey || event.metaKey || event.shiftKey || link.target || link.origin !== window.location.origin || link.hash) return;
    event.preventDefault();
    event.stopPropagation();
    leaveFor(link.pathname + link.search);
  };

  // go('fees', { learner: id }) opens a page by its id, at one learner.
  const go = (id, open) => {
    const target = access.find(id);
    if (target) leaveFor(addressOf(target, open));
  };

  // A page can ask for the whole screen, as mark entry does. That ends when it is left.
  const [fullScreen, setFullScreen] = useState(null);
  if (fullScreen && fullScreen !== pathname) setFullScreen(null);
  const focusMode = fullScreen === pathname;

  const [finding, setFinding] = useState(false);
  const [helping, setHelping] = useState(false);
  const help = useMemo(() => helpFor(access.departments), [access]);
  useEffect(() => {
    if (locked) return undefined;
    const press = (event) => {
      if (event.key.toLowerCase() !== 'k' || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
      event.preventDefault(); // the browser has its own use for Ctrl K
      setHelping(false);
      setFinding(true);
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, [locked]);

  const steps = useMemo(() => setupSteps(access.departments), [access]);
  const setup = useSetup(access.can('settings') ? school.id : null, steps);

  // After a new page is opened: start at its top, and let the keyboard and screen readers
  // go on from its title. Not on the first page, which nobody chose from a menu.
  const main = useRef(null);
  const opened = useRef(pathname);
  const { unfinished, load: { reload: checkSetup } } = setup;
  useEffect(() => {
    if (opened.current === pathname) return;
    opened.current = pathname;
    main.current.scrollTo({ top: 0, behavior: 'instant' });
    (main.current.querySelector('h1') || main.current).focus({ preventScroll: true });
    if (unfinished && (pathname === '/' || pathname === '/setup')) checkSetup();
  }, [pathname, unfinished, checkSetup]);

  const title = page?.title || page?.label || 'Page not found';
  useEffect(() => { document.title = page?.id === 'home' ? 'LogiQ-Taaluma' : `${title} | LogiQ-Taaluma`; }, [page, title]);

  // Someone who works in one department uses the same few pages all day. Have them ready,
  // also for when the connection drops.
  useEffect(() => {
    if (access.works.length !== 1) return undefined;
    const timer = setTimeout(() => {
      access.works[0].pages.filter((item) => item.main).forEach((item) => fetchPage(item.load).catch(() => {}));
    }, 3000);
    return () => clearTimeout(timer);
  }, [access]);

  // What Home shows. It is kept here, so it is there at once when someone comes back to Home.
  const home = useParts(access.home, () => {
    const now = new Date();
    return {
      schoolId: school.id, can: access.can,
      classes: access.can('academics.see') ? gradeCodesForSchool(school.schoolType) : [...new Set(access.classes.map((c) => c.level_id))],
      teaches: access.can('academics.see') || access.classes.some((c) => c.subject_id),
      today: dayOf(now), year: now.getFullYear(), term: termNow(now), weekAgo: new Date(now.getTime() - WEEK).toISOString(),
    };
  }, { isOpen: page?.id === 'home', refresh: !locked });

  const shared = {
    ...pageProps, access, setup, school, person, go, focusMode,
    setFocusMode: (on) => setFullScreen(on ? pathname : null),
    onNavigateTo: go,
  };
  const isPhoneFront = !!page && page.path === department?.path;

  let content;
  if (!page) {
    content = <NoPage isElsewhere={access.exists(pathname)} mayOpenAll={access.can('settings')} onHome={() => go('home')} />;
  } else if (page.id === 'home') {
    content = <Home figures={home} {...{ access, setup, school, person, go }} />;
  } else if (page.id === 'more') {
    content = access.departments.map((d) => (
      <section key={d.key} className="ui sh-more" data-department={d.key}>
        <h2>{d.label}</h2>
        <PageRows pages={d.pages.filter((item) => (item.path !== d.path || item.overview) && !isAboutOne(item))} />
      </section>
    ));
  } else if (page.plan && !planMeetsRequirement(plan, page.plan)) {
    content = <PlanGate currentPlan={plan} requiredPlan={page.plan} featureName={page.label} />;
  } else if (page.load) {
    content = <PageLoader load={page.load} initialTab={page.tab} about={matchPath(page.path, pathname).params} {...shared} />;
  }

  return (
    <div className={`sh${focusMode ? ' sh-focus' : ''}`} onClickCapture={onLink}>
      <a href="#page" className="ui sh-skip" onClick={(event) => { event.preventDefault(); main.current.focus(); }}>Skip to the page</a>
      {!focusMode && access.works.length > 1 && <DepartmentBar {...{ access, department, page, school }} />}
      {!focusMode && <PageMenu {...{ access, department, page, school }} />}

      <div className="sh-body">
        {!focusMode && (
          <Header
            title={department?.label || (page?.id === 'home' || !page ? school.schoolName : page.label)}
            onFind={() => setFinding(true)} onHelp={() => setHelping(true)}
            {...{ access, setup, page, school, person, studentCount, onLock, onSignOut }}
          />
        )}
        <main ref={main} id="page" className="sh-main" tabIndex={-1}>
          <div className="sh-page">
            {!focusMode && page && page.id !== 'home' && !page.ownTitle && (
              <div className="ui sh-title">
                <PageHeader title={title} description={page.about} />
                {page.edits && !access.can(page.edits) && <p className="sh-look"><Eye size={18} />You can look here, but not change anything.</p>}
              </div>
            )}
            {/* On a phone there is no menu beside the page, so a department's front page lists its pages. */}
            {isPhoneFront && (
              <div className={`ui sh-front${page.load ? ' sh-phone-only' : ''}`} data-department={department.key}>
                <PageRows pages={department.pages.filter((item) => item !== page && !item.hidden)} about={!page.load} />
              </div>
            )}
            <PageGuard at={pathname}>{content}</PageGuard>
          </div>
        </main>
        {!focusMode && <BottomBar {...{ access, department, page }} />}
      </div>

      <Search
        open={finding} onClose={() => setFinding(false)} schoolId={school.id}
        department={(department || (access.works.length === 1 ? access.works[0] : null))?.key} {...{ access, go }}
      />
      <Drawer open={helping} title="Help" onClose={() => setHelping(false)}>
        <PageLoader load={help} {...{ access, page, title }} go={(id) => { setHelping(false); go(id); }} />
      </Drawer>
    </div>
  );
}

// An address that leads nowhere, or to a page this person may not open.
function NoPage({ isElsewhere, mayOpenAll, onHome }) {
  return (
    <div className="ui">
      <EmptyState
        icon={Compass}
        title={isElsewhere ? 'You cannot open this page' : 'There is no page here'}
        action={<Button variant="primary" onClick={onHome}>Go to Home</Button>}
      >
        {isElsewhere
          ? mayOpenAll ? 'Its department is switched off. You can switch it on in Departments, under Settings.' : 'Your sign-in does not include it. If you need it, ask the school’s administrator.'
          : 'Check the address, or find the page from Home.'}
      </EmptyState>
    </div>
  );
}
