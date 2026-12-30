import { useMemo, useState } from 'react';
import { feeBalances, feeFacts, feePayments, feeQueries, receiptOf } from './feeBalance';
import { TERMS, termNow } from './format';
import { supabase } from './supabase';
import { answer, answers, useLoad } from './useLoad';

// Everything about the fees of one year, for the fee pages.
//
//   const book = useFees(school.id);
//   book.load       for <Waiting>: nothing is shown before all of it is here
//   book.fees       what each learner was charged, has paid and still owes (feeBalance.js)
//   book.refresh(learner.id)   after a change: asks again for that learner only. Without an
//                              id for all of them. The page stays as it is meanwhile
//
// In a large school the fees of a year are some 10 MB, so a payment for one learner does not
// load the whole school again.

const OF_LEARNER = ['payments', 'adjustments', 'bursaries', 'studentCharges', 'studentCategories', 'openingBalances', 'openingCredits', 'extras', 'invoices', 'lines'];
const NOTHING = { students: [], streams: [], sponsors: [] };

const everything = (schoolId, year, learnerId) => {
  const table = (name, columns = '*') => supabase.from(name).select(columns).eq('school_id', schoolId);
  const students = table('learner_cards', 'id, adm_no, first_name, last_name, level_id, stream_id, dorm_id, boarding_status, fee_category_id');
  return answers({ students: learnerId ? students.eq('id', learnerId) : students, ...feeQueries(schoolId, year, learnerId), streams: table('streams', 'id, name').order('name'), sponsors: table('fee_sponsors').order('name') });
};

export function useFees(schoolId) {
  const thisYear = new Date().getFullYear();
  const [chosen, setYear] = useState(null); // null: the working year of the school, from Finance settings
  const [got, setGot] = useState({ year: null, ...NOTHING });
  const load = useLoad(schoolId && `${schoolId} ${chosen || 'working year'}`, async () => {
    const year = chosen || (await answer(supabase.from('fee_settings').select('working_year').eq('school_id', schoolId).maybeSingle()))?.working_year || thisYear;
    return { year, ...await everything(schoolId, year) };
  }, (found) => setGot({ ...found, students: found.students || [], streams: found.streams || [], sponsors: found.sponsors || [] }));
  const year = chosen || got.year || thisYear;

  const facts = useMemo(() => feeFacts(got), [got]);
  const fees = useMemo(() => feeBalances(facts), [facts]);
  const byId = useMemo(() => new Map(got.students.map((one) => [one.id, one])), [got]);

  const refresh = async (learnerId) => {
    try {
      const now = await everything(schoolId, year, learnerId);
      setGot((was) => {
        if (was.year !== year) return was; // another year was chosen in the meantime
        if (!learnerId) return { year, ...now, students: now.students || [], streams: now.streams || [], sponsors: now.sponsors || [] };
        const next = { ...was, sponsors: now.sponsors || [], students: was.students.map((one) => now.students?.find((other) => other.id === one.id) || one) };
        OF_LEARNER.forEach((name) => { next[name] = [...(now[name] || []), ...(was[name] || []).filter((row) => row.student_id !== learnerId)]; });
        next.payments.sort((a, b) => (a.paid_at < b.paid_at) - (a.paid_at > b.paid_at));
        next.invoices.sort((a, b) => (a.created_at < b.created_at) - (a.created_at > b.created_at) || String(a.invoice_no).localeCompare(b.invoice_no));
        return next;
      });
    } catch {
      load.reload(); // what is on the page is no longer right: ask for all of it
    }
  };

  // The term it is now: what the school says in Finance settings, or by the calendar.
  const term = Number(facts.currentTerm) || (year < thisYear ? 3 : year > thisYear ? 1 : TERMS.indexOf(termNow()) + 1);

  return {
    schoolId, load, year, term, setYear, facts, fees, refresh, students: got.students, streams: got.streams, sponsors: got.sponsors, payments: got.payments || [],
    learner: (id) => byId.get(id), receiptNo: (payment) => receiptOf(payment)?.receipt_no,
    streamOf: (learner) => got.streams.find((one) => one.id === learner?.stream_id)?.name,
    addSponsor: (row) => setGot((was) => ({ ...was, sponsors: [...was.sponsors, row].sort((a, b) => a.name.localeCompare(b.name)) })),
    paymentsOf: async (learnerId) => (await feePayments(schoolId, year, learnerId)).data || [],
  };
}
