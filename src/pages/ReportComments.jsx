import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import ClassSelect from '../components/common/ClassSelect';
import { gradeCodesForSchool, GRADE_CODE_TO_NAME } from '../lib/schoolLevels';
import { gradeScaleFor } from '../lib/results';
import { COMMENT_TOKENS, defaultCommentsForBands } from '../lib/reportComments';
import { get, saveProblem } from '../lib/saving';
import { supabase } from '../lib/supabase';
import { useLoad } from '../lib/useLoad';
import { Button, Field, IconButton, Notice, Section, useAsk, useToast, Waiting } from '../ui';
import './ReportComments.css';

const ROLES = [{ key: 'class_teacher', label: 'Class teacher' }, { key: 'principal', label: 'Principal' }];
const EVERY = 'All'; // the remarks for all classes, as report_comments.level_category has it

const bandsOf = (grades, code) => gradeScaleFor(grades, code).map((row) => row.grade);
// The scales in use, each once: A to E for one class, and EE to BE for another.
function scalesOf(grades, codes) {
  const scales = codes.map((code) => bandsOf(grades, code));
  return scales.filter((bands, i) => scales.findIndex((other) => String(other) === String(bands)) === i);
}

const keyOf = (role, band) => `${role} ${band}`;
// The remarks of one choice on the page: { 'principal A': ['first wording', 'second'] }
function textsOf(rows, scope) {
  const texts = {};
  rows.filter((row) => row.level_category === scope).sort((a, b) => a.variant - b.variant)
    .forEach((row) => { (texts[keyOf(row.role, row.grade_band)] ||= []).push(row.comment); });
  return texts;
}
const filled = (list = []) => list.map((text) => text.trim()).filter(Boolean);
const isSame = (a, b) => JSON.stringify(filled(a)) === JSON.stringify(filled(b));

// Academics, Report comments: the remarks that report cards choose from.
export default function ReportComments({ school }) {
  const [grades, setGrades] = useState([]);
  const [rows, setRows] = useState([]);
  // Saving a page that did not load would put blanks in place of what is stored.
  const load = useLoad(school.id, () => Promise.all([
    get(supabase.from('grading_systems').select('*').eq('school_id', school.id)),
    get(supabase.from('report_comments').select('*').eq('school_id', school.id)),
  ]), ([scale, remarks]) => { setGrades(scale); setRows(remarks); });
  if (load.status !== 'ready') {
    return <div className="ui"><Waiting label="Loading the comments" rows={6} failed={load.status === 'failed'} onRetry={load.reload}>The comments did not load.</Waiting></div>;
  }
  return <Comments {...{ school, grades, rows }} onSaved={setRows} />;
}

