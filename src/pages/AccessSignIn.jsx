import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { ago, inWords } from '../lib/format';
import { supabase } from '../lib/supabase';
import { DEPARTMENTS } from '../modules';
import { given, levelNames, levelOf, LEVELS, modulesOf, ROLES } from '../modules/roles';
import { Problem, staffAccount } from '../signin/requests';
import { Button, Choice, Drawer, EmptyState, Field, Notice, PasswordField, Section, useAsk, useToast } from '../ui';
import { get, saveProblem } from '../lib/saving';

// What a window is doing: run(job) says when it is busy, and what went wrong.
function useSave() {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const run = async (job) => {
    setBusy(true);
    setProblem('');
    try {
      await job();
    } catch (error) {
      setProblem(error instanceof Problem ? error.message : saveProblem(error));
    } finally {
      setBusy(false);
    }
  };
  return { busy, problem, setProblem, run };
}

// "People: View. Academics: Own classes."
function about(role, levels) {
  if (role.id === 'admin') return 'Everything, with Settings: also who may do what.';
  const parts = DEPARTMENTS.map((d) => [d.label, levelOf(levels, role.id, d.key)]).filter(([, level]) => level.id !== 'none');
  return parts.map(([label, level]) => `${label}: ${level.name}.`).join(' ') || 'Nothing yet. Give it something in the table on this page.';
}

const Roles = ({ levels, chosen, onChange, disabled }) => (
  <div className="ui-choices" role="group" aria-label="Roles">
    {ROLES.map((role) => (
      <Choice
        key={role.id} type="checkbox" label={role.name} note={about(role, levels)} checked={chosen.includes(role.id)} disabled={disabled}
        onChange={(event) => onChange(event.target.checked ? [...chosen, role.id] : chosen.filter((id) => id !== role.id))}
      />
    ))}
  </div>
);

// What a level gives, for where the lesser levels do not stand above it.
const alone = (department, level) => {
  const all = LEVELS[department];
  const lesser = all[all.findIndex((one) => one.id === level.id) - 1];
  return level.about.replace(/^Also /, () => `The same as “${lesser.name}”, and also `);
};

