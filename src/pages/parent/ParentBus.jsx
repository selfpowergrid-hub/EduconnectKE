import { useCallback, useEffect, useRef, useState } from 'react';
import { CalendarX, MapPin, Phone, Undo2 } from 'lucide-react';
import '../../components/sports/sports.css';
import '../../components/transport/transport.css';
import BusMap from '../../components/transport/BusMap';
import { isPlaced } from '../../lib/busMap';
import { awayInWords, byDay, dayInWords, halfNow, halfToShow, isMoving, mayTakeBack, pastInWords } from '../../lib/parentBus';
import { HALVES, mapOf, timeOf } from '../../lib/transport';
import { wordsOf } from '../../signin/requests';
import { Badge, Button, Field, IconButton, Notice, Section, Table, useAsk, useToast } from '../../ui';
import ParentAway from './ParentAway';

const OFTEN = 10_000; // while a bus is under way: as often as its phone says where it is
const SELDOM = 60_000;
const callTo = (phone) => `tel:${phone.split(/[,;/]/)[0].replace(/[^\d+]/g, '')}`;

// The school bus of a child: where it is while they wait for it or are on it, when they got on and
// off, the days on which they do not take it, and what the school writes about it.
//   bus     from transport_for_parent(). It knows nothing about other children, their stops or the route
//   ask     (action, more) => asks the server again, or says something to it
//   onOpen  (code, keep) => tries the bus code
export default function ParentBus({ bus, ask, ...rest }) {
  return bus.locked ? <Locked locked={bus.locked} {...rest} /> : <Page {...{ bus, ask }} {...rest} />;
}

function Locked({ locked, name, school, onOpen }) {
  const [code, setCode] = useState('');
  const [keep, setKeep] = useState(true);
  const [wrong, setWrong] = useState(locked === 'wrong' ? 'This is not the bus code, or the school made a new one.' : '');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const isShut = locked === 'too_many';
  const open = async (event) => {
    event.preventDefault();
    const digits = code.replace(/\D/g, '');
    if (digits.length !== 6) { setWrong('The bus code has six digits.'); return; }
    setBusy(true);
    setProblem('');
    try {
      const now = await onOpen(digits, keep);
      if (now?.locked === 'wrong') setWrong('This is not the bus code. Look at the paper from the school again.');
    } catch (error) { setProblem(wordsOf(error)); }
    setBusy(false);
  };
  return (
    <Section title="School bus" description={`Type the bus code of ${name}. The school gives it to you on paper.`}>
      {isShut && <Notice tone="warn">Too many wrong codes. Wait an hour, or ask the school for a new one.</Notice>}
      <form className="pp-code" onSubmit={open} noValidate>
        <Field label="Bus code" inputMode="numeric" autoComplete="off" maxLength={9} value={code} error={wrong} onChange={(event) => { setCode(event.target.value); setWrong(''); }} />
        <label className="pp-keep"><input type="checkbox" checked={keep} onChange={(event) => setKeep(event.target.checked)} />Remember it on this device</label>
        {problem && <Notice tone="bad">{problem}</Notice>}
        <Button type="submit" variant="primary" busy={busy} disabled={isShut}>See the bus</Button>
      </form>
      <p className="ui-note">Other people may know your phone number and the admission number. The code keeps them from seeing where {name} is. No paper? Ask {school.name}.</p>
    </Section>
  );
}

