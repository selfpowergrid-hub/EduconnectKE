import { useState } from 'react';
import { BusFront, CalendarX, Pencil, Plus } from 'lucide-react';
import '../../components/transport/transport.css';
import Listing from '../../components/common/Listing';
import SheetButtons from '../../components/common/SheetButtons';
import BookingWindow from '../../components/transport/BookingWindow';
import ReasonWindow from '../../components/transport/ReasonWindow';
import { count, dayAfter, dayOf, longDate, money } from '../../lib/format';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { clock } from '../../lib/transport';
import { useLoad } from '../../lib/useLoad';
import { useWanted } from '../../lib/useWanted';
import { BOOKING_STATES, bookingTime, matchTrouble, travelInWords } from '../../lib/vehicles';
import { Badge, Button, Field, IconButton, Section, Table, Waiting } from '../../ui';

const TIMES = { coming: 'Coming', month: 'The last month', year: 'The last year' };
const daysOf = (time, today) => ({ coming: [today, dayAfter(today, 120)], month: [dayAfter(today, -30), dayAfter(today, -1)], year: [dayAfter(today, -365), dayAfter(today, -1)] }[time]);

// Transport, Bookings: a bus for a match or an outing. Who asks for one, matches without one, and what is booked.
export default function Bookings({ school, access }) {
  const today = dayOf();
  const mayEdit = access.can('transport.edit');
  const [time, setTime] = useState('coming');
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(null); // { booking, match } or { stop: booking }
  const [wanted, opened] = useWanted('booking');
  const [from, to] = daysOf(time, today);
  const load = useLoad(`${school.id} ${from} ${to}`, async () => ({ time, ...await get(supabase.rpc('get_transport_bookings', { p_school_id: school.id, p_from: from, p_to: to })) }), setData);
  const isThere = data?.time === time;
  if (wanted && isThere) {
    opened();
    const one = data.bookings.find((x) => x.id === wanted.booking);
    if (one && mayEdit && ['asked', 'booked'].includes(one.state)) setOpen({ booking: one });
  }
  const asked = (data?.bookings || []).filter((one) => one.state === 'asked');
  const matches = (time === 'coming' && data?.matches) || [];
  const rows = isThere ? data.bookings.filter((one) => one.state !== 'asked' && (time === 'coming' || one.ends < `${today}T`)) : [];
  if (time !== 'coming') rows.reverse();
  const isOver = (one) => one.ends < `${today}T`;
  const buttons = (one) => mayEdit && ['asked', 'booked'].includes(one.state) && !isOver(one) && (
    <span className="tr-pair"><IconButton icon={Pencil} label={`Change ${one.what}`} onClick={() => setOpen({ booking: one })} /><IconButton icon={CalendarX} label={`Call off ${one.what}`} onClick={() => setOpen({ stop: one })} /></span>
  );
  const about = (one) => <>{one.what}<span className="ui-small">{[one.place, travelInWords(one)].filter(Boolean).join(', ')}</span>{matchTrouble(one) && <Badge tone="warn">{matchTrouble(one)}</Badge>}</>;
  const sheet = () => ({
    title: `Buses for matches and outings, ${longDate(from)} to ${longDate(to)}`, name: 'Bus bookings', write: money, headings: ['What for', 'Place', 'When', 'Bus', 'Driver', 'How many', 'Who goes along', 'Note', ''],
    rows: rows.map((one) => [one.what, one.place || '', bookingTime(one), one.bus ? `${one.bus}, ${one.plate}` : '', one.driver || '', one.people || '', one.contact || '', one.note || '', one.state === 'booked' ? '' : BOOKING_STATES[one.state].label]),
  });
  return (
    <div className="ui ui-page" data-department="transport">
      <div className="ui-filters">
        <Field as="select" label="Time" value={time} onChange={(event) => setTime(event.target.value)}>
          {Object.entries(TIMES).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </Field>
        {mayEdit && <Button icon={Plus} variant="primary" onClick={() => setOpen({ booking: null })}>Book a bus</Button>}
      </div>
      {!isThere ? <Waiting label="Loading the bookings" rows={6} failed={load.status === 'failed'} onRetry={load.reload}>The bookings did not load.</Waiting> : (
        <>
          {asked.length > 0 && (
            <Section title="Waiting for a bus" description="Coaches asked for these. They see your answer on the page of the match.">
              <Table
                label="Waiting for a bus" rows={asked}
                columns={[
                  { key: 'what', label: 'What for', render: about },
                  { key: 'when', label: 'When', render: bookingTime },
                  ...(mayEdit ? [{ key: 'answer', label: <span className="sr-only">Answer</span>, align: 'right', render: (one) => <span className="tr-pair"><Button small variant="primary" aria-label={`Give a bus for ${one.what}`} onClick={() => setOpen({ booking: one })}>Give a bus</Button><Button small aria-label={`No bus for ${one.what}`} onClick={() => setOpen({ stop: one })}>No bus</Button></span> }] : []),
                ]}
              />
            </Section>
          )}
          {matches.length > 0 && (
            <Section title="Away matches without a bus" description="From Sports. Nobody has asked for a bus or booked one.">
              <Table
                label="Away matches without a bus" rows={matches} most={5}
                columns={[
                  { key: 'what', label: 'Match', render: (one) => <>{one.what}<span className="ui-small">{[one.place, one.picked > 0 && `${count(one.picked, 'athlete')} picked`].filter(Boolean).join(', ')}</span></> },
                  { key: 'day', label: 'When', render: (one) => `${longDate(one.day)}${one.starts ? `, ${clock(one.starts)}` : ''}` },
                  ...(mayEdit ? [{ key: 'book', label: <span className="sr-only">Book</span>, align: 'right', render: (one) => <Button small aria-label={`Book a bus for ${one.what}`} onClick={() => setOpen({ booking: null, match: one })}>Book a bus</Button> }] : []),
                ]}
              />
            </Section>
          )}
          <Listing
            title={time === 'coming' ? 'Booked' : 'What the buses did'} rows={rows} placeholder="What for, place, bus or driver" textOf={(one) => [one.what, one.place, one.bus, one.driver, one.contact, one.note].join(' ')}
            actions={<SheetButtons {...{ school, sheet }} disabled={!rows.length} />}
            empty={{ icon: BusFront, title: time === 'coming' ? 'No bus is booked' : 'Nothing in that time', text: time === 'coming' ? 'Book a bus for a match, an outing or a meeting. The app never gives one bus to two trips, and says when a school run falls in the same time.' : 'Choose another time.' }}
            columns={[
              { key: 'what', label: 'What for', render: about },
              { key: 'when', label: 'When', render: bookingTime },
              { key: 'bus', label: 'Bus', render: (one) => (one.state === 'booked' ? <>{one.bus}<span className="ui-small">{one.driver || (isOver(one) ? '' : <span className="ui-warn">No driver yet</span>)}</span></> : <><Badge tone={BOOKING_STATES[one.state].tone}>{BOOKING_STATES[one.state].label}</Badge>{one.reason && <span className="ui-small">{one.reason}</span>}</>) },
              ...(mayEdit && time === 'coming' ? [{ key: 'edit', label: <span className="sr-only">Change</span>, align: 'right', render: buttons }] : []),
            ]}
          />
        </>
      )}
      {open && !open.stop && <BookingWindow {...open} school={school} onClose={() => setOpen(null)} onSaved={load.reload} />}
      {open?.stop && <ReasonWindow booking={open.stop} school={school} onClose={() => setOpen(null)} onSaved={load.reload} />}
    </div>
  );
}
