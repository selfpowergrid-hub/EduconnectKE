import { useState } from 'react';
import { UNKNOWN, Problem, inTime } from '../../signin/requests';
import { Button, Dialog, Field, Notice } from '../../ui';

// A second child at the same school. The school must have the same phone number for this child
// too: that is checked as for the first one.
export default function AddChild(props) {
  return props.open ? <Window {...props} /> : null;
}

function Window({ phone, onAdd, onClose }) {
  const [number, setNumber] = useState('');
  const [wrong, setWrong] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  const add = async () => {
    setProblem('');
    if (!number.trim()) { setWrong('Type the admission number.'); return; }
    setBusy(true);
    try {
      await inTime(onAdd(number.trim()));
      onClose();
    } catch (error) {
      if (!(error instanceof Problem)) console.error(error);
      setProblem(error instanceof Problem ? error.message : UNKNOWN);
      setBusy(false);
    }
  };

  return (
    <Dialog
      open title="Another child" onClose={() => { if (!busy) onClose(); }} onSubmit={add}
      footer={<><Button type="submit" variant="primary" busy={busy}>Show this child</Button><Button disabled={busy} onClick={onClose}>Cancel</Button></>}
    >
      <p>For a child at the same school, with the same phone number, {phone}.</p>
      <Field
        label="Admission number" autoComplete="off" autoCapitalize="characters" spellCheck={false}
        value={number} error={wrong} onChange={(event) => { setNumber(event.target.value); setWrong(''); }}
      />
      {problem && <Notice tone="bad">{problem}</Notice>}
    </Dialog>
  );
}
