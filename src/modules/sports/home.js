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
    { id: 'talent', label: 'Talent to look at', page: 'sports-talent', open: { show: 'new' } },
  ],
  async ask({ schoolId, today, can }) {
    const year = sportYear(today);
    const [figures, toLook] = await Promise.all([
      answer(supabase.rpc('get_sports_overview', { p_school_id: schoolId, p_year: year })),
      answer(supabase.rpc('get_sports_talent_count', { p_school_id: schoolId, p_year: year })),
    ]);
    if (!figures) return { tiles: { athletes: NOT_YET, squads: NOT_YET, talent: NOT_YET } };
    const playing = figures.squads.filter((one) => one.is_active);
    const sports = new Set(playing.map((one) => one.sport_id)).size;
    const { athletes, without_consent: unsigned, without_birth_date: unknown } = figures;
    return {
      tiles: {
        athletes: { value: athletes, note: athletes ? 'in the squads' : 'no squad has anyone yet' },
        squads: { value: playing.length, note: playing.length ? count(sports, 'sport') : 'none yet' },
        talent: toLook === null ? NOT_YET : { value: toLook, note: toLook ? 'on the talent list' : 'nobody is waiting' },
      },
      needs: [
        ...(can('sports.edit') && unsigned ? [{ id: 'sports-consent', title: `${count(unsigned, 'athlete has', 'athletes have')} no consent to play`, note: 'They cannot be picked for a team', button: 'Open', page: 'sports-consent' }] : []),
        ...(can('sports.edit') && unknown ? [{ id: 'sports-born', title: `${count(unknown, 'athlete has', 'athletes have')} no date of birth`, note: 'Their age cannot be checked', button: 'See who', page: 'sports-athletes', open: { show: 'undated' } }] : []),
        // A coach is told of those for their own sports.
        ...(toLook ? [{ id: 'sports-talent', title: `${count(toLook, 'learner')} on the talent list to look at`, note: 'From testing days and teachers', button: 'Open', page: 'sports-talent', open: { show: 'new' } }] : []),
      ],
    };
  },
};

export default [squads];
