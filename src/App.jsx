import { useState, useEffect } from 'react';
import { BrowserRouter, useNavigate } from 'react-router';
import LoginPage from './pages/LoginPage';
import PageLoader from './shell/PageLoader';
import Shell from './shell/Shell';
import { useAuth } from './contexts/AuthContext';
import { supabase } from './lib/supabase';
import logo from './assets/logo.jpg';

const registration = () => import('./pages/Registration');
const parentPortal = () => import('./pages/parent/ParentPortal');

// Which screen to show: the parent portal, the sign-in page, a new school's
// registration, or the app itself. useTransitions={false}: when a page is still on its
// way, show at once that it was opened, not the old page until it has arrived.
export default function App() {
  return <BrowserRouter useTransitions={false}><Screens /></BrowserRouter>;
}

function Screens() {
  const navigate = useNavigate();
  const {
    user, session, schoolConfig, plan, isLoading, needsRegistration,
    role, teacherInfo, signOut, fetchSchoolForUser,
  } = useAuth();

  // Parent portal "session" — parents have no Supabase auth user; their lookup
  // result lives in sessionStorage for the tab and takes over the whole screen.
  const [parentSession, setParentSession] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem('parent_session') || 'null'); }
    catch { return null; }
  });

  const handleParentLogin = (data, creds) => {
    // Keep the login credentials in the session so the portal can re-query a
    // different fee year without asking the parent to sign in again.
    const withCreds = { ...data, _creds: creds || data?._creds || null };
    sessionStorage.setItem('parent_session', JSON.stringify(withCreds));
    setParentSession(withCreds);
  };

  const handleParentSignOut = () => {
    sessionStorage.removeItem('parent_session');
    setParentSession(null);
  };

  // Re-run the parent lookup for a chosen fee year (results are unchanged; only
  // the fee statement/summary is year-scoped). Returns true on success.
  const handleParentReloadYear = async (year) => {
    const creds = parentSession?._creds;
    if (!creds) return false;
    const { data, error } = await supabase.functions.invoke('parent-portal', {
      body: { ...creds, year },
    });
    if (error || !data || data.error) return false;
    handleParentLogin(data, creds);
    return true;
  };

  // State for metrics. null = not counted yet, so no page shows a false 0.
  const [studentCount, setStudentCount] = useState(null);
  const [staffCount, setStaffCount] = useState(null);

  useEffect(() => {
    if (schoolConfig?.id) {
      fetchExams();
      fetchMetrics();
    }
  }, [schoolConfig?.id]);

  const fetchExams = async () => {
    setExamsStatus('loading');
    try {
      const { data, error } = await supabase
        .from('exams')
        .select('*')
        .eq('school_id', schoolConfig.id)
        .order('display_order', { ascending: true, nullsFirst: false })
        .order('created_at', { ascending: true });
      
      if (error) throw error;
      setExamsList(data || []);
      setExamsStatus('ready');
    } catch (err) {
      console.error('Error fetching exams:', err);
      setExamsStatus('failed');
    }
  };

  const fetchMetrics = async () => {
    try {
      // Fetch student count
      const { count: sCount, error: sError } = await supabase
        .from('students')
        .select('*', { count: 'exact', head: true })
        .eq('school_id', schoolConfig.id);
      
      if (sError) throw sError;
      setStudentCount(sCount || 0);

      // Fetch staff count
      const { count: stCount, error: stError } = await supabase
        .from('staff')
        .select('*', { count: 'exact', head: true })
        .eq('school_id', schoolConfig.id);
      
      if (stError) throw stError;
      setStaffCount(stCount || 0);
    } catch (err) {
      console.error('Error fetching metrics:', err);
    }
  };
  
  // Elevated Exam State
  const [examsList, setExamsList] = useState([]);
  const [examsStatus, setExamsStatus] = useState('loading'); // 'loading' | 'ready' | 'failed'

  const handleRegistrationComplete = async (formData) => {
    console.log("Starting school registration update...", formData);
    try {
      const students = parseInt(formData.totalStudents) || 0;
      const cost = students <= 300 
        ? students * 35 
        : (300 * 35) + (students - 300) * 20;

      const dbPayload = {
        school_name: formData.schoolName,
        reg_number: formData.regNumber,
        county: formData.county,
        sub_county: formData.subCounty,
        email: user.email,
        phone: formData.phone,
        address: formData.address,
        school_type: formData.schoolType,
        activated_modules: formData.modules,
        plan: 'enterprise',
        user_id: user.id,
        total_students: students,
        subscription_cost: cost,
      };

      // First-time onboarding: honour the school code the admin picked at
      // signup. On subsequent saves we leave login_code untouched so a code
      // changed later (via Teacher Allocations) is not clobbered.
      if (!schoolConfig?.login_code) {
        const chosen = user?.user_metadata?.school_login_code;
        if (chosen) dbPayload.login_code = chosen;
      }

      console.log("Attempting Database Upsert for:", dbPayload.email);
      
      const { error } = await Promise.race([
        supabase.from('school_registrations').upsert([dbPayload], { onConflict: 'email' }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Database timeout after 30 seconds')), 30000))
      ]);

      if (error) {
        console.error("Supabase Database Error:", error);
        if (error.code === '42501') {
           alert('Permission Denied: Please ensure you ran the SQL script in the Supabase Editor.');
        } else {
           alert('Database Error: ' + error.message);
        }
        throw error;
      }
      
      console.log("Success! Data saved. Verifying...");
      await fetchSchoolForUser(user);
      navigate('/');
    } catch (err) {
      console.error('Final Registration Catch:', err);
      if (err.message === 'Database timeout after 30 seconds') {
        alert('The database is not responding. Please check your internet connection or Supabase project status.');
      }
      throw err;
    }
  };


  // Whoever signs in next on this computer starts at Home. The page that was open closes
  // first, because mark entry then sends what it still has to save.
  const leave = async () => {
    navigate('/', { replace: true });
    await new Promise((done) => { setTimeout(done); });
    signOut();
  };

  // --- Parent Portal (separate from the admin/teacher Supabase session) ---
  // Checked before the auth spinner so parents never wait on Supabase auth init.
  if (parentSession) {
    return <PageLoader load={parentPortal} data={parentSession} onSignOut={handleParentSignOut} onReloadYear={handleParentReloadYear} />;
  }

  // --- Loading State ---
  if (isLoading) {
    return (
      <div role="status" aria-label="Loading" style={{ height: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#FFFFFF" }}>
        <div className="spinner" style={{ width: 40, height: 40, border: "4px solid #DDE4EA", borderTop: "4px solid #123F6B", borderRadius: "50%" }}></div>
      </div>
    );
  }

  // --- Not Authenticated ---
  if (!session) {
    return <LoginPage onParentLogin={handleParentLogin} />;
  }

  // --- School Registration (no school for this email yet) ---
  if (needsRegistration || !schoolConfig) {
    return (
      <div style={{
        minHeight: '100vh', background: '#f5f2eb',
        fontFamily: "'Inter', sans-serif",
      }}>
        {/* Minimal header with sign out */}
        <div style={{
          padding: '16px 32px', display: 'flex', justifyContent: 'space-between',
          alignItems: 'center', borderBottom: '1px solid #e6dfd8', background: '#fff',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <img src={logo} alt="LogiQ-Taaluma Logo" style={{ width: 38, height: 38, borderRadius: 6, objectFit: 'contain', background: '#fff', border: '1px solid #ece5db', padding: 3, boxSizing: 'border-box' }} />
            <span style={{ fontFamily: "'EB Garamond', serif", fontSize: 20, fontWeight: 700, color: '#2a2421' }}>
              LogiQ-Taaluma
            </span>
          </div>
          <button onClick={leave} style={{
            padding: '8px 16px', background: 'none', border: '1px solid #e6dfd8',
            borderRadius: 8, fontSize: 13, fontWeight: 600, color: '#8a8fa8',
            cursor: 'pointer',
          }}>
            Sign Out
          </button>
        </div>
        <PageLoader
          load={registration}
          onComplete={handleRegistrationComplete}
          schoolConfig={null}
          userEmail={user?.email}
        />
      </div>
    );
  }

  // --- The app itself ---
  return (
    <Shell
      school={schoolConfig}
      // role is 'teacher' for everyone on the staff list; app_role is what they work as.
      person={{ name: teacherInfo?.full_name || '', email: user?.email, role: role === 'admin' ? 'admin' : teacherInfo?.app_role || 'teacher' }}
      plan={plan}
      studentCount={studentCount}
      onSignOut={leave}
      pageProps={{
        schoolConfig, role, teacherInfo, currentPlan: plan, userEmail: user?.email,
        examsList, setExamsList, examsStatus, onReloadExams: fetchExams,
        studentCount, staffCount,
      }}
    />
  );
}
