import { useState } from 'react';
import { Printer } from 'lucide-react';
import { Button, Dialog, Notice, Waiting } from '../../ui';

// The window with one thing that was recorded: a bill, a voucher, a payslip. Its printed form
// opens in a window of its own.
//   load     when a part of it is still asked for: until it is there, nothing can be printed
//   onPrint  prints it, and gives false when the browser did not open that window
//   problem  what went wrong with the last button
//   actions  other buttons
export default function Paper({ open, title, className, load, loading, onPrint, problem, actions, onClose, children }) {
  const [blocked, setBlocked] = useState(false);
  const isReady = !load || load.status === 'ready';
  return (
    <Dialog
      open={open} className={className} title={title} onClose={onClose}
      footer={<>{onPrint && <Button icon={Printer} variant="primary" disabled={!isReady} onClick={() => setBlocked(!onPrint())}>Print</Button>}{actions}<Button onClick={onClose}>Close</Button></>}
    >
      {problem && <Notice tone="bad">{problem}</Notice>}
      {blocked && <Notice tone="bad">The browser did not open the window to print. Allow pop-up windows for this page, then press Print again.</Notice>}
      {!isReady ? <Waiting label={loading} failed={load.status === 'failed'} onRetry={load.reload} /> : children}
    </Dialog>
  );
}

// What there is to know about it: [['Paid from', 'Main bank']]. What is empty is left out.
export const Facts = ({ facts }) => (
  <dl className="fi-facts">{facts.filter(([, value]) => value).map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
);
