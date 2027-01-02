import { useEffect, useState } from 'react';
import { CloudDownload } from 'lucide-react';
import { dayAndTime } from '../lib/format';
import { get } from '../lib/saving';
import { supabase } from '../lib/supabase';

const OFTEN = 10 * 60 * 1000;

// Above every page online, for a school that keeps its records on its own computer: that this is a copy, and
// from when.
export default function CopyLine({ copy }) {
  const [now, setNow] = useState(copy);
  useEffect(() => {
    const look = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const found = await get(supabase.rpc('get_my_access'));
        if (found?.copy) setNow(found.copy);
      } catch (error) { console.error('Not asked again:', error); } // the last answer stays
    };
    const timer = setInterval(look, OFTEN);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="ui sh-line ui-tone-info" role="note">
      <CloudDownload size={19} />
      <span>{now.complete ? `You can look here, but not change anything. The school sent these figures on ${dayAndTime(now.figures_at)}.` : 'The school computer is still sending its first copy. Some lists are not complete yet.'}</span>
    </div>
  );
}
