// Help for People. pages: shown on the page itself. articles: "how do I" answers; page is
// the page the answer happens on, and keywords are other words people may ask with.
export const pages = {
  students: {
    what: 'Everyone on the register. Marks, fees, report cards and the parent portal all start from here.',
    steps: [
      'Choose a level and a grade, or type a name or an admission number.',
      'Press a name to open the page of that learner.',
      'Press + New to admit one learner, or Bulk Import to bring in a list from Excel.',
      'Press the pencil beside a learner to change their details.',
    ],
    tips: [
      'Bulk import understands “G10”, “g 10” and “form 3”.',
      'Add both parents under Parents / Guardians, so that either can use the parent portal.',
    ],
  },
  teachers: {
    what: 'Everyone who works at the school. A person must be here before they can get a sign-in.',
    steps: [
      'Add a staff member with their name and role.',
      'An administrator then gives them a sign-in in Roles and access, under Settings.',
    ],
  },
  'streams-dorms': {
    what: 'Streams split a grade into classes, such as 10A and 10B. Dorms are the boarding houses.',
    steps: [
      'Add a stream with a name and how many learners it can hold.',
      'Do the same for each stream.',
      'A boarding school adds its dorms in the same way.',
    ],
    tips: ['A stream belongs to the whole school. Create it once, not once for each grade.'],
  },
  'school-reports': {
    what: 'Lists for the whole school: learners, guardians, emergency contacts, the KEMIS register and enrolment.',
    steps: ['Choose a report.', 'Choose a class or a level, if you want only a part.', 'Press Print, or Excel to save the list as a file.'],
  },
};

export const articles = [
  {
    id: 'admit-student', page: 'students', title: 'Admit a learner',
    keywords: 'admit student learner add new register admission enrol enroll single',
    what: 'Put one learner on the register.',
    steps: [
      'Open Learners, under People, and press + New.',
      'Fill in the admission number, full name, grade and stream.',
      'Fill in the parents or guardians.',
      'Press Admit Student.',
    ],
    tips: ['Add both parents, so that either can use the parent portal.'],
  },
  {
    id: 'bulk-import', page: 'students', title: 'Bring in many learners from Excel',
    keywords: 'bulk import excel spreadsheet upload many students learners old list csv template mass',
    what: 'Add a whole list at once.',
    steps: [
      'Open Learners, under People, and press Bulk Import.',
      'Download the template and fill in one row for each learner.',
      'Save the file and upload it.',
      'Look at the preview, correct the rows marked red, then import.',
    ],
    tips: [
      '“G10”, “g 10”, “grade 10” and “form 3” are all understood.',
      'A grade that your school does not offer is refused, and the row says so.',
    ],
  },
  {
    id: 'guardians', page: 'students', title: 'Record both parents or guardians',
    keywords: 'parent guardian father mother both email phone contact two parents',
    what: 'A learner can have several guardians, each with their own phone and email.',
    steps: [
      'Find the learner in Learners and press the pencil.',
      'Fill in Father and Mother under Parents / Guardians.',
      'Press + Add another guardian if there is a third.',
      'Save.',
    ],
    tips: ['Either parent’s phone works in the parent portal, together with the admission number.'],
  },
  {
    id: 'wrong-grade', page: 'students', title: 'Move a learner to another class',
    keywords: 'student learner wrong grade change move edit class level fix stream',
    what: 'Change the class on the learner’s record.',
    steps: ['Find the learner in Learners and press the pencil.', 'Change the class or the stream.', 'Save.'],
  },
  {
    id: 'add-streams', page: 'streams-dorms', title: 'Add streams',
    keywords: 'streams stream class 10a 10b add create classes',
    what: 'Streams split a grade into classes, such as 10A and 10B.',
    steps: ['Open Streams and dorms, under People.', 'Add a stream with a name and how many learners it can hold.', 'Do the same for each one.'],
    tips: ['A stream belongs to the whole school. Create it once, not once for each grade.'],
  },
  {
    id: 'add-dorms', page: 'streams-dorms', title: 'Add dorms',
    keywords: 'dorm dormitory boarding boarder house add',
    what: 'For boarding schools. Dorms group the boarders.',
    steps: ['Open Streams and dorms, under People.', 'Add a dorm with a name and how many it can hold.', 'Choose the dorm on each boarder’s record.'],
    tips: ['A learner with a dorm counts as a boarder and is charged boarding fees.'],
  },
];
