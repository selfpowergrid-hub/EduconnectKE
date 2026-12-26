import Letterhead from '../components/Letterhead';

// The lists of School reports on paper. They must stay as they are when the look of the app
// changes, so their look is all here. What is in them comes from lib/schoolLists.js.

const th = { border: '1px solid #e6dfd8', padding: '8px 10px', textAlign: 'left', fontWeight: 700, background: '#faf8f5', fontSize: 11.5, textTransform: 'uppercase' };
const td = { border: '1px solid #e6dfd8', padding: '7px 10px', fontSize: 12.5 };
const thC = { ...th, textAlign: 'center' };
const tdC = { ...td, textAlign: 'center' };
const strong = { ...td, fontWeight: 600 };
const capital = { ...td, textTransform: 'capitalize' };
const card = { background: '#fff', border: '1px solid #e6dfd8', borderRadius: 12, padding: 18, marginBottom: 16 };
const heading = { fontSize: 15, fontWeight: 800, color: '#2a2421', marginBottom: 12 };
const RED = '#C0392B';

const Name = ({ learner }) => <>{learner.first_name} {learner.last_name}</>;
const Heads = ({ labels }) => labels.map((label) => <th key={label} style={th}>{label}</th>);
const Page = ({ title, children }) => (
  <div style={card}>
    <div style={heading}>{title}</div>
    <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', borderCollapse: 'collapse' }}>{children}</table></div>
  </div>
);

const Students = ({ rows, title }) => (
  <Page title={`${title} (${rows.length} students)`}>
    <thead><tr><th style={{ ...th, width: 40 }}>#</th><th style={th}>ADM No</th><th style={th}>Student Name</th><th style={thC}>Gender</th><Heads labels={['Class', 'Stream', 'Boarding']} /></tr></thead>
    <tbody>
      {rows.map(({ learner, stream, className }, i) => (
        <tr key={learner.id} style={{ background: i % 2 ? '#fafafa' : '#fff' }}>
          <td style={{ ...td, color: '#8a8fa8' }}>{i + 1}</td>
          <td style={{ ...td, fontWeight: 700 }}>{learner.adm_no}</td>
          <td style={strong}><Name learner={learner} /></td>
          <td style={tdC}>{learner.gender || '—'}</td>
          <td style={td}>{className}</td>
          <td style={td}>{stream || '—'}</td>
          <td style={capital}>{learner.boarding_status || '—'}</td>
        </tr>
      ))}
    </tbody>
  </Page>
);

const Guardians = ({ rows, title }) => (
  <Page title={`${title} (${rows.length} students)`}>
    <thead><tr><Heads labels={['ADM', 'Student', 'Class', 'Stream', 'Guardian', 'Relationship', 'Phone', 'Email']} /></tr></thead>
    <tbody>
      {rows.map(({ learner, family, stream, className }) => (family.length ? family.map((one, i) => (
        <tr key={one.id} style={{ background: i > 0 ? '#faf8f5' : undefined }}>
          <td style={td}>{i === 0 ? learner.adm_no : ''}</td>
          <td style={strong}>{i === 0 ? `${learner.first_name} ${learner.last_name}` : ''}</td>
          <td style={td}>{i === 0 ? className : ''}</td>
          <td style={td}>{i === 0 ? stream || '—' : ''}</td>
          <td style={strong}>{one.full_name || '—'}{one.is_primary ? ' ⭐' : ''}</td>
          <td style={capital}>{one.relationship}</td>
          <td style={td}>{one.phone || '—'}</td>
          <td style={td}>{one.email || '—'}</td>
        </tr>
      )) : (
        <tr key={learner.id}>
          <td style={td}>{learner.adm_no}</td><td style={strong}><Name learner={learner} /></td>
          <td style={td}>{className}</td><td style={td}>{stream || '—'}</td>
          <td style={{ ...td, color: RED }} colSpan={2}>No guardian on record</td>
          <td style={td}>{learner.parent_phone || '—'}</td><td style={td}>—</td>
        </tr>
      )))}
    </tbody>
  </Page>
);

