import { useRef, useState } from 'react';
import { BookCheck, Plus, ScanBarcode, UserRoundX, X } from 'lucide-react';
import '../../components/library/library.css';
import { Contact, Due } from '../../components/library/Missing';
import ReaderWindow from '../../components/library/ReaderWindow';
import RenewWindow from '../../components/library/RenewWindow';
import { count, dayAfter, dayOf, inWords, longDate } from '../../lib/format';
import { books as booksIn, ENDS, STATES } from '../../lib/library';
import { daysLate, isTextbook, lateInWords, placeOfReader, readerId, sendDesk, usualDue } from '../../lib/lending';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { useSendId } from '../../lib/useSendId';
import { useUnsaved } from '../../lib/useUnsaved';
import { useWanted } from '../../lib/useWanted';
import { PageLink } from '../../shell/Menus';
import { Badge, Button, EmptyState, Field, IconButton, Notice, Section, Table, useAsk, useToast, Waiting } from '../../ui';

const NOTHING = { reader: null, lend: [], back: [] };
const QUIET = { text: '', found: null, busy: false, says: null };
const GONE = { lost: 'was lost. If it is here again, say so on the page Lost books, or put it back on the page of its title', missing: 'was missing in a stock count. The page of its title can put it back', gone: 'was taken out of the stock. The page of its title can put it back' };

