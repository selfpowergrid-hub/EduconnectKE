import { useState } from 'react';
import { Megaphone, Plus } from 'lucide-react';
import '../../components/sports/sports.css';
import NominateWindow from '../../components/sports/NominateWindow';
import { className, count, longDate } from '../../lib/format';
import { get, saveProblem } from '../../lib/saving';
import { sportYear, STATUS_TONES, STATUSES } from '../../lib/sports';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { Badge, Button, EmptyState, Notice, Section, Table, useAsk, useToast, Waiting } from '../../ui';

// What a teacher reads of where the learner stands.
const STANDS = { ...STATUSES, new: 'Waiting' };

// Sports, Nominations, and for teachers Academics, Name for Sports: a learner whom someone saw do well. A teacher sees their own, and what
// came of each; whoever sees all of Sports sees them all.
export default function Nominations({ school, access, module }) {
  const year = sportYear();
  const say = useToast();
  const ask = useAsk();
  const all = access.can('sports.see');
  const [rows, setRows] = useState(null);
  const load = useLoad(`${school.id} ${year}`, () => get(supabase.rpc('get_sports_nominations', { p_school_id: school.id, p_year: year })), setRows);
  const [adding, setAdding] = useState(false);
  const [problem, setProblem] = useState('');

  if (!rows) return <div className="ui ui-page" data-department={module}><Waiting label="Loading the nominations" rows={5} failed={load.status === 'failed'} onRetry={load.reload}>The nominations did not load.</Waiting></div>;

  const takeBack = async (one) => {
    if (!await ask({ title: `Take back your word about ${one.name}?`, body: `“${one.said}”`, action: 'Take it back', danger: true })) return;
    setProblem('');
    try {
      await get(supabase.rpc('withdraw_sport_nomination', { p_school_id: school.id, p_id: one.id }));
      await load.reload();
      say('Taken back.');
    } catch (error) {
      setProblem(saveProblem(error));
    }
  };
  const add = <Button variant="primary" icon={Plus} onClick={() => setAdding(true)}>Name a learner</Button>;
  // While nothing has been done with it. On a phone it stands under the name, to leave the columns their room.
  const back = (one) => ((one.mine || access.can('sports.edit')) && one.status === 'new' ? <Button small variant="quiet" aria-label={`Take back ${one.name}`} onClick={() => takeBack(one)}>Take back</Button> : null);

  return (
    <div className="ui ui-page" data-department={module}>
      {problem && <Notice tone="bad">{problem}</Notice>}
      {!rows.length ? (
        <EmptyState icon={Megaphone} title={all ? 'Nobody has been named this year' : 'You have named nobody this year'} action={add}>
          Seen a learner who runs, jumps, throws or plays well? Name them, and say what you saw. The games teachers will look.
        </EmptyState>
      ) : (
        <Section title={all ? `Named in ${year}` : 'Learners you have named'} description={count(rows.length, 'nomination')} actions={add}>
          <Table
            label="Nominations" rows={rows}
            columns={[
              { key: 'name', label: 'Learner', render: (one) => <>{one.name}<span className="ui-small">{[one.adm_no, className(one.level_id, one.stream)].filter(Boolean).join(', ')}</span><span className="ui-small ui-phone-only">“{one.said}”</span><div className="ui-phone-only">{back(one)}</div></> },
              { key: 'said', label: 'What was seen', isWide: true, render: (one) => <>“{one.said}”<span className="ui-small">{[all && (one.mine ? 'You' : one.by || 'The school'), one.sport, longDate(one.on)].filter(Boolean).join(', ')}</span></> },
              { key: 'status', label: 'Stands', render: (one) => <span className="sp-status"><Badge tone={STATUS_TONES[one.status]}>{STANDS[one.status]}</Badge></span> },
              { key: 'back', label: '', align: 'right', isWide: true, render: back },
            ]}
          />
        </Section>
      )}
      {adding && <NominateWindow schoolId={school.id} onClose={() => setAdding(false)} onSaved={load.reload} />}
    </div>
  );
}
