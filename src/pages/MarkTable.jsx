import { useRef, useState } from 'react';
import { markFrom } from '../lib/markDrafts';
import { weightOf } from '../lib/results';

const STEPS = { ArrowUp: [-1, 0], ArrowDown: [1, 0], Enter: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };

// The boxes to type marks in: a row for each learner (or subject), a column for each exam.
//   rows              [{ key, name, number, learnerId, subjectId }]
//   markAt(row, exam) a number, 'X' (missed), 'Y' (cheating), '', or undefined: not known
//   needsLook         whether something is wrong with that mark
//   resultOf(row)     { average, grade }, or null
//   unknown           what to show in a box while its mark is not known
export default function MarkTable({ label, what, rows, exams, markAt, needsLook, resultOf, unknown, onType }) {
  const table = useRef(null);
  const [here, setHere] = useState(null); // the box that someone is in: '3-0'
  const [isTooMuch, setIsTooMuch] = useState(false);
  const hasNumbers = rows.some((row) => row.number !== undefined);

  const type = (row, exam, text) => {
    const mark = markFrom(text, exam.total_marks || 100);
    setIsTooMuch(mark === null);
    if (mark !== null) onType(row, exam, mark);
  };
  const move = (event, r, c) => {
    const step = STEPS[event.key];
    const next = step && table.current.querySelector(`[data-box="${r + step[0]}-${c + step[1]}"]`);
    if (!next) return;
    event.preventDefault();
    next.focus();
  };

  return (
    <div className="ui-table-scroll me-scroll">
      <table ref={table} className="ui-table me-table" aria-label={label}>
        <thead>
          <tr>
            {hasNumbers && <th scope="col" className="ui-wide-only me-number">Adm. no.</th>}
            <th scope="col" className="me-name">{what}</th>
            {exams.map((exam) => <th key={exam.id} scope="col" className="me-exam">{exam.name}<span>out of {exam.total_marks || 100}</span><span className="ui-wide-only">counts {weightOf(exam)}%</span></th>)}
            <th scope="col" className="ui-right">Average</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => {
            const result = resultOf(row);
            return (
              <tr key={row.key}>
                {hasNumbers && <td className="ui-wide-only me-number">{row.number}</td>}
                <th scope="row" className="me-name">{row.name}{hasNumbers && <span className="ui-phone-only">{row.number}</span>}</th>
                {exams.map((exam, c) => {
                  const mark = markAt(row, exam);
                  const box = `${r}-${c}`;
                  const isHere = here === box;
                  return (
                    <td key={exam.id} className="me-cell">
                      <input
                        data-box={box} type="text" inputMode="numeric" enterKeyHint="next" autoComplete="off" aria-label={`${row.name}, ${exam.name}`}
                        className="ui-input" aria-invalid={needsLook(row, exam) || (isHere && isTooMuch) || undefined}
                        value={mark ?? ''} placeholder={mark === undefined ? unknown : undefined}
                        onFocus={(event) => { event.target.select(); setHere(box); setIsTooMuch(false); }} onBlur={() => setHere(null)}
                        onChange={(event) => type(row, exam, event.target.value)} onKeyDown={(event) => move(event, r, c)}
                      />
                      {isHere && isTooMuch && <span role="alert" className="me-over">It is out of {exam.total_marks || 100}</span>}
                      {/* A phone shows figures only. The press must not take the keyboard away. */}
                      {isHere && !isTooMuch && (
                        <span className="me-letters" onMouseDown={(event) => event.preventDefault()}>
                          {[['X', 'Missed'], ['Y', 'Cheating']].map(([letter, name]) => (
                            <button key={letter} type="button" tabIndex={-1} aria-pressed={mark === letter} onClick={() => type(row, exam, mark === letter ? '' : letter)}>{name}</button>
                          ))}
                        </span>
                      )}
                    </td>
                  );
                })}
                <td className="ui-right me-result">{result && <>{result.average}% <strong>{result.grade}</strong></>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
