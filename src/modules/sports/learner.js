import { count } from '../../lib/format';
import { consentInWords, sportYear, squadName } from '../../lib/sports';
import { supabase } from '../../lib/supabase';
import { answer } from '../../lib/useLoad';
import LearnerSports from './LearnerSports';

/* ---- Sports: the squads of this learner, what their parent agreed to, and testing ---- */

const own = {
  id: 'sports',
  place: 5,
  label: 'Sports',

  // Nothing comes back for a coach whose squads they are not in: then the page shows nothing of Sports.
  async ask({ learner, schoolId }) {
    const athlete = await answer(supabase.rpc('get_sports_athlete', { p_school_id: schoolId, p_student_id: learner.id, p_year: sportYear() }));
    if (!athlete) return null;
    return { ...athlete, form: await answer(supabase.rpc('get_sports_form', { p_school_id: schoolId, p_student_id: learner.id })) };
  },

  tile: (athlete) => {
    const playing = athlete.squads.filter((one) => !one.left_on);
    const value = !playing.length ? 'No squad' : playing.length === 1 ? squadName(playing[0]) : count(playing.length, 'squad');
    return { value, note: playing.length ? consentInWords(athlete.consent) : 'not in a sports squad' };
  },

  Panel: LearnerSports,
};

export default [own];
