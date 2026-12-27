import { useState } from 'react';
import { useNavigate } from 'react-router';
import { ArrowLeft, BookCopy, BookOpen, BookX, CircleMinus, Coins, PackagePlus, PenLine, SearchX, Tag } from 'lucide-react';
import '../../components/finance/finance.css';
import '../../components/library/library.css';
import Listing from '../../components/common/Listing';
import { Facts } from '../../components/common/Paper';
import SheetButtons from '../../components/common/SheetButtons';
import CopyWindow, { PutBackWindow } from '../../components/library/CopyWindow';
import { Due } from '../../components/library/Missing';
import ReceiveWindow from '../../components/library/ReceiveWindow';
import TakeOutWindow from '../../components/library/TakeOutWindow';
import ReaderWindow from '../../components/library/ReaderWindow';
import TitleWindow from '../../components/library/TitleWindow';
import { classesOf, books, byNumber, CONDITIONS, KINDS, MOVES, placeOf, runs, SOURCES, STATES, total } from '../../lib/library';
import { className, count, inWords, kes, longDate, money, subjectName } from '../../lib/format';
import { dueInWords, placeOfReader, readerId } from '../../lib/lending';
import { printList, shortDay } from '../../lib/printLibrary';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { together, useLoad } from '../../lib/useLoad';
import { useTitles } from '../../lib/useTitles';
import { useWanted } from '../../lib/useWanted';
import { addressOf } from '../../modules';
import { PageLink } from '../../shell/Menus';
import { Badge, Button, EmptyState, Notice, Section, StatTile, Table, useAsk, useToast, Waiting } from '../../ui';

const isHere = (copy) => copy.state === 'in' || copy.state === 'out';
const SHOW = {
  here: { name: 'In stock', test: isHere, none: 'There are no books of this title now.' },
  unmarked: { name: 'Number still to write in it', test: (one) => isHere(one) && !one.is_marked, none: 'The numbers are in all the books.' },
  out: { name: 'Given out', test: (one) => one.state === 'out', none: 'Nobody has a book of this title.' },
  worn: { name: 'Worn', test: (one) => isHere(one) && one.condition === 'worn', none: 'No book is worn.' },
  left: { name: 'Lost, missing or taken out', test: (one) => !isHere(one), none: 'No book was lost, is missing or was taken out.' },
  all: { name: 'All that ever came' },
};
const printCopies = ({ school, logo, title, rows }) => printList({
  school, logo, title: `The books of ${title.name}`, about: `${[KINDS[title.kind].name, placeOf(title), title.author].filter(Boolean).join(', ')}. ${books(rows.length)}.`, rows, isCounted: true, isLong: true,
  columns: [
    { label: 'Number', is: 'code', value: (one) => one.number },
    { label: 'Came', value: (one) => (one.came?.is_opening ? 'Before the app' : shortDay(one.came?.day)) },
    { label: 'Where from', value: (one) => SOURCES[one.came?.source] },
    { label: 'By', isSpare: true, value: (one) => one.came?.from_whom },
    { label: 'Delivery', is: 'code', value: (one) => one.came?.receipt_no },
    { label: 'How it is', value: (one) => CONDITIONS[one.condition] },
    { label: 'Where it is', value: (one) => (one.reader ? one.reader.name : STATES[one.state].name), under: (one) => one.reader && [placeOfReader(one.reader), `since ${shortDay(one.reader.given_on)}`, dueInWords(one.reader)].filter(Boolean).join(', ') },
    { label: 'Number is in it', value: (one) => (one.is_marked ? 'Yes' : 'Not yet') },
  ],
});
const HEADINGS = ['Number', 'Came', 'Where from', 'How it is', 'Where it is', 'Who has it', 'Class or role', 'Due back', 'Number is in it'];

// One title of the library: what it is, every copy of it and who has it, and what happened to them.
export default function Title({ about, ...props }) {
  return <OneTitle key={about.title} id={about.title} {...props} />;
}

