import { useState } from 'react';
import { count } from '../lib/format';
import { supabase } from '../lib/supabase';
import { DEPARTMENTS } from '../modules';
import { levelOf, LEVELS, ROLES } from '../modules/roles';
import { Button, Choice, Dialog, Field, Notice, Section, useToast } from '../ui';
import { get, saveProblem } from '../lib/saving';

// Darker is more.
const shade = (level) => ({ none: 'none', work: 'work', full: 'full' })[level.id] || 'see';
// An administrator always has everything, and only an administrator has Settings. Otherwise
// a school could lock itself out.
const isFixed = (role, department) => role.id === 'admin' || department.key === 'settings';

// What each role may do in each module, as this school has it. Press a cell to change it.
// A phone shows one role at a time.
export default function AccessLevels({ levels, people, school, onSaved }) {
  const [shown, setShown] = useState('teacher'); // on a phone
  const [open, setOpen] = useState({ turn: 0 });
  const isOn = (d) => d.key === 'people' || d.key === 'settings' || school.departments.includes(d.key);
  const how = (role) => people.filter((one) => one.app_roles.includes(role.id)).length;

  return (
    <Section title="What each role may do" description="Press a cell to change it for everyone with that role. Someone with more than one role gets what each of them gives. What you chose for one person comes first.">
      <div className="ac-pick">
        <Field as="select" label="Role" value={shown} onChange={(event) => setShown(event.target.value)}>
          {ROLES.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
        </Field>
      </div>
      <div className="ui-table-scroll">
        <table className="ui-table ac-levels" aria-label="What each role may do">
          <thead>
            <tr>
              <th scope="col">Module</th>
              {ROLES.map((role) => (
                <th key={role.id} scope="col" className={role.id === shown ? 'is-shown' : undefined}>
                  {role.name}<span className="ui-small">{how(role) ? count(how(role), 'person', 'people') : role.id === 'admin' ? 'The school’s own' : 'Nobody'}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {DEPARTMENTS.map((department) => (
              <tr key={department.key}>
                <th scope="row">{department.label}{!isOn(department) && <span className="ui-small">Switched off</span>}</th>
                {ROLES.map((role) => {
                  const level = levelOf(levels, role.id, department.key);
                  const look = `ac-level ac-level-${shade(level)}`;
                  return (
                    <td key={role.id} className={role.id === shown ? 'is-shown' : undefined}>
                      {isFixed(role, department)
                        ? <span className={`${look} ac-fixed`}>{level.name}</span>
                        : (
                          <button
                            type="button" className={look} aria-label={`${role.name} in ${department.label}: ${level.name}. Change`}
                            onClick={() => setOpen({ turn: open.turn + 1, isOpen: true, role, department, level })}
                          >
                            {level.name}
                          </button>
                        )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="ac-note">An administrator always has everything, and only an administrator can open Settings. To let someone do that too, give them the role Administrator.</p>
      {open.role && (
        <LevelDialog
          key={open.turn} open={!!open.isOpen} onClose={() => setOpen((was) => ({ ...was, isOpen: false }))}
          {...{ role: open.role, department: open.department, level: open.level, levels, school, onSaved, holders: how(open.role) }}
        />
      )}
    </Section>
  );
}

function LevelDialog({ open, onClose, role, department, level, levels, school, holders, onSaved }) {
  const say = useToast();
  const [chosen, setChosen] = useState(level.id);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const usual = levelOf(levels.filter((row) => !row.school_id), role.id, department.key);

  const save = async () => {
    if (chosen === level.id) { onClose(); return; }
    setBusy(true);
    setProblem('');
    try {
      await get(supabase.rpc('set_role_level', { p_school_id: school.id, p_role: role.id, p_department: department.key, p_level: chosen }));
      await onSaved();
      say(`Saved. ${holders ? 'They see it when they next open the app.' : `Nobody is ${/^[aeiou]/i.test(role.name) ? 'an' : 'a'} ${role.name.toLowerCase()} yet.`}`);
      onClose();
    } catch (error) {
      setProblem(saveProblem(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open} title={`${role.name} in ${department.label}`} onClose={onClose} onSubmit={save}
      footer={<><Button type="submit" variant="primary" busy={busy}>Save</Button><Button onClick={onClose}>Cancel</Button></>}
    >
      <div className="ui-choices" role="group" aria-label="What they may do">
        {LEVELS[department.key].map(({ id, name, about }) => (
          <Choice
            key={id} type="radio" name="level" value={id} checked={chosen === id} onChange={() => setChosen(id)}
            label={id === usual.id ? `${name} (usual)` : name} note={about}
          />
        ))}
      </div>
      {problem && <Notice tone="bad">{problem}</Notice>}
    </Dialog>
  );
}
