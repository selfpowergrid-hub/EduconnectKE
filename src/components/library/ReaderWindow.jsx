import { useState } from 'react';
import { BookOpen } from 'lucide-react';
import { className, dayAfter, dayOf, longDate } from '../../lib/format';
import { ENDS } from '../../lib/library';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { useSendId } from '../../lib/useSendId';
import { useUnsaved } from '../../lib/useUnsaved';
import { Button, Choice, Dialog, EmptyState, Field, Notice, useAsk, useToast, Waiting } from '../../ui';

const MISTAKE = 'mistake';
const NOTES = { returned: 'It goes back on the shelf', lost: 'It leaves the stock. You can put it back when it is found', worn_out: 'It came back, but nobody can use it any more' };

// The window with one learner: the books they have, one more to give, and those they had.
//   onChanged  asks the page behind it for its figures again
export default function ReaderWindow({ open, id, school, access, onClose, onChanged }) {
  const say = useToast();
  const ask = useAsk();
  const today = dayOf();
  const [reader, setReader] = useState(null);
  const load = useLoad(id, () => get(supabase.rpc('get_library_reader', { p_school_id: school.id, p_student_id: id })), setReader);
  const [idFor, arrived] = useSendId();
  const [chosen, setChosen] = useState(null); // the book that something is said about: { id, how }
  const [number, setNumber] = useState('');
  const [day, setDay] = useState(today);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const mayEdit = access.can('library.edit');
  const mayLeave = useUnsaved(open && !!number.trim());
  const isDay = !!day && day <= today;

  // send gives what to say afterwards, unless that is known before: done.
  const act = async (send, done) => {
    setBusy(true);
    setProblem('');
    try {
      const text = await send();
      arrived();
      setChosen(null);
      await Promise.all([load.reload(), onChanged?.()]);
      say(done || text);
    } catch (error) {
      setProblem(error.isMine ? error.message : saveProblem(error));
      if (error.hint === 'changed') await load.reload();
    }
    setBusy(false);
  };
  const refuse = (message) => { throw Object.assign(new Error(message), { isMine: true }); };

  const end = (loan) => act(() => {
    if (chosen.how === MISTAKE) return get(supabase.rpc('cancel_library_loans', { p_school_id: school.id, p_loan_ids: [loan.id], p_batch_id: null })).then(() => `${loan.number} is on the shelf again.`);
    const lines = [{ loan_id: loan.id, how: chosen.how }];
    return get(supabase.rpc('take_back_library_books', { p_school_id: school.id, p_id: idFor({ day, lines }), p_day: day, p_lines: lines })).then(() => `${loan.number}: ${ENDS[chosen.how].name.toLowerCase()}.`);
  });
  const give = () => act(async () => {
    const { books } = await get(supabase.rpc('find_in_library', { p_school_id: school.id, p_text: number }));
    if (books.length !== 1) refuse(books.length ? `${books.length} books end with ${number.trim()}. Type all of the number.` : `There is no book with number ${number.trim()}.`);
    const [book] = books;
    const lines = [{ student_id: id, title_id: book.title_id, number: book.number }];
    await get(supabase.rpc('give_library_books', { p_school_id: school.id, p_id: idFor({ day, lines }), p_day: day, p_lines: lines, p_shares: [], p_is_marked: true }));
    setNumber('');
    return `${reader.name} has “${book.title}”, ${book.number}.`;
  });
  const undo = async (loan) => {
    if (await ask({ title: `Does ${reader.name} still have ${loan.number}?`, action: 'Yes, undo it', body: `It was noted as ${ENDS[loan.ended_how].name.toLowerCase()} on ${longDate(loan.ended_on)}. That is taken away.` })) {
      act(() => get(supabase.rpc('reopen_library_loans', { p_school_id: school.id, p_loan_ids: [loan.id] })), `${reader.name} has ${loan.number} again.`);
    }
  };
  const stop = (share) => act(() => get(supabase.rpc('stop_library_shares', { p_school_id: school.id, p_ids: [share.id], p_day: today })), 'They no longer share.');

  const now = (reader?.loans || []).filter((one) => !one.ended_on);
  const before = (reader?.loans || []).filter((one) => one.ended_on);
  const close = async () => { if (!busy && await mayLeave()) onClose(); };
  return (
    <Dialog
      open={open} className="ui-dialog-wide" title={reader?.name || 'Learner'} onClose={close} onSubmit={mayEdit && reader && !chosen ? () => { if (number.trim() && isDay && !busy) give(); } : undefined}
      footer={<Button disabled={busy} onClick={close}>Close</Button>}
    >
      {problem && <Notice tone="bad">{problem}</Notice>}
      {load.status === 'failed' ? <Waiting failed onRetry={load.reload}>The books of this learner did not load.</Waiting>
        : !reader ? (load.status === 'ready' ? <EmptyState icon={BookOpen} title="This learner is not here">They are no longer on the register.</EmptyState> : <Waiting label="Loading the learner" rows={4} />) : (
          <>
            <p>{[className(reader.level_id, reader.stream), reader.adm_no && `number ${reader.adm_no}`].filter(Boolean).join(', ')}</p>
            <section className="lb-part" aria-label="Has now">
              <h3>{now.length ? `Has ${now.length === 1 ? 'one book' : `${now.length} books`}` : 'Has no books of the school'}</h3>
              {now.length > 0 && (
                <ul className="lb-sum">
                  {now.map((loan) => (
                    <li key={loan.id} className="lb-loan">
                      <span>
                        <strong>{loan.title}</strong>
                        <span className="ui-small"><span className="lb-number">{loan.number}</span>, since {longDate(loan.given_on)}{loan.sharers.length > 0 && `. Shared with ${loan.sharers.map((one) => one.name).join(' and ')}`}</span>
                      </span>
                      {mayEdit && chosen?.id !== loan.id && <Button small disabled={busy} onClick={() => { setProblem(''); setChosen({ id: loan.id, how: 'returned' }); }}>Take back<span className="sr-only"> {loan.title}</span></Button>}
                      {chosen?.id === loan.id && (
                        <div className="lb-ending">
                          <div className="lb-kinds" role="group" aria-label={`What happened to ${loan.number}`}>
                            {Object.entries(ENDS).map(([key, one]) => <Choice key={key} type="radio" name="how" label={one.name} note={NOTES[key]} checked={chosen.how === key} onChange={() => setChosen({ ...chosen, how: key })} />)}
                            <Choice type="radio" name="how" label="Never given" note="It was a mistake" checked={chosen.how === MISTAKE} onChange={() => setChosen({ ...chosen, how: MISTAKE })} />
                          </div>
                          {chosen.how !== MISTAKE && <Field label="Day" type="date" max={today} value={day} error={isDay ? undefined : 'Choose a day that is not still to come.'} onChange={(event) => setDay(event.target.value)} />}
                          <div className="ui-actions"><Button variant="primary" busy={busy} disabled={chosen.how !== MISTAKE && !isDay} onClick={() => end(loan)}>Save</Button><Button disabled={busy} onClick={() => setChosen(null)}>Cancel</Button></div>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {reader.shares.map((share) => (
                <div key={share.id} className="lb-picked">
                  <p>Reads <strong>{share.title}</strong> with {share.with_name}<span className="ui-small lb-number">{share.number}</span></p>
                  {mayEdit && <Button small variant="quiet" disabled={busy} onClick={() => stop(share)}>They no longer share</Button>}
                </div>
              ))}
            </section>
            {mayEdit && !chosen && (
              <section className="lb-part" aria-label="Give a book">
                <h3>Give a book</h3>
                <div className="ui-form">
                  <Field label="Number in the book" placeholder="Type or scan it" autoComplete="off" value={number} onChange={(event) => { setNumber(event.target.value); setProblem(''); }} />
                  <Field label="Day" type="date" max={today} value={day} error={isDay ? undefined : 'Choose a day that is not still to come.'} onChange={(event) => setDay(event.target.value)} />
                </div>
                <div className="ui-actions"><Button type="submit" variant={number.trim() ? 'primary' : undefined} busy={busy} disabled={!number.trim() || !isDay}>Give this book</Button></div>
              </section>
            )}
            {before.length > 0 && (
              <section className="lb-part" aria-label="Had before">
                <h3>Had before</h3>
                <ul className="lb-past">
                  {before.map((loan) => (
                    <li key={loan.id}>
                      <span>{longDate(loan.ended_on)}</span>
                      <span>
                        {loan.title}: {loan.found_on ? `lost, found on ${longDate(loan.found_on)}` : ENDS[loan.ended_how].name.toLowerCase()}
                        <span className="ui-small"><span className="lb-number">{loan.number}</span>, given on {longDate(loan.given_on)}{loan.level_id && ` in ${className(loan.level_id, loan.stream)}`}</span>
                        {mayEdit && !loan.found_on && dayAfter(loan.ended_on, 30) >= today && <button type="button" className="ui-link" disabled={busy} onClick={() => undo(loan)}>Undo<span className="sr-only"> for {loan.number}</span></button>}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
    </Dialog>
  );
}
