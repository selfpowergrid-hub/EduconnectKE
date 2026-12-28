import { useEffect, useState } from 'react';
import { HeartPulse } from 'lucide-react';
import { get } from '../../lib/saving';
import { className, dayOf } from '../../lib/format';
import { HEAD_RESTRICTION, KINDS, sportYear } from '../../lib/sports';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { useSendId } from '../../lib/useSendId';
import { useWindow } from '../../lib/useWindow';
import { Button, Dialog, Field, Notice, useToast, Waiting } from '../../ui';

// An athlete is not fit: since when, until when, and what they must not do. What the trouble is
// goes only to the head of sports.
//   learner  { student_id, name }, when it is opened for one. Otherwise they are chosen: any
//            learner for who works in all of Sports, their own athletes for a coach
//   mine     the squads that a coach may choose from, when no learner is given
export default function UnfitWindow({ learner, school, access, mine = [], onClose, onSaved }) {
  const say = useToast();
  const [idFor, arrived] = useSendId();
  const { form, box, set, wrong, busy, close, save } = useWindow({
    open: true, onClose, start: () => ({ who: learner || null, find: '', from: dayOf(), kind: '', until: '', must: '', note: '', sport: '' }),
  });
  const anyone = access.can('sports.edit');
  const [sports, setSports] = useState([]);
  const names = useLoad(school.id, () => get(supabase.rpc('get_sports_names', { p_school_id: school.id })), setSports);
  const [rules, setRules] = useState(null);
  useLoad(school.id, async () => (await get(supabase.rpc('get_sports_venues', { p_school_id: school.id }))).rules, setRules);
  const [seen, setAthletes] = useState([]);
  const own = useLoad(!learner && !anyone ? school.id : null, () => get(supabase.rpc('get_sports_athletes', { p_school_id: school.id, p_year: sportYear() })), setAthletes);
  const athletes = seen.filter((one) => one.squads.some((squad) => mine.includes(squad.id)));

  // For who may record it for anyone: found by name, asked a moment after the last letter.
  const [asked, setAsked] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setAsked(form.find.trim()), 250);
    return () => clearTimeout(timer);
  }, [form.find]);
  const [found, setFound] = useState([]);
  const search = useLoad(anyone && !form.who && asked.length >= 2 ? asked : null, () => get(supabase.rpc('find_sports_learners', { p_school_id: school.id, p_text: asked })), setFound);
  const isSought = form.find.trim().length >= 2 && asked === form.find.trim() && search.status === 'ready';

  const isHead = form.kind === 'head';
  const choose = (kind) => set({ kind, ...(kind === 'head' && !form.must.trim() ? { must: HEAD_RESTRICTION } : kind !== 'head' && form.must === HEAD_RESTRICTION ? { must: '' } : {}) });
  const send = () => {
    const values = { from_day: form.from, until_day: isHead ? '' : form.until, kind: form.kind, sport_id: form.sport, restriction: form.must, note: form.note };
    save({
      found: {
        ...(!form.who && { who: 'Choose the learner.' }),
        ...(!form.kind && { kind: 'Choose what kind it is.' }),
        ...(!form.from && { from: 'Choose the day.' }),
        ...(!isHead && form.until && form.until < form.from && { until: 'That is before the day it began.' }),
        ...(!form.must.trim() && { must: 'Say what they must not do.' }),
      },
      send: () => get(supabase.rpc('record_sport_unfit', { p_school_id: school.id, p_id: idFor({ who: form.who.student_id, values }), p_student_id: form.who.student_id, p_values: values })),
      done: async () => {
        arrived();
        await onSaved?.();
        say(`${form.who.name} is marked not fit.`);
        onClose();
      },
    });
  };

  return (
    <Dialog
      open className="ui-dialog-wide" title="Not fit to play" onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" icon={HeartPulse} busy={busy}>Mark not fit</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      {form.who ? (
        <div className="sp-chosen">
          <p><strong>{form.who.name}</strong>{form.who.level_id && <span className="ui-small">{className(form.who.level_id, form.who.stream)}</span>}</p>
          {!learner && <Button small variant="quiet" onClick={() => set({ who: null, find: '' })}>Choose another</Button>}
        </div>
      ) : anyone ? (
        <div className="sp-part">
          <Field label="Learner" type="search" placeholder="Type a name or an admission number" {...box('find')} error={wrong.who} />
          {search.status === 'failed' && <Notice tone="bad" action={<Button small onClick={search.reload}>Try again</Button>}>The search did not answer.</Notice>}
          {isSought && (found.length ? (
            <ul className="sp-rows" aria-label="Learners found">
              {found.map((one) => (
                <li key={one.student_id}>
                  <span>{one.name}<span className="ui-small">{[one.adm_no, className(one.level_id, one.stream)].filter(Boolean).join(', ')}</span></span>
                  <Button small aria-label={`Choose ${one.name}`} onClick={() => set({ who: one })}>Choose</Button>
                </li>
              ))}
            </ul>
          ) : <p>No learner found. Try another part of the name.</p>)}
        </div>
      ) : own.status !== 'ready' ? <Waiting label="Loading your athletes" rows={1} failed={own.status === 'failed'} onRetry={own.reload}>Your athletes did not load.</Waiting> : (
        <Field as="select" label="Athlete" value={form.who?.student_id || ''} error={wrong.who} onChange={(event) => set({ who: athletes.find((one) => one.student_id === event.target.value) || null })}>
          <option value="">Choose one of your athletes</option>
          {athletes.map((one) => <option key={one.student_id} value={one.student_id}>{one.name}, {one.adm_no}</option>)}
        </Field>
      )}
      <div className="ui-form">
        <Field type="date" label="Since" hint="The day it happened or began" max={dayOf()} {...box('from')} />
        <Field as="select" label="What kind" {...box('kind')} onChange={(event) => choose(event.target.value)}>
          <option value="">Choose</option>
          {KINDS.map((one) => <option key={one.id} value={one.id}>{one.label}</option>)}
        </Field>
        {!isHead && <Field type="date" label="Last day out" hint="Leave it empty for “until cleared”" min={form.from} {...box('until')} />}
      </div>
      {isHead && <Notice tone="warn">After a knock to the head they stay out until the head of sports records who cleared them{rules ? `, and never for less than ${rules.head_days} days` : ''}. Send them to a health worker today.</Notice>}
      <Field as="textarea" label="What they must not do" rows={2} maxLength={200} hint="Their coaches read this. Say nothing about what is wrong." {...box('must')} />
      <Field as="textarea" label="What is wrong" rows={2} maxLength={500} hint="Only the head of sports reads this." {...box('note')} />
      {names.status === 'ready' && (
        <Field as="select" label="Sport in which it happened" {...box('sport')}>
          <option value="">Not in sport, or not sure</option>
          {sports.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
        </Field>
      )}
    </Dialog>
  );
}
