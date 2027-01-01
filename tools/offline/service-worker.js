// Keeps the app itself on the device, so that it opens without internet. Only the app: what it
// shows comes from the database, or from what src/lib/kept.js keeps. tools/offline/plugin.js fills in
// the two lines below during the build and puts this at /sw.js.
const VERSION = '__VERSION__';
const FILES = ['__FILES__'];

const CACHE = `taaluma-${VERSION}`;
const FONTS = 'taaluma-fonts';
const SHELL = '/index.html';
const LONGEST = 4000; // for the newest page, before the one that is kept will do

// Every address of the app is the same file, and the names of the others change with what is
// in them. So a file that was kept before is still good.
async function fill() {
  const cache = await caches.open(CACHE);
  const add = async (file) => {
    const isPage = file === SHELL;
    const kept = !isPage && await caches.match(file, { ignoreVary: true });
    if (kept) return cache.put(file, kept);
    const answer = await (isPage ? fetch('/', { cache: 'reload' }) : fetch(file));
    if (!answer.ok) throw new Error(`${file}: ${answer.status}`);
    return cache.put(file, answer);
  };
  const left = [SHELL, ...FILES];
  await Promise.all(Array.from({ length: 6 }, async () => { while (left.length) await add(left.shift()); }));
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(fill());
});

// The version before this one stays: a tab that is still open may want its files.
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const versions = (await caches.keys()).filter((name) => name !== FONTS && name !== CACHE);
    await Promise.all(versions.slice(0, -1).map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

const late = (ms) => new Promise((done) => { setTimeout(done, ms, null); });

// The newest page when there is internet. Without it, or on a line where nothing comes, the kept one.
async function page(request) {
  const asked = fetch(request).catch(() => null);
  const answer = await Promise.race([asked, late(LONGEST)]);
  if (answer && answer.status < 500) return answer;
  return await caches.match(SHELL, { cacheName: CACHE }) || await asked || Response.error();
}

// A file with its own name for each version of it.
async function asset(event) {
  const kept = await caches.match(event.request, { ignoreVary: true });
  if (kept) return kept;
  const answer = await fetch(event.request);
  // A page of the app in place of a file that is gone must not be kept as that file.
  if (answer.ok && !(answer.headers.get('content-type') || '').includes('text/html')) {
    const copy = answer.clone();
    event.waitUntil(caches.open(CACHE).then((cache) => cache.put(event.request, copy)).catch(() => {}));
  }
  return answer;
}

// The fonts come from Google, and the page waits for them. Without internet they must not hold it up.
async function font(event) {
  const kept = await caches.match(event.request.url, { cacheName: FONTS, ignoreVary: true });
  if (kept) return kept;
  const isSheet = event.request.destination === 'style';
  const asked = fetch(event.request.url, { mode: 'cors', credentials: 'omit' }).then(async (answer) => {
    if (answer.ok) await (await caches.open(FONTS)).put(event.request.url, answer.clone());
    return answer;
  }).catch(() => null);
  event.waitUntil(asked);
  const answer = await (isSheet ? Promise.race([asked, late(LONGEST)]) : asked);
  return answer || (isSheet ? new Response('', { headers: { 'content-type': 'text/css' } }) : Response.error());
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const { origin, hostname, pathname } = new URL(request.url);
  if (['fonts.googleapis.com', 'fonts.gstatic.com'].includes(hostname)) event.respondWith(font(event));
  if (origin !== self.location.origin) return; // the database among others
  // The pages about the bus app stand on their own.
  if (pathname.startsWith('/bus-app/')) return;
  if (request.mode === 'navigate') event.respondWith(page(request));
  else if (pathname.startsWith('/assets/')) event.respondWith(asset(event));
});
