export const pages = {
  sports: {
    what: 'The squads of the school, today’s training, the matches and meets to come, and what still has to be done. A coach sees their own squads.',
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
    steps: ['Press a name to see the learner’s fitness, squads, training and consent.', 'Choose under “Show” to see who is not fit, or has no consent or no date of birth.', 'Press Print or Excel for the list as you see it.'],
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
    tips: ['The team list leaves out whoever is not fit that day, is too old, has no consent form, or whose parent said no. It says why.', 'What a member did in the squad stays when they are taken out.'],
  },
  'sports-progress': {
    what: 'How the term goes for each athlete: the goals, the training, the average in class and the words of the coach. A coach sees their own squads.',
    steps: ['Press a name to set goals, and to write for the report.', 'Choose under “Show” to see who has no goal, about whom the coach has not written, or whose average fell.', 'Press “Print the reports” for a page for each athlete in the list.'],
    tips: ['The average is the one on the report card. It says which exam or term it is of.', 'Coaches see the average only, never the marks.'],
  },
  'sports-progress-athlete': {
    what: 'One athlete in one term: goals, results, training, the average in class, and what the coach writes.',
    steps: ['Press “Set a goal”. It is a result to reach in an event or a fitness test, or something in words.', 'At the end of the term, press Write under “Words of the coach”.', 'Set the goals for next term, then press “Print the report”.'],
    tips: ['Whether a result or a figure is reached is seen from what was typed after meets and testing days.', 'For a goal in words, press Met, Partly or Not met.', 'The report goes home. It has no average, no ranking and nothing about health.'],
  },
  'sports-scholarships': {
    what: 'Who holds a sports scholarship, who gives it, until when, and how they do in sport and in class.',
    steps: ['Press “Record a scholarship” and choose the learner.', 'Give the last day, and what it depends on.', 'When it is renewed or ends, press Change and give the new last day.'],
    tips: ['The money is given as a bursary, in Finance.', 'Coaches do not see this page.'],
  },
  'sports-portfolios': {
    what: 'What an athlete has done, on paper for a scout, a club or a university. The list says who was given what, and which parent agreed.',
    steps: ['Ask the parent or guardian first.', 'Press “New portfolio”, choose the athlete, and say who it is for and who agreed.', 'Press Print beside it.'],
    tips: ['It has no health details and no name or phone of a parent. The photo is on it only when this year’s consent allows photos.', 'When a parent changes their mind, press “Take back”. It can then no longer be printed.'],
  },
  'sports-training': {
    what: 'The training of each squad in one week: the day, the time, the venue and how hard. Each session has a register.',
    steps: ['Press “New session” and choose the squad, the day and the venue.', 'To book it every week, give the last week under “Every week until”.', 'Press “Take the register” on the day.', 'Under “Attendance”, see how often each athlete came.'],
    tips: ['A venue is never booked for more squads than it takes at once.', '“Look out for” names whoever trains more hours than their age or the school’s limit, trains much more than before, or missed three sessions in a row. Days they are not fit do not count, unless the register has them there.'],
  },
  'sports-session': {
    what: 'One training session and its register.',
    steps: ['Mark each athlete present, late, absent or excused, or press “Mark all present” and change the others.', 'Press “Save the register”.'],
    tips: ['Athletes who are not fit are marked so, with what they must not do.', 'Excused days do not count against an athlete.', '“Call off” frees the venue. A session with a register cannot be called off.'],
  },
  'sports-fixtures': {
    what: 'The matches and meets of the squads: those to come, and those played.',
    steps: ['Press “New fixture” and choose the squad, the kind of match or meet and the day.', 'Press the fixture to pick the team, print the team list and type the result.'],
    tips: ['A fixture at a venue of the school takes the whole of it.', 'Friendlies and league matches give no medals.'],
  },
  'sports-fixture': {
    what: 'One match or meet: who was picked, how they did, and the list of the team.',
    steps: ['For a match, press “Pick the team”. For a meet, press “Enter athletes” under each event.', 'Press “Print the team list” to take it with you.', 'Afterwards, type the score, or the times, distances and places, then press Save.'],
    tips: ['Who is not fit that day, is too old, has no consent form, or whose parent said no cannot be picked. The reason shows beside their name.', 'A fixture that has passed takes the team as it played.', 'For a match away, press “Ask for a bus”. The transport office answers on this page. It shows only when the school has its buses in the app.'],
  },
  'sports-records': {
    what: 'The school records of each event, the results of a year of sport, and its medals.',
    steps: ['Choose “School records”, “Season results” or “Medals”.', 'Press “Add a record from before” to type a record that was set before the school used the app.'],
    tips: ['Records are worked out from the results. A better time, distance or score replaces the old one.', 'The first three of an event, and a team placed first, second or third, earn medals. Friendlies and league matches give none.'],
  },
  'sports-not-fit': {
    what: 'Athletes who cannot play for now, until when and what they must not do. What is wrong goes only to the head of sports.',
    steps: ['Press “Mark an athlete not fit”, choose the athlete and the kind.', 'Say what they must not do. Their coaches read it.', 'When they are well, the head of sports presses “Fit again” and says who decided it.'],
    tips: ['They are left out of team lists for as long as the record holds.', 'After a knock to the head they stay out until cleared, and at least 21 days.', 'Made by mistake? Who wrote it down can take it back that day, except after a knock to the head.'],
  },
  'sports-consent': {
    what: 'What each parent agreed to for a year of sport: playing, travel and photos. It is signed on paper, and recorded here.',
    steps: ['Press “Print forms for these” and give each parent theirs.', 'When a signed form comes back, press Record beside the learner, or tick several that have the same answers.', 'Choose yes or no to each question, and save.'],
    tips: ['No consent to play: the learner is not picked for a team. No consent to travel: not for a team that goes away.', 'Consent is for one year. The year of sport begins in December, when the schools close.'],
  },
  'sports-kit': {
    what: 'What kit the school has, who has it, and what became of what was lost.',
    steps: ['Under “What we have”, press “Add kit” for each kind, and say how many there are.', 'Under “Who has what”, press “Give out” and choose a squad, a learner or a coach.', 'When it comes back, press “Take back”. Say what is broken or lost.', 'Under “Lost and damaged”, press a name and say what happens: found, replaced, paid for, or nobody pays.'],
    tips: ['Type the number of each jersey when you give it out. The same number cannot be with two learners.', '“The family pays for it” sends it to Finance, who puts it on the invoice.', 'Print the list by squad, with room to sign.', 'What the school buys is recorded in Finance. Here you only count it.'],
  },
  'sports-settings': {
    what: 'The sports that the school plays and their events, the venues, the training rules, the fitness tests, who goes on the talent list, the words of the consent form, and whether parents see Sports.',
    steps: ['Tick the sports and press Add. Type one that is not in the list.', 'Press Change beside a sport to say whether its results are a match score or events such as races.', 'Under “Events”, add or stop the races, jumps and throws.', 'Add the venues, and say how many squads each takes at once.', 'Under “Training and safety”, say when a coach is warned, and how long a knock to the head keeps someone out.', 'Press “Add the usual tests”, or add your own.', 'Press Change beside a sport to say which tests matter for it.', 'Change the words of the consent form if the school has its own, and save.', 'Under “Parent portal”, say whether parents see Sports of their child.'],
    tips: ['A sport with a squad that still plays cannot be stopped. Stop the squad first.'],
  },
};

