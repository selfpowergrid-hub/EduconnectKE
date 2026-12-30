import { useState } from 'react';
import { useNavigate } from 'react-router';
import { BookCopy, FileUp, Plus, ScanBarcode } from 'lucide-react';
import '../../components/finance/finance.css';
import '../../components/library/library.css';
import Listing from '../../components/common/Listing';
import SheetButtons from '../../components/common/SheetButtons';
import ImportTitles from '../../components/library/ImportTitles';
import TitleWindow from '../../components/library/TitleWindow';
import { className, count, money, subjectName } from '../../lib/format';
import { bookClasses, books, classesOf, isSchoolBook, KINDS, placeOf, textOf, total } from '../../lib/library';
import { printList } from '../../lib/printLibrary';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useTitles } from '../../lib/useTitles';
import { useWanted } from '../../lib/useWanted';
import { addressOf } from '../../modules';
import { PageLink } from '../../shell/Menus';
import { Badge, Button, Field, IconButton, Waiting } from '../../ui';

const ALL = 'all';
const SHOW = {
  used: { name: 'In use', test: (one) => one.is_active, none: 'No title is in use.' },
  unpriced: { name: 'Without a price', test: (one) => one.is_active && one.price === null, none: 'Every title has a price.' },
  unmarked: { name: 'Numbers still to write in them', test: (one) => one.unmarked > 0, none: 'The numbers are in all the books.' },
  empty: { name: 'With no books', test: (one) => one.is_active && !one.stock, none: 'There are books of every title.' },
  stopped: { name: 'No longer used', test: (one) => !one.is_active, none: 'Every title is in use.' },
  all: { name: 'All titles' },
};
const HEADINGS = ['Title', 'Author', 'Kind', 'Subject', 'Class', 'Publisher', 'ISBN', 'Shelf', 'Price', 'Books'];
const line = (one) => [one.name, one.author, KINDS[one.kind].name, subjectName(one.subject), classesOf(one), one.publisher, one.isbn, one.shelf, one.price, one.stock];

const printTitles = ({ school, logo, rows }) => {
  const stock = total(rows, (one) => one.stock);
  return printList({
    school, logo, title: 'Titles of the library', about: `${count(rows.length, 'title')}, ${books(stock)} in stock.`, isWide: true, isCounted: true, rows, all: { sum: 'Together', stock },
    columns: [
      { label: 'Title', value: (one) => one.name, under: (one) => one.author },
      { label: 'Kind', value: (one) => KINDS[one.kind].name },
      { label: 'Subject', value: (one) => subjectName(one.subject) },
      { label: 'Class', value: (one) => classesOf(one) },
      { label: 'Publisher', value: (one) => one.publisher, under: (one) => [one.edition, one.published_year].filter(Boolean).join(', ') },
      { label: 'ISBN', is: 'code', value: (one) => one.isbn },
      { label: 'Shelf', value: (one) => one.shelf },
      { label: 'Price (KES)', is: 'num', value: (one) => (one.sum ? null : one.price) },
      { label: 'Books', is: 'num', value: (one) => one.stock },
    ],
  });
};

