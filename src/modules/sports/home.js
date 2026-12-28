import { answer } from '../../lib/useLoad';
import { NOT_YET } from '../../lib/useParts';
import { count } from '../../lib/format';
import { sportYear } from '../../lib/sports';
import { supabase } from '../../lib/supabase';

// What Home shows for Sports. A coach gets the figures of their own squads.
const squads = {
  id: 'sports-squads',
  needs: 'sports.own',
  tiles: [
    { id: 'athletes', label: 'Athletes', main: true, page: 'sports-athletes' },
    { id: 'squads', label: 'Squads', page: 'sports-squads' },
  ],
  async ask({ schoolId, today, can }) {
    const figures = await answer(supabase.rpc('get_sports_overview', { p_school_id: schoolId, p_year: sportYear(today) }));
    if (!figures) return { tiles: { athletes: NOT_YET, squads: NOT_YET } };
    const playing = figures.squads.filter((one) => one.is_active);
    const sports = new Set(playing.map((one) => one.sport_id)).size;
    const { athletes, without_consent: unsigned, without_birth_date: unknown } = figures;
    return {
      tiles: {
        athletes: { value: athletes, note: athletes ? 'in the squads' : 'no squad has anyone yet' },
        squads: { value: playing.length, note: playing.length ? count(sports, 'sport') : 'none yet' },
      },
      needs: can('sports.edit') ? [
        ...(unsigned ? [{ id: 'sports-consent', title: `${count(unsigned, 'athlete has', 'athletes have')} no consent to play`, note: 'They cannot be picked for a team', button: 'Open', page: 'sports-consent' }] : []),
        ...(unknown ? [{ id: 'sports-born', title: `${count(unknown, 'athlete has', 'athletes have')} no date of birth`, note: 'Their age cannot be checked', button: 'See who', page: 'sports-athletes', open: { show: 'undated' } }] : []),
      ] : [],
    };
  },
};

export default [squads];
