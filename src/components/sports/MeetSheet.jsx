import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { get, saveProblem } from '../../lib/saving';
import { className, count, dayOf } from '../../lib/format';
import { hasPlaces, markInWords, ordinal, OUTCOMES, outcomeInWords, readMark } from '../../lib/sports';
import { supabase } from '../../lib/supabase';
import { useUnsaved } from '../../lib/useUnsaved';
import { Button, Field, Notice, Section, useToast } from '../../ui';

const typedOf = (value, event) => markInWords(value, event.measured).replace(/ [sm]$/, '');
const startOf = (fixture) => {
  const events = Object.fromEntries(fixture.events.map((one) => [one.id, one]));
  return {
    place: String(fixture.team_place ?? ''), note: fixture.note || '',
    rows: Object.fromEntries(fixture.entries.map((one) => [one.id, { value: one.value === null ? '' : typedOf(one.value, events[one.event_id]), place: String(one.place ?? ''), outcome: one.outcome || '' }])),
  };
};
const PLACEHOLDERS = { time: 'Time', distance: 'Metres', score: 'Score' };

// The athletes of a meet, event by event, and once it has been held, what each did.
export default function MeetSheet({ fixture, school, onEnter, onSaved, onAthlete }) {
  const say = useToast();
  const [edits, setEdits] = useState(null); // null: nothing changed
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const start = startOf(fixture);
  const form = edits || start;
  const changed = !!edits && JSON.stringify(edits) !== JSON.stringify(start);
  useUnsaved(changed);
  const mayType = fixture.may_work && !fixture.cancelled && fixture.day <= dayOf();
  const set = (values) => { setEdits({ ...form, ...values }); setProblem(''); };
  const row = (id, values) => set({ rows: { ...form.rows, [id]: { ...form.rows[id], ...values } } });
  const events = fixture.events.filter((one) => fixture.entries.some((entry) => entry.event_id === one.id));
  const athletes = new Set(fixture.entries.map((one) => one.student_id)).size;
  // What was typed for one athlete: as it would be sent, or what is wrong with it.
  const read = (entry, event) => {
    const typed = form.rows[entry.id];
    if (typed.outcome) return { send: { value: '', place: '', outcome: typed.outcome } };
    const mark = readMark(typed.value, event);
    if (mark.error) return { error: mark.error };
    const place = typed.place.trim();
    if (place && !/^([1-9]\d{0,2})$/.test(place)) return { error: 'A place is a number from 1' };
    return { send: { value: mark.value === null ? '' : String(mark.value), place, outcome: '' }, mark: mark.value };
  };

  const save = async (event) => {
    event.preventDefault();
    const sent = [];
    for (const entry of fixture.entries) {
      const found = read(entry, events.find((one) => one.id === entry.event_id));
      if (found.error) return setProblem(`${entry.name}: ${found.error}`);
      sent.push({ id: entry.id, ...found.send });
    }
    setBusy(true);
    setProblem('');
    try {
      await get(supabase.rpc('save_sport_result', { p_school_id: school.id, p_fixture_id: fixture.id, p_values: { team_place: form.place.trim(), note: form.note, entries: sent } }));
      await onSaved();
      setEdits(null);
      say('The results are saved.');
    } catch (error) {
      setProblem(saveProblem(error));
    }
    return setBusy(false);
  };

  const line = (entry, event) => {
    const typed = form.rows[entry.id];
    const found = mayType ? read(entry, event) : {};
    return (
      <li key={entry.id}>
        <span>
          <button type="button" className="ui-link" onClick={() => onAthlete(entry.student_id)}>{entry.name}</button>
          <span className="ui-small">{[entry.adm_no, className(entry.level_id, entry.stream)].filter(Boolean).join(', ')}</span>
          {entry.reasons.length > 0 && <span className="ui-small ui-warn">{entry.reasons.join('. ')}</span>}
        </span>
        {mayType ? (
          <span className="sp-marks" role="group" aria-label={`${entry.name}, ${event.name}`}>
            <span className="sp-figure">
              <input className="ui-input" inputMode="decimal" autoComplete="off" aria-label={`Result of ${entry.name} in ${event.name}`} placeholder={PLACEHOLDERS[event.measured]} aria-invalid={found.error ? true : undefined} disabled={busy || !!typed.outcome} value={typed.outcome ? '' : typed.value} onChange={(e) => row(entry.id, { value: e.target.value })} />
              {found.error ? <span className="ui-small ui-field-error">{found.error}</span> : event.measured === 'time' && found.mark >= 60 && <span className="ui-small">{markInWords(found.mark, 'time')}</span>}
            </span>
            <input className="ui-input" inputMode="numeric" autoComplete="off" aria-label={`Place of ${entry.name} in ${event.name}`} placeholder="Place" disabled={busy || !!typed.outcome} value={typed.outcome ? '' : typed.place} onChange={(e) => row(entry.id, { place: e.target.value })} />
            <select className="ui-input" aria-label={`Whether ${entry.name} finished ${event.name}`} disabled={busy} value={typed.outcome} onChange={(e) => row(entry.id, { outcome: e.target.value })}>
              <option value="">Finished</option>
              {OUTCOMES.map((one) => <option key={one.id} value={one.id}>{one.label}</option>)}
            </select>
          </span>
        ) : (
          <span className="sp-state">
            {[entry.value !== null && markInWords(entry.value, event.measured), entry.place && `${ordinal(entry.place)} place`, entry.outcome && outcomeInWords(entry.outcome)].filter(Boolean).join(' · ')}
          </span>
        )}
      </li>
    );
  };

  return (
    <form onSubmit={save}>
      <Section
        title={fixture.day <= dayOf() ? 'Events and results' : 'Events'}
        description={!fixture.entries.length ? 'Nobody is entered yet.' : `${count(athletes, 'athlete')} in ${count(events.length, 'event')}${mayType && events.some((one) => one.measured === 'time') ? '. Type times as 12.4 or 2:05.3' : ''}`}
        actions={fixture.may_work && !fixture.cancelled && <Button icon={UserPlus} disabled={changed} onClick={() => onEnter(null)}>{fixture.entries.length ? 'Change who takes part' : 'Enter athletes'}</Button>}
      >
        {events.map((one) => (
          <div key={one.id} className="sp-part">
            <h3>{one.name}</h3>
            <ul className="ui-lines sp-sheet" aria-label={one.name}>{fixture.entries.filter((entry) => entry.event_id === one.id).map((entry) => line(entry, one))}</ul>
          </div>
        ))}
        {!mayType && fixture.team_place && <p className="sp-final">The school finished {ordinal(fixture.team_place)}.</p>}
        {mayType && hasPlaces(fixture.stage) && <div className="sp-score"><Field label="The school finished" hint="As a team, if places were given" inputMode="numeric" value={form.place} onChange={(e) => set({ place: e.target.value })} /></div>}
        {mayType ? <Field as="textarea" label="Note" rows={2} maxLength={300} value={form.note} onChange={(e) => set({ note: e.target.value })} />
          : fixture.note && <p className="ui-small">{fixture.note}</p>}
      </Section>
      {(changed || problem) && (
        <div className="ui-savebar">
          <Button type="submit" variant="primary" busy={busy} disabled={!changed}>Save the results</Button>
          <Button disabled={busy} onClick={() => { setEdits(null); setProblem(''); }}>Undo the changes</Button>
          {problem ? <Notice tone="bad">{problem}</Notice> : <span className="ui-warn">Not saved yet</span>}
        </div>
      )}
    </form>
  );
}
