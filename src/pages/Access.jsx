import { useMemo, useState } from 'react';
import { UserPlus } from 'lucide-react';
import { ago, inWords } from '../lib/format';
import { supabase } from '../lib/supabase';
import { useLoad } from '../lib/useLoad';
import { DEPARTMENTS } from '../modules';
import { modulesOf, roleNames } from '../modules/roles';
import { Badge, Button, EmptyState, Section, Table, Waiting } from '../ui';
import { get } from '../lib/saving';
import { NewSignIn, SignIn } from './AccessSignIn';
import AccessLevels from './AccessLevels';
import './Access.css';

// Settings, Users and access: who can sign in, which modules each of them can open, and what each
// role may do.
export default function Access({ school, person, go }) {
  const [figures, setFigures] = useState(null);
  const [open, setOpen] = useState({ turn: 0 }); // the window that is open: { about: a person or 'new' }

  const load = useLoad(school.id, async () => {
    const [staff, signIns, levels, own] = await Promise.all([
      get(supabase.from('staff').select('id, full_name, role, phone, email, auth_user_id, app_roles').eq('school_id', school.id).order('full_name')),
      get(supabase.rpc('get_sign_ins', { p_school_id: school.id })),
      get(supabase.from('role_levels').select('*')),
      get(supabase.from('staff_levels').select('staff_id, department, level').eq('school_id', school.id)),
    ]);
    return { staff, signIns, levels, own };
  }, setFigures);

  const people = useMemo(() => {
    const signIns = new Map((figures?.signIns || []).map((one) => [one.staff_id, one]));
    const all = (figures?.staff || []).map((one) => {
      const { email: address, last } = signIns.get(one.id) || {};
      return { ...one, address, last, own: figures.own.filter((row) => row.staff_id === one.id), isMe: !!address && address.toLowerCase() === person.email.toLowerCase() };
    });
    const having = all.filter((one) => one.auth_user_id);
    return {
      without: all.filter((one) => !one.auth_user_id),
      // Those whose sign-in was taken away come last.
      having: [...having.filter((one) => one.app_roles.length), ...having.filter((one) => !one.app_roles.length)],
    };
  }, [figures, person.email]);

  if (!figures) return <div className="ui"><Waiting label="Loading the roles" rows={6} failed={load.status === 'failed'} onRetry={load.reload}>The roles did not load.</Waiting></div>;

  // A new turn is a new window, with nothing in it from the last one.
  const show = (about) => setOpen(({ turn }) => ({ turn: turn + 1, about, isOpen: true }));
  const close = () => setOpen((was) => ({ ...was, isOpen: false }));
  const shared = { open: !!open.isOpen, onClose: close, onSaved: load.reload, levels: figures.levels, people: people.having, school };

  const having = DEPARTMENTS.filter((d) => ['people', 'settings'].includes(d.key) || school.departments.includes(d.key)).map((d) => d.key);
  const modules = (one) => {
    if (one.app_roles.includes('admin')) return 'All of them, with Settings';
    const theirs = modulesOf({ levels: figures.levels, own: one.own, roles: one.app_roles, having });
    return DEPARTMENTS.filter((d) => theirs.includes(d.key)).map((d) => d.label).join(', ') || 'None';
  };

  const columns = [
    {
      key: 'full_name', label: 'Name',
      render: (one) => (
        <>
          <button type="button" className="ui-link" onClick={() => show(one)}>{one.full_name}</button>
          <span className="ui-small">{[one.isMe && 'You', one.role].filter(Boolean).join(' · ')}</span>
        </>
      ),
    },
    { key: 'roles', label: 'Roles', render: (one) => (one.app_roles.length ? roleNames(one.app_roles) : <Badge>Taken away</Badge>) },
    { key: 'modules', label: 'Modules', render: (one) => (one.app_roles.length ? <>{modules(one)}{one.own.length > 0 && <span className="ui-small">Chosen for them</span>}</> : '–') },
    { key: 'address', label: 'Signs in with', isWide: true, render: (one) => <span className="ac-address">{one.address || '–'}</span> },
    { key: 'last', label: 'Last signed in', isWide: true, render: (one) => (one.last ? ago(one.last) : 'Not yet') },
  ];
  const admins = people.having.filter((one) => one.app_roles.includes('admin')).map((one) => one.full_name);

  return (
    <div className="ui ui-page">
      <Section
        title="People with a sign-in"
        description={`Press a name to choose their modules, or to change their roles or their password. The school’s own sign-in, ${school.email}, always has everything${admins.length ? `, and so ${admins.length > 1 ? 'have' : 'has'} ${inWords(admins)}` : ''}.`}
        actions={<Button variant="primary" icon={UserPlus} onClick={() => show('new')}>Give a sign-in</Button>}
      >
        {people.having.length
          ? <Table label="People with a sign-in" columns={columns} rows={people.having} most={25} />
          : (
            <EmptyState title="Only the school’s own sign-in is used now">
              Give everyone their own. Then each person sees only their own modules, and the audit log shows who did what.
            </EmptyState>
          )}
      </Section>

      <AccessLevels levels={figures.levels} people={people.having} school={school} onSaved={load.reload} />

      {open.about && open.about !== 'new' && <SignIn key={open.turn} {...shared} person={open.about} />}
      {open.about === 'new' && <NewSignIn key={open.turn} {...shared} staff={people.without} onStaff={() => go('teachers')} />}
    </div>
  );
}
