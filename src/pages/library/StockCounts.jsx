import { useState } from 'react';
import { useNavigate } from 'react-router';
import { ClipboardCheck, Plus } from 'lucide-react';
import '../../components/finance/finance.css';
import '../../components/library/library.css';
import { Differences, Progress } from '../../components/library/CountParts';
import StartCount from '../../components/library/StartCount';
import { books } from '../../lib/library';
import { get } from '../../lib/saving';
import { progressOf, sinceWhen, waitingIn } from '../../lib/stockCount';
import { supabase } from '../../lib/supabase';
import { together, useLoad } from '../../lib/useLoad';
import { useTitles } from '../../lib/useTitles';
import { addressOf } from '../../modules';
import { PageLink } from '../../shell/Menus';
import { Badge, Button, EmptyState, Section, Table, Waiting } from '../../ui';

// Library, Stock count: the counts that are going on, and those that are finished.
export default function StockCounts({ school, access }) {
  const list = useTitles(school.id);
  const [counts, setCounts] = useState(null);
  const own = useLoad(school.id, () => get(supabase.rpc('get_library_counts', { p_school_id: school.id })), setCounts);
  const load = together(list.load, own);
  const [start, setStart] = useState({ turn: 0 });
  const navigate = useNavigate();
  const page = access.find('library-count');
  const mayCount = access.can('library.edit');
  if (!counts || !list.titles) return <div className="ui ui-page" data-department="library"><Waiting label="Loading the counts" rows={6} failed={load.status === 'failed'} onRetry={load.reload}>The counts did not load.</Waiting></div>;

  const open = counts.filter((one) => !one.finished_at);
  const over = counts.filter((one) => one.finished_at);
  const hasBooks = list.titles.some((one) => one.stock);
  const begin = () => setStart((was) => ({ turn: was.turn + 1, isOpen: true }));
  const button = mayCount && hasBooks && <Button variant="primary" icon={Plus} onClick={begin}>Start a count</Button>;
  return (
    <div className="ui ui-page" data-department="library">
      {load.status === 'failed' && <Waiting failed onRetry={load.reload}>The counts did not load again, so what you see may be old.</Waiting>}
      {!counts.length ? (
        <EmptyState icon={ClipboardCheck} title={hasBooks ? 'Nothing was counted yet' : 'There are no books to count yet'} action={button}>
          {hasBooks ? 'Go along the shelves once a year, and the app tells you which books are missing. Books can be given out and come back while you count.' : 'Add the titles and their books first.'}
        </EmptyState>
      ) : (
        <>
          <Section title="Going on now" description={open.length ? undefined : 'No count is open.'} actions={button}>
            {open.length > 0 && (
              <ul className="lb-counts">
                {open.map((one) => {
                  const waiting = Object.keys(waitingIn(one.id)).length;
                  return (
                    <li key={one.id}>
                      <span><PageLink page={page} open={{ count: one.id }} className="ui-link"><strong>{one.name}</strong></PageLink><span className="ui-small">{sinceWhen(one)}</span>{waiting > 0 && <Badge tone="warn">{books(waiting)} on this device not sent yet</Badge>}</span>
                      <Progress one={one} />
                      <PageLink page={page} open={{ count: one.id }} className={`ui-button ${mayCount ? 'ui-button-primary' : 'ui-button-secondary'}`}>{mayCount ? 'Go on counting' : 'Open'}<span className="sr-only">: {one.name}</span></PageLink>
                    </li>
                  );
                })}
              </ul>
            )}
          </Section>
          {over.length > 0 && (
            <Section title="Finished">
              <Table
                label="Finished counts" rows={over} most={20}
                columns={[
                  { key: 'name', label: 'Count', render: (one) => <><PageLink page={page} open={{ count: one.id }} className="ui-link">{one.name}</PageLink><span className="ui-small">{sinceWhen(one)}</span><span className="ui-small ui-phone-only">{progressOf(one)}<Differences row={one} isOver /></span></> },
                  { key: 'titles', label: 'Titles', isWide: true, align: 'right', render: (one) => (one.done < one.titles ? `${one.done} of ${one.titles}` : one.titles) },
                  { key: 'counted', label: 'Counted', isWide: true, align: 'right', render: progressOf },
                  { key: 'what', label: 'What differed', isWide: true, render: (one) => <Differences row={one} isOver /> },
                ]}
              />
            </Section>
          )}
        </>
      )}
      {start.turn > 0 && <StartCount key={start.turn} open={!!start.isOpen} {...{ school, list, counts }} onStarted={(id) => navigate(addressOf(page, { count: id }))} onClose={() => setStart((was) => ({ ...was, isOpen: false }))} />}
    </div>
  );
}
