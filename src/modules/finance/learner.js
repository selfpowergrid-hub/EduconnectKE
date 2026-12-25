import { supabase } from '../../lib/supabase';
import { answer, answers } from '../../lib/useLoad';
import { feeBalances, feeFacts, feeQueries } from '../../lib/feeBalance';
import { TERMS, kes, money } from '../../lib/format';
import { isMore, sum } from './amounts';
import Fees from './LearnerFees';

/* ---- Fees: what this learner was charged, has paid and still owes ---- */

// What was due by now, and what of it is not there yet. Money counts for the oldest term first.
function dueNow({ terms, year }, term) {
  const due = sum([1, 2, 3].filter((n) => n <= term), (n) => terms[n].owed);
  return Math.max(0, due - year.paid - year.concession - year.credit);
}

const fees = {
  id: 'fees',
  place: 1,
  label: 'Fees',
  isWide: true,

  async ask({ learner, schoolId, year: thisYear, term: termNow }) {
    // The school says in Finance settings which year it works in, and which term it is.
    const settings = await answer(supabase.from('fee_settings').select('working_year, current_term').eq('school_id', schoolId).maybeSingle());
    const year = settings?.working_year || thisYear;
    const [got, receipts] = await Promise.all([
      answers(feeQueries(schoolId, year, learner.id)),
      answer(supabase.from('fee_receipts').select('payment_id, receipt_no, fee_payments!inner(student_id, year)')
        .eq('school_id', schoolId).eq('fee_payments.student_id', learner.id).eq('fee_payments.year', year)),
    ]);
    if (!got.payments) return null; // this person may not see fees
    const { terms, year: all } = feeBalances(feeFacts(got)).breakdownFor(learner);
    const byCalendar = year < thisYear ? 3 : year > thisYear ? 1 : TERMS.indexOf(termNow) + 1;
    const term = settings?.current_term || byCalendar;
    return {
      year, term, terms, all, due: dueNow({ terms, year: all }, term),
      payments: got.payments.filter((p) => p.status !== 'voided')
        .map((p) => ({ ...p, receipt: (receipts || []).find((r) => r.payment_id === p.id)?.receipt_no })),
    };
  },

  tile({ year, term, all, due }) {
    if (!isMore(all.owed) && !isMore(all.paid)) return { value: null, note: `No fees are set for ${year}` };
    if (isMore(all.overpay)) return { value: 'Cleared', note: `and ${kes(all.overpay)} paid ahead` };
    if (!isMore(all.balance)) return { value: 'Cleared', note: `${kes(all.owed)} for all of ${year}` };
    if (!isMore(due)) return { value: 'Up to date', note: `${kes(all.balance)} still to come for ${year}` };
    return { value: kes(due), note: isMore(all.balance, due) ? `owed up to Term ${term}, ${money(all.balance)} for all of ${year}` : `owed for ${year}` };
  },

  Panel: Fees,
};

export default [fees];
