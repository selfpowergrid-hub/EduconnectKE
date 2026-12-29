import { useState } from 'react';
import { BookUser, Plus } from 'lucide-react';
import '../../components/sports/sports.css';
import Listing from '../../components/common/Listing';
import PortfolioWindow from '../../components/sports/PortfolioWindow';
import { className, count, dayOf } from '../../lib/format';
import { getStudentPhotoUrl } from '../../lib/imageProcessing';
import { printPortfolio } from '../../lib/printSports';
import { get, saveProblem } from '../../lib/saving';
import { fullDate } from '../../lib/sports';
import { supabase } from '../../lib/supabase';
import { useLoad } from '../../lib/useLoad';
import { Badge, Button, useAsk, useToast, Waiting } from '../../ui';

// Sports, Portfolios: what the school gave out about an athlete, to whom, and which parent agreed.
export default function Portfolios({ school }) {
  const ask = useAsk();
  const say = useToast();
  const [rows, setRows] = useState([]);
  const load = useLoad(school.id, () => get(supabase.rpc('get_sports_portfolios', { p_school_id: school.id })), setRows);
  const [logo, setLogo] = useState(null);
  const crest = useLoad(school.id, async () => (await supabase.from('school_information').select('logo_url').eq('school_id', school.id).maybeSingle()).data?.logo_url || null, setLogo);
  const [isNew, setIsNew] = useState(false);
  const [busy, setBusy] = useState(null);
  const print = async (one) => {
    setBusy(one.id);
    try {
      const portfolio = await get(supabase.rpc('get_sports_portfolio', { p_school_id: school.id, p_id: one.id }));
      if (!portfolio) { await load.reload(); say('This portfolio was taken back.', 'bad'); }
      else if (!printPortfolio({ school, logo, portfolio, photo: portfolio.photo_path ? getStudentPhotoUrl(portfolio.photo_path) : null, today: dayOf() })) say('The browser did not open the window to print. Allow pop-up windows for this page, then press Print again.', 'bad');
    } catch (error) {
      console.error('The portfolio did not load:', error);
      say('The portfolio did not load. Check your internet connection, then try again.', 'bad');
    }
    setBusy(null);
  };
  const takeBack = async (one) => {
    if (!await ask({ title: `Take back the portfolio of ${one.name}?`, action: 'Take it back', danger: true, body: `For ${one.for_whom}. It can no longer be printed here. Copies that were given out must be asked for.` })) return;
    try {
      await get(supabase.rpc('withdraw_sport_portfolio', { p_school_id: school.id, p_id: one.id }));
      await load.reload();
      say('The portfolio is taken back.');
    } catch (error) {
      say(saveProblem(error), 'bad');
    }
  };
  return (
    <div className="ui ui-page" data-department="sports">
      <Listing
        title="Portfolios" rows={rows} textOf={(one) => `${one.name} ${one.adm_no} ${one.for_whom}`} placeholder="Athlete, or who it is for"
        instead={load.status !== 'ready' && !rows.length && <Waiting label="Loading the portfolios" rows={5} failed={load.status === 'failed'} onRetry={load.reload}>The portfolios did not load.</Waiting>}
        describe={(found) => count(found.length, 'portfolio')}
        actions={<Button icon={Plus} variant="primary" onClick={() => setIsNew(true)}>New portfolio</Button>}
        empty={{ icon: BookUser, title: 'No portfolio yet', text: 'A portfolio shows a scout, a club or a university what an athlete has done. A parent agrees first.' }}
        columns={[
          { key: 'name', label: 'Name', render: (one) => <>{one.name}<span className="ui-small">{className(one.level_id, one.stream)}</span></> },
          { key: 'whom', label: 'For', render: (one) => <>{one.for_whom}<span className="ui-small">{[`Made ${fullDate(one.made_on)}`, one.made_by && `by ${one.made_by}`].filter(Boolean).join(' ')}</span></> },
          { key: 'agreed', label: 'Agreed by', isWide: true, render: (one) => <>{one.agreed_by}<span className="ui-small">{fullDate(one.agreed_on)}{one.with_average ? ', average too' : ''}</span></> },
          { key: 'act', label: 'Print', render: (one) => (one.withdrawn ? <Badge>Taken back</Badge> : (
            <span className="sp-acts">
              <Button small busy={busy === one.id} disabled={crest.status === 'loading'} aria-label={`Print the portfolio of ${one.name} for ${one.for_whom}`} onClick={() => print(one)}>Print</Button>
              <Button small variant="quiet" aria-label={`Take back the portfolio of ${one.name} for ${one.for_whom}`} onClick={() => takeBack(one)}>Take back</Button>
            </span>
          )) },
        ]}
      />
      {isNew && <PortfolioWindow school={school} onClose={() => setIsNew(false)} onSaved={load.reload} />}
    </div>
  );
}
