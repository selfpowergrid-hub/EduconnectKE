import { useMemo, useRef, useState } from 'react';
import { BookDown, Check, CircleCheckBig, Recycle, ScanBarcode, SearchX, Users, X } from 'lucide-react';
import '../../components/library/library.css';
import ClassPick from '../../components/library/ClassPick';
import { Due } from '../../components/library/Missing';
import ReaderWindow from '../../components/library/ReaderWindow';
import { count, dayOf, inWords } from '../../lib/format';
import { books as booksIn, ENDS, finder, STATES } from '../../lib/library';
import { placeOfReader } from '../../lib/lending';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useClassBooks } from '../../lib/useClassBooks';
import { useSendId } from '../../lib/useSendId';
import { useTitles } from '../../lib/useTitles';
import { useUnsaved } from '../../lib/useUnsaved';
import { useWanted } from '../../lib/useWanted';
import { PageLink } from '../../shell/Menus';
import { Button, EmptyState, Field, Notice, Section, useAsk, useToast, Waiting } from '../../ui';

const ALL = 'all';
const LENT = 'lent';
const booksOfClass = (n) => count(n, 'textbook');
const SIGNS = { returned: Check, lost: X, worn_out: Recycle };
const TONES = { returned: 'good', lost: 'bad', worn_out: 'neutral' };

