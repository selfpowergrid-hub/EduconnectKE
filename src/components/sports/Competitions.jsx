import { count, longDate } from '../../lib/format';
import { markInWords, matchInWords, ordinal, outcomeInWords, reasonInWords } from '../../lib/sports';
import { PageLink } from '../../shell/Menus';
import { Table } from '../../ui';

// What one result of theirs was, in a few words.
function ownResult(one) {
  if (one.results_by === 'events') {
    const mark = one.value !== null ? markInWords(one.value, one.measured) : outcomeInWords(one.outcome);
    return [mark, one.place && `${ordinal(one.place)} place`].filter(Boolean).join(', ') || 'No result yet';
  }
  const team = [matchInWords(one), one.team_place && `${ordinal(one.team_place)} place`].filter(Boolean).join(', ');
  const own = one.played === false ? 'Did not play' : one.scored > 0 ? `scored ${one.scored}` : '';
  return [team, own].filter(Boolean).join(', ') || 'No result yet';
}

// How one athlete has done in matches and meets: their bests, medals and latest results.
//   data  from get_sports_athlete_competitions
export default function Competitions({ data, find }) {
  if (!data.results.length && !data.medals.length) return <p>No match or meet yet.</p>;
  return (
    <>
      <p>{data.played ? `Took part in ${count(data.played, 'match or meet', 'matches and meets')} in ${data.year}.` : `Has not taken part in ${data.year}.`}</p>
      {data.medals.length > 0 && <p><strong>{count(data.medals.length, 'medal')}:</strong> {data.medals.slice(0, 4).map((one) => reasonInWords({ ...one, kind: 'medal', competition: one.title })).join('; ')}{data.medals.length > 4 ? ` and ${data.medals.length - 4} more` : ''}.</p>}
      {data.bests.length > 0 && (
        <Table
          label="Personal bests" rows={data.bests} rowKey={(one) => one.event_id} most={6}
          columns={[
            { key: 'event', label: 'Personal best', render: (one) => <>{one.event}<span className="ui-small">{one.sport}</span></> },
            { key: 'best', label: 'Best', align: 'right', render: (one) => <>{markInWords(one.best, one.measured)}<span className="ui-small">{longDate(one.day)}</span></> },
            { key: 'season', label: `In ${data.year}`, align: 'right', render: (one) => (one.season === null ? '–' : markInWords(one.season, one.measured)) },
          ]}
        />
      )}
      <ul className="sp-rows" aria-label="Latest results">
        {data.results.slice(0, 5).map((one, i) => (
          <li key={i}>
            <span><PageLink page={find('sports-fixture')} open={{ fixture: one.fixture_id }} className="ui-link">{one.title}</PageLink><span className="ui-small">{[one.event, longDate(one.day)].filter(Boolean).join(', ')}</span></span>
            <span className="sp-state">{ownResult(one)}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
