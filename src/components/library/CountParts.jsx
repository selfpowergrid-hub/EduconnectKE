import { useState } from 'react';
import { saveProblem } from '../../lib/saving';
import { wholeIn } from '../../lib/library';
import { differencesOf, differencesThen, progressOf, inTitles } from '../../lib/stockCount';
import { Badge } from '../../ui';

// Small parts of the pages about stock counts.

// What differs for a title, each with its colour and in words. isOver: the count is finished
export function Differences({ row, isOver }) {
  const some = (isOver ? differencesThen : differencesOf)(row);
  return some.length ? <span className="lb-tags">{some.map(([tone, words]) => <Badge key={words} tone={tone}>{words}</Badge>)}</span> : row.counted === null ? '–' : <Badge tone="good">Right</Badge>;
}

// How far a count is.   one  { counted, expected, done, titles }
export function Progress({ one }) {
  const part = one.expected ? Math.min(100, (one.counted / one.expected) * 100) : 0;
  return (
    <div className="lb-progress">
      <span className="lb-progress-line" role="progressbar" aria-label="Counted so far" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(part)}><i style={{ width: `${part}%` }} /></span>
      <span><strong>{progressOf(one)}</strong> <span className="ui-small">{one.done} of {inTitles(one.titles)}</span></span>
    </div>
  );
}

// The box with how many there are of a title. It is saved when someone leaves it or presses Enter,
// which goes on to the next one, so that a whole sheet can be typed in from top to bottom.
//   onSave  (quantity or null) sends it, and throws when it was not saved
export function Amount({ row, onSave }) {
  const [form, setForm] = useState({ of: row.quantity, text: row.quantity === null ? '' : String(row.quantity) });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  if (form.of !== row.quantity) { setForm({ of: row.quantity, text: row.quantity === null ? '' : String(row.quantity) }); }
  const save = async () => {
    const many = wholeIn(form.text);
    if (many === row.quantity || busy) return;
    if (Number.isNaN(many)) { setProblem('Type a number.'); return; }
    setBusy(true);
    setProblem('');
    try { await onSave(many); } catch (error) { setProblem(saveProblem(error).replace(/^It was not saved\. /, '')); }
    setBusy(false);
  };
  const next = (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    const boxes = [...event.target.closest('table').querySelectorAll('.lb-many input')];
    const to = boxes[boxes.indexOf(event.target) + (event.shiftKey ? -1 : 1)];
    if (to) { to.focus(); to.select(); } else save();
  };
  return (
    <span className="lb-many">
      <input
        className="ui-input" inputMode="numeric" autoComplete="off" aria-label={`How many of ${row.title.name} there are`} aria-invalid={problem ? true : undefined} aria-busy={busy}
        placeholder={row.is_typed || !row.seen ? '' : String(row.seen)} value={form.text} onChange={(event) => { const { value } = event.target; setForm((was) => ({ ...was, text: value })); setProblem(''); }} onBlur={save} onKeyDown={next}
      />
      {problem ? <span className="ui-small lb-minus" role="alert">{problem}</span> : !row.is_typed && row.seen > 0 && <span className="ui-small">{row.quantity !== null && `${row.seen} `}by number</span>}
    </span>
  );
}
