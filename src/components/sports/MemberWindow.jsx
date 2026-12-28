import { get } from '../../lib/saving';
import { squadName } from '../../lib/sports';
import { dayOf, longDate } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import { useWindow } from '../../lib/useWindow';
import { Button, Dialog, Field, Notice, useAsk, useToast } from '../../ui';

// One member of a squad: their position, and taking them out of it.
export default function MemberWindow({ open, member, squad, school, onClose, onSaved }) {
  const say = useToast();
  const ask = useAsk();
  const { form, box, wrong, busy, close, save } = useWindow({ open, onClose, start: () => ({ position: member.position || '', day: dayOf() }) });

  const send = () => save({
    send: () => get(supabase.rpc('set_sport_position', { p_school_id: school.id, p_member_id: member.member_id, p_position: form.position })),
    done: async () => { await onSaved(); say('Saved.'); onClose(); },
  });
  const takeOut = async () => {
    if (!form.day) return save({ found: { day: 'Choose the day.' } });
    if (!(await ask({ title: `Take ${member.name} out of ${squadName(squad)}?`, action: 'Take out', danger: true, body: 'What they did in the squad stays. They can be added again.' }))) return null;
    return save({
      send: () => get(supabase.rpc('remove_sport_members', { p_school_id: school.id, p_squad_id: squad.id, p_member_ids: [member.member_id], p_day: form.day })),
      done: async () => { await onSaved(); say(`${member.name} is out of the squad.`); onClose(); },
    });
  };

  return (
    <Dialog
      open={open} title={member.name} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>Save</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <Field label="Position or event" placeholder="Such as Goalkeeper, or 100 m and 200 m" maxLength={80} {...box('position')} />
      <div className="sp-part">
        <h3>Take out of the squad</h3>
        <p className="ui-small">In the squad since {longDate(member.joined_on)}.</p>
        <div className="ui-filters">
          <Field type="date" label="Last day in it" min={member.joined_on} max={dayOf()} {...box('day')} />
          <Button variant="danger" disabled={busy} onClick={takeOut}>Take out of the squad</Button>
        </div>
      </div>
    </Dialog>
  );
}