// Library, Lend and return: one box for everything. A name says who gets books, and the number in a
// book says whether it goes out or comes back: the app knows whether someone has it.
export default function Desk({ school, access }) {
  const say = useToast();
  const ask = useAsk();
  const today = dayOf();
  const [day, setDay] = useState(today);
  const [desk, setDesk] = useState(null);
  const load = useLoad(school.id, () => get(supabase.rpc('get_library_desk', { p_school_id: school.id })), setDesk);
  // What is not saved yet. lend: { number, title, title_id, kind, due }, back: { loan_id, number, title, name, place, due_on }
  const [draft, setDraft] = useState(NOTHING);
  const { reader, lend, back } = draft;
  const [has, setHas] = useState(null); // the reader with all their books
  const readerKey = reader && `${reader.is_staff} ${reader.id}`;
  const own = useLoad(readerKey, () => get(reader.is_staff ? supabase.rpc('get_library_staff', { p_school_id: school.id, p_staff_id: reader.id }) : supabase.rpc('get_library_reader', { p_school_id: school.id, p_student_id: reader.id })), (answer) => setHas({ key: readerKey, ...answer, is_staff: reader.is_staff }));
  const person = has?.key === readerKey && has.id ? has : reader;
  const [box, setBox] = useState(QUIET);
  const form = useRef(null);
  const timer = useRef(null);
  const turn = useRef(0);
  const [idFor, arrived] = useSendId();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [done, setDone] = useState(null); // what was saved a moment ago
  const [viewed, setViewed] = useState({ turn: 0 });
  const [renewing, setRenewing] = useState({ turn: 0 });
  useUnsaved(lend.length + back.length > 0);
  const show = (one) => setViewed((was) => ({ turn: was.turn + 1, id: readerId(one), isStaff: one.is_staff, isOpen: true }));
  const renew = (loan, who) => setRenewing((was) => ({ turn: was.turn + 1, loan, name: who.name, isStaff: who.is_staff, isOpen: true }));

  const change = (values) => { setDraft((was) => ({ ...was, ...values })); setProblem(''); setDone(null); };
  const choose = (one) => { change({ reader: { id: one.id, is_staff: !!one.is_staff, name: one.name, job: one.job, adm_no: one.adm_no, level_id: one.level_id, stream: one.stream } }); };
  const [wanted, opened] = useWanted('reader', 'staff');
  if (wanted) { opened(); choose({ id: wanted.staff || wanted.reader, is_staff: !!wanted.staff }); }

  /* ---- The box ---- */

  const focus = () => form.current?.querySelector('input')?.focus();
  const settle = (says, text = '') => { clearTimeout(timer.current); turn.current += 1; setBox({ ...QUIET, text, says }); focus(); };
  const seek = async (text) => {
    const { books, learners, staff } = await get(supabase.rpc('find_in_library', { p_school_id: school.id, p_text: text }));
    return { text, books, people: [...learners.map((one) => ({ ...one, is_staff: false })), ...staff.map((one) => ({ ...one, is_staff: true }))] };
  };
  // While someone types a name, those who fit are shown. A number waits for Enter, which a scanner types too.
  const type = (text) => {
    clearTimeout(timer.current);
    turn.current += 1;
    const mine = turn.current;
    setBox({ ...QUIET, text });
    if (text.trim().length < 2 || /\d/.test(text)) return;
    timer.current = setTimeout(async () => {
      const found = await seek(text.trim()).catch(() => null); // Enter asks again, and says what is wrong
      if (mine === turn.current && found) setBox((was) => ({ ...was, found }));
    }, 250);
  };
  const take = (book) => {
    if (GONE[book.state]) { settle({ tone: 'warn', text: `${book.number}, “${book.title}”, ${GONE[book.state]}.` }); return; }
    if (book.loan_id) {
      const who = placeOfReader(book);
      if (!back.some((one) => one.loan_id === book.loan_id)) change({ back: [...back, { loan_id: book.loan_id, number: book.number, title: book.title, name: book.name, place: who, due_on: book.due_on }] });
      settle({ tone: daysLate(book) ? 'warn' : 'good', text: `${book.number}, “${book.title}”, comes back from ${book.name}${daysLate(book) ? `, ${lateInWords(book)}` : ''}.` });
      return;
    }
    const twin = !person?.is_staff && (person?.loans || []).find((one) => !one.ended_on && one.title_id === book.title_id && !back.some((row) => row.loan_id === one.id));
    const isTwice = !person?.is_staff && lend.find((one) => one.title_id === book.title_id && one.number !== book.number);
    if (twin || isTwice) { settle({ tone: 'warn', text: twin ? `${person.name} has “${book.title}” already: ${twin.number}.` : `“${book.title}” is in the list already: ${isTwice.number}.` }); return; }
    if (!lend.some((one) => one.number === book.number)) change({ lend: [...lend, { number: book.number, title: book.title, title_id: book.title_id, kind: book.kind }] });
    settle({ tone: 'good', text: person ? `${book.number}, “${book.title}”, for ${person.name}.` : `${book.number}, “${book.title}”, is on the shelf. Who gets it?` });
  };
  const pick = (one) => { choose(one); settle({ tone: 'good', text: `${one.name}. Now type or scan the books.` }); };
  const look = async (event) => {
    event.preventDefault();
    const text = box.text.trim();
    if (!text || box.busy) return;
    clearTimeout(timer.current);
    turn.current += 1;
    const mine = turn.current;
    setBox((was) => ({ ...was, busy: true, says: null }));
    try {
      const found = box.found?.text === text ? box.found : await seek(text);
      if (mine !== turn.current) return;
      const { books, people } = found;
      if (books.length === 1 && (reader || !people.length)) take(books[0]);
      else if (people.length === 1 && !books.length) pick(people[0]);
      else if (books.length + people.length) { setBox({ ...QUIET, text, found, says: { tone: 'info', text: 'Which one is it?' } }); focus(); }
      else settle({ tone: 'warn', text: `Nobody and no book found for “${text}”.` }, text);
    } catch (error) {
      console.error('The desk did not find anything out:', error);
      if (mine === turn.current) settle({ tone: 'bad', text: 'It could not be looked up. Check your internet connection, then try again.' }, text);
    }
  };

  /* ---- Saving ---- */

  const isText = (line) => !person?.is_staff && isTextbook(line);
  const dueOf = (line) => line.due ?? (desk ? usualDue(line, person, desk, day || today) : '');
  const isDay = !!day && day <= today;
  const wrongDue = (line) => {
    const due = dueOf(line);
    if (!person || isText(line) || (!due && person.is_staff)) return undefined;
    return !due ? 'Choose the day.' : due < day ? 'Before it is lent.' : due > dayAfter(day, 731) ? 'Too far away.' : undefined;
  };
  const isReady = isDay && !!desk && (lend.length + back.length > 0) && (!lend.length || (!!reader && !lend.some(wrongDue)));
  const save = async () => {
    setBusy(true);
    setProblem('');
    try {
      const gets = lend.length > 0;
      const sent = await sendDesk({
        p_day: day, p_back: back.map((one) => ({ loan_id: one.loan_id, how: 'returned' })), p_student_id: gets && !reader.is_staff ? reader.id : null, p_staff_id: gets && reader.is_staff ? reader.id : null,
        p_lend: lend.map((line) => ({ number: line.number, ...(!isText(line) && { due_on: dueOf(line) || null }) })),
      }, { school, access, ask, idFor });
      if (sent) {
        arrived();
        setDraft(NOTHING);
        settle(null);
        const got = inWords(sent.lent.map((one) => `“${one.title}”${one.due_on ? ` until ${longDate(one.due_on)}` : ''}`), 6);
        setDone({ id: sent.id, text: [sent.lent.length > 0 && `${person.name} has ${got}`, sent.back > 0 && `${booksIn(sent.back)} ${ENDS.returned.did}`].filter(Boolean).join('. ') });
        await load.reload();
      }
    } catch (error) {
      if (error.hint === 'changed') await Promise.all([load.reload(), own.reload()]);
      setProblem(saveProblem(error));
    }
    setBusy(false);
  };
  const undo = async (what, send) => {
    if (!await ask({ title: 'Undo it?', action: 'Undo', body: what })) return;
    setProblem('');
    try {
      await get(send());
      setDone(null);
      say('Undone.');
    } catch (error) {
      setProblem(saveProblem(error));
    }
    await Promise.all([load.reload(), own.reload()]);
  };
  const undoAll = () => undo('What was lent is on the shelf again, and what came back is with its reader, as before.', () => supabase.rpc('undo_library_desk', { p_school_id: school.id, p_id: done.id }));
  const undoOne = (loan) => (loan.ended_on
    ? undo(`${loan.name} has ${loan.number} again, as before.`, () => supabase.rpc('reopen_library_loans', { p_school_id: school.id, p_loan_ids: [loan.id] }))
    : undo(`${loan.number} is on the shelf again, as if ${loan.name} had never had it.`, () => supabase.rpc('cancel_library_loans', { p_school_id: school.id, p_loan_ids: [loan.id], p_batch_id: null })));
  const refresh = () => Promise.all([load.reload(), own.reload()]);

  /* ---- What is on the page ---- */

  const now = (person?.loans || []).filter((one) => !one.ended_on);
  const lent = now.filter((one) => one.due_on);
  const shownNow = now.filter((one) => one.due_on || person.is_staff); // textbooks are only counted: a learner has many
  const texts = now.length - shownNow.length;
  const limit = !person?.is_staff && desk?.loan_limit;
  const isBack = (id) => back.some((one) => one.loan_id === id);
  const returns = (loan, who) => (isBack(loan.id) ? change({ back: back.filter((one) => one.loan_id !== loan.id) })
    : change({ back: [...back, { loan_id: loan.id, number: loan.number, title: loan.title, name: who.name, place: placeOfReader(who), due_on: loan.due_on }] }));
  const { found } = box;
  const isOver = limit && lent.filter((one) => !isBack(one.id)).length + lend.filter((one) => !isText(one)).length > limit;
  const isBusyDay = desk && (desk.late.length || desk.today.length || desk.lent);
  const reports = access.find('library-reports');
  return (
    <div className="ui ui-page" data-department="library">
      {done && <Notice tone="good" action={<Button small onClick={undoAll}>Undo</Button>}>{done.text}.</Notice>}
      <Section title="Who, or which book?" description="A book that someone has comes back. One from the shelf goes out.">
        <div className="lb-desk">
          <form ref={form} className="lb-find" onSubmit={look}>
            <Field label="Name or number" placeholder="Such as Wanjiku, 1023 or LIB-00125" autoComplete="off" autoFocus={window.matchMedia('(pointer: fine)').matches} value={box.text} onChange={(event) => type(event.target.value)} />
            <Button type="submit" icon={ScanBarcode} busy={box.busy}>Find</Button>
          </form>
          <Field label="Day" type="date" max={today} value={day} error={isDay ? undefined : day ? 'This day is still to come.' : 'Choose the day.'} onChange={(event) => setDay(event.target.value)} />
        </div>
        <p role="status" className={box.says ? `lb-says ui-tone-${box.says.tone}` : 'sr-only'}>{box.says?.text}</p>
        {found && (found.books.length + found.people.length > 0 ? (
          <ul className="lb-sum lb-found" aria-label="What was found">
            {found.people.map((one) => <li key={one.id}><button type="button" onClick={() => pick(one)}><strong>{one.name}</strong><span className="ui-small">{[placeOfReader(one), one.books > 0 && `has ${booksIn(one.books)}`].filter(Boolean).join(', ')}</span></button></li>)}
            {found.books.map((one) => <li key={one.copy_id}><button type="button" onClick={() => take(one)}><span><strong>{one.title}</strong> <span className="lb-number">{one.number}</span></span><span className="ui-small">{one.loan_id ? `with ${one.name}` : STATES[one.state].name.toLowerCase()}</span></button></li>)}
          </ul>
        ) : <p>Nobody has a name like this.</p>)}
      </Section>

      {(reader || lend.length > 0 || back.length > 0) && (
        <div className="lb-desk-two">
          {(reader || lend.length > 0) && (
            <Section title={person ? person.name || 'One moment' : 'Who gets these books?'} actions={reader && <Button small icon={UserRoundX} disabled={busy} onClick={() => { change({ reader: null }); focus(); }}>Someone else</Button>}>
              {!person ? <p>Type the name above, and choose it.</p> : own.status === 'failed' ? <Waiting failed onRetry={own.reload}>Their books did not load.</Waiting> : !person.loans ? (own.status === 'ready' ? <p>They are no longer here.</p> : <Waiting label="Loading their books" rows={2} />) : (
                <div className="lb-part">
                  <p>{placeOfReader(person)}. {now.length ? `Has ${inWords([shownNow.length > 0 && (person.is_staff ? booksIn(shownNow.length) : count(shownNow.length, 'library book')), texts > 0 && count(texts, 'textbook')].filter(Boolean))}.` : 'Has no books now.'}{limit && ` At most ${count(limit, 'library book')} at once.`} <button type="button" className="ui-link" onClick={() => show({ ...person, staff_id: person.id, student_id: person.id })}>See everything</button></p>
                  {lent.some((one) => daysLate(one)) && <Notice tone="warn">{booksIn(lent.filter((one) => daysLate(one)).length)} should be back by now.</Notice>}
                </div>
              )}
              {lend.length > 0 && (
                <div className="lb-part">
                  <h3>Gets now</h3>
                  {isOver && <Notice tone="warn">That is more than the {count(limit, 'library book')} that a learner may have.{access.can('library.setup') ? ' You are asked before it is saved.' : ' Take one back first.'}</Notice>}
                  <ul className="lb-sum" aria-label="Gets now">
                    {lend.map((line) => (
                      <li key={line.number} className="lb-line">
                        <span><strong>{line.title}</strong><span className="ui-small lb-number">{line.number}</span></span>
                        {person && (isText(line) ? <span className="ui-small">For the year</span> : (
                          <Field label={person.is_staff ? 'Back by, if there is a day' : 'Back by'} type="date" min={day} disabled={busy} value={dueOf(line)} error={wrongDue(line)} onChange={(event) => { const { value } = event.target; change({ lend: lend.map((one) => (one.number === line.number ? { ...one, due: value } : one)) }); }} />
                        ))}
                        <IconButton icon={X} label={`Not ${line.title}`} disabled={busy} onClick={() => change({ lend: lend.filter((one) => one.number !== line.number) })} />
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {shownNow.length > 0 && (
                <div className="lb-part">
                  <h3>Has now</h3>
                  <ul className="lb-sum" aria-label="Has now">
                    {shownNow.map((one) => (
                      <li key={one.id} className="lb-line">
                        <span><strong>{one.title}</strong><span className="ui-small lb-number">{one.number}</span><Due loan={one} /></span>
                        <span className="ui-actions">
                          {!isBack(one.id) && <Button small variant="quiet" disabled={busy} onClick={() => renew(one, person)}>More time<span className="sr-only"> for {one.title}</span></Button>}
                          <Button small disabled={busy} onClick={() => returns(one, person)}>{isBack(one.id) ? 'Not back after all' : 'It is back'}<span className="sr-only">: {one.title}</span></Button>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Section>
          )}
          {back.length > 0 && (
            <Section title={`Comes back: ${booksIn(back.length)}`} description="On the shelf again when you save. Is one lost or worn out? Press “See everything” with its reader.">
              <ul className="lb-sum" aria-label="Comes back">
                {back.map((one) => (
                  <li key={one.loan_id} className="lb-line">
                    <span><strong>{one.title}</strong><span className="ui-small"><span className="lb-number">{one.number}</span>, from {[one.name, one.place].filter(Boolean).join(', ')}</span><Due loan={one} /></span>
                    <IconButton icon={X} label={`${one.title} did not come back`} disabled={busy} onClick={() => change({ back: back.filter((row) => row !== one) })} />
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </div>
      )}

      {!desk || load.status === 'failed' ? <Waiting label="Loading the late books" rows={6} failed={load.status === 'failed'} onRetry={load.reload}>{desk ? 'The lists did not load again, so what you see may be old.' : 'The late books did not load.'}</Waiting> : null}
      {desk && !isBusyDay && !reader && <EmptyState icon={BookCheck} title="No library book is lent">Type a name above, then the number of the book.</EmptyState>}
      {desk && !!isBusyDay && (
        <Section
          title="Late" description={desk.late.length ? `${booksIn(desk.late.length)} of the ${desk.lent} that are lent should be back by now.` : `Nothing is late. ${desk.lent ? `${booksIn(desk.lent)} ${desk.lent === 1 ? 'is' : 'are'} lent.` : ''}`}
          actions={(
            <>
              {desk.late.some((one) => !one.is_staff) && <PageLink page={access.find('library-out')} open={{ show: 'late' }} className="ui-button ui-button-small ui-button-secondary">Notes to parents</PageLink>}
              {desk.lent > 0 && <PageLink page={reports} open={{ report: 'lent' }} className="ui-button ui-button-small ui-button-secondary">All that are lent</PageLink>}
            </>
          )}
        >
          {desk.late.length > 0 && (
            <Table
              label="Late books" rows={desk.late} most={10}
              columns={[
                { key: 'name', label: 'Who has it', render: (one) => <>{readerId(one) ? <button type="button" className="ui-link" onClick={() => show(one)}>{one.name}</button> : one.name}<span className="ui-small">{placeOfReader(one)}</span><span className="ui-small ui-phone-only">{one.title}, {one.number}</span></> },
                { key: 'title', label: 'Book', isWide: true, render: (one) => <>{one.title}<span className="ui-small lb-number">{one.number}</span></> },
                { key: 'due', label: 'Late', render: (one) => <><strong className="lb-minus">{count(daysLate(one, today), 'day')}</strong><span className="ui-small">due {longDate(one.due_on)}</span></> },
                { key: 'contact', label: 'Guardian', isWide: true, render: (one) => <Contact contact={one.contact} /> },
                { key: 'back', label: '', align: 'right', render: (one) => <Button small disabled={busy} onClick={() => returns(one, one)}>{isBack(one.id) ? 'Not back' : 'It is back'}<span className="sr-only">: {one.title}</span></Button> },
              ]}
            />
          )}
        </Section>
      )}
      {desk && desk.today.length > 0 && (
        <Section title="Today" description={inWords([[desk.today.filter((one) => one.given_on === today).length, 'lent'], [desk.today.filter((one) => one.ended_on === today && one.ended_how !== 'lost').length, 'came back']].filter(([n]) => n).map(([n, what]) => `${n} ${what}`))}>
          <Table
            label="Today at the desk" rows={desk.today} most={8}
            columns={[
              { key: 'title', label: 'Book', render: (one) => <>{one.title}<span className="ui-small lb-number">{one.number}</span></> },
              { key: 'name', label: 'Who', render: (one) => <>{one.name}<span className="ui-small">{placeOfReader(one)}</span></> },
              { key: 'what', label: 'What', render: (one) => (one.ended_on ? <Badge tone={one.ended_how === 'returned' ? 'good' : 'bad'}>{ENDS[one.ended_how].name}</Badge> : <><Badge tone="info">Lent</Badge><Due loan={one} /></>) },
              { key: 'undo', label: '', align: 'right', render: (one) => readerId(one) && <Button small variant="quiet" disabled={busy} onClick={() => undoOne(one)}>Undo<span className="sr-only"> for {one.number}</span></Button> },
            ]}
          />
        </Section>
      )}

      {(lend.length + back.length > 0 || problem) && (
        <div className="ui-savebar">
          {lend.length + back.length > 0 && <Button variant="primary" icon={lend.length ? Plus : BookCheck} busy={busy} disabled={!isReady} onClick={save}>{[lend.length && `Lend ${booksIn(lend.length)}`, back.length && `${lend.length ? 'take back' : 'Take back'} ${lend.length ? back.length : booksIn(back.length)}`].filter(Boolean).join(', ')}</Button>}
          <Button disabled={busy} onClick={() => { setDraft(NOTHING); setProblem(''); settle(null); }}>{lend.length + back.length ? 'Start again' : 'Close'}</Button>
          {problem ? <Notice tone="bad">{problem}</Notice> : <span className="ui-warn">{lend.length && !reader ? 'Choose who gets them' : 'Not saved yet'}</span>}
        </div>
      )}
      {viewed.turn > 0 && <ReaderWindow key={viewed.turn} open={!!viewed.isOpen} id={viewed.id} isStaff={viewed.isStaff} {...{ school, access }} onClose={() => setViewed((was) => ({ ...was, isOpen: false }))} onChanged={refresh} />}
      {renewing.turn > 0 && <RenewWindow key={`renew ${renewing.turn}`} open={!!renewing.isOpen} loan={renewing.loan} name={renewing.name} isStaff={renewing.isStaff} days={renewing.isStaff ? desk?.staff_days : desk?.loan_days} school={school} onClose={() => setRenewing((was) => ({ ...was, isOpen: false }))} onChanged={refresh} />}
    </div>
  );
}
