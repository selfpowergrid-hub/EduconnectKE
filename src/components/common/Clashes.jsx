import { Button, Section } from '../../ui';
import './Clashes.css';

// The same thing was entered here and, before it was sent, by someone else. This person knows
// which is right.
//   title     what happened, as a sentence
//   items     [{ id, name, where, mine, theirs }], with mine and theirs as text
//   onChoose  (ids, isMine)
export default function Clashes({ title, items, onChoose }) {
  if (!items.length) return null;
  const all = items.map((one) => one.id);
  return (
    <div role="alert">
      <Section title={title} description="Someone else saved something different while yours was waiting to be sent. Choose which is right.">
        <ul className="ui-lines">
          {items.map((one) => (
            <li key={one.id} className="cl-line">
              <span><strong>{one.name}</strong><span className="ui-small">{one.where}</span></span>
              <span className="cl-two" role="group" aria-label={`${one.name}, ${one.where}`}>
                <Button onClick={() => onChoose([one.id], true)}><span>Yours</span><strong>{one.mine}</strong></Button>
                <Button onClick={() => onChoose([one.id], false)}><span>Saved</span><strong>{one.theirs}</strong></Button>
              </span>
            </li>
          ))}
        </ul>
        {all.length > 1 && (
          <div className="ui-actions">
            <Button small onClick={() => onChoose(all, true)}>Use all of yours</Button>
            <Button small onClick={() => onChoose(all, false)}>Keep all the saved ones</Button>
          </div>
        )}
      </Section>
    </div>
  );
}
