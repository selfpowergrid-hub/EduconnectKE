import { useState } from 'react';
import { useNavigate } from 'react-router';
import './stores.css';
import { eventInWords, gotInWords, isHere, stateInWords, toneOfState, valueOf } from '../../lib/assets';
import { count, kes, longDate } from '../../lib/format';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useAssetPast } from '../../lib/useAssets';
import { addressOf } from '../../modules';
import { PageLink } from '../../shell/Menus';
import { Badge, Button, Notice, Table, useAsk, useToast, Waiting } from '../../ui';
import Paper, { Facts } from '../common/Paper';

// The window with one thing of the register: what is known about it, and what happened to it.
//   asset      of useAssets()
//   onChange, onMove   open those windows.   onSaved  after something changed here
export default function AssetView({ asset: one, school, access, onClose, onChange, onMove, onSaved }) {
  const say = useToast();
  const ask = useAsk();
  const navigate = useNavigate();
  const { past, status, reload } = useAssetPast(school.id, one.id);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const mayEdit = access.can('stores.edit');
  const offs = access.find('stores-write-offs');
  const run = async (send, done) => {
    setBusy(true);
    setProblem('');
    try { await get(send()); await done(); } catch (error) { setProblem(saveProblem(error)); }
    setBusy(false);
  };
  const found = async () => {
    if (!await ask({ title: one.missing === 1 ? `Is ${one.name} found?` : `Are all ${one.missing} found?`, action: 'Found', body: 'The register then says that nothing of it is missing.' })) return;
    await run(() => supabase.rpc('save_store_assets', { p_school_id: school.id, p_rows: [{ id: one.id, missing: 0 }] }), async () => { await Promise.all([onSaved(), reload()]); say('Saved.'); });
  };
  const remove = async () => {
    if (!await ask({ title: `Take ${one.name} off the register?`, action: 'Take it off', danger: true, body: 'Do this only when it was written down by mistake. Everything else is written off, so that its past stays.' })) return;
    await run(() => supabase.rpc('remove_store_asset', { p_school_id: school.id, p_id: one.id }), async () => { await onSaved(); say(`${one.name} is off the register.`); onClose(); });
  };
  const value = valueOf(one);
  return (
    <Paper
      open className="ui-dialog-wide" title={`${one.name}, ${one.asset_no}`} problem={problem} onClose={onClose}
      actions={mayEdit && isHere(one) && (
        <>
          <Button variant="primary" disabled={busy} onClick={onMove}>Move it</Button>
          <Button disabled={busy} onClick={onChange}>Change it</Button>
          {one.missing > 0 && <Button disabled={busy} onClick={found}>{one.missing === 1 ? 'It is found' : 'They are found'}</Button>}
          <Button disabled={busy || one.waiting >= one.quantity} onClick={() => navigate(addressOf(offs, { asset: one.id }))}>Write it off</Button>
          {one.may_fix && <Button variant="quiet" disabled={busy} onClick={remove}>It is a mistake</Button>}
        </>
      )}
    >
      {one.waiting > 0 && <Notice>{one.waiting === one.quantity ? 'It waits' : `${one.waiting} of them wait`} for a yes to be written off. Until then {one.waiting === 1 ? 'it stays' : 'they stay'} on the register.</Notice>}
      {one.missing > 0 && <Notice tone="warn">{one.quantity === 1 ? 'It was' : `${one.missing} of ${one.quantity} were`} not found in the last check. When {one.missing === 1 ? 'it turns' : 'they turn'} up, press “{one.missing === 1 ? 'It is found' : 'They are found'}”. Otherwise write {one.missing === 1 ? 'it' : 'them'} off as lost.</Notice>}
      <p><Badge tone={toneOfState(one)}>{stateInWords(one)}</Badge></p>
      <Facts facts={[
        ['Room', isHere(one) && (one.room || 'Not said')], ['How many', one.quantity > 1 && count(one.quantity, 'piece')], ['Who answers for it', one.holder], ['Kind', one.kind], ['Serial number', one.serial],
        ['Price of one', one.price !== null && kes(one.price)], ['Together', one.quantity > 1 && value !== null && kes(value)], ['Came on', one.got_on && longDate(one.got_on)], ['How it came', gotInWords(one)], ['Receipt or delivery note', one.paper_no],
        ['Last checked', one.checked_on && longDate(one.checked_on)], ['Note', one.note],
      ]} />
      <h3 className="st-under">What happened to it</h3>
      {status !== 'ready' && !past.length ? <Waiting label="Loading its past" rows={3} failed={status === 'failed'} onRetry={reload}>Its past did not load.</Waiting> : (
        <Table
          label="What happened to it" rows={past} most={8}
          columns={[
            { key: 'what', label: 'What', render: (row) => <>{eventInWords(row)}{(row.off_id || row.check_id) && <span className="ui-small">{row.off_id ? <PageLink page={offs} open={{ off: row.off_id }} className="ui-link">{row.off_no}</PageLink> : <PageLink page={access.find('stores-asset-check')} open={{ check: row.check_id }} className="ui-link">{row.check_no}</PageLink>}</span>}{row.note && <span className="ui-small">{row.note}</span>}<span className="ui-small ui-phone-only">{longDate(row.day)}</span></> },
            { key: 'day', label: 'Day', isWide: true, render: (row) => longDate(row.day) },
            { key: 'by', label: 'By', isWide: true, render: (row) => row.by || '–' },
          ]}
        />
      )}
    </Paper>
  );
}
