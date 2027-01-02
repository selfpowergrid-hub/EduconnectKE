import { AT_SCHOOL } from '../../lib/place';

export const pages = {
  settings: {
    what: 'The details of the school, the modules that it uses, and who can open them. Only administrators have it.',
    tips: ['Press a line to open it.'],
  },
  departments: {
    what: 'The modules that your school uses. What is off has no card, and nobody can open it.',
    tips: ['Nothing is deleted when you switch a module off. Switch it on again, and it is all there.', 'Who can open which module is in Users and access.'],
  },
  access: {
    what: 'Who can sign in, and which modules they can open. Their roles say what they start with, and you can choose any module for one person.',
    steps: ['Press Give a sign-in to add someone from the staff list.', 'Press a name to choose their modules, to change their roles or their password, or to take the sign-in away.', 'Press a cell in the table to change what a role may do for everyone who has it.'],
    tips: ['Someone with one module goes straight into it after signing in. Someone with more chooses between them.', 'Each person sees a change when they next open the app. What they may no longer do stops at once.', 'You cannot change your own roles. Another administrator can.'],
  },
  'school-info': {
    what: 'The school’s name, logo and contacts. They are printed on report cards, receipts and statements.',
    steps: ['Fill in the name and motto, and add the logo.', 'Fill in the contacts, and the day the next term begins.', 'Choose the levels you teach.', 'Press Save at the foot of the page.'],
    tips: ['The levels decide which grades appear in the app. If a grade is missing somewhere, look here first.', 'Your school code is on this page, and a link for parents that has it already.'],
  },
  'term-dates': {
    what: 'The first and the last day of each term, for this year and the next. Every module uses them: Stores to say how long things last, and Transport to know on which days buses are expected.',
    steps: ['Take the calendar of the Ministry, or that of your school.', 'Type the first and the last day of each term.', 'Press Save.'],
    tips: ['Leave a term empty when you do not know its days yet.', 'Type the dates of the next year before this one is over. Stores then sees past the holidays.'],
  },
  'school-computer': {
    what: 'Whether everything that the school typed is also on a USB drive. A backup is made every night by itself.',
    steps: ['Put a USB drive into the computer of the school.', 'Press Make a backup now.', 'Once a week, put in the other drive, and keep this one in another building.'],
    tips: ['A backup is opened and read before it says that it is done.', 'The password of the backups is on paper in the safe. Without it nobody can open them, also not the office of the app.'],
  },
};

