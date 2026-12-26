import { supabase } from '../../lib/supabase';
import { answer, answers } from '../../lib/useLoad';
import { feeBalances, feeFacts, feeQueries, receiptOf } from '../../lib/feeBalance';
import { TERMS } from '../../lib/format';
import { dueBy, feeTile } from './amounts';
import Fees from './LearnerFees';

/* ---- Fees: what this learner was charged, has paid and still owes ---- */

const fees = {
  id: 'fees',
  place: 1,
  label: 'Fees',
  isWide: true,

  async ask({ learner, schoolId, year: thisYear, term: termNow }) {
    // The school says in Finance settings which year it works in, and which term it is.
    const settings = await answer(supabase.from('fee_settings').select('working_year, current_term').eq('school_id', schoolId).maybeSingle());
    const year = settings?.working_year || thisYear;
    const got = await answers(feeQueries(schoolId, year, learner.id));
    if (!got.payments) return null; // this person may not see fees
    const { terms, year: all } = feeBalances(feeFacts(got)).breakdownFor(learner);
    const byCalendar = year < thisYear ? 3 : year > thisYear ? 1 : TERMS.indexOf(termNow) + 1;
    const term = settings?.current_term || byCalendar;
    return {
      year, term, terms, all, due: dueBy(term, [1, 2, 3].map((n) => terms[n].owed), all.paid + all.concession + all.credit),
      payments: got.payments.filter((p) => p.status !== 'voided')
        .map((p) => ({ ...p, receipt: receiptOf(p)?.receipt_no })),
    };
  },

  tile: ({ year, term, all, due }) => feeTile({ year, term, owed: all.owed, paid: all.paid, balance: all.balance, due }),

  Panel: Fees,
};

export default [fees];
