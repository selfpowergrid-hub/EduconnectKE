import { ClipboardCheck, Medal, Trophy, Users } from 'lucide-react';
import home from './home';
import { athletes } from './search';

export default {
  key: 'sports',
  path: '/sports',
  label: 'Sports',
  icon: Trophy,
  about: 'Squads, athletes and consent',
  works: 'sports.own',
  groups: [
    {
      pages: [
        {
          id: 'sports', path: '/sports', label: 'Overview', title: 'Sports', overview: true,
          about: 'The squads, who is in them, and what still has to be done.',
          needs: 'sports.own',
          load: () => import('../../pages/sports/Sports'),
        },
      ],
    },
    {
      label: 'Athletes',
      pages: [
        {
          id: 'sports-athletes', path: '/sports/athletes', label: 'Athletes', icon: Medal, main: true,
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
      ],
    },
    {
      label: 'Care',
      pages: [
        {
          id: 'sports-consent', path: '/sports/consent', label: 'Consent', icon: ClipboardCheck, main: true,
          about: 'What each parent agreed to this year, and the forms for those who have not signed.',
          words: 'parents permission form sign travel photos medical agree guardian',
          needs: 'sports.edit',
          load: () => import('../../pages/sports/Consent'),
        },
      ],
    },
    {
      label: 'Set up',
      pages: [
        {
          id: 'sports-settings', path: '/sports/settings', label: 'Sports settings',
          about: 'The sports that the school plays, and the words of the consent form.',
          words: 'sports list add remove rugby football athletics consent form words',
          needs: 'sports.setup',
          load: () => import('../../pages/sports/SportsSettings'),
        },
      ],
    },
  ],
  home,
  learner: { needs: 'sports.own', load: () => import('./learner') },
  search: [athletes],
  setup: [
    { id: 'sports-list', page: 'sports-settings', table: 'sports', title: 'Say which sports the school plays', why: 'Tick them in the list, or type one that is not there.' },
    { id: 'sports-squads', page: 'sports-squads', table: 'sport_squads', title: 'Make the squads', why: 'Each sport has its teams, such as the under 17 girls. Then add the learners who are in them.' },
  ],
  help: () => import('./help'),
};