function Comments({ school, grades, rows, onSaved }) {
  const say = useToast();
  const ask = useAsk();
  const [scope, setScope] = useState(EVERY);
  const [form, setForm] = useState({}); // what was changed: like textsOf()
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  const saved = textsOf(rows, scope);
  const general = textsOf(rows, EVERY);
  const scales = scope === EVERY ? scalesOf(grades, gradeCodesForSchool(school.schoolType)) : [bandsOf(grades, scope)];
  const bands = [...new Set(scales.flat())];
  const listOf = (key) => form[key] || saved[key] || [];
  const changed = Object.keys(form).filter((key) => !isSame(form[key], saved[key]));
  const set = (key, list) => { setForm((was) => ({ ...was, [key]: list })); setProblem(''); };

  const choose = async (next) => {
    if (changed.length) {
      const sure = await ask({ title: 'Leave without saving?', action: 'Leave them', danger: true, body: 'What you typed here is not saved yet, and will be lost.' });
      if (!sure) return;
    }
    setForm({});
    setProblem('');
    setScope(next);
  };

  // Ready-made remarks, for the empty places only.
  const isEmpty = (key) => !filled(listOf(key)).length;
  const hasEmpty = ROLES.some(({ key: role }) => bands.some((band) => isEmpty(keyOf(role, band))));
  const fillIn = () => {
    const next = {};
    scales.forEach((scale) => {
      const ready = defaultCommentsForBands(scale);
      ROLES.forEach(({ key: role }) => scale.forEach((band) => {
        const key = keyOf(role, band);
        if (isEmpty(key) && !next[key]) next[key] = ready[role][band];
      }));
    });
    setForm((was) => ({ ...was, ...next }));
    setProblem('');
  };

  const save = async (event) => {
    event.preventDefault();
    setBusy(true);
    setProblem('');
    try {
      const places = ROLES.flatMap(({ key: role }) => bands.map((band) => ({ role, band, key: keyOf(role, band) }))).filter(({ key }) => changed.includes(key));
      const wanted = places.flatMap(({ role, band, key }) => filled(form[key]).map((comment, i) => ({
        school_id: school.id, role, grade_band: band, level_category: scope, variant: i + 1, comment,
      })));
      const before = rows.filter((row) => row.level_category === scope && places.some(({ role, band }) => row.role === role && row.grade_band === band));
      // First write, then take away what is left over: if the line drops in between, nothing is lost.
      const written = wanted.length ? await get(supabase.from('report_comments').upsert(wanted, { onConflict: 'school_id,role,grade_band,level_category,variant' }).select()) : [];
      const gone = before.filter((row) => !written.some((one) => one.id === row.id));
      if (gone.length) await get(supabase.from('report_comments').delete().in('id', gone.map((row) => row.id)).select('id'));
      onSaved([...rows.filter((row) => !before.includes(row)), ...written]);
      setForm({});
      say('Saved.');
    } catch (error) {
      setProblem(saveProblem(error));
    } finally {
      setBusy(false);
    }
  };

  const name = GRADE_CODE_TO_NAME[scope];
  return (
    <form className="ui ui-page" data-department="academics" onSubmit={save}>
      <div className="ui-filters">
        <ClassSelect schoolType={school.schoolType} label="For" value={scope} onChange={(event) => choose(event.target.value)}>
          <option value={EVERY}>Every class</option>
        </ClassSelect>
        <Button disabled={!hasEmpty} onClick={fillIn}>Fill in ready-made remarks</Button>
      </div>
      <div className="rc-about">
        <p>{scope === EVERY
          ? 'With several wordings for a grade, each learner gets one of them, and keeps it when the card is printed again.'
          : `Only for ${name}. Where you leave a grade empty, ${name} uses the remark for every class.`}</p>
        <details>
          <summary>Words that fill themselves in</summary>
          <p>Type them in a remark, with the brackets. The report card puts the learner&apos;s own details in their place.</p>
          <dl>{COMMENT_TOKENS.map(([token, about]) => <div key={token}><dt>{token}</dt><dd>{about}</dd></div>)}</dl>
        </details>
      </div>
      {bands.map((band) => (
        <Section key={band} title={`Mean grade ${band}`}>
          <div className="rc-roles">
            {ROLES.map(({ key: role, label }) => {
              const key = keyOf(role, band);
              const list = listOf(key).length ? listOf(key) : [''];
              return (
                <div key={role} className="rc-role">
                  {list.map((text, i) => (
                    <Field
                      key={i} as="textarea" rows={2} label={list.length > 1 ? `${label}, wording ${i + 1}` : label} aria-label={`${label}, ${band}, wording ${i + 1}`} value={text}
                      placeholder={scope === EVERY ? undefined : filled(general[key])[i]}
                      onChange={(event) => set(key, list.map((one, at) => (at === i ? event.target.value : one)))}
                      inside={list.length > 1 && <IconButton icon={X} label={`Remove wording ${i + 1} of ${label}, ${band}`} onClick={() => set(key, list.filter((_, at) => at !== i))} />}
                    />
                  ))}
                  <div><Button small variant="quiet" icon={Plus} onClick={() => set(key, [...list, ''])}>Another wording<span className="sr-only"> for {label}, {band}</span></Button></div>
                </div>
              );
            })}
          </div>
        </Section>
      ))}
      {(changed.length > 0 || problem) && (
        <div className="ui-savebar">
          <Button type="submit" variant="primary" busy={busy}>Save</Button>
          <Button disabled={busy} onClick={() => { setForm({}); setProblem(''); }}>Undo the changes</Button>
          {problem ? <Notice tone="bad">{problem}</Notice> : <span className="ui-warn">Not saved yet</span>}
        </div>
      )}
    </form>
  );
}
