import { BW_FILTER, printCellFont } from '../components/PrintSizer';
import { className } from './format';
import { CHART, shillings, shortGrade, signed } from './reportCards';

// Report cards out of the app: those of a class, the one that is shown, and that one as a
// PDF file. The one that is shown is a picture of pages/ReportCardPaper.jsx. Those of a class
// are written here as text, because a page with 60 cards on it would be slow. They have to say
// the same: change one, change both.

// The element with the card of one learner.
export const PAPER = 'card-print';

const safe = (text) => String(text ?? '').replaceAll('<', '&lt;'); // what someone typed is no HTML

function printWindow(html, wait) {
  const win = window.open('', '_blank');
  win.document.write(html);
  win.document.close();
  // The photos come over the internet: wait for them too, but not for one that never comes.
  const last = Date.now() + 15_000;
  const print = () => {
    if (win.closed) return;
    if (Date.now() < last && [...(win.document.images || [])].some((picture) => !picture.complete)) setTimeout(print, 200);
    else win.print();
  };
  setTimeout(print, wait);
}

export function printCard({ scale, font, bw }) {
  const cellFont = printCellFont(font, 12);
  printWindow(`<html><head><title>Report Card</title><style>body{font-family:Arial;font-size:${cellFont}px;zoom:${scale / 100};padding:10mm;box-sizing:border-box;${bw ? `filter:${BW_FILTER};` : ''}} table{width:100%;border-collapse:collapse} th,td{border:1px solid #000;padding:${cellFont <= 10 ? '3px 5px' : '6px 8px'};font-size:${cellFont}px} @media print{@page{margin:0}}</style></head><body>${document.getElementById(PAPER).innerHTML}</body></html>`, 400);
}

// cards: from cardOf() in lib/reportCards.js. paper: { school, info, term, year, showPositions, photoOf },
// photoOf(path): the address of a photo, or null
export function printCards(cards, paper, { scale, font, bw }) {
  const cellFont = printCellFont(font, 12);
  printWindow(`<html><head><title>Bulk Report Cards</title>
    <style>
      body { font-family: Arial, sans-serif; font-size: ${cellFont}px; zoom: ${scale / 100}; ${bw ? `filter: ${BW_FILTER};` : ''} }
      table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
      th, td { border: 1px solid #000; padding: ${cellFont <= 10 ? '3px 5px' : '6px 8px'}; font-size: ${cellFont}px; }
      .page { max-width: 750px; margin: 0 auto; padding: calc(20px + 10mm); page-break-after: always; }
      .page:last-child { page-break-after: auto; }
      .header-grid { display: grid; grid-template-columns: 110px 1fr 110px; gap: 16px; align-items: center; border-bottom: 2px solid #000; padding-bottom: 16px; margin-bottom: 16px; }
      .header-school { text-align: center; }
      .header-photo, .header-logo { display: flex; }
      .header-photo { justify-content: flex-start; }
      .header-logo { justify-content: flex-end; }
      .photo-box, .logo-box { width: 100px; height: 100px; }
      .photo-box img { width: 100px; height: 100px; object-fit: cover; border: 1px solid #000; }
      .logo-box img { width: 100px; height: 100px; object-fit: contain; }
      .placeholder { width: 100px; height: 100px; border: 1px dashed #888; display: flex; align-items: center; justify-content: center; color: #888; font-size: 10px; text-align: center; padding: 4px; box-sizing: border-box; }
      .info-panel { border: 1px solid #000; margin-bottom: 16px; font-size: 13.5px; }
      .info-band { padding: 10px 14px; display: grid; gap: 8px 20px; }
      .info-name { grid-template-columns: 2fr 1fr; border-bottom: 1px solid #bbb; }
      .info-mid { grid-template-columns: repeat(3, 1fr); border-bottom: 1px solid #bbb; }
      .info-mid-last { border-bottom: none; }
      .info-pos { grid-template-columns: repeat(2, 1fr); background: #f2f5f2; }
      .info-band b { font-weight: 800; }
      .tfoot-row { background: #e8f5ee; color: #1A1A2E; }
      .remarks { border: 1px solid #000; padding: 10px; margin-bottom: 12px; }
      .rem-sign { margin-top: 10px; display: flex; justify-content: space-between; font-size: 11px; }
      .rem-sign u { display: inline-block; }
      .pts-strip { border: 1px solid #000; margin-bottom: 12px; display: flex; flex-wrap: wrap; font-size: 12px; }
      .pts-strip > div { padding: 7px 12px; border-right: 1px solid #bbb; }
      .pts-strip > div:last-child { border-right: none; }
      .trend { border: 1px solid #000; padding: 8px 10px; margin-bottom: 12px; }
      .trend table td, .trend table th { border: 1px solid #999; padding: 2px 7px; }
      * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      @media print { @page { margin: 0; } }
    </style></head><body>${cards.map((card) => cardHTML(card, paper)).join('')}</body></html>`, 600);
}

