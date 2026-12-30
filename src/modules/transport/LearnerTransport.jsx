import { longDate } from '../../lib/format';
import { clock, takesBus, wayInWords } from '../../lib/transport';
import { PageLink } from '../../shell/Menus';
import { Badge, Section } from '../../ui';

const ENDED = { left: 'left the school', boards: 'became a boarder' };

// What the page of a learner shows for Transport. The figures come from learner.js.
export default function LearnerTransport({ figures, about, find }) {
  const { now, ways, is_day: isDay, assistant } = figures;
  const before = ways.filter((one) => one.to_day);
  const place = (name, time) => [name, clock(time)].filter(Boolean).join(', ');
  return (
    <Section title="Transport" actions={isDay && about.can('transport.edit') && <PageLink page={find('transport-ways')} open={{ learner: figures.id }} className="ui-button ui-button-small ui-button-secondary">Change</PageLink>}>
      {!now ? <p>{isDay ? 'It is not known yet how they come to school and go home.' : 'A boarder now.'}</p> : (
        <dl className="lr-facts">
          <div><dt>Comes and goes</dt><dd>{wayInWords(now)}</dd></div>
          {takesBus(now) && <div><dt>Bus</dt><dd>{now.bus || <Badge tone="warn">No seat yet</Badge>}</dd></div>}
          {now.bus && now.come_by === 'bus' && <div><dt>Gets on at</dt><dd>{place(now.on_stop, now.on_time) || <span className="ui-warn">No stop yet</span>}</dd></div>}
          {now.bus && now.go_by === 'bus' && <div><dt>Gets off at</dt><dd>{place(now.off_stop, now.off_time) || <span className="ui-warn">No stop yet</span>}</dd></div>}
          {now.bus && assistant && <div><dt>Bus assistant</dt><dd>{assistant.name}{assistant.phone && <>, <a href={`tel:${assistant.phone.replace(/\s/g, '')}`}>{assistant.phone}</a></>}</dd></div>}
          {now.collect_by && <div><dt>May be collected by</dt><dd>{[now.collect_by, now.collect_phone].filter(Boolean).join(', ')}</dd></div>}
          {now.note && <div><dt>Note</dt><dd>{now.note}</dd></div>}
        </dl>
      )}
      {before.length > 0 && <p className="ui-small">Before: {before.slice(0, 3).map((one) => `${one.bus || wayInWords(one)} until ${longDate(one.to_day)}${ENDED[one.why] ? `, when they ${ENDED[one.why]}` : ''}`).join('; ')}.</p>}
    </Section>
  );
}
