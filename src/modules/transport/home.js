import { count, dayOf, inWords } from '../../lib/format';
import { supabase } from '../../lib/supabase';
import { PAPERS, untilInWords } from '../../lib/transport';
import { answer } from '../../lib/useLoad';

// What needs someone in Transport today. The overview itself has the figures.
const office = {
  id: 'transport-office',
  needs: 'transport.edit',
  async ask({ schoolId, can }) {
    const [figures, warnings, fares] = await Promise.all([
      answer(supabase.rpc('get_transport_overview', { p_school_id: schoolId })),
      answer(supabase.from('transport_alerts').select('message, is_urgent').eq('school_id', schoolId).is('closed_at', null).order('is_urgent', { ascending: false }).order('created_at', { ascending: false }).limit(50)),
      can('transport.setup') ? answer(supabase.rpc('get_transport_fare_figures', { p_school_id: schoolId })) : null,
    ]);
    if (!figures) return { needs: [] };
    const { unknown, no_seat: waiting, no_stop: without, papers, buses } = figures;
    const crewless = buses.filter((one) => one.learners > 0 && (!one.driver || !one.assistant));
    const [paper] = papers;
    const need = (id, title, note, page, open) => ({ id, title, note, button: 'Open', page, open });
    return {
      needs: [
        ...(warnings?.length ? [need('transport-warnings', warnings.length === 1 || warnings[0].is_urgent ? warnings[0].message : `${warnings.length} warnings from the buses`, warnings.length === 1 ? 'Look at it, and say what was done' : `${count(warnings.length, 'warning')} from the buses to look at`, 'transport-warnings')] : []),
        ...(can('transport.setup') && papers.length === 1 ? [need('transport-paper', `${PAPERS[paper.kind]} of ${paper.whose} ${untilInWords(paper.until, dayOf())}`, 'Renew it, then type the new day', ['licence', 'badge'].includes(paper.kind) ? 'transport-crew' : 'transport-buses')] : []),
        ...(can('transport.setup') && papers.length > 1 ? [need('transport-paper', `${papers.length} papers have run out, or do soon`, inWords(papers.map((one) => `${PAPERS[one.kind]} of ${one.whose}`), 3), papers.every((one) => ['licence', 'badge'].includes(one.kind)) ? 'transport-crew' : 'transport-buses')] : []),
        ...(waiting ? [need('transport-seats', `${count(waiting, 'learner waits', 'learners wait')} for a seat on a bus`, 'They come or go by school bus, and have no bus yet', 'transport-ways', { show: 'waiting' })] : []),
        ...(without ? [need('transport-stops', `${count(without, 'learner has', 'learners have')} a bus but no stop`, 'Say where they get on and off', 'transport-ways', { show: 'stopless' })] : []),
        ...(can('transport.setup') && crewless.length ? [need('transport-crew', `${inWords(crewless.map((one) => one.name))} ${crewless.length === 1 ? 'needs' : 'need'} a full crew`, 'A driver, and someone who looks after the learners', 'transport-crew')] : []),
        ...(fares?.unpriced ? [need('transport-fares', `${count(fares.unpriced, 'learner rides', 'learners ride')} from a stop without a price`, `So their fare for Term ${fares.term} cannot be charged`, 'transport-fares')] : []),
        ...(unknown ? [need('transport-unknown', `It is not known how ${count(unknown, 'day scholar comes', 'day scholars come')} and go`, 'Ask their families, and write it down', 'transport-ways', { show: 'unknown' })] : []),
      ],
    };
  },
};

export default [office];
