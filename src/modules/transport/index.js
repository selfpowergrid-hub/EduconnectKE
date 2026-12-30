import { Bus, BusFront, Footprints, IdCard, ListChecks, Route, Settings2 } from 'lucide-react';
import today from './home';
import { riders } from './search';

export default {
  key: 'transport',
  path: '/transport',
  label: 'Transport',
  icon: Bus,
  about: 'How day scholars come and go, buses, routes, stops and crews',
  card: 'Buses, routes and ways to school.',
  opens: 'transport.own',
  groups: [
    {
      pages: [
        {
          id: 'transport', path: '/transport', label: 'Overview', title: 'Transport', overview: true,
          about: 'How the day scholars come and go, and the buses of the school.',
          needs: 'transport.own',
          load: () => import('../../pages/transport/Transport'),
        },
        {
          id: 'transport-today', path: '/transport/today', label: 'Today’s trips', icon: BusFront, main: true,
          about: 'Where each bus is with its trips, who is on it, warnings, and who does not come.',
          words: 'trip live boarded on board absent absence warning emergency alert late day ill sick',
          needs: 'transport.see', edits: 'transport.edit',
          load: () => import('../../pages/transport/Today'),
        },
      ],
    },
    {
      label: 'Learners',
      pages: [
        {
          id: 'transport-ways', path: '/transport/ways', label: 'Ways to school', icon: Footprints, main: true,
          about: 'How each day scholar comes to school and goes home, and who may collect them.',
          words: 'mode of transport day scholars walk matatu boda bicycle car parent collect pick up day learners',
          needs: 'transport.see', edits: 'transport.edit',
          load: () => import('../../pages/transport/Ways'),
        },
        {
          id: 'transport-lists', path: '/transport/lists', label: 'Bus lists', icon: ListChecks, main: true,
          about: 'Who is on each bus, stop by stop, and the lists for the assistants to tick.',
          words: 'seats riders passengers manifest print register assistant who is on the bus',
          needs: 'transport.see', edits: 'transport.edit',
          load: () => import('../../pages/transport/BusLists'),
        },
      ],
    },
    {
      label: 'Set up',
      pages: [
        {
          id: 'transport-buses', path: '/transport/buses', label: 'Buses', icon: Bus,
          about: 'Every school bus with its number plate, seats, route, insurance and inspection.',
          words: 'vehicle van number plate insurance inspection seats capacity fleet',
          needs: 'transport.see', edits: 'transport.setup',
          load: () => import('../../pages/transport/Buses'),
        },
        {
          id: 'transport-routes', path: '/transport/routes', label: 'Routes and stops', icon: Route,
          about: 'The roads that the buses drive, with their stops and times.',
          words: 'route stop stage pick up drop off time timetable estate',
          needs: 'transport.see', edits: 'transport.setup',
          load: () => import('../../pages/transport/Routes'),
        },
        {
          id: 'transport-crew', path: '/transport/crew', label: 'Crew', icon: IdCard,
          about: 'Who drives each bus, and who looks after the learners on it.',
          words: 'driver assistant conductor licence psv badge staff',
          needs: 'transport.see', edits: 'transport.setup',
          load: () => import('../../pages/transport/Crew'),
        },
        {
          id: 'transport-settings', path: '/transport/settings', label: 'Settings', icon: Settings2,
          about: 'Where the school is, when the buses arrive and leave, and the dates of the terms.',
          words: 'term dates holiday calendar opening closing arrive leave place map school',
          needs: 'transport.setup', edits: 'transport.setup',
          load: () => import('../../pages/transport/TransportSettings'),
        },
      ],
    },
  ],
  today,
  learner: { needs: 'transport.see', load: () => import('./learner') },
  search: [riders],
  setup: [
    { id: 'transport-ways', page: 'transport-ways', table: 'transport_ways', title: 'Write down how day scholars come and go', why: 'A whole class fits on one page, or bring in a list from Excel.' },
    { id: 'transport-routes', page: 'transport-routes', table: 'transport_routes', title: 'Make the routes and their stops', why: 'With the times of the morning and the afternoon.', optional: true },
    { id: 'transport-buses', page: 'transport-buses', table: 'transport_buses', title: 'Add the school buses', why: 'With their seats and route. Then learners can be given a seat.', optional: true },
    { id: 'transport-crew', page: 'transport-crew', table: 'transport_crew', title: 'Put the crew on their buses', why: 'Drivers and assistants come from the staff list.', optional: true },
    { id: 'transport-settings', page: 'transport-settings', table: 'transport_settings', title: 'Say where the school is, and when the terms are', why: 'The bus app then knows when a bus is at school.', optional: true },
  ],
  help: () => import('./help'),
};
