import { useState } from 'react';
import { CalendarOff, ClipboardList, HeartPulse, Medal, Star, Trophy, Users } from 'lucide-react';
import '../../components/sports/sports.css';
import { count } from '../../lib/format';
import { get } from '../../lib/saving';
import { squadName, sportYear, timeRange } from '../../lib/sports';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { PageLink } from '../../shell/Menus';
import { Badge, EmptyState, Notice, Section, StatTile, Table, Waiting } from '../../ui';

// Sports, Overview: today's training, the squads, who is in them, and what still has to be done. A
// coach sees their own squads; the figures are of those.
export default function Sports({ school, access }) {
  const year = sportYear();
  const [figures, setFigures] = useState(null);
  const load = useLoad(`${school.id} ${year}`, async () => {
    const [overview, toLook, today] = await Promise.all([
      get(supabase.rpc('get_sports_overview', { p_school_id: school.id, p_year: year })),
      get(supabase.rpc('get_sports_talent_count', { p_school_id: school.id, p_year: year })),
      get(supabase.rpc('get_sports_day', { p_school_id: school.id })),
    ]);
    return { ...overview, toLook, today };
  }, setFigures);
  if (load.status !== 'ready') return <div className="ui ui-page" data-department="sports"><Waiting label="Loading the figures" rows={8} failed={load.status === 'failed'} onRetry={load.reload}>The figures did not load.</Waiting></div>;

  const page = (id) => access.find(id);
  const mayEdit = access.can('sports.edit');
  const maySetUp = access.can('sports.setup');
  const all = access.can('sports.see');
  const playing = figures.squads.filter((one) => one.is_active);
  const sports = figures.sports.filter((one) => one.is_active);
  if (!figures.squads.length) {
    const empty = !all ? { title: 'You do not coach a squad yet', text: 'Ask the head of sports to add you as the coach of your squad. It then shows here.' }
      : !sports.length ? { title: 'No sports yet', text: maySetUp ? 'First say which sports the school plays. Then make their squads.' : 'The head of sports has not set up the sports yet.', link: maySetUp && { id: 'sports-settings', label: 'Say which sports the school plays' } }
        : { title: 'No squads yet', text: mayEdit ? 'A squad is a team, such as the under 17 girls of football. Make one, then add the learners who are in it.' : 'No squad has been made yet.', link: mayEdit && { id: 'sports-squads', label: 'Make the first squad' } };
    return (
      <div className="ui ui-page" data-department="sports">
        <EmptyState icon={Trophy} title={empty.title} action={empty.link && <PageLink page={page(empty.link.id)} className="ui-button ui-button-primary">{empty.link.label}</PageLink>}>{empty.text}</EmptyState>
      </div>
    );
  }
  const { athletes, without_consent: unsigned, without_birth_date: unknown, toLook, today } = figures;
  const statusOf = (one) => {
    if (one.marked) return <Badge tone="good">{one.there} of {one.members} there</Badge>;
    if (!one.may_work) return <span className="ui-small">No register yet</span>;
    return <PageLink page={page('sports-session')} open={{ session: one.id }} className="ui-button ui-button-small ui-button-secondary">Take the register</PageLink>;
  };
  return (
    <div className="ui ui-page" data-department="sports">
      <div className="ui-tiles">
        <StatTile as={PageLink} page={page('sports-athletes')} icon={Medal} label="Athletes" value={athletes} note={athletes ? 'in the squads' : 'no squad has anyone yet'} />
        <StatTile as={PageLink} page={page('sports-squads')} icon={Users} label="Squads" value={playing.length} note={count(new Set(playing.map((one) => one.sport_id)).size, 'sport')} />
        <StatTile as={PageLink} page={mayEdit ? page('sports-consent') : page('sports-athletes')} open={mayEdit ? undefined : { show: 'unsigned' }} icon={ClipboardList} label="Without consent" value={unsigned} note={unsigned ? `cannot play in ${year}` : athletes ? 'every athlete may play' : undefined} />
        <StatTile as={PageLink} page={page('sports-athletes')} open={{ show: 'undated' }} icon={CalendarOff} label="No date of birth" value={unknown} note={unknown ? 'age cannot be checked' : undefined} />
        <StatTile as={PageLink} page={page('sports-talent')} open={{ show: 'new' }} icon={Star} label="Talent to look at" value={toLook} note={toLook ? 'on the talent list' : 'nobody is waiting'} />
        <StatTile as={PageLink} page={page('sports-not-fit')} icon={HeartPulse} label="Not fit" value={today.not_fit} note={today.not_fit ? 'cannot play now' : 'nobody is marked'} />
      </div>
      {today.to_clear > 0 && <Notice tone="warn">{count(today.to_clear, 'athlete has', 'athletes have')} waited long enough after a knock to the head, and may be cleared once a health worker says so. <PageLink page={page('sports-not-fit')} className="ui-link">Record who cleared them</PageLink></Notice>}
      {today.warnings > 0 && <Notice>{count(today.warnings, 'athlete')} to look out for in training: more than usual, or missing it. <PageLink page={page('sports-training')} className="ui-link">See who</PageLink></Notice>}
      {mayEdit && unsigned > 0 && <Notice tone="warn">{count(unsigned, 'athlete has', 'athletes have')} no consent to play in {year}. <PageLink page={page('sports-consent')} className="ui-link">Print the forms or record them</PageLink></Notice>}
      {mayEdit && unknown > 0 && <Notice>{count(unknown, 'athlete has', 'athletes have')} no date of birth. Add it in the learner’s details, so that age rules can be checked. <PageLink page={page('sports-athletes')} open={{ show: 'undated' }} className="ui-link">See who</PageLink></Notice>}
      {toLook > 0 && <Notice>{count(toLook, 'learner')} on the talent list {toLook === 1 ? 'is' : 'are'} waiting to be looked at. <PageLink page={page('sports-talent')} open={{ show: 'new' }} className="ui-link">See who</PageLink></Notice>}
      {today.sessions.length > 0 && (
        <Section title="Training today">
          <ul className="sp-rows" aria-label="Training today">
            {today.sessions.map((one) => (
              <li key={one.id}>
                <span>
                  <PageLink page={page('sports-session')} open={{ session: one.id }} className="ui-link">{timeRange(one.starts, one.minutes)} · {squadName(one)}</PageLink>
                  <span className="ui-small">{one.venue || 'Venue not said'}</span>
                </span>
                <span className="sp-state">{statusOf(one)}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}
      <Section title={all ? 'Squads' : 'My squads'} description={playing.length ? undefined : 'No squad plays now.'}>
        <Table
          label="Squads" rows={playing} rowKey={(one) => one.id}
          columns={[
            { key: 'name', label: 'Squad', render: (one) => <><PageLink page={page('sports-squad')} open={{ squad: one.id }} className="ui-link">{squadName(one)}</PageLink><span className="ui-small ui-phone-only">{one.coaches[0]?.name || 'No coach'}</span></> },
            { key: 'coach', label: 'Coach', isWide: true, render: (one) => one.coaches.map((coach) => coach.name).join(', ') || <span className="ui-warn">No coach</span> },
            { key: 'members', label: 'Athletes', align: 'right' },
            { key: 'consent', label: 'Consent', render: (one) => (!one.members ? '' : one.without_consent ? <Badge tone="warn">{one.without_consent} missing</Badge> : <Badge tone="good">All signed</Badge>) },
          ]}
        />
      </Section>
    </div>
  );
}