function cardHTML(card, { school, info, term, year, showPositions, photoOf }) {
  const { learner, exams, place, entry, trend, fees, remarks } = card;
  const photo = photoOf(learner.photo_path);
  return `<div class="page">
        <div class="header-grid">
          <div class="header-photo">
            ${photo
              ? `<div class="photo-box"><img src="${safe(photo)}" alt="" /></div>`
              : `<div class="placeholder">STUDENT PHOTO</div>`}
          </div>
          <div class="header-school">
            <div style="font-size:20px;font-weight:900">${safe(school.schoolName).toUpperCase()}</div>
            ${school.address ? `<div style="font-size:10px;margin-top:4px">${safe(school.address)}${school.county ? ` · ${safe(school.county)}` : ''}</div>` : ''}
            <div style="font-size:11px;font-weight:700;margin-top:4px">MOTTO: ${safe(info?.motto || 'EDUCATION FOR EXCELLENCE').toUpperCase()}</div>
            <div style="font-size:10px;margin-top:4px">EMAIL: ${school.email || ''} · TEL: ${school.phone || ''}</div>
            <div style="display:inline-block;margin-top:10px;padding:4px 20px;border:2px solid #000;font-size:13px;font-weight:900">STUDENT PROGRESS REPORT</div>
          </div>
          <div class="header-logo">
            ${info?.logo_url
              ? `<div class="logo-box"><img src="${info.logo_url}" alt="School Logo" /></div>`
              : `<div class="placeholder">SCHOOL LOGO</div>`}
          </div>
        </div>
        <div class="info-panel">
          <div class="info-band info-name">
            <div><b>NAME:</b>&nbsp; ${safe(learner.first_name).toUpperCase()} ${safe(learner.last_name).toUpperCase()}</div>
            <div><b>ADM NO:</b>&nbsp; ${safe(learner.adm_no)}</div>
          </div>
          <div class="info-band info-mid${showPositions ? '' : ' info-mid-last'}">
            <div><b>CLASS:</b>&nbsp; ${className(learner.level_id)}</div>
            <div><b>STREAM:</b>&nbsp; ${safe(card.stream)}</div>
            <div><b>TERM:</b>&nbsp; ${term.toUpperCase()}</div>
            <div><b>YEAR:</b>&nbsp; ${year}</div>
            ${learner.kcpe_score ? `<div><b>KCPE:</b>&nbsp; ${learner.kcpe_score}</div>` : ''}
          </div>
          ${showPositions ? `<div class="info-band info-pos">
            ${place.inClass ? `<div><b>CLASS POSITION:</b>&nbsp; <span style="font-weight:900">${place.inClass}</span></div>
            ` : ''}<div><b>STREAM POSITION:</b>&nbsp; <span style="font-weight:900">${place.inStream}</span></div>
          </div>` : ''}
        </div>
        <table>
          <thead><tr style="background:#F0F2F5">
            <th style="text-align:left">SUBJECT</th>
            ${exams.map(e => `<th style="text-align:center">${safe(e.name).toUpperCase()}<div style="font-size:9px;font-weight:400;color:#555">/ ${e.total_marks || 100}</div></th>`).join('')}
            <th style="text-align:center;background:#e8f5ee">TOTAL</th>
            <th style="text-align:center">GRADE</th>
            <th style="text-align:center;background:#fff4e5">CLASS BEST</th>
            <th style="text-align:center">POS</th>
            <th style="text-align:left">REMARKS</th>
            <th style="text-align:center">TR</th>
          </tr></thead>
          <tbody>
            ${card.rows.map((row) => `
              <tr>
                <td style="color:#1A1A2E">${safe(row.name)}</td>
                ${row.marks.map(sc => `<td style="text-align:center;color:#1A1A2E;font-weight:600">${sc}</td>`).join('')}
                <td style="text-align:center;font-weight:700;background:#e8f5ee">${row.score}</td>
                <td style="text-align:center;font-weight:700">${row.grade}</td>
                <td style="text-align:center;background:#fff4e5;font-weight:700">${row.best}</td>
                <td style="text-align:center;font-weight:700">${row.place}</td>
                <td style="font-size:11px;color:#1A1A2E;font-weight:500">${safe(row.words)}</td>
                <td style="text-align:center;font-size:10px;color:#1A1A2E;font-weight:600">${safe(row.teacher)}</td>
              </tr>`).join('')}
          </tbody>
          <tfoot>
            <tr class="tfoot-row">
              <td><b>SUMMARY</b></td>
              ${exams.map(() => '<td></td>').join('')}
              <td style="text-align:center;font-weight:900">${card.total}</td>
              <td style="text-align:center;font-weight:900">${card.grade}</td>
              <td style="text-align:center">AVG: ${card.mean}</td>
              <td></td>
              <td colspan="2" style="color:#1A1A2E;font-weight:500">${safe(card.words)}</td>
            </tr>
          </tfoot>
        </table>
        <div class="pts-strip">
          <div><b>TOTAL POINTS:</b>&nbsp; <span style="font-weight:900">${card.points.text}</span> <span style="color:#555">out of ${card.points.most} points</span></div>
          ${entry ? `<div><b>KCPE ENTRY POSITION:</b>&nbsp; <span style="font-weight:900">${entry.place}</span></div>` : ''}
          ${entry ? `<div><b>V.A.P:</b>&nbsp; <span style="font-weight:900;color:${entry.added < 0 ? '#C0392B' : '#1B6B3A'}">${signed(entry.added)}</span></div>` : ''}
        </div>
        ${trend ? trendHTML(trend) : ''}
        ${(fees || info?.next_term_begins) ? `
        <div style="display:flex;gap:12px;margin-bottom:12px;flex-wrap:wrap">
          ${info?.next_term_begins ? `<div style="flex:1;min-width:200px;border:1px solid #000;padding:10px;display:flex;align-items:center;justify-content:center"><b>NEXT TERM BEGINS:&nbsp;</b><span style="font-weight:900;text-decoration:underline">${new Date(info.next_term_begins).toLocaleDateString('en-GB')}</span></div>` : ''}
          ${fees ? `<div style="flex:1.4;min-width:240px;border:2px solid #000;padding:8px 12px">
            <div style="font-weight:900;font-size:12px;border-bottom:1px solid #999;padding-bottom:4px;margin-bottom:4px">SCHOOL FEES (KSHS)</div>
            <div style="display:flex;justify-content:space-between;padding:2px 0"><span>${fees.owed < 0 ? 'Paid ahead' : 'Outstanding arrears'}</span><b style="font-family:monospace">${shillings(Math.abs(fees.owed))}</b></div>
            ${fees.next > 0 ? `<div style="display:flex;justify-content:space-between;padding:2px 0"><span>Next term fees</span><b style="font-family:monospace">${shillings(fees.next)}</b></div>` : ''}
            <div style="display:flex;justify-content:space-between;padding:3px 0;border-top:1px solid #999;font-weight:900"><span>Total amount</span><span style="font-family:monospace">${shillings(fees.total)}</span></div>
          </div>` : ''}
        </div>` : ''}
        <div class="remarks">
          <b>CLASS TEACHER'S REMARKS:</b>
          <div style="min-height:34px;background:#F9F9F9;color:#1A1A2E;font-weight:500;padding:2px 4px">${safe(remarks.teacher)}</div>
          <div class="rem-sign"><span>Name: <u>&nbsp;&nbsp;${safe(card.classTeacher) || '&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;'}&nbsp;&nbsp;</u> &nbsp; Sign: <u>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</u></span><span>Date: <u>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</u></span></div>
        </div>
        <div class="remarks">
          <b>PRINCIPAL'S REMARKS:</b>
          <div style="min-height:34px;background:#F9F9F9;color:#1A1A2E;font-weight:500;padding:2px 4px">${safe(remarks.principal) || '&nbsp;'}</div>
          <div class="rem-sign"><span>Name: <u>&nbsp;&nbsp;${safe(info?.principal_name) || '&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;'}&nbsp;&nbsp;</u> &nbsp; Sign: <u>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</u></span><span>Date: <u>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</u></span></div>
        </div>
        <div class="rem-sign" style="padding:4px 2px 0"><span><b>Parent / Guardian:</b> Name: <u>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</u> &nbsp; Sign: <u>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</u></span><span>Date: <u>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</u></span></div>
      </div>`;
}

