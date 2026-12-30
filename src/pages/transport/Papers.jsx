import { useState } from 'react';
import { IdCard } from 'lucide-react';
import '../../components/transport/transport.css';
import SheetButtons from '../../components/common/SheetButtons';
import CostWindow from '../../components/transport/CostWindow';
import RenewWindow from '../../components/transport/RenewWindow';
import { count, dayAfter, dayOf, longDate } from '../../lib/format';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { PAPERS } from '../../lib/transport';
import { useLoad } from '../../lib/useLoad';
import { useTransport } from '../../lib/useTransport';
import { PAPER_STATES, papersOf } from '../../lib/vehicles';
import { Badge, Button, EmptyState, Section, Table, Waiting } from '../../ui';

// Transport, Papers: insurance and inspection of every bus, licence and PSV badge of every driver, with
// what runs out first at the top.
export default function Papers({ school, access }) {
  const today = dayOf();
  const { setup, status, reload } = useTransport(school.id);
  const [open, setOpen] = useState(null); // a row of papersOf()
  // A new insurance or inspection is a cost of the bus too, so it goes through the same window.
  const [costs, setCosts] = useState(null);
  const load = useLoad(open?.bus_id ? school.id : null, () => get(supabase.rpc('get_transport_costs', { p_school_id: school.id, p_from: today, p_to: today })), setCosts);
  const rows = papersOf(setup, today, dayAfter(today, 30));
  const wrong = rows.filter((one) => one.state === 'out').length;
  const soon = rows.filter((one) => one.state === 'soon').length;
  const mayRenew = (one) => access.can(one.bus_id ? 'transport.edit' : 'transport.setup');
  const sheet = () => ({ title: `Papers of the buses and their crews, ${longDate(today)}`, name: 'Papers of the buses', headings: ['Paper', 'Of', 'Bus or number plate', 'Number', 'Good until', ''], rows: rows.map((one) => [PAPERS[one.kind], one.whose, one.about, one.number, one.until ? longDate(one.until) : '', PAPER_STATES[one.state].label]) });
  return (
    <div className="ui ui-page" data-department="transport">
      {status !== 'ready' && !rows.length ? <Waiting label="Loading the papers" rows={6} failed={status === 'failed'} onRetry={reload}>The papers did not load.</Waiting> : !rows.length ? (
        <EmptyState icon={IdCard} title="No buses yet">The insurance and the inspection of each bus show here, and the licence and PSV badge of its driver.</EmptyState>
      ) : (
        <Section
          title="Papers" actions={<SheetButtons {...{ school, sheet }} />}
          description={wrong || soon ? `${[wrong > 0 && `${count(wrong, 'paper has', 'papers have')} run out`, soon > 0 && `${wrong > 0 ? soon : count(soon, 'paper')} ${soon === 1 ? 'runs' : 'run'} out within 30 days`].filter(Boolean).join(', ')}.` : 'You are told 30 days before one runs out.'}
        >
          <Table
            label="Papers" rows={rows}
            columns={[
              { key: 'kind', label: 'Paper', render: (one) => <>{PAPERS[one.kind]} of {one.whose}<span className="ui-small">{one.about}</span></> },
              { key: 'number', label: 'Number', isWide: true },
              { key: 'until', label: 'Good until', render: (one) => (one.until ? <span className="ui-nowrap">{longDate(one.until)}</span> : <span className="ui-small">Not known</span>) },
              { key: 'state', label: '', isWide: true, render: (one) => <Badge tone={PAPER_STATES[one.state].tone}>{PAPER_STATES[one.state].label}</Badge> },
              { key: 'renew', label: <span className="sr-only">Renew</span>, align: 'right', render: (one) => mayRenew(one) && <Button small aria-label={`Renew the ${PAPERS[one.kind].replace('Driving', 'driving').replace(/^I/, 'i')} of ${one.whose}`} onClick={() => setOpen(one)}>Renew</Button> },
            ]}
          />
        </Section>
      )}
      {open?.staff_id && <RenewWindow paper={open} school={school} onClose={() => setOpen(null)} onSaved={reload} />}
      {open?.bus_id && costs && <CostWindow isFuel={false} one={null} start={{ bus_id: open.bus_id, kind: open.kind, title: `New ${open.kind} of ${open.whose}` }} buses={costs.buses} canLink={costs.can_link} seesAll={access.can('finance.see')} school={school} onClose={() => setOpen(null)} onSaved={reload} />}
      {open?.bus_id && !costs && load.status === 'failed' && <Waiting failed onRetry={load.reload}>The window did not open.</Waiting>}
    </div>
  );
}
