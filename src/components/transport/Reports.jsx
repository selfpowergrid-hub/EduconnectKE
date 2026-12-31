import { useState } from 'react';
import { count, kes, longDate, money, percent } from '../../lib/format';
import { byClass } from '../../lib/schoolLevels';
import { get } from '../../lib/saving';
import { supabase } from '../../lib/supabase';
import { classOf, HALVES, lateInWords, timeOf, WAYS } from '../../lib/transport';
import { useLoad } from '../../lib/useLoad';
import { kmInWords, perLitre, withStore } from '../../lib/vehicles';
import { PageLink } from '../../shell/Menus';
import { Badge, Field, Notice, Waiting } from '../../ui';
import Report from '../reports/Report';

// The reports of Transport. Each asks the database for its own figures.
//   period  { from, to }

const during = ({ from, to }) => (from === to ? longDate(from) : `${longDate(from)} to ${longDate(to)}`);
const dash = (n) => (n ? money(n) : '–');
const none = (title, text = 'Choose another time.') => ({ title, text });
const add = (rows, key) => rows.reduce((all, one) => all + (Number(one[key]) || 0), 0);

// Asks for the figures, and gives the reason in place of the report while they are not there.
function useFigures(key, ask) {
  const [data, setData] = useState(null);
  const load = useLoad(key, ask, setData);
  return { data, waiting: load.status !== 'ready' && <Waiting label="Loading the report" rows={8} failed={load.status === 'failed'} onRetry={load.reload}>The report did not load.</Waiting> };
}
const ask = (school, kind, { from, to }) => () => get(supabase.rpc('get_transport_report', { p_school_id: school.id, p_kind: kind, p_from: from, p_to: to }));

/* ---- How they come and go, class by class ---- */

export function WaysByClass({ school, access }) {
  const [when, setWhen] = useState('come_by');
  const { data, waiting } = useFigures(school.id, () => get(supabase.rpc('get_transport_ways', { p_school_id: school.id })));
  if (waiting) return waiting;
  const classes = new Map();
  data.forEach((one) => {
    const name = classOf(one) || 'No class';
    if (!classes.has(name)) classes.set(name, { id: name, name, level_id: one.level_id, stream: one.stream, all: 0, unknown: 0 });
    const row = classes.get(name);
    row.all += 1;
    if (one[when]) row[one[when]] = (row[one[when]] || 0) + 1; else row.unknown += 1;
  });
  const rows = [...classes.values()].sort(byClass);
  const ways = Object.keys(WAYS).filter((way) => rows.some((row) => row[way]));
  const keys = [...ways, 'unknown'];
  const total = { id: 'all', name: 'All classes', all: data.length, ...Object.fromEntries(keys.map((key) => [key, add(rows, key)])) };
  const title = when === 'come_by' ? 'How day scholars come to school' : 'How day scholars go home';
  const line = (row) => [row.name, row.all, ...keys.map((key) => row[key] || 0)];
  return (
    <>
      <div className="ui-filters">
        <Field as="select" label="When" value={when} onChange={(event) => setWhen(event.target.value)}><option value="come_by">In the morning, to school</option><option value="go_by">In the afternoon, home</option></Field>
      </div>
      <Report
        key={when} school={school}
        report={{
          title, about: `${count(data.length, 'day scholar')}, as it is now.`, rows, total,
          columns: [
            { key: 'name', label: 'Class', render: (row) => <span className="ui-nowrap">{row.name}</span> },
            { key: 'all', label: 'Day scholars', align: 'right', render: (row) => <strong>{row.all}</strong> },
            ...ways.map((way) => ({ key: way, label: WAYS[way], align: 'right', isWide: way !== 'bus', render: (row) => dash(row[way]) })),
            { key: 'unknown', label: 'Not known', align: 'right', render: (row) => (row.unknown ? <PageLink page={access.find('transport-ways')} open={{ show: 'unknown' }} className="ui-link">{row.unknown}</PageLink> : '–') },
          ],
          paper: title, file: title, headings: ['Class', 'Day scholars', ...ways.map((way) => WAYS[way]), 'Not known'], line, foot: [line(total)],
          none: none('There are no day scholars', 'Every learner on the register is a boarder.'),
        }}
      />
    </>
  );
}

/* ---- Who rode ---- */

