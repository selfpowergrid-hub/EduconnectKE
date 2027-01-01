import { useEffect, useState } from 'react';
import { Armchair, FileUp, Plus } from 'lucide-react';
import '../../components/finance/finance.css';
import '../../components/stores/stores.css';
import Listing from '../../components/common/Listing';
import SheetButtons from '../../components/common/SheetButtons';
import AssetForm from '../../components/stores/AssetForm';
import AssetView from '../../components/stores/AssetView';
import ImportAssets from '../../components/stores/ImportAssets';
import MoveAsset from '../../components/stores/MoveAsset';
import { assetsInWords, isHere, placeInWords, stateInWords, toneOfState, valueOf } from '../../lib/assets';
import { longDate, money } from '../../lib/format';
import { printRegister, registerSheet } from '../../lib/printAssets';
import { saveProblem } from '../../lib/saving';
import { round, SOURCES, usedWords } from '../../lib/stores';
import { useAssets } from '../../lib/useAssets';
import { oneDelivery } from '../../lib/useDeliveries';
import { useLogo } from '../../lib/useTransport';
import { useWanted } from '../../lib/useWanted';
import { Badge, Button, Field, Notice, Waiting } from '../../ui';

// What stands in the form when something of a delivery goes on the register.
function fromDelivery(delivery, lineId) {
  const line = delivery?.lines.find((one) => one.id === lineId);
  if (!line) return null;
  const n = line.delivered - line.rejected;
  return { name: line.name.slice(0, 80), quantity: String(n), price: line.cost === null || !n ? '' : String(round(line.cost / n, 2)), got_on: delivery.day, source: delivery.source === 'given' ? 'given' : 'bought', from_whom: delivery.from || (delivery.source === 'given' ? '' : SOURCES[delivery.source] || '').slice(0, 100), paper_no: delivery.grn_no, delivery_line_id: line.id };
}

