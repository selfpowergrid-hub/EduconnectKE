import { useState } from 'react';
import { BookOpen, Bus, GraduationCap, Library, Package, PenLine, Plus, Printer, SlidersHorizontal, Users, Wallet } from 'lucide-react';
import {
  Badge, Button, Drawer, EmptyState, Field, IconButton, LinkTile, Notice, PageHeader, PasswordField,
  Section, StatTile, Table, Tabs, Waiting, useAsk, useToast,
} from '../../src/ui';

const DEPARTMENTS = [
  ['people', 'People', Users], ['academics', 'Academics', GraduationCap], ['finance', 'Finance', Wallet],
  ['library', 'Library', Library], ['stores', 'Stores', Package], ['transport', 'Transport', Bus], ['settings', 'Settings', SlidersHorizontal],
];

const COLOURS = [
  ['ink', 'Main text'], ['muted', 'Supporting text'], ['primary', 'Main buttons'], ['link', 'Links'],
  ['focus', 'Keyboard ring'], ['edge', 'Outlines'], ['line', 'Dividers'], ['soft', 'Quiet areas'],
];

const LOANS = [
  { id: 1, title: 'Sample Reader 1', learner: 'Learner A', due: 'Friday', copies: 1, state: ['neutral', 'Out'] },
  { id: 2, title: 'Sample Atlas', learner: 'Learner B', due: 'Today', copies: 2, state: ['warn', 'Due today'] },
  { id: 3, title: 'Sample Dictionary', learner: 'Learner C', due: '2 days ago', copies: 1, state: ['bad', 'Late'] },
  { id: 4, title: 'Sample Reader 2', learner: 'Learner D', due: 'Returned', copies: 1, state: ['good', 'Back'] },
  { id: 5, title: 'Sample Reader 3', learner: 'Learner E', due: 'Returned', copies: 1, state: ['good', 'Back'] },
  { id: 6, title: 'Sample Reader 4', learner: 'Learner F', due: 'Returned', copies: 3, state: ['good', 'Back'] },
  { id: 7, title: 'Sample Reader 5', learner: 'Learner G', due: 'Returned', copies: 1, state: ['good', 'Back'] },
];

const LOAN_COLUMNS = [
  { key: 'title', label: 'Book' },
  { key: 'learner', label: 'Learner', isWide: true },
  { key: 'due', label: 'Due' },
  { key: 'copies', label: 'Copies', align: 'right' },
  { key: 'state', label: 'Status', render: ({ state: [tone, text] }) => <Badge tone={tone}>{text}</Badge> },
];

