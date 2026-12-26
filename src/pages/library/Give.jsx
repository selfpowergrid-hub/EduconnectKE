import { useMemo, useState } from 'react';
import { BookUp, Printer, Users } from 'lucide-react';
import '../../components/library/library.css';
import ClassPick from '../../components/library/ClassPick';
import GiveWindow from '../../components/library/GiveWindow';
import TakersWindow from '../../components/library/TakersWindow';
import WhoGetsWindow from '../../components/library/WhoGetsWindow';
import { count, dayOf, inWords, longDate, money, subjectName } from '../../lib/format';
import { books as booksIn } from '../../lib/library';
import { printIssueList } from '../../lib/printLibrary';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { givenBy, planClass } from '../../lib/textbooks';
import { useClassBooks } from '../../lib/useClassBooks';
import { useTitles } from '../../lib/useTitles';
import { useUnsaved } from '../../lib/useUnsaved';
import { PageLink } from '../../shell/Menus';
import { Button, EmptyState, Field, Notice, Section, Table, useAsk, useToast, Waiting } from '../../ui';

const NOTHING = { ticked: [], drafts: {} };

// Library, Give to a class: the books of a class, who needs them, and which book each learner gets.
export default function Give({ school, access }) {
  const say = useToast();
  const ask = useAsk();
  const today = dayOf();
  const [day, setDay] = useState(today);
  const list = useTitles(school.id, { logo: true });
  const books = useClassBooks({ school, list, day });
  const { klass, name, load } = books;
  const [draft, setDraft] = useState(NOTHING); // what is chosen here, and not given yet
  const [given, setGiven] = useState(null); // what was given a moment ago
  const [problem, setProblem] = useState('');
  const [window, setWindow] = useState({ turn: 0 });
  const show = (what, id) => setWindow((was) => ({ turn: was.turn + 1, what, id, isOpen: true }));
  const hide = () => setWindow((was) => ({ ...was, isOpen: false }));

  const ticked = useMemo(() => new Set(draft.ticked), [draft.ticked]);
  const plan = useMemo(() => klass && planClass(klass, { ticked, drafts: draft.drafts }), [klass, ticked, draft.drafts]);
  const rows = klass ? klass.titles.map((one) => plan.get(one.id)) : [];
  const chosen = rows.filter((one) => ticked.has(one.id));
  const many = givenBy(chosen);
  const sharing = chosen.flatMap((one) => one.shares).length;
  const mayLeave = useUnsaved(chosen.length > 0);
  const isDay = !!day && day <= today;

  const choose = async (values) => {
    if (!await mayLeave()) return;
    setDraft(NOTHING);
    setGiven(null);
    setProblem('');
    books.pick(values);
  };
  const tick = (ids) => { setDraft((was) => ({ ...was, ticked: ids })); setGiven(null); };
  const change = (id, values) => setDraft((was) => ({ ...was, drafts: { ...was.drafts, [id]: values } }));
  const open = () => {
    const bad = chosen.find((one) => one.wrong.length);
    if (bad) show('who', bad.id); else show('give');
  };
  const done = async (batch) => {
    await books.refresh();
    setGiven({ id: batch, many, sharing, titles: chosen.map((one) => one.id), day });
    setDraft(NOTHING);
    hide();
  };
  const print = () => {
    const isOpen = printIssueList({ school, logo: list.logo, klass, name, titles: klass.titles.filter((one) => given.titles.includes(one.id)), about: `Given on ${longDate(given.day)}.` });
    if (!isOpen) say('The browser did not open the window to print. Allow pop-up windows for this page, then press Print again.', 'bad');
  };
  const undo = async () => {
    const words = given.many ? { title: `Undo giving ${booksIn(given.many)}?`, body: `They are on the shelf again, as if they had never been given to ${name}.` } : { title: 'Undo the sharing?', body: `${count(given.sharing, 'learner')} of ${name} will read with nobody again.` };
    if (!await ask({ ...words, action: 'Undo', danger: true })) return;
    setProblem('');
    try {
      await get(supabase.rpc('cancel_library_loans', { p_school_id: school.id, p_loan_ids: null, p_batch_id: given.id }));
      setGiven(null);
      say(given.many ? 'Undone. The books are on the shelf again.' : 'Undone. They no longer share.');
    } catch (error) {
      setProblem(saveProblem(error));
    }
    await books.refresh();
  };

  const ready = rows.filter((one) => one.lines.length);
  const isAll = ready.length > 0 && ready.every((one) => ticked.has(one.id));
  const about = (one) => [one.title.kind === 'set_book' && 'Set book', subjectName(one.title.subject), one.title.author].filter(Boolean).join(', ');
  const takersOf = (one) => (one.subject?.is_choice ? one.takers + one.likely : klass.learners.length);
  const isUnknown = (one) => one.subject?.is_choice && !one.takers && !one.likely;
  const columns = [
    { key: 'title', label: 'Title', render: (one) => (
      <div className="lb-give">
        <label className="lb-tick">
          <input type="checkbox" checked={ticked.has(one.id)} disabled={!one.lines.length && !one.shares.length && !ticked.has(one.id)} onChange={(event) => tick(event.target.checked ? [...draft.ticked, one.id] : draft.ticked.filter((id) => id !== one.id))} />
          <span><strong>{one.title.name}</strong><span className="ui-small">{about(one)}</span></span>
        </label>
        <span className="lb-give-more">
          {isUnknown(one) ? <span className="ui-warn">Nobody has said who takes it.</span> : <button type="button" className="ui-link" onClick={() => show('who', one.id)}>Who gets which<span className="sr-only"> of {one.title.name}</span></button>}
          {one.subject?.is_choice && <button type="button" className="ui-link" onClick={() => show('takers', one.subject.id)}>Who takes it<span className="sr-only">: {subjectName(one.subject.name)}</span></button>}
          <span className="ui-small ui-phone-only">{takersOf(one)} take it, {one.have} {one.have === 1 ? 'has' : 'have'} it</span>
        </span>
      </div>
    ) },
    { key: 'takes', label: 'Take it', isWide: true, align: 'right', render: (one) => (isUnknown(one) ? '–' : <>{takersOf(one)}{one.likely > 0 && <span className="ui-small">{one.likely === takersOf(one) ? 'from the marks' : `${one.likely} from the marks`}</span>}</>) },
    { key: 'have', label: 'Have it', isWide: true, align: 'right', render: (one) => <>{one.have || '–'}{one.sharing > 0 && <span className="ui-small">{one.sharing} {one.sharing === 1 ? 'shares' : 'share'}</span>}</> },
    { key: 'give', label: 'To give', align: 'right', render: (one) => <strong>{one.lines.length || '–'}</strong> },
    { key: 'shelf', label: 'On the shelf', align: 'right', render: (one) => <>{money(one.numbers.length)}{one.short > 0 && <span className="ui-small lb-few">{one.short} too few</span>}</> },
  ];
  const isNobody = klass && !klass.learners.length;
  const opened = window.what === 'who' ? plan?.get(window.id) : null;
  const subject = window.what === 'takers' && klass?.subjects.find((one) => one.id === window.id); // none any more in another class
  return (
    <div className="ui ui-page" data-department="library">
      <ClassPick {...{ school, books }} onPick={choose}>
        <Field label="Day" type="date" max={today} value={day} error={isDay ? undefined : day ? 'This day is still to come.' : 'Choose the day.'} onChange={(event) => setDay(event.target.value)} />
      </ClassPick>
      {problem && <Notice tone="bad">{problem}</Notice>}
      {given && klass && (
        <Notice tone="good" action={<span className="ui-actions"><Button small icon={Printer} onClick={print}>Print the list</Button><Button small onClick={undo}>Undo</Button></span>}>
          {given.many ? `${booksIn(given.many)} ${given.many === 1 ? 'is' : 'are'} with ${name} now` : `${count(given.sharing, 'learner')} of ${name} ${given.sharing === 1 ? 'reads' : 'read'} with someone else now`}: {inWords(given.titles.map(klass.shortName), 5)}.
        </Notice>
      )}
      {!klass ? <Waiting label="Loading the class" rows={8} failed={load.status === 'failed'} onRetry={load.reload}>The class did not load.</Waiting>
        : isNobody ? <EmptyState icon={Users} title={`${name} has no learners`}>Choose another class.</EmptyState>
        : !rows.length ? (
          <EmptyState icon={BookUp} title={`There are no textbooks for ${name} yet`} action={<PageLink page={access.find('library-titles')} className="ui-button ui-button-primary">Open the titles</PageLink>}>
            Add them in Titles, and tick this class. The books that you record there can then be given here.
          </EmptyState>
        ) : (
          <Section
            title={`${name}, ${count(klass.learners.length, 'learner')}`} description="Tick the books that you give now. The app chooses the numbers, and you can change them."
            actions={ready.length > 1 && <Button small onClick={() => tick(isAll ? [] : ready.map((one) => one.id))}>{isAll ? 'Untick all' : 'Tick all'}</Button>}
          >
            {load.status === 'failed' && <Notice tone="warn" action={<Button small onClick={books.refresh}>Try again</Button>}>The figures did not load again, so they may be old.</Notice>}
            <Table label={`Books for ${name}`} rows={rows} columns={columns} />
          </Section>
        )}
      {chosen.length > 0 && (
        <div className="ui-savebar">
          <Button variant="primary" disabled={!isDay || (!many && !chosen.some((one) => one.shares.length || one.wrong.length))} onClick={open}>{many ? `Give ${booksIn(many)}` : 'Give'}</Button>
          <Button onClick={() => setDraft(NOTHING)}>Start again</Button>
          <span className="ui-warn">{count(chosen.length, 'title')}, not given yet</span>
        </div>
      )}
      {opened && <WhoGetsWindow key={window.turn} open={window.isOpen} {...{ klass, name }} one={opened} draft={draft.drafts[opened.id]} onChange={(values) => change(opened.id, values)} onClose={hide} onTick={ticked.has(opened.id) ? null : () => { tick([...draft.ticked, opened.id]); hide(); }} />}
      {subject && <TakersWindow key={window.turn} open={window.isOpen} {...{ school, klass, name }} year={books.year} subject={subject} onClose={hide} onSaved={books.refresh} />}
      {window.what === 'give' && <GiveWindow key={window.turn} open={window.isOpen} {...{ school, name, day, chosen }} onRefresh={books.refresh} onClose={hide} onSaved={done} />}
    </div>
  );
}
