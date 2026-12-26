import { useRef } from 'react';

// The id under which something is sent. The database does nothing twice for one id. So when no
// answer came and the same is sent again, it goes under the same id; when something was changed
// in the meantime, or the last one has arrived, it is new.
//
//   const [idFor, arrived] = useSendId();   p_id: idFor({ day, lines }), and then arrived()
export function useSendId() {
  const last = useRef({});
  const idFor = (content) => {
    const key = JSON.stringify(content);
    if (last.current.key !== key) last.current = { key, id: crypto.randomUUID() };
    return last.current.id;
  };
  return [idFor, () => { last.current = {}; }];
}
