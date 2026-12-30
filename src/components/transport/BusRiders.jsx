import { useState } from 'react';
import { Pencil, Phone } from 'lucide-react';
import { count } from '../../lib/format';
import { byStop, classOf, clock, crewInWords, phoneOf, WAYS } from '../../lib/transport';
import { Badge, IconButton, Tabs } from '../../ui';

const WHEN = [{ id: 'morning', label: 'Morning' }, { id: 'afternoon', label: 'Afternoon' }];
const counted = { morning: ['gets on', 'get on'], afternoon: ['gets off', 'get off'] };

// One bus with its crew, and who is on it at each stop.
//   bus       get_transport_bus(). riders: null for a driver, who gets the numbers only
//   onChange  opens a learner to change them, for who may
export default function BusRiders({ bus, onChange }) {
  const [when, setWhen] = useState('morning');
  const stops = bus.riders ? byStop(bus, when) : (when === 'morning' ? bus.stops : [...bus.stops].reverse()).map((stop) => ({ ...stop, time: stop[when], many: stop[when === 'morning' ? 'on' : 'off'] }));
  return (
    <>
      <div className="tr-bus">
        <div>
          <p><strong>{bus.name}</strong> {bus.plate}</p>
          <p>{[bus.route || 'No route yet', crewInWords(bus) || 'no crew yet'].join('. ')}</p>
        </div>
        <p>{count(bus.morning, 'learner')} in the morning, {bus.afternoon} in the afternoon. {count(bus.seats, 'seat')}.</p>
      </div>
      <Tabs label="When" tabs={WHEN} value={when} onChange={setWhen}>
        {!stops.length ? <p>This bus has no stops yet, and nobody has a seat.</p> : (
          <ol className="tr-stops" aria-label={`Stops in the ${when}`}>
            {stops.map((stop) => {
              const many = stop.riders ? stop.riders.length : stop.many;
              return (
                <li key={stop.id} className={stop.id === 'none' ? 'tr-stop is-none' : 'tr-stop'}>
                  <h3>{stop.name} <span>{[clock(stop.time), stop.id === 'none' ? count(many, 'learner') : many ? `${many} ${counted[when][many === 1 ? 0 : 1]}` : 'nobody'].filter(Boolean).join(', ')}</span></h3>
                  {stop.riders?.length > 0 && (
                    <ul className="tr-riders" aria-label={stop.name}>
                      {stop.riders.map((one) => (
                        <li key={one.id}>
                          <span>
                            <strong>{one.name}</strong> {one.needs && <Badge tone="warn">{one.needs}</Badge>}
                            <span className="ui-small">{[one.adm_no, classOf(one), !one[when === 'morning' ? 'afternoon' : 'morning'] && `${when} only${when === 'morning' && one.go_by ? `, home: ${WAYS[one.go_by].toLowerCase()}` : ''}`, one.collect_by && when === 'afternoon' && `collected by ${one.collect_by}`, one.note].filter(Boolean).join(', ')}</span>
                          </span>
                          {phoneOf(one) && <a href={`tel:${phoneOf(one).replace(/\s/g, '')}`} aria-label={`Call the parent of ${one.name}, ${phoneOf(one)}`}><Phone size={15} /> {phoneOf(one)}</a>}
                          {onChange && <IconButton icon={Pencil} label={`Change ${one.name}`} onClick={() => onChange(one)} />}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </Tabs>
    </>
  );
}
