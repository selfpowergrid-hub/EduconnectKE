import { useState } from 'react';
import './TermDates.css';
import { TERMS } from '../lib/format';
import { get, saveProblem } from '../lib/saving';
import { supabase } from '../lib/supabase';
import { useLoad } from '../lib/useLoad';
import { useUnsaved } from '../lib/useUnsaved';
import { Button, Field, Notice, Section, useToast, Waiting } from '../ui';

// Settings, Term dates: the first and the last day of each term, for every module.
export default function TermDates({ school }) {
  const now = new Date().getFullYear();
  const years = [now, now + 1];
  const [saved, setSaved] = useState(null);
  const load = useLoad(school.id, () => get(supabase.from('school_terms').select('year, term, starts_on, ends_on').eq('school_id', school.id).in('year', years)), setSaved);
  return (
    <div className="ui ui-page">
      {!saved ? <Waiting label="Loading the dates" rows={6} failed={load.status === 'failed'} onRetry={load.reload}>The dates did not load.</Waiting> : <Dates key={JSON.stringify(saved)} {...{ school, saved, years }} onSaved={load.reload} />}
    </div>
  );
}

const keyOf = (year, term, end) => `${year} ${term} ${end}`;

function Dates({ school, saved, years, onSaved }) {
  const say = useToast();
  const [form, setForm] = useState(() => Object.fromEntries(years.flatMap((year) => TERMS.flatMap((_, i) => {
    const one = saved.find((term) => term.year === year && term.term === i + 1);
    return [[keyOf(year, i + 1, 'from'), one?.starts_on || ''], [keyOf(year, i + 1, 'to'), one?.ends_on || '']];
  }))));
  const [isChanged, setIsChanged] = useState(false);
  const [wrong, setWrong] = useState({});
  const [busy, setBusy] = useState(false);
  useUnsaved(isChanged);
  const box = (key) => ({ value: form[key], error: wrong[key], disabled: busy, onChange: (event) => { setForm((was) => ({ ...was, [key]: event.target.value })); setIsChanged(true); setWrong({}); } });

  const save = async (event) => {
    event.preventDefault();
    const terms = years.flatMap((year) => TERMS.map((_, i) => ({ year, term: i + 1, starts_on: form[keyOf(year, i + 1, 'from')], ends_on: form[keyOf(year, i + 1, 'to')] })));
    const typed = terms.filter((one) => one.starts_on && one.ends_on);
    const found = {};
    terms.forEach((one) => {
      const before = typed.filter((other) => other.year === one.year && other.term < one.term).at(-1);
      if (!one.starts_on !== !one.ends_on) found[keyOf(one.year, one.term, one.starts_on ? 'to' : 'from')] = 'Type both days.';
      else if (one.starts_on && one.ends_on <= one.starts_on) found[keyOf(one.year, one.term, 'to')] = 'The last day comes later than the first.';
      else if (one.starts_on && before && one.starts_on <= before.ends_on) found[keyOf(one.year, one.term, 'from')] = `${TERMS[before.term - 1]} is not over by then.`;
      else if (one.term === 2 && !one.starts_on && [1, 3].every((term) => typed.some((other) => other.year === one.year && other.term === term))) found[keyOf(one.year, 2, 'from')] = 'Type Term 2 as well.';
    });
    setWrong(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      await get(supabase.rpc('save_school_terms', { p_school_id: school.id, p_years: years, p_terms: typed }));
      setIsChanged(false);
      say('The dates are saved.');
      await onSaved();
    } catch (error) { setWrong({ save: saveProblem(error) }); }
    setBusy(false);
  };
  return (
    <form className="td-form" onSubmit={save} noValidate>
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <Section title="Dates of the terms" description="From the calendar of the Ministry. Leave a term empty when you do not know its days yet.">
        <div className="td-years">{years.map((year) => (
          <fieldset key={year} className="td-year">
            <legend>{year}</legend>
            {TERMS.map((term, i) => (
              <div key={term} className="td-term">
                <b>{term}</b>
                <Field label="First day" type="date" aria-label={`First day of ${term} ${year}`} min={`${year}-01-01`} max={`${year}-12-31`} {...box(keyOf(year, i + 1, 'from'))} />
                <Field label="Last day" type="date" aria-label={`Last day of ${term} ${year}`} min={`${year}-01-01`} max={`${year}-12-31`} {...box(keyOf(year, i + 1, 'to'))} />
              </div>
            ))}
          </fieldset>
        ))}</div>
      </Section>
      <div className="ui-actions"><Button type="submit" variant="primary" busy={busy} disabled={busy || !isChanged}>Save</Button></div>
    </form>
  );
}
