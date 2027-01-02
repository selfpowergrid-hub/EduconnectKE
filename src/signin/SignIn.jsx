import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { Notice, Tabs } from '../ui';
import { AT_SCHOOL } from '../lib/place';
import { PARENTS, knownSchool, lastTab, rememberSchool, schoolInLink } from './device';
import Forgot from './Forgot';
import Frame from './Frame';
import ParentForm from './ParentForm';
import Register from './Register';
import StaffForm from './StaffForm';

const TABS = [{ id: 'staff', label: 'Staff' }, { id: 'parent', label: 'Parent or guardian' }];

// What people see when nobody is signed in. It comes up at any address, and leaves the
// address alone: that is the page they get once they are signed in.
//   ended      they were signed in, and did not sign out themselves
//   onParent   signs a parent in
export default function SignIn({ ended, onParent }) {
  const { pathname, search, state } = useLocation();
  const navigate = useNavigate();
  const isForParents = pathname === PARENTS;
  const [tab, setTab] = useState(isForParents ? 'parent' : lastTab);
  const [school, setSchool] = useState(() => (isForParents && schoolInLink(search)) || knownSchool());

  useEffect(() => {
    document.title = 'Sign in | LogiQ-Taaluma';
    return () => { document.title = 'LogiQ-Taaluma'; };
  }, []);

  // The other forms are steps in the browser's history, so its Back button works.
  const here = { pathname, search };
  const open = (form, who) => navigate(here, { state: { form, who } });
  const back = () => navigate(here, { replace: true });
  if (state?.form === 'forgot') return <Forgot who={state.who} onBack={back} />;
  if (state?.form === 'register') return <Register onBack={back} />;

  const forgetSchool = () => {
    rememberSchool(null);
    setSchool(null);
    if (isForParents) navigate(PARENTS, { replace: true });
  };
  // There is no page of the app at the address for parents.
  const choose = (id) => {
    setTab(id);
    if (isForParents && id === 'staff') navigate('/', { replace: true });
  };
  return (
    <Frame
      title={school?.name ? `Sign in to ${school.name}` : 'Sign in'}
      about={school && <>School code {school.code}. <button type="button" className="ui-link" onClick={forgetSchool}>Not your school?</button></>}
      foot={!AT_SCHOOL && <>New to Taaluma? <button type="button" className="ui-link" onClick={() => open('register')}>Register your school</button></>}
    >
      {ended && <Notice tone="info">You have been signed out. Sign in again to go on.</Notice>}
      <div className="si-tabs">
        <Tabs label="Who are you?" tabs={TABS} value={tab} onChange={choose}>
          {tab === 'staff' ? <StaffForm onForgot={(who) => open('forgot', who)} /> : <ParentForm school={school} onParent={onParent} />}
        </Tabs>
      </div>
    </Frame>
  );
}
