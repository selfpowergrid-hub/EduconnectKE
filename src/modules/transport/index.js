import { BadgeCheck, Banknote, Bus, BusFront, CalendarCheck, ChartColumn, Footprints, Fuel, History, IdCard, ListChecks, MapPinned, MessageSquareText, Route, Settings2, TriangleAlert } from 'lucide-react';
import today from './home';
import { riders } from './search';

export default {
  key: 'transport',
  path: '/transport',
  label: 'Transport',
  icon: Bus,
  about: 'How day scholars come and go, where the buses are, what they cost, routes, stops and crews',
  card: 'Buses on the map, routes and ways to school.',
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
      ],
    },
    {
      label: 'Today',
      pages: [
        {
          id: 'transport-live', path: '/transport/live', label: 'Live map', icon: MapPinned, main: true,
          about: 'Where every bus is now, how it is doing, and who is on it.',
          words: 'gps tracking track location where is the bus now late signal position watch',
          needs: 'transport.see', edits: 'transport.edit',
          load: () => import('../../pages/transport/LiveMap'),
        },
        {
          id: 'transport-today', path: '/transport/today', label: 'Today’s trips', icon: BusFront, main: true,
          about: 'Each bus with its morning and its afternoon, warnings, and who does not come.',
          words: 'trip boarded on board absent absence warning emergency alert day ill sick',
          needs: 'transport.see', edits: 'transport.edit',
          load: () => import('../../pages/transport/Today'),
        },
        {
          id: 'transport-trips', path: '/transport/trips', label: 'Trips', icon: History,
          about: 'Every trip that was made, with a replay on the map.',
          words: 'history replay play back past late lateness punctual distance kilometres route log record',
          needs: 'transport.see', edits: 'transport.edit',
          load: () => import('../../pages/transport/Trips'),
        },
        {
          id: 'transport-warnings', path: '/transport/warnings', label: 'Warnings', icon: TriangleAlert,
          about: 'What the buses warned about, and what was done.',
          words: 'alert emergency safety left on bus off route no signal incident closed',
          needs: 'transport.see', edits: 'transport.edit',
          load: () => import('../../pages/transport/Warnings'),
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
        {
          id: 'transport-parents', path: '/transport/parents', label: 'Parents', icon: MessageSquareText,
          about: 'Whether parents see the bus, their bus codes, and messages to them.',
          words: 'parent portal guardian family code pin message notice sms late announcement follow track child',
          needs: 'transport.edit', edits: 'transport.edit',
          load: () => import('../../pages/transport/Parents'),
        },
      ],
    },
    {
      label: 'Vehicles',
      pages: [
        {
          id: 'transport-bookings', path: '/transport/bookings', label: 'Bookings', icon: CalendarCheck,
          about: 'A bus for a match or an outing: who asks for one, and what is booked.',
          words: 'book hire trip outing tour excursion match game away fixture sports reserve request bus free',
          needs: 'transport.see', edits: 'transport.edit',
          load: () => import('../../pages/transport/Bookings'),
        },
        {
          id: 'transport-costs', path: '/transport/costs', label: 'Fuel and service', icon: Fuel,
          about: 'What each bus used, what was done to it, and when its next service is.',
          words: 'fuel diesel petrol litres kilometres mileage odometer repair garage mechanic maintenance tyres service cost expense',
          needs: 'transport.see', edits: 'transport.edit',
          load: () => import('../../pages/transport/Costs'),
        },
        {
          id: 'transport-papers', path: '/transport/papers', label: 'Papers', icon: BadgeCheck,
          about: 'Insurance, inspection, licences and PSV badges, with what runs out first at the top.',
          words: 'documents insurance inspection licence license psv badge expiry expire renew ntsa sticker',
          needs: 'transport.see', edits: 'transport.edit',
          load: () => import('../../pages/transport/Papers'),
        },
        {
          id: 'transport-reports', path: '/transport/reports', label: 'Transport reports', icon: ChartColumn,
          about: 'Ways to school by class, who rode, late trips, absences and the cost of each bus.',
          words: 'report statistics summary list print excel punctual lateness attendance cost month bill',
          needs: 'transport.see',
          load: () => import('../../pages/transport/TransportReports'),
        },
      ],
    },
    {
      label: 'Set up',
      pages: [
        {
          id: 'transport-fares', path: '/transport/fares', label: 'Fares', icon: Banknote,
          about: 'What each stop costs for a term, and who has paid.',
          words: 'fare price cost money fee payment paid charge bus fees arrears',
          needs: 'transport.see', edits: 'transport.setup',
          load: () => import('../../pages/transport/Fares'),
        },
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
