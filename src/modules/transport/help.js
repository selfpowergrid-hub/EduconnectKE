export const pages = {
  transport: {
    what: 'How the day scholars come to school, the buses of the school, and what still has to be done. The driver and the assistant of a bus see their own bus here.',
    tips: ['Press a figure to see who it is about.', 'Press a bus to see its learners, stop by stop.'],
  },
  'transport-today': {
    what: 'Every bus with its morning and its afternoon: not started, on the way or finished, and how many learners are on it. The bus app of the crew sends it.',
    steps: ['Look first at what is red or orange at the top. Press “Say what was done” when it is solved.', 'Press “See who” to see when and where each learner got on and off.', 'Press “Report an absence” when a parent says that a learner stays away. The crew sees it at once.'],
    tips: ['The page looks again by itself every half a minute.', 'Choose another day to look back, or to see who will not come.', 'Red means a call for help, or a learner who was still marked on a bus after the trip ended. It stays until someone writes what was done.'],
  },
  'transport-live': {
    what: 'Every bus on a simple map: the school, the stops, and where each bus is. It draws the places where they really are, without roads.',
    steps: ['Look at the list beside the map: blue is as it should be, orange wants a look, and red wants someone now.', 'Press a bus, on the map or in the list, to see its stops, who is on it, and the phone number of its crew.', 'Press “In Google Maps” to see the street where it is.'],
    tips: ['The map looks again by itself every ten seconds.', 'Press + and − to go closer, and pull the map with the mouse.', 'A bus shows only while it is on a trip, and until the end of that day where its last trip ended.', 'If a phone broke in the middle of a trip, open the bus and press “End this trip”. Make sure first that nobody is left on it.'],
  },
  'transport-trips': {
    what: 'Every trip of every bus: when, who rode, and how late it was.',
    steps: ['Choose the days, and maybe a bus.', 'Press “Play” to see the trip again on the map.', 'Press anything in the list beside the map to go to that moment.'],
    tips: ['“Late” is the most that the bus was behind at any stop, by the times under Routes and stops.', 'Where a bus was is deleted after 90 days. The times, and who rode, are kept.', 'A broken line on the map means that the phone had no signal there.'],
  },
  'transport-warnings': {
    what: 'Everything that the buses warned about: what is still open, and how the rest ended.',
    steps: ['Look at the red ones first, and call the crew.', 'Press “Say what was done” when it is solved.'],
    tips: [
      'You are warned when the crew call for help, a learner is still marked on a bus that is at school or has ended its trip, a bus is more than a kilometre from its route, its phone is silent for 15 minutes, a trip should have ended an hour ago, or someone got off in the wrong place or was never marked.',
      'Some close by themselves, such as when the signal is back.', 'A bus that leaves its route is only seen when the school and all its stops are on the map.',
    ],
  },
  'transport-settings': {
    what: 'Where the school is, when the buses should be there and when they leave, and the days of each term.',
    steps: ['Stand at the school gate with your phone and press “I am at school now”, or copy the two numbers from Google Maps.', 'Type the times and the days of the terms, and press Save.'],
    tips: ['Without the place, the app cannot see that a bus has reached school: the assistant says it.'],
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
  'transport-parents': {
    what: 'What parents see of the bus in the parent portal, the codes that let them in, and what you write to them.',
    steps: ['Press “Show the bus to parents”. Someone who sets up Transport can do this.', 'Choose a bus, press “Make codes”, print them, and hand each family its own.', 'Press “Write to parents” when a bus is late or a road is closed.'],
    tips: [
      'Begin with the families of one bus. A parent without a code sees nothing of it.', 'The code is there because other people may know a parent’s phone number and the admission number.',
      'After ten wrong codes the page of that child is closed for an hour. A new code opens it at once.', 'When a parent says that a child does not come, it shows in Today’s trips with their name, and the crew sees it.',
    ],
  },
  'transport-fares': {
    what: 'What the bus costs from each stop for a term, one way and both ways. Finance puts it on the invoices.',
    steps: ['Choose the term.', 'Type the two prices of each stop, or fill in those of the term before.', 'Press “Save the prices”. Finance then charges them, under Bus fares.'],
    tips: [
      'One way is for a learner who takes the bus only in the morning, or only in the afternoon.', 'Who gets on at one stop and off at another pays the dearer one of the two.', 'A new price is for those who are charged from now on.',
      'Under “Who has paid” you see how each fare stands. The crew of a bus never sees it, and the app never tells them to leave a child behind.',
    ],
  },
  'transport-buses': {
    what: 'The buses of the school, with their seats, route and papers.',
    steps: ['Press “Add a bus”, and type its name, number plate and seats.', 'Choose its route.', 'Type when the insurance and the inspection run out: the app warns you 30 days before.'],
    tips: ['Count the seats for learners only, without the driver and the assistant.', 'Learners lose their stops when a bus gets another route.'],
  },
  'transport-routes': {
    what: 'A route is the road that a bus drives, with its stops.',
    steps: ['Press “Add a route” and give it a name.', 'Type the stops in the order of the morning, with the times.', 'Press Save, then choose the route for a bus under Buses.'],
    tips: ['With the place of a stop, the bus app knows when the bus is there. Stand at the stop with your phone and press the round button, or copy the two numbers from Google Maps.', 'A stop that learners use cannot be taken off.'],
  },
  'transport-crew': {
    what: 'The people of the staff who drive the buses, and those who look after the learners on them.',
    steps: ['Press “Add to the crew” and choose the person, what they do and their bus.', 'Type the number of the licence and the PSV badge, and when they run out.'],
    tips: ['To see their bus in the app, they need a sign-in with the role “Driver” or “Bus assistant”.', 'A driver sees how many learners there are, and no names.'],
  },
};

export const articles = [
  {
    id: 'transport-where', page: 'transport-live', title: 'See where a school bus is',
    keywords: 'gps tracking map location position find bus late parent asks where',
    what: 'When a parent calls to ask where the bus is.',
    steps: ['In Transport, open Live map.', 'Press the bus. Beside the map you see its next stop, how late it is, and who is on it.', 'Press “Call” to speak to its assistant.'],
  },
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
  {
    id: 'transport-absent', page: 'transport-today', title: 'Report that a learner does not take the bus',
    keywords: 'absent absence ill sick stay away not coming parent called holiday',
    what: 'So the bus does not wait, and nobody is worried.',
    steps: ['In Transport, Today’s trips, press “Report an absence”.', 'Type the name, choose the learner, the days, and the morning, the afternoon or both.', 'Press Save. The assistant sees it on their phone.'],
    tips: ['If they come after all, press the button at the end of their line. The assistant can also just let them on.'],
  },
];
