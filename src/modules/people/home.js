import { supabase } from '../../lib/supabase';
import { answer } from '../../lib/useLoad';
import { className, count, dayAfter, dayOf, inWords, nameOf } from '../../lib/format';
import { hereIn, isSchoolDay, markedIn } from '../../lib/registers';
import { byClass } from '../../lib/schoolLevels';

/* ---- Today's registers. seesAll: of the whole school, not only of their own classes ---- */

const classOf = (row) => className(row.level_id, row.stream);
const sum = (rows, of) => rows.reduce((total, row) => total + of(row), 0);
const register = (row) => ({ page: 'attendance', open: { class: row.level_id, stream: row.stream_id } });
const allRegisters = { page: 'academics', open: { show: 'registers' } };

function learners(rows, seesAll) {
  return { value: sum(rows, (row) => row.learners), note: seesAll ? 'on the register' : 'in your classes' };
}

function presentTile(rows, seesAll) {
  const own = seesAll ? rows : rows.filter((row) => row.mine);
  if (!own.length) return learners(rows, seesAll);
  const taken = own.filter((row) => row.taken_at);
  const one = !seesAll && own.length === 1 ? own[0] : null;
  const place = seesAll ? {} : { label: one ? classOf(one) : 'Your classes', page: 'attendance', ...(one && register(one)) };
  if (!taken.length) return seesAll ? learners(rows, seesAll) : { ...place, value: count(sum(own, (row) => row.learners), 'learner'), note: 'no register yet today' };
  const isAll = taken.length === own.length;
  return { page: 'attendance', ...place, value: `${sum(taken, hereIn)} of ${sum(taken, markedIn)}`, note: isAll ? 'present today' : `present, ${taken.length} of ${own.length} registers in` };
}

function missingRegisters({ date, last, classes }, seesAll) {
  const missing = classes.filter((row) => !row.taken_at && (seesAll || row.mine));
  if (!missing.length || !isSchoolDay({ date, last })) return [];
  if (!seesAll) {
    return missing.map((row) => ({ id: classOf(row), title: `Take the register of ${classOf(row)}`, note: `${count(row.learners, 'learner')}, not taken yet today`, button: 'Open', ...register(row) }));
  }
  if (missing.length === classes.length) {
    const day = last === dayAfter(date, -1) ? 'yesterday' : `on ${new Date(`${last}T00:00`).toLocaleDateString('en-GB', { weekday: 'long' })}`;
    return [{ id: 'registers', title: 'No register is in yet today', note: `The last one was taken ${day}`, button: 'See all', ...allRegisters }];
  }
  if (missing.length === 1) {
    return [{ id: 'registers', title: `The register of ${classOf(missing[0])} is not in yet`, note: missing[0].teacher || 'This class has no class teacher', button: 'Open', ...register(missing[0]) }];
  }
  return [{ id: 'registers', title: `${missing.length} registers are not in yet`, note: inWords(missing.map(classOf)), button: 'See which', ...allRegisters }];
}

// One line for each class would push everything else off the list in the morning.
function takenRegisters(rows) {
  const taken = rows.filter((row) => row.taken_at).sort((a, b) => new Date(b.taken_at) - new Date(a.taken_at));
  if (taken.length > 2) return [{ id: 'registers', at: taken[0].taken_at, title: `${taken.length} registers taken today`, ...allRegisters }];
  return taken.map((row) => ({ id: classOf(row), at: row.taken_at, title: `Register of ${classOf(row)}: ${hereIn(row)} of ${markedIn(row)} present`, ...register(row) }));
}

const registers = {
  id: 'registers',
  needs: ['people.see', 'academics.own'],
  tiles: [{ id: 'present', label: 'Learners', main: true, page: 'students' }],
  async ask({ schoolId, today, can }) {
    const seesAll = can('academics.see');
    const takesThem = can('academics.own');
    const figures = takesThem ? await answer(supabase.rpc('get_registers', { p_school_id: schoolId, p_date: today })) : null;
    if (figures) {
      figures.classes.sort(byClass);
      return {
        tiles: { present: presentTile(figures.classes, seesAll) },
        needs: missingRegisters(figures, seesAll),
        news: takenRegisters(figures.classes),
      };
    }
    // The database has no registers to give yet, or this person has nothing to do with them.
    const { count: all, error } = await supabase.from('students').select('id', { count: 'exact', head: true }).eq('school_id', schoolId);
    if (error) throw error;
    return { tiles: { present: learners([{ learners: all }], seesAll || can('people.see')) }, needs: takesThem ? undefined : [] };
  },
};

/* ---- Who joined the school in the last week ---- */

const MOST = 100;
const admitted = {
  id: 'admitted',
  needs: 'people.see',
  async ask({ schoolId, weekAgo }) {
    const { data: rows, count: all, error } = await supabase.from('students')
      .select('id, first_name, last_name, level_id, created_at, streams(name)', { count: 'exact' })
      .eq('school_id', schoolId).gte('created_at', weekAgo).order('created_at', { ascending: false }).limit(MOST);
    if (error) throw error;
    // A whole list from Excel is one line, not hundreds.
    if (all > MOST) return { needs: [], news: [{ id: 'many', at: rows[0].created_at, title: `${count(all, 'learner')} admitted`, page: 'students' }] };

    const groups = new Map(); // by day and class
    rows.forEach((row) => {
      const key = `${dayOf(new Date(row.created_at))} ${row.level_id} ${row.streams?.name}`;
      groups.set(key, [...(groups.get(key) || []), row]);
    });
    return {
      needs: [],
      news: [...groups.values()].map((group) => {
        const [{ id, created_at: at, level_id: level, streams }] = group;
        return {
          id, at, open: { learner: id },
          title: `${group.length === 1 ? nameOf(group[0]) : `${group.length} learners`} admitted to ${className(level, streams?.name)}`,
          page: group.length === 1 ? 'learner' : 'students',
        };
      }),
    };
  },
};

export default [registers, admitted];
