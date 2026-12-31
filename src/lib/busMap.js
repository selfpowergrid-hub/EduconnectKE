// A map of the buses: where each thing comes on the paper, laid out as road maps are (Web Mercator),
// so that it lies exactly on the roads underneath. Also a bus gliding on, and a trip played back:
// where the bus was at one moment, and who was on it. No database and no page here.

const DEGREE = 111_320; // metres in a degree of latitude
const narrow = (latitude) => Math.cos((latitude * Math.PI) / 180); // a degree of longitude is shorter
export const isPlaced = (one) => typeof one?.latitude === 'number' && typeof one?.longitude === 'number';

export const metresBetween = (a, b) => Math.hypot((b.longitude - a.longitude) * narrow(a.latitude), b.latitude - a.latitude) * DEGREE;
export const farInWords = (metres) => (metres < 1000 ? `${Math.round(metres / 10) * 10} m` : `${(metres / 1000).toFixed(1)} km`);

/* ---- The paper ---- */

// How to show these places on a paper of { width, height }: the middle, and pixels for each metre.
// Never closer than some 900 metres across.
export function fit(places, { width, height }) {
  const [south, north] = [Math.min(...places.map((p) => p.latitude)), Math.max(...places.map((p) => p.latitude))];
  const [west, east] = [Math.min(...places.map((p) => p.longitude)), Math.max(...places.map((p) => p.longitude))];
  const latitude = (south + north) / 2;
  const pad = Math.min(70, width / 6, height / 6);
  return {
    latitude, longitude: (west + east) / 2,
    scale: Math.min((width - 2 * pad) / Math.max((east - west) * narrow(latitude) * DEGREE, 900), (height - 2 * pad) / Math.max((north - south) * DEGREE, 900)),
  };
}
// How far north on a road map, in degrees of longitude: it stretches the further from the equator.
const north = (latitude) => (Math.log(Math.tan(Math.PI / 4 + (latitude * Math.PI) / 360)) * 180) / Math.PI;
const fromNorth = (y) => (Math.atan(Math.exp((y * Math.PI) / 180)) * 360) / Math.PI - 90;
// view.scale is pixels for each metre at the middle of the paper.
export const toPaper = (place, view, { width, height }) => ({
  x: width / 2 + (place.longitude - view.longitude) * narrow(view.latitude) * DEGREE * view.scale,
  y: height / 2 - (north(place.latitude) - north(view.latitude)) * narrow(view.latitude) * DEGREE * view.scale,
});
// The view after the paper was pushed aside by some pixels.
export const pushed = (view, dx, dy) => ({
  ...view,
  latitude: fromNorth(north(view.latitude) + dy / view.scale / DEGREE / narrow(view.latitude)),
  longitude: view.longitude - dx / view.scale / DEGREE / narrow(view.latitude),
});
// The same view for the road map, which counts in zoom levels of a world 512 pixels wide.
export const zoomOf = (view) => Math.log2((view.scale * DEGREE * 360 * narrow(view.latitude)) / 512);

// Where a gliding bus is, part (0 to 1) of the way. So far that it cannot have driven there: at once.
export function between(from, to, part) {
  if (!from || part >= 1 || metresBetween(from, to) > 2000) return { latitude: to.latitude, longitude: to.longitude };
  return { latitude: from.latitude + (to.latitude - from.latitude) * part, longitude: from.longitude + (to.longitude - from.longitude) * part };
}

// A round number of metres that is about 90 pixels long: { metres, pixels }.
export function ruler(scale) {
  const about = 90 / scale;
  const ten = 10 ** Math.floor(Math.log10(about));
  const metres = [5, 2, 1].map((n) => n * ten).find((n) => n <= about);
  return { metres, pixels: metres * scale };
}

const touch = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

// Buses that stand together, such as at school, are put under each other. Each keeps the pixel
// where it really is: { ...bus, x, y, top }, with top for its sign.
export function spread(buses, width = 130, height = 34) {
  const put = [];
  [...buses].sort((a, b) => a.y - b.y || (a.id < b.id ? -1 : 1)).forEach((bus) => {
    const box = { x: bus.x - width / 2, y: bus.y - height - 12, width, height: height + 3 };
    for (let other = put.find((one) => touch(one.box, box)); other; other = put.find((one) => touch(one.box, box))) box.y = other.box.y + other.box.height;
    put.push({ ...bus, top: box.y, box });
  });
  return put;
}

// The names of the stops that fit without lying over each other or over what is in the way.
//   points  [{ key, name, x, y }], the ones that matter most first
export function names(points, taken, { width }) {
  const boxes = [...taken];
  return points.flatMap((point) => {
    const long = point.name.length * 7.2 + 6;
    // To the right of it, to the left, or under it.
    const box = [{ x: point.x + 10, y: point.y - 9, side: 'start' }, { x: point.x - 10 - long, y: point.y - 9, side: 'end' }, { x: point.x - long / 2, y: point.y + 12, side: 'middle' }]
      .map((one) => ({ ...one, width: long, height: 18 }))
      .find((one) => one.x >= 0 && one.x + one.width <= width && !boxes.some((other) => touch(one, other)));
    if (!box) return [];
    boxes.push(box);
    return [{ ...point, side: box.side }];
  });
}

/* ---- A trip played back ---- */

const GAP = 150; // seconds: a bus that stands still says every minute where it is
export const pointOf = ([at, latitude, longitude, heading]) => ({ at: at * 1000, latitude, longitude, heading });

// The way of the bus in pieces. gap: nobody knows how it went there.
export function pieces(points) {
  const all = [];
  points.forEach((point, i) => {
    const before = points[i - 1];
    if (!before) return;
    const gap = point.at - before.at > GAP * 1000;
    const last = all.at(-1);
    if (last && last.gap === gap && !gap) last.places.push(point);
    else all.push({ gap, places: [before, point] });
  });
  return all;
}

// Where the bus was at a moment, in between two readings too. isGuess: nothing was heard around then.
export function busAt(points, time) {
  if (!points.length) return null;
  const next = points.findIndex((point) => point.at > time);
  if (next === 0) return { ...points[0], isGuess: false };
  if (next === -1) return { ...points.at(-1), isGuess: time - points.at(-1).at > GAP * 1000 };
  const [a, b] = [points[next - 1], points[next]];
  const part = (time - a.at) / (b.at - a.at);
  return { latitude: a.latitude + (b.latitude - a.latitude) * part, longitude: a.longitude + (b.longitude - a.longitude) * part, heading: b.heading, isGuess: b.at - a.at > GAP * 1000 };
}

// How it stood with each learner at a moment: Map of id -> state. As transport_work_out() does.
export function ridersAt(learners, events, time) {
  const then = events.filter((one) => Date.parse(one.at) <= time);
  const undone = new Set(then.map((one) => one.undoes).filter(Boolean));
  const states = new Map(learners.map((one) => [one.id, one.told ? 'absent' : 'expected']));
  then.forEach((one) => {
    if (one.kind !== 'undo' && !undone.has(one.id)) states.set(one.student_id, { boarded: 'onBoard', alighted: 'dropped', markedAbsent: 'absent' }[one.kind]);
  });
  return states;
}

// From when to when there is something to play.
export function spanOf(trip, points, events) {
  const times = [trip.started_at, trip.ended_at, ...events.map((one) => one.at)].filter(Boolean).map((at) => Date.parse(at)).concat(points.length ? [points[0].at, points.at(-1).at] : []);
  return { from: Math.min(...times), to: Math.max(...times) };
}