export const articles = [
  {
    id: 'sports-start', page: 'sports-settings', title: 'Set up sports for the first time',
    keywords: 'sports games start begin set up new department teams squads rugby football athletics',
    what: 'Four steps, once. From then on the squads are kept up to date.',
    steps: [
      'Switch Sports on in Settings, Modules, if it has no card.',
      'In Sports settings, tick the sports that the school plays.',
      'In Squads, press “Add a squad” for each team, and choose its coaches.',
      'Press the squad, then “Add learners”.',
    ],
    tips: ['A coach needs the role “Coach”, in Settings, Users and access.'],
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
      'Type which match it is, and give the day of the match. Check the age rule under “Born on or after”.',
      'Tick “The team goes away from school” if it does.',
      'Untick who does not play, and press “Print the list”.',
    ],
    tips: ['Who cannot be ticked is shown with the reason: not fit that day, too old, no date of birth, no consent form, or the parent said no.'],
  },
  {
    id: 'sports-match', page: 'sports-fixtures', title: 'Record a match and its result',
    keywords: 'fixture match game friendly league tournament county result score goals win lose draw scorer pick team',
    what: 'Add the match, pick the team, and type the score afterwards. The athletes’ results and medals follow from it.',
    steps: [
      'Open Fixtures, in Sports, and press “New fixture”. Choose the squad, the kind, who it is against and the day.',
      'Press “Pick the team”, tick who plays, and mark reserves.',
      'Press “Print the team list” to take it to the match.',
      'Afterwards, type our score and theirs, who played and who scored, then press “Save the result”.',
    ],
    tips: ['In a competition, give the place the school finished, for the medals.'],
  },
  {
    id: 'sports-meet', page: 'sports-fixtures', title: 'Record a meet: athletics or swimming',
    keywords: 'meet athletics swimming race relay jump throw time distance heats sports day county zone events entries records personal best',
    what: 'Enter athletes in events, and type their times or distances afterwards. Personal bests and school records are worked out.',
    steps: [
      'In Fixtures, press “New fixture” and choose the athletics or swimming squad, or the whole sport.',
      'Press the fixture, then “Enter athletes” and choose who takes part in each event.',
      'Afterwards, type each result and place, such as 2:05.3 or 4.52, then press “Save the results”.',
      'Open Results and records to see the records and the medals.',
    ],
    tips: ['A relay counts as one record, held by the runners together.'],
  },
  {
    id: 'sports-register', page: 'sports-training', title: 'Take the register of training',
    keywords: 'training practice register attendance present absent late coach session today',
    what: 'The coach marks who came, on a phone, as class registers are taken.',
    steps: [
      'Open Training, in Sports, and press “Take the register” on today’s session.',
      'Press “Mark all present”, then change who was late, absent or excused.',
      'Press “Save the register”.',
    ],
    tips: ['If the session is not there, press “New session” first.'],
  },
  {
    id: 'sports-hurt', page: 'sports-not-fit', title: 'Mark an athlete not fit',
    keywords: 'injury injured hurt sick ill concussion head knock not fit cannot play rest',
    what: 'They are left out of team lists until the day you give, or until the head of sports clears them.',
    steps: [
      'Open Not fit, in Sports, and press “Mark an athlete not fit”.',
      'Choose the athlete, the day it began and the kind.',
      'Say what they must not do. What is wrong is read only by the head of sports.',
    ],
    tips: ['After a knock to the head, send them to a health worker the same day.'],
  },
  {
    id: 'sports-return', page: 'sports-not-fit', title: 'Let an athlete play again',
    keywords: 'clear return fit again concussion doctor head knock recovered',
    what: 'The head of sports records the day and who decided that the athlete is fit.',
    steps: [
      'Open Not fit, and press “Fit again” beside the athlete.',
      'Give the day and the name of who decided, such as the doctor or clinical officer.',
    ],
    tips: ['After a knock to the head, not before the days that the school sets are over.'],
  },
  {
    id: 'sports-goals', page: 'sports-progress', title: 'Set goals for an athlete, and report on them',
    keywords: 'goal target aim progress report parents term coach comment words improve development personal best',
    what: 'Up to three goals for each sport in a term. The app shows how far there is to go, and the report tells the parents.',
    steps: [
      'Open Goals and reports, in Sports, and press the athlete.',
      'Press “Set a goal” and choose an event, a fitness test, or something in words.',
      'After each meet or testing day, the page shows whether it is reached.',
      'At the end of the term, press Write and say what went well and what comes next.',
      'Press “Print the report”, or print all of them from the list.',
    ],
    tips: ['In the last weeks of a term, the Overview reminds the coach whom to write about.'],
  },
  {
    id: 'sports-parents', page: 'sports-settings', title: 'Show Sports to parents',
    keywords: 'parents portal guardian family see show matches training results report coach words switch on off',
    what: 'A parent whose child is in a squad gets a Sports page in the parent portal. It is off until you switch it on.',
    steps: [
      'Open Sports settings and go to “Parent portal”, at the end.',
      'Read what parents see, and what they never see.',
      'Press “Show Sports to parents”.',
    ],
    tips: ['What a coach writes in a report shows there as soon as it is saved.', 'Parents see that a match is away, not where. They ask the school.', 'Children who never were in a squad have no Sports page.'],
  },
  {
    id: 'sports-kit-give', page: 'sports-kit', title: 'Give out jerseys and get them back',
    keywords: 'kit jersey uniform boots balls equipment issue give out return collect season borrow store',
    what: 'Each learner has what is on their name, until you take it back.',
    steps: [
      'Open Kit, in Sports. Under “What we have”, press “Add kit” if the jerseys are not in the list yet.',
      'Press “Give out”, choose the jerseys and the squad. Everyone who has none is ticked.',
      'Type the number on each jersey, give the day they must be back, and press “Give out”.',
      'At the end, choose the squad under “Who has what”, press “Tick all”, then “Take back”.',
      'Mark what is broken or lost, and save.',
    ],
    tips: ['Balls go to the coach: choose “Staff” and type how many.', 'The Overview says when kit is late, or when someone who left the school still has some.'],
  },
  {
    id: 'sports-kit-lost', page: 'sports-kit', title: 'A learner lost sports kit',
    keywords: 'lost broken damaged jersey kit pay charge replace fee invoice',
    what: 'Say what happens about it. Only Finance puts it on an invoice.',
    steps: [
      'In Kit, press “Take back” beside it, choose “Lost” and save.',
      'Under “Lost and damaged”, press the name.',
      'Choose what happens: it was found, they brought a new one, the family pays, or nobody pays.',
      'When the family pays, look at the amount and save. Finance sees it under “Sports charges”.',
    ],
    tips: ['Found after it was charged? Say so here. Finance is told to take the charge off.'],
  },
  {
    id: 'sports-portfolio', page: 'sports-portfolios', title: 'Make a portfolio for a scout or a university',
    keywords: 'portfolio scout university college club trial recommendation letter talent profile cv',
    what: 'A paper with the squads, personal bests, medals, results and fitness tests of one athlete.',
    steps: [
      'Ask the parent or guardian whether they agree.',
      'Open Portfolios, in Sports, and press “New portfolio”.',
      'Choose the athlete, say who it is for, and give the name of who agreed and the day.',
      'Add what the school says of them, if you like, and press “Make the portfolio”.',
      'Press Print beside it.',
    ],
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
      'In Settings, Users and access, give the person a sign-in with the role “Coach”.',
      'In Sports, Squads, press the squad, then “Change”.',
      'Under Coaches, choose them, and save.',
    ],
    tips: ['Only the head of sports and the administrator choose coaches.'],
  },
];
