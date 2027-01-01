import { useState } from 'react';
import './stores.css';
import { dayAfter, dayOf } from '../../lib/format';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { inPacks, inUnits, isEmptyStart, itemForm, itemRow, KINDS, many, namesOf, PACKS, PLACES, quantityOf, startForm, startOf, UNITS, usedWords, wrongInItem, wrongInStart } from '../../lib/stores';
import { useWindow } from '../../lib/useWindow';
import { Button, Choice, Dialog, Field, Notice, useAsk, useToast } from '../../ui';
import NameField from './NameField';
import StartBoxes, { StartSum } from './StartBoxes';

// The window to add an item, or to change one. While it is not counted, how much there is can be
// typed here too.
//   item   the one to change, or null
//   store  { items, kinds, places }
//   isBare it is added while something of it comes in: how much there is, is not asked here
// onSaved gets the item as it is now.
export default function ItemWindow({ item, store, school, access, isBare, onClose, onSaved }) {
  const say = useToast();
  const ask = useAsk();
  const [id] = useState(() => item?.id || crypto.randomUUID()); // saving twice then makes one
  const { form, box, set, wrong, busy, close, save } = useWindow({ open: true, onClose, start: () => ({ ...itemForm(item), ...startForm(null), day: dayOf() }) });
  const isCounted = !!item?.is_counted;
  const typedItem = { unit: form.unit.trim() || 'piece', pack: form.pack.trim() || null, pack_size: quantityOf(form.pack_size), expires: form.expires };
  const low = quantityOf(form.low_at);
  const lowInPacks = typedItem.pack && typedItem.pack_size > 0 && low >= typedItem.pack_size && inPacks(typedItem, low);
  const words = (key, usual) => namesOf(usedWords(store.items, key), usual);
  const name = (key) => ({ value: form[key], error: wrong[key], onChange: (value) => set({ [key]: value }) });
  const isUnitFixed = isCounted && !access.can('stores.setup');

  const send = async () => {
    const isTyped = !isCounted && !isEmptyStart(form);
    const found = { ...wrongInItem(form), ...(!isCounted && wrongInStart(form)), ...(isTyped && !(form.day && form.day <= dayOf()) && { day: 'Today, or an earlier day.' }) };
    if (!Object.keys(found).length && isCounted && form.unit.trim() !== item.unit
      && !await ask({ title: `Count ${item.name} in ${many(form.unit.trim())}?`, action: 'Change it', body: `The figures stay as they are: ${inUnits(item.quantity, item.unit)} will be ${inUnits(item.quantity, form.unit.trim())}. Do this only to correct the word.` })) return;
    const { day } = form;
    await save({
      found,
      send: () => get(supabase.rpc('save_store_items', { p_school_id: school.id, p_rows: [itemRow(id, form, isTyped && { day, ...startOf(typedItem, form) })] })),
      done: async () => {
        await onSaved({ ...item, ...itemRow(id, form), is_active: true, is_counted: isCounted });
        say(item ? 'Saved.' : `${form.name.trim()} is added.`);
        onClose();
      },
    });
  };
  return (
    <Dialog
      open className="ui-dialog-wide" title={item ? `Change ${item.name}` : 'Add an item'} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>Save</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <div className="ui-form">
        <Field label="What it is" placeholder="Such as Maize" maxLength={80} {...box('name')} />
        <NameField label="Kind" other="Another kind" maxLength={40} options={namesOf(store.kinds.map((one) => one.name), KINDS)} {...name('kind')} />
        <NameField label="Kept in" none="Not said" isOptional other="Another place" maxLength={60} options={namesOf(store.places.map((one) => one.name), store.places.length ? [] : PLACES)} {...name('place')} />
        <NameField label="Counted and given out in" other="Another word" maxLength={20} disabled={isUnitFixed} options={words('unit', UNITS)} {...name('unit')} />
        <NameField label="Comes in" none="No pack" isOptional other="Another word" maxLength={20} options={words('pack', PACKS)} {...name('pack')} />
        {form.pack.trim() && <Field label={`${many(typedItem.unit)[0].toUpperCase()}${many(typedItem.unit).slice(1)} in one ${form.pack.trim()}`} inputMode="decimal" placeholder="Such as 90" {...box('pack_size')} />}
        <Field label={`Order more at (${many(typedItem.unit)})`} inputMode="decimal" placeholder="With this much left" {...box('low_at')} />
        {access.uses('finance') && <Field label={`A family pays for one ${typedItem.unit} (KES)`} inputMode="decimal" placeholder="Only for what they pay, as a uniform" {...box('family_price')} />}
        <Field label="Note" maxLength={300} {...box('note')} />
      </div>
      {lowInPacks && <p className="ui-note">You are told to order when {inUnits(low, typedItem.unit)} are left. That is {inUnits(lowInPacks.packs, typedItem.pack)}{lowInPacks.loose > 0 && ` and ${inUnits(lowInPacks.loose, typedItem.unit)}`}.</p>}
      {isUnitFixed && <p className="ui-note">It was counted in {many(item.unit)}, so only someone with full control can change that word.</p>}
      <Choice type="checkbox" label="It expires" note="There is a day on it, as on flour or chemicals. The app then warns 30 days before." checked={form.expires} onChange={(event) => set({ expires: event.target.checked, ...(!event.target.checked && { expires_on: '' }) })} />
      {!isCounted && !isBare && (
        <fieldset className="st-start">
          <legend>What there is now</legend>
          <p className="ui-note">Count it, and type how much there is. You can also leave this empty and count later.</p>
          <div className="ui-form">
            <StartBoxes item={typedItem} box={box} />
            {!isEmptyStart(form) && <Field label="Counted on" type="date" min={dayAfter(dayOf(), -365)} max={dayOf()} {...box('day')} />}
          </div>
          <p className="st-sum" aria-live="polite"><StartSum item={typedItem} form={form} /></p>
        </fieldset>
      )}
    </Dialog>
  );
}