// Stores, Asset register: everything that stays, where it is, and how it is.
export default function AssetRegister({ school, access }) {
  const register = useAssets(school.id);
  const { assets, status, reload } = register;
  const { logo, isReady } = useLogo(school.id);
  const mayEdit = access.can('stores.edit');
  const [wanted, opened] = useWanted('asset', 'add', 'from', 'show');
  const [window, setWindow] = useState(null); // { view, change, move: id }, { add: {} } or { file: true }
  const [only, setOnly] = useState({ kind: '', room: '' });
  const [problem, setProblem] = useState('');
  const isThere = status === 'ready' || assets.length > 0;
  const isAsked = wanted?.from && mayEdit;
  useEffect(() => {
    if (!isAsked) return undefined;
    let isOn = true;
    oneDelivery(school.id, wanted.from).then((delivery) => {
      if (!isOn) return;
      const start = fromDelivery(delivery, wanted.line);
      if (start) setWindow({ add: start }); else setProblem('This delivery is not here. Add the thing yourself.');
      opened();
    }, (error) => { if (isOn) { setProblem(saveProblem(error)); opened(); } });
    return () => { isOn = false; };
  }, [isAsked, wanted?.from, wanted?.line]); // eslint-disable-line react-hooks/exhaustive-deps

  const open = window || (!isThere ? null : wanted?.asset ? { view: wanted.asset } : wanted?.add && mayEdit ? { add: {} } : null);
  const show = (next) => { if (wanted) opened(); setWindow(next); };
  const close = () => show(null);
  const asset = open && assets.find((one) => one.id === (open.view || open.change || open.move));
  const here = assets.filter(isHere);
  const rows = assets.filter((one) => (!only.kind || one.kind === only.kind) && (!only.room || placeInWords(one) === only.room));
  const pick = (key, label, all, names) => names.length > 1 && <Field as="select" label={label} value={only[key]} onChange={(event) => setOnly((was) => ({ ...was, [key]: event.target.value }))}><option value="">{all}</option>{names.map((name) => <option key={name} value={name}>{name}</option>)}</Field>;
  const roomNames = [...usedWords(assets, 'room'), ...(assets.some((one) => !one.room) ? ['Room not said'] : [])];
  const sheet = (some) => {
    const title = only.room ? `Inventory: ${only.room}` : 'Asset register';
    const about = `${only.kind ? `${only.kind}. ` : ''}${assetsInWords(some)}.`;
    return { ...registerSheet(some), onPrint: () => printRegister({ school, logo, rows: some, title, about, by: only.room ? 'kind' : 'room', isRoom: !!only.room }) };
  };
  return (
    <div className="ui ui-page" data-department="stores">
      {problem && <Notice tone="bad">{problem}</Notice>}
      {status === 'failed' && assets.length > 0 && <Waiting failed onRetry={reload}>The register did not load again, so what you see may be old.</Waiting>}
      <Listing
        key={wanted?.show || 'all'} title="What the school has" label="Asset register" rows={rows} isMany placeholder="Name, number or who has it" textOf={(one) => [one.name, one.asset_no, one.serial, one.holder, one.room, one.kind, one.from_whom, one.note].join(' ')}
        first={assets.length > 0 && <>{pick('room', 'Room', 'Every room', roomNames)}{pick('kind', 'Kind', 'Every kind', usedWords(assets, 'kind'))}</>}
        filter={{ label: 'Show', start: ['broken', 'missing', 'due', 'gone'].includes(wanted?.show) ? wanted.show : 'here', options: {
          here: { name: 'All that is here', test: isHere, none: 'Nothing is there any more.' }, broken: { name: 'Broken', test: (one) => one.broken > 0, none: 'Nothing is broken.' }, missing: { name: 'Missing', test: (one) => one.missing > 0, none: 'Nothing is missing.' },
          due: { name: 'Not checked for a year', test: (one) => one.is_due, none: 'All of it was checked within a year.' }, gone: { name: 'Written off', test: (one) => !isHere(one), none: 'Nothing was written off completely.' },
        } }}
        instead={!isThere && <Waiting label="Loading the register" rows={8} failed={status === 'failed'} onRetry={reload}>The register did not load.</Waiting>}
        describe={(some) => (some.some(isHere) ? `${assetsInWords(some)}.` : `${some.length} written off.`)}
        actions={(some) => <>
          {mayEdit && <Button icon={Plus} variant="primary" disabled={!isThere} onClick={() => show({ add: {} })}>Add</Button>}
          {mayEdit && <Button icon={FileUp} disabled={!isThere} onClick={() => show({ file: true })}>From Excel</Button>}
          {here.length > 0 && <SheetButtons school={school} disabled={!some.length || !isReady || status !== 'ready'} sheet={() => sheet(some)} />}
        </>}
        empty={{ icon: Armchair, title: only.kind || only.room ? 'Nothing of it there' : 'Nothing is on the register yet', text: only.kind || only.room ? 'Choose another room or kind.' : 'Write down what stays at the school: desks, beds, computers, machines. Textbooks are in the Library and buses in Transport, so they are not written down here.' }}
        columns={[
          { key: 'name', label: 'What', render: (one) => <><button type="button" className="ui-link" onClick={() => show({ view: one.id })}>{one.name}</button><span className="ui-small">{one.asset_no}{one.serial && `, ${one.serial}`}<span className="ui-phone-only">, {placeInWords(one)}</span></span></> },
          { key: 'room', label: 'Room', isWide: true, render: (one) => <>{one.room || '–'}{one.holder && <span className="ui-small">{one.holder}</span>}</> },
          { key: 'quantity', label: 'How many', align: 'right', render: (one) => one.quantity },
          { key: 'state', label: 'Condition', render: (one) => <><Badge tone={toneOfState(one)}>{stateInWords(one)}</Badge>{one.waiting > 0 && <span className="ui-small">waits to be written off</span>}{one.is_due && <span className="ui-small">{one.checked_on ? `last checked ${longDate(one.checked_on)}` : 'never checked'}</span>}</> },
          { key: 'value', label: 'Worth when it came (KES)', align: 'right', isWide: true, render: (one) => (valueOf(one) === null ? '–' : <>{money(valueOf(one))}{one.quantity > 1 && <span className="ui-small">{money(one.price)} each</span>}</>) },
        ]}
      />
      {wanted?.asset && isThere && !asset && !window && <Notice tone="warn">This is not on the register. The address may not be complete.</Notice>}
      {open?.view && asset && <AssetView key={asset.id} {...{ asset, school, access }} onClose={close} onSaved={reload} onChange={() => show({ change: asset.id })} onMove={() => show({ move: asset.id })} />}
      {open?.move && asset && <MoveAsset key={asset.id} {...{ asset, register, school }} onClose={() => show({ view: asset.id })} onSaved={async (id) => { await reload(); show({ view: id }); }} />}
      {open?.change && asset && <AssetForm key={asset.id} {...{ asset, register, school }} onClose={() => show({ view: asset.id })} onSaved={async (id) => { await reload(); show({ view: id }); }} />}
      {open?.add && <AssetForm {...{ register, school }} asset={null} start={open.add} onClose={close} onSaved={async (id, n) => { await reload(); show(n === 1 ? { view: id } : null); }} />}
      {open?.file && <ImportAssets {...{ register, school }} onClose={close} onSaved={reload} />}
    </div>
  );
}
