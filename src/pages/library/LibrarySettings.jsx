import { useState } from 'react';
import '../../components/library/library.css';
import LendingRules from '../../components/library/LendingRules';
import SubjectOrder from '../../components/library/SubjectOrder';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { useUnsaved } from '../../lib/useUnsaved';
import { Button, Field, Notice, Section, useToast, Waiting } from '../../ui';

const PREFIX = /^([A-Z][A-Z0-9./-]{0,11})?$/; // as in save_library_settings()

// Library, Library settings: how the app numbers the books, how long they are lent, and the order
// of the subjects in the reports.
export default function LibrarySettings({ school }) {
  const say = useToast();
  const [settings, setSettings] = useState({ number_prefix: '', next_number: 1, loan_days: 14, loan_limit: null, staff_days: null });
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const load = useLoad(school.id, async () => (await get(supabase.from('library_settings').select('school_id, number_prefix, next_number, loan_days, loan_limit, staff_days').eq('school_id', school.id)))[0], (found) => { if (found) { setSettings(found); setTyped(found.number_prefix); } });
  const prefix = typed.trim().toUpperCase();
  const isChanged = load.status === 'ready' && prefix !== settings.number_prefix;
  useUnsaved(isChanged);
  if (load.status !== 'ready') return <div className="ui ui-page" data-department="library"><Waiting label="Loading the settings" rows={4} failed={load.status === 'failed'} onRetry={load.reload}>The settings did not load.</Waiting></div>;

  const isGood = PREFIX.test(prefix);
  const save = async (event) => {
    event.preventDefault();
    if (!isGood || !isChanged) return;
    setBusy(true);
    setProblem('');
    try {
      await get(supabase.rpc('save_library_settings', { p_school_id: school.id, p_number_prefix: prefix }));
      setSettings((was) => ({ ...was, number_prefix: prefix }));
      setTyped(prefix);
      say('Saved. The next books get numbers like this.');
    } catch (error) {
      setProblem(saveProblem(error));
    }
    setBusy(false);
  };
  return (
    <div className="ui ui-page" data-department="library">
      <Section title="The numbers of the books" description="Every book gets a number of its own. The app counts on by itself, over all titles.">
        <form className="lb-part" onSubmit={save}>
          {problem && <Notice tone="bad">{problem}</Notice>}
          <div className="ui-form">
            <Field
              label="Letters before the number" hint="So that nobody takes it for another number. It may be empty" placeholder="Such as LIB-" autoComplete="off" maxLength={12} value={typed}
              error={isGood ? undefined : 'Begin with a letter. After that letters, digits and dashes are fine.'} onChange={(event) => setTyped(event.target.value)}
            />
          </div>
          {isGood && <p>The next book gets <strong className="lb-number">{prefix}{String(settings.next_number).padStart(5, '0')}</strong>. Books that have a number keep it.</p>}
          <div className="ui-actions"><Button type="submit" variant="primary" busy={busy} disabled={!isChanged || !isGood}>Save</Button></div>
        </form>
      </Section>
      <LendingRules school={school} rules={settings} onSaved={(rules) => setSettings((was) => ({ ...was, ...rules }))} />
      <SubjectOrder school={school} />
    </div>
  );
}
