import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import '../../components/stores/stores.css';
import { count } from '../../lib/format';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { together } from '../../lib/useLoad';
import { useStoreOrders } from '../../lib/useDeliveries';
import { useAssets } from '../../lib/useAssets';
import { useTakers } from '../../lib/useIssues';
import { useStores } from '../../lib/useStores';
import { useUnsaved } from '../../lib/useUnsaved';
import { useWindow } from '../../lib/useWindow';
import { Button, Choice, Dialog, Field, IconButton, Notice, Section, Table, useAsk, useToast, Waiting } from '../../ui';

const LISTS = {
  place: { key: 'places', title: 'Stores and shelves', about: 'Where things are kept. Lists, counts and the ledger can be made for one of them.', add: 'Add a store', label: 'Name of the store or shelf', such: 'Such as Food store', most: 60, none: 'None yet. A school with one store needs none.' },
  kind: { key: 'kinds', title: 'Kinds', about: 'What sort of thing an item is. The usual kinds, such as Food, are there to choose from anyway.', add: 'Add a kind', label: 'Name of the kind', such: 'Such as Uniform', most: 40, none: 'None is used yet.' },
  room: { key: 'rooms', title: 'Rooms', about: 'Where the things of the asset register are. A new name shows on everything in the room.', add: 'Add a room', label: 'Name of the room', such: 'Such as Form 1 East', most: 60, none: 'None yet. A room that is typed on the register comes here by itself.' },
  asset_kind: { key: 'assetKinds', title: 'Kinds on the asset register', about: 'What sort of thing it is. The usual kinds, such as Furniture, are there to choose from anyway.', add: 'Add a kind', label: 'Name of the kind', such: 'Such as Musical instruments', most: 40, none: 'None is used yet.' },
  taker: { key: 'takers', title: 'Places that take things', about: 'Who gets things from the store, such as the kitchen. The usual ones are there to choose from anyway, and one that is typed on a voucher comes here by itself.', add: 'Add a place', label: 'Name of the place', such: 'Such as School farm', most: 40, none: 'None is used yet.' },
};

// Stores, Settings: the names of the stores, of the rooms, of the kinds and of the places that take things, who inspects, and whether a bill waits for
// its goods.
export default function StoreSettings({ school, access }) {
  const store = useStores(school.id);
  const [open, setOpen] = useState(null); // { what, one }: one is null for a new name
  const coming = useStoreOrders(school.id);
  const people = useTakers(school.id);
  const register = useAssets(school.id);
  const lists = { ...store, rooms: ofAssets(register.rooms), assetKinds: ofAssets(register.kinds), takers: people.takers.map((one) => ({ ...one, vouchers: one.issues })) };
  const refresh = () => Promise.all([store.reload(), people.reload(), register.reload()]);
  const { status, reload } = together(store, coming, people, register);
  if (status !== 'ready' && !store.items.length && !store.kinds.length) return <div className="ui ui-page" data-department="stores"><Waiting label="Loading the settings" rows={5} failed={status === 'failed'} onRetry={reload}>The settings did not load.</Waiting></div>;
  return (
    <div className="ui ui-page" data-department="stores">
      <div className="st-names">
        {Object.keys(LISTS).map((what) => <Names key={what} what={what} rows={lists[LISTS[what].key]} school={school} onOpen={(one) => setOpen({ what, one })} onSaved={refresh} />)}
      </div>
      {coming.status === 'ready' ? <Checking key={JSON.stringify(coming.settings)} settings={coming.settings} school={school} hasFinance={access.uses('finance')} onSaved={coming.reload} /> : <Waiting label="Loading the committee" rows={3} failed={coming.status === 'failed'} onRetry={coming.reload}>The committee did not load.</Waiting>}
      {open && <NameWindow key={open.one?.id || open.what} {...open} school={school} onClose={() => setOpen(null)} onSaved={refresh} />}
    </div>
  );
}

// On the register they are lines, not items of the store.
const ofAssets = (rows) => rows.map(({ items, ...one }) => ({ ...one, lines: items }));
// What has the name: '12 items', '3 vouchers', or '' when nothing has.
const inIt = (one) => (one.lines ? count(one.lines, 'line') : one.items ? count(one.items, 'item') : one.vouchers ? count(one.vouchers, 'voucher') : '');

