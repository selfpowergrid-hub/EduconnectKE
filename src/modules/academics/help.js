export const pages = {
  'academics-learners': {
    what: 'The learners of each class. A teacher sees those of their own classes.',
    steps: ['Choose a class, or type a name or an admission number.', 'Press a name to see the marks and the attendance of that learner.'],
    tips: ['Print gives the list as you see it.', 'To add a learner or change their details, somebody needs the module People.'],
  },
  'academics-learner': {
    what: 'The marks and the attendance of one learner.',
    tips: ['The average of a term shows once the exams with marks add up to 100%. Until then you see the average of the last exam.', 'The guardians and the other details are in People.'],
  },
  'academics-nominations': {
    what: 'Name a learner whom you saw do well in sport. The games teachers look at them, and you see here what came of it.',
    steps: ['Press Name a learner.', 'Choose the learner and the sport, and say what you saw.'],
  },
  academics: {
    what: 'Which registers and marks are in, and how each class is doing. Press a class or a list to open it.',
    tips: [
      'Registers that are not in yet come first.',
      'The lists without marks are those of exams that have begun.',
      'A class whose exams do not add up to 100% is marked. Its results would be wrong.',
      'A list without marks counts as nothing in the mean of a term. The mean is too low until the marks are in.',
    ],
  },
  'exam-entries': {
    what: 'Where marks are typed, for one class and subject at a time. Report cards and marksheets are made from them.',
    steps: [
      'Choose the class, stream, subject, term and year.',
      'Type each score, then press Enter or Next. Type X for a missed exam and Y for a cheating case. On a phone, press Missed or Cheating below the box.',
      'Go on to the next subject. Marks save by themselves.',
    ],
    tips: [
      'A teacher sees only the classes and subjects given to them.',
      'Without internet you can go on. Marks stay on this device and are sent when the connection is back. If someone else changed the same mark meanwhile, the app shows both and asks you.',
      'On a phone you type one exam at a time. Press Change to see your other lists, or to let a complete mark lead to the next learner by itself.',
      'When your papers are not in order, find each learner by number or name at the top of the list.',
      'On a computer, Hide the menu makes room for more of the class on the screen.',
      'Order puts the learners by number or by name, as on your own mark sheet.',
    ],
  },
  attendance: {
    what: 'The daily register of a class, and a summary for any dates.',
    steps: ['Choose the class and the date.', 'Mark who is absent or late, then press Mark the rest present.', 'Press Save the register.'],
    tips: ['Without internet the register stays on this device, and is sent when the connection is back.', 'Summary counts the days of each learner between two dates.', 'A register that nobody has marked prints with empty places, to fill in by hand.'],
  },
  reports: {
    what: 'The report cards that parents receive at the end of a term.',
    steps: ['Choose the class and the term.', 'Look through them.', 'Print them all, or one learner’s.'],
  },
  'merit-list': {
    what: 'A whole class with all its subjects on one sheet.',
    steps: ['Choose the class, the stream and the term.', 'Choose the whole term or one exam.', 'Choose Broadsheet, Marks or Grades, then print it.'],
    tips: ['A subject teacher sees only the subjects they teach, and the paper says so.'],
  },
  analysis: {
    what: 'Reports on how a class, a subject or a learner is doing: means, ranks and trends.',
    steps: ['Choose the class and the term.', 'Choose a report. What it shows is written under the boxes.', 'Press Print.'],
    tips: ['A dash means that there are no marks to work it out from.', 'The merit list can also be saved as an Excel file.'],
  },
  exams: {
    what: 'The exams that marks are entered for, and how much each one counts.',
    steps: ['Choose the class and the term.', 'Press Add an exam: its name, what it is out of, and how much it counts.', 'Together, the exams of a term must count for 100%. Set the weights changes them all at once.'],
    tips: ['Copy gives the same exams to other classes, or to another term.', 'An exam that has marks cannot be removed, and stays in its class.'],
  },
  subjects: {
    what: 'What each class is taught. Exams and marks are kept for each subject.',
    steps: ['Choose a class.', 'Press Add the usual subjects, then change what is different at your school.', 'Under What counts in the total, choose whether every subject counts, or only the best ones.'],
    tips: ['A subject that has marks cannot be removed.'],
  },
  grading: {
    what: 'The marks that make each grade. Report cards and marksheets use them.',
    steps: ['Choose a level, or one class.', 'Press Change them, then the pencil beside a grade.', 'Type the lowest mark of the grade. It reaches up to the next one.'],
    tips: ['Until you change them, a class uses the grades that come with the app.', 'Grades of one class are used in place of those of its level.'],
  },
  'report-comments': {
    what: 'The remarks of the class teacher and the principal for each mean grade. Report cards choose from them.',
    steps: ['Choose every class, or one.', 'Type the remarks, or press Fill in ready-made remarks. It fills only the empty ones.', 'Press Save.'],
    tips: ['Remarks for one class are used in place of those for every class.', 'With several wordings for a grade, learners do not all get the same one.'],
  },
  'teacher-allocations': {
    what: 'Who teaches what, and the class teachers. A teacher sees only the learners and exams of what is given to them here.',
    steps: ['Press Change beside a teacher.', 'Choose a class, and a stream or the whole class.', 'Tick the subjects, then give them.', 'Choose the class teachers at the bottom of the page.'],
    tips: ['A class teacher sees all the marks of the class. Their name is printed on its report cards.', 'Sign-ins and passwords are in Users and access, under Settings.'],
  },
};

