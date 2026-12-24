import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CircleAlert, CircleCheck, X } from 'lucide-react';
import { Button, IconButton } from './Button';
import { Dialog } from './Dialog';
import Field from './Field';
import { FeedbackContext } from './feedback';

const SHOW_FOR = 6000;

// Good news leaves by itself, but waits while someone points at it. Bad news
// stays until it is closed.
function Toast({ toast, onClose }) {
  const [held, setHeld] = useState(false);
  const { id, text, tone } = toast;
  const Icon = tone === 'bad' ? CircleAlert : CircleCheck;

  useEffect(() => {
    if (held || tone === 'bad') return undefined;
    const timer = setTimeout(() => onClose(id), SHOW_FOR);
    return () => clearTimeout(timer);
  }, [held, id, onClose, tone]);

  return (
    <div className="ui-toast" onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
      <Icon size={20} />
      <span>{text}</span>
      <IconButton icon={X} label="Close message" onClick={() => onClose(id)} />
    </div>
  );
}

export default function FeedbackProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [question, setQuestion] = useState(null);
  const [answer, setAnswer] = useState('');
  const lastId = useRef(0);
  const reply = useRef(null);

  const say = useCallback((text, tone = 'good') => {
    lastId.current += 1;
    const toast = { id: lastId.current, text, tone };
    setToasts((shown) => [...shown.slice(-2), toast]);
  }, []);
  const close = useCallback((id) => setToasts((shown) => shown.filter((toast) => toast.id !== id)), []);

  const finish = useCallback((result) => {
    setQuestion(null);
    reply.current?.(result);
    reply.current = null;
  }, []);
  const ask = useCallback((next) => new Promise((resolve) => {
    reply.current?.(null); // a newer question replaces one still on screen
    reply.current = resolve;
    setAnswer('');
    setQuestion(next);
  }), []);

  const value = useMemo(() => ({ say, ask }), [say, ask]);
  const input = question?.input;
  const list = (bad) => toasts.filter((toast) => (toast.tone === 'bad') === bad)
    .map((toast) => <Toast key={toast.id} toast={toast} onClose={close} />);

  return (
    <FeedbackContext.Provider value={value}>
      {children}
      <Dialog
        open={Boolean(question)}
        title={question?.title}
        onClose={() => finish(null)}
        onSubmit={() => finish(input ? answer.trim() : true)}
        footer={(
          <>
            <Button type="submit" variant={question?.danger ? 'danger' : 'primary'} disabled={Boolean(input) && !answer.trim()}>{question?.action || 'Continue'}</Button>
            <Button onClick={() => finish(null)}>Cancel</Button>
          </>
        )}
      >
        {question?.body && <p>{question.body}</p>}
        {input && <Field {...input} value={answer} onChange={(event) => setAnswer(event.target.value)} />}
      </Dialog>
      <div className="ui ui-toasts">
        <div role="status">{list(false)}</div>
        <div role="alert">{list(true)}</div>
      </div>
    </FeedbackContext.Provider>
  );
}
