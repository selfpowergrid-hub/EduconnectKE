import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { Button, Notice, PasswordField } from '../ui';
import Frame, { Trouble } from './Frame';
import { changePassword, openLink } from './requests';
import { useForm } from './useForm';

// /new-password#..., the page behind the link in the email. The link works once, and some
// mail programs open every link to check it, so it is used only when the form is sent.
export default function NewPassword() {
  const token = useLocation().hash.slice(1);
  const navigate = useNavigate();
  const [opened, setOpened] = useState(false);
  const { busy, problem, submit } = useForm(async ({ password }) => {
    // If the new password was refused, the link has done its work already.
    if (!opened) { await openLink(token); setOpened(true); }
    await changePassword(password);
    navigate('/', { replace: true });
  });

  useEffect(() => { document.title = 'Choose a new password | LogiQ-Taaluma'; }, []);
  const ask = () => navigate('/', { replace: true, state: { form: 'forgot' } });

  if (!token) {
    return (
      <Frame title="Choose a new password" onBack={() => navigate('/', { replace: true })}>
        <Notice tone="info" action={<Button small onClick={ask}>Send me a link</Button>}>This page opens from the link in our email.</Notice>
      </Frame>
    );
  }
  return (
    <Frame title="Choose a new password" onBack={() => navigate('/', { replace: true })}>
      <form className="si-form" onSubmit={submit}>
        <PasswordField label="New password" hint="At least 8 characters. A few words together are easy to remember." name="password" autoComplete="new-password" minLength={8} autoFocus required />
        <Trouble>{problem}</Trouble>
        <Button type="submit" variant="primary" busy={busy}>Save and sign in</Button>
        {problem && !opened && <Button onClick={ask}>Send me a new link</Button>}
      </form>
    </Frame>
  );
}
