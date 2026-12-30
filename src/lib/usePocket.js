import { useState } from 'react';
import { sum } from '../modules/finance/amounts';
import { METHODS } from './feeWork';
import { dayOf } from './format';
import { get } from './saving';
import { supabase } from './supabase';
import { useLoad } from './useLoad';

const cents = (amount) => Math.round(amount * 100) / 100;

// Who brought it or got it, and how.
export const howOf = (move) => [move.party && `${move.kind === 'deposit' ? 'from' : 'to'} ${move.party}`, METHODS[move.method] || move.method, move.reference, move.notes].filter(Boolean).join(', ');

// The pocket money that the school keeps for its learners: all of it, and what each has.
export function usePocket(schoolId) {
  const [data, setData] = useState(null);
  const of = (table, columns) => supabase.from(table).select(columns).eq('school_id', schoolId);
  const load = useLoad(schoolId, async () => {
    const [students, streams, moves, info] = await Promise.all([
      get(of('learner_cards', 'id, adm_no, first_name, last_name, level_id, stream_id')), get(of('streams', 'id, name')), get(of('pocket_money_txns', '*')),
      get(of('school_information', 'logo_url, motto').maybeSingle()), // for the statement
    ]);
    return { students, streams, moves, info: info || {} };
  }, setData);
  if (!data) return { load, schoolId };

  const learners = new Map(data.students.map((one) => [one.id, one]));
  const streams = new Map(data.streams.map((one) => [one.id, one.name]));
  const moves = data.moves.map((one) => ({ ...one, amount: Number(one.amount), learner: learners.get(one.student_id) })).sort((a, b) => (a.txn_at < b.txn_at ? 1 : -1));
  const active = moves.filter((one) => one.status === 'active');
  const balances = new Map();
  active.forEach((one) => balances.set(one.student_id, cents((balances.get(one.student_id) || 0) + (one.kind === 'deposit' ? one.amount : -one.amount))));
  const today = active.filter((one) => dayOf(new Date(one.txn_at)) === dayOf());
  return {
    load, schoolId, moves, students: data.students, streams: data.streams, info: data.info,
    learner: (id) => learners.get(id),
    streamOf: (learner) => streams.get(learner?.stream_id),
    balanceOf: (id) => balances.get(id) || 0,
    held: cents(sum([...balances.values()], (amount) => amount)),
    holders: [...balances.values()].filter((amount) => amount > 0.005).length,
    today: { in: sum(today.filter((one) => one.kind === 'deposit'), (one) => one.amount), out: sum(today.filter((one) => one.kind !== 'deposit'), (one) => one.amount) },
    refresh: load.reload,
    ofLearner: async (id) => get(of('pocket_money_txns', '*').eq('student_id', id)),
  };
}
