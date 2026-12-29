import { useState } from 'react';
import { useNavigate } from 'react-router';
import { CalendarDays, Plus } from 'lucide-react';
import '../../components/sports/sports.css';
import FixtureWindow from '../../components/sports/FixtureWindow';
import { dayAfter, dayOf, longDate } from '../../lib/format';
import { get } from '../../lib/saving';
import { matchInWords, ordinal, sportYear, timeRange, weekdayOf, whereInWords, whoseInWords } from '../../lib/sports';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { useWanted } from '../../lib/useWanted';
import { addressOf } from '../../modules';
import { PageLink } from '../../shell/Menus';
import { Badge, Button, EmptyState, Field, Notice, Tabs, Waiting } from '../../ui';

const TABS = [{ id: 'next', label: 'To come' }, { id: 'played', label: 'Played' }];
const ALL = 'all';

// Sports, Fixtures: the matches and meets, those to come and those played.
export default function Fixtures({ school, access }) {
  const today = dayOf();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const load = useLoad(school.id, () => get(supabase.rpc('get_sports_fixtures', { p_school_id: school.id, p_from: `${sportYear(today) - 2}-12-01`, p_to: dayAfter(today, 370) })), setData);
  const [wanted] = useWanted('show');
  const [tab, setTab] = useState(wanted?.show === 'played' ? 'played' : 'next');
  const [sport, setSport] = useState(ALL);
  const [adding, setAdding] = useState(false);

  if (!data) return <div className="ui ui-page" data-department="sports"><Waiting label="Loading the fixtures" rows={6} failed={load.status === 'failed'} onRetry={load.reload}>The fixtures did not load.</Waiting></div>;

  const { fixtures, squads, sports, venues, whole_sports: wholeSports } = data;
  const mayAdd = squads.length > 0 || (wholeSports && sports.some((one) => one.is_active));
  const isPlayed = (one) => one.day < today || one.results;
  const shown = fixtures.filter((one) => (sport === ALL || one.sport_id === sport) && isPlayed(one) === (tab === 'played'));
  if (tab === 'played') shown.reverse();
  const days = [...new Set(shown.map((one) => one.day))];
  const inUse = sports.filter((one) => fixtures.some((f) => f.sport_id === one.id));
  const stateOf = (one) => {
    if (one.cancelled) return <Badge>Called off</Badge>;
    if (one.results) {
      if (one.results_by === 'events') return <Badge tone="good">{one.team_place ? `${ordinal(one.team_place)} place` : 'Results in'}</Badge>;
      const score = matchInWords(one);
      return <Badge tone={!score ? 'good' : one.our_score > one.their_score ? 'good' : one.our_score < one.their_score ? 'bad' : 'neutral'}>{score || 'Results in'}</Badge>;
    }
    if (one.day < today) return <Badge tone="warn">No result yet</Badge>;
    return one.picked ? <span className="ui-small">{one.picked} picked</span> : <Badge tone="warn">Not picked yet</Badge>;
  };

  return (
    <div className="ui ui-page" data-department="sports">
      <div className="ui-filters">
        {inUse.length > 1 && (
          <Field as="select" label="Sport" value={sport} onChange={(event) => setSport(event.target.value)}>
            <option value={ALL}>All sports</option>
            {inUse.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}
          </Field>
        )}
        {mayAdd && <Button variant="primary" icon={Plus} onClick={() => setAdding(true)}>New fixture</Button>}
      </div>
      {load.status === 'failed' && <Notice tone="bad" action={<Button small onClick={load.reload}>Try again</Button>}>This may be out of date. Check your internet connection.</Notice>}
      <Tabs label="Which fixtures" tabs={TABS} value={tab} onChange={setTab}>
        <div className="sp-tabbed">
          {!days.length ? (
            <EmptyState icon={CalendarDays} title={tab === 'next' ? 'No fixture to come' : 'None played yet'}>
              {tab === 'played' ? 'A fixture moves here on the day after it, or once its result is typed.' : mayAdd ? 'Press “New fixture” to add a match or a meet. Then pick the team.' : 'The coaches add them here.'}
            </EmptyState>
          ) : days.map((day) => (
            <div key={day} className="sp-part">
              <h3>{weekdayOf(day)} {longDate(day)}{day === today && ' · today'}</h3>
              <ul className="sp-rows" aria-label={`${weekdayOf(day)} ${longDate(day)}`}>
                {shown.filter((one) => one.day === day).map((one) => (
                  <li key={one.id} className={one.cancelled ? 'sp-off' : undefined}>
                    <span>
                      <PageLink page={access.find('sports-fixture')} open={{ fixture: one.id }} className="ui-link">{one.title}</PageLink>
                      <span className="ui-small">{[whoseInWords(one), one.starts && timeRange(one.starts, one.minutes), whereInWords(one)].filter(Boolean).join(' · ')}</span>
                    </span>
                    <span className="sp-state">{stateOf(one)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Tabs>
      {adding && <FixtureWindow fixture={null} squads={squads} sports={sports} venues={venues} wholeSports={wholeSports} school={school} onClose={() => setAdding(false)} onSaved={async (id) => navigate(addressOf(access.find('sports-fixture'), { fixture: id }))} />}
    </div>
  );
}
