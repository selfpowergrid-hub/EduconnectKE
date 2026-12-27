import { useState } from 'react';
import { Printer } from 'lucide-react';
import { count, dayAfter, dayOf } from '../../lib/format';
import { printNotes } from '../../lib/printFollowUp';
import { Button, Dialog, Field, Notice } from '../../ui';

// The window for the notes that learners take home about their books.
//   learners  lines of get_library_standing(), or learnersOf(losses)
//   list      the titles, with their prices, and the picture of the school: useTitles
export default function NotesWindow({ open, learners, school, list, onClose }) {
  const today = dayOf();
  const [by, setBy] = useState(dayAfter(today, 7));
  const [hasPrices, setHasPrices] = useState(true);
  const [isBlocked, setIsBlocked] = useState(false);
  const isDay = !!by && by >= today;
  const print = () => {
    if (!isDay) return;
    const isThere = printNotes({ school, logo: list.logo, learners, by, priceOf: hasPrices ? (id) => list.title(id)?.price : null });
    setIsBlocked(!isThere);
    if (isThere) onClose();
  };
  return (
    <Dialog
      open={open} title="Notes to parents" onClose={onClose} onSubmit={print}
      footer={<><Button type="submit" variant="primary" icon={Printer} disabled={!isDay}>Print {count(learners.length, 'note')}</Button><Button onClick={onClose}>Cancel</Button></>}
    >
      {isBlocked && <Notice tone="bad">The browser did not open the window to print. Allow pop-up windows for this page, then press Print again.</Notice>}
      <p>Each learner gets a note to take home. It names the books that are missing, with their numbers, and has a place for the parent to sign. Cut the pages along the lines.</p>
      <Field label="The books should be back by" type="date" min={today} value={by} error={isDay ? undefined : by ? 'This day is over.' : 'Choose the day.'} onChange={(event) => setBy(event.target.value)} />
      <label className="lb-tick"><input type="checkbox" checked={hasPrices} onChange={(event) => setHasPrices(event.target.checked)} /><span>Say what a new copy of each book costs</span></label>
    </Dialog>
  );
}
