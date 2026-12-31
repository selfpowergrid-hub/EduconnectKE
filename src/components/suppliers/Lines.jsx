import { Plus, X } from 'lucide-react';
import { kes } from '../../lib/format';
import { changeLine, chooseItem, itemChoices, newLine, totalOf } from '../../lib/purchases';
import { Button, Field, IconButton } from '../../ui';

// What was bought, or is ordered: one line for each thing. wrong: from readLines(). items: those of the
// store, when the school uses Stores.
export function HeadOptions({ heads }) {
  return [['expense', 'Spending'], ['asset', 'Things the school keeps']].map(([type, name]) => {
    const some = heads.filter((one) => one.type === type);
    return some.length > 0 && <optgroup key={type} label={name}>{some.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</optgroup>;
  });
}

export default function Lines({ lines, wrong, heads, items = [], isOptional, onChange }) {
  const choices = itemChoices(items);
  const pick = (line, value) => onChange(lines.map((one) => (one.id === line.id ? chooseItem(one, value, items, (head) => heads.some((other) => other.id === head)) : one)));
  return (
    <div className={`fi-lines${choices.length ? ' has-store' : ''}`}>
      <ol>
        {lines.map((line, i) => {
          const box = (key) => ({ value: line[key], error: wrong[line.id]?.[key], autoComplete: 'off', onChange: (event) => onChange(lines.map((one) => (one.id === line.id ? changeLine(one, { [key]: event.target.value }) : one))) });
          return (
            <li key={line.id} aria-label={`Line ${i + 1}`}>
              {choices.length > 0 && !line.of && (
                <div className="fi-line-store">
                  <Field as="select" label="From the store list" {...box('item')} onChange={(event) => pick(line, event.target.value)}>
                    <option value="">Not kept in the store</option>
                    {choices.map((one) => <option key={one.value} value={one.value}>{one.label}</option>)}
                  </Field>
                </div>
              )}
              <div className="fi-line-what"><Field label="What" placeholder="Such as maize, 90 kg bags" {...box('description')} /></div>
              <div className="fi-line-head"><Field as="select" label={isOptional ? 'Booked on, if you know' : 'Booked on'} {...box('head')}><option value="">{isOptional ? 'Not chosen' : 'Choose'}</option><HeadOptions heads={heads} /></Field></div>
              <Field label="How many" inputMode="decimal" {...box('quantity')} />
              <Field label="Price of one" inputMode="decimal" {...box('price')} />
              <Field label="Amount" inputMode="decimal" {...box('amount')} />
              {lines.length > 1 && <IconButton icon={X} label={`Remove line ${i + 1}`} onClick={() => onChange(lines.filter((one) => one.id !== line.id))} />}
            </li>
          );
        })}
      </ol>
      <div className="fi-lines-foot">
        <Button small icon={Plus} onClick={() => onChange([...lines, newLine({ head: choices.length ? '' : lines.at(-1)?.head || '' })])}>Add a line</Button>
        <p>Together <strong>{kes(totalOf(lines))}</strong></p>
      </div>
    </div>
  );
}
