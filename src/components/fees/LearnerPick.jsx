import { useState } from 'react';
import { count, nameOf } from '../../lib/format';
import { byAdmission, isFoundBy } from '../../lib/learners';
import { classOf } from '../../lib/useFeeList';
import { Button, Choice, Field } from '../../ui';

const MOST = 5;

// To choose one learner in a window: type a part of the name, then press the right one.
export default function LearnerPick({ book, value, onChange, error }) {
  const [text, setText] = useState('');
  const chosen = book.learner(value);
  if (chosen) {
    return (
      <div className="fe-picked">
        <p><strong>{nameOf(chosen)}</strong><span className="ui-small">{chosen.adm_no}, {classOf(chosen, book)}</span></p>
        <Button small onClick={() => onChange('')}>Choose another</Button>
      </div>
    );
  }
  const found = text.trim() ? book.students.filter(isFoundBy(text)).sort(byAdmission) : [];
  return (
    <div className="ui-choices">
      <Field label="Learner" type="search" placeholder="Name or admission number" autoComplete="off" value={text} error={error} hint={text.trim() ? (found.length ? undefined : 'Nobody has this name or number.') : undefined} onChange={(event) => setText(event.target.value)} />
      {found.length > 0 && (
        <div className="ui-choices" role="group" aria-label="Learners that match">
          {found.slice(0, MOST).map((one) => <Choice key={one.id} type="radio" name="learner" label={nameOf(one)} note={`${one.adm_no}, ${classOf(one, book)}`} checked={false} onChange={() => onChange(one.id)} />)}
          {found.length > MOST && <p className="ui-small">And {count(found.length - MOST, 'other')}. Type more of the name.</p>}
        </div>
      )}
    </div>
  );
}
