import { useSyncExternalStore } from 'react';

// Whether the page is as narrow as a phone held upright: the same width as in the styles.
// For a page that is built differently there. What only looks different belongs in the styles.
const narrow = window.matchMedia('(max-width: 640px)');
const subscribe = (tell) => {
  narrow.addEventListener('change', tell);
  return () => narrow.removeEventListener('change', tell);
};

export const useIsPhone = () => useSyncExternalStore(subscribe, () => narrow.matches);
