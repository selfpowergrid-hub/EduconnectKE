// The server functions of the app (supabase/functions) on a school computer. Online each of them runs by
// itself. Here they are one program. tools/school-computer/pack.mjs puts them beside this file, with all
// that they use in them, so that nothing is fetched from the internet. online.js is only here: it sends the
// online copy.
import { AsyncLocalStorage } from 'node:async_hooks';

const PORT = Number(Deno.env.get('PORT') || 9000);
const NAMES = ['staff-sign-in', 'staff-account', 'send-report-card', 'parent-portal', 'online'];

// Work that goes on after the answer.
globalThis.EdgeRuntime = { waitUntil: (work) => { work.catch((error) => console.error(error)); } };

// Whose request it is goes along to the sign-in program, which counts the tries of each device.
const device = new AsyncLocalStorage();
const realFetch = globalThis.fetch;
const inner = Deno.env.get('SUPABASE_URL');
globalThis.fetch = (what, init) => {
  const request = new Request(what, init);
  const from = device.getStore();
  if (from && request.url.startsWith(`${inner}/`)) request.headers.set('X-Forwarded-For', from);
  return realFetch(request);
};

// Each one calls Deno.serve when it is loaded.
const functions = new Map();
const serve = Deno.serve;
for (const name of NAMES) {
  Deno.serve = (answer) => { functions.set(name, answer); };
  await import(`./${name}.js`);
}
Deno.serve = serve;

serve({ port: PORT, onListen: () => console.log(`Ready: ${[...functions.keys()].join(', ')}`) }, (request) => {
  const answer = functions.get(new URL(request.url).pathname.split('/')[1]);
  if (!answer) return new Response('{"code":"not_found"}', { status: 404, headers: { 'Content-Type': 'application/json' } });
  return device.run(request.headers.get('X-Forwarded-For'), () => answer(request));
});