export default function Gallery() {
  const say = useToast();
  const ask = useAsk();
  const [tab, setTab] = useState('out');
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [failed, setFailed] = useState(false);
  const [answer, setAnswer] = useState('nothing yet');

  const confirm = async () => setAnswer(String(await ask({
    title: 'Return all 4 books?', body: 'They will go back to the shelf.', action: 'Return books',
  })));
  const reason = async () => setAnswer(String(await ask({
    title: 'Void this receipt?', body: 'The learner will owe this amount again.', action: 'Void receipt', danger: true, input: { label: 'Reason' },
  })));
  const save = () => {
    if (!name.trim()) { setFailed(true); return; }
    setOpen(false);
    say(`${name} added`);
  };

  return (
    <div style={{ height: '100vh', overflowY: 'auto', padding: 'clamp(12px, 3vw, 32px) clamp(12px, 3vw, 32px) 120px', boxSizing: 'border-box', background: '#FFFFFF' }}>
      <main className="ui ui-page" style={{ maxWidth: 1100, margin: '0 auto' }}>
        <PageHeader title="Shared parts" description="Every redesigned page is built from these. The names and books are samples.">
          <Button icon={Printer}>Print list</Button>
          <Button variant="primary" icon={Plus} onClick={() => { setName(''); setFailed(false); setOpen(true); }}>Add a book</Button>
        </PageHeader>

        <Section title="Colours">
          <div className="ui-tiles">
            {COLOURS.map(([key, use]) => (
              <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span style={{ width: 44, height: 44, borderRadius: 11, border: '1px solid var(--ui-line)', background: `var(--ui-${key})` }} />
                {use}
              </div>
            ))}
          </div>
        </Section>

        <Section title="Departments" description="One colour each, on tiles and pictures.">
          <div className="ui-tiles">
            {DEPARTMENTS.map(([key, label, icon]) => (
              <div key={key} data-department={key} style={{ display: 'grid' }}><StatTile icon={icon} label={label} value={128} note="Sample figure" /></div>
            ))}
          </div>
        </Section>

        <Section title="Ways into a page">
          <div className="ui-tiles">
            <LinkTile icon={PenLine} label="Enter marks" note="For a class and subject" onClick={() => say('Opens the page')} />
            <LinkTile icon={BookOpen} label="Issue a book" note="Scan or type its number" onClick={() => say('Opens the page')} />
            <StatTile icon={Users} label="Not loaded yet" value={null} note="Shows a dash, never a 0" />
          </div>
        </Section>

        <Section title="Buttons">
          <div className="ui-actions">
            <Button variant="primary">Main</Button>
            <Button>Second</Button>
            <Button variant="quiet">Quiet</Button>
            <Button variant="danger">Void receipt</Button>
            <Button variant="primary" busy>Saving</Button>
            <Button disabled>Not available</Button>
            <Button small icon={Plus}>Small</Button>
            <IconButton icon={Printer} label="Print" />
          </div>
        </Section>

        <Section title="Boxes to fill in">
          <div className="ui-tiles">
            <Field label="Title" placeholder="Sample Reader 1" />
            <Field label="Class" as="select"><option>Form 3</option><option>Grade 8</option></Field>
            <Field label="Copies" type="number" defaultValue="0" error="Enter 1 or more." />
            <Field label="Note" as="textarea" hint="Only the library sees this." />
            <PasswordField aside={<button type="button" className="ui-link">Forgot it?</button>} defaultValue="sample" autoComplete="off" />
          </div>
        </Section>

        <Section title="Tabs and tables">
          <Tabs label="Books" tabs={[{ id: 'out', label: 'Out' }, { id: 'none', label: 'Nothing here' }, { id: 'wait', label: 'Loading' }, { id: 'failed', label: 'Not loaded' }]} value={tab} onChange={setTab}>
            {tab === 'out' && <Table label="Books out" columns={LOAN_COLUMNS} rows={LOANS} most={4} total={{ title: 'All', copies: 10, state: ['neutral', '3 out'] }} />}
            {tab === 'none' && <EmptyState icon={BookOpen} title="No books are out" action={<Button small>Issue a book</Button>}>Books you issue show here until they come back.</EmptyState>}
            {tab === 'wait' && <Waiting label="Loading the books" />}
            {tab === 'failed' && <Waiting failed onRetry={() => setTab('wait')}>The books did not load.</Waiting>}
          </Tabs>
        </Section>

        <Section title="Messages" description={`Last answer: ${answer}`}>
          <Notice>Books are lent for 14 days.</Notice>
          <Notice tone="warn">2 books are due today.</Notice>
          <Notice tone="bad" action={<Button small>Try again</Button>}>The books could not be loaded.</Notice>
          <div className="ui-actions">
            <Button onClick={confirm}>Ask yes or no</Button>
            <Button onClick={reason}>Ask for a reason</Button>
            <Button onClick={() => say('4 books returned')}>Good news</Button>
            <Button onClick={() => say('The books were not saved. Check your internet connection.', 'bad')}>Bad news</Button>
          </div>
        </Section>

        <Drawer
          open={open}
          title="Add a book"
          onClose={() => setOpen(false)}
          onSubmit={save}
          footer={<><Button variant="primary" type="submit">Add book</Button><Button onClick={() => setOpen(false)}>Cancel</Button></>}
        >
          {failed && <Notice tone="bad">Give the book a title first.</Notice>}
          <Field label="Title" value={name} onChange={(event) => setName(event.target.value)} />
          <Field label="Class" as="select"><option>Form 3</option><option>Grade 8</option></Field>
        </Drawer>
      </main>
    </div>
  );
}
