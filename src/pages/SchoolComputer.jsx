import { useEffect, useState } from 'react';
import { HardDrive, HardDriveDownload, Usb } from 'lucide-react';
import './SchoolComputer.css';
import { count, longDate } from '../lib/format';
import { saveProblem } from '../lib/saving';
import { askForBackup, askSchoolComputer, howSafe, isBusy } from '../lib/schoolComputer';
import { useLoad } from '../lib/useLoad';
import { Badge, Button, Notice, Section, StatTile, Table, Waiting } from '../ui';

const SOON = 5000; // while a backup is being made
const LATER = 60000;

// Settings, This computer: the backups of the school’s own computer. Only on such a computer.
export default function SchoolComputer() {
  const [computer, setComputer] = useState(null);
  const [problem, setProblem] = useState('');
  const load = useLoad('school-computer', askSchoolComputer, setComputer);
  const busy = isBusy(computer);
  const { reload } = load;
  useEffect(() => {
    const timer = setInterval(reload, busy ? SOON : LATER);
    return () => clearInterval(timer);
  }, [busy, reload]);

  const start = async () => {
    setProblem('');
    try { await askForBackup(); await reload(); } catch (error) { setProblem(saveProblem(error)); }
  };

  if (!computer) return <div className="ui ui-page"><Waiting label="Asking the computer" rows={6} failed={load.status === 'failed'} onRetry={reload}>The computer did not answer.</Waiting></div>;
  const { facts, backups } = computer;
  const safe = howSafe(computer);
  return (
    <div className="ui ui-page">
      {problem && <Notice tone="bad">{problem}</Notice>}
      <section className={`sc-safe ui-tone-${busy ? 'info' : safe.tone}`} aria-live="polite">
        <HardDriveDownload size={34} aria-hidden="true" />
        <div>
          <h2>{busy ? 'A backup is being made' : safe.title}</h2>
          <p>{busy ? 'It takes some minutes, and everyone can go on working. Leave the USB drive in until it says here that it is done.' : safe.text}</p>
        </div>
        <Button variant="primary" onClick={start} busy={busy} disabled={busy}>Make a backup now</Button>
      </section>
      <div className="sc-facts">
        <StatTile icon={Usb} label="USB drive in this computer" value={facts?.drive || 'None'} note={facts?.drive ? undefined : 'Put one in for the backup'} />
        <StatTile icon={HardDrive} label="Room on its own disk" value={facts ? `${facts.room} GB` : null} note={facts && facts.room < 10 ? 'Nearly full. Tell the office of the app' : undefined} />
      </div>
      {facts?.disk_locked === false && <Notice tone="warn">The disk of this computer is not locked. Whoever takes the computer can read everything about the school. Keep it in a room that is locked.</Notice>}
      {facts?.put_back && <Notice>The school was put on this computer from the backup of {whenOf(facts.put_back)}.</Notice>}
      <Section title="Every week" description="A backup is made every night. Two drives keep it safe from a fire or a thief.">
        <ol className="sc-steps">
          <li>Take the USB drive out of the computer. It is safe to do so whenever no backup is being made.</li>
          <li>Put the other drive in.</li>
          <li>Keep the one you took out in another building.</li>
        </ol>
      </Section>
      <Section title="The last backups">
        {backups.length ? <Table label="The last backups" columns={COLUMNS} rows={backups} most={7} /> : <p className="ui-lead">None yet. The first one is made tonight, or when you press the button.</p>}
      </Section>
      <Section title="If this computer breaks">
        <p className="ui-lead">The drive has everything on it, and a page READ ME that says what to do: any other computer becomes the school computer with it. It takes the password of the backups, which is on paper in the safe. Phones and computers of the staff then go on as before.</p>
      </Section>
      {facts && <p className="ui-note">Version of the app on this computer: {facts.version}</p>}
    </div>
  );
}

// What is in it, from the lines that the backup wrote about itself.
const inIt = (about) => {
  const of = (name) => Number(about?.match(new RegExp(`^${name}=(\\d+)$`, 'm'))?.[1]);
  return about ? `${count(of('learners'), 'learner')}, ${count(of('payments'), 'payment')}` : '–';
};
const COLUMNS = [
  { key: 'at', label: 'When', render: (row) => <span className="ui-nowrap">{whenOf(row.ended_at || row.started_at || row.asked_at)}</span> },
  {
    key: 'where', label: 'Where it is',
    render: (row) => (
      <>
        {{ asked: 'Starts within a minute', running: 'Being made', failed: <Badge tone="bad">No backup was made</Badge>, done: row.drive || <Badge tone="warn">Only on this computer</Badge> }[row.state]}
        {row.problem && <span className="ui-small">{row.problem}</span>}
      </>
    ),
  },
  { key: 'about', label: 'What is in it', isWide: true, render: (row) => inIt(row.about) },
  { key: 'megabytes', label: 'Size', align: 'right', isWide: true, render: (row) => (row.megabytes ? `${row.megabytes.toLocaleString('en-KE')} MB` : '–') },
];
const whenOf = (at) => {
  const date = new Date(at);
  return `${longDate(at)}, ${date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
};