const Emergency = ({ rows, title }) => (
  <Page title={`${title} (${rows.length} students)`}>
    <thead><tr><Heads labels={['ADM', 'Student', 'Class', 'Stream', 'Contact Person', 'Relationship', 'Phone']} /></tr></thead>
    <tbody>
      {rows.map(({ learner, contact, stream, className }) => (
        <tr key={learner.id}>
          <td style={td}>{learner.adm_no}</td>
          <td style={strong}><Name learner={learner} /></td>
          <td style={td}>{className}</td>
          <td style={td}>{stream || '—'}</td>
          <td style={{ ...strong, color: contact ? undefined : RED }}>{contact?.full_name || (contact ? '(phone only)' : 'MISSING')}</td>
          <td style={capital}>{contact?.relationship || '—'}</td>
          <td style={{ ...td, fontWeight: 700 }}>{contact?.phone || '—'}</td>
        </tr>
      ))}
    </tbody>
  </Page>
);

const Kemis = ({ rows, captured, title }) => (
  <div>
    <div style={{ ...card, display: 'flex', gap: 20, flexWrap: 'wrap' }}>
      {captured.map(({ label, percent }) => (
        <div key={label} style={{ flex: 1, minWidth: 150, textAlign: 'center' }}>
          <div style={{ fontSize: 26, fontWeight: 900, color: percent === 100 ? '#1B6B3A' : percent >= 50 ? '#D97706' : RED }}>{percent}%</div>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#8a8fa8', textTransform: 'uppercase' }}>{label} captured</div>
        </div>
      ))}
    </div>
    <Page title={`${title} (${rows.length} learners)`}>
      <thead><tr><Heads labels={['UPI / Maisha', 'ADM', 'Name', 'Gender', 'DOB', 'Birth Cert', 'Nationality', 'Grade', 'Boarding', 'SNE']} /></tr></thead>
      <tbody>
        {rows.map(({ learner, className }) => (
          <tr key={learner.id}>
            <td style={{ ...td, fontWeight: 700, color: learner.upi_number ? '#1B6B3A' : RED }}>{learner.upi_number || 'MISSING'}</td>
            <td style={td}>{learner.adm_no}</td>
            <td style={strong}><Name learner={learner} /></td>
            <td style={tdC}>{learner.gender || '—'}</td>
            <td style={td}>{learner.date_of_birth || '—'}</td>
            <td style={td}>{learner.birth_cert_no || '—'}</td>
            <td style={td}>{learner.nationality || 'Kenyan'}</td>
            <td style={td}>{className}</td>
            <td style={td}>{learner.boarding_status || '—'}</td>
            <td style={td}>{learner.special_needs || 'None'}</td>
          </tr>
        ))}
      </tbody>
    </Page>
  </div>
);

const Enrolment = ({ enrolment, total, title }) => (
  <div style={card}>
    <div style={heading}>{title} — {new Date().toLocaleDateString()}</div>
    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
      <thead><tr><th style={th}>Grade</th>{['Boys', 'Girls', 'Total', 'Boarders', 'Day'].map((label) => <th key={label} style={thC}>{label}</th>)}</tr></thead>
      <tbody>
        {enrolment.map((row) => (
          <tr key={row.code}>
            <td style={strong}>{row.name}</td>
            <td style={tdC}>{row.boys}</td><td style={tdC}>{row.girls}</td>
            <td style={{ ...tdC, fontWeight: 800 }}>{row.total}</td>
            <td style={tdC}>{row.boarders}</td><td style={tdC}>{row.day}</td>
          </tr>
        ))}
      </tbody>
      <tfoot><tr style={{ background: '#eef3ee', fontWeight: 800 }}>
        <td style={td}>TOTAL</td>
        <td style={tdC}>{total.boys}</td><td style={tdC}>{total.girls}</td>
        <td style={tdC}>{total.total}</td><td style={tdC}>{total.boarders}</td><td style={tdC}>{total.day}</td>
      </tr></tfoot>
    </table>
    {total.unknown > 0 && <div style={{ marginTop: 8, fontSize: 11, color: '#8a8fa8' }}>The total includes {total.unknown} student{total.unknown === 1 ? '' : 's'} whose gender is not on record.</div>}
  </div>
);

const PAPERS = { students: Students, guardians: Guardians, emergency: Emergency, kemis: Kemis, enrolment: Enrolment };

// list: what schoolLists() gives. scope: which classes, under the title.
export default function SchoolListPaper({ id, list, title, scope, school, info }) {
  const Paper = PAPERS[id];
  return (
    <>
      <Letterhead schoolConfig={school} schoolInfo={info} title={title} subtitle={`${scope} · ${new Date().toLocaleDateString()}`} />
      <Paper {...list} title={title} />
    </>
  );
}
