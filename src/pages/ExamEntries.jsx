import { useState, useEffect, useMemo, useSyncExternalStore } from 'react';
import { supabase } from '../lib/supabase';
import { LEVELS, GRADE_NAME_TO_CODE, GRADE_CODE_TO_NAME, gradesByLevelForSchool } from '../lib/schoolLevels';
import { answer, answers, together, useLoad } from '../lib/useLoad';
import { useWanted } from '../lib/useWanted';
import { termNow } from '../lib/format';
import { boxOf, draftKey, dropRefused, forgetSent, getDrafts, markFrom, markIn, openDrafts, placeOf, saveMarks, settleOld, subscribe, typeMark } from '../lib/markDrafts';
import { LoadNotice } from '../components/common/Loading';
import { defaultGradesFor } from '../data/mockData';

const activeColor = "#D4AF37";
const labelStyle = { display: "block", fontSize: 10, fontWeight: 800, color: "#2a2421", marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.05em" };
const inputStyle = { width: "100%", padding: "8px 12px", borderRadius: 8, border: "1px solid #e6dfd8", fontSize: 13, background: "#fff", outline: "none", transition: "all 0.2s ease" };
const cardStyle = { background: "#fff", borderRadius: 12, border: "1px solid #e6dfd8", boxShadow: "0 10px 25px -5px rgba(0,0,0,0.05)" };
const filtersStyle = { ...cardStyle, display: "flex", flexWrap: "wrap", gap: 10, padding: "16px 20px", alignItems: "flex-end" };
const tableStyle = { width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: 13 };
const headStyle = { padding: "8px 12px", borderRight: "1px solid #e6dfd8", color: "#2a2421", fontWeight: 700 };
const cellStyle = { padding: "4px 12px", borderRight: "1px solid #e6dfd8", fontWeight: 700 };
const troubleStyle = { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "4px 12px", background: "#FFF4E5", border: "1px solid #FFB020", borderRadius: 8, padding: "3px 4px 3px 12px", fontSize: 12.5, fontWeight: 600, color: "#8A4B00" };
const troubleButton = { padding: "5px 14px", borderRadius: 6, border: "1px solid #B84A00", background: "#B84A00", color: "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap" };
const removeButton = { ...troubleButton, background: "#fff", color: "#8A4B00" };

// Something that needs attention, with what can be done about it: [name, action], ...
const Trouble = ({ children, title, busy, actions }) => (
  <div style={troubleStyle} title={title}>
    <span style={{ flex: "1 1 200px" }}>{children}</span>
    <span style={{ display: "flex", gap: 6, marginLeft: "auto" }}>
      {actions.map(([name, act], i) => <button key={name} type="button" onClick={act} disabled={busy} style={i ? removeButton : troubleButton}>{name}</button>)}
    </span>
  </div>
);

// A list to choose from, with its name above it. share: how wide it is beside the others.
const Choice = ({ label, value, onChange, share = 1, children }) => (
  <label style={{ flex: `${share} 1 ${110 * share}px`, minWidth: 0, display: "flex", flexDirection: "column", gap: 6 }}>
    <span style={labelStyle}>{label}</span>
    <select value={value} onChange={(e) => onChange(e.target.value)} style={inputStyle}>{children}</select>
  </label>
);

const nameOf = (s) => `${s.first_name || ''} ${s.last_name || ''}`.trim();

// By admission number or by name, so that the page can follow the order of a teacher's
// own mark sheet.
function inOrder(students, { key, dir }) {
  const way = dir === 'asc' ? 1 : -1;
  return [...students].sort((a, b) => {
    if (key === 'name') return nameOf(a).toLowerCase().localeCompare(nameOf(b).toLowerCase()) * way;
    const ax = String(a.adm_no ?? ''), bx = String(b.adm_no ?? '');
    const an = parseInt(ax, 10), bn = parseInt(bx, 10);
    if (!isNaN(an) && !isNaN(bn) && an !== bn) return (an - bn) * way;
    return ax.localeCompare(bx, undefined, { numeric: true }) * way;
  });
}

// Arrow keys and Enter move between the boxes.
function moveFrom(e, row, col, rows, cols) {
  const step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], Enter: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
  if (!step) return;
  const [r, c] = [row + step[0], col + step[1]];
  if (r < 0 || r >= rows || c < 0 || c >= cols) return;
  e.preventDefault();
  document.getElementById(`cell-${r}-${c}`)?.focus();
}

