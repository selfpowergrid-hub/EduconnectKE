import { useState } from 'react';
import { Check } from 'lucide-react';
import { placeOf } from '../../lib/library';
import { get } from '../../lib/saving';
import { aboutSpecial, isSeen } from '../../lib/stockCount';
import { supabase } from '../../lib/supabase';
import { useWindow } from '../../lib/useWindow';
import { Button, Dialog, Field, Notice } from '../../ui';
import { Differences } from './CountParts';

// The window with the books of one title in a count, to tick by number, and what there is to say
// about them. Ticks are sent by themselves; the remark is saved with the button.
export default function CountTitle({ open, school, countId, row, special, mayCount, onSee, onNoted, onClose }) {
  const [showsAway, setShowsAway] = useState(false);
  const { form, box, wrong, busy, close, save } = useWindow({ open, onClose, start: { note: row.note || '' } });
  const isChanged = form.note.trim() !== (row.note || '');
  const send = () => {
    if (!isChanged) { onClose(); return; }
    save({
      found: { ...(form.note.trim().length > 300 && { note: 'This is too long.' }) },
      send: () => get(supabase.rpc('note_library_count', { p_school_id: school.id, p_count_id: countId, p_title_id: row.id, p_note: form.note })),
      done: async () => { onNoted(form.note.trim() || null); onClose(); },
    });
  };
  const all = row.numbers.map((number, i) => ({ number, letter: row.letters[i] }));
  const isAway = ({ letter }) => letter === 'o' || letter === 'l';
  const near = all.filter((one) => !isAway(one));
  const away = all.filter(isAway);
  const left = near.filter((one) => !isSeen(one.letter));
  const chips = (some) => (
    <div className="lb-has" role="group" aria-label="Numbers">
      {some.map(({ number, letter }, i) => (
        <button key={number} type="button" data-first={i ? undefined : ''} className={`lb-book lb-short${isSeen(letter) ? ' is-marked ui-tone-good' : ''}`} aria-pressed={isSeen(letter)} disabled={!mayCount} onClick={() => onSee([{ number, here: !isSeen(letter) }])}>
          {isSeen(letter) && <Check size={16} strokeWidth={2.6} aria-hidden="true" />}<span className="lb-number">{number}</span>{special.has(number) && isSeen(letter) && <span className="ui-small">{aboutSpecial(special.get(number))}</span>}
        </button>
      ))}
    </div>
  );
  return (
    <Dialog
      open={open} className="ui-dialog-wide" title={row.title.name} onClose={close} onSubmit={mayCount ? send : undefined}
      footer={mayCount ? <><Button type="submit" variant="primary" busy={busy}>{isChanged ? 'Save the remark' : 'Done'}</Button>{isChanged && <Button disabled={busy} onClick={close}>Close</Button>}</> : <Button onClick={onClose}>Close</Button>}
    >
      <div className="lb-form">
        {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
        <div className="lb-part">
          <p>{[placeOf(row.title), row.title.shelf && `shelf ${row.title.shelf}`].filter(Boolean).join(', ')}. {row.expected} should be on the shelf{row.counted === null ? ', and none is counted yet.' : row.is_typed ? `, and ${row.counted} ${row.counted === 1 ? 'was' : 'were'} typed in${row.typed_by ? ` by ${row.typed_by}` : ''}.` : `, and ${row.seen} ${row.seen === 1 ? 'was' : 'were'} seen.`} {row.counted !== null && <Differences row={row} />}</p>
          {row.is_typed && row.missing > 0 && <Notice>Nobody knows yet which are missing. Tick the ones that are there, or the app chooses{row.seen ? '' : ' those without a number first'}.</Notice>}
        </div>
        <div className="lb-part">
          <h3>Tick what is there</h3>
          {near.length > 0 ? chips(near) : <p>None of them should be on the shelf.</p>}
          {mayCount && near.length > 0 && (
            <div className="ui-actions">
              {left.length > 0 && <Button small onClick={() => onSee(left.map(({ number }) => ({ number, here: true })))}>{left.length === near.length ? `All ${near.length} are here` : `The other ${left.length} are here too`}</Button>}
              {left.length < near.length && <Button small variant="quiet" onClick={() => onSee(near.filter((one) => isSeen(one.letter)).map(({ number }) => ({ number, here: false })))}>Untick all</Button>}
            </div>
          )}
          {away.length > 0 && (showsAway ? <><p>These are given out or have left the stock. Tick one if it is here all the same.</p>{chips(away)}</>
            : <button type="button" className="ui-link" onClick={() => setShowsAway(true)}>{away.length} more {away.length === 1 ? 'is' : 'are'} given out or left the stock</button>)}
        </div>
        {mayCount ? <Field label="Remark" hint="It stands behind the title in the report" placeholder="Such as 3 are at the bookbinder" {...box('note')} /> : row.note && <p>{row.note}</p>}
      </div>
    </Dialog>
  );
}
