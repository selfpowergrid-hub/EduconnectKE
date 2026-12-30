import { useState } from 'react';
import { LocateFixed } from 'lucide-react';
import '../../components/transport/transport.css';
import { TERMS } from '../../lib/format';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { mapOf, placeFrom, placeInWords, whereIAm } from '../../lib/transport';
import { useLoad } from '../../lib/useLoad';
import { useUnsaved } from '../../lib/useUnsaved';
import { Button, Field, Notice, Section, useToast, Waiting } from '../../ui';

// Transport, Settings: where the school is, when the buses should be there and leave, and the dates
// of the terms, which say on which days buses are expected.
export default function TransportSettings({ school }) {
  const [saved, setSaved] = useState(null);
  const load = useLoad(school.id, () => get(supabase.rpc('get_transport_settings', { p_school_id: school.id })), setSaved);
  return (
    <div className="ui ui-page" data-department="transport">
      {!saved ? <Waiting label="Loading the settings" rows={6} failed={load.status === 'failed'} onRetry={load.reload}>The settings did not load.</Waiting> : <Boxes key={JSON.stringify(saved)} {...{ school, saved }} onSaved={load.reload} />}
    </div>
  );
}

const keyOf = (year, term, end) => `${year} ${term} ${end}`;

function Boxes({ school, saved, onSaved }) {
  const say = useToast();
  const now = new Date().getFullYear();
  const years = [now, now + 1];
  const [form, setForm] = useState(() => ({
    place: placeInWords(saved), arrive_at: saved.arrive_at || '', leave_at: saved.leave_at || '',
    ...Object.fromEntries(years.flatMap((year) => TERMS.flatMap((_, i) => { const one = saved.terms.find((term) => term.year === year && term.term === i + 1); return [[keyOf(year, i + 1, 'from'), one?.starts_on || ''], [keyOf(year, i + 1, 'to'), one?.ends_on || '']]; }))),
  }));
  const [isChanged, setIsChanged] = useState(false);
  const [wrong, setWrong] = useState({});
  const [busy, setBusy] = useState('');
  useUnsaved(isChanged);
  const set = (values) => { setForm((was) => ({ ...was, ...values })); setIsChanged(true); setWrong({}); };
  const box = (key) => ({ value: form[key], error: wrong[key], onChange: (event) => set({ [key]: event.target.value }) });
  const place = form.place.trim() ? placeFrom(form.place) : null;

  const find = async () => {
    setBusy('place');
    setWrong({});
    try { set({ place: placeInWords(await whereIAm()) }); } catch (error) { setWrong({ place: error.message }); }
    setBusy('');
  };
  const save = async (event) => {
    event.preventDefault();
    const terms = years.flatMap((year) => TERMS.map((_, i) => ({ year, term: i + 1, starts_on: form[keyOf(year, i + 1, 'from')], ends_on: form[keyOf(year, i + 1, 'to')] })));
    const found = { ...(form.place.trim() && !place && { place: 'Copy the two numbers from the map again, or leave it empty.' }) };
    for (const one of terms) {
      if (!one.starts_on !== !one.ends_on) found[keyOf(one.year, one.term, one.starts_on ? 'to' : 'from')] = 'Type both days.';
      else if (one.starts_on && one.ends_on <= one.starts_on) found[keyOf(one.year, one.term, 'to')] = 'The last day comes later than the first.';
    }
    setWrong(found);
    if (Object.keys(found).length) return;
    setBusy('save');
    try {
      await get(supabase.rpc('save_transport_settings', { p_school_id: school.id, p_values: { latitude: place?.latitude || '', longitude: place?.longitude || '', arrive_at: form.arrive_at, leave_at: form.leave_at, years, terms: terms.filter((one) => one.starts_on) } }));
      setIsChanged(false);
      say('The settings are saved.');
      await onSaved();
    } catch (error) { setWrong({ save: saveProblem(error) }); }
    setBusy('');
  };
  return (
    <form className="tr-settings" onSubmit={save} noValidate>
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <Section title="The school" description="The bus app needs the place to know when a bus is at school, and that a learner got off there. Copy the two numbers from Google Maps, or press the button when you are at school.">
        <div className="ui-form">
          <Field label="Place on the map" placeholder="-0.28330, 36.06670" autoComplete="off" {...box('place')} />
          <Field label="Buses should be at school by" type="time" {...box('arrive_at')} />
          <Field label="Buses leave school at" type="time" {...box('leave_at')} />
        </div>
        <div className="ui-actions">
          {'geolocation' in navigator && <Button icon={LocateFixed} busy={busy === 'place'} disabled={!!busy} onClick={find}>I am at school now</Button>}
          {place && <a className="ui-link" href={mapOf(place)} target="_blank" rel="noreferrer">Look at it on the map</a>}
        </div>
      </Section>
      <Section title="Dates of the terms" description="From the calendar of the Ministry. Outside a term no bus is expected. Leave a term empty when you do not know its days yet.">
        <div className="tr-years">{years.map((year) => (
          <fieldset key={year} className="tr-year">
            <legend>{year}</legend>
            {TERMS.map((term, i) => (
              <div key={term} className="tr-term">
                <b>{term}</b>
                <Field label="First day" type="date" aria-label={`First day of ${term} ${year}`} min={`${year}-01-01`} max={`${year}-12-31`} {...box(keyOf(year, i + 1, 'from'))} />
                <Field label="Last day" type="date" aria-label={`Last day of ${term} ${year}`} min={`${year}-01-01`} max={`${year}-12-31`} {...box(keyOf(year, i + 1, 'to'))} />
              </div>
            ))}
          </fieldset>
        ))}</div>
      </Section>
      <div className="ui-actions"><Button type="submit" variant="primary" busy={busy === 'save'} disabled={!!busy || !isChanged}>Save</Button></div>
    </form>
  );
}
