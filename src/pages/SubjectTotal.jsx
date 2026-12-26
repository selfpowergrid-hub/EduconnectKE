import { useState } from 'react';
import { count } from '../lib/format';
import { get, saveProblem } from '../lib/saving';
import { GRADE_CODE_TO_NAME } from '../lib/schoolLevels';
import { supabase } from '../lib/supabase';
import { useLoad } from '../lib/useLoad';
import { Button, Choice, Field, Notice, Section, useToast, Waiting } from '../ui';

const GROUPS = [1, 2, 3, 4, 5];
const EVERY = { countAll: true, takes: { 1: 'all', 2: 'all', 3: 'all', 4: 'all', 5: 'all' }, rest: 0, least: '' };
// All of group 1, the best 2 sciences, the best humanity and the best one that is left.
const KNEC = { countAll: false, takes: { 1: 'all', 2: 2, 3: 1, 4: 0, 5: 0 }, rest: 1, least: '7' };

// A row of aggregation_policies as this page has it. takes: for each group 'all', or how many
// of its best subjects. rest: how many of the best that no group has counted.
function fromRow(row) {
  if (!row) return EVERY;
  const rules = row.rules || [];
  const takes = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  rules.forEach(({ group, take }) => { if (group) takes[group] = take === 'all' ? 'all' : Number(take) || 0; });
  return {
    countAll: row.count_all !== false,
    takes: rules.length ? takes : EVERY.takes,
    rest: Number(rules.find((rule) => rule.remaining)?.take) || 0,
    least: String(row.min_subjects ?? ''),
  };
}

const toRules = ({ takes, rest }) => [
  ...GROUPS.filter((group) => takes[group]).map((group) => ({ group, take: takes[group] })),
  ...(rest ? [{ remaining: true, take: rest }] : []),
];

// Which subjects of a class count in the total and the mean of a learner. src/lib/aggregation.js
// does the counting.
export default function SubjectTotal({ level, subjects, school }) {
  const say = useToast();
  const [saved, setSaved] = useState(EVERY);
  const [form, setForm] = useState(EVERY);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const show = (policy) => { setSaved(policy); setForm(policy); };
  const load = useLoad(`${school.id} ${level}`, () => get(
    supabase.from('aggregation_policies').select('*').eq('school_id', school.id).eq('level_category', level).maybeSingle(),
  ), (row) => show(fromRow(row)));

  const className = GRADE_CODE_TO_NAME[level];
  const inGroup = (group) => subjects.filter((one) => (one.subject_group || 1) === group).length;
  // A group cannot count more subjects than it has.
  const counted = GROUPS.reduce((sum, group) => sum + (form.takes[group] === 'all' ? inGroup(group) : Math.min(form.takes[group], inGroup(group))), 0) + form.rest;
  const change = (part) => { setForm((was) => ({ ...was, ...part })); setProblem(''); };
  const isChanged = JSON.stringify(form) !== JSON.stringify(saved);

  const save = async (event) => {
    event.preventDefault();
    const rules = toRules(form);
    if (!form.countAll && !rules.length) { setProblem('Choose at least one group that counts, or let every subject count.'); return; }
    setBusy(true);
    setProblem('');
    try {
      const row = await get(supabase.from('aggregation_policies').upsert({
        school_id: school.id, level_category: level, count_all: form.countAll, rules: form.countAll ? null : rules,
        min_subjects: parseInt(form.least, 10) || null, updated_at: new Date().toISOString(),
      }, { onConflict: 'school_id,level_category' }).select().single());
      show(fromRow(row));
      say(`Saved for ${className}. Report cards and marksheets use it from now on.`);
    } catch (error) {
      setProblem(saveProblem(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title="What counts in the total" description={`For the total and the mean of a learner in ${className}.`}>
      {load.status !== 'ready' ? (
        <Waiting label="Loading what counts" failed={load.status === 'failed'} onRetry={load.reload}>What counts in the total did not load.</Waiting>
      ) : (
        <form className="ui-section" onSubmit={save}>
          <div className="ui-choices" role="group" aria-label="What counts in the total">
            <Choice type="radio" name="counts" checked={form.countAll} onChange={() => change({ countAll: true })} label="Every subject" note="Each subject that a learner sits is in the total." />
            <Choice type="radio" name="counts" checked={!form.countAll} onChange={() => change({ countAll: false })} label="Only the best of each group" note="As in KCSE, where seven subjects count." />
          </div>
          {!form.countAll && (
            <>
              {/^f\d/.test(level) && <div><Button small onClick={() => change(KNEC)}>Fill in the KNEC rule (best 7)</Button></div>}
              <div className="ui-form">
                {GROUPS.map((group) => {
                  const has = inGroup(group);
                  const now = form.takes[group];
                  // A number saved for a larger group stays in the list, so that it is not lost unseen.
                  const most = Math.max(has, now === 'all' ? 0 : now);
                  return (
                    <Field
                      key={group} as="select" label={`Group ${group} (${count(has, 'subject')})`} value={String(now)}
                      onChange={(event) => change({ takes: { ...form.takes, [group]: event.target.value === 'all' ? 'all' : Number(event.target.value) } })}
                    >
                      <option value="0">Does not have to count</option>
                      {(has > 0 || now === 'all') && <option value="all">All of them</option>}
                      {Array.from({ length: most }, (_, i) => <option key={i} value={i + 1}>The best {i + 1}</option>)}
                    </Field>
                  );
                })}
                <Field as="select" label="Then, from any group" value={String(form.rest)} onChange={(event) => change({ rest: Number(event.target.value) })}>
                  <option value="0">Nothing more</option>
                  {[...new Set([1, 2, 3, form.rest])].filter(Boolean).map((one) => <option key={one} value={one}>The best {one} that {one === 1 ? 'is' : 'are'} left</option>)}
                </Field>
              </div>
              <p>With this, {count(counted, 'subject')} count{counted === 1 ? 's' : ''}.</p>
            </>
          )}
          <div className="ui-form">
            <Field
              label="Fewest subjects to get a mean" hint="Leave it empty if there is no limit" type="number" min="1" inputMode="numeric"
              value={form.least} onChange={(event) => change({ least: event.target.value })}
            />
          </div>
          {problem && <Notice tone="bad">{problem}</Notice>}
          <div><Button type="submit" variant="primary" busy={busy} disabled={!isChanged}>Save</Button></div>
        </form>
      )}
    </Section>
  );
}