function trendHTML(chart) {
  const cell = (code, n, fn) => {
    const d = chart.slot(code, n);
    return `<td style="text-align:center;${d ? '' : 'color:#bbb'}">${d ? fn(d) : '—'}</td>`;
  };
  const row = (label, fn) => `<tr><td style="font-weight:700;white-space:nowrap">${label}</td>${chart.band.map(([code]) => [1, 2, 3].map(n => cell(code, n, fn)).join('')).join('')}</tr>`;
  return `
        <div class="trend">
          <b style="font-size:11px">TREND ANALYSIS — ${chart.label.toUpperCase()}</b>
          <table style="width:100%;table-layout:fixed;font-size:9px;margin-top:5px">
            <thead>
              <tr><th rowspan="2" style="width:60px"></th>${chart.band.map(([, label]) => `<th colspan="3" style="text-align:center">${shortGrade(label)}</th>`).join('')}</tr>
              <tr>${chart.band.map(() => [1, 2, 3].map(n => `<th style="text-align:center">T${n}</th>`).join('')).join('')}</tr>
            </thead>
            <tbody>
              ${row('Points', d => d.points)}
              ${row('Position', d => `${d.place}/${d.outOf}`)}
              ${row('Mean Grade', d => d.grade)}
            </tbody>
          </table>
          ${chartHTML(chart)}
        </div>`;
}

