export const pages = {
  'school-info': {
    what: 'The school’s name, logo, contacts and payment details. They are printed on report cards, receipts and statements.',
    steps: ['Fill in the name and motto, and add the logo.', 'Fill in the contacts, and how parents pay: the paybill or bank account.', 'Choose the current term and year, and the levels you teach.', 'Press Save Changes.'],
    tips: ['The levels decide which grades appear in the app. If a grade is missing somewhere, look here first.', 'Your school code is on this page. Teachers and parents need it to sign in.'],
  },
};

export const articles = [
  {
    id: 'set-school-info', page: 'school-info', title: 'Fill in the school profile',
    keywords: 'school information name logo motto contact paybill bank branding profile setup',
    what: 'It is printed on report cards, invoices, receipts and statements.',
    steps: ['Open School profile, under Settings.', 'Fill in the name and motto, and add the logo.', 'Fill in the contacts, and the paybill or bank account.', 'Press Save Changes.'],
  },
  {
    id: 'institutional-levels', page: 'school-info', title: 'Choose the grades your school teaches',
    keywords: 'levels grades primary jss senior secondary form 3 4 which grades missing hide show 844 cbc institutional',
    what: 'The levels decide which grades appear everywhere in the app.',
    steps: ['Open School profile, under Settings, and go to Academic Configuration.', 'Choose Primary & JSS, Senior Secondary, or both.', 'Save.'],
    tips: ['If a grade you expect is missing, this is almost always why.'],
  },
  {
    id: 'school-code', page: 'school-info', title: 'Find your school code',
    keywords: 'school code sch login teacher parent share sign in where',
    what: 'Teachers and parents type it before their own details when they sign in.',
    steps: ['Press the round button at the top right. The code is there, and in School profile.', 'Send it to your teachers and parents.'],
    tips: ['It never changes.'],
  },
];