// Library, Take back: the books that the learners of a class have, ticked when they come back.
export default function TakeBack({ school, access }) {
  const say = useToast();
  const ask = useAsk();
  const today = dayOf();
  const [day, setDay] = useState(today);
  const list = useTitles(school.id);
  const books = useClassBooks({ school, list, day: today, first: 'books' });
  const { klass, name, load } = books;
  const [show, setShow] = useState({ find: '', title: ALL });
  const [how, setHow] = useState('returned'); // what pressing a book says
  const [marks, setMarks] = useState({}); // loan: how it ends. Not saved yet
  const [guests, setGuests] = useState([]); // books of learners in other classes, found by number
  const [scan, setScan] = useState({ text: '', busy: false, says: null });
  const [idFor, arrived] = useSendId();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [done, setDone] = useState(null); // what was taken back a moment ago
  const [reader, setReader] = useState({ turn: 0 });
  const box = useRef(null);

  const openReader = (id, isStaff = false) => setReader((was) => ({ turn: was.turn + 1, id, isStaff, isOpen: true }));
  const [wanted, opened] = useWanted('reader');
  if (wanted) { opened(); openReader(wanted.reader); }

  const clear = () => { setMarks({}); setGuests([]); setProblem(''); };
  const choose = async (values) => {
    if (!await mayLeave()) return;
    clear();
    setDone(null);
    setScan({ text: '', busy: false, says: null });
    setShow({ find: '', title: ALL });
    books.pick(values);
  };
  // Pressed once more, it is not ticked any longer.
  const mark = (id) => { setProblem(''); setMarks(({ [id]: was, ...rest }) => (was === how ? rest : { ...rest, [id]: how })); };

  const loans = useMemo(() => (klass ? [...klass.loans, ...klass.lent].map((one) => ({ ...one, learner: klass.learner(one.student_id) })) : []), [klass]);
  const find = useMemo(() => finder([...loans, ...guests]), [loans, guests]);
  // A book that came back in the meantime, in the window of the learner, is no longer ticked.
  const marked = klass ? [...loans, ...guests].filter((one) => marks[one.id]).map((one) => one.id) : Object.keys(marks);
  const mayLeave = useUnsaved(marked.length > 0);
  const nameOfBook = (loan) => loan.title || klass.shortName(loan.title_id);
  const tick = (loan) => { setMarks((was) => ({ ...was, [loan.id]: how })); setProblem(''); return { tone: TONES[how], text: `${loan.number}, ${nameOfBook(loan)}, of ${loan.learner.name}: ${ENDS[how].name.toLowerCase()}.` }; };

  // A number, typed or scanned. Also one of a learner in another class.
  const look = async (event) => {
    event.preventDefault();
    const text = scan.text.trim();
    if (!text || scan.busy) return;
    const say2 = (says, rest = '') => { setScan({ text: rest, busy: false, says }); box.current?.querySelector('input')?.focus(); };
    const some = find(text);
    if (some.length === 1) { say2(tick(some[0])); return; }
    if (some.length > 1) { say2({ tone: 'warn', text: `${some.length} books end with ${text}. Type all of the number.` }, scan.text); return; }
    setScan((was) => ({ ...was, busy: true, says: null }));
    try {
      const { books: found } = await get(supabase.rpc('find_in_library', { p_school_id: school.id, p_text: text }));
      const out = found.filter((one) => one.loan_id);
      if (out.length === 1) {
        const [one] = out;
        const guest = { id: one.loan_id, number: one.number, title_id: one.title_id, title: one.title, given_on: one.given_on, due_on: one.due_on, learner: { id: one.student_id || one.staff_id, isStaff: one.is_staff, name: one.name, place: placeOfReader(one) } };
        setGuests((was) => [...was, guest]);
        say2(tick(guest));
      } else if (found.length === 1) say2({ tone: 'warn', text: `Nobody has ${found[0].number}, “${found[0].title}”. ${{ in: 'It is on the shelf', lost: 'It was lost', missing: 'It was missing in a stock count', gone: 'It was taken out of the stock' }[found[0].state] || STATES[found[0].state].name}.` });
      else say2({ tone: 'warn', text: found.length ? `${found.length} books end with ${text}. Type all of the number.` : `There is no book with number ${text}.` }, scan.text);
    } catch (error) {
      console.error('The number was not looked up:', error);
      say2({ tone: 'bad', text: 'The number could not be looked up. Check your internet connection, then try again.' }, scan.text);
    }
  };

  const save = async () => {
    const lost = marked.filter((id) => marks[id] === 'lost').length;
    if (lost && !await ask({ title: `${booksIn(lost)} lost?`, action: 'Save', body: `${lost === 1 ? 'It leaves' : 'They leave'} the stock, and ${lost === 1 ? 'its learner no longer has it' : 'their learners no longer have them'}. ${lost === 1 ? 'It goes' : 'They go'} to the page Lost books, where you say whether ${lost === 1 ? 'it is' : 'they are'} replaced or paid for.` })) return;
    setBusy(true);
    setProblem('');
    try {
      const lines = marked.map((id) => ({ loan_id: id, how: marks[id] }));
      const answer = await get(supabase.rpc('take_back_library_books', { p_school_id: school.id, p_id: idFor({ day, lines }), p_day: day, p_lines: lines }));
      arrived();
      const text = inWords(Object.keys(ENDS).filter((key) => answer[key]).map((key) => `${booksIn(answer[key])} ${ENDS[key].did}`));
      setDone({ ids: marked, text, lost });
      clear();
      setScan({ text: '', busy: false, says: null });
      await books.refresh();
    } catch (error) {
      if (error.hint === 'changed') { setGuests([]); await books.refresh(); }
      setProblem(saveProblem(error));
    }
    setBusy(false);
  };
  const undo = async () => {
    if (!await ask({ title: `Undo ${booksIn(done.ids.length)}?`, action: 'Undo', body: 'The learners have these books again, as before.' })) return;
    setProblem('');
    try {
      await get(supabase.rpc('reopen_library_loans', { p_school_id: school.id, p_loan_ids: done.ids }));
      setDone(null);
      say('Undone. The learners have these books again.');
    } catch (error) {
      setProblem(saveProblem(error));
    }
    await books.refresh();
  };

  const isDay = !!day && day <= today;
  const titlesOut = klass ? klass.titles.filter((one) => loans.some((loan) => loan.title_id === one.id)) : [];
  const title = titlesOut.some((one) => one.id === show.title) || (show.title === LENT && klass?.lent.length) ? show.title : ALL;
  const words = show.find.toLowerCase().split(/\s+/).filter(Boolean);
  const fits = (learner) => { const text = `${learner.name} ${learner.adm_no || ''}`.toLowerCase(); return words.every((word) => text.includes(word)); };
  const seen = loans.filter((one) => title === ALL || (title === LENT ? one.due_on : one.title_id === title));
  const rows = klass ? klass.learners.filter(fits).map((learner) => ({ learner, loans: seen.filter((one) => one.student_id === learner.id) })).filter((row) => row.loans.length) : [];
  const shown = rows.flatMap((row) => row.loans);
  // Library books come back one at a time. Tick all is for the textbooks, unless only they are shown.
  const texts = shown.filter((one) => title === LENT || !one.due_on);
  const free = texts.filter((one) => !marks[one.id]);
  const holders = new Set(loans.map((one) => one.student_id)).size;
  const guestRows = [...new Map(guests.map((one) => [one.learner.id, one.learner])).values()].map((learner) => ({ learner, loans: guests.filter((one) => one.learner.id === learner.id) }));
  const year = today.slice(0, 4);
  const line = ({ learner, loans: own }) => (
    <li key={learner.id}>
      <span><button type="button" className="ui-link" onClick={() => openReader(learner.id, learner.isStaff)}>{learner.name}</button><span className="ui-small">{[learner.adm_no, learner.place].filter(Boolean).join(' · ')}</span></span>
      <span className="lb-has" role="group" aria-label={`Books of ${learner.name}`}>
        {own.map((loan) => {
          const Sign = SIGNS[marks[loan.id]];
          return (
            <button key={loan.id} type="button" className={`lb-book${marks[loan.id] ? ` is-marked ui-tone-${TONES[marks[loan.id]]}` : ''}`} aria-pressed={!!marks[loan.id]} disabled={busy} onClick={() => mark(loan.id)}>
              {Sign && <Sign size={17} strokeWidth={2.6} aria-label={ENDS[marks[loan.id]].name} />}
              <span><strong>{nameOfBook(loan)}</strong> <span className="lb-number">{loan.number}</span>{loan.due_on ? <Due loan={loan} /> : loan.given_on.slice(0, 4) < year && <span className="ui-small">since {loan.given_on.slice(0, 4)}</span>}</span>
            </button>
          );
        })}
      </span>
    </li>
  );

  return (
    <div className="ui ui-page" data-department="library">
      <ClassPick {...{ school, books }} onPick={choose}>
        <Field label="Day" type="date" max={today} value={day} error={isDay ? undefined : day ? 'This day is still to come.' : 'Choose the day.'} onChange={(event) => setDay(event.target.value)} />
      </ClassPick>
      {done && <Notice tone="good" action={<Button small onClick={undo}>Undo</Button>}>{done.text}.{done.lost > 0 && <> <PageLink page={access.find('library-lost')} className="ui-link">Decide about the lost {done.lost === 1 ? 'book' : 'books'}</PageLink></>}</Notice>}
      {!klass ? <Waiting label="Loading the class" rows={8} failed={load.status === 'failed'} onRetry={load.reload}>The class did not load.</Waiting> : (
        <>
          <Section title="What happened to the books" description="Choose this first. Then press the books of each learner, or scan them.">
            <div className="lb-chips" role="group" aria-label="What happened to them">
              {Object.entries(ENDS).map(([key, one]) => <label key={key} className="lb-chip"><input type="radio" name="how" checked={how === key} onChange={() => setHow(key)} />{one.name}</label>)}
            </div>
            <form ref={box} className="lb-find lb-scan" onSubmit={look}>
              <Field label="Number in the book" placeholder="Type or scan it" autoComplete="off" value={scan.text} onChange={(event) => { const { value } = event.target; setScan((was) => ({ ...was, text: value })); }} />
              <Button type="submit" icon={ScanBarcode} busy={scan.busy}>Tick it</Button>
            </form>
            <p role="status" className={scan.says ? `lb-says ui-tone-${scan.says.tone}` : 'sr-only'}>{scan.says?.text}</p>
          </Section>
          {guestRows.length > 0 && <Section title="From others"><ul className="lb-who lb-readers">{guestRows.map(line)}</ul></Section>}
          {!klass.learners.length ? <EmptyState icon={Users} title={`${name} has no learners`}>You can still scan the books of other classes.</EmptyState>
            : !loans.length ? <EmptyState icon={CircleCheckBig} title={`${name} has no books of the school`}>Everything is back, or nothing was given yet.</EmptyState> : (
              <Section
                title={`${name}: ${booksIn(loans.length)} with ${count(holders, 'learner')}`}
                actions={free.length > 0 ? <Button small disabled={busy} onClick={() => setMarks((was) => ({ ...was, ...Object.fromEntries(free.map((one) => [one.id, how])) }))}>Tick {texts.length === free.length ? 'all' : 'the other'} {title !== LENT && texts.length < shown.length ? booksOfClass(free.length) : free.length}</Button>
                  : shown.some((one) => marks[one.id]) && <Button small disabled={busy} onClick={() => setMarks((was) => Object.fromEntries(Object.entries(was).filter(([id]) => !shown.some((one) => one.id === id))))}>Untick all</Button>}
              >
                <div className="ui-filters">
                  <Field label="Find" type="search" placeholder="Name or admission number" value={show.find} onChange={(event) => setShow((was) => ({ ...was, find: event.target.value }))} />
                  <Field as="select" label="Show" value={title} onChange={(event) => setShow((was) => ({ ...was, title: event.target.value }))}>
                    <option value={ALL}>All books</option>
                    {klass.lent.length > 0 && <option value={LENT}>Library books</option>}
                    {titlesOut.map((one) => <option key={one.id} value={one.id}>{one.title.name}</option>)}
                  </Field>
                </div>
                {rows.length ? <ul className="lb-who lb-readers">{rows.map(line)}</ul> : <EmptyState icon={SearchX} title="Nothing matches">Look for another name, or show all books.</EmptyState>}
              </Section>
            )}
        </>
      )}
      {(marked.length > 0 || problem) && (
        <div className="ui-savebar">
          {marked.length > 0 && <Button variant="primary" icon={BookDown} busy={busy} disabled={!isDay} onClick={save}>Save {booksIn(marked.length)}</Button>}
          <Button disabled={busy} onClick={clear}>{marked.length ? 'Untick them' : 'Close'}</Button>
          {problem ? <Notice tone="bad">{problem}</Notice> : <span className="ui-warn">{inWords(Object.keys(ENDS).map((key) => [marked.filter((id) => marks[id] === key).length, ENDS[key].did]).filter(([n]) => n).map(([n, did]) => `${n} ${did}`))}, not saved yet</span>}
        </div>
      )}
      {reader.turn > 0 && <ReaderWindow key={reader.turn} open={!!reader.isOpen} id={reader.id} isStaff={reader.isStaff} {...{ school, access }} onClose={() => setReader((was) => ({ ...was, isOpen: false }))} onChanged={books.refresh} />}
    </div>
  );
}
