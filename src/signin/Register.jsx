import { useState } from 'react';
import { MailCheck } from 'lucide-react';
import { Button, Field, PasswordField } from '../ui';
import Frame, { Trouble } from './Frame';
import { register } from './requests';
import { useForm } from './useForm';

// The first step of a new school: a sign-in for its admin. The school's details come next,
// in SchoolForm, once they are signed in.
export default function Register({ onBack }) {
  const [toConfirm, setToConfirm] = useState('');
  const { busy, problem, submit } = useForm(async ({ school, email, password }) => {
    if (await register(school.trim(), email.trim(), password)) setToConfirm(email.trim());
  });

  if (toConfirm) {
    return (
      <Frame title="Check your email" about={<>We have sent a message to <strong>{toConfirm}</strong>.</>} onBack={onBack}>
        <p className="si-said"><MailCheck size={22} />Press the link in it, then sign in here to fill in your school’s details.</p>
      </Frame>
    );
  }

  return (
    <Frame title="Register your school" about="Make your own sign-in first, as the school’s admin. The school’s details come next." onBack={onBack}>
      <form className="si-form" onSubmit={submit}>
        <Field label="Name of the school" name="school" autoComplete="organization" autoFocus required />
        <Field label="Your email address" name="email" type="email" autoComplete="username" required />
        <PasswordField label="Choose a password" hint="At least 8 characters. A few words together are easy to remember." name="password" autoComplete="new-password" minLength={8} required />
        <Trouble>{problem}</Trouble>
        <Button type="submit" variant="primary" busy={busy}>Continue</Button>
        <p className="si-note">By creating an account, you agree to our Terms of Service.</p>
      </form>
    </Frame>
  );
}
