import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Plus, Users } from 'lucide-react';
import '../../components/sports/sports.css';
import Listing from '../../components/common/Listing';
import SquadWindow from '../../components/sports/SquadWindow';
import { get } from '../../lib/saving';
import { fullDate, squadName, sportYear } from '../../lib/sports';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { addressOf } from '../../modules';
import { PageLink } from '../../shell/Menus';
import { Badge, Button, Notice, Waiting } from '../../ui';

// Sports, Squads: every team of the school, or those that a coach coaches.
export default function Squads({ school, access }) {
  const year = sportYear();
  const [data, setData] = useState(null);
  const load = useLoad(`${school.id} ${year}`, () => get(supabase.rpc('get_sports_overview', { p_school_id: school.id, p_year: year })), setData);
  const [adding, setAdding] = useState(false);
  const navigate = useNavigate();
  const mayEdit = access.can('sports.edit');
  const sports = data?.sports.filter((one) => one.is_active) || [];
  const squads = data?.squads || [];
  const inSports = [...new Map(squads.filter((one) => one.is_active).map((one) => [one.sport_id, one.sport]))];
  const filter = {
    label: 'Show', start: 'playing',
    options: {
      playing: { name: 'All that play', test: (one) => one.is_active, none: 'No squad plays now.' },
      ...Object.fromEntries(inSports.map(([id, name]) => [id, { name, test: (one) => one.is_active && one.sport_id === id }])),
      stopped: { name: 'No longer playing', test: (one) => !one.is_active, none: 'Every squad still plays.' },
    },
  };
  return (
    <div className="ui ui-page" data-department="sports">
      {load.status === 'ready' && mayEdit && !sports.length && (
        <Notice action={access.find('sports-settings') && <PageLink page={access.find('sports-settings')} className="ui-button ui-button-small ui-button-primary">Add the sports</PageLink>}>
          {access.find('sports-settings') ? 'First say which sports the school plays.' : 'First the head of sports has to say which sports the school plays.'}
        </Notice>
      )}
      <Listing
        title="Squads" rows={squads} textOf={(one) => `${squadName(one)} ${one.coaches.map((coach) => coach.name).join(' ')}`} placeholder="Sport, squad or coach" filter={filter}
        instead={load.status !== 'ready' && <Waiting label="Loading the squads" rows={6} failed={load.status === 'failed'} onRetry={load.reload}>The squads did not load.</Waiting>}
        actions={mayEdit && sports.length > 0 && <Button icon={Plus} variant="primary" onClick={() => setAdding(true)}>Add a squad</Button>}
        empty={{ icon: Users, title: access.can('sports.see') ? 'No squads yet' : 'You do not coach a squad yet', text: mayEdit ? 'A squad is a team, such as the under 17 girls of football.' : access.can('sports.see') ? 'No squad has been made yet.' : 'Ask the head of sports to add you as the coach of your squad.' }}
        columns={[
          { key: 'name', label: 'Squad', render: (one) => <><PageLink page={access.find('sports-squad')} open={{ squad: one.id }} className="ui-link">{squadName(one)}</PageLink><span className="ui-small ui-phone-only">{one.coaches[0]?.name || 'No coach'}</span></> },
          { key: 'coach', label: 'Coach', isWide: true, render: (one) => one.coaches.map((coach) => coach.name).join(', ') || <span className="ui-warn">No coach</span> },
          { key: 'born', label: 'Born on or after', isWide: true, render: (one) => (one.born_from ? fullDate(one.born_from) : 'Any age') },
          { key: 'members', label: 'Athletes', align: 'right' },
          { key: 'consent', label: 'Consent', render: (one) => (!one.members ? '' : one.without_consent ? <Badge tone="warn">{one.without_consent} missing</Badge> : <Badge tone="good">All signed</Badge>) },
        ]}
      />
      {adding && <SquadWindow open squad={null} sports={data.sports} school={school} access={access} onClose={() => setAdding(false)} onSaved={async (id) => { await load.reload(); navigate(addressOf(access.find('sports-squad'), { squad: id })); }} />}
    </div>
  );
}
