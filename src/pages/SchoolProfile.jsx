import { useRef, useState } from 'react';
import { Copy, ImagePlus } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { smallLogo } from '../lib/imageProcessing';
import { get, saveProblem } from '../lib/saving';
import { levelNamesForSchool } from '../lib/schoolLevels';
import { supabase } from '../lib/supabase';
import { useLoad } from '../lib/useLoad';
import { useUnsaved } from '../lib/useUnsaved';
import { linkForParents } from '../signin/device';
import { Button, Choice, Field, Notice, Section, useToast, Waiting } from '../ui';
import './SchoolProfile.css';

// What is saved on the row of the school (school_registrations), with the name that the
// pages use for it. The rest is in school_information.
const ON_SCHOOL = { schoolName: 'school_name', regNumber: 'reg_number', phone: 'phone', address: 'address', county: 'county', subCounty: 'sub_county' };
const INFORMATION = ['motto', 'vision', 'mission', 'principal_name', 'website', 'next_term_begins', 'logo_url'];

const teachesSenior = (type) => levelNamesForSchool(type).includes('Senior Secondary');
const teachesPrimary = (type) => levelNamesForSchool(type).includes('Primary');
const typeFor = ({ primary, senior }) => (primary && senior ? 'All Levels' : senior ? 'Secondary' : 'Primary & JSS');

const formOf = (school, information) => ({
  ...Object.fromEntries(Object.keys(ON_SCHOOL).map((key) => [key, school[key] || ''])),
  ...Object.fromEntries(INFORMATION.map((key) => [key, information?.[key] || ''])),
  primary: teachesPrimary(school.schoolType),
  senior: teachesSenior(school.schoolType),
});

// Settings, School profile.
export default function SchoolProfile({ school }) {
  const [information, setInformation] = useState(null);
  const load = useLoad(school.id, () => get(supabase.from('school_information').select('*').eq('school_id', school.id).maybeSingle()), setInformation);
  // A form that did not load, once saved, would put blanks in place of what is stored.
  if (load.status !== 'ready') {
    return <div className="ui"><Waiting label="Loading the school profile" rows={6} failed={load.status === 'failed'} onRetry={load.reload}>The school profile did not load.</Waiting></div>;
  }
  return <Profile key={school.id} school={school} information={information} />;
}