const LOOKS_LIKE_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function OneTitle({ id, school, access }) {
  const list = useTitles(school.id, { subjects: true, logo: true });
  const title = list.title(id);
  const [inside, setInside] = useState(null);
  const past = useLoad(LOOKS_LIKE_ID.test(id) && title ? id : null, async () => {
    const [copies, history, readers, counted] = await Promise.all([
      get(supabase.from('library_copies').select('id, number, is_marked, condition, state, receipt_id').eq('title_id', id)),
      get(supabase.rpc('get_library_history', { p_title_id: id })),
      get(supabase.rpc('get_library_readers', { p_title_id: id })),
      get(supabase.rpc('get_library_counted', { p_title_id: id })),
    ]);
    const receipts = new Map(history.filter((one) => one.receipt_id).map((one) => [one.receipt_id, one]));
    // Stock counts stand among them. What a count changed has a line of its own, on the same day.
    const all = [...history, ...counted.map((one) => ({ ...one, kind: 'counted', change: 0, quantity: one.counted }))].sort((a, b) => b.day.localeCompare(a.day) || b.at.localeCompare(a.at));
    return { history: all, copies: copies.map((copy) => ({ ...copy, came: receipts.get(copy.receipt_id), reader: readers[copy.id] })).sort(byNumber) };
  }, setInside);
  const load = together(list.load, past);
  const refresh = () => Promise.all([list.refresh(), past.reload()]);
  const back = <PageLink page={access.find('library-titles')} className="lb-back"><ArrowLeft size={18} />All titles</PageLink>;

  if (list.titles && !title) {
    return (
      <div className="ui lb-title" data-department="library">
        {back}
        <h1 className="ui-page-title" tabIndex={-1}>Title</h1>
        <EmptyState icon={SearchX} title="This title is not here">It was removed, or the address is not complete.</EmptyState>
      </div>
    );
  }
  return (
    <div className="ui lb-title" data-department="library">
      {back}
      {!title && <h1 className="ui-page-title" tabIndex={-1}>Title</h1>}
      {load.status === 'failed' && <Waiting failed onRetry={load.reload}>{inside ? 'The page did not load again, so what you see may be old.' : 'This title did not load.'}</Waiting>}
      {title && <Inside {...{ title, list, school, access, inside, refresh }} isLoading={!inside && load.status !== 'failed'} />}
      {!title && load.status !== 'failed' && <Waiting label="Loading the title" rows={6} />}
    </div>
  );
}

