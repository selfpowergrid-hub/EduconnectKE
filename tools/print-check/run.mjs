// Print check: proves that the documents the app prints have not changed, and that marks
// typed in Mark entry are saved.
//
//   npm run check:prints            print everything and compare with the saved copies
//   npm run check:prints -- --early the same, but the answers come late and every button is
//                                   pressed the moment it works: nothing may print too soon
//   npm run check:prints -- --cut   the same, but the server sends at most 50 rows for one
//                                   request and has no function for the longest lists:
//                                   nothing may be left out
//   npm run check:prints -- --save  replace the saved copies (after looking at what changed)
//
// It opens the real app on a made-up school (school.js) in a hidden Chrome
// window, clicks every print button, and compares each document with the copy
// in docs/print-baseline. In between it makes some requests fail: then nothing may
// be printed. A teacher types marks, and every mark in the school is compared with what
// it was. It never reads .env and never contacts a database.

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const here = fileURLToPath(new URL('.', import.meta.url));
const saved = fileURLToPath(new URL('../../docs/print-baseline/', import.meta.url));
const out = join(here, 'out');
const save = process.argv.includes('--save');
const early = process.argv.includes('--early');
const cut = process.argv.includes('--cut');
const TABS = 5; // the admin's pages are shared out between this many hidden windows

const CHROME = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium',
].find(p => p && existsSync(p));

const sleep = (ms) => new Promise(done => setTimeout(done, ms));

function connect(url) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url);
    const waiting = new Map();
    const listeners = [];
    let id = 0;
    socket.onerror = () => reject(new Error('Could not talk to Chrome'));
    socket.onmessage = ({ data }) => {
      const message = JSON.parse(data);
      if (!message.id) { listeners.forEach(fn => fn(message)); return; }
      const { ok, fail } = waiting.get(message.id);
      waiting.delete(message.id);
      if (message.error) fail(new Error(message.error.message)); else ok(message.result);
    };
    socket.onopen = () => resolve({
      send: (method, params = {}) => new Promise((ok, fail) => { waiting.set(++id, { ok, fail }); socket.send(JSON.stringify({ id, method, params })); }),
      on: (fn) => listeners.push(fn),
      close: () => socket.close(),
    });
  });
}

async function runTab(browser, port, address, queue) {
  // Each window gets its own private storage, so sign-ins cannot mix.
  const { browserContextId } = await browser.send('Target.createBrowserContext');
  const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank', browserContextId });
  const tab = await connect(`ws://127.0.0.1:${port}/devtools/page/${targetId}`);
  const notes = [];
  tab.on(({ method, params }) => {
    if (method === 'Runtime.exceptionThrown') notes.push(params.exceptionDetails.exception?.description?.split('\n')[0] || params.exceptionDetails.text);
    if (method === 'Runtime.consoleAPICalled' && params.type === 'error') {
      const [text = '', ...rest] = params.args.map(a => String(a.value ?? a.description ?? ''));
      notes.push(text.replace(/%s/g, () => rest.shift() ?? '').split('\n')[0].slice(0, 160));
    }
  });
  const evaluate = async (expression) => {
    const { result, exceptionDetails } = await tab.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
    return result.value;
  };
  await tab.send('Page.enable');
  await tab.send('Runtime.enable');
  await tab.send('Emulation.setTimezoneOverride', { timezoneId: 'Africa/Nairobi' });
  await tab.send('Emulation.setLocaleOverride', { locale: 'en-GB' });
  await tab.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await tab.send('Page.navigate', { url: address });
  for (let i = 0; !(await evaluate('!!window.sampleSchool && !!document.querySelector("#root > *")').catch(() => false)); i++) {
    if (i > 300) throw new Error(`The app did not start at ${address}: ${notes.join(' | ')}`);
    await sleep(200);
  }
  // Take the next group of printouts until none are left.
  const results = [];
  const scenes = await evaluate('window.sampleSchool.scenes');
  while (queue.next < scenes) results.push(...await evaluate(`window.sampleSchool.run(${queue.next++})`));
  notes.push(...await evaluate('window.sampleSchool.log.problems'));
  tab.close();
  return { results, notes };
}

// How two pictures differ, or nothing at all when every dot is the same.
const pictureDifference = (browserTab, a, b) => browserTab(`(async () => {
  const dots = async (src) => {
    const img = new Image(); img.src = src; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    return g.getImageData(0, 0, c.width, c.height);
  };
  const [x, y] = await Promise.all([dots(${JSON.stringify(a)}), dots(${JSON.stringify(b)})]);
  if (x.width !== y.width || x.height !== y.height) return 'was ' + x.width + ' by ' + x.height + ' dots, now ' + y.width + ' by ' + y.height;
  let off = 0, first;
  for (let i = 0; i < x.data.length; i++) if (x.data[i] !== y.data[i]) { off++; first ??= i >> 2; i |= 3; }
  return off ? off + ' dots differ, the first one ' + first % x.width + ' across and ' + Math.floor(first / x.width) + ' down' : '';
})()`);

function firstDifference(before, after) {
  let i = 0;
  while (before[i] === after[i]) i++;
  const near = (text) => JSON.stringify(text.slice(Math.max(0, i - 30), i + 60));
  return `was ${near(before)}\n             now ${near(after)}`;
}

