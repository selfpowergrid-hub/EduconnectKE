import { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { inWords } from '../lib/format';
import { supabase } from '../lib/supabase';
import { DEPARTMENTS } from '../modules';
import { modulesOf } from '../modules/roles';
import { Switch, useAsk, useToast } from '../ui';
import { get, saveProblem } from '../lib/saving';
import './Access.css';

const ALWAYS = ['people', 'settings']; // the other modules cannot do without them

// The people who would have nothing left to open without this module.
async function peopleOnlyIn(department, school) {
  const [staff, levels, own] = await Promise.all([
    get(supabase.from('staff').select('id, full_name, app_roles').eq('school_id', school.id).neq('app_roles', '{}').order('full_name')),
    get(supabase.from('role_levels').select('*')),
    get(supabase.from('staff_levels').select('staff_id, department, level').eq('school_id', school.id)),
  ]);
  const having = DEPARTMENTS.map((d) => d.key).filter((key) => ALWAYS.includes(key) || school.departments.includes(key));
  return staff.filter((person) => {
    const modules = modulesOf({ levels, own: own.filter((row) => row.staff_id === person.id), roles: person.app_roles, having });
    return modules.length === 1 && modules[0] === department;
  }).map((person) => person.full_name);
}

// Settings, Modules: what the school uses.
export default function Departments({ school }) {
  const { refresh } = useAuth();
  const say = useToast();
  const ask = useAsk();
  const [busy, setBusy] = useState(null); // the department that is being switched

  const change = async ({ key, label }, on) => {
    setBusy(key);
    try {
      if (!on) {
        const only = await peopleOnlyIn(key, school);
        const sure = await ask({
          title: `Switch off ${label}?`,
          body: `Its card goes away for everyone, and nobody can open it. Nothing in it is deleted: it is all there when you switch it on again.${only.length ? ` ${inWords(only)} will have nothing else to open.` : ''}`,
          action: 'Switch off',
        });
        if (!sure) return;
      }
      const departments = DEPARTMENTS.map((d) => d.key).filter((k) => (k === key ? on : school.departments.includes(k)));
      const saved = await get(supabase.from('school_registrations').update({ departments }).eq('id', school.id).select('id'));
      if (!saved.length) throw new Error('No row was changed.');
      await refresh();
      say(on ? `${label} is on.` : `${label} is off.`);
    } catch (error) {
      say(saveProblem(error), 'bad');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="ui ac-departments">
      {DEPARTMENTS.map((d) => {
        const { key, label, about, icon: Icon } = d;
        return (
          <div key={key} className="ac-department" data-department={key}>
            <span className="ui-link-tile-icon"><Icon size={22} /></span>
            <div><strong>{label}</strong><p>{about}</p></div>
            {ALWAYS.includes(key)
              ? <span className="ac-always">Always on</span>
              : <Switch on={school.departments.includes(key)} label={label} disabled={busy !== null} onChange={(on) => change(d, on)} />}
          </div>
        );
      })}
    </div>
  );
}
