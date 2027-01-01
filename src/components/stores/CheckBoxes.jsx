import { CONDITIONS, isOneBox } from '../../lib/assets';
import { Field } from '../../ui';

// The boxes for what was found of something on the register.
//   line  of get_store_asset_checks()
//   form  of checkForm().   box  (key) => what belongs to the box
//   isNoted  the note stands there too
export default function CheckBoxes({ line, form, box, isNoted }) {
  const name = `${line.name}, ${line.asset_no}`;
  const note = isNoted && <Field label="Note" maxLength={200} aria-label={`Note about ${name}`} {...box('note')} />;
  if (isOneBox(line)) {
    return (
      <>
        <Field as="select" label="What you found" {...box('state')}>
          <option value="">Not looked at yet</option>{Object.entries(CONDITIONS).map(([key, text]) => <option key={key} value={key}>There, {text.toLowerCase()}</option>)}{(form.state === 'there' || !line.was_condition) && <option value="there">There</option>}<option value="broken">There, but broken</option><option value="missing">Missing</option>
        </Field>
        {note}
      </>
    );
  }
  return (
    <>
      <Field label="Found" inputMode="numeric" {...box('found')} />
      <Field label="Of them broken" inputMode="numeric" placeholder="None" {...box('broken')} />
      <Field as="select" label="Most are" {...box('condition')}><option value="">Not said</option>{Object.entries(CONDITIONS).map(([key, text]) => <option key={key} value={key}>{text}</option>)}</Field>
      {note}
    </>
  );
}
