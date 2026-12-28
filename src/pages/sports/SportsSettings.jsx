import { useState } from 'react';
import { Plus } from 'lucide-react';
import '../../components/sports/sports.css';
import { get, saveProblem } from '../../lib/saving';
import { count } from '../../lib/format';
import { COMMON_SPORTS, CONSENT_WORDS } from '../../lib/sports';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { useUnsaved } from '../../lib/useUnsaved';
import { useWindow } from '../../lib/useWindow';
import { Badge, Button, Dialog, Field, Notice, Section, Table, useToast, Waiting } from '../../ui';

// Sports settings: the sports that the school plays, and what the consent form says.
export default function SportsSettings({ school }) {
  const [data, setData] = useState(null);
  const load = useLoad(school.id, async () => {
    const [overview, words] = await Promise.all([
      get(supabase.rpc('get_sports_overview', { p_school_id: school.id, p_year: 2000 })), // only the sports are used
      get(supabase.rpc('get_sports_consent_words', { p_school_id: school.id })),
    ]);
    return { sports: overview.sports, words };
  }, setData);
  if (!data) return <div className="ui ui-page" data-department="sports"><Waiting label="Loading the sports" rows={5} failed={load.status === 'failed'} onRetry={load.reload}>The sports did not load.</Waiting></div>;
  return (
    <div className="ui ui-page" data-department="sports">
      <Sports school={school} sports={data.sports} reload={load.reload} />
      <ConsentWords key={data.words ?? ''} school={school} words={data.words} reload={load.reload} />
    </div>
  );
}

function Sports({ school, sports, reload }) {
  const say = useToast();
  const [ticked, setTicked] = useState([]);
  const [other, setOther] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [changing, setChanging] = useState(null);
  const have = new Set(sports.filter((one) => one.is_active).map((one) => one.name.toLowerCase()));
  const offered = COMMON_SPORTS.filter((name) => !have.has(name.toLowerCase()));
  const names = [...ticked.filter((name) => !have.has(name.toLowerCase())), ...(other.trim() ? [other.trim()] : [])];

  const add = async (event) => {
    event.preventDefault();
    if (!names.length) return setProblem('Tick a sport, or type one.');
    setBusy(true);
    setProblem('');
    try {
      const added = await get(supabase.rpc('save_sports', { p_school_id: school.id, p_names: names }));
      setTicked([]);
      setOther('');
      await reload();
      say(added ? `${count(added, 'sport')} added.` : 'The school has these already.');
    } catch (error) {
      setProblem(saveProblem(error));
    }
    return setBusy(false);
  };

  return (
    <>
      <Section title="Sports of the school" description={sports.length ? undefined : 'Tick the sports that the school plays. Their squads are made in Squads.'}>
        {sports.length > 0 && (
          <Table
            label="Sports of the school" rows={sports}
            columns={[
              { key: 'name', label: 'Sport' },
              { key: 'squads', label: 'Squads', align: 'right' },
              { key: 'state', label: '', render: (one) => (one.is_active ? '' : <Badge>Not played now</Badge>) },
              { key: 'change', label: '', align: 'right', render: (one) => <Button small variant="quiet" aria-label={`Change ${one.name}`} onClick={() => setChanging(one)}>Change</Button> },
            ]}
          />
        )}
      </Section>
      <Section title="Add sports">
        <form onSubmit={add} className="sp-part">
          {offered.length > 0 && (
            <fieldset className="sp-chips">
              <legend>Common sports</legend>
              {offered.map((name) => <label key={name} className="sp-chip"><input type="checkbox" checked={ticked.includes(name)} onChange={() => setTicked((was) => (was.includes(name) ? was.filter((one) => one !== name) : [...was, name]))} />{name}</label>)}
            </fieldset>
          )}
          <div className="ui-filters">
            <Field label="Another sport" placeholder="Such as Tug of war" maxLength={60} value={other} onChange={(event) => { setOther(event.target.value); setProblem(''); }} />
            <Button type="submit" variant="primary" icon={Plus} busy={busy}>{names.length > 1 ? `Add ${names.length} sports` : 'Add'}</Button>
          </div>
          {problem && <Notice tone="bad">{problem}</Notice>}
        </form>
      </Section>
      {changing && <SportWindow key={changing.id} sport={changing} school={school} onClose={() => setChanging(null)} onSaved={reload} />}
    </>
  );
}

function SportWindow({ sport, school, onClose, onSaved }) {
  const say = useToast();
  const { form, box, wrong, busy, close, save } = useWindow({ open: true, onClose, start: () => ({ name: sport.name }) });
  const send = (isActive, said) => {
    const name = form.name.trim();
    save({
      found: { ...(!name && { name: 'Type the name of the sport.' }) },
      send: () => get(supabase.rpc('save_sport', { p_school_id: school.id, p_id: sport.id, p_name: name, p_is_active: isActive })),
      done: async () => { await onSaved(); say(said); onClose(); },
    });
  };
  return (
    <Dialog
      open title={sport.name} onClose={close} onSubmit={() => send(sport.is_active, 'Saved.')}
      footer={<><Button type="submit" variant="primary" busy={busy}>Save</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <Field label="Name of the sport" maxLength={60} {...box('name')} />
      <div className="sp-part">
        <h3>{sport.is_active ? 'Stop this sport' : 'Play it again'}</h3>
        <p className="ui-small">{sport.is_active ? 'Its squads and what they did stay. A sport with a squad that still plays cannot be stopped.' : 'It comes back with its squads.'}</p>
        <div><Button variant={sport.is_active ? 'danger' : 'secondary'} disabled={busy} onClick={() => send(!sport.is_active, sport.is_active ? `${sport.name} is stopped.` : `${sport.name} is played again.`)}>{sport.is_active ? 'Stop this sport' : 'Bring it back'}</Button></div>
      </div>
    </Dialog>
  );
}

function ConsentWords({ school, words, reload }) {
  const say = useToast();
  const [text, setText] = useState(words ?? CONSENT_WORDS);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const changed = text !== (words ?? CONSENT_WORDS);
  useUnsaved(changed);
  const save = async (value) => {
    setBusy(true);
    setProblem('');
    try {
      // The words of the app are not kept, so that the school gets them when they are made better.
      await get(supabase.rpc('save_sport_settings', { p_school_id: school.id, p_consent_words: value.trim() === CONSENT_WORDS ? '' : value }));
      await reload();
      say('Saved.');
    } catch (error) {
      setProblem(saveProblem(error));
    }
    setBusy(false);
  };
  return (
    <Section title="Consent form" description="What the form says above its questions. A parent reads it, then says yes or no to playing, travel and photos.">
      <div className="sp-part">
        <Field as="textarea" label="Words of the form" rows={5} maxLength={2000} value={text} onChange={(event) => setText(event.target.value)} />
        {problem && <Notice tone="bad">{problem}</Notice>}
        <div className="ui-actions">
          <Button variant="primary" busy={busy} disabled={!changed} onClick={() => save(text)}>Save the words</Button>
          {(words !== null || changed) && <Button disabled={busy} onClick={() => (words === null ? setText(CONSENT_WORDS) : save(''))}>Use the words of the app</Button>}
        </div>
      </div>
    </Section>
  );
}