function chartHTML(chart) {
  const pc = '-webkit-print-color-adjust:exact;print-color-adjust:exact';
  const axis = chart.axis.map(a => `<div style="position:absolute;right:7px;bottom:calc(${a.bottom}% - 4px);font-size:9px;font-weight:700;color:#333;line-height:1;letter-spacing:0.3px">${a.label}</div>`).join('');
  const grid = chart.axis.map(a => `<div style="position:absolute;left:0;right:0;bottom:${a.bottom}%;border-top:1px solid #E5E7EB;${pc}"></div>`).join('');
  const kcpe = chart.kcpeH > 0 ? `<div style="border-right:1px solid #ccc">
    <div style="position:relative;display:flex;align-items:flex-end;justify-content:center;height:${CHART.height}px;width:40px;border-bottom:1px solid #333">${grid}<div style="position:relative;width:${CHART.bar}px;height:${chart.kcpeH}px;background:${CHART.entry};${pc}"></div></div>
    <div style="height:14px"></div>
    <div style="font-size:8px;font-weight:700;text-align:center;border-top:1px solid #999;padding-top:2px;letter-spacing:0.3px">KCPE</div></div>` : '';
  const groups = chart.groups.map((gp, gi) => {
    const bars = gp.terms.map(tm => `<div style="position:relative;width:${CHART.slot}px;height:${CHART.height}px;display:flex;justify-content:center;align-items:flex-end">${tm.h > 0 ? `<div style="position:relative;width:${CHART.bar}px;height:${tm.h}px;background:${CHART.term};${pc}"></div>` : ''}</div>`).join('');
    const terms = gp.terms.map(tm => `<div style="width:${CHART.slot}px;text-align:center;font-size:7.5px;font-weight:600;color:#444">T${tm.term}</div>`).join('');
    return `<div style="border-right:${gi < chart.groups.length - 1 ? '1px solid #ccc' : 'none'}">
      <div style="position:relative;display:flex;align-items:flex-end;height:${CHART.height}px;border-bottom:1px solid #333">${grid}${bars}</div>
      <div style="display:flex;padding-top:2px">${terms}</div>
      <div style="font-size:8.5px;font-weight:800;text-align:center;border-top:1px solid #999;padding-top:2px;letter-spacing:0.3px">${shortGrade(gp.label)}</div></div>`;
  }).join('');
  return `<div style="display:flex;justify-content:center;overflow-x:auto;padding-top:14px"><div style="display:inline-flex;align-items:flex-start">
    <div style="position:relative;width:36px;height:${CHART.height}px;flex-shrink:0">${axis}</div>
    <div style="display:flex;align-items:flex-start;border-left:1px solid #333">${kcpe}${groups}</div></div></div>`;
}

