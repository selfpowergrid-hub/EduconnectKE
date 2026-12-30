import { supabase } from '../../lib/supabase';
import { answer } from '../../lib/useLoad';
import { wayInWords } from '../../lib/transport';
import LearnerTransport from './LearnerTransport';

/* ---- Transport: how this learner comes and goes ---- */

const way = {
  id: 'transport',
  place: 6,
  label: 'Transport',

  // A boarder who always was one has nothing of Transport to show.
  async ask({ learner, schoolId }) {
    const found = await answer(supabase.rpc('get_transport_learner', { p_school_id: schoolId, p_student_id: learner.id }));
    if (!found || (!found.is_day && !found.ways.length)) return null;
    return { ...found, now: found.ways.find((one) => !one.to_day) || null };
  },

  tile: ({ now, is_day: isDay }) => (now ? { value: now.bus || wayInWords(now), note: now.bus ? wayInWords(now) : 'comes and goes' } : { value: isDay ? 'Not known' : 'Boarder', note: isDay ? 'how they come and go' : 'stays at school' }),

  Panel: LearnerTransport,
};

export default [way];
