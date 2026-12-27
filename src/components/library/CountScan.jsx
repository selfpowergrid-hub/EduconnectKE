import { useMemo, useRef, useState } from 'react';
import { ScanBarcode, X } from 'lucide-react';
import { inWords } from '../../lib/format';
import { books as booksIn, copiesIn, finder } from '../../lib/library';
import { get } from '../../lib/saving';
import { aboutSpecial, isSeen } from '../../lib/stockCount';
import { supabase } from '../../lib/supabase';
import { Button, Field, IconButton, Section } from '../../ui';

const LAST = 5;

// Whoever scans looks at the books, not at the screen. So a number that does not count makes a low
// sound, and a phone shakes.
let sound = null;
function buzz() {
  navigator.vibrate?.(200);
  try {
    sound ||= new AudioContext();
    const [tone, volume] = [sound.createOscillator(), sound.createGain()];
    tone.type = 'square';
    tone.frequency.value = 170;
    volume.gain.value = 0.08;
    tone.connect(volume).connect(sound.destination);
    tone.start();
    tone.stop(sound.currentTime + 0.25);
  } catch { /* it is on the screen too */ }
}

// The box of a count: every number that is scanned or typed is a book that is there.
//   list     the lines of the count: openRows().   special  what is special about some of the books
//   onSee    ([{ number, here }])                  onNew    there is a book that the page does not know
export default function CountScan({ school, books, rows, special, onSee, onNew }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [says, setSays] = useState(null);
  const [last, setLast] = useState([]); // numbers, the latest first
  const form = useRef(null);
  // books stay the same while someone scans, so this is made once.
  const copies = useMemo(() => books.flatMap((one) => one.numbers.map((number, i) => ({ id: number, number, title_id: one.title_id, i }))), [books]);
  const find = useMemo(() => finder(copies), [copies]);
  const rowOf = new Map(rows.map((row) => [row.id, row]));
  const letterOf = (copy) => rowOf.get(copy.title_id)?.letters[copy.i];

  const answer = (words, rest = '') => {
    setText(rest);
    setSays(words);
    if (words?.tone === 'warn' || words?.tone === 'bad') buzz();
    form.current?.querySelector('input')?.focus();
  };
  const see = (some) => {
    const fresh = some.filter((copy) => !isSeen(letterOf(copy)));
    if (fresh.length) onSee(fresh.map((copy) => ({ number: copy.number, here: true })));
    setLast((was) => [...some.map((copy) => copy.number).reverse(), ...was.filter((number) => !some.some((copy) => copy.number === number))].slice(0, LAST));
    return fresh;
  };
  const seeOne = (copy) => {
    const row = rowOf.get(copy.title_id);
    const letter = letterOf(copy);
    const what = `${copy.number}, “${row.title.name}”`;
    const here = row.letters.filter((one) => one === 'H').length;
    see([copy]);
    if (isSeen(letter)) return { tone: 'info', text: `${what}, was counted already.` };
    if (letter === 'o') return { tone: 'info', text: `${what}, is counted. The app says that someone has it, so it is taken back when the count is finished.` };
    if (letter === 'l') return { tone: 'info', text: `${what}, is counted. It had left the stock, and is in it again when the count is finished.` };
    return { tone: 'good', text: `${what}: ${here + 1} of ${here + row.letters.filter((one) => one === 'm').length + (letter === 'f' ? 1 : 0)}.` };
  };
  const look = async (event) => {
    event.preventDefault();
    const typed = text.trim();
    if (!typed || busy) return;
    const some = find(typed);
    if (some.length === 1) { answer(seeOne(some[0])); return; }
    if (some.length > 1) { answer({ tone: 'warn', text: `${some.length} books end with ${typed}. Type all of the number.` }, typed); return; }
    // Several in one go, such as 12, 15-20
    const { found, unknown, unclear } = /[\s,;]|\d-.*\d/.test(typed) ? copiesIn(typed, copies) : { found: [], unknown: [typed], unclear: [] };
    if (found.length) {
      const fresh = see(found);
      const wrong = [...unknown, ...unclear];
      answer({ tone: wrong.length ? 'warn' : 'good', text: `${booksIn(fresh.length)} counted${fresh.length < found.length ? `, ${found.length - fresh.length} of them before` : ''}.${wrong.length ? ` Not found: ${inWords(wrong, 6)}.` : ''}` }, wrong.join(', '));
      return;
    }
    setBusy(true);
    try {
      const { books: elsewhere } = await get(supabase.rpc('find_in_library', { p_school_id: school.id, p_text: typed }));
      const [one] = elsewhere;
      if (elsewhere.length === 1 && rowOf.has(one.title_id)) { await onNew(); answer({ tone: 'warn', text: `${one.number}, “${one.title}”, is new. Scan it once more.` }); } else {
        answer({ tone: 'warn', text: elsewhere.length === 1 ? `${one.number} is “${one.title}”, which is not in this count.` : elsewhere.length ? `${elsewhere.length} books end with ${typed}. Type all of the number.` : `There is no book with number ${typed}.` }, elsewhere.length === 1 ? '' : typed);
      }
    } catch (error) {
      console.error('The number was not looked up:', error);
      answer({ tone: 'warn', text: `No book in this count has number ${typed}.` }, typed);
    }
    setBusy(false);
  };
  const undo = (number) => { onSee([{ number, here: false }]); setLast((was) => was.filter((one) => one !== number)); setSays({ tone: 'info', text: `${number} does not count any more.` }); };

  return (
    <Section title="Which books are there?" description="Scan them one after the other, in any order. Or type their numbers, also several at once: 12, 15-20.">
      <form ref={form} className="lb-find lb-scan" onSubmit={look}>
        <Field label="Number in the book" placeholder="Type or scan it" autoComplete="off" autoFocus={window.matchMedia('(pointer: fine)').matches} value={text} onChange={(event) => setText(event.target.value)} />
        <Button type="submit" icon={ScanBarcode} busy={busy}>Count it</Button>
      </form>
      <p role="status" className={says ? `lb-says ui-tone-${says.tone}` : 'sr-only'}>{says?.text}</p>
      {last.length > 0 && (
        <ul className="lb-sum lb-last" aria-label="Counted last">
          {last.map((number) => {
            const [copy] = find(number);
            return (
              <li key={number}>
                <span><span className="lb-number">{number}</span> {rowOf.get(copy?.title_id)?.title.name}<span className="ui-small">{aboutSpecial(special.get(number))}</span></span>
                <IconButton icon={X} label={`${number} is not here`} onClick={() => undo(number)} />
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}
