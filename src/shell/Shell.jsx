import { useEffect, useMemo, useRef, useState } from 'react';
import { matchPath, Navigate, useLocation, useNavigate } from 'react-router';
import { Compass, Eye } from 'lucide-react';
import PlanGate from '../components/common/PlanGate';
import { dayOf, termNow } from '../lib/format';
import { planMeetsRequirement } from '../lib/planConfig';
import { AT_SCHOOL } from '../lib/place';
import { gradeCodesForSchool } from '../lib/schoolLevels';
import { supabase } from '../lib/supabase';
import { useLoad } from '../lib/useLoad';
import { isUnsaved, LEAVE } from '../lib/useUnsaved';
import { addressOf, setupSteps } from '../modules';
import { Button, Drawer, EmptyState, PageHeader, useAsk } from '../ui';
import ModuleArt from '../ui/ModuleArt';
import Connection from './Connection';
import BackupLine from './BackupLine';
import CopyLine from './CopyLine';
import Header from './Header';
import { helpFor } from './helpLoader';
import Landing from './Landing';
import { BottomBar, ModuleMenu, PageIcon, PageRows } from './Menus';
import { fetchPage } from './pageFiles';
import PageLoader, { PageGuard } from './PageLoader';
import Search from './Search';
import Today, { SetupCard } from './Today';
import { useSetup } from './useSetup';
import './shell.css';

const WEEK = 7 * 24 * 60 * 60 * 1000;

