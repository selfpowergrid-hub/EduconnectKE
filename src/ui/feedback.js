import { createContext, useContext } from 'react';

// Our own versions of the browser's alert, confirm and prompt. The page has to
// be inside <FeedbackProvider>.
export const FeedbackContext = createContext(null);

function useFeedback() {
  const feedback = useContext(FeedbackContext);
  if (!feedback) throw new Error('Put <FeedbackProvider> around the app first.');
  return feedback;
}

//   const say = useToast();
//   say('Receipt saved');
//   say('The receipt was not saved. Check your internet connection.', 'bad');
export const useToast = () => useFeedback().say;

//   const ask = useAsk();
//   if (!await ask({ title: 'Void this receipt?', action: 'Void receipt', danger: true })) return;
//
//   const reason = await ask({ title: 'Void this receipt?', action: 'Void receipt', input: { label: 'Reason' } });
//   if (reason === null) return;   // they pressed Cancel
export const useAsk = () => useFeedback().ask;
