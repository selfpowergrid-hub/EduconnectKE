import { useEffect, useState } from 'react';
import { Cloud, CloudUpload } from 'lucide-react';
import './SchoolComputer.css';
import { Differences, Refused, Totals } from '../components/OnlineCopy';
import { ago, dayAndTime } from '../lib/format';
import { saveProblem } from '../lib/saving';
import { askSchoolCopy, makeCode } from '../lib/schoolComputer';
import { useLoad } from '../lib/useLoad';
import { Button, Notice, Section, Waiting } from '../ui';

const MINUTE = 60000;

// Settings, School computer, in the app online: for a school whose own computer keeps the records, how its
// copy stands. For any other school what that is, and the code that joins the two.
export default function SchoolCopy({ school }) {
  const [copy, setCopy] = useState(null);
  const load = useLoad(school.id, askSchoolCopy, setCopy);
  const { reload } = load;
  useEffect(() => {
    const timer = setInterval(reload, MINUTE);
    return () => clearInterval(timer);
  }, [reload]);

  if (!copy) return <div className="ui ui-page"><Waiting label="Looking for the school computer" rows={6} failed={load.status === 'failed'} onRetry={reload}>This did not load.</Waiting></div>;
  const { link, in_use: inUse, now } = copy;
  if (!link) {
    return (
      <div className="ui ui-page">
        <Section title="Without steady internet" description="One computer in the school can hold the whole app. Everyone in the school works with it over the Wi-Fi, without internet.">
          <p className="ui-lead">When there is internet, it sends everything new here. Then parents and the staff see it from home, and nobody can change it here: the school computer has the records.</p>
        </Section>
        {inUse
          ? <Notice>Your school keeps its records online. Moving them to a computer of your own is done together with the office of the app.</Notice>
          : <Section title="Connect your school computer" description="Once it is set up, the two are joined with a code. What is here now is then replaced by what is on that computer."><Code /></Section>}
      </div>
    );
  }
  const differs = link.differences.length > 0;
  const tone = differs ? 'bad' : link.complete ? 'good' : 'info';
  return (
    <div className="ui ui-page">
      <section className={`sc-safe ui-tone-${tone}`}>
        {link.complete ? <Cloud size={34} aria-hidden="true" /> : <CloudUpload size={34} aria-hidden="true" />}
        <div>
          <h2>{!link.complete ? 'The first copy is on its way' : differs ? 'This copy is not the same as the school computer' : `The figures here are from ${dayAndTime(link.figures_at)}`}</h2>
          <p>{link.complete ? 'The school computer keeps the records. What you see here is a copy, and nobody can change it here.' : 'Until all of it is here, some lists are empty or too short.'} {link.seen_at && `The school computer last called ${ago(link.seen_at, new Date(now)).toLowerCase()}.`}</p>
        </div>
      </section>
      {differs && <Section title="What differs" description={`Compared on ${dayAndTime(link.compared_at)}. It is put right at the school, on the page This computer.`}><Differences list={link.differences} /></Section>}
      <Refused list={link.refused} where="at the school, under Users and access" />
      {link.compared_at && <Totals money={link.money} at={link.compared_at} />}
      <Section title="Another computer" description="Only when the page This computer, at the school, asks for a code. The old computer can then no longer send."><Code /></Section>
      {link.version && <p className="ui-note">Version of the app on the school computer: {link.version}</p>}
    </div>
  );
}

function Code() {
  const [made, setMade] = useState(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const make = async () => {
    setBusy(true);
    setProblem('');
    try { setMade(await makeCode()); } catch (error) { setProblem(saveProblem(error)); }
    setBusy(false);
  };
  return (
    <>
      {problem && <Notice tone="bad">{problem}</Notice>}
      {made && (
        <div className="sc-code" aria-live="polite">
          <strong>{made.code}</strong>
          <p>Type it in at the school, in Settings, This computer. It works once, until {dayAndTime(made.until)}. Give it to nobody else: whoever has it can put their own school in this place.</p>
        </div>
      )}
      <div><Button variant={made ? undefined : 'primary'} onClick={make} busy={busy}>{made ? 'Make another code' : 'Make a code'}</Button></div>
    </>
  );
}