// The frame around every page, for whoever is signed in: menus, the top bar, search and
// help. Which page is open follows from the address.
//   person     { name, email, roles }, such as ['bursar', 'teacher']
//   access     what they can open and do: accessFor in src/modules
//   locked     the lock covers all this, so Ctrl K must not open anything on top of it
//   pageProps  what every page gets
//   isFromDevice   there is no answer, and the app goes by what this device kept
//   copy           the school keeps its records on its own computer, and this is the online copy
export default function Shell({ school, person, access: everything, plan, studentCount, staffCount, locked, isFromDevice, copy, pageProps, onLock, onSignOut }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const page = everything.at(pathname);
  // The module that is open. Links, search, help and the menu then keep to it. Someone with one
  // module is always in it, also on an address that leads nowhere.
  const key = page?.department || (everything.departments.length === 1 ? everything.departments[0].key : null);
  const access = useMemo(() => everything.within(key), [everything, key]);
  const { department, departments } = access;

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
  const help = useMemo(() => helpFor(department ? [department] : departments), [department, departments]);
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

  const steps = useMemo(() => setupSteps(departments), [departments]);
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
    if (unfinished && ['/', '/setup', '/settings'].includes(pathname)) checkSetup();
  }, [pathname, unfinished, checkSetup]);

  const title = page?.title || page?.label || 'Page not found';
  useEffect(() => { document.title = page?.id === 'home' ? 'LogiQ-Taaluma' : `${title} | LogiQ-Taaluma`; }, [page, title]);

  // Someone with one module uses the same few pages all day. Have them ready, also for when
  // the connection drops.
  useEffect(() => {
    if (departments.length !== 1) return undefined;
    const timer = setTimeout(() => {
      departments[0].pages.filter((item) => item.main).forEach((item) => fetchPage(item.load).catch(() => {}));
    }, 3000);
    return () => clearTimeout(timer);
  }, [departments]);

  // The logo is not worth waiting for: without it there are the first letters of the name.
  const [logo, setLogo] = useState(null);
  useLoad(school.id, async () => (await supabase.from('school_information').select('logo_url').eq('school_id', school.id).maybeSingle()).data?.logo_url || null, setLogo);

  // What the parts of today need to ask.
  const aboutNow = () => {
    const now = new Date();
    return {
      schoolId: school.id, can: access.can,
      classes: access.can('academics.see') ? gradeCodesForSchool(school.schoolType) : [...new Set(access.classes.map((c) => c.level_id))],
      teaches: access.can('academics.see') || access.classes.some((c) => c.subject_id),
      today: dayOf(now), year: now.getFullYear(), term: termNow(now), weekAgo: new Date(now.getTime() - WEEK).toISOString(),
    };
  };

  const shared = {
    ...pageProps, access, module: key, setup, school, person, go, focusMode,
    setFocusMode: (on) => setFullScreen(on ? pathname : null),
    onNavigateTo: go,
  };
  const isFront = !!page && !!department && page.id === department.front.id && (page.overview || department.pages.length > 1);

  let content;
  if (pathname === '/more' || (pathname === '/' && departments.length === 1)) {
    // Straight into the only module. /more was a page of its own once.
    content = <Navigate to={addressOf(access.find('home'))} replace />;
  } else if (!page) {
    content = <NoPage isElsewhere={everything.exists(pathname)} mayOpenAll={access.can('settings')} home={access.find('home')} onHome={() => go('home')} />;
  } else if (page.id === 'home') {
    content = <Landing {...{ access, person, setup }} counts={{ learners: studentCount, staff: staffCount }} />;
  } else if (page.plan && !planMeetsRequirement(plan, page.plan)) {
    content = <PlanGate currentPlan={plan} requiredPlan={page.plan} featureName={page.label} />;
  } else if (page.load) {
    content = <PageLoader load={page.load} initialTab={page.tab} about={matchPath(page.path, pathname).params} {...shared} />;
  }

  // A front page also has what needs this person today, and on a phone, where there is no menu
  // beside it, the list of its pages.
  if (isFront) {
    content = (
      <Today key={key} {...{ access, aboutNow }} isActive={!locked}>
        {key === 'settings' && <SetupCard setup={setup} go={go} />}
        <div className={`ui sh-front${page.load ? ' sh-phone-only' : ''}`} data-department={key}>
          <PageRows pages={department.pages.filter((item) => item !== page && !item.hidden)} about={!page.load} />
        </div>
        {page.load && content}
      </Today>
    );
  }

  return (
    <div className={`sh${focusMode ? ' sh-focus' : ''}`} onClickCapture={onLink}>
      <a href="#page" className="ui sh-skip" onClick={(event) => { event.preventDefault(); main.current.focus(); }}>Skip to the page</a>
      {!focusMode && <ModuleMenu {...{ access, page, school }} />}

      <div className="sh-body">
        {!focusMode && (
          <Header
            onFind={() => setFinding(true)} onHelp={() => setHelping(true)}
            {...{ access, setup, page, school, logo, person, studentCount, onLock, onSignOut }}
          />
        )}
        {everything.can('academics.own') && <Connection {...{ isFromDevice, page, go }} />}
        {copy && <CopyLine copy={copy} />}
        {AT_SCHOOL && everything.can('settings') && page?.id !== 'school-computer' && <BackupLine go={go} />}
        <main ref={main} id="page" className="sh-main" tabIndex={-1}>
          <div className="sh-page" data-department={key || undefined}>
            {!focusMode && page && page.id !== 'home' && !page.ownTitle && (
              <div className={`ui sh-title${isFront ? ' sh-banner' : ''}`}>
                {isFront ? <ModuleArt name={key} size={80} /> : <span className="sh-title-icon"><PageIcon page={page} size={25} /></span>}
                <PageHeader title={title} description={page.about} />
                {page.edits && !access.can(page.edits) && <p className="sh-look"><Eye size={18} />You can look here, but not change anything.</p>}
              </div>
            )}
            <PageGuard at={pathname}>{content}</PageGuard>
          </div>
        </main>
        {!focusMode && <BottomBar {...{ access, page }} />}
      </div>

      <Search open={finding} onClose={() => setFinding(false)} schoolId={school.id} {...{ access, go }} />
      <Drawer open={helping} title="Help" onClose={() => setHelping(false)}>
        <PageLoader load={help} {...{ access, page, title }} go={(id) => { setHelping(false); go(id); }} />
      </Drawer>
    </div>
  );
}

// An address that leads nowhere, or to a page this person may not open.
function NoPage({ isElsewhere, mayOpenAll, home, onHome }) {
  return (
    <div className="ui">
      <EmptyState
        icon={Compass}
        title={isElsewhere ? 'You cannot open this page' : 'There is no page here'}
        action={<Button variant="primary" onClick={onHome}>{home?.id === 'home' ? 'Go to all modules' : `Go to ${home?.title || home?.label}`}</Button>}
      >
        {isElsewhere
          ? mayOpenAll ? 'Its module is switched off. You can switch it on in Modules, under Settings.' : 'It belongs to a module, or to a part of one, that you do not have. If you need it, ask the school’s administrator.'
          : 'Check the address, or find the page from the menu.'}
      </EmptyState>
    </div>
  );
}
