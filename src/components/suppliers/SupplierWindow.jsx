import { useState } from 'react';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useUnsaved } from '../../lib/useUnsaved';
import { Button, Dialog, Field, Notice, useToast } from '../../ui';

const SELLS = ['Food & Groceries', 'Transport & Fuel', 'Utilities', 'Repairs & Maintenance', 'Learning Materials', 'Stationery & Office', 'Construction', 'Services', 'Other'];
const BOXES = ['name', 'category', 'kra_pin', 'phone', 'email', 'bank_name', 'bank_account_no', 'mpesa_no', 'notes'];

// The window to add a supplier, or to change one.
export default function SupplierWindow({ open, supplier, book, onClose, onSaved }) {
  const say = useToast();
  const [id] = useState(() => supplier?.id || crypto.randomUUID()); // saving twice then makes one
  const [form, setForm] = useState(() => ({ ...Object.fromEntries(BOXES.map((key) => [key, supplier?.[key] || ''])), terms_days: String(supplier?.terms_days ?? 30) }));
  const [isChanged, setIsChanged] = useState(false);
  const [wrong, setWrong] = useState({});
  const [busy, setBusy] = useState('');
  const mayLeave = useUnsaved(open && isChanged);
  const close = async () => { if (!busy && await mayLeave()) onClose(); };
  const box = (key) => ({ value: form[key], error: wrong[key], autoComplete: 'off', onChange: (event) => { setForm({ ...form, [key]: event.target.value }); setIsChanged(true); setWrong({}); } });

  const keep = async (what, values, done) => {
    setBusy(what);
    try {
      const query = supplier ? supabase.from('suppliers').update(values).eq('id', id) : supabase.from('suppliers').upsert({ id, school_id: book.schoolId, ...values }, { onConflict: 'id' });
      await get(query.select().single());
      await book.refresh();
      say(done);
      onSaved(id);
    } catch (error) {
      setWrong({ save: saveProblem(error, { same: 'There is a supplier with this name already.' }) });
      setBusy('');
    }
  };
  const save = () => {
    const values = Object.fromEntries(BOXES.map((key) => [key, form[key].trim() || null]));
    const found = {};
    if (!values.name) found.name = 'Type the name.';
    else if (book.suppliers.some((one) => one.id !== id && one.name.trim().toLowerCase() === values.name.toLowerCase())) found.name = 'There is a supplier with this name already.';
    if (!/^\d{1,3}$/.test(form.terms_days.trim())) found.terms_days = 'Type a number of days, such as 30.';
    setWrong(found);
    if (!Object.keys(found).length) keep('save', { ...values, terms_days: Number(form.terms_days) }, `${values.name} is saved.`);
  };
  const isUsed = supplier?.is_active;

  return (
    <Dialog
      open={open} className="ui-dialog-wide" title={supplier ? supplier.name : 'Add a supplier'} onClose={close} onSubmit={save}
      footer={(
        <>
          <Button type="submit" variant="primary" busy={busy === 'save'} disabled={!!busy}>Save</Button>
          <Button disabled={!!busy} onClick={close}>Cancel</Button>
          {supplier && <Button variant="quiet" busy={busy === 'use'} disabled={!!busy || isChanged} onClick={() => keep('use', { is_active: !isUsed }, isUsed ? `${supplier.name} is no longer in the lists to choose from.` : `You can choose ${supplier.name} again.`)}>{isUsed ? 'Stop using this supplier' : 'Use this supplier again'}</Button>}
        </>
      )}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <div className="ui-form">
        <Field label="Name" {...box('name')} />
        <Field as="select" label="What they sell" {...box('category')}>
          <option value="">Not chosen</option>
          {[...SELLS, ...(form.category && !SELLS.includes(form.category) ? [form.category] : [])].map((one) => <option key={one} value={one}>{one}</option>)}
        </Field>
        <Field label="Phone" type="tel" {...box('phone')} />
        <Field label="Email" type="email" {...box('email')} />
        <Field label="KRA PIN" {...box('kra_pin')} />
        <Field label="Days to pay a bill" inputMode="numeric" {...box('terms_days')} />
        <Field label="Bank" {...box('bank_name')} />
        <Field label="Bank account number" inputMode="numeric" {...box('bank_account_no')} />
        <Field label="M-PESA number, till or paybill" {...box('mpesa_no')} />
        <div className="ui-form-wide"><Field label="Notes" {...box('notes')} /></div>
      </div>
    </Dialog>
  );
}
