import { ago, count, dayAndTime, longDate } from './format';
import { get } from './saving';
import { supabase } from './supabase';

// What the school computer says about itself and its backups (school-computer/database/around.sql). Only
// there, and only for an administrator.
export const askSchoolComputer = () => get(supabase.rpc('get_school_computer'));
export const askForBackup = () => get(supabase.rpc('ask_for_backup'));
// Everything that differs goes again, and the online copy becomes the same as this computer.
export const sendAgain = () => get(supabase.rpc('send_online_again'));

// The program that sends the online copy (school-computer/functions/online.js). Gives { ok } or { code, message }.
export async function askSender(what) {
  const { data, error } = await supabase.functions.invoke('online', { body: what });
  if (error) throw error;
  return data;
}

// Online, for an administrator of a school with a computer of its own, or that wants one.
export const askSchoolCopy = () => get(supabase.rpc('get_school_copy'));
export const makeCode = () => get(supabase.rpc('make_school_computer_code'));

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

const TWO_WEEKS = 14 * DAY;
const WAITS = {
  no_internet: 'It goes by itself as soon as there is internet.',
  busy: 'The online side is still busy with the last part.',
};

// How the online copy stands: { tone, title, text, isStuck }. isStuck: it does not go on by itself.
export function howSent({ now, online }) {
  const { complete, sent_at: sentAt, problem, behind, differences, refused, waiting, round, connected_at: since, compared_at: comparedAt } = online;
  const upTo = sentAt ? `What is online is from ${dayAndTime(sentAt)}.` : 'Nothing is online yet.';
  if (behind) {
    return {
      tone: 'bad', isStuck: true, title: 'The online copy is not where this computer left it',
      text: 'One of the two was put back from a backup, or a second computer is sending for this school too. Nothing is sent until you have looked at what differs, below.',
    };
  }
  if (problem === 'not_known') return { tone: 'bad', isStuck: true, title: 'The online side does not know this computer', text: `${upTo} Make a new code online, and type it in here.` };
  if (problem === 'other_version') return { tone: 'bad', isStuck: true, title: 'This computer has an older or a newer app than the one online', text: `${upTo} It goes on once this computer has the newest version. Tell the person who looks after it.` };
  if (problem && !WAITS[problem]) return { tone: 'bad', isStuck: true, title: 'The sending does not work', text: `${upTo} Everything in the school works as before. Tell the office of the app: ${problem === 'here' ? 'the program on this computer stopped' : problem.replace(/^failed /, '')}.` };
  if (differences.length && !comparedAt) return { tone: 'info', title: 'The online copy is being put right', text: `What differed goes again. ${WAITS[problem] || 'Both sides are compared right after it.'}` };
  if (differences.length) return { tone: 'bad', isStuck: true, title: 'The online copy is not the same as this computer', text: `${count(differences.length, 'list')} of the school ${differences.length === 1 ? 'differs' : 'differ'}. Look at what it is, below.` };
  const late = new Date(now) - new Date(sentAt || since) > TWO_WEEKS;
  if (late) return { tone: 'warn', isStuck: true, title: `Nothing was sent for ${Math.floor((new Date(now) - new Date(sentAt || since)) / DAY)} days`, text: `${upTo} Connect this computer to the internet for some minutes. The hotspot of a phone is enough.` };
  if (!complete) return { tone: 'info', title: 'The first copy is on its way', text: `${round ? `${round.sent} of ${count(round.parts, 'part')} are there. ` : ''}${WAITS[problem] || 'Everyone can go on working.'}` };
  if (refused.length) return { tone: 'warn', title: `${count(refused.length, 'person', 'people')} cannot sign in online`, text: `${upTo} Everything else is there.` };
  if (waiting && problem) return { tone: 'neutral', title: `${count(waiting, 'change')} ${waiting === 1 ? 'waits' : 'wait'} to be sent`, text: `${upTo} ${WAITS[problem]}` };
  return { tone: 'good', title: 'The online copy is up to date', text: `${upTo} ${waiting ? 'The newest changes follow within a minute.' : ''}` };
}

// The list that a table of the database holds, in words.
const NAMES = {
  '@sign-ins': 'Sign-ins of the staff', '@photos': 'Photos', school_registrations: 'School profile', fee_audit_logs: 'Log of changes', gl_journals: 'Journal entries', gl_journal_lines: 'Lines of the journal entries',
  gl_accounts: 'Chart of accounts', voteheads: 'Vote heads', pocket_money_txns: 'Pocket money', role_levels: 'What each role may do', staff_levels: 'What one person may do', fiscal_locks: 'Closed months',
  student_guardians: 'Parents and guardians', students: 'Learners', fee_doc_counters: 'Running numbers', attendance_records: 'Registers',
};
export const listName = (tab) => NAMES[tab] || (tab[0].toUpperCase() + tab.slice(1)).replaceAll('_', ' ');
