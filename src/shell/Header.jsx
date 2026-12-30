import { useEffect, useRef, useState } from 'react';
import { CircleHelp, ListChecks, LockKeyhole, LogOut, Search } from 'lucide-react';
import { yearlyCost } from '../lib/planConfig';
import { Button } from '../ui';
import { roleNames } from '../modules/roles';
import { PageLink, SchoolMark } from './Menus';
import { initials, searchWords } from './words';

const NO_NAME = 'School account';
const isMac = /Mac|iPhone|iPad/.test(navigator.platform);

// The bar at the top. In a module the menu says where you are; on a phone, where there is no
// menu, this does, and the search box is a button. Outside the modules it names the school.
export default function Header({ access, setup, page, school, logo, person, studentCount, onFind, onHelp, onLock, onSignOut }) {
  const { department } = access;
  const roles = roleNames(person.roles);
  return (
    <header className={`ui sh-head${department ? '' : ' sh-head-school'}`}>
      <div className="sh-head-place">
        <SchoolMark name={school.schoolName} logo={logo} />
        <div>
          <p className="sh-head-title">{department?.label || school.schoolName}</p>
          <p className="sh-head-sub">{department ? school.schoolName : roles}</p>
        </div>
      </div>

      <button type="button" className="sh-find" onClick={onFind} aria-keyshortcuts={isMac ? 'Meta+K' : 'Control+K'}>
        <Search size={20} />
        <span className="sh-find-text">{searchWords(access.sources).box}</span>
        <kbd aria-hidden="true">{isMac ? '⌘ K' : 'Ctrl K'}</kbd>
      </button>

      <div className="sh-head-side">
        {setup.remind && page?.id !== 'getting-started' && (
          <PageLink page={access.find('getting-started')} className="sh-setup"><ListChecks size={18} />Setup {setup.done} of {setup.total}</PageLink>
        )}
        <button type="button" className="sh-head-button" onClick={onHelp} aria-label="Help" title="Help"><CircleHelp size={22} /></button>
        <span className="sh-who"><strong>{person.name || NO_NAME}</strong><span>{roles}</span></span>
        <Account {...{ access, school, person, studentCount, onLock, onSignOut }} />
      </div>
    </header>
  );
}

// Who is signed in, the lock, and signing out.
function Account({ access, school, person, studentCount, onLock, onSignOut }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const button = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const outside = (event) => { if (!box.current.contains(event.target)) setOpen(false); };
    const escape = (event) => { if (event.key === 'Escape') { setOpen(false); button.current.focus(); } };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  const runsTheSchool = access.can('settings');
  const setup = access.find('getting-started');
  return (
    <div className="sh-account" ref={box}>
      <button ref={button} type="button" className="sh-avatar" aria-label="Your account" aria-expanded={open} title={person.name || person.email} onClick={() => setOpen(!open)}>
        {initials(person.name || NO_NAME)}
      </button>
      {open && (
        <div className="sh-account-box">
          <div>
            <p className="sh-account-name">{person.name || school.schoolName}</p>
            {person.name && <p>{school.schoolName}</p>}
            <p className="sh-account-mail">{person.email}</p>
            <p>{roleNames(person.roles)}</p>
          </div>
          <dl>
            {school.schoolCode && <div><dt>School code</dt><dd>{school.schoolCode}</dd></div>}
            {runsTheSchool && studentCount !== null && (
              <>
                <div><dt>Learners</dt><dd>{studentCount.toLocaleString('en-KE')}</dd></div>
                <div><dt>Cost for a year</dt><dd>KES {yearlyCost(studentCount).toLocaleString('en-KE')}</dd></div>
              </>
            )}
          </dl>
          {runsTheSchool && <p className="sh-account-note">KES 35 for each of the first 300 learners, then KES 20 each.</p>}
          {setup && <PageLink page={setup} className="sh-account-link" onClick={() => setOpen(false)}><ListChecks size={18} />Getting started</PageLink>}
          <Button icon={LockKeyhole} onClick={() => { setOpen(false); onLock(); }}>Lock</Button>
          <Button icon={LogOut} onClick={onSignOut}>Sign out</Button>
        </div>
      )}
    </div>
  );
}
