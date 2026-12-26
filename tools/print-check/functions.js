// Runs the app's own server functions (supabase/functions) in the browser tab. They ask the
// pretend Supabase for everything, and their emails are kept instead of sent.
const FILES = {
  'staff-sign-in': () => import('../../supabase/functions/staff-sign-in/index.ts'),
  'staff-account': () => import('../../supabase/functions/staff-account/index.ts'),
  'parent-portal': () => import('../../supabase/functions/parent-portal/index.ts'),
};

// A function reads its secrets once, when it is first called.
export const secrets = {
  SUPABASE_URL: 'https://sample.supabase.co', SUPABASE_ANON_KEY: 'sample', SUPABASE_SERVICE_ROLE_KEY: 'sample-server', RESEND_API_KEY: 'sample',
};

let served = null;
window.Deno = {
  env: { get: (name) => secrets[name] },
  serve: (handler) => { served = handler; },
  // The library for Excel files takes this for a server too: save the file as a browser does.
  writeFileSync: (name, data) => Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([data])), download: name }).click(),
};
window.EdgeRuntime = { waitUntil: () => {} };

const ready = new Map();
let loading = Promise.resolve();

export const hasFunction = (name) => name in FILES;

export async function runFunction(name, request) {
  if (!ready.has(name)) {
    // One after the other: each says what it serves while it loads.
    loading = loading.then(async () => { await FILES[name](); ready.set(name, served); });
    await loading;
  }
  return ready.get(name)(request);
}
