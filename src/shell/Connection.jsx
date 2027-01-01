import { useEffect, useState, useSyncExternalStore } from 'react';
import { CloudOff, CloudUpload, TriangleAlert } from 'lucide-react';
import { longDate } from '../lib/format';
import { sendNow, useUnsent } from '../lib/unsent';
import { Button } from '../ui';

const LATE = 2 * 24 * 60 * 60 * 1000;
const MINUTE = 60000;

function watchLine(tell) {
  window.addEventListener('online', tell);
  window.addEventListener('offline', tell);
  return () => { window.removeEventListener('online', tell); window.removeEventListener('offline', tell); };
}
const isOnline = () => navigator.onLine;

// Above every page but the two that say it themselves: whether there is internet, what still waits
// to be sent, and what needs an answer. Nothing while all is well.
//   isFromDevice   the school could not be asked at all, and the app goes by what is kept here
export default function Connection({ isFromDevice, page, go }) {
  const hasLine = useSyncExternalStore(watchLine, isOnline);
  const { words, since, isOffline, asksMarks, asksRegisters } = useUnsent();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), MINUTE);
    return () => clearInterval(timer);
  }, []);
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    await sendNow();
    setBusy(false);
  };

  const isHere = (id) => page?.id === id;
  const open = (id, label) => !isHere(id) && <Button small onClick={() => go(id)}>{label}</Button>;
  const off = !hasLine || isFromDevice || isOffline;
  const isLate = since && now - since > LATE;

  let line = null;
  if ((asksMarks && !isHere('exam-entries')) || (asksRegisters && !isHere('attendance'))) {
    line = {
      tone: 'bad', icon: TriangleAlert, text: 'Something you entered was not saved. It needs your answer.',
      actions: <>{asksMarks > 0 && open('exam-entries', 'Open Mark entry')}{asksRegisters > 0 && open('attendance', 'Open Attendance')}</>,
    };
  } else if (isLate) {
    line = {
      tone: 'bad', icon: CloudOff, text: `${words} waiting to be sent since ${longDate(new Date(since))}. Connect this device to the internet.`,
      actions: <Button small busy={busy} onClick={send}>Send now</Button>,
    };
  } else if (isHere('exam-entries') || isHere('attendance')) {
    return null;
  } else if (off) {
    line = {
      tone: 'warn', icon: CloudOff,
      text: `No internet. You can still enter marks and take the register.${words && ` Waiting to be sent: ${words}.`}`,
      actions: <>{open('exam-entries', 'Mark entry')}{open('attendance', 'Attendance')}</>,
    };
  } else if (words && now - since > MINUTE) {
    line = { tone: 'warn', icon: CloudUpload, text: `Waiting to be sent: ${words}.`, actions: <Button small busy={busy} onClick={send}>Send now</Button> };
  }
  if (!line) return null;
  const Icon = line.icon;
  return (
    <div className={`ui sh-line ui-tone-${line.tone}`} role="status">
      <Icon size={19} />
      <span>{line.text}</span>
      <span className="ui-actions">{line.actions}</span>
    </div>
  );
}
