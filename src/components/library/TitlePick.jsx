import { useState } from 'react';
import { Plus } from 'lucide-react';
import { count } from '../../lib/format';
import { books, isbnIn, KINDS, placeOf, textOf } from '../../lib/library';
import { Button, Choice, Field } from '../../ui';

const MOST = 5;
const about = (one) => [KINDS[one.kind].name, placeOf(one), one.author, books(one.stock)].filter(Boolean).join(', ');

// To choose a title in a window: type a part of it, or scan the ISBN. taken: ids that are
// chosen on another line. onNew(text): makes a title that is not in the list yet.
export default function TitlePick({ titles, title, taken = [], onChange, onNew, error }) {
  const [text, setText] = useState('');
  if (title) {
    return (
      <div className="lb-picked">
        <p><strong>{title.name}</strong><span className="ui-small">{about(title)}</span></p>
        <Button small variant="quiet" onClick={() => { setText(''); onChange(''); }}>Change<span className="sr-only"> the title</span></Button>
      </div>
    );
  }
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const isbn = isbnIn(text);
  const free = titles.filter((one) => one.is_active && !taken.includes(one.id));
  const found = !words.length ? [] : isbn ? free.filter((one) => one.isbn === isbn) : free.filter((one) => { const all = textOf(one).toLowerCase(); return words.every((word) => all.includes(word)); });
  // A scanner ends with Enter: that takes the one that fits, and does not send the window.
  const onKeyDown = (event) => { if (event.key !== 'Enter') return; event.preventDefault(); if (found.length === 1) onChange(found[0].id); };
  return (
    <div className="ui-choices">
      <Field label="Title" type="search" placeholder="A part of the title, or the ISBN" autoComplete="off" value={text} error={error} onKeyDown={onKeyDown} onChange={(event) => setText(event.target.value)} />
      {words.length > 0 && (
        <div className="ui-choices" role="group" aria-label="Titles that match">
          {found.slice(0, MOST).map((one) => <Choice key={one.id} type="radio" name="title" label={one.name} note={about(one)} checked={false} onChange={() => onChange(one.id)} />)}
          {found.length > MOST && <p className="ui-small">And {count(found.length - MOST, 'other')}. Type more of the title.</p>}
          {onNew && <span className="ui-actions"><Button small icon={Plus} onClick={() => onNew(isbn ? { isbn } : { name: text.trim() })}>{found.length ? 'None of these: add a new title' : 'It is not in the list: add it'}</Button></span>}
        </div>
      )}
    </div>
  );
}
