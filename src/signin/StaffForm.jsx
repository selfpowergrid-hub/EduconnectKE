import { Button, Field, PasswordField } from '../ui';
import { isKept, rememberTab } from './device';
import { Trouble } from './Frame';
import { Problem, signIn, whoIs } from './requests';
import { useForm } from './useForm';

const onPhone = window.matchMedia('(pointer: coarse)').matches;

export default function StaffForm({ onForgot }) {
  const { busy, problem, submit } = useForm(async ({ who, password, keep }) => {
    const person = whoIs(who);
    if (!person) throw new Problem('That is not an email address or a phone number. Type the one your school has for you.');
    rememberTab('staff');
    await signIn(person, password, !!keep);
  });

  return (
    <form className="si-form" onSubmit={submit}>
      <Field label="Email or phone number" name="who" autoComplete="username" inputMode="email" autoCapitalize="none" spellCheck={false} autoFocus={!onPhone} required />
      <PasswordField
        name="password" autoComplete="current-password" required
        aside={<button type="button" className="ui-link" onClick={(event) => onForgot(event.currentTarget.form.elements.who.value)}>Forgot it?</button>}
      />
      <div>
        <label className="si-keep"><input type="checkbox" name="keep" defaultChecked={isKept()} />Keep me signed in on this {onPhone ? 'phone' : 'computer'}</label>
        {!onPhone && <p className="si-keep-hint">Leave this off on a computer that others use too.</p>}
      </div>
      <Trouble>{problem}</Trouble>
      <Button type="submit" variant="primary" busy={busy}>Sign in</Button>
    </form>
  );
}
