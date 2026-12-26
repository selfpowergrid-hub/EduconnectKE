import { className } from '../lib/format';
import { gradeFor, letterOf } from '../lib/results';
import { shortName } from '../lib/marksheet';

// A marksheet on paper. It must stay as it is when the look of the app changes, so its look
// is all here. What is on it comes from marksheet() in lib/marksheet.js.
//   stream      the name of the one that is shown, or empty: all
//   streamName  gives that of a learner
//   exam        the one that it is for, or null: the whole term

const thB = { border: '1px solid #d8d2c8', padding: '5px 4px', textAlign: 'center', fontWeight: 800, fontSize: 10, background: '#faf8f5', whiteSpace: 'nowrap', position: 'sticky', top: 0, zIndex: 5 };
const tdB = { border: '1px solid #e6dfd8', padding: '4px 4px', textAlign: 'center', fontSize: 11, whiteSpace: 'nowrap' };

// Scores with their grades, points, and two positions.
export function Broadsheet({ sheet, level, stream, streamName, term, year, exam, subjects, scale, policy }) {
  const { byPoints: rows, pointTotals: foot } = sheet;
  const isMixed = !stream;
  const letter = (score) => letterOf(gradeFor(scale, score));
  return (
    <>
      <div style={{ padding: '10px 14px 6px', textAlign: 'center' }}>
        <div style={{ fontSize: 13, fontWeight: 900, letterSpacing: 0.5, color: '#1A1A2E' }}>
          EXAM RESULTS {className(level).toUpperCase()}
          {stream ? ` ${stream.toUpperCase()}` : ''} · {term.toUpperCase()} {year} · {(exam?.name || 'Overall average').toUpperCase()}
        </div>
        {policy && policy.count_all === false && (
          <div style={{ fontSize: 10.5, fontWeight: 700, color: '#8A6A1F', marginTop: 2 }}>RANKING BY POINT CLUSTER SELECTION</div>
        )}
      </div>
      <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 900 }}>
        <thead>
          <tr>
            <th style={thB}>ADM</th>
            <th style={{ ...thB, textAlign: 'left', minWidth: 140 }}>NAME</th>
            {isMixed && <th style={thB}>STR</th>}
            <th style={thB} title="Subjects sat">SUB</th>
            {subjects.map(sub => (
              <th key={sub.id} style={{ ...thB, background: '#f0efe8' }} title={sub.name}>{shortName(sub.name)}</th>
            ))}
            <th style={{ ...thB, background: '#e8f5ee', color: '#1B6B3A' }} title="Total points">PTS</th>
            <th style={{ ...thB, background: '#e8f5ee', color: '#1B6B3A' }} title="Mean points (points ÷ subjects)">M.PTS</th>
            <th style={{ ...thB, background: '#e8f5ee', color: '#1B6B3A' }} title="Mean grade">M.GR</th>
            <th style={{ ...thB, background: '#eef3ee' }} title="Class position (within the stream)">CLp</th>
            <th style={{ ...thB, background: '#eef3ee' }} title="Overall position (whole class)">POS</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, idx) => (
            <tr key={r.learner.id} style={{ background: idx % 2 === 0 ? '#fff' : '#faf8f5' }}>
              <td style={{ ...tdB, fontSize: 10 }}>{r.learner.adm_no}</td>
              <td style={{ ...tdB, textAlign: 'left', fontWeight: 600, fontSize: 10.5 }}>{r.learner.first_name} {r.learner.last_name}</td>
              {isMixed && <td style={{ ...tdB, fontSize: 10 }}>{streamName(r.learner) || '—'}</td>}
              <td style={{ ...tdB, fontWeight: 700 }}>{r.sat}</td>
              {subjects.map(sub => {
                const d = r.scores[sub.id];
                return (
                  <td key={sub.id} style={{ ...tdB, fontSize: 10, color: d !== null ? '#2a2421' : '#c9c4bd' }}>
                    {d !== null ? `${Math.round(d)} ${letter(d)}` : '—'}
                  </td>
                );
              })}
              <td style={{ ...tdB, fontWeight: 800, background: '#f0faf3' }}>{r.belowMinimum ? '—' : r.points}</td>
              <td style={{ ...tdB, fontWeight: 700, background: '#f0faf3' }}>{r.belowMinimum ? '—' : r.meanPoints.toFixed(2)}</td>
              <td style={{ ...tdB, fontWeight: 800, color: '#d35400', background: '#f0faf3' }}>{r.belowMinimum ? 'BM' : r.pointsGrade}</td>
              <td style={{ ...tdB, fontWeight: 700, background: '#f4f7f4' }}>{r.belowMinimum ? '—' : r.inStream}</td>
              <td style={{ ...tdB, fontWeight: 800, color: '#1B6B3A', background: '#f4f7f4' }}>{r.belowMinimum ? '—' : r.inClass}</td>
            </tr>
          ))}
        </tbody>
        {foot && (
          <tfoot>
            <tr>
              <td colSpan={isMixed ? 4 : 3} style={{ ...tdB, textAlign: 'right', fontWeight: 800, background: '#e8f5ee', color: '#1B6B3A' }}>
                SUBJECT MEAN →
              </td>
              {subjects.map(sub => {
                const m = foot.subjects[sub.id];
                return (
                  <td key={sub.id} style={{ ...tdB, fontSize: 10, fontWeight: 700, background: '#f0efe8', color: m !== null ? '#2a2421' : '#c9c4bd' }}>
                    {m !== null ? `${Math.round(m)} ${letter(m)}` : '—'}
                  </td>
                );
              })}
              <td style={{ ...tdB, fontWeight: 800, background: '#e8f5ee', color: '#1B6B3A' }}>{foot.points.toFixed(1)}</td>
              <td style={{ ...tdB, fontWeight: 700, background: '#e8f5ee', color: '#1B6B3A' }}>{foot.meanPoints.toFixed(2)}</td>
              <td style={{ ...tdB, fontWeight: 800, color: '#d35400', background: '#e8f5ee' }}>{foot.grade}</td>
              <td style={{ ...tdB, background: '#eef3ee' }}></td>
              <td style={{ ...tdB, background: '#eef3ee' }}></td>
            </tr>
          </tfoot>
        )}
      </table>
      <div style={{ padding: '8px 14px', fontSize: 10, color: '#8a8fa8' }}>
        Printed {new Date().toLocaleDateString()} {new Date().toLocaleTimeString()}
        {policy && policy.count_all === false ? ` · PTS uses the ${policy.min_subjects ? `best-${policy.min_subjects}` : 'configured'} point cluster selection` : ''}
        {' · CLp = class (stream) position · POS = overall position'}
        {foot ? ` · SUBJECT MEAN over ${foot.learners} student${foot.learners === 1 ? '' : 's'} who sat (blank & zero marks excluded)` : ''}
      </div>
    </>
  );
}

