import { useEffect, useRef, useState } from 'react';
import { between } from '../../lib/busMap';

// The buses, each on its way from where it was shown to where it was last heard from, so that it is
// seen to drive and not to jump. It is shown that much later than it was there.
export function useGlide(buses, time) {
  const [places, setPlaces] = useState({});
  const shown = useRef({});
  const heard = JSON.stringify(buses.map((one) => [one.id, one.latitude, one.longitude]));
  useEffect(() => {
    if (!time) return undefined;
    const from = shown.current;
    const to = JSON.parse(heard);
    const isStill = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let start;
    let frame = requestAnimationFrame(function step(now) {
      start ??= now;
      const part = isStill ? 1 : Math.min(1, (now - start) / time);
      shown.current = Object.fromEntries(to.map(([id, latitude, longitude]) => [id, between(from[id], { latitude, longitude }, part)]));
      setPlaces(shown.current);
      // A bus that stands where it stood needs no more drawing.
      const isThere = to.every(([id, latitude, longitude]) => shown.current[id].latitude === latitude && shown.current[id].longitude === longitude);
      if (part < 1 && !isThere) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [heard, time]);
  return time ? buses.map((one) => ({ ...one, ...places[one.id] })) : buses;
}
