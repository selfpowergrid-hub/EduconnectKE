import { useCallback, useState } from 'react';

// How wide an element is, in dots, and again when that changes: const [box, width] = useRoom();
// <div ref={box}>. 0 until it is known.
export function useRoom() {
  const [width, setWidth] = useState(0);
  const box = useCallback((element) => {
    if (!element) return undefined;
    const watch = new ResizeObserver(() => setWidth(element.clientWidth));
    watch.observe(element);
    setWidth(element.clientWidth);
    return () => watch.disconnect();
  }, []);
  return [box, width];
}
