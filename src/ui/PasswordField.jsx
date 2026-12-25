import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { IconButton } from './Button';
import Field from './Field';

// A password box that can show what was typed. Everything goes to Field.
// Give autoComplete 'current-password', or 'new-password' where one is chosen.
export default function PasswordField({ label = 'Password', ...rest }) {
  const [shown, setShown] = useState(false);
  return (
    <Field
      label={label}
      type={shown ? 'text' : 'password'}
      autoCapitalize="none"
      spellCheck={false}
      inside={<IconButton icon={shown ? EyeOff : Eye} label={shown ? 'Hide the password' : 'Show the password'} onClick={() => setShown(!shown)} />}
      {...rest}
    />
  );
}
