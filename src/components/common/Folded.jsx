import { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useIsPhone } from '../../lib/useIsPhone';
import './Folded.css';

// The choices above a list (class, subject, term...). A phone shows one line with what is
// chosen, and the boxes only when it is pressed, so that the list itself is in sight.
//   chosen             ['Grade 8, English', 'Term 2 2026']: the line, and a smaller one below it
//   isOpen, setIsOpen  only for a page that opens or closes it by itself
export default function Folded({ chosen: [title, note], isOpen: isOpenThere, setIsOpen: setThere, children }) {
  const isPhone = useIsPhone();
  const id = useId();
  const [isOpenHere, setHere] = useState(false);
  const isOpen = isOpenThere ?? isOpenHere;
  const setIsOpen = setThere || setHere;
  if (!isPhone) return children;
  return (
    <div className="fo">
      <button type="button" className="fo-line" aria-expanded={isOpen} aria-controls={id} onClick={() => setIsOpen(!isOpen)}>
        <span><strong>{title}</strong>{note && <span>{note}</span>}</span>
        <span className="fo-change">{isOpen ? 'Close' : 'Change'}<ChevronDown size={18} /></span>
      </button>
      <div id={id} className="fo-inside" hidden={!isOpen}>{children}</div>
    </div>
  );
}