export function Riders({ school, period }) {
  const { data: rows, waiting } = useFigures(school.id, ask(school, 'riders', period));
  if (waiting) return waiting;
  return (
    <Report
      school={school}
      report={{
        title: `Who rode the bus, ${during(period)}`, about: `${count(rows.length, 'learner')}. A morning and an afternoon are two trips.`, rows,
        columns: [
          { key: 'name', label: 'Learner', render: (row) => <>{row.name}<span className="ui-small">{[row.adm_no, classOf(row)].filter(Boolean).join(', ')}</span></> },
          { key: 'bus', label: 'Bus', isWide: true },
          { key: 'trips', label: 'Trips', align: 'right', isWide: true },
          { key: 'rode', label: 'Rode', align: 'right', render: (row) => <><strong>{row.rode}</strong><span className="ui-small">{percent(row.rode, row.trips)}</span></> },
          { key: 'absent', label: 'Absent', align: 'right', render: (row) => dash(row.absent) },
          { key: 'unmarked', label: 'Not marked', align: 'right', isWide: true, render: (row) => dash(row.unmarked) },
        ],
        paper: `Who rode the school bus, ${during(period)}`, file: 'Who rode the bus', headings: ['Adm. no.', 'Name', 'Class', 'Bus', 'Trips', 'Rode', 'Absent', 'Not marked'],
        line: (row) => [row.adm_no, row.name, classOf(row), row.bus, row.trips, row.rode, row.absent, row.unmarked],
        none: none('Nobody rode in that time', 'It counts the trips that the crews made with the bus app.'),
      }}
    />
  );
}

/* ---- How late ---- */

export function Punctual({ school, period }) {
  const { data, waiting } = useFigures(school.id, ask(school, 'late', period));
  if (waiting) return waiting;
  const rows = data.buses;
  return (
    <Report
      school={school}
      report={{
        title: `Buses on time, ${during(period)}`, about: 'Late means 10 minutes or more behind the times of its stops, or of school.', rows,
        columns: [
          { key: 'bus', label: 'Bus', render: (row) => <>{row.bus}<span className="ui-small">{HALVES[row.half]}</span></> },
          { key: 'trips', label: 'Trips', align: 'right' },
          { key: 'late', label: 'Late', align: 'right', render: (row) => (row.timed ? <><strong>{row.late}</strong><span className="ui-small">{percent(row.late, row.timed)}</span></> : '–') },
          { key: 'minutes', label: 'Minutes behind, on average', align: 'right', isWide: true, render: (row) => (row.timed ? row.minutes : '–') },
          { key: 'most', label: 'Most', align: 'right', render: (row) => (row.timed ? `${row.most} min` : '–') },
        ],
        paper: `Buses on time, ${during(period)}`, file: 'Buses on time', headings: ['Bus', 'Morning or afternoon', 'Trips', 'With known times', '10 minutes late or more', 'Minutes behind, on average', 'Most minutes behind'],
        line: (row) => [row.bus, HALVES[row.half], row.trips, row.timed, row.late, row.minutes ?? '', row.most ?? ''], none: none('No trips in that time'),
      }}
    />
  );
}

export function LateTrips({ school, period, access }) {
  const { data, waiting } = useFigures(school.id, ask(school, 'late', period));
  if (waiting) return waiting;
  const rows = data.trips;
  return (
    <Report
      school={school}
      report={{
        title: `Late trips, ${during(period)}`, about: `${count(rows.length, 'trip')} of ${add(data.buses, 'trips')} ran 10 minutes late or more.`, rows,
        columns: [
          { key: 'day', label: 'Trip', render: (row) => <><PageLink page={access.find('transport-trips')} open={{ trip: row.id }} className="ui-link">{longDate(row.day)}, {HALVES[row.half].toLowerCase()}</PageLink><span className="ui-small">{[row.bus, row.route].filter(Boolean).join(', ')}</span></> },
          { key: 'time', label: 'Time', isWide: true, render: (row) => `${timeOf(row.started_at)}${row.ended_at ? ` to ${timeOf(row.ended_at)}` : ''}` },
          { key: 'late', label: 'How late', align: 'right', render: (row) => lateInWords(row.late) },
        ],
        paper: `Late trips, ${during(period)}`, file: 'Late trips', headings: ['Day', 'Morning or afternoon', 'Bus', 'Route', 'Started', 'Ended', 'Minutes late'],
        line: (row) => [longDate(row.day), HALVES[row.half], row.bus, row.route || '', timeOf(row.started_at), row.ended_at ? timeOf(row.ended_at) : '', row.late], none: none('No late trips', 'No trip in that time was 10 minutes late or more.'),
      }}
    />
  );
}

/* ---- Who did not come ---- */

