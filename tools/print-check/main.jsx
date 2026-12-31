// Opens the real app on the made-up school.
//
//   ?as=admin | teacher | bursar | auditor | newschool | parent   who is signed in
//   ?as=librarian                                                  the bursar's sign-in, as a librarian. The Library is switched on
//   ?as=sports                                                     the bursar's sign-in, as the head of sports. Sports is switched on
//   ?as=transport                                                  the bursar's sign-in, as the transport manager. Transport is switched on
//   ?as=stores                                                     the bursar's sign-in, as the storekeeper. Stores is switched on
//   &job=accountant | secretary | bursar,teacher | ...             the same person, with another role or several. &job= and nothing: their sign-in was taken away
//   &level=library.view                                            that module at that level for this person alone, whatever their roles say
//   &off=finance  &on=library                                      that module is switched off or on. The Library is off otherwise
//   (nothing)                                                      as the browser left it: whoever signed in last, or the sign-in page.
//                                                                  Any address in school.js or phone number of theirs, password "sample"
//   &fail=exams  &slow=exams  &empty=exams                        that table gives an error, takes 4 seconds, or has nothing in it
//   &missing=get_registers                                         the database does not have that function yet
//   &max=50                                                        the server sends at most 50 rows for one request, not 1,000
//   &capture                                                       stop the clock and catch printouts instead of opening them
//   &early                                                         answers come late, and buttons are pressed the moment they work
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { tables, USERS, TODAY, PARENT, parentOf, seeded } from './school.js';
import { createBackend } from './backend.js';
import { createDriver, SCENES } from './printouts.js';
import { secrets } from './functions.js';
import { startUse } from '../../src/signin/device.js';

const params = new URLSearchParams(location.search);
const isLibrarian = params.get('as') === 'librarian';
const isSports = params.get('as') === 'sports';
const isTransport = params.get('as') === 'transport';
const isStores = params.get('as') === 'stores';
const as = isLibrarian || isSports || isTransport || isStores ? 'bursar' : params.get('as');
if (isLibrarian) { params.set('job', params.get('job') || 'librarian'); params.append('on', 'library'); }
if (isSports) { params.set('job', params.get('job') || 'sports_head'); params.append('on', 'sports'); }
if (isTransport) { params.set('job', params.get('job') || 'transport_manager'); params.append('on', 'transport'); }
if (isStores) { params.set('job', params.get('job') || 'storekeeper'); params.append('on', 'stores'); }
const capture = params.has('capture');
const early = params.has('early');
const fail = params.getAll('fail');

// The sample school's day is always 15 July 2026, so dates on paper never move.
const systemDate = Date;
const start = systemDate.parse(TODAY);
const now = () => (capture ? start : start + Math.round(performance.now()));
window.Date = class extends systemDate {
  constructor(...args) { super(...(args.length ? args : [now()])); }
  static now() { return now(); }
};

const captured = [];
if (capture) {
  // A stand-in for the print window: keeps what the app writes into it.
  window.open = () => {
    const doc = { kind: 'html', data: '', done: false };
    captured.push(doc);
    const page = { title: '', write: (html) => { doc.data += html; }, close: () => { doc.done = true; } };
    return { document: page, print() {}, focus() {}, close() {}, addEventListener() {} };
  };
  // The report card download is a picture inside a PDF: keep the picture.
  const toDataURL = HTMLCanvasElement.prototype.toDataURL;
  HTMLCanvasElement.prototype.toDataURL = function (type, ...rest) {
    if (this.width > 600) captured.push({ kind: 'png', data: toDataURL.call(this, 'image/png'), done: true });
    return toDataURL.call(this, type, ...rest);
  };
}

if (as) { localStorage.clear(); sessionStorage.clear(); }
// Opening this page turns the clock back to 9:30, so the last use may lie ahead.
if (as || Number(localStorage.getItem('taaluma-used')) > now()) startUse();
params.getAll('empty').forEach((name) => { tables[name] = []; });
const backend = createBackend(tables, USERS, { fail, slow: params.getAll('slow'), missing: params.getAll('missing'), max: Number(params.get('max')) || undefined, late: early });
if (params.has('job')) tables.staff.find((s) => s.auth_user_id === USERS[as].id).app_roles = params.get('job').split(',').filter(Boolean);
params.getAll('level').forEach((chosen) => { const [department, level] = chosen.split('.'); tables.staff_levels.push({ school_id: tables.school_registrations[0].id, staff_id: tables.staff.find((s) => s.auth_user_id === USERS[as].id).id, department, level }); });
params.getAll('off').forEach((name) => { const [school] = tables.school_registrations; school.departments = school.departments.filter((d) => d !== name); });
new Set(params.getAll('on')).forEach((name) => tables.school_registrations[0].departments.push(name));
if (USERS[as]) backend.signIn(USERS[as]);
// They signed in before anything was set to fail.
const failing = fail.splice(0);
if (as === 'parent') {
  // child: the admission number of another learner than the usual one, such as 1014, who takes the bus.
  const other = tables.students.find((s) => s.adm_no === params.get('child'));
  const creds = other ? parentOf(other) : PARENT;
  sessionStorage.setItem('parent_session', JSON.stringify({ shown: 0, children: [{ creds, at: now(), found: await backend.ask('parent-portal', creds) }] }));
}
fail.push(...failing);

if (capture) {
  window.alert = (text) => { backend.log.problems.push(`The app showed a message: ${text}`); };
  window.confirm = () => true;
  window.prompt = () => 'Sample reason';
}

const driver = createDriver({ tables, log: backend.log, captured, early, fail });
window.sampleSchool = {
  tables, log: backend.log, driver, accounts: backend.accounts, line: backend.line, secrets,
  scenes: SCENES[params.get('as')]?.length || 0,
  async run(i) {
    Math.random = seeded(7);
    driver.results.length = 0;
    driver.failing(...params.getAll('fail'));
    try {
      driver.leaveAndReturn();
      await SCENES[params.get('as')][i](driver);
    } catch (err) { driver.results.push({ name: `step ${i + 1} of ${params.get('as')}`, error: err.message }); }
    return driver.results;
  },
};

// Loaded last, so the app starts with the sample school already in place.
await import('../../src/index.css');
const [{ default: App }, { AuthProvider }] = await Promise.all([import('../../src/App.jsx'), import('../../src/contexts/AuthContext.jsx')]);
createRoot(document.getElementById('root')).render(<StrictMode><AuthProvider><App /></AuthProvider></StrictMode>);
