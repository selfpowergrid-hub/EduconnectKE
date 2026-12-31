import { useEffect, useState } from 'react';
import { get } from '../../lib/saving';
import { className } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { Button, Field, Notice } from '../../ui';

// A learner of the school, found by name or admission number.
//   who       the one that was chosen: { student_id, name, level_id, stream }, or null
//   onChoose  (learner, or null to choose another). Leave it out when it cannot be changed
//   error     what is wrong
//   by        the function that looks for them: each department may ask only its own
export default function FindLearner({ who, schoolId, error, by = 'find_sports_learners', onChoose }) {
  const [find, setFind] = useState('');
  // Asked a moment after the last letter, not after each one.
  const [asked, setAsked] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setAsked(find.trim()), 250);
    return () => clearTimeout(timer);
  }, [find]);
  const [found, setFound] = useState([]);
  const search = useLoad(!who && asked.length >= 2 ? asked : null, () => get(supabase.rpc(by, { p_school_id: schoolId, p_text: asked })), setFound);
  const isSought = find.trim().length >= 2 && asked === find.trim() && search.status === 'ready';

  if (who) {
    return (
      <div className="sp-chosen">
        <p><strong>{who.name}</strong>{who.level_id && <span className="ui-small">{className(who.level_id, who.stream)}</span>}</p>
        {onChoose && <Button small variant="quiet" onClick={() => { setFind(''); setAsked(''); onChoose(null); }}>Choose another</Button>}
      </div>
    );
  }
  return (
    <div className="sp-part">
      <Field label="Learner" type="search" placeholder="Type a name or an admission number" autoComplete="off" value={find} error={error} onChange={(event) => setFind(event.target.value)} />
      {search.status === 'failed' && <Notice tone="bad" action={<Button small onClick={search.reload}>Try again</Button>}>The search did not answer.</Notice>}
      {isSought && (found.length ? (
        <ul className="sp-rows" aria-label="Learners found">
          {found.map((one) => (
            <li key={one.student_id}>
              <span>{one.name}<span className="ui-small">{[one.adm_no, className(one.level_id, one.stream)].filter(Boolean).join(', ')}</span></span>
              <Button small aria-label={`Choose ${one.name}`} onClick={() => onChoose(one)}>Choose</Button>
            </li>
          ))}
        </ul>
      ) : <p>No learner found. Try another part of the name.</p>)}
    </div>
  );
}
