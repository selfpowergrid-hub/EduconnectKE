import { useState } from 'react';
import { useNavigate } from 'react-router';
import { ListChecks, Plus } from 'lucide-react';
import '../../components/finance/finance.css';
import '../../components/stores/stores.css';
import StartAssetCheck from '../../components/stores/StartAssetCheck';
import { CHECK, checkName, checkProgress, isGoing, isHere, resultInWords } from '../../lib/assets';
import { count, longDate } from '../../lib/format';
import { useAssetChecks, useAssets } from '../../lib/useAssets';
import { together } from '../../lib/useLoad';
import { addressOf } from '../../modules';
import { PageLink } from '../../shell/Menus';
import { Badge, Button, EmptyState, Notice, Section, Table, Waiting } from '../../ui';

// Stores, Yearly check: the checks of the asset register that go on, and those that are over.
export default function AssetChecks({ school, access }) {
  const navigate = useNavigate();
  const mayEdit = access.can('stores.edit');
  const mayFinish = access.can('stores.setup');
  const register = useAssets(school.id);
  const { checks, ...own } = useAssetChecks(school.id);
  const load = together(register, own);
  const [isStarting, setIsStarting] = useState(false);
  const page = access.find('stores-asset-check');
  if (own.status !== 'ready' && !checks.length) return <div className="ui ui-page" data-department="stores"><Waiting label="Loading the checks" rows={6} failed={own.status === 'failed'} onRetry={own.reload}>The checks did not load.</Waiting></div>;

  const going = checks.filter(isGoing);
  const over = checks.filter((one) => !isGoing(one));
  const here = register.assets.filter(isHere);
  const due = here.filter((one) => one.is_due).length;
  const button = mayEdit && here.length > 0 && <Button variant="primary" icon={Plus} onClick={() => setIsStarting(true)}>Start a check</Button>;
  const wordOf = (one) => (one.state === 'waiting' ? (mayFinish ? 'Look at it' : 'Open') : mayEdit ? 'Go on' : 'Open');
  return (
    <div className="ui ui-page" data-department="stores">
      {load.status === 'failed' && <Waiting failed onRetry={load.reload}>Not everything loaded, so what you see may be old.</Waiting>}
      {due > 0 && !going.length && <Notice tone="warn">{count(due, 'line')} of the register {due === 1 ? 'was' : 'were'} not checked for a year. The Ministry asks for a check every year.</Notice>}
      {going.length > 0 && (
        <Section title="Going on now" description="Go from room to room. What is missing counts as missing only when the check is finished." actions={button}>
          <ul className="st-going">
            {going.map((one) => (
              <li key={one.id}>
                <span><strong>{checkName(one)}</strong><span className="ui-small">{[one.check_no, `began on ${longDate(one.began_on)}`, one.by && `by ${one.by}`, one.note].filter(Boolean).join(', ')}</span></span>
                <span><Badge tone={CHECK[one.state].tone}>{CHECK[one.state].name}</Badge><span className="ui-small">{one.state === 'waiting' ? resultInWords(one) : checkProgress(one)}</span></span>
                <PageLink page={page} open={{ check: one.id }} className={`ui-button ui-button-small ${one.state === 'waiting' && mayFinish ? 'ui-button-primary' : 'ui-button-secondary'}`} aria-label={`${wordOf(one)}: ${one.check_no}`}>{wordOf(one)}</PageLink>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {(over.length > 0 || !going.length) && (
        <Section title="Finished checks" description={over.length > 0 ? count(over.length, 'check') : undefined} actions={!going.length && over.length > 0 && button}>
          {!over.length ? (
            <EmptyState icon={ListChecks} title="No check yet" action={button || (mayEdit && register.status === 'ready' && !here.length && <PageLink page={access.find('stores-assets')} className="ui-button ui-button-primary">Write down what there is</PageLink>)}>
              Once a year, go through every room with the list and see whether everything is there and how it is. {here.length || register.status !== 'ready' ? '' : 'Nothing is on the register yet.'}
            </EmptyState>
          ) : (
            <Table
              label="Finished checks" rows={over} most={20}
              columns={[
                { key: 'name', label: 'What', render: (one) => <><PageLink page={page} open={{ check: one.id }} className="ui-link">{checkName(one)}</PageLink><span className="ui-small">{one.check_no}<span className="ui-phone-only">, {longDate(one.day)}</span></span></> },
                { key: 'day', label: 'Day', isWide: true, render: (one) => longDate(one.day) },
                { key: 'found', label: 'What it found', render: (one) => (one.state === 'void' ? <Badge tone="bad">{CHECK.void.name}</Badge> : <>{resultInWords(one)}{one.checked < one.lines_all && <span className="ui-small">{count(one.lines_all - one.checked, 'line')} not looked at</span>}</>) },
                { key: 'by', label: 'Finished by', isWide: true, render: (one) => one.finished_by || '–' },
              ]}
            />
          )}
        </Section>
      )}
      {isStarting && <StartAssetCheck {...{ school, checks }} assets={register.assets} onClose={() => setIsStarting(false)} onSaved={(id) => navigate(addressOf(page, { check: id }))} />}
    </div>
  );
}