export const articles = [
  {
    id: 'name-for-sports', page: 'academics-nominations', title: 'Tell the games teacher about a learner',
    keywords: 'nominate name recommend learner talent good runner player scout teacher sport',
    what: 'Seen someone run, jump or play well? Say so, and the games teachers will look.',
    steps: ['Open Name for Sports, in Academics.', 'Press Name a learner, and say what you saw.'],
  },
  {
    id: 'enter-marks', page: 'exam-entries', title: 'Enter marks',
    keywords: 'enter marks scores exam entries entry record type save results',
    what: 'Type the scores of a class for one subject.',
    steps: ['Open Mark entry, under Academics.', 'Choose the class, stream, subject, term and year.', 'Type each score. They save by themselves.'],
    tips: ['Type X for a missed exam and Y for a cheating case. On a phone, press Missed or Cheating below the box.', 'A teacher sees only the classes and subjects given to them.'],
  },
  {
    id: 'without-internet', page: 'exam-entries', title: 'Enter marks or take the register without internet',
    keywords: 'offline no internet connection network signal data bundle home wifi not sent waiting to be sent kept device phone',
    what: 'The app opens without internet, with your classes, your marks of this term and today’s registers.',
    steps: [
      'With internet, sign in once with the tick at Keep me signed in, and leave the app open for a minute.',
      'Without internet, open it as always. Type marks, or take the register and save it.',
      'Open the app when there is internet again. It sends everything by itself, and the line at the top goes away.',
    ],
    tips: [
      'If someone else saved another mark meanwhile, the app shows both. Choose which is right.',
      'The other pages need the internet.',
      'What is not sent is only on this device. Do not clear the browser before it is sent.',
      'Signing out takes your lists off this device. Do that on a phone or computer that is not yours.',
    ],
  },
  {
    id: 'report-cards', page: 'reports', title: 'Print report cards',
    keywords: 'report card print pdf termly results parent',
    what: 'Make the report cards of a class or of one learner.',
    steps: ['Open Report cards, under Academics.', 'Choose the class and the term, and what goes on the card: positions and school fees.', 'Press a name to see the card. Print it, download it or email it to the parent.', 'Print all cards prints the whole class.'],
    tips: ['Learners without marks are left out of Print all cards, unless you switch them on.', 'A teacher makes the cards of the class they are the class teacher of.'],
  },
  {
    id: 'allocations', page: 'teacher-allocations', title: 'Give a teacher their classes and subjects',
    keywords: 'teacher allocation assign subject class stream who teaches',
    what: 'A teacher sees only the learners and exams of what is given to them.',
    steps: ['Open Teacher allocation, under Academics, and press Change beside the teacher.', 'Choose a class, and a stream or the whole class.', 'Tick the subjects, then give them.'],
    tips: ['They also need a sign-in: an administrator gives it to them in Users and access, under Settings.'],
  },
  {
    id: 'create-exams', page: 'exams', title: 'Create exams and set their weights',
    keywords: 'exam cat create weight term out of marks set up assessment test',
    what: 'Marks are entered for these exams, and report cards add them up by weight.',
    steps: ['Open Exams, under Academics.', 'Choose the class and the term.', 'Press Add an exam: its name, what it is out of, and how much it counts.', 'Check that together they count for 100%.', 'Press Copy to give the same exams to other classes.'],
  },
  {
    id: 'subjects', page: 'subjects', title: 'Set up subjects',
    keywords: 'subjects subject add level exam academics learning areas',
    what: 'Exams and marks are kept for each subject.',
    steps: ['Open Subjects, under Academics.', 'Choose a class.', 'Press Add the usual subjects, or Add a subject.'],
  },
  {
    id: 'grading', page: 'grading', title: 'Set up grading',
    keywords: 'grading grades bands marks to grade kcse cbc points scale report',
    what: 'It turns marks into grades on report cards and marksheets.',
    steps: ['Open Grading, under Academics.', 'Choose a level, or one class.', 'Press Change them, then the pencil beside a grade.', 'Type the lowest mark of the grade, its points and its remark.'],
  },
  {
    id: 'forms-3-4', page: 'school-info', title: 'Use Form 3 and Form 4',
    keywords: 'form 3 4 844 old system secondary f3 f4 add form students',
    what: 'A senior secondary school can have Form 3 and 4 beside Grades 10 to 12.',
    steps: [
      'Open School profile, under Settings, and check that the levels include Senior Secondary.',
      'Form 3 and Form 4 then appear in every list of grades.',
      'Admit or import those learners as usual. “F3” and “form 4” are understood.',
    ],
  },
];