function Page({ bus, ask, name, school }) {
  const say = useToast();
  const confirm = useAsk();
  const [isOld, setIsOld] = useState(''); // why the last question brought nothing
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(null);
  const running = useRef(false);
  const half = halfToShow(bus);
  const now = halfNow(bus, half, name);
  const live = isPlaced(bus.live) && bus.live.half === half ? bus.live : null;
  const every = isMoving(bus) ? OFTEN : SELDOM;

  const look = useCallback(async () => {
    if (running.current || document.hidden) return;
    running.current = true;
    try { await ask(); setIsOld(''); } catch (error) { setIsOld(wordsOf(error)); }
    running.current = false;
  }, [ask]);
  useEffect(() => {
    const first = setTimeout(look);
    const timer = setInterval(look, every);
    document.addEventListener('visibilitychange', look);
    window.addEventListener('online', look);
    return () => { clearTimeout(first); clearInterval(timer); document.removeEventListener('visibilitychange', look); window.removeEventListener('online', look); };
  }, [look, every]);

  const takeBack = async (one) => {
    if (!await confirm({ title: `Does ${name} take the bus after all?`, action: 'Yes', body: `The crew then waits again on ${dayInWords(one.day)}.` })) return;
    setBusy(one.id);
    try { await ask('bus-back', { id: one.id }); say(`${name} is expected again.`); } catch (error) { say(wordsOf(error), 'bad'); }
    setBusy(null);
  };

  const stop = bus[half];
  const isGoingToSchool = half === 'morning' && bus.today.find((one) => one.half === half)?.child === 'onBoard';
  const past = byDay(bus.past);
  const phones = [bus.assistant?.phone && { label: 'Call the bus assistant', name: bus.assistant.name, phone: bus.assistant.phone }, school.phone && { label: 'Call the school', phone: school.phone }].filter(Boolean);
  return (
    <>
      {isOld && <Notice tone="warn" action={<Button small onClick={look}>Try again</Button>}>{isOld} What you see is from {timeOf(bus.now)}.</Notice>}
      {bus.notices.map((one) => <Notice key={one.id}><strong>From the school: </strong>{one.words}<span className="ui-small"> {dayInWords(one.at.slice(0, 10))}, {timeOf(one.at)}</span></Notice>)}
      <section className={`pp-now ui-tone-${now.tone}`} aria-label="Now">
        <div aria-live="polite">
          <h2>{now.title}</h2>
          {now.note && <p>{now.note}</p>}
        </div>
        {(now.isUrgent || live) && phones.length > 0 && (
          <div className="ui-actions">
            {(now.isUrgent ? [...phones].reverse() : phones.slice(0, 1)).map((one, i) => <a key={one.label} className={`ui-button ${now.isUrgent && !i ? 'ui-button-primary' : 'ui-button-secondary'}`} href={callTo(one.phone)}><Phone size={18} />{one.label}{one.name && <span className="sr-only">, {one.name}</span>}</a>)}
          </div>
        )}
      </section>
      {live && (
        <div className="pp-map">
          <BusMap
            label={`Map with ${bus.bus}, ${stop?.stop ? `${stop.stop} and ` : ''}the school`} school={bus.school} hasLines={false} glide={OFTEN}
            routes={isPlaced(stop) && !isGoingToSchool ? [{ id: 'own', stops: [{ ...stop, id: 'own', name: stop.stop }] }] : []} focus={{ bus: 'bus', route: 'own' }}
            buses={[{ id: 'bus', name: bus.today.find((one) => one.half === half).bus, latitude: live.latitude, longitude: live.longitude, heading: live.heading, tone: now.tone, words: now.title, isOn: true }]}
          />
          <p className="ui-note"><span>Seen at {timeOf(live.at)}. It looks again by itself.</span> <a className="ui-link" href={mapOf(live)} target="_blank" rel="noreferrer"><MapPin size={14} /> In Google Maps</a></p>
        </div>
      )}
      <Section title="Today" description={[bus.bus, bus.plate, bus.assistant && `${bus.assistant.name} looks after the children`].filter(Boolean).join(', ')}>
        <ul className="sp-rows" aria-label="Today">
          {Object.entries(HALVES).map(([key, label]) => {
            const { tone, title, note } = halfNow(bus, key, name);
            return <li key={key}><span><strong>{label}</strong><span className="ui-small">{title}{note && key !== half && `. ${note}`}</span></span>{tone !== 'neutral' && <Badge tone={tone}>{{ good: 'Done', info: 'Under way', warn: 'Look at it', bad: 'Look at it' }[tone]}</Badge>}</li>;
          })}
        </ul>
      </Section>
      <Section title="Not taking the bus" description={`Say it here, and the crew does not wait for ${name}.`} actions={<Button icon={CalendarX} onClick={() => setAdding(true)}>{name} is not coming</Button>}>
        {!bus.away.length ? <p>{name} is expected on every school day.</p> : (
          <ul className="sp-rows" aria-label="Days without the bus">
            {bus.away.map((one) => (
              <li key={one.id}>
                <span><strong>{dayInWords(one.day)}</strong><span className="ui-small">{[awayInWords(one), one.reason, !one.is_own && 'written down by the school'].filter(Boolean).join(', ')}</span></span>
                {mayTakeBack(bus, one) && <IconButton icon={Undo2} label={`${name} takes the bus after all on ${dayInWords(one.day)}`} disabled={busy === one.id} onClick={() => takeBack(one)} />}
              </li>
            ))}
          </ul>
        )}
      </Section>
      {past.length > 0 && (
        <Section title="The last two weeks">
          <Table
            label="The last two weeks" rows={past} rowKey={(one) => one.day} most={5}
            columns={[
              { key: 'day', label: 'Day', render: (one) => dayInWords(one.day) },
              ...Object.entries(HALVES).map(([key, label]) => ({ key, label, render: (one) => (one[key] ? pastInWords(one[key]) : 'No trip') })),
            ]}
          />
        </Section>
      )}
      <p className="ui-note">You see where the bus is only while {name} waits for it or is on it. The school keeps when and where {name} got on and off, and where the bus was on each trip for 90 days.</p>
      {adding && <ParentAway {...{ bus, name, ask }} onClose={() => setAdding(false)} />}
    </>
  );
}
