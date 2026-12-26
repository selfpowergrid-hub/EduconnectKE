import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { ago } from '../lib/format';
import { supabase } from '../lib/supabase';
import { DEPARTMENTS } from '../modules';
import { levelOf, ROLES } from '../modules/roles';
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
  const [step, setStep] = useState('roles'); // 'roles' | 'password' | 'email' | 'send'
  const [password, setPassword] = useState('');
  const [email, setEmail] = useState(person.address || '');
  const isGone = !person.app_roles.length;
  const go = (next) => { setProblem(''); setStep(next); };

  const saveRoles = (next) => run(async () => {
    const saved = await get(supabase.from('staff').update({ app_roles: next }).eq('id', person.id).select('id'));
    if (!saved.length) throw new Error('No row was changed.');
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
          <Section level={3} title="Roles"><Roles {...{ levels, chosen: roles, onChange: setRoles, disabled: person.isMe }} /></Section>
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
          <Section level={3} title="Roles" description="A person can have more than one."><Roles {...{ levels, chosen: roles, onChange: setRoles }} /></Section>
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
