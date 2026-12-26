import { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Receipt } from 'lucide-react';
import { activeOf, scopeOf, SCOPES } from '../../lib/feeSheets';
import { get, saveProblem } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { Button, EmptyState, IconButton, Notice, Section, Table, useToast } from '../../ui';
import VoteheadWindow from './VoteheadWindow';

// Finance, Fee structure: the voteheads, in the order in which a payment clears them.
export default function Voteheads({ school, voteheads, change, mayEdit, onReload }) {
  const say = useToast();
  const [window, setWindow] = useState({ turn: 0 }); // votehead: the one that is changed, or none for a new one
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const active = activeOf(voteheads);
  const old = voteheads.filter((one) => one.is_active === false);
  const show = (votehead) => { setProblem(''); setWindow((was) => ({ turn: was.turn + 1, votehead, isOpen: true })); };

  // The place in the list is also the place in which a payment clears it.
  const move = async (from, by) => {
    const next = [...active];
    [next[from], next[from + by]] = [next[from + by], next[from]];
    const placed = next.map((one, i) => ({ ...one, display_order: i, priority: i }));
    const moved = placed.filter((one) => { const was = voteheads.find((other) => other.id === one.id); return was.display_order !== one.display_order || was.priority !== one.priority; });
    setBusy(true);
    setProblem('');
    change('voteheads', (was) => was.map((one) => placed.find((other) => other.id === one.id) || one));
    try {
      await Promise.all(moved.map(({ id, display_order, priority }) => get(supabase.from('voteheads').update({ display_order, priority }).eq('id', id))));
    } catch (error) {
      setProblem(saveProblem(error));
      await onReload(); // some of them may have moved
    }
    setBusy(false);
  };

  const chargeAgain = async (votehead) => {
    setBusy(true);
    setProblem('');
    try {
      const values = { is_active: true, display_order: active.length, priority: active.length };
      await get(supabase.from('voteheads').update(values).eq('id', votehead.id));
      change('voteheads', (was) => was.map((one) => (one.id === votehead.id ? { ...one, ...values } : one)));
      say(`${votehead.description} is charged again, where a class has an amount for it.`);
    } catch (error) {
      setProblem(saveProblem(error));
    }
    setBusy(false);
  };

  const name = (one) => <>{mayEdit ? <button type="button" className="ui-link" onClick={() => show(one)}>{one.description}</button> : one.description}<span className="ui-small">{one.code}<span className="ui-phone-only">, {SCOPES[scopeOf(one)].toLowerCase()}</span></span></>;
  return (
    <>
      {problem && <Notice tone="bad">{problem}</Notice>}
      <Section
        title="What you charge for" description={active.length > 1 ? 'A payment that does not cover everything clears the first one first. Finance settings can also share it out over all of them.' : undefined}
        actions={mayEdit && <Button icon={Plus} variant={active.length ? 'secondary' : 'primary'} onClick={() => show(null)}>Add a votehead</Button>}
      >
        {!active.length ? <EmptyState icon={Receipt} title="There are no voteheads yet">Add what you charge for, such as tuition, lunch and boarding.</EmptyState> : (
          <Table label="Voteheads" rows={active} columns={[
            { key: 'description', label: 'Votehead', render: name },
            { key: 'scope', label: 'Charged to', isWide: true, render: (one) => SCOPES[scopeOf(one)] },
            ...(mayEdit ? [{
              key: 'move', label: <span className="sr-only">Its place</span>, align: 'right',
              render: (one) => {
                const at = active.indexOf(one);
                return <span className="fi-moves"><IconButton icon={ArrowUp} label={`${one.description}: earlier`} disabled={busy || at === 0} onClick={() => move(at, -1)} /><IconButton icon={ArrowDown} label={`${one.description}: later`} disabled={busy || at === active.length - 1} onClick={() => move(at, 1)} /></span>;
              },
            }] : []),
          ]} />
        )}
      </Section>
      {old.length > 0 && (
        <Section title="No longer charged" description="They stay on old invoices and receipts.">
          <Table label="No longer charged" rows={old} columns={[
            { key: 'description', label: 'Votehead', render: (one) => <>{one.description}<span className="ui-small">{one.code}</span></> },
            ...(mayEdit ? [{ key: 'again', label: <span className="sr-only">Use it again</span>, align: 'right', render: (one) => <Button small disabled={busy} aria-label={`Charge ${one.description} again`} onClick={() => chargeAgain(one)}>Charge again</Button> }] : []),
          ]} />
        </Section>
      )}
      {window.turn > 0 && <VoteheadWindow key={window.turn} open={!!window.isOpen} school={school} votehead={window.votehead} place={active.length} change={change} onClose={() => setWindow((was) => ({ ...was, isOpen: false }))} />}
    </>
  );
}
