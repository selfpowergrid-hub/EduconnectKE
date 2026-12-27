import '../../components/library/library.css';
import { Due, LossState } from '../../components/library/Missing';
import { longDate } from '../../lib/format';
import { isClear } from '../../lib/followUp';
import { PageLink } from '../../shell/Menus';
import { Badge, Section } from '../../ui';

// What the page of a learner shows for the Library. The figures come from learner.js.
export default function Books({ figures: standing, about, find }) {
  const { learner, can } = about;
  const { out, lost } = standing;
  const lines = lost.filter((one) => one.how === 'lost' && one.state !== 'found');
  return (
    <Section
      title="Library"
      actions={can('library.edit') && <PageLink page={find('library-return')} open={{ class: learner.level_id, stream: learner.stream_id, reader: learner.id }} className="ui-button ui-button-small ui-button-secondary">Give or take back</PageLink>}
    >
      <p>{isClear(standing) ? <Badge tone="good">Clear with the library</Badge> : <Badge tone="warn">Not clear with the library</Badge>}</p>
      {out.length > 0 && <ul className="lb-sum" aria-label="Books not returned">{out.map((one) => <li key={one.id}><span><strong>{one.title}</strong><span className="ui-small"><span className="lb-number">{one.number}</span>, since {longDate(one.given_on)}</span><Due loan={one} /></span></li>)}</ul>}
      {lines.length > 0 && (
        <>
          <h3>Lost books</h3>
          <ul className="lb-sum">
            {lines.map((one) => <li key={one.id}><span><strong>{one.title}</strong><span className="ui-small"><span className="lb-number">{one.number}</span>, lost on {longDate(one.ended_on)}</span></span><span><LossState loss={one} /></span></li>)}
          </ul>
          {can('library.edit') && <p><PageLink page={find('library-lost')} open={{ loss: (lines.find((one) => one.state === 'open') || lines[0]).id }} className="ui-link">See what is done about {lines.length === 1 ? 'it' : 'them'}</PageLink></p>}
        </>
      )}
    </Section>
  );
}