/* ---- The PDF file ---- */

const PAGE = { width: 210, height: 297, margin: 8 }; // A4 in mm
const SMALLEST = 0.65; // a card that is a little too long is made smaller, but stays easy to read

// Where the pages end, in dots from the top of the card: below a whole block, never through it.
function pageEnds(ends, height, room) {
  const pages = [];
  for (let from = 0; from < height; from = pages.at(-1)) {
    const last = height - from <= room + 1 ? height : ends.filter((end) => end > from && end <= from + room).at(-1);
    pages.push(last || from + room);
  }
  return pages;
}

// The card as a file, the same on every screen: the picture is made from a page of its own,
// as wide as the card. The two libraries come only when someone asks for this.
export async function cardPdf() {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')]);
  const paper = document.getElementById(PAPER);
  let ends = [];
  const canvas = await html2canvas(paper, {
    scale: 2, backgroundColor: '#fff', useCORS: true, windowWidth: 1366,
    onclone: (doc, card) => {
      doc.body.replaceChildren(card);
      doc.body.style.cssText = 'display:block;margin:0';
      const top = card.getBoundingClientRect().top;
      ends = [...card.firstElementChild.children].map((block) => block.getBoundingClientRect().bottom - top + 4); // in the gap below it
    },
  });
  const picture = canvas.toDataURL('image/jpeg', 0.92);
  const height = canvas.height / 2;
  const width = canvas.width / 2;

  const usable = { width: PAGE.width - PAGE.margin * 2, height: PAGE.height - PAGE.margin * 2 };
  const whole = (usable.height / height) * (width / usable.width); // to get it on one page
  const size = whole >= SMALLEST ? Math.min(1, whole) : 1;
  const mm = (usable.width * size) / width; // of one dot
  const pdf = new jsPDF('p', 'mm', 'a4');
  let from = 0;
  pageEnds(ends, height, usable.height / mm).forEach((end, i) => {
    if (i) pdf.addPage();
    // The whole picture every time, moved up. White hides what belongs on the other pages.
    pdf.addImage(picture, 'JPEG', (PAGE.width - usable.width * size) / 2, PAGE.margin - from * mm, usable.width * size, height * mm);
    pdf.setFillColor(255, 255, 255);
    pdf.rect(0, 0, PAGE.width, PAGE.margin, 'F');
    pdf.rect(0, PAGE.margin + (end - from) * mm, PAGE.width, PAGE.height, 'F');
    from = end;
  });
  return pdf;
}
