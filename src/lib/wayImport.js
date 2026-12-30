// How day scholars come and go, from an Excel or CSV file. The list that the app gives has every
// day scholar in it with what is known, so it only has to be filled in.

import { saveSheets } from './excel';
import { className } from './format';
import { readFileList } from './listFile';
import { hasNoStop, takesBus, wayForm, WAYS } from './transport';

const COLUMNS = [
  { key: 'adm_no', heading: 'Adm No', name: 'Admission number', words: ['admno', 'admission', 'admissionnumber', 'admissionno', 'adm'] },
  { key: 'name', heading: 'Name', name: 'Name', words: ['name', 'learner', 'student', 'pupil', 'fullname'], not: /stop|bus|collect|parent|guardian/ },
  { key: 'klass', heading: 'Class', name: 'Class', words: ['class', 'grade', 'form', 'stream'] },
  { key: 'go_by', heading: 'Goes home by', name: 'Goes home by', words: ['goeshomeby', 'goeshome', 'homeby', 'afternoon', 'evening', 'return', 'pm'], not: /stop|off/ },
  { key: 'come_by', heading: 'Comes by', name: 'Comes by', words: ['comesby', 'comes', 'morning', 'mode', 'modeoftransport', 'transport', 'means', 'way', 'am'], not: /stop|name|number|on$/ },
  { key: 'off_stop', heading: 'Gets off at', name: 'Gets off at', words: ['getsoffat', 'getsoff', 'dropoff', 'dropoffpoint', 'dropat'] },
  { key: 'on_stop', heading: 'Gets on at', name: 'Gets on at', words: ['getsonat', 'getson', 'pickup', 'pickuppoint', 'stop', 'stage', 'busstop'], not: /off/ },
  { key: 'bus', heading: 'Bus', name: 'Bus', words: ['bus', 'busname', 'busno', 'vehicle', 'plate'], not: /stop|assistant/ },
  { key: 'collect_phone', heading: 'Their phone', name: 'Phone of who collects them', words: ['theirphone', 'collectorphone', 'phone'] },
  { key: 'collect_by', heading: 'May be collected by', name: 'Who may collect them', words: ['maybecollectedby', 'collectedby', 'collector', 'collect', 'pickedby'] },
  { key: 'note', heading: 'Note', name: 'Note', words: ['note', 'notes', 'remark', 'remarks', 'comment'] },
];

const SAID = [
  ['bus', /bus/], ['walk', /walk|foot/], ['boda', /boda|motor|piki/], ['bicycle', /bicycle|bike|cycl/], ['matatu', /matatu|public|psv|mat$/],
  ['van', /van|hired|taxi|cab/], ['parent', /car|parent|private|family|own|dropped/], ['other', /other|another/],
];
// 'Motorbike' -> 'boda'. '' -> ''. null: not understood.
export function wayFrom(text) {
  const said = (text || '').toLowerCase().trim();
  if (!said || said === '-') return '';
  return Object.keys(WAYS).find((key) => WAYS[key].toLowerCase().replace('’', "'") === said.replace('’', "'")) || SAID.find(([, test]) => test.test(said))?.[0] || null;
}

const plain = (text) => String(text || '').toLowerCase().replace(/[^a-z0-9]/g, '');

export const readWays = (file) => readFileList(file, { columns: COLUMNS, needed: ['adm_no'], sheet: 'day scholars', isRow: (row) => !!row.adm_no });

