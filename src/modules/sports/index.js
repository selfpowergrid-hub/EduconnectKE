import { Award, BookUser, CalendarDays, ClipboardCheck, Flag, GraduationCap, HeartPulse, Medal, Megaphone, Settings2, Shirt, Star, Target, Timer, Trophy, Users } from 'lucide-react';
import today from './home';
import { athletes } from './search';

export default {
  key: 'sports',
  path: '/sports',
  label: 'Sports',
  icon: Trophy,
  about: 'Squads, athletes, training, fixtures, records, talent, goals, kit and consent',
  card: 'Athletes, teams and competitions.',
  // Teachers may name a learner for the talent list. They do that in Academics.
  opens: (can) => can('sports.own') || (can('sports.nominate') && !can('academics.own')),
  groups: [
    {
      pages: [
        {
          id: 'sports', path: '/sports', label: 'Overview', title: 'Sports', overview: true,
          about: 'Today’s training, the matches to come, the squads, and what still has to be done.',
          needs: 'sports.own',
          load: () => import('../../pages/sports/Sports'),
        },
      ],
    },
    {
      label: 'Talent',
      pages: [
        {
          id: 'sports-testing', path: '/sports/testing', label: 'Testing', icon: Timer,
          about: 'Testing days: the fitness tests that classes do, and their figures.',
          words: 'fitness test sprint jump run shuttle height weight figures results measure games day',
          needs: 'sports.see',
          load: () => import('../../pages/sports/Testing'),
        },
        {
          id: 'sports-testing-day', path: '/sports/testing/:day', label: 'Testing day', hidden: true, under: 'sports-testing', ownTitle: true,
          needs: 'sports.see',
          load: () => import('../../pages/sports/TestingDay'),
        },
        {
          id: 'sports-talent', path: '/sports/talent', label: 'Talent list', icon: Star,
          about: 'Who stands out, why, and what was decided about them.',
          words: 'talent scout gifted trial watch best fastest improved late developers new intake',
          needs: 'sports.own',
          load: () => import('../../pages/sports/Talent'),
        },
        {
          id: 'sports-nominations', path: '/sports/nominations', label: 'Nominations', icon: Megaphone,
          about: 'Name a learner whom you saw do well, and see what came of it.',
          words: 'nominate recommend name learner talent seen good at sport',
          needs: 'sports.nominate',
          load: () => import('../../pages/sports/Nominations'),
        },
      ],
    },
    {
      label: 'Athletes',
      pages: [
        {
          id: 'sports-athletes', path: '/sports/athletes', label: 'Athletes', icon: Medal,
          about: 'Every learner who is in a squad, with their age and what their parent agreed to.',
          words: 'players sportsmen sportswomen age date of birth talent learners who play',
          needs: 'sports.own',
          load: () => import('../../pages/sports/Athletes'),
        },
        {
          id: 'sports-squads', path: '/sports/squads', label: 'Squads', icon: Users, main: true,
          about: 'The teams of the school: who is in them, and who coaches them.',
          words: 'teams team list players coach rugby football netball athletics swimming pick selection games',
          needs: 'sports.own',
          load: () => import('../../pages/sports/Squads'),
        },
        {
          id: 'sports-squad', path: '/sports/squads/:squad', label: 'Squad', hidden: true, under: 'sports-squads', ownTitle: true,
          needs: 'sports.own',
          load: () => import('../../pages/sports/Squad'),
        },
        {
          id: 'sports-progress', path: '/sports/progress', label: 'Goals and reports', icon: Target,
          about: 'The goals of each athlete for the term, how it goes, their average in class, and the report for home.',
          words: 'goal target aim progress report term comment remarks coach words average marks academic development improve parents',
          needs: 'sports.own',
          load: () => import('../../pages/sports/Progress'),
        },
        {
          id: 'sports-progress-athlete', path: '/sports/progress/:athlete', label: 'Goals and report', hidden: true, under: 'sports-progress', ownTitle: true,
          needs: 'sports.own',
          load: () => import('../../pages/sports/AthleteTerm'),
        },
        {
          id: 'sports-scholarships', path: '/sports/scholarships', label: 'Scholarships', icon: GraduationCap,
          about: 'Who holds a sports scholarship, until when, and how they do in sport and in class.',
          words: 'scholarship bursary sponsor holder renew talent award sport fees',
          needs: 'sports.see',
          load: () => import('../../pages/sports/Scholarships'),
        },
        {
          id: 'sports-portfolios', path: '/sports/portfolios', label: 'Portfolios', icon: BookUser,
          about: 'What an athlete has done, on paper for a scout, a club or a university, once a parent agrees.',
          words: 'portfolio scout university club recommendation letter cv profile trial talent print',
          needs: 'sports.edit',
          load: () => import('../../pages/sports/Portfolios'),
        },
      ],
    },
    {
      label: 'Every week',
      pages: [
        {
          id: 'sports-training', path: '/sports/training', label: 'Training', icon: CalendarDays, main: true,
          about: 'The training of each squad: when and where, its register, and who to look out for.',
          words: 'sessions practice register attendance venue ground pitch field booking timetable coach',
          needs: 'sports.own',
          load: () => import('../../pages/sports/Training'),
        },
        {
          id: 'sports-session', path: '/sports/training/:session', label: 'Training session', hidden: true, under: 'sports-training', ownTitle: true,
          needs: 'sports.own',
          load: () => import('../../pages/sports/Session'),
        },
        {
          id: 'sports-fixtures', path: '/sports/fixtures', label: 'Fixtures', icon: Flag, main: true,
          about: 'Matches and meets: who was picked, the team list, and the results.',
          words: 'fixture match game meet competition county sub county regional national friendly league tournament pick team results score goals times',
          needs: 'sports.own',
          load: () => import('../../pages/sports/Fixtures'),
        },
        {
          id: 'sports-fixture', path: '/sports/fixtures/:fixture', label: 'Fixture', hidden: true, under: 'sports-fixtures', ownTitle: true,
          needs: 'sports.own',
          load: () => import('../../pages/sports/Fixture'),
        },
        {
          id: 'sports-kit', path: '/sports/kit', label: 'Kit', icon: Shirt,
          about: 'What the department holds, who has it, and what was lost.',
          words: 'jersey uniform boots balls equipment store stock issue give out return borrow lost damaged broken replace charge bibs racquet',
          needs: 'sports.see',
          load: () => import('../../pages/sports/Kit'),
        },
      ],
    },
    {
      label: 'Care',
      pages: [
        {
          id: 'sports-not-fit', path: '/sports/not-fit', label: 'Not fit', icon: HeartPulse,
          about: 'Athletes who cannot play for now: until when, and what they must not do.',
          words: 'injury injured hurt sick ill concussion head knock medical fitness health clear return play',
          needs: 'sports.own',
          load: () => import('../../pages/sports/NotFit'),
        },
        {
          id: 'sports-consent', path: '/sports/consent', label: 'Consent', icon: ClipboardCheck,
          about: 'What each parent agreed to this year, and the forms for those who have not signed.',
          words: 'parents permission form sign travel photos medical agree guardian',
          needs: 'sports.edit',
          load: () => import('../../pages/sports/Consent'),
        },
      ],
    },
    {
      label: 'Reports',
      pages: [
        {
          id: 'sports-records', path: '/sports/records', label: 'Results and records', icon: Award,
          about: 'The school records, the results of the year, and the medals.',
          words: 'school record best time distance medals results season trophies certificates',
          needs: 'sports.own',
          load: () => import('../../pages/sports/Records'),
        },
      ],
    },
    {
      label: 'Set up',
      pages: [
        {
          id: 'sports-settings', path: '/sports/settings', label: 'Sports settings', icon: Settings2,
          about: 'The sports that the school plays and their events, venues, training rules, fitness tests and the consent form.',
          words: 'sports list add remove rugby football athletics events race relay jump throw consent form words fitness tests talent rule venue pitch field hall pool hours head knock',
          needs: 'sports.setup',
          load: () => import('../../pages/sports/SportsSettings'),
        },
      ],
    },
  ],
  today,
  learner: { needs: 'sports.own', load: () => import('./learner') },
  search: [athletes],
  setup: [
    { id: 'sports-list', page: 'sports-settings', table: 'sports', title: 'Say which sports the school plays', why: 'Tick them in the list, or type one that is not there.' },
    { id: 'sports-squads', page: 'sports-squads', table: 'sport_squads', title: 'Make the squads', why: 'Each sport has its teams, such as the under 17 girls. Then add the learners who are in them.' },
    { id: 'sports-venues', page: 'sports-settings', table: 'sport_venues', title: 'Say where the squads train', why: 'So that a ground is never booked for two squads at once.', optional: true },
    { id: 'sports-tests', page: 'sports-settings', table: 'sport_tests', title: 'Choose the fitness tests', why: 'Nine usual ones can be added in one press. Testing days find talent with them.', optional: true },
    { id: 'sports-kit', page: 'sports-kit', table: 'sport_kit', title: 'List the kit', why: 'Each kind with how many there are. Then the app knows who has what.', optional: true },
  ],
  help: () => import('./help'),
};
