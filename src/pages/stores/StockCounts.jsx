import { useState } from 'react';
import { useNavigate } from 'react-router';
import { ClipboardCheck, Plus } from 'lucide-react';
import '../../components/finance/finance.css';
import '../../components/stores/stores.css';
import StartCount from '../../components/stores/StartCount';
import { COUNT, countName, differenceInWords, isOpen, progressOf } from '../../lib/counts';
import { longDate } from '../../lib/format';
import { together } from '../../lib/useLoad';
import { useCounts } from '../../lib/useCounts';
import { useStores } from '../../lib/useStores';
import { addressOf } from '../../modules';
import { PageLink } from '../../shell/Menus';
import { Badge, Button, EmptyState, Section, Table, Waiting } from '../../ui';

// Stores, Stock count: the counts that are going on, and those that are over.
export default function StockCounts({ school, access }) {
  const navigate = useNavigate();
  const mayEdit = access.can('stores.edit');
  const mayFinish = access.can('stores.setup');
  const store = useStores(school.id);
  const { counts, ...own } = useCounts(school.id);
  const load = together(store, own);
  const [isStarting, setIsStarting] = useState(false);
  const page = access.find('stores-count');
  if (own.status !== 'ready' && !counts.length) return <div className="ui ui-page" data-department="stores"><Waiting label="Loading the counts" rows={6} failed={own.status === 'failed'} onRetry={own.reload}>The counts did not load.</Waiting></div>;

  const going = counts.filter(isOpen);
  const over = counts.filter((one) => !isOpen(one));
  const hasItems = store.items.some((one) => one.is_active && one.is_counted);
  const button = mayEdit && hasItems && <Button variant="primary" icon={Plus} onClick={() => setIsStarting(true)}>Start a count</Button>;
  const wordOf = (one) => (one.state === 'waiting' ? (mayFinish ? 'Look at it' : 'Open') : mayEdit ? 'Go on counting' : 'Open');
  return (
    <div className="ui ui-page" data-department="stores">
      {load.status === 'failed' && <Waiting failed onRetry={load.reload}>The page did not load again, so what you see may be old.</Waiting>}
      {!counts.length ? (
        <EmptyState
          icon={ClipboardCheck} title={hasItems ? 'The store was not counted again yet' : 'There is nothing to count yet'}
          action={button || (mayEdit && store.status === 'ready' && <PageLink page={access.find('stores-first-count')} className="ui-button ui-button-primary">Open the first count</PageLink>)}
        >
          {hasItems ? 'Count what is there at the end of each term, or one store at a time. The app then shows what is missing and what it cost.' : 'Every item needs its first count. After that the store can be counted again here.'}
        </EmptyState>
      ) : (
        <>
          <Section title="Going on now" description={going.length ? undefined : 'No count is open.'} actions={button}>
            {going.length > 0 && (
              <ul className="st-going">
                {going.map((one) => (
                  <li key={one.id}>
                    <span><PageLink page={page} open={{ count: one.id }} className="ui-link"><strong>{countName(one)}</strong></PageLink><span className="ui-small">{[one.count_no, `began on ${longDate(one.began_on)}`, one.note].filter(Boolean).join(', ')}</span></span>
                    <span><Badge tone={COUNT[one.state].tone}>{COUNT[one.state].name}</Badge><span className="ui-small">{one.state === 'waiting' ? differenceInWords(one) : progressOf(one)}</span></span>
                    <PageLink page={page} open={{ count: one.id }} className={`ui-button ${(one.state === 'waiting' ? mayFinish : mayEdit) ? 'ui-button-primary' : 'ui-button-secondary'}`}>{wordOf(one)}<span className="sr-only">: {countName(one)}</span></PageLink>
                  </li>
                ))}
              </ul>
            )}
          </Section>
          {over.length > 0 && (
            <Section title="Over">
              <Table
                label="Counts that are over" rows={over} most={20}
                columns={[
                  { key: 'name', label: 'Count', render: (one) => <><PageLink page={page} open={{ count: one.id }} className="ui-link">{countName(one)}</PageLink><span className="ui-small">{one.count_no}<span className="ui-phone-only">, {longDate(one.day)}</span></span></> },
                  { key: 'day', label: 'Counted on', isWide: true, render: (one) => <>{longDate(one.day)}{one.note && <span className="ui-small">{one.note}</span>}</> },
                  { key: 'counted', label: 'Counted', isWide: true, render: (one) => (one.counted < one.items ? `${one.counted} of ${one.items}` : one.items) },
                  { key: 'what', label: 'What differed', render: (one) => (one.state === 'void' ? <Badge tone="bad">Taken back</Badge> : differenceInWords(one)) },
                  { key: 'by', label: 'Finished by', isWide: true, render: (one) => one.finished_by || '–' },
                ]}
              />
            </Section>
          )}
        </>
      )}
      {isStarting && <StartCount {...{ school, counts }} items={store.items} onClose={() => setIsStarting(false)} onSaved={(id) => navigate(addressOf(page, { count: id }))} />}
    </div>
  );
}