const ExamEntries = ({ schoolConfig, examsList, examsStatus, onReloadExams, access, focusMode, setFocusMode }) => {
  // Only what is given to them, or the marks of every class.
  const isTeacher = !access.can('academics.edit');
  const given = useMemo(() => access.classes.filter(c => c.subject_id), [access]);
  const schoolId = schoolConfig?.id;
  // What has been typed and is not saved yet (lib/markDrafts).
  const { drafts, waiting, sent, refused, saving, offline, old } = useSyncExternalStore(subscribe, getDrafts);

  // What was picked. If a class does not have it, such as a subject of another class,
  // the first one it does have is used.
  const [thisYear] = useState(() => new Date().getFullYear());
  const [picked, setPicked] = useState(() => ({ stream: 'All', term: termNow(), year: thisYear }));
  const pick = (choice) => setPicked(now => ({ ...now, ...choice }));
  const { term, year } = picked;
  const [viewMode, setViewMode] = useState("class"); // "class" or "student"
  const [learnerId, setLearnerId] = useState('');
  const [studentSearch, setStudentSearch] = useState("");
  const [entrySort, setEntrySort] = useState({ key: 'adm', dir: 'asc' });
  const [filterBarHidden, setFilterBarHidden] = useState(false);
  const [rowHeight, setRowHeight] = useState(28);

  // ------------------------------------------------- the class and the subject

  // A teacher chooses from the classes given to them in Teacher Allocations.
  const classes = useMemo(() => {
    if (!isTeacher) return gradesByLevelForSchool(schoolConfig?.schoolType);
    const mine = given.map(a => GRADE_CODE_TO_NAME[a.level_id]);
    return Object.fromEntries(Object.entries(LEVELS).map(([name, grades]) => [name, grades.filter(g => mine.includes(g))]).filter(([, grades]) => grades.length));
  }, [isTeacher, given, schoolConfig?.schoolType]);
  // One mark list, opened from Home or the overview.
  const [wanted, opened] = useWanted('grade');
  if (wanted) {
    opened();
    setViewMode('class');
    pick({
      level: Object.keys(classes).find(name => classes[name].includes(wanted.grade)), grade: wanted.grade,
      subject: wanted.subject, stream: wanted.stream || 'All', term: wanted.term || term,
    });
  }
  const level = classes[picked.level] ? picked.level : Object.keys(classes)[0];
  const grades = classes[level] || [];
  const grade = grades.includes(picked.grade) ? picked.grade : grades[0];
  const levelId = GRADE_NAME_TO_CODE[grade];
  const exams = examsList.filter(e => e.term === term && e.level_id === levelId);

  const [school, setSchool] = useState({ subjects: [], scales: [], streams: [] });
  const schoolLoad = useLoad(schoolId || null, () => answers({
    subjects: supabase.from('subjects').select('*').eq('school_id', schoolId),
    scales: supabase.from('grading_systems').select('*').eq('school_id', schoolId),
    streams: supabase.from('streams').select('*').eq('school_id', schoolId),
  }), ({ subjects, scales, streams }) => setSchool({ subjects: subjects || [], scales: scales || [], streams: streams || [] }));

  const [students, setStudents] = useState([]);
  const rosterLoad = useLoad(schoolId && levelId ? `${schoolId} ${levelId}` : null, () => answer(
    supabase.from('students').select('id, adm_no, first_name, last_name, stream_id').eq('school_id', schoolId).eq('level_id', levelId)
  ), rows => setStudents(rows || []));
  const classLoad = together(schoolLoad, rosterLoad);

  // The same subject name exists in several classes, so a subject always goes with its class.
  const own = isTeacher ? given.filter(a => a.level_id === levelId) : null;
  const subjects = school.subjects.filter(s => s.level_category === levelId && (!own || own.some(a => a.subject_id === s.id)));
  const subject = subjects.find(s => s.name === picked.subject) || subjects[0] || null;

  // A teacher may have this subject in some streams only. The database refuses marks for
  // the others, so those learners are not shown. No stream in an allocation means all of them.
  const ownHere = own?.filter(a => a.subject_id === subject?.id);
  const everyStream = !own || ownHere.some(a => !a.stream_id);
  const streams = everyStream ? school.streams : school.streams.filter(s => ownHere.some(a => a.stream_id === s.id));
  const offerAll = everyStream || streams.length > 1;
  const stream = streams.some(s => s.id === picked.stream) ? picked.stream : offerAll ? 'All' : streams[0]?.id;

  const wholeClass = useMemo(() => inOrder(students, entrySort), [students, entrySort]);
  const roster = rosterLoad.status !== 'ready' ? []
    : viewMode === 'student' ? wholeClass
    : wholeClass.filter(s => (stream === 'All' ? everyStream || streams.some(x => x.id === s.stream_id) : s.stream_id === stream));
  const learner = viewMode === 'student' ? roster.find(s => s.id === learnerId) : null;

  // ------------------------------------------------------------------ the marks

  // The saved marks of the class in one subject, or of one learner in all subjects.
  const [saved, setSaved] = useState({}); // by boxOf()
  const examIds = exams.map(e => e.id);
  const asked = viewMode === 'student' ? learner && `learner ${learner.id}` : subject && `subject ${subject.id}`;
  const marksKey = asked && examIds.length ? [asked, year, ...examIds].join(' ') : null;
  const marksLoad = useLoad(marksKey, async () => {
    forgetSent();
    const marks = () => supabase.from('marks').select('*').eq('year', year);
    if (learner) return answer(marks().eq('student_id', learner.id).in('exam_id', examIds));
    // One question for each exam: together, the exams of a big class are too many rows for one answer.
    const parts = await Promise.all(examIds.map(id => answer(marks().eq('subject_id', subject.id).eq('exam_id', id))));
    return parts.flatMap(rows => rows || []);
  }, rows => setSaved(Object.fromEntries((rows || []).map(m => [boxOf(m.subject_id, m.student_id, m.exam_id, year), markIn(m)]))));
  const loaded = marksLoad.status === 'ready';

  const placeFor = (subjectId) => ({ grade, term, subject: subjectId, year });
  const before = useMemo(() => Object.fromEntries(old.map(m => [m.box, m.mark])), [old]);
  // The mark in a box: typed, else just saved, else from before, else loaded. undefined: not known (yet).
  const markAt = (subjectId, studentId, examId) => {
    const box = boxOf(subjectId, studentId, examId, year);
    return drafts[draftKey(schoolId, placeFor(subjectId))]?.[studentId]?.[examId] ?? sent[box] ?? before[box] ?? (loaded ? saved[box] ?? '' : undefined);
  };

  useEffect(() => {
    if (examsStatus === 'ready') openDrafts(schoolId, examsList);
  }, [examsStatus, schoolId, examsList]);

  // Going to another class, or leaving the page: save now instead of in a few seconds.
  useEffect(() => () => { saveMarks(); }, [marksKey]);

  const unsaved = waiting.length > 0;
  useEffect(() => {
    if (!unsaved) return undefined;
    const ask = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [unsaved]);

  const syncNow = async () => {
    await saveMarks(true);
    const now = getDrafts();
    if (now.offline) alert('The marks could not be sent. Check your internet connection. They are kept on this device, and the app tries again by itself.');
    else if (Object.keys(now.refused).length) alert(`Some marks could not be saved: ${Object.values(now.refused)[0].reason}`);
    else alert('Marks saved successfully!');
  };

  // The school's own scale for this class, as on the marksheets and report cards.
  const scale = useMemo(() => {
    let bands = school.scales.filter(g => g.school_grade === grade);
    if (!bands.length) bands = school.scales.filter(g => g.school_level === level && (g.school_grade === 'All' || !g.school_grade));
    if (!bands.length) bands = school.scales.filter(g => g.school_level === level);
    if (!bands.length) bands = defaultGradesFor(grade);
    return [...bands].sort((a, b) => (b.min_score || 0) - (a.min_score || 0));
  }, [school.scales, grade, level]);

  // The weighted average and grade, or null while there is no mark to work with. X and Y
  // are not marks: they add nothing.
  const resultFor = (subjectId, studentId) => {
    const marks = exams.map(exam => markAt(subjectId, studentId, exam.id));
    if (!loaded || !marks.some(m => typeof m === 'number')) return null;
    const total = exams.reduce((sum, exam, i) => {
      if (typeof marks[i] !== 'number') return sum;
      const pct = (marks[i] / (exam.total_marks || 100)) * 100;
      return sum + pct * ((exam.weight || 0) / 100);
    }, 0);
    const band = scale.find(g => total >= (g.min_score || 0));
    const { color, bg } = defaultGradesFor(grade).find(g => total >= g.min_score) || {};
    return { average: `${Math.round(total)}%`, grade: band?.grade || '-', color: band?.color || color, bg: band?.bg || bg };
  };

  // ------------------------------------------------------------------ on screen

  if (examsStatus !== 'ready') return <LoadNotice load={{ status: examsStatus, reload: onReloadExams }} />;
  if (!grade) return <div style={{ ...cardStyle, padding: 40, textAlign: "center", color: "#4A4A6A", fontSize: 13 }}>No classes have been given to you yet. The school office can do that in Teacher allocation.</div>;

  const sortBy = (key) => setEntrySort(s => ({ key, dir: s.key === key && s.dir === 'asc' ? 'desc' : 'asc' }));
  const sortArrow = (key) => <span style={{ fontSize: 10 }}>{entrySort.key === key ? (entrySort.dir === 'asc' ? ' ▲' : ' ▼') : ' ⇅'}</span>;
  const sortHead = (key) => ({ ...headStyle, color: entrySort.key === key ? activeColor : "#2a2421", cursor: "pointer", userSelect: "none", whiteSpace: "nowrap" });

  const chooseClass = (
    <>
      <Choice label="Level" share={1.4} value={level} onChange={(v) => pick({ level: v })}>{Object.keys(classes).map(l => <option key={l}>{l}</option>)}</Choice>
      <Choice label="Grade" value={grade} onChange={(v) => pick({ grade: v })}>{grades.map(g => <option key={g}>{g}</option>)}</Choice>
    </>
  );
  const chooseTerm = (
    <>
      <Choice label="Term" value={term} onChange={(v) => pick({ term: v })}><option>Term 1</option><option>Term 2</option><option>Term 3</option></Choice>
      <Choice label="Year" share={0.9} value={year} onChange={(v) => pick({ year: Number(v) })}>{Array.from({ length: thisYear - 2023 }, (_, i) => 2024 + i).map(y => <option key={y}>{y}</option>)}</Choice>
    </>
  );

  const syncButton = (style) => (
    <button
      type="button"
      onClick={syncNow}
      disabled={saving || !unsaved}
      style={{
        border: "none", borderRadius: 8, color: "#fff", fontWeight: 700, transition: "all 0.2s ease", whiteSpace: "nowrap",
        background: unsaved ? "#D35400" : "#2a2421", boxShadow: unsaved ? "0 4px 12px rgba(211,84,0,0.3)" : "none",
        cursor: saving || !unsaved ? "not-allowed" : "pointer", opacity: saving || !unsaved ? 0.7 : 1, ...style
      }}
    >
      {saving ? "⌛ Saving..." : unsaved ? "⚠️ Sync to Cloud" : old.length ? "Marks to check" : "✓ All Synced"}
    </button>
  );

  // One line above the marks for what is going on. It has its own space, so the boxes do
  // not move under somebody's fingers when a message comes.
  const classOf = (key) => {
    const at = placeOf(key);
    return `${at.grade} ${school.subjects.find(s => s.id === at.subject)?.name || ''}, ${at.term} ${at.year}`;
  };
  const refusals = Object.values(refused);
  const count = (marks) => (marks.length === 1 ? '1 mark' : `${marks.length} marks`);
  const sync = [saving ? "⌛ Syncing..." : "🔄 Sync Now", syncNow];
  const remove = (marks, act) => ["Remove", () => {
    if (window.confirm(`Remove ${count(marks)} from this device? What was typed is not saved anywhere else.`)) act();
  }];
  const statusLine = (
    <div role="status" style={{ flex: viewMode === "student" ? "none" : "1 1 300px", minHeight: 36, display: "flex", flexDirection: "column", justifyContent: "center", gap: 6, margin: viewMode === "student" ? "-8px 0" : 0 }}>
      {offline && unsaved && (
        <Trouble busy={saving} actions={[sync]}>
          You have {waiting.length} unsaved {waiting.length === 1 ? 'class' : 'classes'} on this device. {waiting.length === 1 ? 'It' : 'They'} will be sent when the connection is back.
        </Trouble>
      )}
      {refusals.length > 0 && (
        <Trouble busy={saving} title={refusals[0].reason} actions={[sync, remove(refusals, dropRefused)]}>
          {count(refusals)} could not be saved: {[...new Set(refusals.map(r => classOf(r.key)))].join('; ')}. The learner may have changed class, or the subject may have been given to someone else.
        </Trouble>
      )}
      {[...new Set(old.map(m => m.key))].map(key => {
        const marks = old.filter(m => m.key === key);
        return (
          <Trouble key={key} busy={saving} actions={[["Save", () => settleOld(key, true)], remove(marks, () => settleOld(key, false))]}>
            {classOf(key)}: {count(marks)} typed on this device before the app was updated {marks.length === 1 ? 'was' : 'were'} never saved. Check the pink {marks.length === 1 ? 'box' : 'boxes'} in that class, then choose.
          </Trouble>
        );
      })}
      {marksLoad.status === 'failed' && (
        <Trouble actions={[["Try again", marksLoad.reload]]}>
          The saved marks did not load. You can still type, and what you type is saved. A box with ? may already have a mark.
        </Trouble>
      )}
      {marksKey && marksLoad.status === 'loading' && <span style={{ fontSize: 12, color: "#6B6F87" }}>Loading the saved marks…</span>}
    </div>
  );

  const examHeads = (
    <>
      {exams.map(exam => (
        <th key={exam.id} style={{ ...headStyle, textAlign: "center", width: 120 }}>
          <div style={{ fontSize: 10, color: "#8a8fa8", textTransform: "uppercase", letterSpacing: "0.05em" }}>{exam.name}</div>
          <div style={{ fontWeight: 700, color: "#2a2421" }}>Out of {exam.total_marks || 100}</div>
          <div style={{ fontSize: 10, color: "#8a8fa8", fontWeight: 600 }}>· weight {exam.weight || 0}%</div>
        </th>
      ))}
      <th style={{ ...headStyle, textAlign: "center", background: "#f5f2eb", width: 100 }}>AVG %</th>
      <th style={{ ...headStyle, borderRight: "none", textAlign: "center", background: "#f5f2eb", width: 100 }}>GRADE</th>
    </>
  );

  // The boxes, average and grade of one learner in one subject.
  const markCells = (subjectId, student, row, rows) => {
    const result = resultFor(subjectId, student.id);
    return (
      <>
        {exams.map((exam, col) => {
          const mark = markAt(subjectId, student.id, exam.id);
          const box = boxOf(subjectId, student.id, exam.id, year);
          return (
            <td key={exam.id} style={{ padding: 0, borderRight: "1px solid #e6dfd8" }}>
              <input
                id={`cell-${row}-${col}`}
                type="text"
                inputMode="numeric"
                className="marks-input"
                autoComplete="off"
                aria-label={`${nameOf(student)}, ${exam.name}`}
                value={mark ?? ''}
                placeholder={mark !== undefined ? undefined : marksLoad.status === 'failed' ? '?' : '…'}
                onFocus={(e) => e.target.select()}
                onChange={(e) => {
                  const typed = markFrom(e.target.value, exam.total_marks || 100);
                  if (typed !== null) typeMark(placeFor(subjectId), student.id, exam.id, typed, loaded);
                }}
                onKeyDown={(e) => moveFrom(e, row, col, rows, exams.length)}
                style={{
                  width: "100%", height: `${rowHeight}px`, border: "none", padding: "0 8px", margin: 0, boxSizing: "border-box", textAlign: "center",
                  fontSize: 13, fontWeight: 700, outline: "none", color: activeColor,
                  background: refused[box] || box in before ? "#FDEDEC" : "transparent"
                }}
              />
            </td>
          );
        })}
        <td style={{ ...cellStyle, textAlign: "center", background: "#f5f2eb", color: "#2a2421" }}>{result?.average}</td>
        <td style={{ ...cellStyle, borderRight: "none", textAlign: "center", background: result?.bg || "transparent", color: result?.color }}>{result?.grade}</td>
      </>
    );
  };

  const add = (where) => (isTeacher ? 'The school office can add them.' : `Add them in ${where}.`);
  const empty = !subjects.length ? `No subjects for ${grade} yet. ${add('Subjects')}`
    : !exams.length ? `No exams for ${grade} in ${term} yet. ${add('Exams')}`
    : !roster.length ? 'No students found for this selection.' : '';
  const emptyRow = empty && <tr><td colSpan={exams.length + 4} style={{ padding: 40, textAlign: "center", color: "#6B6F87" }}>{empty}</td></tr>;
  const striped = (i) => ({ borderBottom: "1px solid #e6dfd8", background: i % 2 === 0 ? "#fff" : "#fafafa" });

  const q = studentSearch.toLowerCase();
  const found = roster.filter(s => `${s.adm_no ?? ''} ${nameOf(s)}`.toLowerCase().includes(q));

  return (
    <div style={{ paddingBottom: 40 }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        {/* View Mode Toggle (not for teachers — by-student view aggregates across all subjects) */}
        {!isTeacher && (
          <div className="ee-toggle" style={{ display: "flex", gap: 0, borderRadius: 8, overflow: "hidden", border: "1px solid #e6dfd8", alignSelf: "flex-start" }}>
            {[["class", "📋 Class View"], ["student", "👤 Student View"]].map(([mode, label], i) => (
              <button key={mode} type="button" onClick={() => setViewMode(mode)} style={{
                padding: "8px 20px", fontSize: 12, fontWeight: 700, border: "none", cursor: "pointer", borderLeft: i ? "1px solid #e6dfd8" : "none",
                background: viewMode === mode ? activeColor : "#fff", color: viewMode === mode ? "#fff" : "#2a2421", transition: "all 0.2s ease"
              }}>{label}</button>
            ))}
          </div>
        )}

        {viewMode === "class" && (<>
          {/* Focus + filter-bar toggles */}
          <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 8, marginBottom: 8 }}>
            {filterBarHidden && syncButton({ padding: "6px 14px", borderRadius: 6, fontSize: 11 })}
            {focusMode && (
              <button
                type="button"
                onClick={() => setFilterBarHidden(v => !v)}
                style={{ padding: "6px 12px", borderRadius: 6, border: "1px solid #e6dfd8", background: "#fff", color: "#2a2421", fontSize: 11, fontWeight: 700, cursor: "pointer" }}
                title={filterBarHidden ? "Show filters" : "Hide filters for more screen space"}
              >
                {filterBarHidden ? "▼ Show Filters" : "▲ Hide Filters"}
              </button>
            )}
            {!focusMode ? (
              <button
                type="button"
                onClick={() => setFocusMode?.(true)}
                style={{ padding: "6px 14px", borderRadius: 6, border: "1px solid #1B6B3A", background: "#fff", color: "#1B6B3A", fontSize: 11, fontWeight: 700, cursor: "pointer" }}
                title="Hide the menu, so that more of the class fits on the screen"
              >
                🪟 Focus Mode
              </button>
            ) : (
              <button
                type="button"
                onClick={() => { setFocusMode?.(false); setFilterBarHidden(false); }}
                style={{ padding: "6px 14px", borderRadius: 6, border: "1px solid #C0392B", background: "#fff", color: "#C0392B", fontSize: 11, fontWeight: 700, cursor: "pointer" }}
              >
                ✕ Exit Focus
              </button>
            )}
          </div>

          {!filterBarHidden && (
            <div className="ee-filters" style={filtersStyle}>
              {chooseClass}
              <Choice label="Stream" value={stream} onChange={(v) => pick({ stream: v })}>
                {offerAll && <option value="All">All Streams</option>}
                {streams.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </Choice>
              {chooseTerm}
              <Choice label="Subject" share={1.4} value={subject?.name} onChange={(v) => pick({ subject: v })}>{subjects.map(s => <option key={s.id}>{s.name}</option>)}</Choice>
              {syncButton({ flex: "1 1 140px", height: 36, fontSize: 12 })}
            </div>
          )}

          <div className="ee-toolbar" style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", flexWrap: "wrap", gap: 12, padding: "0 4px", marginTop: -4 }}>
            {statusLine}
            <label style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 12, fontWeight: 600, color: "#8a8fa8", textTransform: "uppercase", letterSpacing: "0.05em" }}>
              Row Spacing
              <input
                type="range"
                min="24"
                max="56"
                value={rowHeight}
                onChange={(e) => setRowHeight(parseInt(e.target.value))}
                style={{ width: 120, height: 4, cursor: "pointer", accentColor: activeColor, padding: 0 }}
              />
            </label>
          </div>

          {/* Marks Entry Spreadsheet: one subject, a row for each learner */}
          <div className="table-container" style={{ ...cardStyle, overflowX: "auto", overflowY: "hidden" }}>
            {classLoad.status !== 'ready' ? <LoadNotice load={classLoad} /> : (
              <table style={tableStyle}>
                <thead style={{ background: "#fafafa", borderBottom: "1px solid #e6dfd8" }}>
                  <tr>
                    <th className="sticky-col sticky-left-0" onClick={() => sortBy('adm')} title="Sort by admission number" style={{ ...sortHead('adm'), width: 80 }}>ADM NO{sortArrow('adm')}</th>
                    <th className="sticky-col sticky-left-1" onClick={() => sortBy('name')} title="Sort by student name" style={{ ...sortHead('name'), minWidth: 150 }}>STUDENT NAME{sortArrow('name')}</th>
                    {examHeads}
                  </tr>
                </thead>
                <tbody>
                  {emptyRow || roster.map((s, i) => (
                    <tr key={s.id} style={striped(i)}>
                      <td className="sticky-col sticky-left-0" style={{ ...cellStyle, color: activeColor }}>{s.adm_no}</td>
                      <td className="sticky-col sticky-left-1" style={{ ...cellStyle, fontWeight: 600, color: "#2a2421" }}>{nameOf(s)}</td>
                      {markCells(subject.id, s, i, roster.length)}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>)}

        {viewMode === "student" && (<>
          <div className="ee-filters" style={filtersStyle}>
            {chooseClass}
            {chooseTerm}
            {syncButton({ flex: "1 1 140px", height: 36, fontSize: 12 })}
          </div>

          {/* Student Selector */}
          <div style={{ ...cardStyle, padding: "16px 20px" }}>
            <label htmlFor="ee-search" style={labelStyle}>Search Student (ADM No or Name)</label>
            <div className="ee-student-search" style={{ display: "flex", gap: 10, alignItems: "center" }}>
              <input
                id="ee-search" type="text" placeholder="Type ADM number or student name..."
                value={studentSearch} onChange={(e) => setStudentSearch(e.target.value)}
                style={{ ...inputStyle, flex: 1 }}
              />
              <select aria-label="Student" value={learner?.id || ""} onChange={(e) => setLearnerId(e.target.value)} style={{ ...inputStyle, flex: 1 }}>
                <option value="">— Select Student —</option>
                {found.map(s => <option key={s.id} value={s.id}>{s.adm_no} — {nameOf(s)}</option>)}
              </select>
            </div>
            {learner && (
              <div className="ee-student-info" style={{ marginTop: 12, display: "flex", gap: 24, fontSize: 13, color: "#2a2421" }}>
                <span><strong>ADM:</strong> {learner.adm_no}</span>
                <span><strong>Name:</strong> {nameOf(learner)}</span>
                <span><strong>Grade:</strong> {grade}</span>
              </div>
            )}
          </div>

          {statusLine}

          {/* One learner, a row for each subject */}
          {(learner || classLoad.status !== 'ready') && (
            <div className="table-container" style={{ ...cardStyle, overflowX: "auto", overflowY: "hidden" }}>
              {classLoad.status !== 'ready' ? <LoadNotice load={classLoad} /> : (
                <table style={tableStyle}>
                  <thead style={{ background: "#fafafa", borderBottom: "1px solid #e6dfd8" }}>
                    <tr>
                      <th className="sticky-col sticky-left-0" style={{ ...headStyle, minWidth: 150 }}>SUBJECT</th>
                      {examHeads}
                    </tr>
                  </thead>
                  <tbody>
                    {emptyRow || subjects.map((s, i) => (
                      <tr key={s.id} style={striped(i)}>
                        <td className="sticky-col sticky-left-0" style={{ ...cellStyle, fontWeight: 600, color: "#2a2421" }}>{s.name}</td>
                        {markCells(s.id, learner, i, subjects.length)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </>)}

        <div style={{ padding: "6px 14px", fontSize: 11, color: "#8a8fa8" }}>
          Tip: type <strong style={{ color: "#C0392B" }}>X</strong> for a missed exam or <strong style={{ color: "#B4690E" }}>Y</strong> for a cheating case instead of a mark — these are excluded from the average and appear in the Comparative Exam Analysis.
        </div>
      </div>
    </div>
  );
};

export default ExamEntries;
