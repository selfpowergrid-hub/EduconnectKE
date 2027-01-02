import { useEffect, useState } from 'react';
import { TriangleAlert } from 'lucide-react';
import { askSchoolComputer, howSafe, howSent, isBusy } from '../lib/schoolComputer';
import { useLoad } from '../lib/useLoad';
import { Button } from '../ui';

const HOUR = 60 * 60 * 1000;

// On a school’s own computer, above every page of an administrator: when the school is not backed up, or
// its online copy needs someone.
export default function BackupLine({ go }) {
  const [computer, setComputer] = useState(null);
  const { reload } = useLoad('school-computer', askSchoolComputer, setComputer);
  useEffect(() => {
    const timer = setInterval(reload, HOUR);
    return () => clearInterval(timer);
  }, [reload]);
  const safe = computer && !isBusy(computer) ? howSafe(computer) : null;
  const sent = computer?.online ? howSent(computer) : null;
  const line = safe && safe.tone !== 'good' ? safe : sent?.isStuck ? sent : null;
  if (!line) return null;
  return (
    <div className={`ui sh-line ui-tone-${line.tone}`} role="status">
      <TriangleAlert size={19} />
      <span>{line.title}.</span>
      <span className="ui-actions"><Button small onClick={() => go('school-computer')}>Open This computer</Button></span>
    </div>
  );
}
