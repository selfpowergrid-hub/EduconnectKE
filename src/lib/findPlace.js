// A place in Kenya by its name, from the search of OpenStreetMap. Its rules, which this keeps:
// https://operations.osmfoundation.org/policies/nominatim/ : only when someone presses Search and never
// while they type, one question a second at the most, the same question once, and its makers named.
// Only what was typed is sent, and never anything about a person.
const SEARCH = 'https://nominatim.openstreetmap.org/search';
const answers = new Map();
let last = 0;

// [{ id, name, more, latitude, longitude, box: [west, south, east, north] }], the likeliest first.
export async function findPlace(text) {
  const words = text.trim().replace(/\s+/g, ' ');
  const key = words.toLowerCase();
  if (answers.has(key)) return answers.get(key);
  const wait = last + 1100 - Date.now();
  if (wait > 0) await new Promise((resolve) => { setTimeout(resolve, wait); });
  last = Date.now();
  const answer = await fetch(`${SEARCH}?${new URLSearchParams({ q: words, format: 'jsonv2', countrycodes: 'ke', limit: '6', 'accept-language': 'en' })}`, { signal: AbortSignal.timeout(15_000) });
  if (!answer.ok) throw new Error(`The search answered ${answer.status}.`);
  const found = (await answer.json()).map((one) => {
    const [name, ...more] = one.display_name.split(', ');
    const [south, north, west, east] = one.boundingbox.map(Number);
    return { id: one.place_id, name, more: more.filter((part) => part !== 'Kenya' && !/^\d+$/.test(part)).join(', '), latitude: Number(one.lat), longitude: Number(one.lon), box: [west, south, east, north] };
  });
  answers.set(key, found);
  return found;
}
