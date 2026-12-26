import { amountOf } from '../../lib/feeWork';
import { kes } from '../../lib/format';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useWindow } from '../../lib/useWindow';
import { sum } from '../../modules/finance/amounts';
import { Button, Choice, Dialog, Field, Notice, useToast } from '../../ui';

const AMOUNTS = { basic_salary: 'Basic salary', house_allowance: 'House allowance', transport_allowance: 'Transport allowance', other_allowances: 'Other allowances' };
const PAPERS = { kra_pin: 'KRA PIN', nssf_no: 'NSSF number', shif_no: 'SHIF number', pay_grade: 'Pay grade, if there is one' };
const PLACES = { bank_name: 'Bank', bank_account_no: 'Account number', mpesa_no: 'M-PESA number' };
const TEXTS = { ...PAPERS, ...PLACES };

// The window with what one employee is paid in a month, and where the money goes.
export default function PayProfile({ open, book, person, onClose }) {
  const say = useToast();
  const { form, box, set, wrong, busy, close, save } = useWindow({
    open, onClose,
    start: { ...Object.fromEntries(Object.keys(AMOUNTS).map((key) => [key, Number(person.pay?.[key]) ? String(Number(person.pay[key])) : ''])), ...Object.fromEntries(Object.keys(TEXTS).map((key) => [key, person.pay?.[key] || ''])), is_active: person.pay ? person.pay.is_active : true },
  });
  const amounts = Object.fromEntries(Object.keys(AMOUNTS).map((key) => [key, amountOf(form[key]) ?? 0]));
  const total = sum(Object.values(amounts), (amount) => amount || 0);
  const submit = () => {
    const found = Object.fromEntries(Object.entries(amounts).filter(([, amount]) => !(amount >= 0)).map(([key]) => [key, 'Type an amount, such as 7500.']));
    if (!Object.keys(found).length && form.is_active && !total) found.basic_salary = 'Type what they are paid in a month.';
    save({
      found,
      send: () => get(supabase.from('staff_payroll_profiles').upsert({ school_id: book.schoolId, staff_id: person.id, ...amounts, ...Object.fromEntries(Object.keys(TEXTS).map((key) => [key, form[key].trim() || null])), is_active: form.is_active }, { onConflict: 'staff_id' })),
      done: async () => { await book.refresh(); say(`The pay of ${person.full_name} is saved.`); onClose(); },
    });
  };
  const fields = (names, more) => Object.entries(names).map(([key, label]) => <Field key={key} label={label} {...more} {...box(key)} />);
  return (
    <Dialog open={open} className="ui-dialog-wide" title={person.full_name} onClose={close} onSubmit={submit} footer={<><Button type="submit" variant="primary" busy={busy}>Save the pay</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}>
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <div className="ui-choices"><Choice type="checkbox" label="On the payroll" note="Take this off when they leave, or are not paid for a time." checked={form.is_active} onChange={(event) => set({ is_active: event.target.checked })} /></div>
      <h3>In a month, in shillings</h3>
      <div className="ui-form">{fields(AMOUNTS, { inputMode: 'decimal' })}</div>
      <p>Together <strong>{kes(total)}</strong> before tax. The app takes off PAYE, NSSF, SHIF and the Housing Levy.</p>
      <h3>For the tax and the funds</h3>
      <div className="ui-form">{fields(PAPERS)}</div>
      <h3>Where the salary goes</h3>
      <div className="ui-form">{fields(PLACES)}</div>
      <p className="ui-small">A change counts from the next payroll that is worked out. Payrolls that are approved stay as they are.</p>
    </Dialog>
  );
}