if (save && (early || cut)) { console.error('Save the copies with --save alone; --early and --cut only compare.'); process.exit(2); }
if (!CHROME) { console.error('Chrome was not found. Set CHROME_PATH to where it is installed.'); process.exit(2); }
const server = await createServer({ configFile: join(here, 'vite.config.js'), logLevel: 'silent' });
const profile = mkdtempSync(join(tmpdir(), 'print-check-'));
let chrome;
let failed = false;
try {
  await server.listen();
  chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars', '--lang=en-GB',
    '--disable-gpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', 'about:blank'], { stdio: 'ignore' });
  const portFile = join(profile, 'DevToolsActivePort');
  for (let i = 0; !existsSync(portFile) || !readFileSync(portFile, 'utf8').includes('\n'); i++) {
    if (i > 100) throw new Error('Chrome did not start');
    await sleep(100);
  }
  const [port, path] = readFileSync(portFile, 'utf8').split('\n');
  const browser = await connect(`ws://127.0.0.1:${port}${path.trim()}`);
  await browser.send('Browser.setDownloadBehavior', { behavior: 'deny' });

  const base = `${server.resolvedUrls.local[0]}?capture${early ? '&early' : ''}${cut ? '&max=50&missing=get_class_marks&missing=get_fee_lines' : ''}&as=`;
  const queue = { next: 0 };
  const tabs = await Promise.all([
    ...Array.from({ length: TABS }, () => runTab(browser, port, `${base}admin`, queue)),
    runTab(browser, port, `${base}parent&on=sports`, { next: 0 }),
    runTab(browser, port, `${base}teacher`, { next: 0 }),
    runTab(browser, port, `${base}librarian`, { next: 0 }),
    runTab(browser, port, `${base}bursar&on=library&on=sports&on=stores`, { next: 0 }),
    runTab(browser, port, `${base}sports`, { next: 0 }),
    runTab(browser, port, `${base}transport`, { next: 0 }),
    runTab(browser, port, `${base}stores`, { next: 0 }),
  ]);
  const results = tabs.flatMap(t => t.results).sort((a, b) => (a.name < b.name ? -1 : 1));
  // A page that could not load says so in the console; the check makes that happen.
  const notes = [...new Set(tabs.flatMap(t => t.notes))].filter(n => !n.startsWith('The figures did not load'));

  const file = (folder, r) => join(folder, `${r.name}.${r.kind}`);
  const write = (folder, r) => writeFileSync(file(folder, r), r.kind === 'png' ? Buffer.from(r.data.split(',')[1], 'base64') : r.data);
  const count = { same: 0, changed: 0, new: 0, failed: 0, refused: 0, saved: 0 };
  mkdirSync(saved, { recursive: true });
  rmSync(out, { recursive: true, force: true });

  const blank = await browser.send('Target.createTarget', { url: 'about:blank' });
  const compareTab = await connect(`ws://127.0.0.1:${port}/devtools/page/${blank.targetId}`);
  const compare = async (expression) => (await compareTab.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result.value;

  for (const r of results) {
    if (r.error) { count.failed++; console.log(`  failed           ${r.name}: ${r.error}`); continue; }
    if (r.refused) { count.refused++; continue; }
    if (r.saved) { count.saved++; continue; }
    const known = existsSync(file(saved, r));
    if (save) { write(saved, r); count[known ? 'same' : 'new']++; continue; }
    if (!known) { count.new++; console.log(`  no saved copy    ${r.name}`); continue; }
    const before = r.kind === 'png' ? `data:image/png;base64,${readFileSync(file(saved, r)).toString('base64')}` : readFileSync(file(saved, r), 'utf8').replace(/\r\n/g, '\n');
    const difference = before === r.data ? '' : r.kind === 'png' ? await pictureDifference(compare, before, r.data) : firstDifference(before, r.data);
    if (!difference) { count.same++; continue; }
    count.changed++;
    mkdirSync(out, { recursive: true });
    write(out, r);
    console.log(`  changed          ${r.name}\n             ${difference}`);
  }
  const printed = new Set(results.map(r => `${r.name}.${r.kind}`));
  const gone = save ? [] : readdirSync(saved).filter(f => /\.(html|png)$/.test(f) && !printed.has(f));
  gone.forEach(f => console.log(`  not printed      ${f}`));
  notes.forEach(n => console.log(`  note             ${n}`));

  failed = count.failed > 0 || (!save && (count.changed + count.new + gone.length > 0));
  const printedNow = count.same + count.changed + count.new;
  if (save) console.log(`\nSaved ${printedNow} documents in docs/print-baseline. ${count.failed} failed.`);
  else {
    console.log(`\n${printedNow} documents printed: ${count.same} the same, ${count.changed} changed, ${count.new} without a saved copy, ${count.failed} failed, ${gone.length} missing.`);
    console.log(`${count.refused} times the figures were made to fail, and nothing was printed.`);
    if (count.saved) console.log('The marks a teacher typed were saved, and no other mark changed.');
  }
  if (count.changed) console.log('The new versions are in tools/print-check/out so you can compare them.');
  browser.close();
} finally {
  chrome?.kill();
  await server.close();
  await sleep(300);
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome may still be letting go of it */ }
}
process.exit(failed ? 1 : 0);
