// A made-up trip of a bus, as its phone would send it: every ten seconds where the bus is, and who
// got on and off. For the sample school and for tests. After the simulator of ShuleRide.
//
//   drive({ half: 'morning', stops, school, start })
//
//   stops   [{ id, latitude, longitude, riders: [id] }], in the order of the morning
//   school  { latitude, longitude }
//   start   the time of the first reading, in milliseconds
//   speed   metres a second, when it is not about 30 km an hour
//   quiet   [from, to]: no readings between these two parts of the trip, such as [0.4, 0.6]
//   away    metres that the bus goes away from its route, half way
//   left    learners who are not marked off at the end
//
// Gives [{ at, point: { latitude, longitude, speed, heading }, events: [{ student_id, kind, stop_id }],
// next: the stop where the bus goes, null for the school, eta: minutes }], one for every ten seconds.

const EVERY = 10; // seconds
const STANDS = 3; // readings at each stop
const DEGREE = 111_320; // metres

const across = (place) => DEGREE * Math.cos((place.latitude * Math.PI) / 180);
export const metres = (a, b) => Math.hypot((b.longitude - a.longitude) * across(a), (b.latitude - a.latitude) * DEGREE);
const bearing = (a, b) => (Math.atan2((b.longitude - a.longitude) * across(a), (b.latitude - a.latitude) * DEGREE) * 180 / Math.PI + 360) % 360;

export function drive({ half = 'morning', stops, school, start, speed = 8.3, quiet = null, away = 0, left = [] }) {
  const isMorning = half === 'morning';
  const places = isMorning ? [...stops, { ...school, id: null }] : [{ ...school, id: null }, ...[...stops].reverse()];
  const everyone = stops.flatMap((stop) => stop.riders || []);
  const steps = [];
  const add = (point, next, eta, events = []) => steps.push({ at: start + steps.length * EVERY * 1000, point, next, eta, events });
  const here = (place) => {
    if (isMorning) return place.id ? (place.riders || []).map((id) => [id, 'boarded']) : everyone.filter((id) => !left.includes(id)).map((id) => [id, 'alighted']);
    return place.id ? (place.riders || []).filter((id) => !left.includes(id)).map((id) => [id, 'alighted']) : everyone.map((id) => [id, 'boarded']);
  };
  places.forEach((place, i) => {
    const events = here(place).map(([student_id, kind]) => ({ student_id, kind, stop_id: place.id }));
    for (let n = 0; n < STANDS; n += 1) add({ latitude: place.latitude, longitude: place.longitude, speed: 0, heading: 0 }, place.id, null, n === 1 ? events : []);
    const to = places[i + 1];
    if (!to) return;
    const far = metres(place, to);
    const many = Math.max(2, Math.round(far / (speed * EVERY)));
    const middle = i === Math.floor((places.length - 1) / 2);
    let last = place;
    for (let n = 1; n < many; n += 1) {
      const part = n / many;
      // A road bends: a little to one side, and further when the bus has to go another way.
      const side = Math.sin(part * Math.PI) * (middle && away ? away : Math.min(180, far / 9) * (i % 2 ? -1 : 1));
      const turn = (bearing(place, to) + 90) * Math.PI / 180;
      const point = {
        latitude: place.latitude + (to.latitude - place.latitude) * part + side * Math.cos(turn) / DEGREE,
        longitude: place.longitude + (to.longitude - place.longitude) * part + side * Math.sin(turn) / across(place),
      };
      add({ ...point, speed, heading: Math.round(bearing(last, point)) }, to.id, Math.max(1, Math.round(metres(point, to) / speed / 60)));
      last = point;
    }
  });
  return quiet ? steps.map((step, i) => (i / steps.length > quiet[0] && i / steps.length < quiet[1] ? { ...step, point: null } : step)) : steps;
}
