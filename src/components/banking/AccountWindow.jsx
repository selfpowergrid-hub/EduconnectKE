import { useState } from 'react';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useWindow } from '../../lib/useWindow';
import { isMore } from '../../modules/finance/amounts';
import { Button, Choice, Dialog, Field, Notice, useToast } from '../../ui';
import { KINDS } from './kinds';

// The window to add an account of the school, or to change one. account: the one to change.
export default function AccountWindow({ open, school, accounts, account, onClose, onSaved }) {
  const say = useToast();
  const [id] = useState(() => account?.id || crypto.randomUUID()); // so that saving again never makes a second one
  const { form, set, box, wrong, busy, close, save } = useWindow({
    open, onClose, start: { name: account?.name || '', kind: account?.kind || 'bank', bank: account?.bank_name || '', branch: account?.branch || '', number: account?.account_no || '', isDefault: !!account?.is_default, isActive: account ? account.is_active : true },
  });
  const kind = KINDS[form.kind];
  const others = accounts.filter((one) => one.id !== account?.id);
  const isOnly = account?.is_default || !others.some((one) => one.kind === form.kind && one.is_default); // fees that are paid like this have to go somewhere
  const isStopped = !isOnly && !form.isActive;
  const mayStop = account && !isOnly && !isMore(Math.abs(account.balance));

  const submit = () => {
    const name = form.name.trim();
    const found = {};
    if (!name) found.name = 'Type a name.';
    else if (others.some((one) => one.name.toLowerCase() === name.toLowerCase())) found.name = 'There is an account with this name already.';
    save({
      found,
      send: () => get(supabase.rpc('save_bank_account', {
        p_school_id: school.id, p_id: id, p_name: name, p_kind: form.kind, p_bank_name: form.kind === 'bank' ? form.bank : null, p_branch: form.kind === 'bank' ? form.branch : null,
        p_account_no: kind.number ? form.number : null, p_is_default: isOnly || (form.isDefault && !isStopped), p_is_active: !isStopped,
      })),
      done: async () => { await onSaved(); say(`${name} is saved.`); onClose(); },
    });
  };

  return (
    <Dialog open={open} title={account ? account.name : 'Add an account'} onClose={close} onSubmit={submit} footer={<><Button type="submit" variant="primary" busy={busy}>Save the account</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}>
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      {!account && <Field as="select" label="What it is" {...box('kind')}>{Object.entries(KINDS).map(([key, one]) => <option key={key} value={key}>{one.name}</option>)}</Field>}
      <Field label="Name" placeholder={kind.example} {...box('name')} />
      {form.kind === 'bank' && <><Field label="Bank" {...box('bank')} /><Field label="Branch" {...box('branch')} /></>}
      {kind.number && <Field label={kind.number} inputMode="numeric" {...box('number')} />}
      <div className="ui-choices">
        <Choice type="checkbox" label={kind.fees} note={isOnly ? 'One account has to get them. To change that, open the other one and mark it there.' : undefined} checked={isOnly || (form.isDefault && !isStopped)} disabled={isOnly || isStopped} onChange={(event) => set({ isDefault: event.target.checked })} />
        {account && !isOnly && <Choice type="checkbox" label="The school uses this account" note={mayStop || !account.is_active ? undefined : 'To stop using it, move its money to another account first.'} checked={form.isActive} disabled={account.is_active && !mayStop} onChange={(event) => set({ isActive: event.target.checked })} />}
      </div>
    </Dialog>
  );
}
