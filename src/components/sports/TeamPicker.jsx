import { get } from '../../lib/saving';
import { className, count, dayOf } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import { useWindow } from '../../lib/useWindow';
import { Button, Dialog, Notice, useToast } from '../../ui';

// The window to pick the team of a match: who plays, who is a reserve, and where. Who may not be
// picked is shown with the reason and cannot be ticked, unless the match has passed.
export default function TeamPicker({ fixture, school, onClose, onSaved }) {
  const say = useToast();
  const past = fixture.day < dayOf();
  const { form, set, wrong, busy, close, save } = useWindow({
    open: true, onClose,
    start: () => ({ team: Object.fromEntries(fixture.entries.map((one) => [one.student_id, { is_reserve: one.is_reserve, position: one.position || '' }])) }),
  });
  // Those who can be picked, and those on the team who are no longer among them.
  const people = [
    ...fixture.candidates,
    ...fixture.entries.filter((one) => !fixture.candidates.some((c) => c.student_id === one.student_id)),
  ].sort((a, b) => a.name.localeCompare(b.name));
  const team = form.team;
  const chosen = Object.keys(team);
  const reserves = chosen.filter((id) => team[id].is_reserve).length;
  const change = (id, values) => set({ team: { ...team, [id]: { ...team[id], ...values } } });
  const flip = (person) => {
    const { [person.student_id]: was, ...rest } = team;
    set({ team: was ? rest : { ...team, [person.student_id]: { is_reserve: false, position: person.position || '' } } });
  };
  const send = () => save({
    send: () => get(supabase.rpc('save_sport_team', { p_school_id: school.id, p_fixture_id: fixture.id, p_picks: chosen.map((student_id) => ({ student_id, ...team[student_id] })) })),
    done: async () => { await onSaved(); say('The team is saved.'); onClose(); },
  });

  return (
    <Dialog
      open className="ui-dialog-wide" title={`Team for ${fixture.title}`} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>Save the team</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <p role="status"><strong>{count(chosen.length - reserves, 'player')}</strong>{reserves > 0 && `, ${count(reserves, 'reserve')}`}</p>
      {past && <Notice>This match has passed: tick who played. The page says who should not have.</Notice>}
      {!people.length ? <p>Nobody is in this squad yet.</p> : (
        <ul className="sp-pick" aria-label="Players">
          {people.map((one) => {
            const isIn = !!team[one.student_id];
            const barred = !past && one.reasons?.length > 0;
            return (
              <li key={one.student_id}>
                <label className="sp-tick">
                  <input type="checkbox" checked={isIn} disabled={busy || (barred && !isIn)} onChange={() => flip(one)} />
                  <span><strong>{one.name}</strong><span className="ui-small">{[one.adm_no, className(one.level_id, one.stream), !fixture.squad_id && one.squads?.join(', ')].filter(Boolean).join(', ')}</span>{one.reasons?.length > 0 && <span className="ui-warn ui-small">{one.reasons.join('. ')}</span>}</span>
                </label>
                {isIn && (
                  <div className="sp-pick-more">
                    <label className="sp-tick"><input type="checkbox" aria-label={`${one.name} is a reserve`} checked={team[one.student_id].is_reserve} onChange={(event) => change(one.student_id, { is_reserve: event.target.checked })} />Reserve</label>
                    <input className="ui-input" aria-label={`Position of ${one.name}`} placeholder="Position" maxLength={40} value={team[one.student_id].position} onChange={(event) => change(one.student_id, { position: event.target.value })} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Dialog>
  );
}