// Library, Titles: every book of the school, and how many there are of each.
export default function Titles({ school, access }) {
  const list = useTitles(school.id, { subjects: true, logo: true });
  const navigate = useNavigate();
  const page = access.find('library-title');
  const mayEdit = access.can('library.edit');
  const [only, setOnly] = useState({ kind: ALL, level: ALL, subject: ALL });
  const [start, setStart] = useState({ show: 'used', turn: 0 });
  const [window, setWindow] = useState({ turn: 0 });
  const [wanted, opened] = useWanted('show'); // the overview opens the titles without a price
  if (wanted) { opened(); if (SHOW[wanted.show]) { setStart({ show: wanted.show, turn: start.turn + 1 }); setOnly({ kind: ALL, level: ALL, subject: ALL }); } }

  const { titles } = list;
  if (!titles) return <div className="ui ui-page" data-department="library"><Waiting label="Loading the titles" rows={8} failed={list.load.status === 'failed'} onRetry={list.refresh}>The titles did not load.</Waiting></div>;

  const show = (what) => setWindow((was) => ({ turn: was.turn + 1, what, isOpen: true }));
  const hide = () => setWindow((was) => ({ ...was, isOpen: false }));
  const classes = bookClasses(school.schoolType).filter((code) => titles.some((one) => one.level_ids.includes(code)));
  const subjects = [...new Map(titles.filter((one) => one.subject).map((one) => [one.subject.toLowerCase(), one.subject])).values()].sort((a, b) => a.localeCompare(b));
  const kinds = Object.keys(KINDS).filter((kind) => titles.some((one) => one.kind === kind));
  const fits = (one) => (only.kind === ALL || one.kind === only.kind) && (only.level === ALL || one.level_ids.includes(only.level)) && (only.subject === ALL || one.subject?.toLowerCase() === only.subject.toLowerCase());
  const isNarrow = Object.values(only).some((value) => value !== ALL);
  const options = Object.fromEntries(Object.entries(SHOW).map(([key, one]) => [key, { ...one, none: isNarrow ? undefined : one.none, test: (title) => fits(title) && (!one.test || one.test(title)) }]));
  const pick = (key, label, choices) => choices.length > 1 && (
    <Field as="select" label={label} value={only[key]} onChange={(event) => setOnly({ ...only, [key]: event.target.value })}>
      <option value={ALL}>All</option>
      {choices.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
    </Field>
  );

  return (
    <div className="ui ui-page" data-department="library">
      {list.load.status === 'failed' && <Waiting failed onRetry={list.refresh}>The titles did not load again, so what you see may be old.</Waiting>}
      <Listing
        key={start.turn} isMany title="Titles" rows={titles} placeholder="Title, author or ISBN" textOf={textOf} filter={{ label: 'Show', start: start.show, options }}
        describe={(rows) => `${count(rows.length, 'title')}, ${books(total(rows, (one) => one.stock))} in stock.`}
        actions={(rows) => (
          <>
            {mayEdit && <Button icon={Plus} variant="primary" onClick={() => show('add')}>Add a title</Button>}
            {mayEdit && <Button icon={FileUp} onClick={() => show('import')}>Import from Excel</Button>}
            {titles.length > 0 && <SheetButtons school={school} disabled={!rows.length} sheet={() => ({ title: 'Titles of the library', name: 'Library titles', headings: HEADINGS, rows: rows.map(line), onPrint: () => printTitles({ school, logo: list.logo, rows }) })} />}
          </>
        )}
        empty={{ icon: BookCopy, title: 'No titles yet', text: mayEdit ? 'Bring in a list from Excel with how many there are of each, or add the titles one by one.' : 'The librarian has not added any books yet.' }}
        columns={[
          { key: 'name', label: 'Title', render: (one) => <><PageLink page={page} open={{ title: one.id }} className="ui-link">{one.name}</PageLink><span className="ui-small">{one.author}{one.author && <span className="ui-phone-only">, </span>}<span className="ui-phone-only">{placeOf(one) || KINDS[one.kind].name}</span></span></> },
          { key: 'place', label: 'For', isWide: true, render: (one) => <>{(isSchoolBook(one) ? subjectName(one.subject) : one.subject) || '–'}<span className="ui-small">{classesOf(one)}</span></> },
          { key: 'kind', label: 'Kind', isWide: true, render: (one) => KINDS[one.kind].name },
          { key: 'price', label: 'Price', isWide: true, align: 'right', render: (one) => (one.price === null ? '–' : money(one.price)) },
          { key: 'stock', label: 'Books', align: 'right', render: (one) => <><strong>{money(one.stock)}</strong>{!one.is_active && <span className="fi-under"><Badge>No longer used</Badge></span>}</> },
        ]}
      >
        {pick('kind', 'Kind', kinds.map((kind) => [kind, KINDS[kind].many]))}
        {pick('level', 'Class', classes.map((code) => [code, className(code)]))}
        {pick('subject', 'Subject', subjects.map((name) => [name, subjectName(name)]))}
        <FindBook schoolId={school.id} onFound={(copy) => navigate(addressOf(page, { title: copy.title_id, copy: copy.number }))} />
      </Listing>
      {window.what === 'add' && <TitleWindow key={window.turn} open={window.isOpen} {...{ list, school }} onClose={hide} onSaved={(id) => navigate(addressOf(page, { title: id }))} />}
      {window.what === 'import' && <ImportTitles key={window.turn} open={window.isOpen} {...{ list, school }} onClose={hide} />}
    </div>
  );
}

// Opens one book by the number in it. A scanner types the number and presses Enter.
function FindBook({ schoolId, onFound }) {
  const [number, setNumber] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const find = async (event) => {
    event.preventDefault();
    const typed = number.trim();
    if (!typed || busy) return;
    setBusy(true);
    setProblem('');
    try {
      const exact = typed.replace(/[\\%_*]/g, '\\$&');
      const [copy] = await get(supabase.from('library_copies').select('id, number, title_id').eq('school_id', schoolId).ilike('number', exact).limit(1));
      if (copy) { onFound(copy); return; }
      setProblem(`No book has number ${typed}.`);
    } catch (error) {
      setProblem(saveProblem(error));
    }
    setBusy(false);
  };
  return (
    <form className="lb-find ui-filter-long" onSubmit={find}>
      <Field label="Number of a book" placeholder="Type or scan it" autoComplete="off" value={number} error={problem} onChange={(event) => { setNumber(event.target.value); setProblem(''); }} />
      <IconButton icon={ScanBarcode} type="submit" label="Open this book" disabled={busy || !number.trim()} />
    </form>
  );
}
