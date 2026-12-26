// The register and the summary as they are printed. The colours and sizes are written out
// here, because the paper does not have the styles of the app.

const COLORS = { present: '#1B6B3A', late: '#D97706', absent: '#C0392B' };
const WORDS = { present: 'Present', late: 'Late', absent: 'Absent' };

const card = { background: '#fff', border: '1px solid #e6dfd8', borderRadius: 12, padding: 18, marginBottom: 16 };
const th = { border: '1px solid #e6dfd8', padding: '8px 10px', textAlign: 'left', fontWeight: 700, background: '#faf8f5', fontSize: 11.5, textTransform: 'uppercase' };
const td = { border: '1px solid #e6dfd8', padding: '6px 10px', fontSize: 12.5 };
const middle = { textAlign: 'center' };
const none = (columns) => <tr><td colSpan={columns} style={{ ...td, textAlign: 'center', color: '#8a8fa8', padding: 24 }}>No students in this selection.</td></tr>;

// A learner who is not marked has an empty place, so an unused register can be filled in by hand.
export function RegisterPaper({ date, learners, statusOf, counts }) {
  return (
    <div style={card}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
        <div style={{ fontSize: 15, fontWeight: 800, color: '#2a2421' }}>
          Register — {date} <span style={{ fontWeight: 600, color: '#8a8fa8', fontSize: 12 }}>({learners.length - counts.none}/{learners.length} marked · {counts.present} present · {counts.late} late · {counts.absent} absent)</span>
        </div>
      </div>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead><tr><th style={th}>#</th><th style={th}>ADM</th><th style={th}>Student</th><th style={{ ...th, ...middle }}>Status</th></tr></thead>
        <tbody>
          {learners.map((s, i) => (
            <tr key={s.id} style={{ background: i % 2 ? '#fafafa' : '#fff' }}>
              <td style={{ ...td, color: '#8a8fa8', width: 40 }}>{i + 1}</td>
              <td style={{ ...td, width: 90 }}>{s.adm_no}</td>
              <td style={{ ...td, fontWeight: 600 }}>{s.first_name} {s.last_name}</td>
              <td style={{ ...td, ...middle, width: 300, fontWeight: 700, color: COLORS[statusOf(s)] }}>{WORDS[statusOf(s)]}</td>
            </tr>
          ))}
          {learners.length === 0 && none(4)}
        </tbody>
      </table>
    </div>
  );
}

const rateColor = (rate) => (rate === null ? '#8a8fa8' : rate >= 90 ? COLORS.present : rate >= 75 ? COLORS.late : COLORS.absent);

export function SummaryPaper({ from, to, rows, days }) {
  return (
    <div style={card}>
      <div style={{ fontSize: 15, fontWeight: 800, color: '#2a2421', marginBottom: 4 }}>Attendance Summary — {from} → {to}</div>
      <div style={{ fontSize: 12, color: '#8a8fa8', marginBottom: 14 }}>{days} school day{days === 1 ? '' : 's'} with registers in this range. Sorted lowest attendance first.</div>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead><tr><th style={th}>ADM</th><th style={th}>Student</th><th style={{ ...th, ...middle }}>Present</th><th style={{ ...th, ...middle }}>Late</th><th style={{ ...th, ...middle }}>Absent</th><th style={{ ...th, ...middle }}>Days Marked</th><th style={{ ...th, ...middle }}>Attendance %</th></tr></thead>
        <tbody>
          {rows.map(({ learner: s, ...r }) => (
            <tr key={s.id}>
              <td style={td}>{s.adm_no}</td>
              <td style={{ ...td, fontWeight: 600 }}>{s.first_name} {s.last_name}</td>
              <td style={{ ...td, ...middle, color: COLORS.present, fontWeight: 700 }}>{r.present}</td>
              <td style={{ ...td, ...middle, color: COLORS.late, fontWeight: 700 }}>{r.late}</td>
              <td style={{ ...td, ...middle, color: COLORS.absent, fontWeight: 700 }}>{r.absent}</td>
              <td style={{ ...td, ...middle }}>{r.marked}</td>
              <td style={{ ...td, ...middle, fontWeight: 800, color: rateColor(r.rate) }}>{r.rate === null ? '—' : `${r.rate}%`}</td>
            </tr>
          ))}
          {rows.length === 0 && none(7)}
        </tbody>
      </table>
    </div>
  );
}
