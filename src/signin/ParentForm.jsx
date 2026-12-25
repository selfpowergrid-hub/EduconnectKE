import { Button, Field } from '../ui';
import { Trouble } from './Frame';
import { useForm } from './useForm';

// school: { code }, when this device knows the school. Without it they type the code.
export default function ParentForm({ school, onParent }) {
  const { busy, problem, submit } = useForm(({ code, phone, adm }) => (
    onParent({ school_code: (code || school.code).trim().toUpperCase(), phone: phone.trim(), adm_no: adm.trim() })
  ));

  return (
    <form className="si-form" onSubmit={submit}>
      {!school && <Field label="School code" hint="The school gives you this code. It looks like SCH-014." name="code" autoComplete="off" autoCapitalize="characters" spellCheck={false} required />}
      <Field label="Phone number you gave the school" name="phone" type="tel" autoComplete="tel" required />
      <Field label="Your child’s admission number" name="adm" autoComplete="off" autoCapitalize="characters" spellCheck={false} required />
      <p className="si-note">You will see results, fees and receipts for this child only.</p>
      <Trouble>{problem}</Trouble>
      <Button type="submit" variant="primary" busy={busy}>See my child’s page</Button>
    </form>
  );
}
