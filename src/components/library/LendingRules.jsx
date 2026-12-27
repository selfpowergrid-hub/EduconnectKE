import { useState } from 'react';
import { count } from '../../lib/format';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useUnsaved } from '../../lib/useUnsaved';
import { Button, Field, Notice, Section, useToast } from '../../ui';

// What is typed: a whole number from 1 to most, or null for an empty box. undefined: it is not good.
const numberIn = (text, most) => (!text.trim() ? null : /^\d+$/.test(text.trim()) && Number(text) >= 1 && Number(text) <= most ? Number(text) : undefined);
const typedOf = (rules) => ({ loan: String(rules.loan_days), limit: String(rules.loan_limit ?? ''), staff: String(rules.staff_days ?? '') });

// Library settings: how long library books are lent, and how many at once.
//   rules  { loan_days, loan_limit, staff_days }, as save_library_lending() takes them
export default function LendingRules({ school, rules, onSaved }) {
  const say = useToast();
  const [typed, setTyped] = useState(typedOf(rules));
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const isChanged = JSON.stringify(typed) !== JSON.stringify(typedOf(rules));
  useUnsaved(isChanged);
  const values = { loan_days: numberIn(typed.loan, 366), loan_limit: numberIn(typed.limit, 50), staff_days: numberIn(typed.staff, 366) };
  const isGood = !!values.loan_days && values.loan_limit !== undefined && values.staff_days !== undefined;
  const box = (key) => ({ inputMode: 'numeric', autoComplete: 'off', maxLength: 3, disabled: busy, value: typed[key], onChange: (event) => { const { value } = event.target; setProblem(''); setTyped((was) => ({ ...was, [key]: value })); } });
  const save = async (event) => {
    event.preventDefault();
    if (!isGood || !isChanged) return;
    setBusy(true);
    setProblem('');
    try {
      await get(supabase.rpc('save_library_lending', { p_school_id: school.id, p_loan_days: values.loan_days, p_loan_limit: values.loan_limit, p_staff_days: values.staff_days }));
      onSaved(values);
      setTyped(typedOf(values));
      say('Saved. It counts for the books that are lent from now on.');
    } catch (error) {
      setProblem(saveProblem(error));
    }
    setBusy(false);
  };
  return (
    <Section title="Lending library books" description="For library books and reference books. Textbooks and set books stay with a learner for the year.">
      <form className="lb-part" onSubmit={save}>
        {problem && <Notice tone="bad">{problem}</Notice>}
        <div className="ui-form">
          <Field label="Days a learner keeps a book" hint="Someone at the desk can choose another day" error={values.loan_days ? undefined : 'A number from 1 to 366.'} {...box('loan')} />
          <Field label="Most books for one learner" hint="Empty: as many as they want" error={values.loan_limit === undefined ? 'A number from 1 to 50, or nothing.' : undefined} {...box('limit')} />
          <Field label="Days for staff" hint="Empty: they keep a book until they bring it" error={values.staff_days === undefined ? 'A number from 1 to 366, or nothing.' : undefined} {...box('staff')} />
        </div>
        {isGood && <p>A book lent today is due in {count(values.loan_days, 'day')}. {values.loan_limit ? `Only full rights in the library can give a learner more than ${count(values.loan_limit, 'library book')} at once.` : 'A learner can have any number of library books.'}</p>}
        <div className="ui-actions"><Button type="submit" variant="primary" busy={busy} disabled={!isChanged || !isGood}>Save the lending rules</Button></div>
      </form>
    </Section>
  );
}