// What it makes of every row: { line, id, name, form, wrong: ['…'], warn: ['…'], isSame }. An empty
// cell leaves what is known as it is.
export function checkWays(rows, { learners, setup }) {
  const byNumber = new Map(learners.map((one) => [plain(one.adm_no), one]));
  const buses = setup.buses.filter((one) => one.is_active);
  const seen = new Set();
  return rows.map((row) => {
    const learner = byNumber.get(plain(row.adm_no));
    const wrong = [];
    if (!learner) return { line: row.line, adm_no: row.adm_no, name: row.name || '', wrong: ['No day scholar has this admission number'], warn: [] };
    if (seen.has(learner.id)) wrong.push('Is in the file twice');
    seen.add(learner.id);
    const was = wayForm(learner);
    const [come, go] = [wayFrom(row.come_by), wayFrom(row.go_by)];
    if (come === null) wrong.push(`“${row.come_by}” is not a way that the app knows`);
    if (go === null) wrong.push(`“${row.go_by}” is not a way that the app knows`);
    const form = { ...was, ...(come && { come_by: come }), ...(go ? { go_by: go } : come && !was.go_by ? { go_by: come } : {}) };
    ['collect_by', 'collect_phone', 'note'].forEach((key) => { if (row[key]) form[key] = row[key]; });
    if (row.bus) {
      const bus = buses.find((one) => plain(one.name) === plain(row.bus) || plain(one.plate) === plain(row.bus)) || buses.find((one) => plain(one.name) === `bus${plain(row.bus)}`);
      if (!bus) wrong.push(`There is no bus “${row.bus}”`);
      else if (!takesBus(form)) wrong.push('Has a bus, but does not come or go by school bus');
      else if (bus.id !== form.bus_id) Object.assign(form, { bus_id: bus.id, on_stop_id: '', off_stop_id: '' });
    }
    if (!takesBus(form)) form.bus_id = '';
    const stops = setup.routes.find((one) => one.id === buses.find((bus) => bus.id === form.bus_id)?.route_id)?.stops || [];
    const stopOf = (text) => {
      const stop = stops.find((one) => plain(one.name) === plain(text));
      if (!stop) wrong.push(form.bus_id ? `The bus has no stop “${text}”` : `Has the stop “${text}”, but no bus`);
      return stop?.id || '';
    };
    if (row.on_stop) form.on_stop_id = stopOf(row.on_stop);
    if (row.off_stop) form.off_stop_id = stopOf(row.off_stop);
    else if (row.on_stop && !form.off_stop_id) form.off_stop_id = form.on_stop_id;
    if (form.come_by !== 'bus' || !form.bus_id) form.on_stop_id = '';
    if (form.go_by !== 'bus' || !form.bus_id) form.off_stop_id = '';
    const warn = [takesBus(form) && !form.bus_id && 'No seat yet', hasNoStop(form) && 'No stop yet'].filter(Boolean);
    return { line: row.line, id: learner.id, adm_no: learner.adm_no, name: learner.name, form, wrong, warn };
  });
}

// The list to fill in: every day scholar with what is known, and the words that it understands.
export function saveWayList({ schoolName, learners, setup }) {
  const bus = new Map(setup.buses.map((one) => [one.id, one.name]));
  const stop = new Map(setup.routes.flatMap((one) => one.stops).map((one) => [one.id, one.name]));
  const rows = learners.map((one) => [one.adm_no, one.name, className(one.level_id, one.stream), WAYS[one.come_by] || '', WAYS[one.go_by] || '', bus.get(one.bus_id) || '', stop.get(one.on_stop_id) || '', stop.get(one.off_stop_id) || '', one.collect_by || '', one.collect_phone || '', one.note || '']);
  const active = setup.buses.filter((one) => one.is_active);
  return saveSheets({
    name: `Ways to school ${schoolName}`, widths: [12, 28, 16, 16, 16, 12, 20, 20, 22, 16, 30],
    sheets: [
      { name: 'Day scholars', rows: [['Adm No', 'Name', 'Class', 'Comes by', 'Goes home by', 'Bus', 'Gets on at', 'Gets off at', 'May be collected by', 'Their phone', 'Note'], ...rows] },
      { name: 'What to type', rows: [['Comes by, Goes home by'], ...Object.values(WAYS).map((one) => [one]), [], ['Bus', 'Its stops'], ...active.map((one) => [one.name, (setup.routes.find((route) => route.id === one.route_id)?.stops || []).map((each) => each.name).join(', ')])] },
    ],
  });
}
