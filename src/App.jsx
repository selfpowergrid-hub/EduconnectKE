import { useState, useEffect, useMemo } from 'react';
import { BrowserRouter, useLocation, useNavigate } from 'react-router';
import PageLoader from './shell/PageLoader';
import Shell from './shell/Shell';
import { useAuth } from './contexts/AuthContext';
import { supabase } from './lib/supabase';
import { sendNow, unsentNow, useSending } from './lib/unsent';
import { examsOf } from './lib/teacherLists';
import { useKept } from './lib/useKept';
import { accessFor } from './modules';
import { PARENTS, lockNow } from './signin/device';
import Lock from './signin/Lock';
import SignIn from './signin/SignIn';
import { useParent } from './signin/useParent';
import { FeedbackProvider, useAsk } from './ui';
import { Closed, NoAnswer, NotLinked, Outdated, Waiting } from './signin/Waiting';

const newPassword = () => import('./signin/NewPassword');
const schoolForm = () => import('./signin/SchoolForm');
const parentPortal = () => import('./pages/parent/ParentPortal');

// Which screen to show: the parent portal, the sign-in pages, a new school's details, or the
// app itself. useTransitions={false}: when a page is still on its way, show at once that it
// was opened, not the old page until it has arrived.
export default function App() {
  return <BrowserRouter useTransitions={false}><Screens /></BrowserRouter>;
}

function Screens() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { person, account, locked, leaving, ended, tryAgain, signOut } = useAuth();
  const parent = useParent();

  // Whoever signs in next on this computer starts at the first page. The page that was open closes
  // first, because mark entry then sends what it still has to save.
  const leave = async (state) => {
    navigate('/', { replace: true, state });
    await new Promise((done) => { setTimeout(done); });
    await signOut();
  };

  // A new school starts at the first page, where the setup guide is named.
  const openSchool = () => {
    navigate('/', { replace: true });
    tryAgain();
  };

  // The address then says so, and a link to it opens the right form the next time.
  const signInParent = async (creds) => {
    await parent.signIn(creds);
    navigate(PARENTS, { replace: true });
  };
  const leaveParent = () => {
    navigate(PARENTS, { replace: true });
    parent.signOut();
  };

  // Parents have no account, so they never wait for one.
  if (parent.kept) return <FeedbackProvider><PageLoader load={parentPortal} parent={parent} onSignOut={leaveParent} /></FeedbackProvider>;
  // The link that schools give to parents. It also works for a parent who is on the staff and
  // signed in: the tab for staff takes them back to the app.
  if (pathname === PARENTS) return <SignIn onParent={signInParent} />;
  if (pathname === '/new-password') return <PageLoader load={newPassword} />;
  if (leaving) return <Waiting />;
  if (person === null) return <SignIn ended={ended} onParent={signInParent} />;

  const actions = { onTryAgain: tryAgain, onLeave: () => leave() };
  const screens = {
    ready: () => <FeedbackProvider key={person.id}><School user={person} account={account} locked={locked} onSignOut={actions.onLeave} /></FeedbackProvider>,
    new: () => <PageLoader load={schoolForm} user={person} onDone={openSchool} onLeave={actions.onLeave} />,
    unlinked: () => <NotLinked {...actions} />,
    closed: () => <Closed school={account.school} {...actions} />,
    outdated: () => <Outdated {...actions} />,
    failed: () => <NoAnswer {...actions} />,
  };

  // The lock comes on top, so what is open under it stays open.
  return (
    <>
      {account ? screens[account.status]() : !locked && <Waiting />}
      {locked && (
        <Lock
          email={person.email}
          name={account?.person?.full_name || account?.school?.schoolName}
          isOpen={!!account}
          onLeave={actions.onLeave}
          onForgot={() => leave({ form: 'forgot', who: person.email })}
        />
      )}
    </>
  );
}

// The app for someone whose school is known, with what several of its pages share.
function School({ user, account, locked, onSignOut }) {
  const { school, plan, person, roles, abilities, classes } = account;
  const access = useMemo(() => accessFor({ abilities, classes, switchedOn: school.departments }), [abilities, classes, school.departments]);
  const seesPeople = access.can('people.see');
  const seesExams = access.can('academics.own');

  // null = not counted yet, so no page shows a false 0.
  const [studentCount, setStudentCount] = useState(null);
  const [staffCount, setStaffCount] = useState(null);
  const [examsList, setExamsList] = useState([]);
  const exams = examsOf(school.id);
  const examsLoad = useKept(seesExams ? exams.name : null, exams.ask, setExamsList);
  const examsStatus = seesExams ? examsLoad.status : 'ready'; // 'loading' | 'ready' | 'failed'

  // Marks and registers of theirs that are still on this device are sent, whatever page is open.
  useSending({ isOn: seesExams, school: school.id, person: user.id, email: user.email, access, exams: examsStatus === 'ready' ? examsList : null });
  const ask = useAsk();
  const signOut = async () => {
    if (unsentNow() && navigator.onLine) await sendNow();
    const left = unsentNow();
    if (left && !await ask({
      title: `Sign out with ${left} not sent?`, action: 'Sign out', danger: true,
      body: 'What is not sent stays on this device, and is sent the next time you sign in here. Until then the school does not have it.',
    })) return;
    onSignOut();
  };

  useEffect(() => {
    if (seesPeople) fetchMetrics();
  }, [school.id, seesPeople]);

  const fetchMetrics = async () => {
    try {
      // Fetch student count
      const { count: sCount, error: sError } = await supabase
        .from('students')
        .select('*', { count: 'exact', head: true })
        .eq('school_id', school.id);
      
      if (sError) throw sError;
      setStudentCount(sCount || 0);

      // Fetch staff count
      const { count: stCount, error: stError } = await supabase
        .from('staff')
        .select('*', { count: 'exact', head: true })
        .eq('school_id', school.id);
      
      if (stError) throw stError;
      setStaffCount(stCount || 0);
    } catch (err) {
      console.error('Error fetching metrics:', err);
    }
  };

  return (
    <Shell
      school={school}
      person={{ name: person?.full_name || '', email: user.email, roles }}
      access={access}
      plan={plan}
      studentCount={studentCount}
      staffCount={staffCount}
      locked={locked}
      onLock={lockNow}
      onSignOut={signOut}
      isFromDevice={!!account.fromDevice}
      copy={account.copy}
      pageProps={{
        schoolConfig: school, currentPlan: plan, userEmail: user.email,
        examsList, setExamsList, examsStatus, onReloadExams: examsLoad.reload,
        studentCount, staffCount,
      }}
    />
  );
}