const SAID = { parent: 'A parent', office: 'The office', nobody: 'Nobody' };
const partsOfDay = (row) => (row.morning && row.afternoon ? 'All day' : row.morning ? 'Morning' : 'Afternoon');
export function Absences({ school, period }) {
  const { data: all, waiting } = useFigures(school.id, ask(school, 'absences', period));
  const [only, setOnly] = useState('all');
  if (waiting) return waiting;
  const rows = only === 'all' ? all : all.filter((row) => row.said === 'nobody');
  return (
    <>
      <div className="ui-filters"><Field as="select" label="Show" value={only} onChange={(event) => setOnly(event.target.value)}><option value="all">Every absence</option><option value="nobody">Nobody had said so</option></Field></div>
      <Report
        key={only} school={school}
        report={{
          title: `Absences, ${during(period)}`, about: `${count(rows.length, 'absence')} of ${count(new Set(rows.map((row) => row.student_id)).size, 'learner')}.`, rows,
          columns: [
            { key: 'name', label: 'Learner', render: (row) => <>{row.name}<span className="ui-small">{[row.adm_no, classOf(row)].filter(Boolean).join(', ')}</span></> },
            { key: 'day', label: 'Day', render: (row) => <>{longDate(row.day)}<span className="ui-small">{partsOfDay(row)}</span></> },
            { key: 'bus', label: 'Bus', isWide: true, render: (row) => row.bus || '' },
            { key: 'said', label: 'Who said so', render: (row) => (row.said === 'nobody' ? <Badge tone="warn">Nobody</Badge> : SAID[row.said]) },
            { key: 'reason', label: 'Why', isWide: true, render: (row) => row.reason || '' },
          ],
          paper: `Absences from the school bus, ${during(period)}`, file: 'Bus absences', headings: ['Day', 'Adm. no.', 'Name', 'Class', 'Bus', 'When', 'Who said so', 'Why'],
          line: (row) => [longDate(row.day), row.adm_no, row.name, classOf(row), row.bus || '', partsOfDay(row), SAID[row.said], row.reason || ''], none: none('No absences', only === 'all' ? 'Everyone came in that time, as far as was written down.' : 'Somebody had said so each time.'),
        }}
      />
    </>
  );
}

/* ---- What it costs ---- */

// With what the buses got from the store, in a school that has Stores. Only its lines say so: it is not written
// down in Transport a second time.
const askCosts = (school, access, period) => async () => {
  const [costs, lines] = await Promise.all([ask(school, 'costs', period)(), access.uses('stores') ? get(supabase.rpc('get_transport_store', { p_school_id: school.id, p_from: period.from, p_to: period.to })) : []]);
  return withStore(costs, lines);
};

const COSTS = { fuel: 'Fuel', work: 'Service and repairs', papers: 'Insurance and inspection', other: 'Other' };
const sums = (rows, keys) => ({ id: 'sum', ...Object.fromEntries(keys.map((key) => [key, add(rows, key)])) });
const amountsOf = (kinds) => Object.entries(kinds).map(([key, label]) => ({ key, label, align: 'right', isWide: true, render: (row) => dash(row[key]) }));
// The kinds of costs that there are: from the store only when something came from there.
const kindsOf = ({ has_store: hasStore }) => (hasStore ? { ...COSTS, store: 'From the store' } : COSTS);
const keysOf = (kinds) => [...Object.keys(kinds), 'total'];
const unknown = ({ unpriced }) => (unpriced ? ` ${count(unpriced, 'thing')} from the store ${unpriced === 1 ? 'has' : 'have'} no known price, and ${unpriced === 1 ? 'is' : 'are'} not in it.` : '');

export function BusCosts({ school, period, access }) {
  const { data, waiting } = useFigures(school.id, askCosts(school, access, period));
  if (waiting) return waiting;
  const kinds = kindsOf(data);
  const rows = data.buses;
  const total = { ...sums(rows, [...keysOf(kinds), 'litres', 'km', 'in_books']), bus: 'All buses' };
  const line = (row) => [row.bus, Number(row.litres), ...keysOf(kinds).map((key) => Number(row[key])), row.km ?? '', row.per_litre ?? '', row.per_km ?? ''];
  return (
    <Report
      school={school}
      report={{
        title: `What each bus costs, ${during(period)}`, about: `In KES, as written down under Fuel and service${data.has_store ? ', and what came from the store' : ''}. Pay of the crew is not in it.${unknown(data)}`, rows: total.total > 0 ? rows : [], total,
        columns: [
          { key: 'bus', label: 'Bus', render: (row) => <>{row.bus}{row.plate && <span className="ui-small">{row.plate}</span>}</> },
          ...amountsOf(kinds),
          { key: 'total', label: 'Together', align: 'right', render: (row) => <strong>{money(row.total)}</strong> },
          { key: 'km', label: 'Driven', align: 'right', render: (row) => (row.km ? <><span className="ui-nowrap">{kmInWords(row.km)}</span>{row.per_km && <span className="ui-small">{kes(row.per_km)} a km</span>}</> : '–') },
          { key: 'use', label: 'On a litre', align: 'right', isWide: true, render: (row) => (row.id === 'sum' ? '' : perLitre(row.per_litre) || '–') },
        ],
        paper: `What each school bus costs, ${during(period)} (KES)`, file: 'Cost of each bus', headings: ['Bus', 'Litres', ...Object.values(kinds), 'Together', 'Kilometres', 'Km a litre', 'KES a kilometre'], line, foot: [[...line(total).slice(0, -2), '', '']],
        none: none('No costs in that time', 'Write down the fuel and the work on each bus under Fuel and service.'),
      }}
    />
  );
}

