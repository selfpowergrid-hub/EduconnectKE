import { useState } from 'react';
import Prices from '../components/finance/Prices';
import Voteheads from '../components/finance/Voteheads';
import '../components/finance/finance.css';
import { supabase } from '../lib/supabase';
import { answer, answers, useLoad } from '../lib/useLoad';
import { Tabs, Waiting } from '../ui';

const TABS = [{ id: 'prices', label: 'What each class pays' }, { id: 'voteheads', label: 'Voteheads' }];

// Finance, Fee structure: the voteheads, and what each class pays for them.
export default function FeeStructure({ school, access }) {
  const mayEdit = access.can('finance.edit');
  const [tab, setTab] = useState('prices');
  const [chosen, setYear] = useState(null); // null: the working year of the school
  const [got, setGot] = useState({ voteheads: [], categories: [], prices: [], year: null });
  const change = (what, next) => setGot((was) => ({ ...was, [what]: next(was[what]) }));

  const table = (name) => supabase.from(name).select('*').eq('school_id', school.id);
  const first = useLoad(school.id, async () => {
    const { settings, ...lists } = await answers({
      voteheads: table('voteheads').order('display_order').order('created_at'), categories: table('fee_categories').order('is_system', { ascending: false }).order('created_at'),
      settings: supabase.from('fee_settings').select('working_year').eq('school_id', school.id).maybeSingle(),
    });
    return { voteheads: lists.voteheads || [], categories: lists.categories || [], year: settings?.working_year || new Date().getFullYear() };
  }, (found) => setGot((was) => ({ ...was, ...found })));
  const year = chosen || got.year;
  const prices = useLoad(year && `${school.id} ${year}`, () => answer(table('fee_structures').eq('year', year)), (rows) => change('prices', () => rows || []));

  // The order after a move that was saved in part. When this does not arrive either, the page
  // keeps what it shows.
  const reload = async () => { const rows = await answer(table('voteheads')).catch(() => null); if (rows) change('voteheads', () => rows); };

  const isWaiting = first.status !== 'ready' || (prices.status !== 'ready' && !got.prices.length && !chosen);
  const failed = [first, prices].find((one) => one.status === 'failed');
  return (
    <div className="ui ui-page" data-department="finance">
      {isWaiting ? <Waiting label="Loading the fee structure" rows={8} failed={!!failed} onRetry={() => failed.reload()}>The fee structure did not load.</Waiting> : (
        <Tabs label="Fee structure" tabs={TABS} value={tab} onChange={setTab}>
          <div className="ui-page" hidden={tab !== 'prices'}><Prices {...{ school, got, year, setYear, change, mayEdit }} load={prices} onVoteheads={() => setTab('voteheads')} /></div>
          {tab === 'voteheads' && <div className="ui-page"><Voteheads school={school} voteheads={got.voteheads} {...{ change, mayEdit }} onReload={reload} /></div>}
        </Tabs>
      )}
    </div>
  );
}
