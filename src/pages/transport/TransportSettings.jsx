import { useState } from 'react';
import { CalendarDays, MapPin } from 'lucide-react';
import '../../components/finance/finance.css';
import '../../components/transport/transport.css';
import { Facts } from '../../components/common/Paper';
import BusMap from '../../components/transport/BusMap';
import PlaceWindow from '../../components/transport/PlaceWindow';
import { longDate, TERMS } from '../../lib/format';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { placeFrom, placeInWords } from '../../lib/transport';
import { useLoad } from '../../lib/useLoad';
import { useUnsaved } from '../../lib/useUnsaved';
import { PageLink } from '../../shell/Menus';
import { Button, Field, Notice, Section, useToast, Waiting } from '../../ui';

// Transport, Settings: where the school is, and when the buses should be there and leave. The dates of the
// terms say on which days buses are expected: they are only shown here, and typed in Settings.
export default function TransportSettings({ school, access }) {
  const [saved, setSaved] = useState(null);
  const load = useLoad(school.id, () => get(supabase.rpc('get_transport_settings', { p_school_id: school.id })), setSaved);
  return (
    <div className="ui ui-page" data-department="transport">
      {!saved ? <Waiting label="Loading the settings" rows={6} failed={load.status === 'failed'} onRetry={load.reload}>The settings did not load.</Waiting> : <Boxes key={JSON.stringify(saved)} {...{ school, access, saved }} onSaved={load.reload} />}
    </div>
  );
}

function Boxes({ school, access, saved, onSaved }) {
  const say = useToast();
  const terms = saved.terms.filter((one) => one.year >= new Date().getFullYear());
  const termPage = access.find('term-dates');
  const [form, setForm] = useState(() => ({ place: placeInWords(saved), arrive_at: saved.arrive_at || '', leave_at: saved.leave_at || '' }));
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
    setBusy('save');
    try {
      await get(supabase.rpc('save_transport_settings', { p_school_id: school.id, p_values: { latitude: place?.latitude || '', longitude: place?.longitude || '', arrive_at: form.arrive_at, leave_at: form.leave_at } }));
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
        <Section title="Dates of the terms" description="Outside a term no bus is expected." actions={termPage && <PageLink page={termPage} className="ui-button ui-button-secondary ui-button-small"><CalendarDays size={18} />{terms.length ? 'Change them' : 'Type them'}</PageLink>}>
          {terms.length ? <Facts facts={terms.map((one) => [`${TERMS[one.term - 1]} ${one.year}`, `${longDate(one.starts_on)} to ${longDate(one.ends_on)}`])} /> : <p>They are not in the app yet, so a bus is expected on every weekday.{!termPage && ' An administrator types them in Settings, under Term dates.'}</p>}
        </Section>
        <div className="ui-actions"><Button type="submit" variant="primary" busy={busy === 'save'} disabled={!!busy || !isChanged}>Save</Button></div>
      </form>
      {isPlacing && <PlaceWindow what="the school" place={place} onClose={() => setIsPlacing(false)} onPick={(next) => { set({ place: next ? placeInWords(next) : '' }); setIsPlacing(false); }} />}
    </>
  );
}
