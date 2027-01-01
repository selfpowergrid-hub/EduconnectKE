import { useRef, useState } from 'react';
import { sendOnce } from './feeWork';
import { saveProblem } from './saving';
import { useUnsaved } from './useUnsaved';

// A window with boxes that is saved in one go. What is typed is not lost by closing it, and
// what was sent without an answer is never sent twice.
//
//   const { form, box, set, wrong, busy, isOpen, close, save } = useWindow({ open, start: { amount: '' }, onClose });
//   <Field label="Amount" {...box('amount')} />
//   save({ found: { amount: 'Type the amount.' }, send: () => get(…), find: async () => …, done: async ({ answer, found }) => … })
//
//   found  what is wrong, by box. When something is, nothing is sent
//   find   looks whether it was saved after all (sendOnce). Leave it out when saving the same
//          again changes nothing
//   wrong.save says why it was not saved.   isOpen: it was sent, and no answer came
export function useWindow({ open, start, onClose }) {
  const [form, setForm] = useState(start);
  const [isChanged, setIsChanged] = useState(false);
  const [wrong, setWrong] = useState({});
  const [busy, setBusy] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const isSending = useRef(false); // known at once, also between the two clicks of a double click
  const mayLeave = useUnsaved(open && isChanged);
  const set = (values) => { setForm((was) => ({ ...was, ...values })); setIsChanged(true); setWrong({}); };
  return {
    form, set, wrong, busy, isOpen,
    box: (key) => ({ value: form[key], error: wrong[key], autoComplete: 'off', onChange: (event) => set({ [key]: event.target.value }) }),
    close: async () => { if (!busy && await mayLeave()) onClose(); },
    save: async ({ found = {}, send, find, done }) => {
      if (isSending.current) return;
      setWrong(found);
      if (Object.keys(found).length) return;
      setBusy(true);
      isSending.current = true;
      try {
        await done(find ? await sendOnce({ isOpen, send, find }) : { answer: await send() });
      } catch (error) {
        setIsOpen(!!error.isOpen);
        setWrong({ save: error.isOpen ? error.message : saveProblem(error) });
        setBusy(false);
        isSending.current = false;
      }
    },
  };
}
