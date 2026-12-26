import Letterhead from '../components/Letterhead';
import { TERMS } from '../lib/format';
import { shortName } from '../lib/marksheet';

// The reports of Analysis on paper. They must stay as they are when the look of the app
// changes, so their look is all here. What is in them comes from lib/analysis.js.

const COLORS = ['#1B6B3A', '#2E8B57', '#1A5F9C', '#3B82C4', '#D4AF37', '#D97706', '#D35400', '#C0392B', '#96281B'];
const th = { border: '1px solid #e6dfd8', padding: '8px 10px', textAlign: 'left', fontWeight: 700, background: '#faf8f5', fontSize: 12, position: 'sticky', top: 0 };
const td = { border: '1px solid #e6dfd8', padding: '7px 10px', fontSize: 12.5 };
const thC = { ...th, textAlign: 'center' };
const tdC = { ...td, textAlign: 'center' };
const card = { background: '#fff', border: '1px solid #e6dfd8', borderRadius: 12, padding: 18, marginBottom: 16 };
const heading = { fontSize: 15, fontWeight: 800, color: '#2a2421', marginBottom: 12 };
const table = { width: '100%', borderCollapse: 'collapse' };
const note = { color: '#8a8fa8' };
const small = { fontSize: 12, fontWeight: 700, color: '#8a8fa8' };
const GREEN = '#1B6B3A';
const RED = '#C0392B';
const ORANGE = '#d35400';

const short = (term) => term.replace('Term ', 'T');
const whole = (value) => (value === null ? '-' : Math.round(value));
const Name = ({ learner }) => <>{learner.first_name} {learner.last_name}</>;
const Nothing = ({ columns, children, padding = 20 }) => <tr><td colSpan={columns} style={{ ...tdC, color: '#8a8fa8', padding }}>{children}</td></tr>;

// rows: [{ label, count, color }]. count null: not known.
function Bars({ rows }) {
  const most = Math.max(1, ...rows.map((row) => row.count || 0));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {rows.map((row, i) => (
        <div key={row.label} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12 }}>
          <div style={{ width: 60, fontWeight: 700, color: '#2a2421', textAlign: 'right' }}>{row.label}</div>
          <div style={{ flex: 1, background: '#f1f0ec', borderRadius: 4, height: 18, position: 'relative', overflow: 'hidden' }}>
            <div style={{ width: `${((row.count || 0) / most) * 100}%`, background: row.color || COLORS[i % COLORS.length], height: '100%', borderRadius: 4, transition: 'width .3s' }} />
          </div>
          <div style={{ width: 40, fontWeight: 700, color: '#2a2421' }}>{row.count === null ? '–' : row.count}</div>
        </div>
      ))}
    </div>
  );
}
const barOf = (label, mean, color) => ({ label, count: mean === null ? null : Math.round(mean), color });

