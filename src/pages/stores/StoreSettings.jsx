import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import '../../components/stores/stores.css';
import { count } from '../../lib/format';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { useStores } from '../../lib/useStores';
import { useWindow } from '../../lib/useWindow';
import { Button, Dialog, Field, IconButton, Notice, Section, Table, useAsk, useToast, Waiting } from '../../ui';

const LISTS = {
  place: { key: 'places', title: 'Stores and shelves', about: 'Where things are kept. Lists, counts and the ledger can be made for one of them.', add: 'Add a store', label: 'Name of the store or shelf', such: 'Such as Food store', most: 60, none: 'None yet. A school with one store needs none.' },
  kind: { key: 'kinds', title: 'Kinds', about: 'What sort of thing an item is. The usual kinds, such as Food, are there to choose from anyway.', add: 'Add a kind', label: 'Name of the kind', such: 'Such as Uniform', most: 40, none: 'None is used yet.' },
};

// Stores, Settings: the names of the stores and of the kinds.
export default function StoreSettings({ school }) {
  const store = useStores(school.id);
  const [open, setOpen] = useState(null); // { what, one }: one is null for a new name
  const { status, reload } = store;
  if (status !== 'ready' && !store.items.length && !store.kinds.length) return <div className="ui ui-page" data-department="stores"><Waiting label="Loading the settings" rows={5} failed={status === 'failed'} onRetry={reload}>The settings did not load.</Waiting></div>;
  return (
    <div className="ui ui-page" data-department="stores">
      <div className="st-names">
        {Object.keys(LISTS).map((what) => <Names key={what} what={what} rows={store[LISTS[what].key]} school={school} onOpen={(one) => setOpen({ what, one })} onSaved={reload} />)}
      </div>
      {open && <NameWindow key={open.one?.id || open.what} {...open} school={school} onClose={() => setOpen(null)} onSaved={reload} />}
    </div>
  );
}

function Names({ what, rows, school, onOpen, onSaved }) {
  const { title, about, add, none } = LISTS[what];
  const say = useToast();
  const ask = useAsk();
  const [problem, setProblem] = useState('');
  const remove = async (one) => {
    if (!await ask({ title: `Remove ${one.name}?`, action: 'Remove', danger: true, body: 'Nothing is in it, so nothing else changes.' })) return;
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
            { key: 'name', label: 'Name', render: (one) => <>{one.name}<span className="ui-small">{one.items ? count(one.items, 'item') : 'nothing in it'}</span></> },
            { key: 'edit', label: <span className="sr-only">Change</span>, align: 'right', render: (one) => <span className="ui-nowrap">{!one.items && <IconButton icon={Trash2} label={`Remove ${one.name}`} onClick={() => remove(one)} />}<IconButton icon={Pencil} label={`Rename ${one.name}`} onClick={() => onOpen(one)} /></span> },
          ]}
        />
      )}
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
      {one?.items > 0 && <p className="ui-note">{count(one.items, 'item')} in it will have the new name.</p>}
    </Dialog>
  );
}
