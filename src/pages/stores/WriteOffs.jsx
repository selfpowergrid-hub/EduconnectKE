import { useState } from 'react';
import { PackageX, Plus } from 'lucide-react';
import '../../components/finance/finance.css';
import '../../components/stores/stores.css';
import Listing from '../../components/common/Listing';
import WriteOff from '../../components/stores/WriteOff';
import WriteOffView from '../../components/stores/WriteOffView';
import { isHere } from '../../lib/assets';
import { OFF, offInWords, whyInWords } from '../../lib/counts';
import { count, kes, longDate, money } from '../../lib/format';
import { costsOf } from '../../lib/issues';
import { WHY } from '../../lib/stores';
import { useAssets } from '../../lib/useAssets';
import { useWriteOffs } from '../../lib/useCounts';
import { together } from '../../lib/useLoad';
import { useStores } from '../../lib/useStores';
import { useWanted } from '../../lib/useWanted';
import { Badge, Button, Waiting } from '../../ui';

// Stores, Write off: what was spoilt, lost or sold, of the stock and of the asset register, and what waits for a yes.
export default function WriteOffs({ school, access }) {
  const mayEdit = access.can('stores.edit');
  const mayAgree = access.can('stores.setup');
  const store = useStores(school.id);
  const register = useAssets(school.id);
  const both = together(store, register);
  const past = useWriteOffs(school.id);
  const [wanted, opened] = useWanted('off', 'item', 'asset', 'add');
  const [window, setWindow] = useState(null); // { view: id }, or { item, asset } to write something off
  const isReady = both.status === 'ready';
  const open = window || (wanted?.off ? { view: wanted.off } : wanted && mayEdit && isReady ? { item: wanted.item, asset: wanted.asset } : null);
  const close = () => { setWindow(null); if (wanted) opened(); };
  const show = (next) => { if (wanted) opened(); setWindow(next); };
  const refresh = () => Promise.all([both.reload(), past.reload()]);
  const whys = Object.entries(WHY).filter(([key]) => past.offs.some((row) => row.why === key));
  return (
    <div className="ui ui-page" data-department="stores">
      {mayEdit && both.status === 'failed' && <Waiting failed onRetry={both.reload}>What is in the store did not load, so nothing can be written off yet.</Waiting>}
      <Listing
        title="Written off" rows={past.offs} placeholder="Number, item or reason" textOf={(row) => [row.off_no, whyInWords(row), row.note, row.to_whom, row.by, ...row.decided_by, ...row.lines.map((line) => `${line.name} ${line.asset_no || ''}`)].join(' ')}
        filter={{ label: 'Show', start: 'all', options: {
          all: { name: 'All', test: (row) => !row.is_void, none: 'Nothing was written off yet.' }, waiting: { name: OFF.waiting.name, test: (row) => row.state === 'waiting', none: 'Nothing waits for a yes.' },
          ...Object.fromEntries(whys.map(([key, name]) => [key, { name, test: (row) => !row.is_void && row.why === key, none: 'There is none of it.' }])),
          void: { name: OFF.void.name, test: (row) => row.is_void, none: 'None was taken back.' },
        } }}
        instead={past.status !== 'ready' && !past.offs.length && <Waiting label="Loading the list" rows={8} failed={past.status === 'failed'} onRetry={past.reload}>The list did not load.</Waiting>}
        describe={(rows) => { const waiting = rows.filter((row) => row.state === 'waiting').length; const { cost } = costsOf(rows.filter((row) => row.state === 'done').flatMap((row) => row.lines)); return `${count(rows.length, 'paper')}${cost ? `, ${kes(cost)} written off` : ''}.${waiting ? ` ${waiting === 1 ? '1 waits' : `${waiting} wait`} for a yes.` : ''}`; }}
        actions={mayEdit && <Button icon={Plus} variant="primary" disabled={!isReady} onClick={() => show({})}>Write something off</Button>}
        empty={{ icon: PackageX, title: 'Nothing was written off yet', text: 'For what is spoilt, expired, broken, lost or not needed any more: write down why, and who decided it. Then it no longer counts as stock, and is no longer on the asset register.' }}
        columns={[
          { key: 'what', label: 'What', render: (row) => <><button type="button" className="ui-link" onClick={() => show({ view: row.id })}>{offInWords(row)}</button><span className="ui-small">{row.off_no}<span className="ui-phone-only">, {longDate(row.day)}</span></span></> },
          { key: 'why', label: 'Why', render: (row) => <>{whyInWords(row)}{row.state !== 'done' && <span className="ui-phone-only"><span className="fi-under"><Badge tone={OFF[row.state].tone}>{OFF[row.state].name}</Badge></span></span>}</> },
          { key: 'day', label: 'Day', isWide: true, render: (row) => <>{longDate(row.day)}{row.by && <span className="ui-small">{row.by}</span>}</> },
          { key: 'state', label: 'How it is', isWide: true, render: (row) => <Badge tone={OFF[row.state].tone}>{OFF[row.state].name}</Badge> },
          { key: 'cost', label: 'Cost (KES)', align: 'right', isWide: true, render: (row) => { const { cost } = costsOf(row.lines); return row.is_void || !cost ? '–' : money(cost); } },
        ]}
      />
      {open?.view && <WriteOffView key={open.view} id={open.view} {...{ school, access }} onClose={close} onChanged={refresh} />}
      {open && !open.view && <WriteOff key={open.item || open.asset || 'new'} {...{ school, mayAgree }} items={store.items} itemId={open.item} assets={register.assets.filter(isHere)} assetId={open.asset} onClose={close} onSaved={async (id) => { await refresh(); show({ view: id }); }} />}
    </div>
  );
}
