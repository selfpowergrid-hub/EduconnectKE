import { get } from '../../lib/saving';
import { dayOf, TERMS, termNow } from '../../lib/format';
import { FIXTURE_LENGTHS, lengthInWords, squadName, STAGES } from '../../lib/sports';
import { supabase } from '../../lib/supabase';
import { useSendId } from '../../lib/useSendId';
import { useWindow } from '../../lib/useWindow';
import { Button, Dialog, Field, Notice, useToast } from '../../ui';

const termOf = (day) => String(day ? TERMS.indexOf(termNow(new Date(`${day}T12:00`))) + 1 : 1);

// The window for a new fixture, or to change one.
//   fixture      the one to change, or null
//   squads       those the person works on. wholeSports: they may also make one for a whole sport
//   sports       all of the school, with how each is played. venues: all, with is_active
export default function FixtureWindow({ fixture, squads, sports, venues, wholeSports, school, onClose, onSaved }) {
  const say = useToast();
  const [idFor, arrived] = useSendId();
  const picked = !!fixture?.picked;
  const { form, box, set, wrong, busy, close, save } = useWindow({
    open: true, onClose,
    start: () => (fixture ? {
      whose: fixture.squad_id ? `squad:${fixture.squad_id}` : `sport:${fixture.sport_id}`, stage: fixture.stage, name: fixture.name || '', opponent: fixture.opponent || '',
      day: fixture.day, starts: fixture.starts || '', minutes: String(fixture.minutes || 90), where: fixture.is_away ? 'away' : 'school',
      venue: fixture.venue_id || '', location: fixture.location || '', born: fixture.born_from || '', bornSet: true, term: String(fixture.term), termSet: true, note: fixture.note || '',
    } : {
      whose: squads.length === 1 && !wholeSports ? `squad:${squads[0].id}` : '', stage: 'friendly', name: '', opponent: '', day: '', starts: '', minutes: '90', where: 'school',
      venue: '', location: '', born: squads.length === 1 && !wholeSports ? squads[0].born_from || '' : '', bornSet: false, term: termOf(dayOf()), termSet: false, note: '',
    }),
  });
  const [kind, ref] = form.whose.split(':');
  const squad = kind === 'squad' ? squads.find((one) => one.id === ref) : null;
  const sport = sports.find((one) => one.id === (squad ? squad.sport_id : kind === 'sport' ? ref : null));
  const meet = (fixture?.picked ? fixture.results_by : sport?.results_by) === 'events';
  // The one that was chosen stays listed, whether or not it is offered for a new one.
  const listed = squads.some((one) => one.id === fixture?.squad_id) || !fixture?.squad_id ? squads : [...squads, { id: fixture.squad_id, sport_id: fixture.sport_id, label: fixture.squad }];
  const grounds = venues.filter((one) => one.is_active || one.id === fixture?.venue_id);

  const choose = (event) => {
    const value = event.target.value;
    const next = squads.find((one) => `squad:${one.id}` === value);
    const nextSport = sports.find((one) => one.id === (next?.sport_id || value.split(':')[1]));
    set({ whose: value, ...(!form.bornSet && { born: next?.born_from || '' }), ...(!fixture && { minutes: nextSport?.results_by === 'events' ? '480' : '90' }) });
  };
  const send = () => {
    const away = form.where === 'away';
    const values = {
      squad_id: kind === 'squad' ? ref : '', sport_id: kind === 'sport' ? ref : '', stage: form.stage, name: form.name, opponent: meet ? '' : form.opponent, day: form.day,
      starts: form.starts, minutes: form.starts ? form.minutes : '', is_away: away, venue_id: away ? '' : form.venue, location: away ? form.location : '',
      born_from: form.born, term: form.term, note: form.note,
    };
    const id = fixture?.id || idFor(values);
    save({
      found: {
        ...(!form.whose && { whose: 'Choose the squad.' }),
        ...(!form.day && { day: 'Choose the day.' }),
        ...(!away && form.venue && !form.starts && { starts: 'Give the time, so that the venue can be booked.' }),
      },
      send: () => get(supabase.rpc('save_sport_fixture', { p_school_id: school.id, p_id: id, p_values: values })),
      done: async () => {
        arrived();
        await onSaved?.(id);
        say(fixture ? 'Saved.' : 'The fixture is added. Pick the team when you know it.');
        onClose();
      },
    });
  };

  return (
    <Dialog
      open className="ui-dialog-wide" title={fixture ? 'Change the fixture' : 'New fixture'} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>{fixture ? 'Save' : 'Add'}</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <div className="ui-form">
        <Field as="select" label="Squad" hint={picked ? 'Stays while a team is picked' : undefined} disabled={picked} {...box('whose')} onChange={choose}>
          <option value="">Choose the squad</option>
          {listed.map((one) => <option key={one.id} value={`squad:${one.id}`}>{one.label || squadName(one)}</option>)}
          {wholeSports && sports.filter((one) => one.is_active || one.id === fixture?.sport_id).map((one) => <option key={one.id} value={`sport:${one.id}`}>All of {one.name}</option>)}
        </Field>
        <Field as="select" label="Kind" {...box('stage')}>
          {STAGES.map((one) => <option key={one.id} value={one.id}>{one.label}</option>)}
        </Field>
        {!meet && <Field label="Against" placeholder="Such as Moi Girls" maxLength={80} {...box('opponent')} />}
        <Field label="Name of the competition" hint="Only if it has one" maxLength={80} {...box('name')} />
      </div>
      <div className="ui-form">
        <Field type="date" label="Day" {...box('day')} onChange={(event) => set({ day: event.target.value, ...(!form.termSet && { term: termOf(event.target.value) }) })} />
        <Field type="time" label="Starts" {...box('starts')} />
        <Field as="select" label="Takes" {...box('minutes')} disabled={!form.starts}>
          {[...new Set([...FIXTURE_LENGTHS, Number(form.minutes)])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{lengthInWords(n)}</option>)}
        </Field>
        <Field as="select" label="Term" {...box('term')} onChange={(event) => set({ term: event.target.value, termSet: true })}>
          {TERMS.map((term, i) => <option key={term} value={i + 1}>{term}</option>)}
        </Field>
      </div>
      <fieldset className="sp-chips">
        <legend>Where</legend>
        <label className="sp-chip"><input type="radio" name="where" checked={form.where === 'school'} onChange={() => set({ where: 'school' })} />At school</label>
        <label className="sp-chip"><input type="radio" name="where" checked={form.where === 'away'} onChange={() => set({ where: 'away' })} />Away</label>
      </fieldset>
      <div className="ui-form">
        {form.where === 'away'
          ? <Field label="Place" placeholder="Such as Kapsoya grounds" hint="Athletes without consent to travel cannot go" maxLength={80} {...box('location')} />
          : <Field as="select" label="Venue" hint="The fixture books all of it" {...box('venue')}>
              <option value="">Not said</option>
              {grounds.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
            </Field>}
        <Field type="date" label="Born on or after" hint="The age rule of this competition" {...box('born')} onChange={(event) => set({ born: event.target.value, bornSet: true })} />
        <Field as="textarea" label="Note" rows={2} maxLength={300} {...box('note')} />
      </div>
    </Dialog>
  );
}
