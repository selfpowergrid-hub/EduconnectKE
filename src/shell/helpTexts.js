import { LOCK_AFTER } from '../signin/device';

// Help that belongs to no department.
export const pages = {
  home: {
    what: 'Where you land after signing in.',
    tips: ['Press Ctrl K anywhere to find a learner or a page.'],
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
    what: 'The search box at the top works on every page.',
    steps: ['Press Ctrl K, or the search box.', 'Type a part of a name, an admission number or the name of a page.', 'Press Enter to open the first result, or choose another.'],
  },
  {
    id: 'lock', title: 'The app asks for my password again',
    keywords: 'lock locked unlock password again idle minutes away desk sign in signed out keep shared computer',
    what: `It locks when nobody has used it for ${LOCK_AFTER / 60000} minutes, so that nobody else can use your sign-in.`,
    steps: ['Type your password. You go on where you were, and nothing is lost.', 'Leaving your desk? Press the round button at the top right, then Lock.'],
    tips: ['Is it someone else’s turn? They press Sign in as someone else.', 'On a computer that others use too, take out the tick at Keep me signed in when you sign in.'],
  },
  {
    id: 'forgot-password', title: 'Choose a new password',
    keywords: 'forgot forgotten password reset change new link email cannot sign in',
    what: 'You get a link by email. This is also how you change a password that you still know.',
    steps: ['Sign out. On the sign-in page, press Forgot it?', 'Type your email address or your phone number.', 'Open the link in the email, and choose a new password.'],
    tips: ['No email? Look in the spam folder, or ask your school’s admin for a new password.'],
  },
  {
    id: 'parent-login', title: 'How parents sign in',
    keywords: 'parent portal login sign in phone admission number school code guardian',
    what: 'Parents see results and fees without an account.',
    steps: ['On the sign-in page they choose Parent or guardian.', 'They type the school code, their phone number and the learner’s admission number.'],
    tips: ['The school code is asked only the first time on each phone or computer.', 'Either parent’s phone works if both are on the learner’s record.', 'A parent signs in separately for each child.'],
  },
  {
    id: 'parent-receipts', title: 'How parents print receipts and statements',
    keywords: 'parent receipt statement print pdf fees year download',
    what: 'Any receipt, and a full statement for any year.',
    steps: ['In the parent portal they open Fees.', 'They choose the year.', 'They press Receipt beside a payment, or Download Statement.'],
  },
  {
    id: 'popups', title: 'Printing does nothing',
    keywords: 'print pdf blocked popup pop-up not working statement receipt report window',
    what: 'A printout opens in a new window, and the browser may be blocking it.',
    steps: ['Allow pop-ups for this site in the browser. There is often a small sign at the end of the address bar.', 'Press Print again.'],
  },
];
