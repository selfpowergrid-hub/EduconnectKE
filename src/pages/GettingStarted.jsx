import { Check, Circle } from 'lucide-react';
import { Badge, Button, Notice, Section, Waiting } from '../ui';

// The setup guide. Its steps come from the departments (src/modules), and a step is done
// when the school has something in its table.
const GettingStarted = ({ setup, access, schoolConfig, go }) => {
  if (!setup.known) return <div className="ui"><Waiting label="Looking at what is done" rows={8} failed={setup.load.status === 'failed'} onRetry={setup.load.reload} /></div>;
  const isDone = !setup.unfinished;
  return (
    <div className="ui sh-steps">
      {isDone
        ? <Notice tone="good">Everything is set up. You can come back here to change something.</Notice>
        : (
          <div className="sh-steps-progress">
            <p>{setup.done} of {setup.total} steps are done</p>
            <progress value={setup.done} max={setup.total} aria-label="Steps done" />
          </div>
        )}

      {access.departments.filter((d) => d.setup).sort((a, b) => first(a, setup) - first(b, setup)).map((d) => (
        <Section key={d.key} title={d.label}>
          <ol className="sh-steps-list">
            {setup.steps.filter((step) => step.department === d.key).map((step) => (
              <li key={step.id}>
                {step.done ? <Check size={22} className="sh-step-done" /> : <Circle size={22} />}
                <div>
                  <p className="sh-row-label">{step.title} {step.optional && !step.done && <Badge>If you need it</Badge>}</p>
                  <p className="sh-row-about">{step.why}</p>
                </div>
                <Button small variant={step.id === setup.next?.id ? 'primary' : 'secondary'} onClick={() => go(step.page)}>
                  {step.done ? 'Look again' : 'Open'}<span className="sr-only">: {step.title}</span>
                </Button>
              </li>
            ))}
          </ol>
        </Section>
      ))}

      {schoolConfig?.schoolCode && (
        <Section title="Then share your school code">
          <p>Parents type it when they sign in: <strong>{schoolConfig.schoolCode}</strong></p>
        </Section>
      )}
    </div>
  );
};

// The departments in the order of their steps.
const first = (department, setup) => setup.steps.findIndex((step) => step.department === department.key);

export default GettingStarted;
