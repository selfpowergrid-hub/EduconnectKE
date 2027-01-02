import { ago, longDate } from './format';
import { get } from './saving';
import { supabase } from './supabase';

// What the school computer says about itself and its backups (school-computer/database/around.sql). Only
// there, and only for an administrator.
export const askSchoolComputer = () => get(supabase.rpc('get_school_computer'));
export const askForBackup = () => get(supabase.rpc('ask_for_backup'));

const DAY = 24 * 60 * 60 * 1000;
const since = (at, now) => new Date(now) - new Date(at);

export const isBusy = (computer) => ['asked', 'running'].includes(computer?.backups[0]?.state);

// How the school stands if this computer breaks today: { tone, title, text }. A backup that is only on this
// computer goes with it, so what counts is the last one on a USB drive.
export function howSafe(computer) {
  const { now, last, last_on_drive: onDrive, backups } = computer;
  const latest = backups.find((one) => ['done', 'failed'].includes(one.state));
  const age = onDrive && since(onDrive.ended_at, now);
  const until = onDrive && `What was typed since ${longDate(onDrive.ended_at)} would be lost if this computer broke.`;
  if (!onDrive) {
    return {
      tone: 'bad', title: 'There is no backup on a USB drive yet',
      text: `${last ? 'There is one on this computer only. ' : ''}If this computer breaks or is stolen, everything is lost. Put a USB drive into it, and press the button.`,
    };
  }
  if (age > 7 * DAY) return { tone: 'bad', title: `The last backup on a USB drive is from ${longDate(onDrive.ended_at)}`, text: `${until} Put the drive into this computer, and press the button.` };
  if (latest?.state === 'failed') return { tone: 'bad', title: 'The last backup did not work', text: `${latest.problem} ${until}` };
  if (age > 2 * DAY) return { tone: 'warn', title: `The last backup on a USB drive is from ${longDate(onDrive.ended_at)}`, text: `${latest.problem || 'Is the drive in the computer?'} ${until}` };
  return { tone: 'good', title: `Backed up ${ago(onDrive.ended_at, new Date(now))}`, text: 'It was tried out, and read back from the USB drive to see that nothing is missing.' };
}
