import { loosely } from '../../lib/issues';
import { many } from '../../lib/stores';
import { Field } from '../../ui';

// The boxes for how much was counted: full packs, and what is loose.
//   box  (key) => { value, error, onChange }, of { packs, loose }
export default function CountBoxes({ item, box }) {
  return (
    <>
      {item.pack && <Field label={`Full ${many(item.pack)}`} inputMode="decimal" {...box('packs')} />}
      <Field label={loosely(item)} inputMode="decimal" {...box('loose')} />
    </>
  );
}