function Profile({ school, information }) {
  const { refresh } = useAuth();
  const say = useToast();
  const [saved, setSaved] = useState(() => formOf(school, information));
  const [form, setForm] = useState(saved);
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState({}); // schoolName, levels: beside the box. save: at the end
  const changed = Object.keys(form).filter((key) => form[key] !== saved[key]);
  useUnsaved(changed.length > 0);
  const set = (key, value) => { setForm((was) => ({ ...was, [key]: value })); setWrong({}); };
  const box = (key) => ({ value: form[key], error: wrong[key], onChange: (event) => set(key, event.target.value) });

  const save = async (event) => {
    event.preventDefault();
    const found = {};
    if (!form.schoolName.trim()) found.schoolName = 'The school needs a name.';
    if (!form.primary && !form.senior) found.levels = 'Choose at least one.';
    setWrong(found);
    if (Object.keys(found).length) return;

    setBusy(true);
    try {
      if (changed.some((key) => INFORMATION.includes(key))) {
        const values = Object.fromEntries(INFORMATION.map((key) => [key, form[key].trim() || null]));
        await get(supabase.from('school_information').upsert({ school_id: school.id, ...values }, { onConflict: 'school_id' }).select('id').single());
      }
      const row = Object.fromEntries(changed.filter((key) => ON_SCHOOL[key]).map((key) => [ON_SCHOOL[key], form[key].trim()]));
      if (changed.includes('primary') || changed.includes('senior')) row.school_type = typeFor(form);
      if (Object.keys(row).length) {
        await get(supabase.from('school_registrations').update(row).eq('id', school.id).select('id').single());
        await refresh(); // the name and the levels are used all over the app
      }
      setSaved(form);
      say('Saved.');
    } catch (error) {
      setWrong({ save: saveProblem(error) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="ui ui-page sp-page" onSubmit={save} noValidate>
      <Section title="The school" description="Printed at the top of report cards, receipts and statements.">
        <Logo value={form.logo_url} onChange={(value) => set('logo_url', value)} />
        <div className="ui-form">
          <div className="ui-form-wide"><Field label="Name" {...box('schoolName')} /></div>
          <div className="ui-form-wide"><Field label="Motto" {...box('motto')} /></div>
          <Field label="Name of the principal" {...box('principal_name')} />
          <Field label="Registration number" {...box('regNumber')} />
          <Field label="Vision" {...box('vision')} />
          <Field label="Mission" {...box('mission')} />
        </div>
      </Section>
      <Section title="Contacts">
        <div className="ui-form">
          <Field label="Phone number" type="tel" {...box('phone')} />
          <Field label="Postal address" {...box('address')} />
          <Field label="County" {...box('county')} />
          <Field label="Sub-county" {...box('subCounty')} />
          <Field label="Website" {...box('website')} />
          <Field label="Email address" hint="The school signs in with it, so it cannot be changed here" value={school.email || ''} disabled />
        </div>
      </Section>
      <Section title="Terms and levels">
        <div className="ui-form">
          <Field label="Next term begins" hint="Printed on report cards" type="date" {...box('next_term_begins')} />
        </div>
        <div className="ui-choices sp-levels" role="group" aria-label="Levels that the school teaches">
          <Choice type="checkbox" checked={form.primary} onChange={(event) => set('primary', event.target.checked)} label="Primary and junior secondary" note="PP1 to Grade 9" />
          <Choice type="checkbox" checked={form.senior} onChange={(event) => set('senior', event.target.checked)} label="Senior secondary" note="Grades 10 to 12, and Forms 3 and 4" />
        </div>
        {wrong.levels && <Notice tone="bad">{wrong.levels}</Notice>}
        {((saved.primary && !form.primary) || (saved.senior && !form.senior)) && !wrong.levels && (
          <Notice tone="warn">The classes of this level will be missing from every list. Nothing is deleted: it all comes back when you choose the level again.</Notice>
        )}
      </Section>
      <Section title="School code" description="It never changes. Parents type it when they sign in, or open the link, which has it already.">
        <SchoolCode code={school.schoolCode} />
      </Section>
      {(changed.length > 0 || wrong.save) && (
        <div className="ui-savebar">
          <Button type="submit" variant="primary" busy={busy}>Save</Button>
          <Button disabled={busy} onClick={() => { setForm(saved); setWrong({}); }}>Undo the changes</Button>
          {wrong.save ? <Notice tone="bad">{wrong.save}</Notice> : <span className="ui-warn">Not saved yet</span>}
        </div>
      )}
    </form>
  );
}

function Logo({ value, onChange }) {
  const file = useRef(null);
  const [problem, setProblem] = useState('');
  const choose = async (chosen) => {
    if (!chosen) return;
    setProblem('');
    try {
      onChange(await smallLogo(chosen));
    } catch (error) {
      console.error('The logo could not be read:', error);
      setProblem('This file could not be read as a picture. Try a PNG or JPG file.');
    }
  };
  return (
    <div className="sp-logo" onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); choose(event.dataTransfer.files[0]); }}>
      {value ? <img src={value} alt="Logo of the school" /> : <span className="sp-no-logo"><ImagePlus size={30} strokeWidth={1.6} /></span>}
      <div>
        <div className="ui-actions">
          <Button small onClick={() => file.current.click()}>{value ? 'Change the logo' : 'Add the logo'}</Button>
          {value && <Button small variant="quiet" onClick={() => onChange('')}>Remove it</Button>}
        </div>
        <p className="ui-lead">PNG or JPG. It is made small enough by itself.</p>
        {problem && <Notice tone="bad">{problem}</Notice>}
      </div>
      <input ref={file} type="file" accept="image/*" hidden onChange={(event) => { choose(event.target.files[0]); event.target.value = ''; }} />
    </div>
  );
}

function SchoolCode({ code }) {
  const say = useToast();
  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      say('Copied.');
    } catch {
      say('It could not be copied. Select it and copy it yourself.', 'bad');
    }
  };
  if (!code) return <Notice tone="warn">This school has no code yet.</Notice>;
  const link = linkForParents(code);
  return (
    <>
      <div className="sp-code"><strong>{code}</strong><Button small icon={Copy} onClick={() => copy(code)}>Copy</Button></div>
      <div className="sp-code"><span className="ui-breaks">{link}</span><Button small icon={Copy} onClick={() => copy(link)}>Copy the link for parents</Button></div>
    </>
  );
}
