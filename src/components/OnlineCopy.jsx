import { useState } from 'react';
import { Cloud, CloudUpload } from 'lucide-react';
import { count, dayAndTime, kes } from '../lib/format';
import { saveProblem } from '../lib/saving';
import { askSender, howSent, listName, sendAgain } from '../lib/schoolComputer';
import { Button, Field, Notice, Section, Table, useAsk } from '../ui';

const WHY_NOT = {
  no_internet: 'The online side did not answer. Is this computer connected to the internet? Then try again with the same code.',
  other_version: 'This computer and the app online have different versions. Put the newest version on this computer first.',
  no_address: 'This computer does not know where the app is online. Tell the office of the app.',
};

// On the page This computer: whether the online copy of the school is up to date, and joining the two.
// onPressed: something was started, so look again.
export default function OnlineCopy({ computer, onPressed }) {
  const { online } = computer;
  const ask = useAsk();
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState('');
  const run = async (name, work) => {
    setBusy(name);
    setProblem('');
    try {
      const answer = await work();
      if (answer?.code) setProblem(answer.code === 'refused' ? `${answer.message}.` : WHY_NOT[answer.code] || `It did not work. Tell the office of the app: ${answer.message || answer.code}.`);
      await onPressed();
    } catch (error) { setProblem(saveProblem(error)); }
    setBusy('');
  };
  const connect = (code) => run('connect', () => askSender({ action: 'connect', code }));
  const sendNow = () => run('now', () => askSender({ action: 'now' }));
  const makeSame = async () => {
    const isSure = await ask({
      title: 'Make the online copy the same as this computer?', action: 'Send it again',
      body: 'What differs online is replaced by what is on this computer. If this computer was put back from a backup, payments and marks after that backup may be online only. Look them up there and write them down first: afterwards they are gone online too.',
    });
    if (isSure) await run('again', async () => { await sendAgain(); await askSender({ action: 'now' }); });
  };

  if (!online) {
    return (
      <Section title="A copy online" description="When this computer has internet, it sends everything new to the app online. Parents then see results and fees from home, and the school is safe from a fire or a thief.">
        {problem && <Notice tone="bad">{problem}</Notice>}
        <JoinForm onJoin={connect} busy={busy === 'connect'} />
      </Section>
    );
  }
  const sent = howSent(computer);
  const differs = online.differences.length > 0 && !!online.compared_at;
  return (
    <>
      <section className={`sc-safe ui-tone-${sent.tone}`} aria-live="polite">
        {sent.tone === 'good' ? <Cloud size={34} aria-hidden="true" /> : <CloudUpload size={34} aria-hidden="true" />}
        <div>
          <h2>{sent.title}</h2>
          <p>{sent.text}</p>
        </div>
        <Button onClick={sendNow} busy={busy === 'now'} disabled={!!busy || online.behind}>Send now</Button>
      </section>
      {problem && <Notice tone="bad">{problem}</Notice>}
      {online.problem === 'not_known' && <Section title="Join them again"><JoinForm onJoin={connect} busy={busy === 'connect'} /></Section>}
      {(differs || online.behind) && (
        <Section
          title="What differs" description={online.compared_at ? `Both sides were compared on ${dayAndTime(online.compared_at)}. Nothing is changed before you say so.` : 'Both sides are being compared. This takes some minutes.'}
          actions={online.compared_at && <Button variant="primary" onClick={makeSame} busy={busy === 'again'} disabled={!!busy}>Make the online copy the same</Button>}
        >
          {differs ? <Differences list={online.differences} /> : online.compared_at && <p className="ui-lead">Nothing differs. Press the button, and the sending goes on.</p>}
        </Section>
      )}
      <Refused list={online.refused} where="here, under Users and access" />
      {online.compared_at && <Totals money={online.money} at={online.compared_at} />}
    </>
  );
}

function JoinForm({ onJoin, busy }) {
  const [code, setCode] = useState('');
  const isWhole = code.replace(/[^A-Za-z0-9]/g, '').length === 12;
  return (
    <>
      <ol className="sc-steps">
        <li>Open the app online, on any phone or computer with internet. If the school is not there yet, register it, and do nothing else there.</li>
        <li>Open <strong>School computer</strong>, under Settings, and press <strong>Make a code</strong>.</li>
        <li>Type the code here. From then on, everyone signs in online as they do here.</li>
      </ol>
      <form className="sc-join" onSubmit={(event) => { event.preventDefault(); if (isWhole) onJoin(code); }}>
        <Field label="Code" value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} placeholder="ABCD-EFGH-JKLM" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={20} />
        <Button type="submit" variant="primary" busy={busy} disabled={!isWhole || busy}>Connect</Button>
      </form>
    </>
  );
}

export function Differences({ list }) {
  return (
    <Table
      label="What differs" rows={list} rowKey={(row) => row.tab} most={12}
      columns={[
        { key: 'tab', label: 'List', render: (row) => <>{listName(row.tab)}{row.school === row.online && <span className="ui-small">As many, but not the same in all of them</span>}</> },
        { key: 'school', label: 'At the school', align: 'right', render: (row) => row.school.toLocaleString('en-KE') },
        { key: 'online', label: 'Online', align: 'right', render: (row) => row.online.toLocaleString('en-KE') },
      ]}
    />
  );
}

export function Refused({ list, where }) {
  if (!list.length) return null;
  return (
    <Notice tone="warn">
      {count(list.length, 'person', 'people')} cannot sign in online, because somebody else there has the same email address: {list.map((one) => one.email).join(', ')}. Give them another address {where}.
    </Notice>
  );
}

// The totals that the bursar knows, on both sides.
export function Totals({ money, at }) {
  const rows = money.filter((row) => Number(row.school) || Number(row.online));
  if (!rows.length) return null;
  const isSame = (row) => Number(row.school) === Number(row.online);
  return (
    <Section title="The money on both sides" description={`Compared on ${dayAndTime(at)}. This is done every night, or as soon as there is internet.`}>
      <Table
        label="The money on both sides" rows={rows} rowKey={(row) => row.what}
        columns={[
          { key: 'what', label: 'Total of all years', render: (row) => <>{row.what}{!isSame(row) && <span className="ui-small">Not the same</span>}</> },
          { key: 'school', label: 'At the school', align: 'right', render: (row) => <span className="ui-nowrap">{kes(row.school)}</span> },
          { key: 'online', label: 'Online', align: 'right', render: (row) => <span className="ui-nowrap">{kes(row.online)}</span> },
        ]}
      />
    </Section>
  );
}
