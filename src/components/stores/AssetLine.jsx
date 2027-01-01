import { X } from 'lucide-react';
import { mostOff, placeInWords, stateInWords } from '../../lib/assets';
import { Field, IconButton } from '../../ui';

// One thing of the asset register that is written off: what it is, and how many.
//   line   { asset, quantity } of offAsset().   asset: what was chosen
export default function AssetLine({ line, asset, assets, number, wrong, busy, onChange, onRemove }) {
  const box = (key) => ({ value: line[key], error: wrong[key], disabled: busy, autoComplete: 'off', onChange: (event) => onChange({ [key]: event.target.value }) });
  const name = asset ? `${asset.name}, ${asset.asset_no}` : `Line ${number}`;
  return (
    <li aria-label={name} className={asset ? 'is-typed' : undefined}>
      <div className="st-taken-boxes">
        <div className="st-taken-item">
          <Field as="select" label="What it is" {...box('asset')}>
            <option value="" disabled>Choose</option>
            {assets.map((one) => <option key={one.id} value={one.id} disabled={mostOff(one) < 1}>{one.name}, {one.asset_no}, {placeInWords(one)}{mostOff(one) < 1 ? ', waits for a yes already' : ''}</option>)}
          </Field>
        </div>
        {asset?.quantity > 1 && <Field label={`How many of ${asset.quantity}`} inputMode="numeric" {...box('quantity')} />}
        {onRemove && <IconButton icon={X} label={`Remove ${name}`} disabled={busy} onClick={onRemove} />}
      </div>
      <p className="st-sum">{asset && <span className="ui-small">{[placeInWords(asset), stateInWords(asset)].join(', ')}</span>}{asset?.quantity === 1 && wrong.quantity && <span className="ui-warn">{wrong.quantity}</span>}</p>
    </li>
  );
}
