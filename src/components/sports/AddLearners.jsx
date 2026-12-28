import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { byClass } from '../../lib/schoolLevels';
import { get } from '../../lib/saving';
import { className, count, dayOf, inWords } from '../../lib/format';
import { fullDate, squadName, tooOld } from '../../lib/sports';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { useSendId } from '../../lib/useSendId';
import { useWindow } from '../../lib/useWindow';
import { Badge, Button, Dialog, Field, Notice, useToast, Waiting } from '../../ui';

const AT_ONCE = 60; // more than this is not looked through: they are found by name

// The window to put learners in a squad: found by name or class, ticked, and added in one go.
export default function AddLearners({ open, squad, school, onClose, onAdded }) {
  const say = useToast();
  const [idFor, arrived] = useSendId();
  const { form, box, set, wrong, busy, close, save } = useWindow({ open, onClose, start: () => ({ find: '', klass: '', day: dayOf(), picked: [], everyAge: !squad.born_from }) });
  const [all, setAll] = useState([]);
  const load = useLoad(open ? squad.id : null, () => get(supabase.rpc('get_sports_candidates', { p_school_id: school.id, p_squad_id: squad.id })), setAll);
  const free = all.filter((one) => !one.is_member);
  const classes = [...new Map(free.filter((one) => one.level_id).map((one) => [`${one.level_id} ${one.stream_id || ''}`, one])).entries()].sort((a, b) => byClass(a[1], b[1]));
  const words = form.find.toLowerCase().split(/\s+/).filter(Boolean);
  const found = free.filter((one) => (!form.klass || `${one.level_id} ${one.stream_id || ''}` === form.klass)
    && (form.everyAge || !tooOld(one, squad.born_from))
    && words.every((word) => `${one.name} ${one.adm_no}`.toLowerCase().includes(word)));
  const shown = found.slice(0, AT_ONCE);
  const picked = new Set(form.picked);
  const names = free.filter((one) => picked.has(one.id)).map((one) => one.name);
  const flip = (id) => set({ picked: picked.has(id) ? form.picked.filter((one) => one !== id) : [...form.picked, id] });
  const hidden = squad.born_from && !form.everyAge ? free.filter((one) => (!form.klass || `${one.level_id} ${one.stream_id || ''}` === form.klass) && tooOld(one, squad.born_from)).length : 0;

  const send = () => {
    const ids = [...form.picked].sort();
    save({
      found: { ...(!ids.length && { picked: 'Tick at least one learner.' }), ...(!form.day && { day: 'Choose the day.' }), ...(form.day > dayOf() && { day: 'That day has not come yet.' }) },
      send: () => get(supabase.rpc('add_sport_members', { p_school_id: school.id, p_batch_id: idFor({ ids, day: form.day }), p_squad_id: squad.id, p_student_ids: ids, p_day: form.day })),
      done: async ({ answer }) => {
        arrived();
        await onAdded();
        say(answer.added === ids.length ? `${answer.added === 1 ? inWords(names) : count(answer.added, 'learner')} added to ${squadName(squad)}.` : `${count(answer.added, 'learner')} added. The others were in the squad already.`);
        onClose();
      },
    });
  };

  return (
    <Dialog
      open={open} className="ui-dialog-wide" title={`Add learners to ${squadName(squad)}`} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" icon={UserPlus} busy={busy}>{form.picked.length ? `Add ${count(form.picked.length, 'learner')}` : 'Add'}</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      {load.status !== 'ready' ? <Waiting label="Loading the learners" rows={6} failed={load.status === 'failed'} onRetry={load.reload}>The learners did not load.</Waiting> : (
        <>
          <div className="ui-form">
            <Field label="Find" type="search" placeholder="Name or admission number" {...box('find')} />
            <Field as="select" label="Class" {...box('klass')}>
              <option value="">All classes</option>
              {classes.map(([key, one]) => <option key={key} value={key}>{className(one.level_id, one.stream)}</option>)}
            </Field>
          </div>
          {squad.born_from && <label className="sp-tick"><input type="checkbox" checked={form.everyAge} onChange={(event) => set({ everyAge: event.target.checked })} />Show also those born before {fullDate(squad.born_from)}, who may train but not play</label>}
          {wrong.picked && <Notice tone="bad">{wrong.picked}</Notice>}
          {!found.length ? <p>{free.length ? `Nobody matches.${hidden ? ` ${count(hidden, 'learner is', 'learners are')} too old for this squad.` : ''}` : 'Every learner whom this squad takes is in it already.'}</p> : (
            <ul className="sp-pick" aria-label="Learners">
              {shown.map((one) => {
                const note = tooOld(one, squad.born_from);
                return (
                  <li key={one.id}>
                    <label className="sp-tick"><input type="checkbox" checked={picked.has(one.id)} onChange={() => flip(one.id)} /><span><strong>{one.name}</strong><span className="ui-small">{[one.adm_no, className(one.level_id, one.stream)].filter(Boolean).join(', ')}</span>{note && <Badge tone="warn">{note}</Badge>}</span></label>
                  </li>
                );
              })}
            </ul>
          )}
          {found.length > AT_ONCE && <p className="ui-small">The first {AT_ONCE} of {found.length} are shown. Type a name or choose a class to see the others.</p>}
          <Field type="date" label="In the squad since" max={dayOf()} {...box('day')} />
        </>
      )}
    </Dialog>
  );
}
