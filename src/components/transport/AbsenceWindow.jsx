import { useState } from 'react';
import { dayAfter, dayOf, longDate } from '../../lib/format';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { classOf, takesBus } from '../../lib/transport';
import { useLoad } from '../../lib/useLoad';
import { useWindow } from '../../lib/useWindow';
import { Button, Choice, Dialog, Field, Notice, useToast, Waiting } from '../../ui';

const AT_ONCE = 8;
const TIMES = { both: 'All day', morning: 'Morning only', afternoon: 'Afternoon only' };

// The window to say that a learner does not take the bus, on one day or on several.
//   day  the day it starts with
export default function AbsenceWindow({ school, day, onClose, onSaved }) {
  const say = useToast();
  const { form, box, set, wrong, busy, close, save } = useWindow({ open: true, onClose, start: () => ({ find: '', learner: null, from: day, to: day, when: 'both', reason: '' }) });
  const [riders, setRiders] = useState(null);
  const load = useLoad(school.id, async () => (await get(supabase.rpc('get_transport_ways', { p_school_id: school.id }))).filter((one) => takesBus(one) && one.bus_id), setRiders);
  const words = form.find.toLowerCase().split(/\s+/).filter(Boolean);
  const found = words.length ? (riders || []).filter((one) => words.every((word) => `${one.name} ${one.adm_no}`.toLowerCase().includes(word))) : [];
  const learner = form.learner;
  const send = () => save({
    found: { ...(!learner && { find: 'Type a name, and choose the learner.' }), ...(!form.from && { from: 'Choose the day.' }), ...((!form.to || form.to < form.from) && { to: 'The last day comes later than the first.' }) },
    send: () => get(supabase.rpc('save_transport_absence', { p_school_id: school.id, p_student_id: learner.id, p_from: form.from, p_to: form.to, p_morning: form.when !== 'afternoon', p_afternoon: form.when !== 'morning', p_reason: form.reason })),
    done: async ({ answer }) => {
      await onSaved();
      say(answer === 1 ? `${learner.name} is not expected on ${longDate(form.from)}.` : `${learner.name} is not expected on ${answer} school days.`);
      onClose();
    },
  });
  return (
    <Dialog open title="Report an absence" onClose={close} onSubmit={send} footer={<><Button type="submit" variant="primary" busy={busy} disabled={!riders}>Save</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}>
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      {!riders ? <Waiting label="Loading the learners" rows={3} failed={load.status === 'failed'} onRetry={load.reload}>The learners did not load.</Waiting> : (
        <>
          {learner ? (
            <div className="tr-chosen"><p><strong>{learner.name}</strong><span className="ui-small">{[learner.adm_no, classOf(learner)].filter(Boolean).join(', ')}</span></p><Button small onClick={() => set({ learner: null })}>Someone else</Button></div>
          ) : (
            <>
              <Field label="Who" type="search" placeholder="Name or number" {...box('find')} />
              {words.length > 0 && !found.length && <p>Nobody with a seat on a bus matches.</p>}
              {found.length > 0 && (
                <div role="group" aria-label="Learners" className="tr-found">
                  {found.slice(0, AT_ONCE).map((one) => <Choice key={one.id} type="radio" name="learner" label={one.name} note={[one.adm_no, classOf(one)].filter(Boolean).join(', ')} checked={false} onChange={() => set({ learner: one })} />)}
                </div>
              )}
              {found.length > AT_ONCE && <p className="ui-small">{found.length - AT_ONCE} more match. Type more of the name.</p>}
            </>
          )}
          <div className="ui-form">
            <Field label="From" type="date" min={dayOf()} {...box('from')} onChange={(event) => set({ from: event.target.value, ...(form.to < event.target.value && { to: event.target.value }) })} />
            <Field label="Until" type="date" min={form.from} max={form.from ? dayAfter(form.from, 31) : undefined} {...box('to')} />
            <Field as="select" label="When" {...box('when')}>{Object.entries(TIMES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</Field>
          </div>
          <Field label="Why, if you know" maxLength={200} placeholder="Such as: ill" {...box('reason')} />
        </>
      )}
    </Dialog>
  );
}
