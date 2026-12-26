import { useState } from 'react';
import { longDate } from '../../lib/format';
import { books } from '../../lib/library';
import { Button, Choice, Dialog, Notice } from '../../ui';

const NOTHING = { picks: {}, typed: {}, partners: {}, isShared: false };

// The window with one title for a class: who gets a book, with which number, and who shares.
// Nothing is saved here. It changes what the page is going to give.
//   one     the row of this title in planClass()
//   draft   what was changed about it before.   onTick  takes the title, if it is not taken yet
export default function WhoGetsWindow({ open, klass, name, one, draft, onChange, onClose, onTick }) {
  const { title, rows, lines, without, shares, numbers, holders } = one;
  const was = { ...NOTHING, ...draft };
  const set = (values) => onChange({ ...was, ...values });
  // Who gets one stands here until the window is opened again, also when their tick is taken away.
  const [first] = useState(() => new Set(rows.filter((row) => row.isIn).map((row) => row.learner.id)));
  const [isAll, setIsAll] = useState(first.size === 0);
  const shown = isAll ? rows : rows.filter((row) => first.has(row.learner.id));
  const others = rows.length - first.size;
  const short = without.length + shares.length;

  const pick = (row, isIn) => {
    const { [row.learner.id]: _, ...picks } = was.picks;
    set({ picks: isIn === row.needs ? picks : { ...picks, [row.learner.id]: isIn } });
  };
  const type = (row, text) => {
    const { [row.learner.id]: _, ...typed } = was.typed;
    set({ typed: text ? { ...typed, [row.learner.id]: text } : typed });
  };
  // Enter, which a scanner types after the number, goes to the next box.
  const onKeyDown = (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    const boxes = [...event.currentTarget.closest('ul').querySelectorAll('input[data-number]')];
    boxes[boxes.indexOf(event.currentTarget) + 1]?.focus();
  };
  const titleOf = (loan) => `${klass.shortName(loan.title_id)}, ${loan.number}`;
  const status = (row) => {
    if (row.loan) return `Has ${row.loan.number}, since ${longDate(row.loan.given_on)}`;
    if (row.share) return `Shares ${row.share.number} with ${row.share.with_name}`;
    if (row.other) return `${row.other.with_id ? 'Shares' : 'Has'} ${titleOf(row.other)}`;
    if (row.getsOther) return `Gets ${klass.title(row.getsOther).title.name}`;
    return row.takes === 'no' ? 'Does not take the subject' : row.takes === null ? 'Nobody has said whether they take it' : row.takes === 'likely' ? 'Has marks in it' : '';
  };

  return (
    <Dialog
      open={open} className="ui-dialog-wide" title={title.name} onClose={onClose}
      footer={(
        <>
          {onTick && lines.length > 0 ? <Button variant="primary" onClick={onTick}>Take {books(lines.length)}</Button> : <Button variant="primary" onClick={onClose}>Done</Button>}
          {onTick && lines.length > 0 && <Button onClick={onClose}>Close</Button>}
          {draft && <Button variant="quiet" onClick={() => onChange(undefined)}>Start again</Button>}
        </>
      )}
    >
      <p>{lines.length ? `${books(lines.length)} for ${name}` : `${name}: nobody gets this book now`}. {numbers.length ? `${books(numbers.length)} on the shelf.` : 'There is none on the shelf.'}</p>
      {one.wrong.length > 0 && <Notice tone="bad">{one.wrong.length === 1 ? 'One number is' : `${one.wrong.length} numbers are`} not right. Look at the red {one.wrong.length === 1 ? 'box' : 'boxes'}.</Notice>}
      {short > 0 && holders.length > 0 && (
        <Choice type="checkbox" label="Let them share" note={`There is no book for ${short} of them. Each reads with someone who has one, until you give them their own.`} checked={was.isShared} onChange={(event) => set({ isShared: event.target.checked })} />
      )}
      {short > 0 && !holders.length && <Notice tone="warn">There is no book on the shelf for {short === 1 ? 'this learner' : `these ${short} learners`}.</Notice>}
      {shown.length > 0 && (
        <>
          {lines.length > 0 && <p className="ui-note">Type or scan another number where it is different. Those below it follow.</p>}
          <ul className="lb-who" aria-label={`Learners of ${name}`}>
            {shown.map((row) => {
              const { learner } = row;
              const text = was.typed[learner.id];
              const wrongId = `wrong-${learner.id}`;
              const isTyped = text !== undefined && row.number && text.trim() !== row.number;
              return (
                <li key={learner.id} className={row.isIn || row.loan ? undefined : 'lb-out'}>
                  <label className="lb-tick">
                    <input type="checkbox" checked={!!row.isIn || !!row.loan} disabled={!!row.loan} onChange={(event) => pick(row, event.target.checked)} />
                    <span><strong>{learner.name}</strong><span className="ui-small">{[learner.adm_no, status(row)].filter(Boolean).join(' · ')}</span></span>
                  </label>
                  {row.isIn && (row.number !== null ? (
                    <span className="lb-who-number">
                      <input
                        type="text" className="ui-input" data-number aria-label={`Number of the book for ${learner.name}`} autoComplete="off" autoCapitalize="characters" value={text ?? row.number ?? ''} aria-invalid={row.wrong ? true : undefined} aria-describedby={row.wrong ? wrongId : undefined}
                        onFocus={(event) => event.target.select()} onKeyDown={onKeyDown} onChange={(event) => type(row, event.target.value)} onBlur={() => { if (isTyped) type(row, row.number); }}
                      />
                      {row.wrong ? <span id={wrongId} className="ui-small lb-minus">{row.wrong}</span> : isTyped && <span className="ui-small">{row.number}</span>}
                    </span>
                  ) : row.withId ? (
                    <select className="ui-input lb-who-number" aria-label={`${learner.name} shares with`} value={row.withId} onChange={(event) => set({ partners: { ...was.partners, [learner.id]: event.target.value } })}>
                      {holders.map((holder) => <option key={holder.learner.id} value={holder.learner.id}>with {holder.learner.name}</option>)}
                    </select>
                  ) : <span className="ui-warn">No book left</span>)}
                </li>
              );
            })}
          </ul>
        </>
      )}
      {first.size > 0 && others > 0 && <div><Button small variant="quiet" aria-expanded={isAll} onClick={() => setIsAll(!isAll)}>{isAll ? 'Only those who get one' : `Show the other ${others === 1 ? 'learner' : `${others} learners`}`}</Button></div>}
    </Dialog>
  );
}
