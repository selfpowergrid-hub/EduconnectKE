import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { useLoad } from './useLoad';

// The photos of learners. They are in a private folder: nobody can open one without an address
// that the server gives, and it gives one only to who may see that learner. The address works
// for an hour, so one that is passed on is soon worth nothing.

export const BUCKET = 'student-photos';
const HOUR = 3600;
const RENEW = 45 * 60_000; // a page that stays open gets new addresses in time
const AT_ONCE = 500;

const known = new Map(); // photo_path → { url, asked }

async function askFor(paths) {
  for (let i = 0; i < paths.length; i += AT_ONCE) {
    const asked = Date.now();
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(paths.slice(i, i + AT_ONCE), HOUR);
    if (error) throw error;
    // One without an address: the file is gone, or this person may not see it.
    data.forEach((one) => { if (one.signedUrl) known.set(one.path, { url: one.signedUrl, asked }); });
  }
}

// Many pictures on a page ask in the same moment. They go in one request.
let next = null;
function addresses(paths) {
  const missing = paths.filter((path) => !(Date.now() - known.get(path)?.asked < RENEW - 60_000));
  if (!missing.length) return Promise.resolve();
  if (!next) {
    const mine = { paths: new Set() };
    mine.done = Promise.resolve().then(() => { next = null; return askFor([...mine.paths]); });
    next = mine;
  }
  missing.forEach((path) => next.paths.add(path));
  return next.done;
}

// The address of one photo on the screen, or null while it is not there. Without it the page
// shows the first letters of the name.
export function usePhoto(path) {
  const [got, setGot] = useState({});
  useEffect(() => {
    if (!path) return undefined;
    let isOn = true;
    addresses([path])
      .then(() => { if (isOn) setGot({ path, url: known.get(path)?.url }); })
      .catch((error) => console.error('The photo did not load:', error));
    return () => { isOn = false; };
  }, [path]);
  return (path && got.path === path && got.url) || null;
}

// The same for a paper that is made right after this. Null: they have no photo.
export async function photoAddress(path) {
  if (path) await addresses([path]);
  return known.get(path)?.url || null;
}

// The photos for something that is printed: { of(path), status, reload }. Paper cannot be
// corrected afterwards, so printing waits for the status 'ready'.
export function usePhotos(paths) {
  const wanted = [...new Set(paths.filter(Boolean))].sort();
  const [urls, setUrls] = useState({});
  const { status, reload } = useLoad(wanted.join() || null, async () => {
    await addresses(wanted);
    return Object.fromEntries(wanted.map((path) => [path, known.get(path)?.url]));
  }, setUrls);
  useEffect(() => {
    const timer = setInterval(reload, RENEW);
    return () => clearInterval(timer);
  }, [reload]);
  return { of: (path) => (path && urls[path]) || null, status: wanted.length ? status : 'ready', reload };
}
