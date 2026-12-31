import { useState } from 'react';
import { MapPin } from 'lucide-react';
import '../../components/transport/transport.css';
import BusMap from '../../components/transport/BusMap';
import PlaceWindow from '../../components/transport/PlaceWindow';
import { TERMS } from '../../lib/format';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { placeFrom, placeInWords } from '../../lib/transport';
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
  const place = placeFrom(form.place);
  const [isPlacing, setIsPlacing] = useState(false);

  const save = async (event) => {
    event.preventDefault();
    const terms = years.flatMap((year) => TERMS.map((_, i) => ({ year, term: i + 1, starts_on: form[keyOf(year, i + 1, 'from')], ends_on: form[keyOf(year, i + 1, 'to')] })));
    const found = {};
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
    <>
      <form className="tr-settings" onSubmit={save} noValidate>
        {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
        <Section title="The school" description="The bus app needs the place to know when a bus is at school, and that a learner got off there.">
          {place && <BusMap label="Map with the school" school={{ latitude: Number(place.latitude), longitude: Number(place.longitude) }} routes={[]} buses={[]} />}
          <div className="ui-actions">
            <Button icon={MapPin} disabled={!!busy} onClick={() => setIsPlacing(true)}>{place ? 'Change the place' : 'Put the school on the map'}</Button>
            {!place && <span className="ui-small">It is not on the map yet.</span>}
          </div>
          <div className="ui-form">
            <Field label="Buses should be at school by" type="time" {...box('arrive_at')} />
            <Field label="Buses leave school at" type="time" {...box('leave_at')} />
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
      {isPlacing && <PlaceWindow what="the school" place={place} onClose={() => setIsPlacing(false)} onPick={(next) => { set({ place: next ? placeInWords(next) : '' }); setIsPlacing(false); }} />}
    </>
  );
}
