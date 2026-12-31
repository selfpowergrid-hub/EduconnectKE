import { amountInWords, isEmptyStart, many, measureOf, startOf, wrongInStart } from '../../lib/stores';
import { kes } from '../../lib/format';
import { Field } from '../../ui';

// The boxes for how much there is of an item: full packs, what is loose, the price and the day on it.
//   item   { unit, pack, pack_size, expires }, as it is now or as it is being typed
//   box    (key) => { value, error, onChange }, of { packs, loose, price, expires_on }
export default function StartBoxes({ item, box }) {
  return (
    <>
      {item.pack && <Field label={`Full ${many(item.pack)}`} inputMode="decimal" {...box('packs')} />}
      <Field label={item.pack ? `Loose ${many(item.unit)}` : `How many ${many(item.unit)}`} inputMode="decimal" {...box('loose')} />
      <Field label={`Price of one ${measureOf(item)}`} inputMode="decimal" placeholder="If you know it" {...box('price')} />
      {item.expires && <Field label="Expires on" type="date" {...box('expires_on')} />}
    </>
  );
}

// What the boxes come to: "12 bags and 30 kg: 1,110 kg, KES 49,333.33". Nothing while something is wrong.
export function StartSum({ item, form }) {
  if (isEmptyStart(form) || Object.keys(wrongInStart(form)).length || (item.pack && !(item.pack_size > 0))) return null;
  const { quantity, cost } = startOf(item, form);
  return <>{amountInWords(item, quantity)}{item.pack && quantity >= item.pack_size && `: ${amountInWords({ ...item, pack: null }, quantity)}`}{cost !== null && `, ${kes(cost)}`}</>;
}
