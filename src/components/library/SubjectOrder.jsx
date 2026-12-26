import { useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { subjectKey } from '../../lib/bookImport';
import { subjectName } from '../../lib/format';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { subjectOrder } from '../../lib/textbookReport';
import { useLoad } from '../../lib/useLoad';
import { useUnsaved } from '../../lib/useUnsaved';
import { Button, EmptyState, IconButton, Notice, Section, useToast, Waiting } from '../../ui';

const isSame = (a, b) => a.length === b.length && a.every((one, i) => subjectKey(one) === subjectKey(b[i]));

// In which order the subjects stand in the textbook report. Until the school chooses its own, it
// is the order that most school reports have.
export default function SubjectOrder({ school }) {
  const say = useToast();
  const [saved, setSaved] = useState({ names: [], order: null });
  const [names, setNames] = useState([]);
  const [said, setSaid] = useState('');
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState('');
  const load = useLoad(school.id, async () => {
    const [needs, years, settings] = await Promise.all([
      get(supabase.rpc('get_library_needs', { p_school_id: school.id })),
      get(supabase.rpc('get_library_years', { p_school_id: school.id })),
      get(supabase.from('library_settings').select('school_id, subject_order').eq('school_id', school.id)),
    ]);
    const order = settings[0]?.subject_order || null;
    const all = [...needs, ...years.flatMap((one) => one.lines)].map((one) => one.subject).filter(Boolean);
    return { order, names: [...new Map(all.map((name) => [subjectKey(name), name])).values()].sort(subjectOrder(order)) };
  }, (found) => { setSaved(found); setNames(found.names); });
  const isChanged = load.status === 'ready' && !isSame(names, saved.names);
  useUnsaved(isChanged);

  const move = (at, by) => {
    const next = [...names];
    [next[at], next[at + by]] = [next[at + by], next[at]];
    setNames(next);
    setSaid(`${subjectName(names[at])} is number ${at + by + 1} now.`);
    // The line moves away with the button that was pressed. At the end of the list only the other one works.
    const isLast = at + by === 0 || at + by === names.length - 1;
    requestAnimationFrame(() => document.getElementById(`order-${subjectKey(names[at])}-${(by < 0) === isLast ? 'down' : 'up'}`)?.focus());
  };
  const save = async (what, subjects) => {
    setBusy(what);
    setProblem('');
    try {
      await get(supabase.rpc('save_library_order', { p_school_id: school.id, p_subjects: subjects }));
      const order = subjects.length ? subjects : null;
      const sorted = [...names].sort(subjectOrder(order));
      setSaved({ order, names: sorted });
      setNames(sorted);
      say('Saved. The reports have this order now.');
    } catch (error) {
      setProblem(saveProblem(error));
    }
    setBusy('');
  };
  return (
    <Section title="The order of the subjects" description="As they stand in the textbook report, on the screen, on paper and in Excel.">
      {load.status !== 'ready' ? <Waiting label="Loading the subjects" rows={6} failed={load.status === 'failed'} onRetry={load.reload}>The subjects did not load.</Waiting> : !names.length ? (
        <EmptyState title="No subjects yet">They are here when the library has textbooks.</EmptyState>
      ) : (
        <div className="lb-part">
          {problem && <Notice tone="bad">{problem}</Notice>}
          <ol className="lb-sum lb-order">
            {names.map((name, at) => (
              <li key={subjectKey(name)}>
                <span>{at + 1}. {subjectName(name)}</span>
                <span className="lb-order-moves">
                  <IconButton id={`order-${subjectKey(name)}-up`} icon={ArrowUp} label={`Move ${subjectName(name)} up`} disabled={!!busy || at === 0} onClick={() => move(at, -1)} />
                  <IconButton id={`order-${subjectKey(name)}-down`} icon={ArrowDown} label={`Move ${subjectName(name)} down`} disabled={!!busy || at === names.length - 1} onClick={() => move(at, 1)} />
                </span>
              </li>
            ))}
          </ol>
          <p className="sr-only" aria-live="polite">{said}</p>
          <div className="ui-actions">
            <Button variant="primary" busy={busy === 'own'} disabled={!isChanged || !!busy} onClick={() => save('own', names)}>Save the order</Button>
            {isChanged && <Button disabled={!!busy} onClick={() => setNames(saved.names)}>Leave it as it was</Button>}
            {!isChanged && saved.order && <Button busy={busy === 'usual'} disabled={!!busy} onClick={() => save('usual', [])}>Back to the usual order</Button>}
          </div>
        </div>
      )}
    </Section>
  );
}