function Inside({ title, list, school, access, inside, isLoading, refresh }) {
  const say = useToast();
  const ask = useAsk();
  const navigate = useNavigate();
  const [problem, setProblem] = useState('');
  const [window, setWindow] = useState({ turn: 0 });
  const show = (what, copy) => setWindow((was) => ({ turn: was.turn + 1, what, copy, isOpen: true }));
  const hide = () => setWindow((was) => ({ ...was, isOpen: false }));
  const mayEdit = access.can('library.edit');
  const maySetUp = access.can('library.setup');
  const copies = inside?.copies || [];
  const history = inside?.history || [];

  // Search, and a scanner on the Titles page, open one book of it.
  const [wanted, opened] = useWanted('copy');
  if (wanted && inside) {
    opened();
    const copy = copies.find((one) => one.number.toUpperCase() === wanted.copy.toUpperCase());
    if (copy) show('copy', copy); else setProblem(`This title has no book with number ${wanted.copy}.`);
  }

  const act = async (query, done) => {
    setProblem('');
    try {
      await get(query);
      await refresh();
      say(done);
      return true;
    } catch (error) {
      setProblem(saveProblem(error));
      return false;
    }
  };
  const stopOrStart = async () => {
    const isStop = title.is_active;
    if (isStop && !await ask({ title: `Stop using “${title.name}”?`, action: 'Stop using it', body: 'It can no longer be chosen when books come in. Its books and its history stay, and you can start using it again.' })) return;
    await act(supabase.rpc('save_library_title', { p_school_id: school.id, p_id: title.id, p_values: { ...title, is_active: !isStop } }), isStop ? 'This title is no longer used.' : 'This title is in use again.');
  };
  const remove = async () => {
    if (!await ask({ title: `Remove “${title.name}”?`, action: 'Remove', danger: true, body: 'It never had any books, so nothing else is lost.' })) return;
    setProblem('');
    try {
      await get(supabase.rpc('remove_library_title', { p_id: title.id }));
      say('The title is removed.');
      navigate(addressOf(access.find('library-titles')));
    } catch (error) {
      setProblem(saveProblem(error));
    }
  };
  const mark = async () => {
    if (!await ask({ title: 'Are the numbers in the books?', action: 'Yes, in all of them', body: `This says that the number is written in ${title.unmarked === 1 ? 'the book' : `all ${books(title.unmarked)}`} that had none yet. For one book only, press its number in the list.` })) return;
    await act(supabase.rpc('change_library_copies', { p_title_id: title.id, p_copy_ids: null, p_is_marked: true, p_condition: null }), 'Noted: the numbers are in the books.');
  };

  const cameIn = total(history.filter((one) => one.kind === 'received'), (one) => one.quantity);
  const bySource = Object.entries(SOURCES).map(([key, name]) => [copies.filter((one) => isHere(one) && one.came?.source === key).length, name]).filter(([n]) => n);
  return (
    <>
      <header className="lb-head">
        <span className="lb-cover" aria-hidden="true"><BookOpen size={26} /></span>
        <div>
          <h1 className="ui-page-title" tabIndex={-1}>{title.name}</h1>
          <p>{[KINDS[title.kind].name, subjectName(title.subject), classesOf(title)].filter(Boolean).join(', ')}{title.author && <><br />{title.author}</>}</p>
          {!title.is_active && <Badge>No longer used</Badge>}
        </div>
        {inside && (mayEdit || maySetUp) && (
          <div className="ui-actions">
            {mayEdit && title.is_active && <Button icon={PackagePlus} variant="primary" onClick={() => show('receive')}>Record books</Button>}
            {maySetUp && title.shelf_count > 0 && <Button icon={CircleMinus} onClick={() => show('takeOut')}>Take books out</Button>}
            {mayEdit && <Button icon={PenLine} onClick={() => show('change')}>Change</Button>}
          </div>
        )}
      </header>
      {problem && <Notice tone="bad">{problem}</Notice>}

      <div className="ui-tiles">
        <StatTile icon={BookCopy} label="In stock" value={title.stock} note={title.out ? `${title.shelf_count} on the shelf, ${title.out} given out` : title.stock ? 'all on the shelf' : 'no books now'} />
        <StatTile icon={PackagePlus} label="Ever came in" value={inside ? cameIn : null} />
        <StatTile icon={BookX} label="Left" value={title.left} note={title.left ? 'lost, missing or taken out' : 'none so far'} />
        <StatTile icon={Coins} label="Price of a new one" value={title.price === null ? null : kes(title.price)} note={title.price === null ? 'not filled in yet' : undefined} />
      </div>

      <Facts facts={[['Publisher', title.publisher], ['Edition', title.edition], ['Published in', title.published_year], ['ISBN', title.isbn], ['Call number', title.call_number], ['Shelf', title.shelf], ['Notes', title.notes]]} />

      {isLoading ? <Waiting label="Loading the books" rows={5} /> : inside && (
        <>
          {title.unmarked > 0 && mayEdit && (
            <Notice action={<Button small onClick={mark}>The numbers are in the books</Button>}>
              {title.unmarked === title.stock ? 'The numbers are not written in the books yet' : `${count(title.unmarked, 'book has', 'books have')} no number written in yet`}. Without it nobody can tell which book a learner has.
            </Notice>
          )}
          <Listing
            title="The books" label="The books of this title" rows={copies} placeholder="Number, or who has it" textOf={(one) => `${one.number} ${one.reader ? `${one.reader.name} ${placeOfReader(one.reader)}` : ''}`} filter={{ label: 'Show', start: 'here', options: SHOW }}
            describe={(rows) => `${books(rows.length)}${bySource.length && rows.length === title.stock ? `: ${inWords(bySource.map(([n, name]) => `${n} ${name === SOURCES.ministry ? `from the ${name}` : name === SOURCES.unknown ? 'from an unknown source' : name[0].toLowerCase() + name.slice(1)}`), 4)}` : ''}.`}
            actions={(rows) => copies.length > 0 && <SheetButtons school={school} disabled={!rows.length} sheet={() => ({ title: `The books of ${title.name}`, name: `Books of ${title.name}`, headings: HEADINGS, rows: rows.map((one) => [one.number, one.came?.day, SOURCES[one.came?.source], CONDITIONS[one.condition], STATES[one.state].name, one.reader?.name, one.reader && (one.reader.is_staff ? placeOfReader(one.reader) : className(one.reader.level_id, one.reader.stream)), one.reader?.due_on, one.is_marked ? 'Yes' : 'No']), onPrint: () => printCopies({ school, logo: list.logo, title, rows }) })} />}
            empty={{ icon: BookCopy, title: 'No books of this title yet', text: mayEdit ? 'Press “Record books” when they come, or to count those that are here already.' : 'None were recorded yet.' }}
            columns={[
              { key: 'number', label: 'Number', render: (one) => <><button type="button" className="ui-link lb-number" onClick={() => show('copy', one)}>{one.number}</button>{isHere(one) && !one.is_marked && <span className="ui-small"><Tag size={13} aria-hidden="true" /> Not written in it yet</span>}</> },
              { key: 'came', label: 'Came', isWide: true, render: (one) => (one.came ? <>{one.came.is_opening ? 'Before the app' : longDate(one.came.day)}<span className="ui-small">{one.came.from_whom || (one.came.source !== 'unknown' && SOURCES[one.came.source])}</span></> : '–') },
              { key: 'condition', label: 'How it is', isWide: true, render: (one) => CONDITIONS[one.condition] },
              { key: 'state', label: 'Where it is', render: (one) => (one.reader ? <>{mayEdit && readerId(one.reader) ? <button type="button" className="ui-link" onClick={() => show('reader', one)}>{one.reader.name}</button> : one.reader.name}<span className="ui-small">{placeOfReader(one.reader)}</span><Due loan={one.reader} /></> : <Badge tone={STATES[one.state].tone}>{STATES[one.state].name}</Badge>) },
            ]}
          />
          <Section title="What happened to them">
            {!history.length ? <p>Nothing yet.</p> : (
              <Table
                label="What happened to them" rows={history} most={12}
                columns={[
                  { key: 'what', label: 'What', render: (one) => (
                    <>
                      {one.receipt_id ? <PageLink page={access.find('library-received')} open={{ receipt: one.receipt_id }} className="ui-link">{one.is_opening ? 'Here before the app' : MOVES.received}</PageLink> : one.kind === 'counted' ? <PageLink page={access.find('library-count')} open={{ count: one.id }} className="ui-link">Counted</PageLink> : MOVES[one.kind]}
                      <span className="ui-small">{one.receipt_id ? [one.receipt_no, one.from_whom || SOURCES[one.source]].join(', ') : one.kind === 'counted' ? `${one.name}: ${one.counted} of ${one.expected}` : one.reason}</span>
                      <span className="ui-small ui-phone-only">{longDate(one.day)}</span>
                    </>
                  ) },
                  { key: 'numbers', label: 'Numbers', isWide: true, render: (one) => (one.numbers ? <span className="lb-number">{inWords(runs(one.numbers), 4)}</span> : '–') },
                  { key: 'day', label: 'Day', isWide: true, render: (one) => <>{longDate(one.day)}<span className="ui-small">{one.who}</span></> },
                  { key: 'change', label: 'Books', align: 'right', render: (one) => (one.change ? <span className={one.change < 0 ? 'lb-minus' : 'lb-plus'}>{one.change < 0 ? '−' : '+'}{money(Math.abs(one.change))}</span> : money(one.quantity)) },
                ]}
              />
            )}
          </Section>
          {mayEdit && (
            <div className="ui-actions">
              <Button variant="quiet" onClick={stopOrStart}>{title.is_active ? 'Stop using this title' : 'Use this title again'}</Button>
              {!history.length && <Button variant="quiet" onClick={remove}>Remove it</Button>}
            </div>
          )}
        </>
      )}

      {window.what === 'change' && <TitleWindow key={window.turn} open={window.isOpen} {...{ title, list, school }} onClose={hide} onSaved={hide} />}
      {window.what === 'receive' && <ReceiveWindow key={window.turn} open={window.isOpen} {...{ list, school }} titleId={title.id} onClose={hide} onSaved={async () => { hide(); await refresh(); }} />}
      {window.what === 'takeOut' && <TakeOutWindow key={window.turn} open={window.isOpen} {...{ title, copies }} copy={window.copy} onClose={hide} onSaved={refresh} />}
      {window.what === 'copy' && <CopyWindow key={window.turn} open={window.isOpen} {...{ title, access }} copy={window.copy} onTakeOut={() => show('takeOut', window.copy)} onPutBack={() => show('putBack', window.copy)} onReader={() => show('reader', window.copy)} onClose={hide} onSaved={refresh} />}
      {window.what === 'reader' && <ReaderWindow key={window.turn} open={window.isOpen} id={readerId(window.copy.reader)} isStaff={window.copy.reader.is_staff} {...{ school, access }} onClose={hide} onChanged={refresh} />}
      {window.what === 'putBack' && <PutBackWindow key={window.turn} open={window.isOpen} {...{ title }} copy={window.copy} onClose={hide} onSaved={refresh} />}
    </>
  );
}
