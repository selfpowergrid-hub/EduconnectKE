import { useState } from 'react';
import { MailCheck } from 'lucide-react';
import { AT_SCHOOL } from '../lib/place';
import { Button, Field } from '../ui';
import Frame, { Trouble } from './Frame';
import { Problem, sendLink, SUPPORT, whoIs } from './requests';
import { useForm } from './useForm';

// A forgotten password: a link goes to the person's own email address. The page never says
// whether we know the address or number, or anyone could try out whose they are.
export default function Forgot(props) {
  return AT_SCHOOL ? <AskHere {...props} /> : <ByLink {...props} />;
}

// A school computer sends no email: it may not have been on the internet for weeks.
function AskHere({ onBack }) {
  return (
    <Frame title="Forgot your password?" about="The school’s administrator gives you a new one at once, under Settings, Users and access." onBack={onBack}>
      <p className="si-note">Are you the administrator? Ask whoever looks after the school’s computer. On it they type: sudo taaluma password</p>
    </Frame>
  );
}

function ByLink({ who = '', onBack }) {
  const [sentFor, setSentFor] = useState('');
  const { busy, problem, submit } = useForm(async (boxes) => {
    const person = whoIs(boxes.who);
    if (!person) throw new Problem('That is not an email address or a phone number. Type the one you sign in with.');
    await sendLink(person);
    setSentFor(boxes.who.trim());
  });

  if (sentFor) {
    return (
      <Frame title="Check your email" about={<>If someone signs in with <strong>{sentFor}</strong>, a link is on its way to their email address.</>} onBack={onBack}>
        <div className="si-form">
          <p className="si-said"><MailCheck size={22} />Open the link soon, on any computer or phone. It works once.</p>
          <p className="si-note">No email after a few minutes? Look in the spam folder. Or ask your school’s admin, who can give you a new password at once.</p>
          <p className="si-note">If you are the admin, write to {SUPPORT}.</p>
        </div>
      </Frame>
    );
  }

  return (
    <Frame title="Forgot your password?" about="We send a link to your own email address. With it you choose a new password." onBack={onBack}>
      <form className="si-form" onSubmit={submit}>
        <Field label="Email or phone number" name="who" defaultValue={who} autoComplete="username" inputMode="email" autoCapitalize="none" spellCheck={false} autoFocus required />
        <Trouble>{problem}</Trouble>
        <Button type="submit" variant="primary" busy={busy}>Send me the link</Button>
      </form>
    </Frame>
  );
}
