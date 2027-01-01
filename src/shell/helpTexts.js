import { LOCK_AFTER } from '../signin/device';

// Help that belongs to no module, or to a page that all of them share.
export const pages = {
  home: {
    what: 'The modules that you can open. Press a card to go into one.',
    tips: [
      'All modules, at the top of the menu, brings you back here.',
      'What needs you today is on the first page of each module.',
      'The search here looks in all your modules. In a module it looks in that one only.',
    ],
  },
  learner: {
    what: 'One learner, with what each of your modules knows: marks, attendance, fees, books, sports, transport.',
    tips: [
      'To open another learner, search at the top of the page, or press Ctrl K.',
      'The average of a term shows once the exams with marks add up to 100%. Until then you see the average of the last exam.',
      'Edit details is there for whoever may change learners.',
    ],
  },
  'getting-started': {
    what: 'What to fill in first. The order matters: learners, for example, need streams.',
    steps: ['Start at the top. Each step opens the right page.', 'A step is ticked by itself once it is done.'],
  },
};

export const articles = [
  {
    id: 'find', title: 'Find a learner or a page quickly',
    keywords: 'search find ctrl k shortcut keyboard learner student page receipt quick',
    what: 'The search box at the top works on every page. In a module it finds what is in that module.',
    steps: ['Press Ctrl K, or the search box.', 'Type a part of a name, an admission number or the name of a page.', 'Press Enter to open the first result, or choose another.'],
  },
  {
    id: 'one-learner', title: 'See everything about one learner',
    keywords: 'learner student page profile details balance marks results average attendance guardian phone whole everything one',
    what: 'In People every learner has a page with their marks, attendance and fees together. Academics and Finance have their own, with only marks or only fees.',
    steps: ['Open the module, and press Ctrl K or the search box.', 'Type a part of the name, or the admission number.', 'Press Enter to open the first learner, or choose another.'],
    tips: ['Or press the name in Learners. In Fee balances, press the learner, then Open the learner’s page.'],
  },
  {
    id: 'lock', title: 'The app asks for my password again',
    keywords: 'lock locked unlock password again idle minutes away desk sign in signed out keep shared computer',
    what: `It locks when nobody has used it for ${LOCK_AFTER / 60000} minutes, so that nobody else can use your sign-in.`,
    steps: ['Type your password. You go on where you were, and nothing is lost.', 'Leaving your desk? Press the round button at the top right, then Lock.'],
    tips: ['Without internet your password also works, if you stay signed in on this device.', 'Is it someone else’s turn? They press Sign in as someone else.', 'On a computer that others use too, take out the tick at Keep me signed in when you sign in.'],
  },
  {
    id: 'forgot-password', title: 'Choose a new password',
    keywords: 'forgot forgotten password reset change new link email cannot sign in',
    what: 'You get a link by email. This is also how you change a password that you still know.',
    steps: ['Sign out. On the sign-in page, press Forgot it?', 'Type your email address or your phone number.', 'Open the link in the email, and choose a new password.'],
    tips: ['No email? Look in the spam folder, or ask an administrator of your school for a new password.'],
  },
  {
    id: 'parent-login', title: 'How parents sign in',
    keywords: 'parent portal login sign in phone admission number school code guardian',
    what: 'Parents see results and fees without an account.',
    steps: ['Send them the link for parents: it is in School profile, under Settings.', 'They open it, and type their phone number and the learner’s admission number.', 'For a second child at the school they press Another child, and type its admission number.'],
    tips: ['Without the link they choose Parent or guardian on the sign-in page, and type the school code the first time.', 'Either parent’s phone works if both are on the learner’s record.', 'After ten wrong tries they have to wait for a quarter of an hour.'],
  },
  {
    id: 'parent-receipts', title: 'How parents print receipts and statements',
    keywords: 'parent receipt statement print pdf fees year download',
    what: 'Any receipt, and a full statement for any year.',
    steps: ['In the parent portal they open Fees.', 'They choose the year.', 'They press Receipt beside a payment, or Statement for the whole year.'],
  },
  {
    id: 'popups', title: 'Printing does nothing',
    keywords: 'print pdf blocked popup pop-up not working statement receipt report window',
    what: 'A printout opens in a new window, and the browser may be blocking it.',
    steps: ['Allow pop-ups for this site in the browser. There is often a small sign at the end of the address bar.', 'Press Print again.'],
  },
];
