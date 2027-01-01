import { useState } from 'react';
import './stores.css';
import { assetForm, assetRows, ASSET_KINDS, CONDITIONS, FROM, howMany, isMany, MOST_NUMBERS, numbersFrom, ROOMS, wrongInAsset } from '../../lib/assets';
import { count, dayOf } from '../../lib/format';
import { get } from '../../lib/saving';
import { namesOf } from '../../lib/stores';
import { supabase } from '../../lib/supabase';
import { useWindow } from '../../lib/useWindow';
import { Button, Choice, Dialog, Field, Notice, useToast } from '../../ui';
import NameField from './NameField';

// The window to write something down in the asset register, or to change it.
//   asset     the one to change, or null
//   register  of useAssets()
//   start     what stands in the boxes already, such as from a delivery. Or the values of the last one
// onSaved gets the id of the first of them.
export default function AssetForm({ asset, register, school, start, onClose, onSaved }) {
  const say = useToast();
  const [ids] = useState(() => Array.from({ length: MOST_NUMBERS }, () => asset?.id || crypto.randomUUID())); // saving twice then makes them once
  const { form, box, set, wrong, busy, close, save } = useWindow({ open: true, onClose, start: () => assetForm(asset, start) });
  const name = (key) => ({ value: form[key], error: wrong[key], onChange: (value) => set({ [key]: value }) });
  const today = dayOf();
  const n = howMany(form);
  const many = isMany(form);
  const isEach = many && !asset && form.isEach;
  const isFixed = !!asset && !asset.may_fix;
  const lot = form.delivery_line_id ? register.assets.filter((one) => one.delivery_line_id === form.delivery_line_id).reduce((sum, one) => sum + one.quantity, 0) : 0;
  const last = isEach && form.asset_no.trim() && n <= MOST_NUMBERS ? numbersFrom(form.asset_no, n) : null;
  const send = () => save({
    found: wrongInAsset(form, { today, was: asset }),
    send: () => get(supabase.rpc('save_store_assets', { p_school_id: school.id, p_rows: assetRows(ids, form, asset) })),
    done: async ({ answer }) => {
      await onSaved(answer[0].id, answer.length);
      say(asset ? 'Saved.' : answer.length === 1 ? `${form.name.trim()} is on the register as ${answer[0].asset_no}.` : `${answer.length} are on the register, from ${answer[0].asset_no} to ${answer.at(-1).asset_no}.`);
    },
  });
  return (
    <Dialog
      open className="ui-dialog-wide" title={asset ? `Change ${asset.name}, ${asset.asset_no}` : 'Add to the register'} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>Save</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      {lot > 0 && <Notice tone="warn">{count(lot, 'thing')} of this delivery {lot === 1 ? 'is' : 'are'} on the register already.</Notice>}
      <div className="ui-form">
        <Field label="What it is" placeholder="Such as Student desk" maxLength={80} {...box('name')} />
        <NameField label="Kind" other="Another kind" maxLength={40} options={namesOf(register.kinds.map((one) => one.name), ASSET_KINDS)} {...name('kind')} />
        <NameField label="Room" none="Not said" isOptional other="Another room" maxLength={60} options={namesOf(register.rooms.map((one) => one.name), ROOMS)} {...name('room')} />
        <NameField label="Who answers for it" none="Nobody in particular" isOptional other="Someone else" maxLength={80} options={register.people} {...name('holder')} />
        <Field label="How many" inputMode="numeric" disabled={isFixed} {...box('quantity')} />
        <Field label={isEach ? 'Number of the first' : 'Its number'} placeholder={asset ? '' : 'Empty: the next one'} maxLength={40} {...box('asset_no')} />
        <Field as="select" label={many && !isEach ? 'Condition of most' : 'Condition'} {...box('state')}>
          <option value="">Not said</option>{Object.entries(CONDITIONS).map(([key, text]) => <option key={key} value={key}>{text}</option>)}{(!many || isEach) && <option value="broken">Broken</option>}
        </Field>
        {many && !isEach && <Field label="Of them broken" inputMode="numeric" placeholder="None" {...box('broken')} />}
        <Field label="Price of one" inputMode="decimal" placeholder="KES, if it is known" disabled={isFixed && asset.price !== null} {...box('price')} />
        <Field label="Came on" type="date" min="1900-01-01" max={today} disabled={isFixed && asset.got_on !== null} {...box('got_on')} />
        <Field as="select" label="How it came" {...box('source')}><option value="">Not said</option>{Object.entries(FROM).map(([key, text]) => <option key={key} value={key}>{text}</option>)}</Field>
        {form.source !== 'made' && <Field label={form.source === 'given' ? 'Who gave it' : 'Bought from'} maxLength={100} {...box('from_whom')} />}
        <Field label="Receipt or delivery note" placeholder="Its number" maxLength={40} {...box('paper_no')} />
        {!many && <Field label="Serial number" placeholder="Of the maker" maxLength={80} {...box('serial')} />}
        <Field label="Note" maxLength={300} {...box('note')} />
      </div>
      {many && !asset && (
        <div className="st-present" role="group" aria-label="How they are written down">
          <Choice type="radio" name="each" label="Each has its own number" note="For computers, or anything that is looked for one by one." checked={form.isEach} onChange={() => set({ isEach: true, broken: '' })} />
          <Choice type="radio" name="each" label="All on one line" note="For desks or chairs: one number, and how many there are." checked={!form.isEach} onChange={() => set({ isEach: false, ...(form.state === 'broken' && { state: '' }) })} />
        </div>
      )}
      <p className="ui-note" aria-live="polite">
        {last ? `They get the numbers ${last[0]} to ${last.at(-1)}.` : isFixed ? 'How many there are, and the price and the day once they are known, can only be changed by someone with full control. What is broken or lost is written off.' : !asset ? 'Paint or stick the number on it, so that everyone can find it in the register.' : ''}
      </p>
    </Dialog>
  );
}
