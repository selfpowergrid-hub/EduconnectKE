import { getStudentPhotoUrl } from '../lib/imageProcessing';
import { className } from '../lib/format';
import { CHART, shillings, shortGrade, signed } from '../lib/reportCards';

// A report card on paper, for one learner: on the screen to look through, in the print window
// and in the PDF file. It must stay as it is when the look of the app changes, so everything
// about its look is here, in plain hex colours (html2canvas cannot read newer ones).
// The cards of a whole class are written by lib/printCards.js: change one, change both.
//   card  from reportCards() in lib/reportCards.js

const PRINT_COLOR = { WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' };

// Faint horizontal rule at each grade's height, drawn behind the bars so
// every column reads cleanly against the axis.
const GridLines = ({ axis }) => axis.map((a, i) => (
  <div key={`gl${i}`} style={{ position: 'absolute', left: 0, right: 0, bottom: `${a.bottom}%`, borderTop: '1px solid #E5E7EB', ...PRINT_COLOR }} />
));

// Grouped bar chart spanning the whole band. Centered; bars are plain (no labels) — heights align to the grade axis.
const TrendChart = ({ chart }) => (
  <div style={{ display: 'flex', justifyContent: 'center', overflowX: 'auto', paddingTop: 14 }}>
    <div style={{ display: 'inline-flex', alignItems: 'flex-start' }}>
      {/* The grades, each at its own line. From the top: below the bars stand the terms. */}
      <div style={{ position: 'relative', width: 36, height: CHART.height, flexShrink: 0 }}>
        {chart.axis.map((a, i) => (
          <div key={i} style={{ position: 'absolute', right: 7, bottom: `calc(${a.bottom}% - 4px)`, fontSize: 9, fontWeight: 700, color: '#333', lineHeight: 1, letterSpacing: 0.3 }}>{a.label}</div>
        ))}
      </div>
      <div style={{ display: 'flex', alignItems: 'flex-start', borderLeft: '1px solid #333' }}>
        {chart.kcpeH > 0 && (
          <div style={{ borderRight: '1px solid #ccc' }}>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', height: CHART.height, width: 40, borderBottom: '1px solid #333' }}>
              <GridLines axis={chart.axis} />
              <div style={{ position: 'relative', width: CHART.bar, height: chart.kcpeH, background: CHART.entry, ...PRINT_COLOR }} />
            </div>
            <div style={{ height: 14 }} />
            <div style={{ fontSize: 8, fontWeight: 700, textAlign: 'center', borderTop: '1px solid #999', paddingTop: 2, letterSpacing: 0.3 }}>KCPE</div>
          </div>
        )}
        {chart.groups.map((gp, gi) => (
          <div key={gi} style={{ borderRight: gi < chart.groups.length - 1 ? '1px solid #ccc' : 'none' }}>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'flex-end', height: CHART.height, borderBottom: '1px solid #333' }}>
              <GridLines axis={chart.axis} />
              {gp.terms.map((tm, ti) => (
                <div key={ti} style={{ position: 'relative', width: CHART.slot, height: CHART.height, display: 'flex', justifyContent: 'center', alignItems: 'flex-end' }}>
                  {tm.h > 0 && <div style={{ position: 'relative', width: CHART.bar, height: tm.h, background: CHART.term, ...PRINT_COLOR }} />}
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', paddingTop: 2 }}>
              {gp.terms.map((tm, ti) => (
                <div key={ti} style={{ width: CHART.slot, textAlign: 'center', fontSize: 7.5, fontWeight: 600, color: '#444' }}>T{tm.term}</div>
              ))}
            </div>
            <div style={{ fontSize: 8.5, fontWeight: 800, textAlign: 'center', borderTop: '1px solid #999', paddingTop: 2, letterSpacing: 0.3 }}>{shortGrade(gp.label)}</div>
          </div>
        ))}
      </div>
    </div>
  </div>
);

// Every class of the level with its three terms, and the chart.
const Trend = ({ chart }) => {
  const thT = { border: '1px solid #999', padding: '3px 4px', background: '#f0f0f0', textAlign: 'center', fontSize: 9.5 };
  const tdT = { border: '1px solid #999', padding: '3px 4px', textAlign: 'center', fontSize: 9.5 };
  const row = (label, fn) => (
    <tr>
      <td style={{ ...tdT, fontWeight: 700, textAlign: 'left', whiteSpace: 'nowrap' }}>{label}</td>
      {chart.band.map(([code]) => [1, 2, 3].map(n => {
        const d = chart.slot(code, n);
        return <td key={`${code}${n}`} style={{ ...tdT, color: d ? '#000' : '#bbb' }}>{d ? fn(d) : '—'}</td>;
      }))}
    </tr>
  );
  return (
    <div style={{ border: '1px solid #000', padding: 10, marginBottom: 12 }}>
      <div style={{ fontWeight: 800, marginBottom: 6, fontSize: 12 }}>TREND ANALYSIS — {chart.label.toUpperCase()}</div>
      <table style={{ borderCollapse: 'collapse', width: '100%', tableLayout: 'fixed' }}>
        <thead>
          <tr>
            <th rowSpan={2} style={{ ...thT, width: 66 }}></th>
            {chart.band.map(([code, label]) => (
              <th key={code} colSpan={3} style={thT}>{shortGrade(label)}</th>
            ))}
          </tr>
          <tr>
            {chart.band.map(([code]) => [1, 2, 3].map(n => <th key={`${code}${n}`} style={thT}>T{n}</th>))}
          </tr>
        </thead>
        <tbody>
          {row('Points', d => d.points)}
          {row('Position', d => `${d.place}/${d.outOf}`)}
          {row('Mean Grade', d => d.grade)}
        </tbody>
      </table>
      <TrendChart chart={chart} />
    </div>
  );
};

export default function ReportCardPaper({ card, school, info, term, year, showPositions }) {
  const { learner, exams, place, entry, trend, fees, remarks } = card;
  return (
    <div style={{ maxWidth: 750, margin: '0 auto', border: '1px solid #000', padding: '20px', background: '#fff', fontSize: 12 }}>
      {/* Header: photo (left) · school info (centre) · logo (right) */}
      <div style={{
        display: 'grid', gridTemplateColumns: '110px 1fr 110px',
        gap: 16, alignItems: 'center',
        borderBottom: '2px solid #000', paddingBottom: 16, marginBottom: 16,
      }}>
        <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
          {learner.photo_path ? (
            <img
              src={getStudentPhotoUrl(learner.photo_path, learner.id)}
              alt={learner.first_name}
              style={{ width: 100, height: 100, objectFit: 'cover', border: '1px solid #000' }}
            />
          ) : (
            <div style={{
              width: 100, height: 100, border: '1px dashed #888',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: '#888', fontSize: 10, textAlign: 'center', padding: 4,
            }}>STUDENT PHOTO</div>
          )}
        </div>

        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 22, fontWeight: 900, letterSpacing: 1 }}>{school.schoolName?.toUpperCase() || 'INSTITUTION NAME'}</div>
          {school.address && (
            <div style={{ fontSize: 10, marginTop: 4 }}>{school.address}{school.county ? ` · ${school.county}` : ''}</div>
          )}
          <div style={{ fontSize: 11, fontWeight: 700, marginTop: 4 }}>MOTTO: {info?.motto?.toUpperCase() || 'EDUCATION FOR EXCELLENCE'}</div>
          <div style={{ fontSize: 10, marginTop: 4 }}>EMAIL: {school.email} · TEL: {school.phone}</div>
          <div style={{ display: 'inline-block', marginTop: 10, padding: '4px 20px', border: '2px solid #000', fontSize: 13, fontWeight: 900 }}>STUDENT PROGRESS REPORT</div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          {info?.logo_url ? (
            <img src={info.logo_url} alt="School Logo" style={{ width: 100, height: 100, objectFit: 'contain' }} />
          ) : (
            <div style={{
              width: 100, height: 100, border: '1px dashed #888',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              color: '#888', fontSize: 10, textAlign: 'center', padding: 4,
            }}>SCHOOL LOGO</div>
          )}
        </div>
      </div>

      {/* Student Info — bordered panel, three logical bands */}
      <div style={{ border: '1px solid #000', marginBottom: 16, fontSize: 13.5 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 20, padding: '10px 14px', borderBottom: '1px solid #bbb' }}>
          <div><b style={{ fontWeight: 800 }}>NAME:</b>&nbsp; {learner.first_name?.toUpperCase()} {learner.last_name?.toUpperCase()}</div>
          <div><b style={{ fontWeight: 800 }}>ADM NO:</b>&nbsp; {learner.adm_no}</div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px 20px', padding: '10px 14px', borderBottom: showPositions ? '1px solid #bbb' : 'none' }}>
          <div><b style={{ fontWeight: 800 }}>CLASS:</b>&nbsp; {className(learner.level_id)}</div>
          <div><b style={{ fontWeight: 800 }}>STREAM:</b>&nbsp; {card.stream}</div>
          <div><b style={{ fontWeight: 800 }}>TERM:</b>&nbsp; {term.toUpperCase()}</div>
          <div><b style={{ fontWeight: 800 }}>YEAR:</b>&nbsp; {year}</div>
          {learner.kcpe_score && <div><b style={{ fontWeight: 800 }}>KCPE:</b>&nbsp; {learner.kcpe_score}</div>}
        </div>
        {showPositions && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 20, padding: '10px 14px', background: '#f2f5f2' }}>
            {place.inClass && <div><b style={{ fontWeight: 800 }}>CLASS POSITION:</b>&nbsp; <span style={{ fontWeight: 900 }}>{place.inClass}</span></div>}
            <div><b style={{ fontWeight: 800 }}>STREAM POSITION:</b>&nbsp; <span style={{ fontWeight: 900 }}>{place.inStream}</span></div>
          </div>
        )}
      </div>

      {/* Marks Table */}
      <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 16 }}>
        <thead>
          <tr style={{ background: '#F0F2F5' }}>
            <th style={{ border: '1px solid #000', padding: '6px 8px', textAlign: 'left' }}>SUBJECT</th>
            {exams.map(e => (
              <th key={e.id} style={{ border: '1px solid #000', padding: '6px 8px', textAlign: 'center', minWidth: 60 }}>
                {e.name.toUpperCase()}
                <div style={{ fontSize: 9, fontWeight: 400, color: '#555' }}>/ {e.total_marks || 100}</div>
              </th>
            ))}
            <th style={{ border: '1px solid #000', padding: '6px 8px', textAlign: 'center', background: '#e8f5ee' }}>TOTAL</th>
            <th style={{ border: '1px solid #000', padding: '6px 8px', textAlign: 'center' }}>GRADE</th>
            <th style={{ border: '1px solid #000', padding: '6px 8px', textAlign: 'center', background: '#fff4e5' }}>CLASS BEST</th>
            <th style={{ border: '1px solid #000', padding: '6px 8px', textAlign: 'center' }} title="Position in subject">POS</th>
            <th style={{ border: '1px solid #000', padding: '6px 8px', textAlign: 'left' }}>REMARKS</th>
            <th style={{ border: '1px solid #000', padding: '6px 8px', textAlign: 'center' }} title="Subject teacher">TR</th>
          </tr>
        </thead>
        <tbody>
          {card.rows.map((row) => (
            <tr key={row.id}>
              <td style={{ border: '1px solid #000', padding: '6px 8px', color: '#1A1A2E' }}>{row.name}</td>
              {row.marks.map((sc, i) => (
                <td key={i} style={{ border: '1px solid #000', padding: '6px 8px', textAlign: 'center', color: '#1A1A2E', fontWeight: 600 }}>{sc}</td>
              ))}
              <td style={{ border: '1px solid #000', padding: '6px 8px', textAlign: 'center', fontWeight: 700, background: '#e8f5ee' }}>{row.score}</td>
              <td style={{ border: '1px solid #000', padding: '6px 8px', textAlign: 'center', fontWeight: 700 }}>{row.grade}</td>
              <td style={{ border: '1px solid #000', padding: '6px 8px', textAlign: 'center', background: '#fff4e5', color: '#BF6A02', fontWeight: 700 }}>{row.best}</td>
              <td style={{ border: '1px solid #000', padding: '6px 8px', textAlign: 'center', fontWeight: 700 }}>{row.place}</td>
              <td style={{ border: '1px solid #000', padding: '6px 8px', color: '#1A1A2E', fontSize: 11, fontWeight: 500 }}>{row.words}</td>
              <td style={{ border: '1px solid #000', padding: '6px 8px', textAlign: 'center', fontSize: 10.5, color: '#1A1A2E', fontWeight: 600 }}>{row.teacher}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr style={{ background: '#e8f5ee', color: '#1A1A2E' }}>
            <td style={{ border: '1px solid #000', padding: '6px 8px', fontWeight: 700 }}>SUMMARY</td>
            {exams.map((_, i) => <td key={i} style={{ border: '1px solid #000' }} />)}
            <td style={{ border: '1px solid #000', padding: '6px 8px', textAlign: 'center', fontWeight: 900 }}>{card.total}</td>
            <td style={{ border: '1px solid #000', padding: '6px 8px', textAlign: 'center', fontWeight: 900 }}>{card.grade}</td>
            <td style={{ border: '1px solid #000', padding: '6px 8px', textAlign: 'center' }}>AVG: {card.mean}</td>
            <td style={{ border: '1px solid #000' }} />
            <td style={{ border: '1px solid #000', padding: '6px 8px', color: '#1A1A2E', fontWeight: 500 }} colSpan={2}>{card.words}</td>
          </tr>
        </tfoot>
      </table>

      {/* Points · KCPE entry · V.A.P strip */}
      <div style={{ border: '1px solid #000', marginBottom: 12, display: 'grid', gridTemplateColumns: entry ? 'repeat(3, 1fr)' : '1fr', fontSize: 12.5 }}>
        <div style={{ padding: '8px 12px', borderRight: entry ? '1px solid #bbb' : 'none' }}>
          <b style={{ fontWeight: 800 }}>TOTAL POINTS:</b>&nbsp; <span style={{ fontWeight: 900 }}>{card.points.text}</span>
          <span style={{ color: '#555' }}> out of {card.points.most} points</span>
        </div>
        {entry && (
          <div style={{ padding: '8px 12px', borderRight: '1px solid #bbb' }}>
            <b style={{ fontWeight: 800 }}>KCPE ENTRY POSITION:</b>&nbsp; <span style={{ fontWeight: 900 }}>{entry.place}</span>
          </div>
        )}
        {entry && (
          <div style={{ padding: '8px 12px' }}>
            <b style={{ fontWeight: 800 }}>V.A.P:</b>&nbsp;
            <span style={{ fontWeight: 900, color: entry.added < 0 ? '#C0392B' : '#1B6B3A' }}>{signed(entry.added)}</span>
            <span style={{ color: '#555', fontSize: 10.5 }}> (value added vs entry)</span>
          </div>
        )}
      </div>

      {/* Trend Analysis — full-band table (every grade × 3 terms) + chart */}
      {trend && <Trend chart={trend} />}

      {/* School fees box (opt-in) + next-term date */}
      {(fees || info?.next_term_begins) && (
        <div style={{ display: 'flex', gap: 12, marginBottom: 12, alignItems: 'stretch', flexWrap: 'wrap' }}>
          {info?.next_term_begins && (
            <div style={{ flex: 1, minWidth: 200, border: '1px solid #000', padding: 10, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <span style={{ fontWeight: 800 }}>NEXT TERM BEGINS:&nbsp;</span>
              <span style={{ fontWeight: 900, textDecoration: 'underline' }}>{new Date(info.next_term_begins).toLocaleDateString('en-GB')}</span>
            </div>
          )}
          {fees && (
            <div style={{ flex: 1.4, minWidth: 240, border: '2px solid #000', padding: '8px 12px' }}>
              <div style={{ fontWeight: 900, fontSize: 12.5, borderBottom: '1px solid #999', paddingBottom: 4, marginBottom: 4 }}>SCHOOL FEES (KSHS)</div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 0' }}><span>{fees.owed < 0 ? 'Paid ahead' : 'Outstanding arrears'}</span><b style={{ fontFamily: 'monospace' }}>{shillings(Math.abs(fees.owed))}</b></div>
              {fees.next > 0 && <div style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 0' }}><span>Next term fees</span><b style={{ fontFamily: 'monospace' }}>{shillings(fees.next)}</b></div>}
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0', borderTop: '1px solid #999', fontWeight: 900 }}><span>Total amount</span><span style={{ fontFamily: 'monospace' }}>{shillings(fees.total)}</span></div>
            </div>
          )}
        </div>
      )}

      {/* Class Teacher's remarks — auto-filled with the overall-grade comment,
          with space + signature line. */}
      <div style={{ border: '1px solid #000', padding: '10px', marginBottom: 12 }}>
        <div style={{ fontWeight: 700, marginBottom: 5 }}>CLASS TEACHER'S REMARKS:</div>
        <div style={{ minHeight: 34, background: '#F9F9F9', color: '#1A1A2E', fontWeight: 500, padding: '2px 4px' }}>{remarks.teacher}</div>
        <div style={{ marginTop: 10, display: 'flex', justifyContent: 'space-between', fontSize: 11 }}>
          <span>Name: <u style={{ display: 'inline-block', minWidth: 150 }}>{card.classTeacher || ' '}</u> &nbsp; Sign: <u style={{ display: 'inline-block', minWidth: 70 }}>&nbsp;</u></span>
          <span>Date: <u style={{ display: 'inline-block', minWidth: 90 }}>&nbsp;</u></span>
        </div>
      </div>

      {/* Principal's remarks — from the configured comment set (blank if unset). */}
      <div style={{ border: '1px solid #000', padding: '10px', marginBottom: 20 }}>
        <div style={{ fontWeight: 700, marginBottom: 5 }}>PRINCIPAL'S REMARKS:</div>
        <div style={{ minHeight: 34, background: '#F9F9F9', color: '#1A1A2E', fontWeight: 500, padding: '2px 4px' }}>{remarks.principal || ' '}</div>
        <div style={{ marginTop: 10, display: 'flex', justifyContent: 'space-between', fontSize: 11 }}>
          <span>Name: <u style={{ display: 'inline-block', minWidth: 150 }}>{info?.principal_name || ' '}</u> &nbsp; Sign: <u style={{ display: 'inline-block', minWidth: 70 }}>&nbsp;</u></span>
          <span>Date: <u style={{ display: 'inline-block', minWidth: 90 }}>&nbsp;</u></span>
        </div>
      </div>

      {/* Parent / Guardian acknowledgement */}
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, padding: '4px 2px 0', marginBottom: 8 }}>
        <span><b style={{ fontWeight: 800 }}>Parent / Guardian:</b> Name: <u style={{ display: 'inline-block', minWidth: 150 }}>&nbsp;</u> &nbsp; Sign: <u style={{ display: 'inline-block', minWidth: 80 }}>&nbsp;</u></span>
        <span>Date: <u style={{ display: 'inline-block', minWidth: 90 }}>&nbsp;</u></span>
      </div>
    </div>
  );
}
