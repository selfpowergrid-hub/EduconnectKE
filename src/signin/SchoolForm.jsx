import { useState } from 'react';
import { yearlyCost } from '../lib/planConfig';
import { Button, Choice, Field, Section } from '../ui';
import { Brand, Trouble } from './Frame';
import { addSchool, Problem } from './requests';
import { useForm } from './useForm';
import './signin.css';

// What is stored for each choice, and how it reads here. department: what it switches on.
const LEVELS = [
  { value: 'Primary & JSS', label: 'Primary and junior secondary', note: 'PP1 to Grade 9' },
  { value: 'Secondary', label: 'Senior secondary', note: 'Grade 10 to 12, Form 3 and 4' },
];
const PARTS = [
  { value: 'Examinations', department: 'academics', label: 'Academics', note: 'Marks, report cards and attendance' },
  { value: 'Accounts', department: 'finance', label: 'Finance', note: 'Fees, receipts, payroll and accounts' },
  { value: 'Library', department: 'library', label: 'Library', note: 'Textbooks, library books and their stock' },
  { value: 'Sports', department: 'sports', label: 'Sports', note: 'Squads, athletes and consent' },
  { value: 'Transport', department: 'transport', label: 'Transport', note: 'School buses, and how day scholars come' },
  { value: 'Stores', department: 'stores', label: 'Stores', note: 'Food, stationery and all that is kept' },
];

// A new school's details, for the person who has just made the admin's sign-in.
// onDone is called when the school is saved.
export default function SchoolForm({ user, onDone, onLeave }) {
  const [learners, setLearners] = useState(0);
  const { busy, problem, submit } = useForm(async (boxes, data) => {
    const parts = data.getAll('parts');
    const departments = PARTS.filter((part) => parts.includes(part.value)).map((part) => part.department);
    if (!departments.length) throw new Problem('Choose at least one part. You can switch the others on later.');
    await addSchool({
      school_name: boxes.name.trim(),
      reg_number: boxes.number.trim(),
      county: boxes.county.trim(),
      sub_county: boxes.subCounty.trim(),
      email: user.email,
      phone: boxes.phone.trim(),
      address: boxes.address.trim(),
      school_type: boxes.level,
      activated_modules: parts,
      departments,
      plan: 'enterprise',
      user_id: user.id,
      total_students: learners,
      subscription_cost: yearlyCost(learners),
    });
    onDone();
  });

  return (
    <div className="ui si-school">
      <header>
        <Brand />
        <Button small onClick={onLeave}>Sign out</Button>
      </header>
      <main>
        <div className="si-head">
          <h1>Your school’s details</h1>
          <p>The logo, the motto and how parents pay come later, in School profile.</p>
        </div>
        <form className="ui-page" onSubmit={submit}>
          <Section title="The school">
            <div className="si-grid">
              <Field label="Name of the school" name="name" defaultValue={user.user_metadata?.school_name} autoComplete="organization" required />
              <Field label="Registration number" name="number" placeholder="MOE/PRI/123" required />
              <Field label="Phone number" name="phone" type="tel" autoComplete="tel" required />
              <Field label="Postal address" name="address" placeholder="P.O. Box 123-00100" />
              <Field label="County" name="county" required />
              <Field label="Sub-county" name="subCounty" />
            </div>
            <p className="si-note">The school’s email address is the one you sign in with: {user.email}</p>
          </Section>

          <Section title="Which grades do you teach?" description="If you teach all of them, choose one now and add the other in School profile.">
            <Choices type="radio" name="level" label="Grades" options={LEVELS} required />
          </Section>

          <Section title="What will you use?">
            <Choices type="checkbox" name="parts" label="Parts of the app" options={PARTS} />
          </Section>

          <Section title="How many learners do you have?">
            <div className="si-grid">
              <Field label="Number of learners" type="number" name="learners" min="1" inputMode="numeric" onChange={(event) => setLearners(Math.round(Number(event.target.value)))} required />
              {learners > 0 && (
                <p className="si-cost">
                  <strong>KES {yearlyCost(learners).toLocaleString('en-KE')} for a year</strong>
                  KES 35 for each of the first 300 learners, then KES 20 each.
                </p>
              )}
            </div>
          </Section>

          <Trouble>{problem}</Trouble>
          <div><Button type="submit" variant="primary" busy={busy}>Finish and open the app</Button></div>
        </form>
      </main>
    </div>
  );
}

const Choices = ({ label, options, ...box }) => (
  <div className="si-grid" role="group" aria-label={label}>
    {options.map(({ value, label: name, note }) => (
      <Choice key={value} value={value} label={name} note={note} {...box} />
    ))}
  </div>
);
