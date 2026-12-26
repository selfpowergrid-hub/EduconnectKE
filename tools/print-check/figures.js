// What the database works out for Home, the page of a learner, the results pages and the fee
// pages, worked out here from the made-up school. The real functions are in
// supabase/migrations/20261225100000, 20261225110000 and 20261226100000.

import { examScore, meanOf, termScore } from '../../src/lib/results.js';

const sum = (rows, of) => rows.reduce((total, row) => total + Number(of(row)), 0);
const refused = () => { throw Object.assign(new Error('Not authorized'), { code: 'P0001' }); };

// person: who asks, as in accounts.js. Every function takes (args, person).
// access: what they may do, see access.js.
export function createFigures(tables, access) {
  const staffOf = (person) => tables.staff.find((s) => s.auth_user_id && s.auth_user_id === person?.id);
  const seesAll = (person) => access.can(person, 'academics.see');
  const isIn = (person) => access.can(person, 'member') || refused();
  const maySeeFees = (person) => access.can(person, 'finance.see') || refused();
  // Whether these marks are theirs: a subject they teach, or any of a class they lead.
  const isGiven = (person, level, subject, stream) => access.classesOf(person).some((c) => c.level_id === level && covers(c, stream) && (!c.subject_id || c.subject_id === subject));
  const nameOfStaff = (id) => tables.staff.find((s) => s.id === id)?.full_name || null;
  const streamOf = (id) => tables.streams.find((s) => s.id === id)?.name || null;
  const covers = (given, streamId) => !given.stream_id || given.stream_id === streamId;

  // The classes with learners in them: a grade and a stream.
  const classes = () => {
    const found = new Map();
    tables.students.forEach((s) => {
      const key = `${s.level_id} ${streamOf(s.stream_id) || ''}`;
      found.set(key, { level_id: s.level_id, stream_id: s.stream_id, stream: streamOf(s.stream_id), learners: [...(found.get(key)?.learners || []), s] });
    });
    return [...found.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, value]) => value);
  };

  function get_registers({ p_date }, person) {
    isIn(person);
    const me = staffOf(person)?.id;
    const earlier = tables.attendance_records.map((r) => r.att_date).filter((day) => day < p_date).sort();
    const rows = classes().map(({ level_id, stream_id, stream, learners }) => {
      const ids = new Set(learners.map((s) => s.id));
      const records = tables.attendance_records.filter((r) => r.att_date === p_date && ids.has(r.student_id));
      const leads = tables.class_teachers.filter((c) => c.level_id === level_id && covers(c, stream_id)).sort((a, b) => !a.stream_id - !b.stream_id)[0];
      const has = (status) => records.filter((r) => r.status === status).length;
      return {
        level_id, stream_id, stream, learners: learners.length, present: has('present'), late: has('late'), absent: has('absent'),
        taken_at: records.map((r) => r.created_at).sort()[0] || null,
        teacher: nameOfStaff(leads?.staff_id), mine: !!me && leads?.staff_id === me,
      };
    });
    const given = (row) => access.classesOf(person).some((c) => c.level_id === row.level_id && covers(c, row.stream_id));
    return { date: p_date, last: earlier.at(-1) || null, classes: seesAll(person) ? rows : rows.filter(given) };
  }

  function get_mark_lists({ p_year, p_term }, person) {
    isIn(person);
    const me = staffOf(person)?.id;
    const stream = new Map(tables.students.map((s) => [s.id, s.stream_id]));
    const marks = tables.marks.filter((m) => Number(m.year) === p_year && (m.score !== null || m.status) && stream.has(m.student_id));
    const lists = tables.exams.filter((e) => e.term === p_term && marks.some((m) => m.exam_id === e.id)).flatMap((exam) => {
      const taught = tables.teacher_assignments.filter((a) => a.level_id === exam.level_id);
      return classes().filter((c) => c.level_id === exam.level_id).flatMap((c) => tables.subjects.filter((s) => s.level_category === exam.level_id).flatMap((subject) => {
        const who = taught.filter((a) => a.subject_id === subject.id && covers(a, c.stream_id));
        const own = marks.filter((m) => m.subject_id === subject.id && stream.get(m.student_id) === c.stream_id);
        if (['Optional', 'Elective'].includes(subject.type) && !own.length) return [];
        if (seesAll(person) ? taught.length && !who.length : !who.some((a) => a.teacher_staff_id === me)) return [];
        const here = own.filter((m) => m.exam_id === exam.id);
        return [{
          exam_id: exam.id, exam: exam.name, level_id: exam.level_id, subject_id: subject.id, subject: subject.name, stream_id: c.stream_id, stream: c.stream,
          teacher: [...new Set(who.map((a) => nameOfStaff(a.teacher_staff_id)))].sort().join(', ') || null,
          marks: here.length, at: here.map((m) => m.created_at).sort().at(-1) || null,
        }];
      }));
    });
    return {
      exams: [...new Set(lists.map((l) => l.exam_id))].map((id) => {
        const own = lists.filter((l) => l.exam_id === id);
        return { id, name: own[0].exam, level_id: own[0].level_id, lists: own.length, with_marks: own.filter((l) => l.marks).length };
      }),
      missing: lists.filter((l) => !l.marks).slice(0, 300).map((l) => ({ ...l, marks: undefined, at: undefined })),
      recent: lists.filter((l) => l.at).sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 10).map((l) => ({ ...l, teacher: undefined })),
    };
  }

  function get_class_means({ p_year, p_level_id = null }, person) {
    isIn(person);
    const leads = (level) => seesAll(person) || access.classesOf(person).some((c) => c.level_id === level && !c.subject_id);
    const levels = p_level_id ? [p_level_id] : [...new Set(tables.exams.map((e) => e.level_id))];
    const means = { classes: [], subjects: [] };
    levels.forEach((level) => {
      const learners = tables.students.filter((s) => s.level_id === level);
      const policy = tables.aggregation_policies.find((p) => p.level_category === level) || null;
      const markOf = new Map(tables.marks.filter((m) => m.level_id === level && Number(m.year) === p_year).map((m) => [`${m.student_id} ${m.exam_id} ${m.subject_id}`, m]));
      const mean = (scores) => sum(scores, (s) => s) / scores.length;
      ['Term 1', 'Term 2', 'Term 3'].forEach((term) => {
        const exams = tables.exams.filter((e) => e.level_id === level && e.term === term);
        [null, ...exams].forEach((exam) => {
          const row = { level_id: level, term, exam_id: exam?.id || null };
          const scores = learners.map((s) => tables.subjects.filter((x) => x.level_category === level).map((subject) => {
            const markIn = (e) => markOf.get(`${s.id} ${e.id} ${subject.id}`);
            return { subject, stream: s.stream_id, group: subject.subject_group || 1, score: exam ? examScore(exam, markIn(exam)) : termScore(exams, markIn) };
          }).filter((entry) => entry.score !== null));
          if (leads(level)) {
            const counted = scores.filter((s) => s.length).map((s) => meanOf(policy, s)).filter((s) => !s.belowMinimum);
            if (counted.length) means.classes.push({ ...row, learners: counted.length, mean: mean(counted.map((s) => s.mean)) });
          }
          if (!p_level_id && seesAll(person)) return;
          const mine = (entry) => leads(level) || isGiven(person, level, entry.subject.id, entry.stream);
          const all = scores.flat().filter(mine);
          [...new Set(all.map((entry) => entry.subject.id))].forEach((subject_id) => {
            const own = all.filter((entry) => entry.subject.id === subject_id);
            means.subjects.push({ ...row, subject_id, learners: own.length, mean: mean(own.map((entry) => entry.score)) });
          });
        });
      });
    });
    return means;
  }

  // The marks of the learners who are in a class now.
  function get_class_marks({ p_level_id, p_year }, person) {
    isIn(person);
    const learners = new Map(tables.students.filter((s) => s.level_id === p_level_id).map((s) => [s.id, s]));
    const mine = (m) => seesAll(person) || isGiven(person, p_level_id, m.subject_id, learners.get(m.student_id).stream_id);
    return tables.marks.filter((m) => learners.has(m.student_id) && (!p_year || Number(m.year) === p_year) && mine(m))
      .map(({ student_id, exam_id, subject_id, score, status = null, term, year, level_id }) => ({ student_id, exam_id, subject_id, score, status, term, year, level_id }));
  }

  // The names on the report cards of a class. Without a subject: the class teacher.
  function get_class_staff({ p_level_id }, person) {
    if (!seesAll(person) && !access.classesOf(person).some((c) => c.level_id === p_level_id)) return [];
    return [
      ...tables.class_teachers.map((c) => ({ ...c, subject_id: null, who: c.staff_id })),
      ...tables.teacher_assignments.map((a) => ({ ...a, who: a.teacher_staff_id })),
    ].filter((row) => row.level_id === p_level_id).map(({ subject_id, stream_id, who }) => ({ subject_id, stream_id, full_name: nameOfStaff(who) }));
  }

  // The payments, discounts and bursaries that were not voided.
  const isActive = (a) => [[tables.fee_payments, a.payment_id], [tables.fee_adjustments, a.adjustment_id], [tables.fee_bursary_awards, a.bursary_id]]
    .some(([rows, id]) => id && rows.find((r) => r.id === id)?.status === 'active');

  // What was billed, paid and waived on each invoice of a year, votehead by votehead.
  function get_fee_lines({ p_year, p_student_id }, person) {
    maySeeFees(person);
    const voteheadOf = new Map(tables.fee_invoice_items.map((line) => [line.id, line.votehead_id || 'custom']));
    const amounts = (lines, votehead) => lines.reduce((sums, line) => ({ ...sums, [votehead(line)]: (sums[votehead(line)] || 0) + Number(line.amount) }), {});
    return tables.fee_invoices.filter((i) => i.year === p_year && (!p_student_id || i.student_id === p_student_id)).map((i) => {
      const settled = tables.fee_payment_allocations.filter((a) => a.invoice_id === i.id && isActive(a));
      return {
        invoice_id: i.id, student_id: i.student_id, term: i.term, status: i.status,
        billed: amounts(tables.fee_invoice_items.filter((line) => line.invoice_id === i.id), (line) => line.votehead_id || 'custom'),
        cash: amounts(settled.filter((a) => a.payment_id), (a) => voteheadOf.get(a.invoice_item_id)),
        concessions: amounts(settled.filter((a) => !a.payment_id), (a) => voteheadOf.get(a.invoice_item_id)),
      };
    });
  }

  // The invoices of a year with what settled them, and what each learner still owes on them:
  // what was paid ahead before the year is taken off.
  const billsOf = (year) => tables.fee_invoices.filter((i) => i.year === year && i.status !== 'cancelled')
    .map((i) => ({ ...i, settled: sum(tables.fee_payment_allocations.filter((a) => a.invoice_id === i.id && isActive(a)), (a) => a.amount) }));
  function owedBy(rows, year) {
    const each = new Map();
    rows.forEach((b) => each.set(b.student_id, (each.get(b.student_id) || 0) + b.total - b.settled));
    tables.student_opening_credits.filter((c) => c.year === year && each.has(c.student_id)).forEach((c) => each.set(c.student_id, Math.max(0, each.get(c.student_id) - c.amount)));
    return each;
  }

  function get_fee_overview({ p_year }, person) {
    maySeeFees(person);
    const bills = billsOf(p_year);
    const owed = owedBy(bills, p_year);
    const received = tables.fee_payments.filter((p) => p.year === p_year && p.status === 'active');
    const levelOf = new Map(tables.students.map((s) => [s.id, s.level_id]));
    const part = (rows) => ({ invoices: rows.length, billed: sum(rows, (b) => b.total), settled: sum(rows, (b) => b.settled) });
    const isDue = (id) => owed.get(id) > 0.005;
    return {
      year: p_year, ...part(bills), received: sum(received, (p) => p.amount), receipts: received.length,
      taken_off: sum(tables.fee_payment_allocations.filter((a) => !a.payment_id && isActive(a) && bills.some((b) => b.id === a.invoice_id)), (a) => a.amount),
      owed: sum([...owed.values()], (n) => n), owing: [...owed.keys()].filter(isDue).length,
      terms: [1, 2, 3].map((term) => ({ term, ...part(bills.filter((b) => b.term === term)) })).filter((t) => t.invoices),
      classes: [...new Set([...owed.keys()].map((id) => levelOf.get(id)))].map((level_id) => {
        const here = [...owed.keys()].filter((id) => levelOf.get(id) === level_id);
        return { level_id, learners: here.length, owing: here.filter(isDue).length, billed: sum(bills.filter((b) => here.includes(b.student_id)), (b) => b.total), owed: sum(here, (id) => owed.get(id)) };
      }).sort((a, b) => b.owed - a.owed),
    };
  }

  function get_fee_position({ p_today, p_year, p_term }, person) {
    maySeeFees(person);
    const settings = tables.fee_settings[0];
    const year = p_year ?? settings?.working_year ?? Number(p_today.slice(0, 4));
    const term = p_term ?? settings?.current_term ?? Math.ceil(Number(p_today.slice(5, 7)) / 4);
    const bills = billsOf(year);
    const owing = (rows) => { const each = [...owedBy(rows, year).values()]; return { owed: sum(each, (n) => n), owing: each.filter((n) => n > 0.005).length }; };
    const now = bills.filter((b) => b.term === term);
    const before = owing(bills.filter((b) => b.term < term));
    const day = (at) => new Date(new Date(at).getTime() + 3 * 3600 * 1000).toISOString().slice(0, 10); // in Nairobi
    const today = tables.fee_payments.filter((p) => p.status === 'active' && day(p.paid_at) === p_today);
    return {
      year, term, invoices_used: tables.fee_invoices.some((i) => i.status !== 'cancelled'),
      term_invoices: now.length, term_billed: sum(now, (b) => b.total), term_settled: sum(now, (b) => b.settled),
      ...owing(bills), owed_before: before.owed, owing_before: before.owing,
      today_receipts: today.length, today_amount: sum(today, (p) => p.amount),
    };
  }

  return { get_registers, get_mark_lists, get_class_means, get_class_marks, get_class_staff, get_fee_lines, get_fee_position, get_fee_overview };
}
