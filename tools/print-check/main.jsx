// Opens the real app on the made-up school.
//
//   ?as=admin | teacher | bursar | auditor | newschool | parent   who is signed in
//   &job=accountant | exams_officer | ...                          the same person, in another job
//   (nothing)                                                      the sign-in page; any address in school.js, password "sample"
//   &fail=exams  &slow=exams  &empty=exams                        that table gives an error, takes 4 seconds, or has nothing in it
//   &capture                                                       stop the clock and catch printouts instead of opening them
//   &early                                                         answers come late, and buttons are pressed the moment they work
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { tables, USERS, TODAY, parentSession, seeded } from './school.js';
import { createBackend } from './backend.js';
import { createDriver, SCENES } from './printouts.js';

const params = new URLSearchParams(location.search);
const as = params.get('as');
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

localStorage.clear();
sessionStorage.clear();
params.getAll('empty').forEach((name) => { tables[name] = []; });
const backend = createBackend(tables, USERS, { fail, slow: params.getAll('slow'), late: early });
if (params.has('job')) tables.staff.find((s) => s.auth_user_id === USERS[as].id).app_role = params.get('job');
if (USERS[as]) backend.signIn(USERS[as]);
if (as === 'parent') sessionStorage.setItem('parent_session', JSON.stringify(parentSession));

if (capture) {
  window.alert = (text) => { backend.log.problems.push(`The app showed a message: ${text}`); };
  window.confirm = () => true;
  window.prompt = () => 'Sample reason';
}

const driver = createDriver({ tables, log: backend.log, captured, early, fail });
window.sampleSchool = {
  tables, log: backend.log, driver,
  scenes: SCENES[as]?.length || 0,
  async run(i) {
    Math.random = seeded(7);
    driver.results.length = 0;
    driver.failing(...params.getAll('fail'));
    try {
      driver.leaveAndReturn();
      await SCENES[as][i](driver);
    } catch (err) { driver.results.push({ name: `step ${i + 1} of ${as}`, error: err.message }); }
    return driver.results;
  },
};

// Loaded last, so the app starts with the sample school already in place.
await import('../../src/index.css');
const [{ default: App }, { AuthProvider }] = await Promise.all([import('../../src/App.jsx'), import('../../src/contexts/AuthContext.jsx')]);
createRoot(document.getElementById('root')).render(<StrictMode><AuthProvider><App /></AuthProvider></StrictMode>);
