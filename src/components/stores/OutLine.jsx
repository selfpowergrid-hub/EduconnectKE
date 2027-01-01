import { X } from 'lucide-react';
import { givenNow, leftAfter, loosely, paysFor } from '../../lib/issues';
import { amountInWords, inUnits, many, packInWords } from '../../lib/stores';
import { Field, IconButton } from '../../ui';

// One thing that leaves the store: what it is, and how much.
//   line   { item, packs, loose, kit } of newGiven().   item: what was chosen
//   lines  all of them, to say what is left after it
//   kits   what it can be in Sports, if that is asked
//   mayPay the family can pay for it
export default function OutLine({ line, item, items, lines, number, kits = [], mayPay, wrong, busy, onChange, onRemove }) {
  const box = (key) => ({ value: line[key], error: wrong[key], disabled: busy, autoComplete: 'off', onChange: (event) => onChange({ [key]: event.target.value }) });
  const name = item?.name || `Line ${number}`;
  const now = item ? givenNow(line, item) : 0;
  const left = item ? leftAfter(item, lines) : 0;
  const whyNot = (one) => (!one.is_counted ? 'not counted yet' : one.quantity === 0 ? 'nothing left' : '');
  return (
    <li aria-label={name} className={now > 0 ? 'is-typed' : undefined}>
      <div className="st-taken-boxes">
        <div className="st-taken-item">
          <Field as="select" label="Item" {...box('item')}>
            <option value="" disabled>Choose</option>
            {items.filter((one) => one.is_active || one.id === line.item).map((one) => <option key={one.id} value={one.id} disabled={!!whyNot(one)}>{one.name}, {whyNot(one) || amountInWords(one, one.quantity)}</option>)}
          </Field>
        </div>
        {item?.pack && <Field label={`Full ${many(item.pack)}`} inputMode="decimal" {...box('packs')} />}
        {item && <Field label={loosely(item)} inputMode="decimal" {...box('loose')} />}
        {item && kits.length > 0 && <div className="st-taken-item"><Field as="select" label="In Sports it is" {...box('kit')}><option value="">Not counted there</option>{kits.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</Field></div>}
        {item && mayPay && <Field label="The family pays (KES)" inputMode="decimal" placeholder="Nothing" {...box('pays')} value={paysFor(line, item)} onChange={(event) => onChange({ pays: event.target.value, isPaysTyped: true })} />}
        {onRemove && <IconButton icon={X} label={`Remove ${name}`} disabled={busy} onClick={onRemove} />}
      </div>
      <p className="st-sum" aria-live="polite">
        {item && now > 0 && left >= 0 && <span>{amountInWords(item, now)}{item.pack && now >= item.pack_size && `: ${inUnits(now, item.unit)}`}</span>}
        {item && now > 0 && (left < 0 ? <span className="ui-warn">There is only {amountInWords(item, item.quantity)}.</span> : <span className={item.low_at !== null && left <= item.low_at ? 'ui-warn' : 'ui-small'}>{left === 0 ? 'Nothing is left after this.' : `${amountInWords(item, left)} left after this${item.low_at !== null && left <= item.low_at ? ', so it is time to order' : ''}.`}</span>)}
        {item && !now && <span className="ui-small">{[`${amountInWords(item, item.quantity)} in store`, packInWords(item)].filter(Boolean).join(', ')}</span>}
      </p>
    </li>
  );
}
