import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { roleNames } from '../modules/roles';
import { GRADE_NAME_TO_CODE, GRADE_CODE_TO_NAME, gradesByLevelForSchool } from '../lib/schoolLevels';

const labelStyle = { display: "block", fontSize: 10, fontWeight: 800, color: "#4A4A6A", marginBottom: 6, textTransform: "uppercase", letterSpacing: "0.05em" };
const inputStyle = { width: "100%", padding: "10px 14px", borderRadius: 8, border: "1.5px solid #e6dfd8", fontSize: 13, boxSizing: "border-box", background: "#ffffff", outline: "none" };

const TeacherAllocations = ({ schoolConfig, access, go }) => {
  const [teachers, setTeachers] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [streams, setStreams] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [classTeachers, setClassTeachers] = useState([]); // class_teachers rows
  const [students, setStudents] = useState([]); // used only to find which streams actually have students per grade
  const [isLoading, setIsLoading] = useState(true);
  const [selectedTeacher, setSelectedTeacher] = useState(null);

  useEffect(() => {
    if (schoolConfig?.id) fetchAll();
  }, [schoolConfig?.id]);

  const fetchAll = async () => {
    setIsLoading(true);
    try {
      const [t, s, st, a, ct, stu] = await Promise.all([
        supabase.from('staff').select('*').eq('school_id', schoolConfig.id).order('full_name'),
        supabase.from('subjects').select('*').eq('school_id', schoolConfig.id),
        supabase.from('streams').select('*').eq('school_id', schoolConfig.id),
        supabase.from('teacher_assignments').select('*').eq('school_id', schoolConfig.id),
        supabase.from('class_teachers').select('*').eq('school_id', schoolConfig.id),
        supabase.from('students').select('id, level_id, stream_id').eq('school_id', schoolConfig.id),
      ]);
      setTeachers(t.data || []);
      setSubjects(s.data || []);
      setStreams(st.data || []);
      setAssignments(a.data || []);
      setClassTeachers(ct.data || []);
      setStudents(stu.data || []);
    } catch (err) {
      console.error('Failed to load teacher allocations:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const subjectById = useMemo(() => Object.fromEntries(subjects.map(s => [s.id, s])), [subjects]);
  const streamById = useMemo(() => Object.fromEntries(streams.map(s => [s.id, s])), [streams]);

  // --- Class teachers: one per class (grade), split into one row per stream
  // for any grade where students actually have streams assigned. Streams are
  // school-wide (the `streams` table has no grade column), so "does this grade
  // have streams" is answered by looking at its students' stream_id values,
  // not by a stream-to-grade link that doesn't exist.
  const classScopes = useMemo(() => {
    const gradeNames = Object.values(gradesByLevelForSchool(schoolConfig?.schoolType)).flat();
    const streamById = Object.fromEntries(streams.map(s => [s.id, s]));
    const scopes = [];
    gradeNames.forEach(name => {
      const code = GRADE_NAME_TO_CODE[name];
      const gradeStudents = students.filter(s => s.level_id === code);
      const streamIds = [...new Set(gradeStudents.map(s => s.stream_id).filter(Boolean))]
        .filter(id => streamById[id])
        .sort((a, b) => streamById[a].name.localeCompare(streamById[b].name));
      const hasUnstreamed = gradeStudents.some(s => !s.stream_id);
      if (streamIds.length) {
        streamIds.forEach(id => scopes.push({ key: `${code}|${id}`, code, streamId: id, label: `${name} · ${streamById[id].name}` }));
        if (hasUnstreamed) scopes.push({ key: `${code}|`, code, streamId: null, label: `${name} · No Stream` });
      } else {
        scopes.push({ key: `${code}|`, code, streamId: null, label: name });
      }
    });
    return scopes;
  }, [schoolConfig?.schoolType, streams, students]);

  const classTeacherFor = (code, streamId) =>
    classTeachers.find(r => r.level_id === code && (r.stream_id || null) === (streamId || null))?.staff_id || '';

  const saveClassTeacher = async (code, streamId, staffId) => {
    try {
      // Clean replace for this scope (expression-index uniqueness).
      let del = supabase.from('class_teachers').delete()
        .eq('school_id', schoolConfig.id).eq('level_id', code);
      del = streamId ? del.eq('stream_id', streamId) : del.is('stream_id', null);
      const { error: delErr } = await del;
      if (delErr) throw delErr;

      if (staffId) {
        const { data, error } = await supabase.from('class_teachers')
          .insert([{ school_id: schoolConfig.id, level_id: code, stream_id: streamId, staff_id: staffId }])
          .select();
        if (error) throw error;
        if (!data?.length) throw new Error('Save was not persisted.');
      }
      const { data: fresh } = await supabase.from('class_teachers').select('*').eq('school_id', schoolConfig.id);
      setClassTeachers(fresh || []);
    } catch (err) {
      alert('Failed to save class teacher: ' + err.message);
    }
  };
  const assignmentsByTeacher = useMemo(() => {
    const map = {};
    assignments.forEach(a => {
      (map[a.teacher_staff_id] = map[a.teacher_staff_id] || []).push(a);
    });
    return map;
  }, [assignments]);

  return (
    <div style={{ paddingBottom: 40 }}>
      <div style={{ background: "#fff", border: "1px solid #e6dfd8", borderRadius: 12, overflow: "hidden" }}>
        {isLoading ? (
          <div style={{ padding: 40, textAlign: "center", color: "#8A8FA8" }}>Loading teachers…</div>
        ) : teachers.length === 0 ? (
          <div style={{ padding: 40, textAlign: "center", color: "#8A8FA8" }}>
            No teaching staff yet. Add staff under <strong>People, Staff</strong> first.
          </div>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead style={{ background: "#F8FAFC", borderBottom: "2px solid #E8EAF0" }}>
              <tr>
                <th style={{ padding: "14px 18px", textAlign: "left", color: "#8A8FA8", fontSize: 11, fontWeight: 700 }}>TEACHER</th>
                <th style={{ padding: "14px 18px", textAlign: "left", color: "#8A8FA8", fontSize: 11, fontWeight: 700 }}>SIGN-IN</th>
                <th style={{ padding: "14px 18px", textAlign: "left", color: "#8A8FA8", fontSize: 11, fontWeight: 700 }}>ASSIGNMENTS</th>
                <th style={{ padding: "14px 18px", textAlign: "right", color: "#8A8FA8", fontSize: 11, fontWeight: 700 }}>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {teachers.map((t, idx) => {
                const myAssigns = assignmentsByTeacher[t.id] || [];
                return (
                  <tr key={t.id} style={{ borderBottom: "1px solid #F0F2F5", background: idx % 2 === 0 ? "#fff" : "#fafafa" }}>
                    <td style={{ padding: "14px 18px" }}>
                      <div style={{ fontWeight: 700, color: "#1A1A2E" }}>{t.full_name}</div>
                      <div style={{ fontSize: 11, color: "#8A8FA8" }}>{t.role || '—'} · {t.email || 'no email'}</div>
                    </td>
                    <td style={{ padding: "14px 18px" }}>
                      {t.app_roles?.length ? (
                        <span style={{ fontSize: 12, color: "#4A4A6A" }}>{roleNames(t.app_roles)}</span>
                      ) : (
                        <span style={{ padding: "3px 8px", borderRadius: 12, fontSize: 10, fontWeight: 800, background: "#F5F6F8", color: "#51606F" }}>NONE</span>
                      )}
                    </td>
                    <td style={{ padding: "14px 18px" }}>
                      {myAssigns.length === 0 ? (
                        <span style={{ color: "#8A8FA8", fontStyle: "italic", fontSize: 12 }}>No assignments yet</span>
                      ) : (
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                          {myAssigns.map(a => (
                            <span key={a.id} style={{ padding: "3px 8px", borderRadius: 6, fontSize: 11, fontWeight: 600, background: "#F5EEF8", color: "#6C3483" }}>
                              {subjectById[a.subject_id]?.name || '?'} · {GRADE_CODE_TO_NAME[a.level_id] || a.level_id}
                              {a.stream_id ? ` · ${streamById[a.stream_id]?.name || '?'}` : ' · all streams'}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: "14px 18px", textAlign: "right" }}>
                      <button
                        onClick={() => setSelectedTeacher(t)}
                        style={{ padding: "6px 14px", borderRadius: 8, border: "1px solid #1B6B3A", background: "#fff", color: "#1B6B3A", fontSize: 12, fontWeight: 700, cursor: "pointer" }}
                      >Manage</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {!isLoading && teachers.length > 0 && (
        <p style={{ margin: "12px 4px 0", fontSize: 13, color: "#51606F" }}>
          Someone sees their classes only with a sign-in that opens Academics.{' '}
          {access.find('access')
            ? <button type="button" onClick={() => go('access')} style={{ padding: 0, border: 0, background: "none", color: "#1F5F97", font: "inherit", fontWeight: 600, textDecoration: "underline", cursor: "pointer" }}>Give a sign-in in Roles and access</button>
            : 'An administrator gives them one in Settings, Roles and access.'}
        </p>
      )}

      {/* Class Teachers — signs the report card for their class/stream */}
      {!isLoading && teachers.length > 0 && (
        <div style={{ background: "#fff", border: "1px solid #e6dfd8", borderRadius: 12, marginTop: 24, overflow: "hidden" }}>
          <div style={{ padding: "16px 24px", borderBottom: "1px solid #F0F2F5" }}>
            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: "#1A1A2E" }}>🖊️ Class Teachers</h3>
            <p style={{ margin: "6px 0 0", fontSize: 12.5, color: "#8A8FA8", lineHeight: 1.5 }}>
              The class teacher's name is printed on the signature line of every report card for that class. Changes save automatically.
            </p>
          </div>
          <div style={{ padding: "14px 24px", display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 12 }}>
            {classScopes.map(scope => (
              <div key={scope.key}>
                <label style={labelStyle}>{scope.label}</label>
                <select
                  value={classTeacherFor(scope.code, scope.streamId)}
                  onChange={(e) => saveClassTeacher(scope.code, scope.streamId, e.target.value || null)}
                  style={{ ...inputStyle, cursor: "pointer" }}
                >
                  <option value="">— No class teacher set —</option>
                  {teachers.map(t => (
                    <option key={t.id} value={t.id}>{t.full_name}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </div>
      )}

      {selectedTeacher && (
        <TeacherModal
          teacher={selectedTeacher}
          schoolConfig={schoolConfig}
          subjects={subjects}
          streams={streams}
          students={students}
          assignments={assignmentsByTeacher[selectedTeacher.id] || []}
          onClose={() => setSelectedTeacher(null)}
          onSaved={() => { fetchAll(); }}
        />
      )}
    </div>
  );
};

// ----------------------------------------------------------------------

const TeacherModal = ({ teacher, schoolConfig, subjects, streams, students, assignments, onClose, onSaved }) => {
  // Levels/grades scoped to what this school actually teaches.
  const GRADES_BY_LEVEL = useMemo(
    () => gradesByLevelForSchool(schoolConfig?.schoolType),
    [schoolConfig?.schoolType]
  );
  const [newAssign, setNewAssign] = useState(() => {
    const scoped = gradesByLevelForSchool(schoolConfig?.schoolType);
    const firstLevel = Object.keys(scoped)[0];
    return {
      subject_id: subjects[0]?.id || '',
      level: firstLevel,
      grade: scoped[firstLevel][0],
      stream_id: '',
    };
  });
  const [isAdding, setIsAdding] = useState(false);
  const [problem, setProblem] = useState('');

  // A stream belongs to the whole school. Those of a grade are the ones its learners are in,
  // and all of them while it has no learners yet.
  const inGrade = new Set(students.filter(s => s.level_id === GRADE_NAME_TO_CODE[newAssign.grade]).map(s => s.stream_id));
  const taken = streams.filter(s => inGrade.has(s.id));
  const myStreams = taken.length ? taken : streams;
  const subjectById = Object.fromEntries(subjects.map(s => [s.id, s]));
  const streamById = Object.fromEntries(streams.map(s => [s.id, s]));

  const handleAddAssignment = async () => {
    if (!newAssign.subject_id) { setProblem('Pick a subject first.'); return; }
    setProblem('');
    setIsAdding(true);
    try {
      const payload = {
        school_id: schoolConfig.id,
        teacher_staff_id: teacher.id,
        subject_id: newAssign.subject_id,
        level_id: GRADE_NAME_TO_CODE[newAssign.grade],
        stream_id: newAssign.stream_id || null,
      };
      const { error } = await supabase.from('teacher_assignments').insert([payload]);
      if (error) throw error;
      onSaved();
    } catch (err) {
      setProblem('Failed to add: ' + err.message);
    } finally {
      setIsAdding(false);
    }
  };

  const handleRemoveAssignment = async (id) => {
    if (!confirm('Remove this assignment?')) return;
    try {
      const { error } = await supabase.from('teacher_assignments').delete().eq('id', id);
      if (error) throw error;
      onSaved();
    } catch (err) {
      alert('Failed to remove: ' + err.message);
    }
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(42,36,33,0.6)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: 20,
    }}>
      <div style={{
        background: '#fff', borderRadius: 16, width: '100%', maxWidth: 700,
        maxHeight: '90vh', display: 'flex', flexDirection: 'column',
        boxShadow: '0 20px 25px -5px rgba(0,0,0,0.15)', overflow: 'hidden',
      }}>
        <div style={{
          padding: '20px 24px', borderBottom: '1px solid #E8EAF0', background: '#f5f2eb',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800 }}>{teacher.full_name}</h3>
            <div style={{ fontSize: 12, color: '#8A8FA8', marginTop: 2 }}>{teacher.role || 'Teacher'} · {teacher.tsc_no || 'no TSC'}</div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 24, cursor: 'pointer', color: '#8A8FA8' }}>&times;</button>
        </div>

        <div style={{ padding: '20px 24px', overflowY: 'auto', flex: 1 }}>
          <section>
            <h4 style={{ margin: '0 0 12px', fontSize: 13, color: '#1A1A2E', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Assignments</h4>

            <div style={{ padding: 14, background: '#F8FAFC', border: '1px solid #E8EAF0', borderRadius: 10, marginBottom: 14 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 1fr auto', gap: 10, alignItems: 'flex-end' }}>
                <div>
                  <label style={labelStyle}>Subject</label>
                  <select value={newAssign.subject_id} onChange={(e) => setNewAssign({ ...newAssign, subject_id: e.target.value })} style={inputStyle}>
                    {subjects.length === 0 && <option value="">No subjects configured</option>}
                    {subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
                <div>
                  <label style={labelStyle}>Level</label>
                  <select
                    value={newAssign.level}
                    onChange={(e) => setNewAssign({ ...newAssign, level: e.target.value, grade: (GRADES_BY_LEVEL[e.target.value] || [])[0], stream_id: '' })}
                    style={inputStyle}
                  >
                    {Object.keys(GRADES_BY_LEVEL).map(l => <option key={l}>{l}</option>)}
                  </select>
                </div>
                <div>
                  <label style={labelStyle}>Grade</label>
                  <select value={newAssign.grade} onChange={(e) => setNewAssign({ ...newAssign, grade: e.target.value, stream_id: '' })} style={inputStyle}>
                    {(GRADES_BY_LEVEL[newAssign.level] || []).map(g => <option key={g}>{g}</option>)}
                  </select>
                </div>
                <div>
                  <label style={labelStyle}>Stream</label>
                  <select value={newAssign.stream_id} onChange={(e) => setNewAssign({ ...newAssign, stream_id: e.target.value })} style={inputStyle}>
                    <option value="">All streams</option>
                    {myStreams.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
                <button
                  onClick={handleAddAssignment}
                  disabled={isAdding || !newAssign.subject_id}
                  style={{ padding: '10px 14px', borderRadius: 8, border: 'none', background: (isAdding || !newAssign.subject_id) ? '#8A8FA8' : '#1B6B3A', color: '#fff', fontSize: 12, fontWeight: 700, cursor: (isAdding || !newAssign.subject_id) ? 'not-allowed' : 'pointer', whiteSpace: 'nowrap', height: 41 }}
                >+ Add</button>
              </div>
              {problem && <div role="alert" style={{ marginTop: 10, fontSize: 13, fontWeight: 700, color: '#C0392B' }}>{problem}</div>}
            </div>

            {assignments.length === 0 ? (
              <div style={{ padding: 20, textAlign: 'center', color: '#8A8FA8', fontStyle: 'italic', fontSize: 13 }}>
                No assignments yet. Add one above.
              </div>
            ) : (
              <div style={{ border: '1px solid #E8EAF0', borderRadius: 10, overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead style={{ background: '#F8FAFC' }}>
                    <tr>
                      <th style={{ padding: '10px 14px', textAlign: 'left', color: '#8A8FA8', fontSize: 10, fontWeight: 700 }}>SUBJECT</th>
                      <th style={{ padding: '10px 14px', textAlign: 'left', color: '#8A8FA8', fontSize: 10, fontWeight: 700 }}>GRADE</th>
                      <th style={{ padding: '10px 14px', textAlign: 'left', color: '#8A8FA8', fontSize: 10, fontWeight: 700 }}>STREAM</th>
                      <th style={{ padding: '10px 14px', textAlign: 'right' }} />
                    </tr>
                  </thead>
                  <tbody>
                    {assignments.map(a => (
                      <tr key={a.id} style={{ borderTop: '1px solid #F0F2F5' }}>
                        <td style={{ padding: '10px 14px', fontWeight: 600 }}>{subjectById[a.subject_id]?.name || '—'}</td>
                        <td style={{ padding: '10px 14px' }}>{GRADE_CODE_TO_NAME[a.level_id] || a.level_id}</td>
                        <td style={{ padding: '10px 14px' }}>{a.stream_id ? (streamById[a.stream_id]?.name || '—') : <em style={{ color: '#8A8FA8' }}>all</em>}</td>
                        <td style={{ padding: '10px 14px', textAlign: 'right' }}>
                          <button onClick={() => handleRemoveAssignment(a.id)} style={{ background: 'none', border: 'none', color: '#C0392B', cursor: 'pointer', fontSize: 14 }} title="Remove">✕</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        <div style={{ padding: '14px 24px', background: '#f5f2eb', borderTop: '1px solid #E8EAF0', display: 'flex', justifyContent: 'flex-end' }}>
          <button
            onClick={onClose}
            style={{ padding: '10px 20px', borderRadius: 8, border: 'none', background: '#1B6B3A', color: '#fff', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
          >Done</button>
        </div>
      </div>
    </div>
  );
};

export default TeacherAllocations;