function Merit({ rows, hasEntry, subjects, letter, withGrades, streamName, term }) {
  const head = { ...thC, padding: '6px 5px', fontSize: 10, whiteSpace: 'nowrap', minWidth: 0 };
  const cell = { ...tdC, padding: '5px 4px', fontSize: 11 };
  const result = { ...head, background: '#e8f5ee', color: GREEN };
  const stuck = (left, background, zIndex) => ({ position: 'sticky', left, background, zIndex });
  const value = (row, text) => (row.belowMinimum ? '—' : text);
  return (
    <div style={card}>
      <div style={heading}>Class Merit List (Broadsheet) — {term}</div>
      <div style={{ overflowX: 'auto' }}>
        <table style={{ ...table, tableLayout: 'auto' }}>
          <thead>
            <tr>
              <th style={{ ...head, ...stuck(0, '#faf8f5', 2) }}>POS</th>
              <th style={{ ...head, ...stuck(40, '#faf8f5', 2) }}>ADM</th>
              <th style={{ ...head, textAlign: 'left', ...stuck(100, '#faf8f5', 2), minWidth: 130 }}>NAME</th>
              <th style={head}>STR</th>
              {subjects.map((subject) => <th key={subject.id} style={{ ...head, background: '#f0efe8' }} title={subject.name}>{shortName(subject.name)}</th>)}
              {['PTS', 'M.SC', 'M.GRD', 'MEAN%', 'GRD'].map((label) => <th key={label} style={result}>{label}</th>)}
              {hasEntry && <th style={{ ...head, background: '#eaf2fa' }}>KCPE</th>}
              {hasEntry && <th style={{ ...head, background: '#eaf2fa' }}>V.A.P</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => {
              const back = i % 2 === 0 ? '#fff' : '#faf8f5';
              const mark = { ...cell, fontWeight: 700, background: '#f0faf3' };
              const grade = { ...cell, fontWeight: 800, color: ORANGE, background: '#f0faf3' };
              const added = row.added === null ? null : row.added.toFixed(2);
              return (
                <tr key={row.learner.id} style={{ background: back }}>
                  <td style={{ ...cell, fontWeight: 800, color: GREEN, ...stuck(0, back, 1) }}>{value(row, row.place)}</td>
                  <td style={{ ...cell, fontSize: 10, ...stuck(40, back, 1) }}>{row.learner.adm_no}</td>
                  <td style={{ ...cell, textAlign: 'left', fontWeight: 600, fontSize: 10.5, whiteSpace: 'nowrap', ...stuck(100, back, 1) }}><Name learner={row.learner} /></td>
                  <td style={{ ...cell, fontSize: 10 }}>{streamName(row.learner) || '—'}</td>
                  {subjects.map(({ id }) => {
                    const score = row.scores[id];
                    return <td key={id} style={{ ...cell, color: score === null ? '#c9c4bd' : '#2a2421', fontSize: 10 }}>{score === null ? '—' : withGrades ? `${Math.round(score)} ${letter(score)}` : Math.round(score)}</td>;
                  })}
                  <td style={mark}>{value(row, row.points)}</td>
                  <td style={mark}>{value(row, row.meanPoints.toFixed(2))}</td>
                  <td style={grade}>{value(row, row.pointsGrade)}</td>
                  <td style={mark}>{value(row, Math.round(row.mean))}</td>
                  <td style={grade}>{row.belowMinimum ? 'BM' : row.grade}</td>
                  {hasEntry && <td style={{ ...cell, background: '#f4f8fc' }}>{row.entry || '—'}</td>}
                  {hasEntry && <td style={{ ...cell, fontWeight: 700, background: '#f4f8fc', color: added === null ? '#c9c4bd' : added >= 0 ? GREEN : RED }}>{added === null ? '—' : added >= 0 ? `+${added}` : added}</td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function TopBottom({ most, top, bottom }) {
  const list = (title, rows, color) => (
    <div style={{ ...card, flex: 1, minWidth: 280 }}>
      <div style={{ ...heading, color }}>{title}</div>
      <table style={table}>
        <thead><tr><th style={th}>POS</th><th style={th}>NAME</th><th style={thC}>MEAN %</th><th style={thC}>GRADE</th></tr></thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.learner.id}>
              <td style={{ ...tdC, fontWeight: 800 }}>{row.place}</td>
              <td style={{ ...td, fontWeight: 600 }}><Name learner={row.learner} /></td>
              <td style={{ ...tdC, fontWeight: 700 }}>{Math.round(row.mean)}</td>
              <td style={{ ...tdC, fontWeight: 700, color: ORANGE }}>{row.grade}</td>
            </tr>
          ))}
          {rows.length === 0 && <Nothing columns={4} padding={16}>No data.</Nothing>}
        </tbody>
      </table>
    </div>
  );
  return <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>{list(`🏆 Top ${most} Performers`, top, GREEN)}{list(`⚠️ Bottom ${most} Performers`, bottom, RED)}</div>;
}

function Improved({ before, up, down, term }) {
  const list = (title, rows, color, none) => (
    <div style={{ ...card, flex: 1, minWidth: 300 }}>
      <div style={{ ...heading, color }}>{title}</div>
      <table style={table}>
        <thead><tr><th style={th}>NAME</th><th style={thC}>{before}</th><th style={thC}>{term}</th><th style={thC}>CHANGE</th></tr></thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.learner.id}>
              <td style={{ ...td, fontWeight: 600 }}><Name learner={row.learner} /></td>
              <td style={tdC}>{row.then}</td>
              <td style={tdC}>{row.now}</td>
              <td style={{ ...tdC, fontWeight: 800, color: row.change >= 0 ? GREEN : RED }}>{row.change >= 0 ? '▲ +' : '▼ '}{row.change}</td>
            </tr>
          ))}
          {rows.length === 0 && <Nothing columns={4} padding={16}>{none}</Nothing>}
        </tbody>
      </table>
    </div>
  );
  return <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>{list('📈 Most Improved', up, GREEN, 'Nobody improved.')}{list('📉 Most Dropped', down, RED, 'Nobody dropped.')}</div>;
}

