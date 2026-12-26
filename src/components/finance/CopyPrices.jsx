import { useState } from 'react';
import { copyOf, savePrices, sheetsOf } from '../../lib/feeSheets';
import { className, count, inWords } from '../../lib/format';
import { saveProblem } from '../../lib/saving';
import { Button, Choice, Dialog, Notice, useToast } from '../../ui';

// The window to give other classes the fees of this one, with the prices for some learners.
//   describe(class)   what that class has now, in words
//   onDone(prices)    all rows of the year as they are then
export default function CopyPrices({ open, school, year, level, prices, classes, describe, onDone, onClose }) {
  const say = useToast();
  const [chosen, setChosen] = useState([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const others = classes.filter((code) => code !== level);
  const taken = chosen.filter((code) => sheetsOf(prices).ofClass(code).length);

  const copy = async () => {
    setBusy(true);
    setProblem('');
    let now = prices;
    const done = [];
    try {
      for (const to of chosen) {
        const { puts, removes } = copyOf({ from: level, to, schoolId: school.id, year, prices: now });
        await savePrices({ puts, removes });
        now = [...now.filter((row) => row.fee_level !== to), ...puts];
        done.push(to);
      }
      onDone(now);
      say(`${inWords(chosen.map((code) => className(code)))} ${chosen.length === 1 ? 'has' : 'have'} the fees of ${className(level)} now.`);
      onClose();
    } catch (error) {
      onDone(now);
      setChosen(chosen.filter((code) => !done.includes(code)));
      setProblem(`${done.length ? `${inWords(done.map((code) => className(code)))} ${done.length === 1 ? 'is' : 'are'} done, the others are not. ` : ''}${saveProblem(error)}`);
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open} title={`Copy the fees of ${className(level)}`} onClose={() => { if (!busy) onClose(); }} onSubmit={copy}
      footer={<><Button type="submit" variant="primary" busy={busy} disabled={!chosen.length}>{chosen.length ? `Copy to ${count(chosen.length, 'class', 'classes')}` : 'Copy'}</Button><Button disabled={busy} onClick={onClose}>Cancel</Button></>}
    >
      {problem && <Notice tone="bad">{problem}</Notice>}
      <p>For {year}, with the prices for some learners. Choose the classes that pay the same.</p>
      {taken.length > 0 && <Notice tone="warn">{inWords(taken.map((code) => className(code)))} {taken.length === 1 ? 'has' : 'have'} fees already. The copy takes their place.</Notice>}
      <div className="ui-choices" role="group" aria-label="Classes">
        {others.map((code) => <Choice key={code} type="checkbox" label={className(code)} note={describe(code)} disabled={busy} checked={chosen.includes(code)} onChange={(event) => setChosen(classes.filter((one) => (one === code ? event.target.checked : chosen.includes(one))))} />)}
      </div>
    </Dialog>
  );
}
