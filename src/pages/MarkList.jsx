import { useEffect, useRef, useState } from 'react';
import { ArrowDown, CircleCheck, Search } from 'lucide-react';
import { markFrom } from '../lib/markDrafts';
import { Button } from '../ui';

const LETTERS = [['X', 'Missed'], ['Y', 'Cheating']];
const MANY = 10; // learners, from which it is worth finding one
const isDone = (mark) => mark !== undefined && mark !== '';

// The boxes to type marks in on a phone: one exam at a time, a line for each learner (or
// subject). The line that someone is in stays just below the top, out of the keyboard's way.
//   rows, exams, markAt, needsLook, resultOf, unknown, onType   as in MarkTable
//   isLoaded    whether the saved marks are known
//   state       what to say about saving: { tone, text }
//   goesOn      whether a mark that is complete leads to the next learner by itself
export default function MarkList({ label, what, rows, exams, markAt, needsLook, resultOf, unknown, onType, isLoaded, state, goesOn }) {
  const list = useRef(null);
  const top = useRef(null);
  const finder = useRef(null);
  const wentOn = useRef(-1000); // when a mark led to the next learner by itself
  const [examId, setExamId] = useState(null);
  const [here, setHere] = useState(null); // the key of the row that someone is in
  const [isTooMuch, setIsTooMuch] = useState(false);
  const [find, setFind] = useState('');

  const typedIn = (exam) => rows.filter((row) => isDone(markAt(row, exam))).length;
  // The first exam that is not finished, until another one is chosen.
  if (!examId && isLoaded) setExamId((exams.find((one) => typedIn(one) < rows.length) || exams[exams.length - 1]).id);
  const exam = exams.find((one) => one.id === examId) || exams[0];
  const outOf = exam.total_marks || 100;
  const typed = typedIn(exam);
  const nextExam = exams.find((one) => one.id !== exam.id && typedIn(one) < rows.length);

  const words = find.trim().toLowerCase().split(/\s+/);
  const shown = rows.filter((row) => words.every((word) => `${row.number ?? ''} ${row.name}`.toLowerCase().includes(word)));

  const boxOf = (row) => list.current?.querySelector(`[data-row="${row.key}"] input`);
  const enter = (row) => boxOf(row)?.focus({ preventScroll: true });

  // Bring the line that someone is in to just below the top, with the one before it in sight.
  // The keyboard opens a moment later and changes what fits, so it is done again then.
  useEffect(() => {
    if (!here) return undefined;
    const place = () => {
      const row = list.current?.querySelector(`[data-row="${here}"]`);
      const page = row?.closest('.sh-main');
      if (!page) return;
      const before = row.previousElementSibling?.getBoundingClientRect().height || 0;
      page.scrollTop += row.getBoundingClientRect().top - top.current.getBoundingClientRect().height - page.getBoundingClientRect().top - before - 6;
    };
    place();
    window.visualViewport?.addEventListener('resize', place);
    return () => window.visualViewport?.removeEventListener('resize', place);
  }, [here]);

  const goNext = (row) => {
    if (find.trim()) { // one learner was looked for: on to looking for the next
      setFind('');
      finder.current?.focus();
      return;
    }
    const next = shown[shown.indexOf(row) + 1];
    if (next) enter(next);
    else boxOf(row)?.blur();
  };
  // Someone who presses Next out of habit, just after the app went on by itself, would leave
  // a learner out.
  const pressNext = (row, event) => {
    if (event.timeStamp - wentOn.current < 900) return;
    goNext(row);
  };
  const type = (row, text, event) => {
    const mark = markFrom(text, outOf);
    wentOn.current = -1000;
    setIsTooMuch(mark === null);
    if (mark === null) return;
    onType(row, exam, mark);
    // Complete: one more figure would be more than the exam is out of.
    const isAdded = !/^delete/.test(event.nativeEvent.inputType);
    if (goesOn && isDone(mark) && isAdded && (typeof mark !== 'number' || mark * 10 > outOf)) {
      wentOn.current = event.timeStamp;
      goNext(row);
    }
  };
  const onKeyDown = (event, row) => {
    const at = shown.indexOf(row);
    if (event.key === 'Enter' || event.key === 'ArrowDown') { event.preventDefault(); pressNext(row, event); }
    if (event.key === 'ArrowUp' && at > 0) { event.preventDefault(); enter(shown[at - 1]); }
  };
  const firstEmpty = rows.find((row) => !isDone(markAt(row, exam)));
  const choose = (id) => { setExamId(id); setHere(null); setIsTooMuch(false); };

  return (
    <>
      {rows.length >= MANY && (
        <div className="ml-find">
          <Search size={19} aria-hidden="true" />
          <input
            ref={finder} className="ui-input" type="search" enterKeyHint="go" autoComplete="off" aria-label={`Find a ${what.toLowerCase()}`} placeholder={rows[0].number === undefined ? 'Find by name' : 'Find by number or name'} value={find}
            onChange={(event) => setFind(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && find.trim() && shown[0]) { event.preventDefault(); enter(shown[0]); } }}
          />
        </div>
      )}
      <div ref={top} className="ml-top">
        <div className="ml-exams" role="group" aria-label="Exam">
          {exams.map((one) => (
            <button key={one.id} type="button" aria-pressed={one.id === exam.id} onClick={() => choose(one.id)}>
              <strong>{one.name}</strong><span>{isLoaded ? `${typedIn(one)} of ${rows.length}` : '…'}</span>
            </button>
          ))}
        </div>
        <p className="ml-state">
          <span>Out of {outOf}</span>
          <span role="status" className={state.tone}>{state.tone === 'me-good' && <CircleCheck size={16} />}{state.text}</span>
        </p>
      </div>

      <ol ref={list} className="ml" aria-label={`${label}, ${exam.name}`} data-typing={here ? true : undefined}>
        {shown.map((row, r) => {
          const mark = markAt(row, exam);
          const isHere = here === row.key;
          const result = resultOf(row);
          const letter = LETTERS.find(([one]) => one === mark);
          return (
            <li key={row.key} data-row={row.key} className={isHere ? 'ml-here' : undefined}>
              <label>
                <span className="ml-name">
                  <strong>{row.name}</strong>
                  <span>{[row.number, letter ? letter[1] : result && `Average ${result.average}% ${result.grade}`].filter(Boolean).join(' · ')}</span>
                </span>
                <input
                  type="text" inputMode="numeric" enterKeyHint={r < shown.length - 1 ? 'next' : 'done'} autoComplete="off" aria-label={`${row.name}, ${exam.name}`}
                  className="ui-input" aria-invalid={needsLook(row, exam) || (isHere && isTooMuch) || undefined}
                  value={mark ?? ''} placeholder={mark === undefined ? unknown : undefined}
                  onFocus={(event) => { event.target.select(); setHere(row.key); setIsTooMuch(false); }}
                  onChange={(event) => type(row, event.target.value, event)} onKeyDown={(event) => onKeyDown(event, row)}
                />
              </label>
              {isHere && isTooMuch && <p role="alert" className="ml-over">{exam.name} is out of {outOf}. Type {outOf} or less.</p>}
              {/* A phone's number keys have no letters, and on some no Next. The press must not take the keyboard away. */}
              {isHere && (
                <div className="ml-keys" onMouseDown={(event) => event.preventDefault()}>
                  {LETTERS.map(([one, name]) => <button key={one} type="button" aria-pressed={mark === one} onClick={(event) => type(row, mark === one ? '' : one, event)}>{name}</button>)}
                  <button type="button" className="ml-next" onClick={(event) => pressNext(row, event)}>{find.trim() ? <>Find next<Search size={18} /></> : r < shown.length - 1 ? <>Next<ArrowDown size={18} /></> : 'Done'}</button>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {!shown.length && <p>No {what.toLowerCase()} here has that number or name.</p>}
      {isLoaded && !find.trim() && (
        <div className="ml-end">
          <p><strong>{exam.name}: {typed === rows.length ? `all ${rows.length} are typed` : `${rows.length - typed} of ${rows.length} are still empty`}</strong></p>
          {typed < rows.length && firstEmpty && <Button onClick={() => enter(firstEmpty)}>Go to the first empty box</Button>}
          {typed === rows.length && nextExam && <Button variant="primary" onClick={() => { choose(nextExam.id); list.current?.closest('.sh-main')?.scrollTo(0, 0); }}>Go on to {nextExam.name}</Button>}
        </div>
      )}
    </>
  );
}