function Names({ what, rows, school, onOpen, onSaved }) {
  const { title, about, add, none } = LISTS[what];
  const say = useToast();
  const ask = useAsk();
  const [problem, setProblem] = useState('');
  const remove = async (one) => {
    if (!await ask({ title: `Remove ${one.name}?`, action: 'Remove', danger: true, body: `${what === 'taker' ? 'It got nothing yet' : 'Nothing is in it'}, so nothing else changes.` })) return;
    setProblem('');
    try {
      await get(supabase.rpc('remove_store_name', { p_school_id: school.id, p_what: what, p_id: one.id }));
      await onSaved();
      say(`${one.name} is removed.`);
    } catch (error) {
      setProblem(saveProblem(error));
    }
  };
  return (
    <Section title={title} description={about} actions={<Button icon={Plus} onClick={() => onOpen(null)}>{add}</Button>}>
      {problem && <Notice tone="bad">{problem}</Notice>}
      {!rows.length ? <p>{none}</p> : (
        <Table
          label={title} rows={rows}
          columns={[
            { key: 'name', label: 'Name', render: (one) => <>{one.name}<span className="ui-small">{inIt(one) || (what === 'taker' ? 'got nothing yet' : 'nothing in it')}</span></> },
            { key: 'edit', label: <span className="sr-only">Change</span>, align: 'right', render: (one) => <span className="ui-nowrap">{!inIt(one) && <IconButton icon={Trash2} label={`Remove ${one.name}`} onClick={() => remove(one)} />}<IconButton icon={Pencil} label={`Rename ${one.name}`} onClick={() => onOpen(one)} /></span> },
          ]}
        />
      )}
    </Section>
  );
}

// The committee that inspects what comes in, and the rule for bills.
function Checking({ settings, school, hasFinance, onSaved }) {
  const say = useToast();
  const [form, setForm] = useState({ chair: settings.chair || '', members: settings.members.join(', '), isRule: settings.needs_goods });
  const [isChanged, setIsChanged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  useUnsaved(isChanged);
  const set = (values) => { setForm((was) => ({ ...was, ...values })); setIsChanged(true); setProblem(''); };
  const save = async () => {
    setBusy(true);
    try {
      await get(supabase.rpc('save_store_settings', { p_school_id: school.id, p_chair: form.chair, p_members: form.members.split(/[,;\n]/), p_needs_goods: form.isRule }));
      say('Saved.');
      setIsChanged(false);
      await onSaved();
    } catch (error) {
      setProblem(saveProblem(error));
    }
    setBusy(false);
  };
  return (
    <Section title="Checking what comes in" description="Who inspects a delivery before it is taken in. Their names are then ready to tick, and stand on the goods received note.">
      <div className="st-committee">
        {problem && <Notice tone="bad">{problem}</Notice>}
        <Field label="Chairperson of the committee" placeholder="Such as the deputy head" maxLength={80} value={form.chair} disabled={busy} autoComplete="off" onChange={(event) => set({ chair: event.target.value })} />
        <Field label="Members, with a comma between them" maxLength={800} value={form.members} disabled={busy} autoComplete="off" onChange={(event) => set({ members: event.target.value })} />
        <p className="ui-note">The Ministry’s manual asks for a chairperson and at least two members. Someone who buys or pays should not be one of them.</p>
        {hasFinance && <Choice type="checkbox" label="A bill waits until its goods are accepted" note="Finance can then keep it as a draft, but cannot put it in the books or pay it. When this is off, Finance only sees a warning." checked={form.isRule} disabled={busy} onChange={(event) => set({ isRule: event.target.checked })} />}
        <div className="ui-actions"><Button variant="primary" busy={busy} disabled={!isChanged} onClick={save}>Save</Button></div>
      </div>
    </Section>
  );
}

function NameWindow({ what, one, school, onClose, onSaved }) {
  const { add, label, such, most } = LISTS[what];
  const say = useToast();
  const [id] = useState(() => one?.id || crypto.randomUUID());
  const { form, box, wrong, busy, close, save } = useWindow({ open: true, onClose, start: { name: one?.name || '' } });
  const send = () => save({
    found: form.name.trim() ? {} : { name: 'Type a name.' },
    send: () => get(supabase.rpc('save_store_name', { p_school_id: school.id, p_what: what, p_id: id, p_name: form.name })),
    done: async () => { await onSaved(); say('Saved.'); onClose(); },
  });
  return (
    <Dialog
      open title={one ? `Rename ${one.name}` : add} onClose={close} onSubmit={send}
      footer={<><Button type="submit" variant="primary" busy={busy}>Save</Button><Button disabled={busy} onClick={close}>Cancel</Button></>}
    >
      {wrong.save && <Notice tone="bad">{wrong.save}</Notice>}
      <Field label={label} placeholder={such} maxLength={most} {...box('name')} />
      {one && inIt(one) && <p className="ui-note">{inIt(one)}{one.vouchers ? ' to it' : ' in it'} will have the new name.</p>}
    </Dialog>
  );
}
