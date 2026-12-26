// The list of learners and the list of staff on paper. They are written out here, apart from
// the pages, so that they stay as they are when the look of the app changes.

import { className, genderOf, nameOf } from './format';

export const safe = (text) => String(text ?? '').replace(/&(?=[#\w])/g, '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;'); // what someone typed is no HTML

// The window prints when its pictures are there.
const PRINTS_ITSELF = `<script>
            window.onload = () => {
              window.print();
              setTimeout(() => window.close(), 500);
            };
          </script>`;

function open(html) {
  const win = window.open('', '_blank');
  win.document.write(html);
  win.document.close();
}

// scope: which learners, under the title. logo: of the school, if it has one.
export function printLearners({ school, logo, scope, learners }) {
  open(`
      <html>
        <head>
          <title>Student List - ${safe(school.schoolName)}</title>
          <style>
            body { font-family: 'Inter', sans-serif; color: #2a2421; padding: 40px; }
            .header { display: flex; align-items: center; justify-content: space-between; border-bottom: 2px solid #D4AF37; padding-bottom: 20px; margin-bottom: 30px; }
            .school-info { display: flex; align-items: center; gap: 15px; }
            .school-logo { width: 60px; height: 60px; border-radius: 8px; object-fit: contain; }
            .school-name { font-size: 24px; font-weight: 800; margin: 0; font-family: 'EB Garamond', serif; }
            .report-title { text-align: right; }
            .report-title h2 { margin: 0; color: #D4AF37; text-transform: uppercase; letter-spacing: 2px; font-size: 18px; }
            .report-title p { margin: 5px 0 0; color: #8a8fa8; font-size: 12px; }
            table { width: 100%; border-collapse: collapse; margin-top: 20px; }
            th { background: #f9f7f2; text-align: left; padding: 12px; font-size: 11px; text-transform: uppercase; color: #8a8fa8; border-bottom: 1px solid #e6dfd8; }
            td { padding: 12px; font-size: 13px; border-bottom: 1px solid #f0ece6; }
            .footer { margin-top: 50px; border-top: 1px solid #e6dfd8; padding-top: 20px; display: flex; justify-content: space-between; font-size: 10px; color: #a0a5b8; }
            @media print {
              @page { margin: 20mm; }
              body { padding: 0; }
            }
          </style>
        </head>
        <body>
          <div class="header">
            <div class="school-info">
              ${logo ? `<img src="${safe(logo)}" class="school-logo" />` : ''}
              <div>
                <h1 class="school-name">${safe(school.schoolName || 'Institution')}</h1>
                <p style="margin:0; font-size:12px; color:#8a8fa8;">${safe([school.county && `${school.county} County`, school.subCounty].filter(Boolean).join(' · '))}</p>
              </div>
            </div>
            <div class="report-title">
              <h2>Student Enrollment List</h2>
              <p>${safe(scope)}</p>
              <p>Generated on: ${new Date().toLocaleDateString()}</p>
            </div>
          </div>
          <table>
            <thead>
              <tr>
                <th>ADM No.</th>
                <th>Full Name</th>
                <th>Grade</th>
                <th>Stream</th>
                <th>Gender</th>
              </tr>
            </thead>
            <tbody>
              ${learners.map((one) => `
                <tr>
                  <td><strong>${safe(one.adm_no)}</strong></td>
                  <td>${safe(nameOf(one))}</td>
                  <td>${safe(className(one.level_id) || '-')}</td>
                  <td>${safe(one.streams?.name || '-')}</td>
                  <td>${{ M: 'Male', F: 'Female' }[genderOf(one)] || '-'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
          <div class="footer">
            <span>LogiQ-Taaluma Educational Management System</span>
            <span>Total Students: ${learners.length}</span>
          </div>
          ${PRINTS_ITSELF}
        </body>
      </html>
    `);
}

// groups: [{ name, staff }], or one without a name when the list is not in groups.
export function printStaff({ school, title, groups }) {
  const line = (one) => `
                <tr>
                  <td><strong>${safe(one.full_name)}</strong></td>
                  <td>${safe(one.role || (one.type === 'Teaching' ? 'Teacher' : 'Staff'))}</td>
                  <td>${safe(one.type)}</td>
                  <td>${safe(one.tsc_no || 'N/A')}</td>
                  <td>${safe((one.subjects || []).join(', ') || 'General')}</td>
                  <td>${safe(one.phone)}<br/><small>${safe(one.email)}</small></td>
                </tr>
              `;
  open(`
      <html>
        <head>
          <title>${safe(title)}</title>
          <style>
            body { font-family: sans-serif; padding: 40px; color: #1A1A2E; }
            h1 { color: #1B6B3A; border-bottom: 2px solid #1B6B3A; padding-bottom: 10px; }
            table { width: 100%; border-collapse: collapse; margin-top: 20px; }
            th, td { border: 1px solid #E8EAF0; padding: 12px; text-align: left; font-size: 12px; }
            th { background: #F8FAFC; color: #8A8FA8; text-transform: uppercase; }
            .header-info { margin-bottom: 30px; display: flex; justify-content: space-between; }
          </style>
        </head>
        <body>
          <div class="header-info">
            <div>
              <h1>${safe(school.schoolName || 'LogiQ-Taaluma School')}</h1>
              <p>Staff Management Report</p>
            </div>
            <div style="text-align: right;">
              <p><strong>Date:</strong> ${new Date().toLocaleDateString()}</p>
              <p><strong>Report Type:</strong> ${safe(title)}</p>
            </div>
          </div>
          
          <table>
            <thead>
              <tr>
                <th>Staff Name</th>
                <th>Role</th>
                <th>Type</th>
                <th>TSC No.</th>
                <th>Subject/Dept</th>
                <th>Contact</th>
              </tr>
            </thead>
            <tbody>
              ${groups.map(({ name, staff }) => `${name ? `<tr><td colspan="6" style="background: #EBF3FB;"><strong>${safe(name)} (${staff.length})</strong></td></tr>` : ''}${staff.map(line).join('')}`).join('')}
            </tbody>
          </table>
          
          <div style="margin-top: 50px; border-top: 1px solid #eee; padding-top: 20px; font-size: 10px; color: #888; text-align: center;">
            This report was automatically generated by LogiQ-Taaluma Management System.
          </div>
          ${PRINTS_ITSELF}
        </body>
      </html>
    `);
}
