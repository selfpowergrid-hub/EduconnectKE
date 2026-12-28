export const pages = {
  sports: {
    what: 'The squads of the school, who is in them, and what still has to be done. A coach sees their own squads.',
    tips: ['Press a figure to see what it is made of.', 'Press a squad to see its members.'],
  },
  'sports-testing': {
    what: 'The testing days of the school. On each, some classes do a few tests, such as a sprint and a jump.',
    steps: ['Press “New testing day” and choose the day, the classes and the tests.', 'Press the testing day to print sheets, or to type the figures.'],
    tips: ['The tests are chosen in Sports settings.'],
  },
  'sports-testing-day': {
    what: 'The figures of one testing day, typed test by test as they come from each station.',
    steps: ['Choose the test, and the class if you like.', 'Type each figure. Enter goes to the next learner.', 'Press Save.'],
    tips: ['A time over a minute is typed as 2:05 or 2.05.', '“Blank sheets” prints a page for each class, to write on at the track.', '“All figures” shows every test beside the others, to print or save.'],
  },
  'sports-talent': {
    what: 'Learners who stand out: from testing days, for having improved, and those a teacher named. A coach sees those who may suit their sports.',
    steps: ['Press a name to see why they are listed, and their results.', 'For each sport, choose Trial, Watch or Not now.', 'Add them to a squad when they have had their trial.'],
    tips: ['“Watch” brings a learner back when they are tested again.', 'Learners are compared with those of the same age and sex, by date of birth, not by class.'],
  },
  'sports-nominations': {
    what: 'A learner whom you saw do well can be named here. The games teachers decide, and you see what came of it.',
    steps: ['Press “Name a learner”.', 'Find the learner, say what you saw, and pick the sport if you know it.'],
    tips: ['Do not write about a learner’s health or family.'],
  },
  'sports-athletes': {
    what: 'Every learner who is in a squad, with their age, their squads and what their parent agreed to.',
    steps: ['Press a name to see the learner’s squads and consent.', 'Choose under “Show” to see who has no consent or no date of birth.', 'Press Print or Excel for the list as you see it.'],
    tips: ['A date of birth is added in the learner’s details, under People.', 'One learner can be in several squads.'],
  },
  'sports-squads': {
    what: 'The teams of the school. A squad is one sport, such as Football, for girls, boys or both, and often for an age.',
    steps: ['Press “Add a squad” and choose the sport, the name and who it is for.', 'Choose its coaches.', 'Press the squad to add its learners.'],
    tips: ['Set “Born on or after” when the competitions of the squad have an age rule. Learners born before it can still train, but are not picked for a team.', 'A coach changes their own squads only.'],
  },
  'sports-squad': {
    what: 'One squad: its members, its coaches, and the list of a team for a match or a meet.',
    steps: ['Press “Add learners”, tick who joins, and press Add.', 'Press Change beside a member to give a position or an event, or to take them out.', 'Press “Team list” to choose who plays, then print the list.'],
    tips: ['The team list leaves out whoever is too old, has no consent form, or whose parent said no. It says why.', 'What a member did in the squad stays when they are taken out.'],
  },
  'sports-consent': {
    what: 'What each parent agreed to for a year of sport: playing, travel and photos. It is signed on paper, and recorded here.',
    steps: ['Press “Print forms for these” and give each parent theirs.', 'When a signed form comes back, press Record beside the learner, or tick several that have the same answers.', 'Choose yes or no to each question, and save.'],
    tips: ['No consent to play: the learner is not picked for a team. No consent to travel: not for a team that goes away.', 'Consent is for one year. The year of sport begins in December, when the schools close.'],
  },
  'sports-settings': {
    what: 'The sports that the school plays, the fitness tests, who goes on the talent list, and the words of the consent form.',
    steps: ['Tick the sports and press Add. Type one that is not in the list.', 'Press “Add the usual tests”, or add your own.', 'Press Change beside a sport to say which tests matter for it.', 'Change the words of the consent form if the school has its own, and save.'],
    tips: ['A sport with a squad that still plays cannot be stopped. Stop the squad first.'],
  },
};

export const articles = [
  {
    id: 'sports-start', page: 'sports-settings', title: 'Set up sports for the first time',
    keywords: 'sports games start begin set up new department teams squads rugby football athletics',
    what: 'Four steps, once. From then on the squads are kept up to date.',
    steps: [
      'Switch Sports on in Settings, Departments, if it is not in the menu.',
      'In Sports settings, tick the sports that the school plays.',
      'In Squads, press “Add a squad” for each team, and choose its coaches.',
      'Press the squad, then “Add learners”.',
    ],
    tips: ['A coach needs the role “Coach”, in Settings, Roles and access.'],
  },
  {
    id: 'sports-testing-run', page: 'sports-testing', title: 'Run a testing day',
    keywords: 'fitness test sprint jump run talent new intake form one measure height weight sheets',
    what: 'Classes do a few tests; the figures are typed once, and the talent list is worked out from them.',
    steps: [
      'In Sports settings, press “Add the usual tests” if the school has none yet.',
      'In Testing, press “New testing day”, and choose the classes and the tests.',
      'Press “Blank sheets” and give each station its page.',
      'Afterwards, choose a test and type its figures down the list, then press Save.',
      'Open the Talent list to see who stands out.',
    ],
    tips: ['Each learner needs a date of birth and Boy or Girl, or they cannot be compared.'],
  },
  {
    id: 'sports-nominate', page: 'sports-nominations', title: 'Tell the games teacher about a learner',
    keywords: 'nominate name recommend learner talent good runner player scout teacher',
    what: 'Any teacher can name a learner for the talent list, without seeing anything else of Sports.',
    steps: [
      'Open Nominations, in Sports.',
      'Press “Name a learner”, find them, and say what you saw.',
      'Later, the same page says whether they are on trial, being watched or in a squad.',
    ],
  },
  {
    id: 'sports-team', page: 'sports-squad', title: 'Make the team list for a match',
    keywords: 'team list match game fixture meet competition county print players age upi birth certificate select pick',
    what: 'The list has each player’s admission number, date of birth, age, UPI, birth certificate number and photo.',
    steps: [
      'Open the squad, and press “Team list”.',
      'Type which match it is, and check the day under “Born on or after”.',
      'Tick “The team goes away from school” if it does.',
      'Untick who does not play, and press “Print the list”.',
    ],
    tips: ['Who cannot be ticked is shown with the reason: too old, no date of birth, no consent form, or the parent said no.'],
  },
  {
    id: 'sports-consent-forms', page: 'sports-consent', title: 'Get parents to sign consent',
    keywords: 'consent permission form parent guardian sign travel photo medical agree',
    what: 'Print a form for each athlete, have it signed, and record the answers.',
    steps: [
      'Open Consent, in Sports. It shows who has no form yet.',
      'Tick the learners, or leave them all, and press Print.',
      'When forms come back, press Record beside each learner.',
    ],
  },
  {
    id: 'sports-coach', page: 'sports-squads', title: 'Give a coach their squad',
    keywords: 'coach trainer games teacher squad assign give access own team',
    what: 'A coach sees and changes their own squads, and the talent list for their sports.',
    steps: [
      'In Settings, Roles and access, give the person a sign-in with the role “Coach”.',
      'In Sports, Squads, press the squad, then “Change”.',
      'Under Coaches, choose them, and save.',
    ],
    tips: ['Only the head of sports and the administrator choose coaches.'],
  },
];