const Progress = ({ learner, means, subjects }) => (
  <div style={card}>
    <div style={{ ...heading, marginBottom: 14 }}>Progress — <Name learner={learner} /> ({learner.adm_no})</div>
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
      <div>
        <div style={{ ...small, marginBottom: 8 }}>OVERALL MEAN BY TERM</div>
        <Bars rows={means.map(({ term, mean }) => barOf(short(term), mean, '#1A5F9C'))} />
        <div style={{ marginTop: 8, fontSize: 11, color: '#8a8fa8' }}>Values are mean %, higher is better.</div>
      </div>
      <div style={{ overflowX: 'auto' }}>
        <div style={{ ...small, marginBottom: 8 }}>PER-SUBJECT SCORE BY TERM</div>
        <table style={table}>
          <thead><tr><th style={th}>SUBJECT</th>{TERMS.map((term) => <th key={term} style={thC}>{short(term)}</th>)}</tr></thead>
          <tbody>{subjects.map(({ subject, scores }) => <tr key={subject.id}><td style={{ ...td, fontWeight: 600 }}>{subject.name}</td>{scores.map((score, i) => <td key={i} style={tdC}>{whole(score)}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </div>
  </div>
);

const Subjects = ({ rows, grades, term }) => (
  <div style={card}>
    <div style={heading}>Subject Performance — {term}</div>
    <div style={{ overflowX: 'auto' }}>
      <table style={table}>
        <thead><tr>
          <th style={th}>RANK</th><th style={th}>SUBJECT</th><th style={thC}>ENTRIES</th><th style={thC}>MEAN %</th><th style={thC}>GRADE</th>
          {grades.map((grade) => <th key={grade} style={{ ...thC, minWidth: 34 }}>{grade}</th>)}
        </tr></thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={row.subject.id}>
              <td style={{ ...tdC, fontWeight: 800, color: GREEN }}>{i + 1}</td>
              <td style={{ ...td, fontWeight: 600 }}>{row.subject.name}</td>
              <td style={tdC}>{row.entries}</td>
              <td style={{ ...tdC, fontWeight: 800 }}>{Math.round(row.mean)}</td>
              <td style={{ ...tdC, fontWeight: 700, color: ORANGE }}>{row.grade}</td>
              {row.spread.map((one) => <td key={one.label} style={{ ...tdC, color: one.count ? '#2a2421' : '#c9c4bd' }}>{one.count || ''}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
);

const SubjectsAgainstMean = ({ rows, mean, term }) => (
  <div style={card}>
    <div style={heading}>Subject vs Mean of All Subjects — {term} <span style={{ fontWeight: 600, color: '#8a8fa8', fontSize: 12 }}>(mean of all subjects {Math.round(mean)}%)</span></div>
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {rows.map(({ subject, mean: own, off }) => {
        const above = off >= 0;
        return (
          <div key={subject.id} style={{ display: 'flex', alignItems: 'center', gap: 12, fontSize: 12.5 }}>
            <div style={{ width: 170, fontWeight: 600 }}>{subject.name}</div>
            <div style={{ flex: 1, position: 'relative', height: 20, background: '#f1f0ec', borderRadius: 4 }}>
              <div style={{ position: 'absolute', left: '50%', top: 0, bottom: 0, width: 2, background: '#8a8fa8' }} />
              <div style={{ position: 'absolute', left: above ? '50%' : `${50 + off / 2}%`, width: `${Math.min(50, Math.abs(off) / 2)}%`, top: 0, bottom: 0, background: above ? GREEN : RED, borderRadius: 4 }} />
            </div>
            <div style={{ width: 90, fontWeight: 700, color: above ? GREEN : RED }}>{Math.round(own)}% ({above ? '+' : ''}{Math.round(off)})</div>
          </div>
        );
      })}
    </div>
  </div>
);

const Teachers = ({ rows, isSet, term }) => (
  <div style={card}>
    <div style={heading}>Teacher / Allocation Performance — {term}</div>
    {!isSet && <div style={{ ...note, marginBottom: 10 }}>No teacher allocations set for this class. Assign subjects under <b>Teacher allocation</b>.</div>}
    <div style={{ overflowX: 'auto' }}>
      <table style={table}>
        <thead><tr><th style={th}>TEACHER</th><th style={th}>SUBJECT</th><th style={th}>STREAM</th><th style={thC}>ENTRIES</th><th style={thC}>MEAN %</th><th style={thC}>GRADE</th></tr></thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              <td style={{ ...td, fontWeight: 600 }}>{row.teacher}</td>
              <td style={td}>{row.subject}</td>
              <td style={td}>{row.stream || 'All'}</td>
              <td style={tdC}>{row.entries}</td>
              <td style={{ ...tdC, fontWeight: 800 }}>{Math.round(row.mean)}</td>
              <td style={{ ...tdC, fontWeight: 700, color: ORANGE }}>{row.grade}</td>
            </tr>
          ))}
          {rows.length === 0 && <Nothing columns={6}>No results to show.</Nothing>}
        </tbody>
      </table>
    </div>
    <div style={{ marginTop: 8, fontSize: 11, color: '#8a8fa8' }}>Reflects only the allocations entered; unassigned subjects are omitted.</div>
  </div>
);

const Distribution = ({ total, grades, term }) => (
  <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
    <div style={{ ...card, flex: 1, minWidth: 320 }}>
      <div style={heading}>Grade Distribution — {term}</div>
      <Bars rows={grades} />
      <div style={{ marginTop: 10, fontSize: 12, color: '#8a8fa8' }}>{total} student{total === 1 ? '' : 's'} with marks.</div>
    </div>
    <div style={{ ...card, flex: 1, minWidth: 280 }}>
      <div style={heading}>Breakdown</div>
      <table style={table}>
        <thead><tr><th style={th}>GRADE</th><th style={thC}>COUNT</th><th style={thC}>%</th></tr></thead>
        <tbody>{grades.map((one) => <tr key={one.label}><td style={{ ...td, fontWeight: 700, color: ORANGE }}>{one.label}</td><td style={tdC}>{one.count}</td><td style={tdC}>{total ? Math.round((one.count / total) * 100) : 0}%</td></tr>)}</tbody>
      </table>
    </div>
  </div>
);

const Streams = ({ rows, term }) => (
  <div style={card}>
    <div style={heading}>Stream Comparison — {term}</div>
    <div style={{ marginBottom: 16 }}><Bars rows={rows.map((row) => barOf(row.name, row.mean, '#1A5F9C'))} /></div>
    <table style={table}>
      <thead><tr><th style={th}>RANK</th><th style={th}>STREAM</th><th style={thC}>STUDENTS</th><th style={thC}>MEAN %</th><th style={thC}>GRADE</th></tr></thead>
      <tbody>{rows.map((row, i) => <tr key={row.name}><td style={{ ...tdC, fontWeight: 800, color: GREEN }}>{i + 1}</td><td style={{ ...td, fontWeight: 600 }}>{row.name}</td><td style={tdC}>{row.count}</td><td style={{ ...tdC, fontWeight: 800 }}>{Math.round(row.mean)}</td><td style={{ ...tdC, fontWeight: 700, color: ORANGE }}>{row.grade}</td></tr>)}</tbody>
    </table>
  </div>
);

const Trend = ({ all, streams, year }) => (
  <div style={card}>
    <div style={heading}>Class Mean Trend — {year}</div>
    <Bars rows={TERMS.map((term, i) => barOf(short(term), all[i], GREEN))} />
    <div style={{ marginTop: 16, overflowX: 'auto' }}>
      <table style={table}>
        <thead><tr><th style={th}>STREAM</th>{TERMS.map((term) => <th key={term} style={thC}>{term}</th>)}</tr></thead>
        <tbody>{[...streams, { id: 'all', name: 'WHOLE CLASS', means: all }].map((row) => <tr key={row.id}><td style={{ ...td, fontWeight: 600 }}>{row.name}</td>{row.means.map((mean, i) => <td key={i} style={tdC}>{whole(mean)}</td>)}</tr>)}</tbody>
      </table>
    </div>
  </div>
);

const Gender = ({ groups, subjects, unknown, term }) => (
  <div style={card}>
    <div style={heading}>Gender Analysis — {term}</div>
    <div style={{ marginBottom: 16 }}><Bars rows={groups.map((one, i) => barOf(one.label, one.mean, i === 0 ? '#1A5F9C' : RED))} /></div>
    <table style={{ ...table, marginBottom: 16 }}>
      <thead><tr><th style={th}>GROUP</th><th style={thC}>STUDENTS</th><th style={thC}>MEAN %</th><th style={thC}>GRADE</th></tr></thead>
      <tbody>{groups.map((one) => <tr key={one.key}><td style={{ ...td, fontWeight: 600 }}>{one.label}</td><td style={tdC}>{one.count}</td><td style={{ ...tdC, fontWeight: 800 }}>{whole(one.mean)}</td><td style={{ ...tdC, fontWeight: 700, color: ORANGE }}>{one.grade}</td></tr>)}</tbody>
    </table>
    <div style={{ ...small, marginBottom: 6 }}>SUBJECT MEAN BY GENDER</div>
    <div style={{ overflowX: 'auto' }}>
      <table style={table}>
        <thead><tr><th style={th}>SUBJECT</th><th style={thC}>BOYS</th><th style={thC}>GIRLS</th></tr></thead>
        <tbody>{subjects.map(({ subject, M, F }) => <tr key={subject.id}><td style={{ ...td, fontWeight: 600 }}>{subject.name}</td><td style={tdC}>{whole(M)}</td><td style={tdC}>{whole(F)}</td></tr>)}</tbody>
      </table>
    </div>
    {unknown > 0 && <div style={{ marginTop: 8, fontSize: 11, color: '#8a8fa8' }}>Without {unknown} student{unknown === 1 ? '' : 's'} whose gender is not on record.</div>}
  </div>
);

const Projection = ({ rows, grades, least, term }) => (
  <div>
    <div style={{ ...card }}>
      <div style={heading}>Projected Mean Grade Distribution — {term}</div>
      <Bars rows={grades} />
    </div>
    <div style={card}>
      <div style={heading}>Projected Grades (best {least})</div>
      <div style={{ overflowX: 'auto' }}>
        <table style={table}>
          <thead><tr><th style={th}>POS</th><th style={th}>ADM</th><th style={th}>NAME</th><th style={thC}>SUBJECTS</th><th style={thC}>TOTAL PTS</th><th style={thC}>MEAN PTS</th><th style={thC}>MEAN GRADE</th></tr></thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.learner.id}>
                <td style={{ ...tdC, fontWeight: 800, color: GREEN }}>{row.belowMinimum ? '—' : row.place}</td><td style={td}>{row.learner.adm_no}</td><td style={{ ...td, fontWeight: 600 }}><Name learner={row.learner} /></td>
                <td style={tdC}>{row.counted}</td><td style={{ ...tdC, fontWeight: 700 }}>{row.belowMinimum ? '—' : row.points}</td><td style={tdC}>{row.belowMinimum ? '—' : row.meanPoints.toFixed(1)}</td><td style={{ ...tdC, fontWeight: 800, color: ORANGE }}>{row.belowMinimum ? 'BELOW MIN' : row.pointsGrade}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  </div>
);

function Comparative({ whole: all, rows, grades }) {
  const head = { ...thC, padding: '6px 5px', fontSize: 10.5, whiteSpace: 'nowrap' };
  const cell = { ...tdC, padding: '5px 4px', fontSize: 11.5 };
  const back = (i) => ({ background: i % 2 === 0 ? '#fff' : '#faf8f5' });
  const X = RED; const Y = '#B4690E'; const Z = '#6C3483';
  const cells = (row, bold) => (
    <>
      <td style={bold ? cell : { ...cell, fontWeight: 700 }}>{row.entry}</td>
      {row.spread.map((one) => <td key={one.label} style={cell}>{one.count || 0}</td>)}
      <td style={{ ...cell, color: X }}>{row.x || ''}</td>
      <td style={{ ...cell, color: Y }}>{row.y || ''}</td>
      <td style={bold ? { ...cell, color: Z } : cell}>{row.z || ''}</td>
      <td style={{ ...cell, background: '#f0faf3' }}>{row.entry ? row.points.toFixed(3) : '—'}</td>
      <td style={{ ...cell, background: '#f0faf3', color: ORANGE }}>{row.grade}</td>
    </>
  );
  return (
    <div style={{ background: '#fff', border: '1px solid #e6dfd8', borderRadius: 12, padding: '10px 18px 18px', marginBottom: 16 }}>
      <div style={{ overflowX: 'auto' }}>
        <table style={table}>
          <thead>
            <tr>
              <th style={{ ...head, textAlign: 'left', minWidth: 130 }}>SUBJECT</th>
              <th style={head} title="Students graded">Entry</th>
              {grades.map((grade) => <th key={grade} style={head}>{grade}</th>)}
              <th style={{ ...head, color: X }} title="Missed the exam">X</th>
              <th style={{ ...head, color: Y }} title="Cheating case">Y</th>
              <th style={{ ...head, color: Z }} title="Incomplete — no aggregate (AGGREGATE row only)">Z</th>
              <th style={{ ...head, background: '#e8f5ee', color: GREEN }} title="Mean grade-points">MEAN</th>
              <th style={{ ...head, background: '#e8f5ee', color: GREEN }}>G</th>
            </tr>
          </thead>
          <tbody>
            <tr style={{ ...back(0), fontWeight: 800 }}><td style={{ ...cell, textAlign: 'left' }}>AGGREGATE</td>{cells(all, true)}</tr>
            {rows.map((row, i) => <tr key={row.subject.id} style={back(i + 1)}><td style={{ ...cell, textAlign: 'left', fontWeight: 600 }}>{row.subject.name}</td>{cells(row)}</tr>)}
          </tbody>
        </table>
      </div>
      <div style={{ marginTop: 12, fontSize: 10.5, color: '#8a8fa8', lineHeight: 1.5 }}>
        Entry = graded (or, for AGGREGATE, students with a valid overall mean) · <strong style={{ color: X }}>X</strong> = missed the exam ·{' '}
        <strong style={{ color: Y }}>Y</strong> = cheating case · <strong style={{ color: Z }}>Z</strong> = incomplete result, no aggregate (AGGREGATE row only) ·
        MEAN = mean grade-points · G = grade for that mean.
      </div>
    </div>
  );
}

const PAPERS = {
  merit: Merit, topbottom: TopBottom, improved: Improved, progress: Progress, subject: Subjects, subjectvs: SubjectsAgainstMean, teacher: Teachers,
  distribution: Distribution, streamcmp: Streams, trend: Trend, gender: Gender, projection: Projection, comparative: Comparative,
};

// report: one of REPORTS in lib/analysis.js, found: what is in it, scope: a line under the title.
export default function AnalysisPaper({ report, found, scope, school, info, ...about }) {
  const Paper = PAPERS[report.id];
  return (
    <>
      <Letterhead schoolConfig={school} schoolInfo={info} title={report.title} subtitle={scope} />
      <Paper {...about} {...found} />
    </>
  );
}
