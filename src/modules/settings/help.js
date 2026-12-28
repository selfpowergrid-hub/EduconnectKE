export const pages = {
  departments: {
    what: 'The parts of the app that your school uses. What is off is in nobody’s menu, and nobody can open it.',
    tips: ['Nothing is deleted when you switch a department off. Switch it on again, and it is all there.', 'What someone may do in a department follows from their roles, in Roles and access.'],
  },
  access: {
    what: 'Who can sign in, and what they can open. Someone with several roles gets what each of them gives.',
    steps: ['Press Give a sign-in to add someone from the staff list.', 'Press a name to change their roles or their password, or to take the sign-in away.', 'Press a cell in the table to change what a role may do in your school.'],
    tips: ['Each person sees a change when they next open the app. What they may no longer do stops at once.', 'You cannot change your own roles. Another administrator can.'],
  },
  'school-info': {
    what: 'The school’s name, logo and contacts. They are printed on report cards, receipts and statements.',
    steps: ['Fill in the name and motto, and add the logo.', 'Fill in the contacts, and the day the next term begins.', 'Choose the levels you teach.', 'Press Save at the foot of the page.'],
    tips: ['The levels decide which grades appear in the app. If a grade is missing somewhere, look here first.', 'Your school code is on this page, and a link for parents that has it already.'],
  },
};

export const articles = [
  {
    id: 'staff-logins', page: 'access', title: 'Give a member of staff a sign-in',
    keywords: 'staff teacher login create account password add employee sign in credentials bursar accountant auditor secretary librarian coach head of sports games teacher',
    what: 'Everyone signs in with their own password, and sees what belongs to their work.',
    steps: [
      'Add the person in Staff, under People, if they are not there yet.',
      'Open Roles and access, under Settings, and press Give a sign-in.',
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
      'No email came? Open Roles and access, under Settings, and press their name.',
      'Look at the address they sign in with. If it is not theirs, press Change the address.',
      'Press New password, and send them the new one.',
    ],
    tips: ['The old password stops working at once.', 'Only an administrator can do this.'],
  },
  {
    id: 'leaves', page: 'access', title: 'Someone leaves the school',
    keywords: 'leave left fired resign stop access remove block sign in staff teacher transfer take away delete',
    what: 'Take their sign-in away. They stay on the staff list, and what they did stays.',
    steps: ['Open Roles and access, under Settings, and press their name.', 'Press Take the sign-in away.'],
    tips: ['It works at once, also on a phone where they are still signed in.', 'If they come back, choose their roles there again.'],
  },
  {
    id: 'change-roles', page: 'access', title: 'Change what someone may do',
    keywords: 'role roles access permission rights allow see open change administrator deputy secretary two jobs several',
    what: 'A person can have several roles, such as teacher and bursar.',
    steps: ['Open Roles and access, under Settings, and press their name.', 'Choose their roles, and save.'],
    tips: ['To change what a role may do for everyone who has it, press its cell in the table on that page.', 'An administrator has everything. A deputy can be one too.'],
  },
  {
    id: 'switch-departments', page: 'departments', title: 'Switch a department on or off',
    keywords: 'department module on off enable disable hide finance academics library sports menu missing',
    what: 'Your menu then has only what your school uses.',
    steps: ['Open Departments, under Settings.', 'Press the switch beside the department.'],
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
];