// Only scores, or only grades (isGrades).
export function MarkSheet({ sheet, subjects, scale, isGrades }) {
  const { byTotal: rows, totals: foot } = sheet;
  const letter = (score) => letterOf(gradeFor(scale, score));
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, minWidth: 800 }}>
      <thead style={{ position: 'sticky', top: 0, background: '#fafafa', zIndex: 10, boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
        <tr>
          <th style={{ border: '1px solid #e6dfd8', padding: '8px', textAlign: 'center', fontWeight: 800, width: 50, color: '#1B6B3A' }}>POS</th>
          <th style={{ border: '1px solid #e6dfd8', padding: '8px', textAlign: 'left', fontWeight: 700, width: 80 }}>ADM</th>
          <th style={{ border: '1px solid #e6dfd8', padding: '8px', textAlign: 'left', fontWeight: 700, minWidth: 150 }}>NAME</th>
          {subjects.map(sub => (
            <th key={sub.id} style={{ border: '1px solid #e6dfd8', padding: '8px', textAlign: 'center', fontWeight: 700, minWidth: 60, textTransform: 'uppercase' }} title={sub.name}>
              {sub.code || sub.name.substring(0,4)}
            </th>
          ))}
          <th style={{ border: '1px solid #e6dfd8', padding: '8px', textAlign: 'center', fontWeight: 800, background: '#f0f4f8' }}>TOTAL</th>
          <th style={{ border: '1px solid #e6dfd8', padding: '8px', textAlign: 'center', fontWeight: 800, background: '#f0f4f8' }}>AVG %</th>
          <th style={{ border: '1px solid #e6dfd8', padding: '8px', textAlign: 'center', fontWeight: 800, background: '#f5efe6' }}>GRADE</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, idx) => (
          <tr key={row.learner.id} style={{ background: idx % 2 === 0 ? '#fff' : '#f9fafc' }}>
            <td style={{ border: '1px solid #e6dfd8', padding: '6px 8px', textAlign: 'center', fontWeight: 800, color: '#1B6B3A' }}>{row.isRanked ? row.place : '—'}</td>
            <td style={{ border: '1px solid #e6dfd8', padding: '6px 8px', color: '#555' }}>{row.learner.adm_no}</td>
            <td style={{ border: '1px solid #e6dfd8', padding: '6px 8px', fontWeight: 600 }}>{row.learner.first_name} {row.learner.last_name}</td>
            {subjects.map(sub => {
              const score = row.scores[sub.id];
              const cell = score === null ? '-' : (isGrades ? letter(score) : Math.round(score));
              return (
                <td key={sub.id} style={{ border: '1px solid #e6dfd8', padding: '6px 8px', textAlign: 'center', fontWeight: isGrades ? 700 : 400, color: isGrades && score !== null ? '#d35400' : undefined }}>
                  {cell}
                </td>
              );
            })}
            <td style={{ border: '1px solid #e6dfd8', padding: '6px 8px', textAlign: 'center', fontWeight: 700, background: '#f0f4f8' }} title={row.belowMinimum ? 'Below minimum subjects required for grading' : undefined}>{row.isRanked ? Math.round(row.total) : '—'}</td>
            <td style={{ border: '1px solid #e6dfd8', padding: '6px 8px', textAlign: 'center', fontWeight: 700, background: '#f0f4f8' }}>{row.isRanked ? Math.round(row.mean) : '—'}</td>
            <td style={{ border: '1px solid #e6dfd8', padding: '6px 8px', textAlign: 'center', fontWeight: 700, background: '#f5efe6', color: '#d35400' }}>{row.belowMinimum ? 'BELOW MIN' : row.isRanked ? row.grade : '—'}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        {/* Per-subject class average (marks only; absentees excluded) */}
        <tr style={{ background: '#eef3ee', fontWeight: 800 }}>
          <td colSpan={3} style={{ border: '1px solid #e6dfd8', padding: '6px 8px', textAlign: 'right', color: '#1B6B3A' }}>
            SUBJECT AVERAGE
          </td>
          {subjects.map(sub => {
            const m = foot.subjects[sub.id];
            const cell = m == null ? '-' : (isGrades ? letter(m) : Math.round(m));
            return (
              <td key={sub.id} style={{ border: '1px solid #e6dfd8', padding: '6px 8px', textAlign: 'center', color: isGrades && m != null ? '#d35400' : '#1A1A2E' }}>
                {cell}
              </td>
            );
          })}
          <td style={{ border: '1px solid #e6dfd8', padding: '6px 8px', textAlign: 'center', background: '#f0f4f8' }}>
            {foot.total != null ? Math.round(foot.total) : '-'}
          </td>
          <td style={{ border: '1px solid #e6dfd8', padding: '6px 8px', textAlign: 'center', background: '#f0f4f8' }}>
            {foot.mean != null ? Math.round(foot.mean) : '-'}
          </td>
          <td style={{ border: '1px solid #e6dfd8', padding: '6px 8px', textAlign: 'center', background: '#f5efe6', color: '#d35400' }}>
            {foot.mean != null ? letter(foot.mean) : '-'}
          </td>
        </tr>
        {/* Per-subject grade of that average — only in Marks view, since
            the Grades view already shows grades in the row above. */}
        {!isGrades && (
        <tr style={{ background: '#f7faf7', fontWeight: 700 }}>
          <td colSpan={3} style={{ border: '1px solid #e6dfd8', padding: '6px 8px', textAlign: 'right', color: '#1B6B3A' }}>
            SUBJECT GRADE
          </td>
          {subjects.map(sub => {
            const m = foot.subjects[sub.id];
            return (
              <td key={sub.id} style={{ border: '1px solid #e6dfd8', padding: '6px 8px', textAlign: 'center', color: '#d35400' }}>
                {m != null ? letter(m) : '-'}
              </td>
            );
          })}
          <td colSpan={3} style={{ border: '1px solid #e6dfd8', padding: '6px 8px', textAlign: 'center', color: '#8A8FA8', fontWeight: 600 }}>
            Based on {foot.learners} student{foot.learners === 1 ? '' : 's'} with marks
          </td>
        </tr>
        )}
      </tfoot>
    </table>
  );
}