const monthName = (id) => new Date(`${id}-01T00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
export function MonthCosts({ school, period, access }) {
  const { data, waiting } = useFigures(school.id, askCosts(school, access, period));
  if (waiting) return waiting;
  const kinds = kindsOf(data);
  const rows = data.months;
  const total = sums(rows, keysOf(kinds));
  const line = (row) => [row.id === 'sum' ? 'Together' : monthName(row.id), ...keysOf(kinds).map((key) => Number(row[key]))];
  return (
    <Report
      school={school}
      report={{
        title: `Costs month by month, ${during(period)}`, about: `All buses, in KES.${unknown(data)}`, rows, total,
        columns: [{ key: 'month', label: 'Month', render: (row) => (row.id === 'sum' ? 'Together' : monthName(row.id)) }, ...amountsOf(kinds), { key: 'total', label: 'Together', align: 'right', render: (row) => <strong>{money(row.total)}</strong> }],
        paper: `Costs of the school buses, ${during(period)} (KES)`, file: 'Bus costs by month', headings: ['Month', ...Object.values(kinds), 'Together'], line, foot: [line(total)], none: none('No costs in that time'),
      }}
    />
  );
}

export function Bills({ school, period }) {
  const { data, waiting } = useFigures(school.id, ask(school, 'bills', period));
  if (waiting) return waiting;
  if (!data.can_link) return <Notice>This school does not use Finance in the app, so there are no bills to compare with.</Notice>;
  const rows = data.bills;
  const gap = (row) => Number(row.total) - Number(row.noted);
  const state = (row) => (row.is_void ? 'Made void' : gap(row) === 0 ? 'The same' : gap(row) > 0 ? `${kes(gap(row))} is not written down here` : `${kes(-gap(row))} too much here`);
  return (
    <>
      {data.without.n > 0 && <Notice tone="warn">{count(data.without.n, 'cost')}, together {kes(data.without.amount)}, {data.without.n === 1 ? 'has' : 'have'} no bill in Finance yet. Choose “Without a bill in Finance” under Fuel and service to find {data.without.n === 1 ? 'it' : 'them'}.</Notice>}
      <Report
        school={school}
        report={{
          title: `Beside the bills of Finance, ${during(period)}`, about: 'Each bill or voucher, with what is written down for it here. Only Finance counts the money.', rows,
          columns: [
            { key: 'no', label: 'Bill or voucher', render: (row) => <>{row.no}<span className="ui-small">{row.who}, {longDate(row.day)}</span></> },
            { key: 'notes', label: 'Entries here', align: 'right', isWide: true },
            { key: 'noted', label: 'Written down', align: 'right', isWide: true, render: (row) => money(row.noted) },
            { key: 'total', label: 'The bill', align: 'right', render: (row) => <strong>{money(row.total)}</strong> },
            { key: 'state', label: '', render: (row) => <Badge tone={row.is_void || gap(row) < 0 ? 'bad' : gap(row) === 0 ? 'good' : 'neutral'}>{state(row)}</Badge> },
          ],
          paper: `Costs of the buses beside the bills of Finance, ${during(period)}`, file: 'Bus costs and bills', headings: ['Bill or voucher', 'Who was paid', 'Day', 'Entries', 'Written down (KES)', 'The bill (KES)', ''],
          line: (row) => [row.no, row.who, longDate(row.day), row.notes, Number(row.noted), Number(row.total), state(row)], none: none('No bill belongs to a bus yet', 'Choose the bill when you write down fuel or work on a bus.'),
        }}
      />
    </>
  );
}
