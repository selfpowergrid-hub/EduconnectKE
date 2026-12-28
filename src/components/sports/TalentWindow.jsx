import { useState } from 'react';
import { get, saveProblem } from '../../lib/saving';
import { className, dayOf, longDate } from '../../lib/format';
import { ageOn, DECISIONS, fullDate, reasonInWords, squadName, STATUSES } from '../../lib/sports';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { useSendId } from '../../lib/useSendId';
import { useAsk, Badge, Button, Dialog, Field, Notice, useToast, Waiting } from '../../ui';
import Results from './Results';

const ANY = 'any'; // the row of a learner for whom no sport is named

// One learner on the talent list: why they are there, what they did, and what is decided.
//   onChanged  after a decision, a squad or a nomination
export default function TalentWindow({ id, school, access, year, onClose, onChanged }) {
  const say = useToast();
  const ask = useAsk();
  const [idFor, arrived] = useSendId();
  const [data, setData] = useState(undefined);
  const load = useLoad(`${school.id} ${id} ${year}`, () => get(supabase.rpc('get_sports_talent_learner', { p_school_id: school.id, p_student_id: id, p_year: year })), setData);
  const [sports, setSports] = useState([]);
  const names = useLoad(access.can('sports.edit') ? school.id : null, () => get(supabase.rpc('get_sports_names', { p_school_id: school.id })), setSports);
  const [note, setNote] = useState('');
  const [added, setAdded] = useState(''); // a sport that the head of sports chose to decide for
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState('');
  const mayEdit = access.can('sports.edit');
  const student = data?.student;

  const run = async (what, send, said) => {
    setBusy(what);
    setProblem('');
    try {
      await send();
      await Promise.all([load.reload(), onChanged?.()]);
      say(said);
    } catch (error) {
      setProblem(saveProblem(error));
    }
    setBusy('');
  };

  // The rows to decide in: a sport that a reason points to, and for the head of sports all of them at once.
  const slots = data?.entry?.slots || [];
  const rows = slots.map((slot) => ({ key: slot.sport_id || ANY, sportId: slot.sport_id, label: slot.sport || (slots.length > 1 ? 'Every other sport' : 'Any sport'), status: slot.status, decision: slot.decision, on: slot.decided_on, note: slot.note }));
  if (mayEdit && added && !rows.some((row) => row.key === added)) rows.push({ key: added, sportId: added, label: sports.find((one) => one.id === added)?.name || 'Sport', status: 'new' });
  const open = rows.filter((row) => row.status !== 'squad');
  if (mayEdit && open.length > 1 && !open.some((row) => row.key === ANY)) {
    const all = open.every((row) => row.status === open[0].status) ? open[0].status : 'new';
    rows.push({ key: ANY, sportId: null, label: 'All sports at once', status: all });
  }
  const others = sports.filter((one) => !rows.some((row) => row.key === one.id));

  const decide = (row, decision) => {
    const next = row.status === decision ? 'none' : decision;
    const said = next === 'none' ? 'Taken back.' : `${DECISIONS.find((one) => one.id === next).label}: saved.`;
    run(`${row.key} ${decision}`, async () => {
      await get(supabase.rpc('set_sport_decision', { p_school_id: school.id, p_student_id: id, p_sport_id: row.sportId, p_decision: next, p_note: note }));
      setNote('');
    }, said);
  };

  // The squads that they could join: of the sports in the rows, or every one when no sport is named.
  const wanted = new Set(rows.map((row) => row.sportId));
  const squads = (data?.squads || []).filter((one) => !one.is_member && (wanted.has(one.sport_id) || !slots.some((slot) => slot.sport_id)));
  const join = (squad) => run(`join ${squad.id}`, async () => {
    await get(supabase.rpc('add_sport_members', { p_school_id: school.id, p_batch_id: idFor({ squad: squad.id }), p_squad_id: squad.id, p_student_ids: [id], p_day: dayOf() }));
    arrived();
  }, `Added to ${squadName(squad)}.`);

  const takeBack = async (nomination) => {
    if (!await ask({ title: 'Take back this nomination?', body: `“${nomination.said}” is taken off the talent list.`, action: 'Take it back', danger: true })) return;
    run(`back ${nomination.id}`, () => get(supabase.rpc('withdraw_sport_nomination', { p_school_id: school.id, p_id: nomination.id })), 'Taken back.');
  };

  return (
    <Dialog open className="ui-dialog-wide" title={student?.name || 'Learner'} onClose={onClose} footer={<Button onClick={onClose}>Close</Button>}>
      {!student ? (load.status === 'ready' ? <p>This learner is not on the list of your sports.</p> : <Waiting label="Loading the learner" rows={6} failed={load.status === 'failed'} onRetry={load.reload}>This learner did not load.</Waiting>) : (
        <>
          {load.status === 'failed' && <Notice tone="bad" action={<Button small onClick={load.reload}>Try again</Button>}>This may be out of date. Check your internet connection.</Notice>}
          <dl className="sp-facts">
            <dt>Adm. no.</dt><dd>{student.adm_no}</dd>
            <dt>Class</dt><dd>{className(student.level_id, student.stream)}</dd>
            <dt>Born</dt><dd>{student.date_of_birth ? `${fullDate(student.date_of_birth)}, ${ageOn(student.date_of_birth)} years` : 'Not recorded, so not compared by age'}</dd>
          </dl>
          {problem && <Notice tone="bad">{problem}</Notice>}
          <div className="sp-part">
            <h3>Why on the list</h3>
            {data.entry?.reasons.length ? <ul className="sp-why">{data.entry.reasons.map((reason, i) => <li key={i}>{reasonInWords(reason)}</li>)}</ul>
              : <p>{data.entry ? 'Nothing new this year. It was decided before.' : 'Not on the talent list this year.'}</p>}
          </div>
          {rows.length > 0 && (
            <div className="sp-part">
              <h3>Decide</h3>
              <ul className="sp-rows sp-decide" aria-label="Sports">
                {rows.map((row) => (
                  <li key={row.key}>
                    <span>
                      {row.label}
                      <span className="ui-small">
                        {row.status === 'squad' ? STATUSES.squad : row.decision && row.decision !== 'none' ? `${row.status === 'new' ? 'Was: ' : ''}${DECISIONS.find((one) => one.id === row.decision)?.label || ''}, ${longDate(row.on)}${row.note ? `. ${row.note}` : ''}` : ''}
                      </span>
                    </span>
                    {row.status === 'squad' ? <Badge tone="good">{STATUSES.squad}</Badge> : (
                      <span className="sp-yesno" role="group" aria-label={`Decision for ${row.label}`}>
                        {DECISIONS.map((one) => (
                          <button key={one.id} type="button" className="sp-chip" aria-pressed={row.status === one.id} disabled={!!busy} onClick={() => decide(row, one.id)}>{one.label}</button>
                        ))}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
              <div className="ui-form">
                <Field label="Note to go with a decision" placeholder="Such as: come on Monday" maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} />
                {mayEdit && names.status === 'ready' && others.length > 0 && (
                  <Field as="select" label="Decide for another sport" value="" onChange={(event) => setAdded(event.target.value)}>
                    <option value="">Choose</option>
                    {others.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
                  </Field>
                )}
              </div>
              <p className="ui-small">Press a decision again to take it back. “Watch” brings the learner back when they are tested again.</p>
            </div>
          )}
          {squads.length > 0 && (
            <div className="sp-part">
              <h3>Add to a squad</h3>
              <div className="ui-actions">
                {squads.map((one) => <Button key={one.id} small busy={busy === `join ${one.id}`} disabled={!!busy} onClick={() => join(one)}>{squadName(one)}</Button>)}
              </div>
              <p className="ui-small">Before they play, a parent signs the consent form.</p>
            </div>
          )}
          <div className="sp-part">
            <h3>Results</h3>
            <Results form={data.form} />
          </div>
          {data.nominations.length > 0 && (
            <div className="sp-part">
              <h3>Named by</h3>
              <ul className="sp-rows">
                {data.nominations.map((one) => (
                  <li key={one.id}>
                    <span>“{one.said}”<span className="ui-small">{[one.by || 'The school', one.sport, longDate(one.on)].filter(Boolean).join(', ')}</span></span>
                    {(one.mine || mayEdit) && <Button small variant="quiet" disabled={!!busy} onClick={() => takeBack(one)}>Take back</Button>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </Dialog>
  );
}