export const articles = [
  {
    id: 'staff-logins', page: 'access', title: 'Give a member of staff a sign-in',
    keywords: 'staff teacher login create account password add employee sign in credentials bursar accountant auditor secretary librarian coach head of sports games teacher',
    what: 'Everyone signs in with their own password, and sees only their own modules.',
    steps: [
      'Add the person in Staff, under People, if they are not there yet.',
      'Open Users and access, under Settings, and press Give a sign-in.',
      'Choose the person and their roles, and give an email address and a password.',
      'Send them what is shown then. They can also sign in with their phone number.',
    ],
    tips: ['The phone number is the one on the Staff page.', 'A teacher sees learners only once they have classes, in Teacher allocation.'],
  },
  {
    id: 'reset-teacher-password', page: 'access', title: 'Someone on the staff cannot sign in',
    keywords: 'teacher staff cannot log login wrong password reset forgot problem sign in fails email address change',
    what: 'They can choose a new password themselves. If that does not work, give them one.',
    steps: [
      'On the sign-in page they press Forgot it? and get a link by email.',
      'No email came? Open Users and access, under Settings, and press their name.',
      'Look at the address they sign in with. If it is not theirs, press Change the address.',
      'Press New password, and send them the new one.',
    ],
    tips: ['The old password stops working at once.', 'Only an administrator can do this.'],
  },
  {
    id: 'leaves', page: 'access', title: 'Someone leaves the school',
    keywords: 'leave left fired resign stop access remove block sign in staff teacher transfer take away delete',
    what: 'Take their sign-in away. They stay on the staff list, and what they did stays.',
    steps: ['Open Users and access, under Settings, and press their name.', 'Press Take the sign-in away.'],
    tips: ['It works at once, also on a phone where they are still signed in.', 'If they come back, choose their roles there again.'],
  },
  {
    id: 'change-roles', page: 'access', title: 'Change what someone may do',
    keywords: 'role roles access permission rights allow see open change administrator deputy secretary two jobs several',
    what: 'A person can have several roles, such as teacher and bursar.',
    steps: ['Open Users and access, under Settings, and press their name.', 'Choose their roles, and save.'],
    tips: ['To change what a role may do for everyone who has it, press its cell in the table on that page.', 'An administrator has everything. A deputy can be one too.'],
  },
  {
    id: 'choose-modules', page: 'access', title: 'Choose which modules someone can open',
    keywords: 'module modules access person user open library finance academics sports people allow stop hide only librarian bursar assign give',
    what: 'A module that someone does not have is not on their screen, and the app refuses it when they type its address.',
    steps: ['Open Users and access, under Settings, and press their name.', 'Under Modules, choose for each one what they may do, or No access.', 'Press Save.'],
    tips: ['“As their roles say” takes away what you chose for them.', 'Someone without People sees only what their own module needs: the Library sees a name, a class and the books, never marks or fees.', 'An administrator always has everything.'],
  },
  {
    id: 'switch-departments', page: 'departments', title: 'Switch a module on or off',
    keywords: 'department module on off enable disable hide finance academics library sports menu missing',
    what: 'Then there are cards only for what your school uses.',
    steps: ['Open Modules, under Settings.', 'Press the switch beside the module.'],
    tips: ['Nothing is deleted when it is off.'],
  },
  {
    id: 'set-school-info', page: 'school-info', title: 'Fill in the school profile',
    keywords: 'school information name logo motto contact phone address branding profile setup',
    what: 'It is printed on report cards, invoices, receipts and statements.',
    steps: ['Open School profile, under Settings.', 'Fill in the name and motto, and add the logo.', 'Fill in the contacts.', 'Press Save at the foot of the page.'],
  },
  {
    id: 'institutional-levels', page: 'school-info', title: 'Choose the grades your school teaches',
    keywords: 'levels grades primary jss senior secondary form 3 4 which grades missing hide show 844 cbc institutional',
    what: 'The levels decide which grades appear everywhere in the app.',
    steps: ['Open School profile, under Settings.', 'Under Terms and levels, choose primary and junior secondary, senior secondary, or both.', 'Press Save.'],
    tips: ['If a grade you expect is missing, this is almost always why.'],
  },
  {
    id: 'school-code', page: 'school-info', title: 'Find your school code',
    keywords: 'school code sch login teacher parent share sign in where',
    what: 'Parents type it before their own details when they sign in.',
    steps: ['Press the round button at the top right. The code is there, and in School profile.', 'Or send the parents the link for parents, which has the code already. It is in School profile.'],
    tips: ['It never changes.', 'Staff do not need it.'],
  },
  ...(AT_SCHOOL ? [{
    id: 'backup', page: 'school-computer', title: 'Make a backup, and swap the USB drives',
    keywords: 'backup back up usb drive flash disk save copy lost stolen broken computer restore week swap',
    what: 'A backup is made every night. It helps only when it is on a USB drive, and the drive is not in the same building.',
    steps: ['Open This computer, under Settings. It says when the last backup was made.', 'Take the USB drive out of the computer of the school, and put the other one in.', 'Press Make a backup now, and wait until it says Backed up.', 'Take the first drive to another building.'],
    tips: ['If the computer breaks, the page READ ME on the drive says how another one takes its place.', 'Whoever finds a drive cannot open it without the password of the backups.'],
  }, {
    id: 'online-copy', page: 'school-computer', title: 'See whether the online copy is up to date',
    keywords: 'online copy internet send sending sync synchronise update parents code connect differs difference hotspot',
    what: 'When this computer has internet, it sends everything new to the app online. Nobody has to press anything.',
    steps: ['Open This computer, under Settings. Below the backup it says from when the online copy is.', 'To send at once, for example over the hotspot of a phone, press Send now.', 'If something differs, look at the list first. Then press Make the online copy the same.'],
    tips: ['Online, staff can look at everything, but change nothing. Changes are made at the school.', 'Parents see from when the figures are.'],
  }] : [{
    id: 'online-copy', page: 'school-copy', title: 'Work without internet, with a computer at the school',
    keywords: 'offline without internet school computer server code connect copy online read only cannot change',
    what: 'One computer at the school can hold the whole app, and send a copy here when it has internet.',
    steps: ['Ask the office of the app to set up the computer.', 'Open School computer, under Settings, and press Make a code.', 'Type the code at the school, in Settings, This computer.'],
    tips: ['From then on nobody can change anything here. Changes are made at the school.', 'The line above each page says from when the figures are.'],
  }]),
];
