import { useEffect, useRef, useState } from 'react';
import { zoomOf } from '../../lib/busMap';

// The road map under the drawing, moved with it. The library is large, so it is only fetched when a
// map is opened. true once the roads are there: a phone that cannot draw them, or no connection,
// leaves the drawing as it is.
export function useRoads(box, view) {
  const map = useRef(null);
  const wanted = useRef(null);
  const [isThere, setIsThere] = useState(false);
  const has = !!view;
  const latitude = view?.latitude;
  const longitude = view?.longitude;
  const zoom = view && zoomOf(view);
  useEffect(() => {
    if (!has) return;
    wanted.current = { center: [longitude, latitude], zoom };
    map.current?.jumpTo(wanted.current);
  }, [has, latitude, longitude, zoom]);
  useEffect(() => {
    if (!has) return undefined;
    let isGone = false;
    import('./roads')
      .then(({ roadsIn }) => { if (!isGone) map.current = roadsIn(box.current, wanted.current, () => setIsThere(true)); })
      .catch(() => {});
    return () => { isGone = true; map.current?.remove(); map.current = null; setIsThere(false); };
  }, [box, has]);
  return isThere;
}
