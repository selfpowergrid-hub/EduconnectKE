import { useAsk } from '../ui';
import { get, saveProblem } from './saving';

// Money that was recorded is never deleted. It is made void, with the reason.
//
//   const voidIt = useVoid();
//   const { isDone, problem } = await voidIt({ title, action, body, send: (reason) => supabase.rpc(…) });
//
// Neither of them: the person pressed Cancel.
export function useVoid() {
  const ask = useAsk();
  return async ({ send, ...question }) => {
    const reason = await ask({ danger: true, input: { label: 'Why' }, ...question });
    if (!reason) return {};
    try {
      await get(send(reason));
      return { isDone: true };
    } catch (error) {
      return { problem: saveProblem(error) };
    }
  };
}
