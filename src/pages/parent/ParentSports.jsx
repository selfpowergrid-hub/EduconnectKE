import { useState } from 'react';
import { Printer } from 'lucide-react';
import '../../components/sports/sports.css';
import TermDone from '../../components/sports/TermDone';
import { longDate } from '../../lib/format';
import { dayInWords, timeInWords, toCome } from '../../lib/parentSports';
import { printReports } from '../../lib/printSports';
import { CONSENT_QUESTIONS, goalProgress, goalState, markInWords, reasonInWords, squadName, termAfter, termInWords, termKey, trainingInWords } from '../../lib/sports';
import { Badge, Button, Field, Notice, Section, Table, useToast } from '../../ui';

// What a child does in Sports: what is to come, the terms with the coach's words, and the bests.
//   sports  from sport_for_parent(). It has nothing about health, and says not where an away match is
export default function ParentSports({ sports, school, name }) {
  const { year, squads, consent } = sports;
  const fixtures = toCome(sports.fixtures);
  const sessions = toCome(sports.sessions);
  const squadOf = (id) => squads.find((one) => one.id === id);
  return (
    <>
      {squads.length > 0 && !consent && <Notice tone="warn">The school has no signed consent form for sport in {year} yet. Without it, {name} cannot play in a match. Ask the school for the form.</Notice>}
      <Section title="Coming up" description={squads.length ? squads.map((one) => `${squadName(one)}${one.position ? ` (${one.position})` : ''}`).join(' · ') : 'Not in a squad now.'}>
        {fixtures.length > 0 ? (
          <ul className="sp-rows" aria-label="Matches and meets to come">
            {fixtures.map((one) => (
              <li key={one.id}>
                <span>
                  <strong>{one.title}</strong>
                  <span className="ui-small">{[one.sport, ...one.events].join(', ')}</span>
                  <span className="ui-small">{dayInWords(one.day)}, {timeInWords(one)}</span>
                </span>
                <span className="sp-state">{one.is_away ? 'Away' : 'At school'}{one.is_reserve && <span className="ui-small">Reserve</span>}</span>
              </li>
            ))}
          </ul>
        ) : <p>Not picked for a match or meet yet.</p>}
        {fixtures.length > 0 && <p className="ui-note">The team may still change.{fixtures.some((one) => one.is_away) ? ' Ask the school where an away match is.' : ''}</p>}
        {sessions.length > 0 && (
          <Table
            label="Training in the next two weeks" rows={sessions} most={6}
            columns={[
              { key: 'day', label: 'Training', render: (one) => <>{dayInWords(one.day)}{squads.length > 1 && <span className="ui-small">{squadName(squadOf(one.squad_id))}</span>}</> },
              { key: 'starts', label: 'Time', align: 'right', render: timeInWords },
            ]}
          />
        )}
      </Section>
      <Terms terms={sports.terms} school={school} />
      {sports.bests.length > 0 && (
        <Section title="Personal bests" description="The best ever in each event.">
          <Table
            label="Personal bests" rows={sports.bests} rowKey={(one) => one.event_id} most={6}
            columns={[
              { key: 'event', label: 'Event', render: (one) => <>{one.event}<span className="ui-small">{one.sport}</span></> },
              { key: 'best', label: 'Best', align: 'right', render: (one) => <>{markInWords(one.best, one.measured)}<span className="ui-small">{longDate(one.day)}</span></> },
            ]}
          />
        </Section>
      )}
      {consent && (
        <Section title={`Consent for ${year}`} description={`From the form that was signed on ${longDate(consent.given_on)}. To change it, tell the school.`}>
          <ul className="sp-rows" aria-label={`Consent for ${year}`}>
            {CONSENT_QUESTIONS.map((one) => <li key={one.id}><span>{one.question}</span><Badge tone={consent[one.id] ? 'good' : 'neutral'}>{consent[one.id] ? 'Yes' : 'No'}</Badge></li>)}
          </ul>
        </Section>
      )}
    </>
  );
}

function Terms({ terms, school }) {
  const say = useToast();
  const [chosen, setChosen] = useState(null);
  const term = terms.find((one) => termKey(one) === chosen) || terms[0];
  const print = () => {
    if (!printReports({ school: { ...school, schoolName: school.name }, logo: school.logo_url, reports: [term], isForParent: true })) say('Your browser stopped the new window. Allow pop-ups for this page, then press the button again.', 'bad');
  };
  return (
    <>
      <Section title={`Sport in ${termInWords(term)}`} actions={<Button icon={Printer} onClick={print}>Print the report</Button>}>
        {terms.length > 1 && (
          <div className="ui-filters">
            <Field as="select" label="Term" value={termKey(term)} onChange={(event) => setChosen(event.target.value)}>
              {terms.map((one) => <option key={termKey(one)} value={termKey(one)}>{termInWords(one)}</option>)}
            </Field>
          </div>
        )}
        <ul className="sp-rows" aria-label={`Sport in ${termInWords(term)}`}>
          <li><span>Training attended</span><span className="sp-state">{trainingInWords(term.attendance)}</span></li>
          {term.medals.map((one, i) => <li key={i}><span>{reasonInWords({ ...one, kind: 'medal', competition: one.title })}</span><Badge tone="good">Medal</Badge></li>)}
        </ul>
      </Section>
      {term.reviews.length > 0 && (
        <Section title="From the coach">
          <ul className="sp-rows" aria-label="From the coach">
            {term.reviews.map((one) => <li key={one.sport_id}><span><strong>{one.sport}</strong><span className="sp-words">{one.words}</span><span className="ui-small">{[one.by, longDate(one.on)].filter(Boolean).join(', ')}</span></span></li>)}
          </ul>
        </Section>
      )}
      {term.goals.length > 0 && <Section title="Goals"><Goals label={`Goals of ${termInWords(term)}`} goals={term.goals} /></Section>}
      {term.next_goals.length > 0 && <Section title={`Goals for ${termInWords(termAfter(term))}`}><Goals label={`Goals for ${termInWords(termAfter(term))}`} goals={term.next_goals} isNext /></Section>}
      <TermDone data={term} />
    </>
  );
}

function Goals({ label, goals, isNext }) {
  const several = new Set(goals.map((one) => one.sport_id)).size > 1;
  return (
    <ul className="sp-rows" aria-label={label}>
      {goals.map((goal) => {
        const state = goalState(goal);
        const more = [several && `${goal.sport}.`, goalProgress(goal)].filter(Boolean).join(' ');
        return <li key={goal.id}><span><strong>{goal.title}</strong>{more && <span className="ui-small">{more}</span>}</span>{!isNext && <Badge tone={state.tone}>{state.label}</Badge>}</li>;
      })}
    </ul>
  );
}
