import { dayOf } from '../../lib/format';
import { signsOf } from '../../lib/stores';
import { Badge } from '../../ui';

// What should be said about an item: running low, nothing left, expires soon.
export default function Signs({ item }) {
  const signs = signsOf(item, dayOf());
  return signs.length > 0 && <span className="st-signs">{signs.map((one) => <Badge key={one.words} tone={one.tone}>{one.words}</Badge>)}</span>;
}
