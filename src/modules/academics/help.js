export const pages = {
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
      'Choose the level, grade, stream, term, year and subject.',
      'Type each score. Type X for a missed exam and Y for a cheating case.',
      'Go on to the next subject. Marks save by themselves.',
    ],
    tips: [
      'A teacher sees only the classes and subjects given to them.',
      'Without internet, marks stay on this device and are sent when the connection is back.',
      'Focus Mode hides the menu, so more of the class fits on the screen.',
    ],
  },
  attendance: {
    what: 'The daily register of a class, and a summary for any dates.',
    steps: ['Choose the class and the date.', 'Mark each learner.', 'Press Save Register.'],
    tips: ['The summary counts the days for each learner between two dates.'],
  },
  reports: {
    what: 'The report cards that parents receive at the end of a term.',
    steps: ['Choose the class and the term.', 'Look through them.', 'Print them all, or one learner’s.'],
  },
  'merit-list': {
    what: 'A whole class with all its subjects on one sheet.',
    steps: ['Choose the level, class, stream and exam.', 'Print it.'],
  },
  analysis: {
    what: 'Reports on how a class, a subject or a learner is doing: means, ranks and trends.',
    steps: ['Choose the class and the term.', 'Choose a report.', 'Print it.'],
  },
  'school-reports': {
    what: 'Lists for the whole school: learners, guardians, emergency contacts, the KEMIS register and enrolment.',
    steps: ['Choose a report, and a level or class if you want only a part.', 'Print it.'],
  },
  exams: {
    what: 'The exams that marks are entered for, and how much each one counts.',
    steps: ['Choose the level, grade and term.', 'Add each exam: its name, what it is out of, and its weight.', 'Check that the weights of a term add up to 100%.'],
  },
  subjects: {
    what: 'What is taught at each level. Exams and marks are kept for each subject.',
    steps: ['Choose a level.', 'Add each subject with its name and code.'],
  },
  grading: {
    what: 'The marks that make each grade. Report cards and marksheets use them.',
    steps: ['Choose a level.', 'Set the marks, the grade, and the points where you use them.', 'Save.'],
    tips: ['Senior secondary can use a scale like KCSE; the lower levels use the CBC levels.'],
  },
  'report-comments': {
    what: 'The remarks of the class teacher and the principal for each grade. Report cards choose from them.',
    tips: ['Remarks for one class are used in place of the general ones.'],
  },
  'teacher-allocations': {
    what: 'Who teaches what, and every staff sign-in. A teacher sees only the learners and exams of what is given to them here.',
    steps: ['Press Manage beside a teacher.', 'Give them a sign-in: an email and a password.', 'Add each subject with its grade, and a stream or all streams.'],
    tips: ['Choose the class teachers at the bottom of the page. Their names are printed on report cards.'],
  },
};

export const articles = [
  {
    id: 'enter-marks', page: 'exam-entries', title: 'Enter marks',
    keywords: 'enter marks scores exam entries entry record type save results',
    what: 'Type the scores of a class for one subject.',
    steps: ['Open Mark entry, under Academics.', 'Choose the level, grade, stream, term, year and subject.', 'Type each score. They save by themselves.'],
    tips: ['Type X for a missed exam and Y for a cheating case.', 'A teacher sees only the classes and subjects given to them.'],
  },
  {
    id: 'report-cards', page: 'reports', title: 'Print report cards',
    keywords: 'report card print pdf termly results parent',
    what: 'Make the report cards of a class or of one learner.',
    steps: ['Open Report cards, under Academics.', 'Choose the class and the term.', 'Look through them, then print or download.'],
  },
  {
    id: 'staff-logins', page: 'teacher-allocations', title: 'Give a member of staff a sign-in',
    keywords: 'staff teacher login create account password add employee sign in credentials bursar accountant auditor',
    what: 'Teachers, the bursar, the accountant and the auditor each sign in with their own password.',
    steps: [
      'Add the person in Staff, under People, if they are not there yet.',
      'Open Teacher allocation, under Academics, and press Manage beside their name.',
      'Choose the account type, and give an email and a password.',
      'Send them the email and the password. They can also sign in with their phone number.',
    ],
    tips: ['The phone number is the one on the Staff page.', 'The account type decides what they see: a teacher has Academics; a bursar, an accountant or an auditor has Finance.'],
  },
  {
    id: 'reset-teacher-password', page: 'teacher-allocations', title: 'A teacher cannot sign in',
    keywords: 'teacher cannot log login wrong password reset forgot problem sign in fails',
    what: 'They can choose a new password themselves. If that does not work, give them one.',
    steps: [
      'On the sign-in page they press Forgot it? and get a link by email.',
      'No email came? Open Teacher allocation, under Academics, and press Manage beside their name.',
      'Press Reset Password and send them the new one.',
    ],
    tips: ['The old password stops working at once.', 'Only the school’s admin can do this.'],
  },
  {
    id: 'allocations', page: 'teacher-allocations', title: 'Give a teacher their classes and subjects',
    keywords: 'teacher allocation assign subject class stream who teaches',
    what: 'A teacher sees only the learners and exams of what is given to them.',
    steps: ['Open Teacher allocation, under Academics, and press Manage beside the teacher.', 'Add each subject with its grade, and a stream or all streams.'],
  },
  {
    id: 'create-exams', page: 'exams', title: 'Create exams and set their weights',
    keywords: 'exam cat create weight term out of marks set up assessment test',
    what: 'Marks are entered for these exams, and report cards add them up by weight.',
    steps: ['Open Exams, under Academics.', 'Choose the level, grade and term.', 'Add each exam: its name, what it is out of, and its weight.', 'Check that the weights add up to 100%.'],
  },
  {
    id: 'subjects', page: 'subjects', title: 'Set up subjects',
    keywords: 'subjects subject add level exam academics learning areas',
    what: 'Exams and marks are kept for each subject.',
    steps: ['Open Subjects, under Academics.', 'Choose a level.', 'Add each subject with its name and code.'],
  },
  {
    id: 'grading', page: 'grading', title: 'Set up grading',
    keywords: 'grading grades bands marks to grade kcse cbc points scale report',
    what: 'It turns marks into grades on report cards and marksheets.',
    steps: ['Open Grading, under Academics.', 'Choose a level.', 'Set the marks for each grade, and the points where you use them.', 'Save.'],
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
