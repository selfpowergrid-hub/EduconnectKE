import { useState } from 'react';
import { NO_ANSWER, Problem, UNKNOWN } from './requests';

// On a bad line an answer may never come. If it does after all, what was asked for still
// happens: the app opens, for example.
const tooLate = () => new Promise((_, reject) => { setTimeout(() => reject(new Problem(NO_ANSWER)), 30000); });

// A form that is sent to the server. send(boxes, data) gets what is in the boxes by their
// names (data: the browser's FormData, for several ticks under one name) and throws a
// Problem when it does not work. The boxes are read only now, because a password manager may
// have filled them in without telling the page.
export function useForm(send) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setProblem('');
    try {
      await Promise.race([send(Object.fromEntries(data), data), tooLate()]);
    } catch (error) {
      if (!(error instanceof Problem)) console.error(error);
      setProblem(error instanceof Problem ? error.message : UNKNOWN);
      form.elements.password?.focus();
      form.elements.password?.select();
    } finally {
      setBusy(false);
    }
  };

  return { busy, problem, submit };
}
