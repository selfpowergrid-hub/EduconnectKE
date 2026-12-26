import { useEffect } from 'react';
import { useAsk } from '../ui';

// Something on a page is typed or marked, and not saved yet. Before it is lost, the person is
// asked: by the page itself when they choose another class there, by the frame when they go
// to another page (Shell), and by the browser when they close the tab. Only the browser's
// Back button does not ask.
//
//   const mayLeave = useUnsaved(changed);   if (await mayLeave()) setLevel(next);

const pages = new Set();
export const isUnsaved = () => pages.size > 0;

export const LEAVE = { title: 'Leave without saving?', action: 'Leave', danger: true, body: 'What you changed here is not saved yet, and will be lost.' };

export function useUnsaved(changed) {
  const ask = useAsk();
  useEffect(() => {
    if (!changed) return undefined;
    const page = {};
    const warn = (event) => { event.preventDefault(); event.returnValue = ''; };
    pages.add(page);
    window.addEventListener('beforeunload', warn);
    return () => {
      pages.delete(page);
      window.removeEventListener('beforeunload', warn);
    };
  }, [changed]);
  return async () => !changed || ask(LEAVE);
}
