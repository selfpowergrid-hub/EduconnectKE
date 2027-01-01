import { useState } from 'react';
import { FileUp, PackageOpen, Pencil, Plus } from 'lucide-react';
import '../../components/stores/stores.css';
import Listing from '../../components/common/Listing';
import SheetButtons from '../../components/common/SheetButtons';
import ImportItems from '../../components/stores/ImportItems';
import ItemWindow from '../../components/stores/ItemWindow';
import Signs from '../../components/stores/Signs';
import { count, dayOf, money } from '../../lib/format';
import { printStock, stockSheet } from '../../lib/printStores';
import { isShort, isWanting, lastsInWords, termInWords, rateInWords } from '../../lib/requests';
import { amountInWords, inUnits, isExpiring, isGone, isUncounted, usedWords, worthInWords, worthOf } from '../../lib/stores';
import { useStores } from '../../lib/useStores';
import { useLogo } from '../../lib/useTransport';
import { useWanted } from '../../lib/useWanted';
import { PageLink } from '../../shell/Menus';
import { Button, Field, IconButton, Notice, Waiting } from '../../ui';

// Stores, Stock: every item with how much there is of it.
export default function Stock({ school, access }) {
  const mayEdit = access.can('stores.edit');
  const { items, kinds, places, term, status, reload } = useStores(school.id);
  const { logo, isReady } = useLogo(school.id);
  const [wanted, opened] = useWanted('show', 'add');
  const [window, setWindow] = useState(null); // { item } to change or add one, or { isFile }
  const [only, setOnly] = useState({ kind: '', place: '' });
  const today = dayOf();
  const uncounted = items.filter(isUncounted);
  const open = window || (mayEdit && status === 'ready' && wanted?.add ? { item: null, isFile: wanted.add === 'file' } : null);
  const close = () => { setWindow(null); if (wanted?.add) opened(); };
  const itemPage = access.find('stores-item');
  const rows = items.filter((one) => (!only.kind || one.kind === only.kind) && (!only.place || one.place === only.place));

  const filter = {
    label: 'Show', start: wanted?.show || 'used',
    options: {
      used: { name: 'All that is used', test: (one) => one.is_active, none: 'No item is used now.' },
      low: { name: 'Running low', test: isWanting, none: 'Nothing is running low.' },
      ...(term && { short: { name: `Not enough for ${termInWords(term)}`, test: (one) => isShort(one, term), none: 'As far as the app knows, everything lasts until the end of the term.' } }),
      gone: { name: 'Nothing left', test: isGone, none: 'There is something left of everything.' },
      expiring: { name: 'Expires soon', test: (one) => isExpiring(one, today), none: 'Nothing expires in the next 30 days.' },
      uncounted: { name: 'Not counted yet', test: isUncounted, none: 'Every item is counted.' },
      unpriced: { name: 'Price not known', test: (one) => one.is_active && one.quantity > 0 && one.value === null, none: 'The price of everything is known.' },
      stopped: { name: 'No longer used', test: (one) => !one.is_active, none: 'Every item is still used.' },
    },
  };
  const pick = (key, label, all) => {
    const names = usedWords(items, key);
    return names.length > 1 && <Field as="select" label={label} value={only[key]} onChange={(event) => setOnly((was) => ({ ...was, [key]: event.target.value }))}><option value="">{all}</option>{names.map((one) => <option key={one} value={one}>{one}</option>)}</Field>;
  };
  const sheet = (found) => () => ({ ...stockSheet(found), onPrint: () => printStock({ school, logo, items: found, day: today, about: `${count(found.length, 'item')}${found.length < items.filter((one) => one.is_active).length ? ', a part of the list' : ''}.` }) });
  return (
    <div className="ui ui-page" data-department="stores">
      {uncounted.length > 0 && mayEdit && <Notice action={<PageLink page={access.find('stores-first-count')} className="ui-button ui-button-secondary ui-button-small">Count them</PageLink>}>{count(uncounted.length, 'item is', 'items are')} not counted yet.</Notice>}
      <Listing
        key={wanted?.show || 'all'} title="Items" rows={rows} textOf={(one) => `${one.name} ${one.kind} ${one.place || ''} ${one.note || ''}`} placeholder="Name, kind or place" filter={filter} isMany
        instead={status !== 'ready' && !items.length && <Waiting label="Loading the items" rows={8} failed={status === 'failed'} onRetry={reload}>The items did not load.</Waiting>}
        describe={(found) => `${count(found.length, 'item')}. ${worthInWords(worthOf(found))}.`}
        actions={(found) => (
          <>
            {mayEdit && <Button icon={Plus} variant="primary" disabled={status !== 'ready'} onClick={() => setWindow({ item: null })}>Add an item</Button>}
            {mayEdit && <Button icon={FileUp} disabled={status !== 'ready'} onClick={() => setWindow({ isFile: true })}>From Excel</Button>}
            <SheetButtons school={school} disabled={status !== 'ready' || !isReady || !found.length} sheet={sheet(found)} />
          </>
        )}
        empty={{ icon: PackageOpen, title: 'Nothing is in the store list yet', text: mayEdit ? 'Add the first item, or bring in a list from Excel.' : 'The storekeeper has not added any items yet.' }}
        columns={[
          { key: 'name', label: 'Item', render: (one) => <><PageLink page={itemPage} open={{ item: one.id }} className="ui-link">{one.name}</PageLink><span className="ui-small">{[one.kind, one.place].filter(Boolean).join(', ')}</span></> },
          { key: 'quantity', label: 'In store', render: (one) => (one.is_counted ? <>{amountInWords(one, one.quantity)}{one.pack && one.quantity >= one.pack_size && <span className="ui-small">{inUnits(one.quantity, one.unit)}</span>}<span className="ui-phone-only"><Signs item={one} /></span></> : <Signs item={one} />) },
          { key: 'signs', label: 'How it is', isWide: true, render: (one) => one.is_counted && <Signs item={one} /> },
          { key: 'lasts', label: 'Lasts until', isWide: true, render: (one) => <>{(one.quantity > 0 && lastsInWords(one)) || '–'}{rateInWords(one) && <span className="ui-small">{rateInWords(one)}</span>}</> },
          { key: 'low', label: 'Order at', isWide: true, render: (one) => (one.low_at === null ? '–' : amountInWords(one, one.low_at)) },
          { key: 'value', label: 'Worth (KES)', align: 'right', isWide: true, render: (one) => (one.is_counted && one.value !== null ? money(one.value) : '–') },
          ...(mayEdit ? [{ key: 'edit', label: <span className="sr-only">Change</span>, align: 'right', render: (one) => one.is_active && <IconButton icon={Pencil} label={`Change ${one.name}`} onClick={() => setWindow({ item: one })} /> }] : []),
        ]}
      >
        {pick('kind', 'Kind', 'Every kind')}
        {pick('place', 'Kept in', 'Every place')}
      </Listing>
      {open && !open.isFile && <ItemWindow key={open.item?.id || 'new'} item={open.item} store={{ items, kinds, places }} {...{ school, access }} onClose={close} onSaved={reload} />}
      {open?.isFile && <ImportItems store={{ items, kinds, places }} school={school} onClose={close} onSaved={reload} />}
    </div>
  );
}
