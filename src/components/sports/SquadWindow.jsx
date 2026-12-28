import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { get } from '../../lib/saving';
import { GENDERS, squadName } from '../../lib/sports';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { useWindow } from '../../lib/useWindow';
import { Button, Choice, Dialog, Field, IconButton, Notice, useToast, Waiting } from '../../ui';

// The window to make a squad, or to change one. Who sets up Sports also chooses the coaches.
//   squad    the one to change, as the database gives it, or null for a new one
//   sports   the sports of the school
export default function SquadWindow({ open, squad, sports, school, access, onClose, onSaved }) {
  const say = useToast();
  const maySetUp = access.can('sports.setup');
  const [id] = useState(() => squad?.id || crypto.randomUUID()); // saving twice then makes one
  const active = sports.filter((one) => one.is_active || one.id === squad?.sport_id);
  const { form, box, set, wrong, busy, close, save } = useWindow({
    open, onClose,
    start: () => ({
      sport_id: squad?.sport_id || (active.length === 1 ? active[0].id : ''), name: squad?.name || '', gender: squad?.gender || '', born_from: squad?.born_from || '',
      is_stopped: squad ? !squad.is_active : false, coaches: (squad?.coaches || []).map((one) => one.staff_id),
    }),
  });
  const [staff, setStaff] = useState([]);
  const load = useLoad(open && maySetUp ? school.id : null, () => get(supabase.rpc('get_sports_staff', { p_school_id: school.id })), setStaff);
  const byId = new Map(staff.map((one) => [one.id, one]));
  const coachAt = (i, value) => set({ coaches: form.coaches.map((one, j) => (j === i ? value : one)) });
  // The first coach is the main one.
  const chosen = [...new Set(form.coaches.filter(Boolean))];
  const locked = chosen.filter((one) => byId.has(one) && !byId.get(one).can_open).map((one) => byId.get(one).name);
  const coachesChanged = JSON.stringify(chosen) !== JSON.stringify((squad?.coaches || []).map((one) => one.staff_id));

  const send = async () => {
    const name = form.name.trim();
    await save({
      found: {
        ...(!form.sport_id && { sport_id: 'Choose the sport.' }),
        ...(!name && { name: 'Type a name for the squad, such as Under 17 or First team.' }),
        ...(!form.gender && { gender: 'Choose who it is for.' }),
      },
      send: async () => {
        await get(supabase.rpc('save_sport_squad', { p_school_id: school.id, p_id: id, p_values: { sport_id: form.sport_id, name, gender: form.gender, born_from: form.born_from, is_active: !form.is_stopped } }));
        if (maySetUp && (coachesChanged || !squad)) await get(supabase.rpc('set_sport_coaches', { p_school_id: school.id, p_squad_id: id, p_coaches: chosen.map((one, i) => ({ staff_id: one, is_main: i === 0 })) }));
      },
      done: async () => {
        await onSaved(id);
        say(squad ? 'Saved.' : `The squad “${name}” is made. Now add the learners.`);
        onClose();
      },
    });
  };

  return (
    <Dialog
      open={open} title={squad ? `Change ${squadName(squad)}` : 'Add a squad'} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>Save</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <div className="ui-form">
        <Field as="select" label="Sport" {...box('sport_id')}>
          <option value="">Choose</option>
          {active.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
        </Field>
        <Field label="Name of the squad" placeholder="Such as Under 17" {...box('name')} />
      </div>
      <fieldset className="sp-chips">
        <legend>Who it is for</legend>
        {Object.entries(GENDERS).map(([key, label]) => <label key={key} className="sp-chip"><input type="radio" name="gender" checked={form.gender === key} onChange={() => set({ gender: key })} aria-invalid={wrong.gender ? true : undefined} />{label}</label>)}
      </fieldset>
      {wrong.gender && <p className="ui-field-error">{wrong.gender}</p>}
      <Field type="date" label="Born on or after" hint="The age rule of its competitions. Leave it empty when age does not matter." {...box('born_from')} />
      {maySetUp && (
        <div className="sp-part">
          <h3>Coaches</h3>
          <p className="ui-small">A coach sees and changes their own squads only. The first one is the main coach.</p>
          {load.status !== 'ready' ? <Waiting label="Loading the staff" rows={2} failed={load.status === 'failed'} onRetry={load.reload} /> : (
            <>
              {form.coaches.map((value, i) => (
                <div key={i} className="sp-coach">
                  <Field as="select" label={i ? `Coach ${i + 1}` : 'Main coach'} value={value} onChange={(event) => coachAt(i, event.target.value)}>
                    <option value="">Choose from the staff</option>
                    {staff.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
                  </Field>
                  <IconButton icon={X} label={`Take ${byId.get(value)?.name || 'this coach'} off`} onClick={() => set({ coaches: form.coaches.filter((_, j) => j !== i) })} />
                </div>
              ))}
              {form.coaches.length < 10 && <Button small icon={Plus} onClick={() => set({ coaches: [...form.coaches, ''] })}>{form.coaches.length ? 'Add another coach' : 'Add a coach'}</Button>}
              {!staff.length && <Notice>There is nobody on the staff list yet. Add them in People, Staff.</Notice>}
              {locked.length > 0 && <Notice>{locked.join(' and ')} cannot see their squads yet. To let them, give them the role “Coach” in Settings, Roles and access.</Notice>}
            </>
          )}
        </div>
      )}
      {squad && <Choice type="checkbox" label="This squad no longer plays" note="Its members and what they did stay. It is left out of the lists." checked={form.is_stopped} onChange={(event) => set({ is_stopped: event.target.checked })} />}
    </Dialog>
  );
}