// The modules of one person. Each starts as their roles say, and any of them can be chosen for
// this person alone. chosen: { library: 'full' }, only what differs from the roles.
function Modules({ levels, roles, chosen, onChange, disabled, school }) {
  if (roles.includes('admin')) return <Notice>An administrator has every module, and Settings. That cannot be made less: take away the role Administrator first.</Notice>;
  const having = DEPARTMENTS.filter((d) => d.key === 'people' || (d.key !== 'settings' && school.departments.includes(d.key)));
  const opens = modulesOf({ levels, own: Object.entries(chosen).map(([department, level]) => ({ department, level })), roles, having: having.map((d) => d.key) });
  const names = having.filter((d) => opens.includes(d.key)).map((d) => d.label);
  return (
    <>
      <ul className="ac-modules">
        {having.map((d) => {
          const Icon = d.icon;
          const usual = given(levels, roles, d.key);
          const level = LEVELS[d.key].find((one) => one.id === chosen[d.key]);
          const about = level ? alone(d.key, level) : usual.length === 1 ? alone(d.key, usual[0]) : usual.length ? 'What each of their roles gives, together.' : 'Their roles do not open this module.';
          return (
            <li key={d.key} data-department={d.key}>
              <span className="ui-link-tile-icon"><Icon size={20} /></span>
              <Field
                as="select" label={d.label} hint={about} value={level?.id || ''} disabled={disabled}
                onChange={(event) => { const { [d.key]: was, ...others } = chosen; void was; onChange(event.target.value ? { ...others, [d.key]: event.target.value } : others); }}
              >
                <option value="">{roles.length ? `As their roles say: ${levelNames(usual)}` : 'As their roles say'}</option>
                {LEVELS[d.key].map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
              </Field>
            </li>
          );
        })}
      </ul>
      <p className="ac-note" role="status">{!roles.length ? 'Choose at least one role first.' : names.length > 1 ? `They choose between ${inWords(names, 9)} after signing in.` : names.length ? `They go straight into ${names[0]} after signing in.` : 'They cannot open anything like this.'}</p>
    </>
  );
}

// Is this someone else's address already? The server knows too, but not whose it is.
function checkAddress(email, { people, school, except }) {
  const wanted = email.trim().toLowerCase();
  if (wanted === school.email?.toLowerCase()) throw new Problem('This is the address of the school’s own sign-in. Everyone needs their own.');
  const other = people.find((one) => one.id !== except && one.address?.toLowerCase() === wanted);
  if (other) throw new Problem(`${other.full_name} signs in with this address. Everyone needs their own.`);
}

// What the person needs in order to sign in, to send to them.
function ToSend({ person, email, password }) {
  const [copied, setCopied] = useState(false);
  const lines = [
    ['Open', window.location.origin],
    ['Email', email],
    person.phone && ['Or phone number', person.phone],
    password && ['Password', password],
  ].filter(Boolean);
  const copy = async () => {
    await navigator.clipboard.writeText(lines.map((line) => line.join(': ')).join('\n'));
    setCopied(true);
  };
  return (
    <>
      <Notice tone="good">Saved. Send this to {person.full_name}{password && '. The password is not shown again'}.</Notice>
      <dl className="ac-send">{lines.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
      {navigator.clipboard && <div><Button icon={copied ? Check : Copy} onClick={copy}>{copied ? 'Copied' : 'Copy it all'}</Button></div>}
      {password && <p className="ac-note">They can choose their own password later: Forgot it? on the sign-in page.</p>}
    </>
  );
}

// The window about someone who has a sign-in.
export function SignIn({ open, onClose, onSaved, person, levels, people, school }) {
  const ask = useAsk();
  const say = useToast();
  const { busy, problem, setProblem, run } = useSave();
  const [roles, setRoles] = useState(person.app_roles);
  const [own, setOwn] = useState(() => Object.fromEntries(person.own.map((row) => [row.department, row.level])));
  const [step, setStep] = useState('roles'); // 'roles' | 'password' | 'email' | 'send'
  const [password, setPassword] = useState('');
  const [email, setEmail] = useState(person.address || '');
  const isGone = !person.app_roles.length;
  const go = (next) => { setProblem(''); setStep(next); };

  // Roles and modules are saved together, or not at all.
  const saveRoles = (next) => run(async () => {
    await get(supabase.rpc('set_person_access', { p_school_id: school.id, p_staff_id: person.id, p_roles: next, p_levels: own }));
    await onSaved();
    say(next.length ? `Saved. ${person.full_name} sees it when they next open the app.` : `${person.full_name} cannot open anything any more.`);
    onClose();
  });
  const takeAway = async () => {
    const sure = await ask({
      title: `Take away the sign-in of ${person.full_name}?`,
      body: 'From now on they can open nothing in the app. They stay on the staff list, and what they did stays too. You can give the sign-in back at any time.',
      action: 'Take it away', danger: true,
    });
    if (sure) await saveRoles([]);
  };

  const steps = {
    roles: {
      submit: () => { if (roles.length) saveRoles(roles); else setProblem(isGone ? 'Choose at least one role.' : 'Choose at least one role, or take the sign-in away.'); },
      button: isGone ? 'Give it back' : 'Save',
    },
    password: {
      submit: () => run(async () => { await staffAccount('password', { staff_id: person.id, password }); setStep('send'); }),
      button: 'Save the password',
    },
    email: {
      submit: () => run(async () => {
        checkAddress(email, { people, school, except: person.id });
        await staffAccount('email', { staff_id: person.id, email });
        await onSaved();
        setStep('send');
      }),
      button: 'Save the address',
    },
  };
  const now = person.isMe ? null : steps[step];

  return (
    <Drawer
      open={open} title={person.full_name} onClose={onClose} onSubmit={now?.submit}
      footer={now
        ? <><Button type="submit" variant="primary" busy={busy}>{now.button}</Button><Button onClick={step === 'roles' ? onClose : () => go('roles')}>{step === 'roles' ? 'Cancel' : 'Back'}</Button></>
        : <Button variant="primary" onClick={onClose}>Close</Button>}
    >
      {problem && <Notice tone="bad">{problem}</Notice>}
      {step === 'roles' && (
        <>
          {person.isMe && <Notice>This is you. Another administrator can change your roles. For a new password, sign out and press Forgot it?</Notice>}
          {isGone && <Notice tone="warn">Their sign-in was taken away. Choose their roles to give it back, with the password they had.</Notice>}
          <Section level={3} title="Sign-in">
            <dl className="ac-send">
              <div><dt>Email</dt><dd>{person.address || 'Not known'}</dd></div>
              {person.phone && <div><dt>Or phone number</dt><dd>{person.phone}</dd></div>}
              <div><dt>Last signed in</dt><dd>{person.last ? ago(person.last) : 'Not yet'}</dd></div>
            </dl>
            {!person.isMe && (
              <div className="ui-actions">
                <Button small onClick={() => go('password')}>New password</Button>
                <Button small onClick={() => go('email')}>Change the address</Button>
                {!isGone && <Button small disabled={busy} onClick={takeAway}>Take the sign-in away</Button>}
              </div>
            )}
          </Section>
          <Section level={3} title="Roles" description="What they do at the school. It says which modules they start with."><Roles {...{ levels, chosen: roles, onChange: setRoles, disabled: person.isMe }} /></Section>
          <Section level={3} title="Modules" description={`What ${person.full_name} can open. Change one here, and it is only for them.`}><Modules {...{ levels, roles, chosen: own, onChange: setOwn, disabled: person.isMe, school }} /></Section>
        </>
      )}
      {step === 'password' && (
        <PasswordField
          label="New password" hint="At least 8 characters. The one they have now stops working." autoComplete="new-password"
          value={password} onChange={(event) => setPassword(event.target.value)} minLength={8} maxLength={72} autoFocus required
        />
      )}
      {step === 'email' && (
        <Field
          label="Email address to sign in with" hint="The address on the staff list stays as it is." type="email" autoComplete="off"
          value={email} onChange={(event) => setEmail(event.target.value)} autoFocus required
        />
      )}
      {step === 'send' && <ToSend person={person} email={email} password={password} />}
    </Drawer>
  );
}

// The window for giving someone their first sign-in. staff: those who have none.
export function NewSignIn({ open, onClose, onSaved, onStaff, staff, levels, people, school }) {
  const { busy, problem, setProblem, run } = useSave();
  const [person, setPerson] = useState(null);
  const [roles, setRoles] = useState([]);
  const [own, setOwn] = useState({});
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isDone, setIsDone] = useState(false);

  const choose = (id) => {
    const one = staff.find((s) => s.id === id) || null;
    setPerson(one);
    setEmail(one?.email || '');
  };
  const save = () => {
    if (!roles.length) { setProblem('Choose at least one role.'); return; }
    run(async () => {
      checkAddress(email, { people, school });
      // First what is chosen for them, so that they never have more than that.
      await get(supabase.rpc('set_person_access', { p_school_id: school.id, p_staff_id: person.id, p_roles: null, p_levels: roles.includes('admin') ? {} : own }));
      await staffAccount('create', { staff_id: person.id, email, password, roles });
      setIsDone(true);
      await onSaved();
    });
  };
  const isForm = !isDone && staff.length > 0;

  return (
    <Drawer
      open={open} title="Give a sign-in" onClose={onClose} onSubmit={isForm ? save : undefined}
      footer={isForm
        ? <><Button type="submit" variant="primary" busy={busy}>Give the sign-in</Button><Button onClick={onClose}>Cancel</Button></>
        : <Button variant="primary" onClick={onClose}>Close</Button>}
    >
      {isDone && <ToSend person={person} email={email.trim().toLowerCase()} password={password} />}
      {!isDone && !staff.length && (
        <EmptyState title="Everyone on the staff list has a sign-in" action={<Button onClick={onStaff}>Open Staff</Button>}>
          To give someone else a sign-in, add them in Staff first, under People.
        </EmptyState>
      )}
      {isForm && (
        <>
          <Field as="select" label="Who is it for?" hint="Someone who is not in this list: add them in Staff first." value={person?.id || ''} onChange={(event) => choose(event.target.value)} required>
            <option value="">Choose a person</option>
            {staff.map((one) => <option key={one.id} value={one.id}>{[one.full_name, one.role].filter(Boolean).join(', ')}</option>)}
          </Field>
          <Section level={3} title="Roles" description="A person can have more than one. They say which modules the person starts with."><Roles {...{ levels, chosen: roles, onChange: setRoles }} /></Section>
          <Section level={3} title="Modules" description="What they can open. Change one here, and it is only for them."><Modules {...{ levels, roles, chosen: own, onChange: setOwn, school }} /></Section>
          <Field
            label="Email address" hint={person?.phone ? `They can also sign in with their phone number, ${person.phone}.` : undefined}
            type="email" autoComplete="off" value={email} onChange={(event) => setEmail(event.target.value)} required
          />
          <PasswordField
            label="First password" hint="At least 8 characters. You can send it to them afterwards." autoComplete="new-password"
            value={password} onChange={(event) => setPassword(event.target.value)} minLength={8} maxLength={72} required
          />
          {problem && <Notice tone="bad">{problem}</Notice>}
        </>
      )}
    </Drawer>
  );
}
