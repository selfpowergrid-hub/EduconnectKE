import { useState } from 'react';
import { Users } from 'lucide-react';
import { get, saveProblem } from '../../lib/saving';
import { className, count, dayOf } from '../../lib/format';
import { hasPlaces, matchInWords, ordinal } from '../../lib/sports';
import { supabase } from '../../lib/supabase';
import { useUnsaved } from '../../lib/useUnsaved';
import { Badge, Button, Field, Notice, Section, useToast } from '../../ui';

const startOf = (fixture) => ({
  our: fixture.our_score ?? '', their: fixture.their_score ?? '', place: fixture.team_place ?? '', note: fixture.note || '',
  rows: Object.fromEntries(fixture.entries.map((one) => [one.id, { played: one.played ?? !one.is_reserve, scored: one.scored ?? '' }])),
});
const whole = (text) => String(text).trim() === '' || /^\d{1,6}$/.test(String(text).trim());

// The team of a match, and once it has been played, the score, who played and who scored.
export default function MatchSheet({ fixture, school, onPick, onSaved, onAthlete }) {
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
  const starters = fixture.entries.filter((one) => !one.is_reserve);
  const reserves = fixture.entries.length - starters.length;

  const save = async (event) => {
    event.preventDefault();
    if (![form.our, form.their, form.place].every(whole) || Object.values(form.rows).some((one) => !whole(one.scored))) return setProblem('A score and a place are whole numbers.');
    if ((String(form.our).trim() === '') !== (String(form.their).trim() === '')) return setProblem('Type the score of both sides.');
    setBusy(true);
    setProblem('');
    try {
      await get(supabase.rpc('save_sport_result', {
        p_school_id: school.id, p_fixture_id: fixture.id,
        p_values: {
          our_score: String(form.our).trim(), their_score: String(form.their).trim(), team_place: String(form.place).trim(), note: form.note,
          entries: fixture.entries.map((one) => ({ id: one.id, played: form.rows[one.id]?.played ?? false, scored: String(form.rows[one.id]?.scored ?? '').trim() })),
        },
      }));
      await onSaved();
      setEdits(null);
      say('The result is saved.');
    } catch (error) {
      setProblem(saveProblem(error));
    }
    return setBusy(false);
  };
  const box = (key) => ({ inputMode: 'numeric', autoComplete: 'off', value: form[key], onChange: (event) => set({ [key]: event.target.value }) });

  return (
    <form onSubmit={save}>
      <Section
        title={fixture.day <= dayOf() ? 'Team and result' : 'Team'}
        description={fixture.entries.length ? `${count(starters.length, 'player')}${reserves ? `, ${count(reserves, 'reserve')}` : ''}` : 'Not picked yet.'}
        actions={fixture.may_work && !fixture.cancelled && <Button icon={Users} disabled={changed} onClick={onPick}>{fixture.entries.length ? 'Change the team' : 'Pick the team'}</Button>}
      >
        {mayType ? (
          <div className="sp-score">
            <Field label="Our score" {...box('our')} />
            <Field label="Their score" {...box('their')} />
            {hasPlaces(fixture.stage) && <Field label="We finished" hint="Such as 2, for second" {...box('place')} />}
          </div>
        ) : (matchInWords(fixture) || fixture.team_place) && (
          <p className="sp-final">{[matchInWords(fixture), fixture.team_place && `${ordinal(fixture.team_place)} place`].filter(Boolean).join(' · ')}</p>
        )}
        {fixture.entries.length > 0 && (
          <ul className="ui-lines sp-sheet" aria-label="Team">
            {fixture.entries.map((one) => (
              <li key={one.id}>
                <span>
                  <button type="button" className="ui-link" onClick={() => onAthlete(one.student_id)}>{one.name}</button> {one.is_reserve && <Badge>Reserve</Badge>}
                  <span className="ui-small">{[one.position, one.adm_no, className(one.level_id, one.stream)].filter(Boolean).join(', ')}</span>
                  {one.reasons.length > 0 && <span className="ui-small ui-warn">{one.reasons.join('. ')}</span>}
                </span>
                {mayType ? (
                  <span className="sp-marks" role="group" aria-label={one.name}>
                    <label className="sp-tick"><input type="checkbox" checked={form.rows[one.id]?.played ?? false} disabled={busy} onChange={(event) => row(one.id, { played: event.target.checked })} />Played</label>
                    <input className="ui-input" inputMode="numeric" autoComplete="off" aria-label={`What ${one.name} scored`} placeholder="Scored" disabled={busy || !form.rows[one.id]?.played} value={form.rows[one.id]?.played ? form.rows[one.id]?.scored ?? '' : ''} onChange={(event) => row(one.id, { scored: event.target.value })} />
                  </span>
                ) : (one.scored > 0 || one.played === false) && <span className="sp-state">{one.scored > 0 ? `Scored ${one.scored}` : <span className="ui-small">Did not play</span>}</span>}
              </li>
            ))}
          </ul>
        )}
        {mayType ? <Field as="textarea" label="Note" rows={2} maxLength={300} value={form.note} onChange={(event) => set({ note: event.target.value })} />
          : fixture.note && <p className="ui-small">{fixture.note}</p>}
      </Section>
      {(changed || problem) && (
        <div className="ui-savebar">
          <Button type="submit" variant="primary" busy={busy} disabled={!changed}>Save the result</Button>
          <Button disabled={busy} onClick={() => { setEdits(null); setProblem(''); }}>Undo the changes</Button>
          {problem ? <Notice tone="bad">{problem}</Notice> : <span className="ui-warn">Not saved yet</span>}
        </div>
      )}
    </form>
  );
}
