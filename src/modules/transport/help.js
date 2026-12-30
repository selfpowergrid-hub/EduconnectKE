export const pages = {
  transport: {
    what: 'How the day scholars come to school, the buses of the school, and what still has to be done. The driver and the assistant of a bus see their own bus here.',
    tips: ['Press a figure to see who it is about.', 'Press a bus to see its learners, stop by stop.'],
  },
  'transport-ways': {
    what: 'How each day scholar comes to school and goes home: by school bus, walking, by matatu and so on. Boarders are not here.',
    steps: ['Press “By class” and choose a class.', 'Choose how each learner comes and goes, and for the bus also the bus and the stops.', 'Press Save.'],
    tips: ['“From Excel” gives you a list with every day scholar in it. Fill it in and bring it back.', 'Choose under “Show” who is not known yet, or waits for a seat.', 'Say who may collect a learner who does not go home alone.', 'When a learner becomes a boarder or leaves, their seat is free by itself.'],
  },
  'transport-lists': {
    what: 'Who is on each bus, at each stop, in the morning and in the afternoon.',
    steps: ['Choose the bus.', 'Press “Give learners a seat”, tick them, choose the stop, and save.', 'Press Print for the list that the assistant ticks every day of the week.'],
    tips: ['A bus never gets more learners than it has seats. One seat can be used by one learner in the morning and another in the afternoon.', 'The pencil beside a name changes their stop or bus.'],
  },
  'transport-buses': {
    what: 'The buses of the school, with their seats, route and papers.',
    steps: ['Press “Add a bus”, and type its name, number plate and seats.', 'Choose its route.', 'Type when the insurance and the inspection run out: the app warns you 30 days before.'],
    tips: ['Count the seats for learners only, without the driver and the assistant.', 'Learners lose their stops when a bus gets another route.'],
  },
  'transport-routes': {
    what: 'A route is the road that a bus drives, with its stops.',
    steps: ['Press “Add a route” and give it a name.', 'Type the stops in the order of the morning, with the times.', 'Press Save, then choose the route for a bus under Buses.'],
    tips: ['The place of a stop is for the live map that comes later. Stand at the stop with your phone and press the round button, or copy the two numbers from Google Maps.', 'A stop that learners use cannot be taken off.'],
  },
  'transport-crew': {
    what: 'The people of the staff who drive the buses, and those who look after the learners on them.',
    steps: ['Press “Add to the crew” and choose the person, what they do and their bus.', 'Type the number of the licence and the PSV badge, and when they run out.'],
    tips: ['To see their bus in the app, they need a sign-in with the role “Driver” or “Bus assistant”.', 'A driver sees how many learners there are, and no names.'],
  },
};

export const articles = [
  {
    id: 'transport-class', page: 'transport-ways', title: 'Write down how a class comes to school',
    keywords: 'mode of transport day scholars walk matatu boda bus parent class record',
    what: 'How every day scholar comes and goes, for a whole class at once.',
    steps: [
      'Open Ways to school, in Transport, and press “By class”.',
      'Choose the class. If most of them do the same, choose it under “Fill in” and press the button.',
      'Change the others, and press Save.',
    ],
  },
  {
    id: 'transport-start', page: 'transport-routes', title: 'Set up a school bus',
    keywords: 'new bus route stop driver assistant seats start begin',
    what: 'From an empty list to learners with a seat.',
    steps: [
      'In Routes and stops, make the route with its stops and times.',
      'In Buses, add the bus, and choose that route.',
      'In Crew, put the driver and the assistant on it.',
      'In Bus lists, give learners a seat, and print the list for the assistant.',
    ],
  },
  {
    id: 'transport-crew-opens', page: 'transport-crew', title: 'Let a bus assistant see their bus',
    keywords: 'assistant driver sign in phone role access own bus',
    what: 'On their phone they see the stops of their bus, and the assistant also the learners.',
    steps: [
      'In Settings, Users and access, give the person a sign-in with the role “Bus assistant” or “Driver”.',
      'In Transport, Crew, put them on their bus.',
      'They sign in on their phone, and their bus opens.',
    ],
    tips: ['A driver sees no names.'],
  },
];
