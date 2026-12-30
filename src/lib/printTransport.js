// What Transport prints: the lists of a bus for the week, with boxes to tick, how every day scholar
// comes and goes, and the bus codes to hand out. No database here: the print check reads this file.

import { count } from './format';
import { openPaper, printed, printList, whole } from './printLibrary';
import { safe } from './printPeople';
import { byStop, classOf, clock, codeInWords, phoneOf, WAYS } from './transport';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const WHEN = { morning: { title: 'Morning, to school', gets: 'gets on' }, afternoon: { title: 'Afternoon, home', gets: 'gets off' } };

// A page for the morning and one for the afternoon of each bus.
//   buses  [get_transport_bus()]
export function printBusLists({ school, logo, buses }) {
  const page = (bus, when) => {
    const stops = byStop(bus, when).filter((stop) => stop.riders.length || stop.id !== 'none');
    let n = 0;
    const line = (one) => {
      n += 1;
      const more = [one.note, when === 'afternoon' && one.collect_by && `Collected by ${one.collect_by}${one.collect_phone ? `, ${one.collect_phone}` : ''}`].filter(Boolean).join('. ');
      return `<tr><td class="num dim">${n}</td><td class="code">${safe(one.adm_no)}</td><td>${safe(one.name)}${more ? `<small>${safe(more)}</small>` : ''}</td><td>${whole(safe(classOf(one)))}</td><td class="code">${safe(phoneOf(one))}</td>${DAYS.map(() => '<td class="box"></td>').join('')}</tr>`;
    };
    const rows = stops.map((stop) => `<tr class="group"><td colspan="${5 + DAYS.length}">${safe([clock(stop.time), stop.name].filter(Boolean).join('  '))}<small>${stop.riders.length ? `${stop.riders.length} ${WHEN[when].gets.replace('gets', stop.riders.length === 1 ? 'gets' : 'get')}` : 'nobody'}</small></td></tr>${stop.riders.map(line).join('')}`).join('');
    const about = [bus.plate, bus.route, bus.driver && `Driver: ${bus.driver.name}${bus.driver.phone ? ` (${bus.driver.phone})` : ''}`, bus.assistant && `Assistant: ${bus.assistant.name}${bus.assistant.phone ? ` (${bus.assistant.phone})` : ''}`].filter(Boolean).join(' · ');
    return `<section class="bus"><h2>${safe(bus.name)}: ${WHEN[when].title}</h2>
      <p class="about">${safe(about)}</p><p class="about">${count(bus[when], 'learner')}, ${count(bus.seats, 'seat')}. ${printed()}. Week of <span class="dots"></span></p>
      <table><thead><tr><th></th><th>Adm. no.</th><th>Name</th><th>Class</th><th>Parent’s phone</th>${DAYS.map((one) => `<th class="box">${one}</th>`).join('')}</tr></thead><tbody>${rows || `<tr><td colspan="${5 + DAYS.length}">Nobody has a seat.</td></tr>`}</tbody></table></section>`;
  };
  return openPaper({
    school, logo, corner: 'Transport', title: buses.length === 1 ? `Learners of ${buses[0].name}` : 'Learners of every bus',
    body: `<style>.bus + .bus { break-before: page; } .box { width: 34px; text-align: center; } .dots { display: inline-block; width: 130px; border-bottom: 1px dotted #555; }</style>
    ${buses.flatMap((bus) => [page(bus, 'morning'), page(bus, 'afternoon')]).join('')}`,
  });
}

// The bus codes, eight on a page, to cut out and hand to the families. In the order of the list.
//   address  where parents sign in, with the code of the school in it
export const printBusCodes = ({ school, logo, address, learners }) => openPaper({
  school, logo, title: 'Bus codes', isCut: true,
  body: `<style>
    .codes { display: grid; grid-template-columns: 1fr 1fr; } .code-slip { display: flex; flex-direction: column; min-height: 68mm; padding: 5mm 6mm; border: 0 dashed #777; border-bottom-width: 1px; break-inside: avoid; } .code-slip:nth-child(odd) { border-right-width: 1px; }
    .code-slip .from { display: flex; align-items: center; gap: 8px; font-weight: bold; } .code-slip img { width: 26px; height: 26px; object-fit: contain; } .code-slip .who { margin: 8px 0 0; font-size: 13px; font-weight: bold; } .code-slip p { margin: 2px 0 0; }
    .code-slip .key { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; margin: 8px 0; padding: 7px 10px; border: 1.5px solid #111; border-radius: 6px; } .code-slip .key b { font-size: 21px; letter-spacing: 2px; white-space: nowrap; }
    .code-slip ol { margin: 0; padding-left: 16px; } .code-slip .keep { margin-top: auto; padding-top: 6px; color: #444; font-size: 9.5px; } .code-slip .link { overflow-wrap: anywhere; font-weight: bold; }
  </style><div class="codes">${learners.map((one) => `<div class="code-slip">
    <div class="from">${logo ? `<img src="${safe(logo)}" alt="">` : ''}${safe(school.schoolName || 'School')}</div>
    <p class="who">${safe(one.name)}</p><p>${whole(safe([classOf(one), one.adm_no && `admission number ${one.adm_no}`, one.bus].filter(Boolean).join(', ')))}</p>
    <div class="key"><span>Bus code</span><b>${safe(codeInWords(one.code))}</b></div>
    <ol><li>Open <span class="link">${safe(address)}</span></li><li>Type the phone number that the school has, and the admission number.</li><li>Press School bus, and type the bus code.</li></ol>
    <p class="keep">Keep this code to yourself: it shows where your child is. Lost it? The school gives you a new one.</p></div>`).join('')}</div>`,
});

// How day scholars come and go, as the list on the page shows them.
//   rows  with bus, on_stop and off_stop as names
export const printWays = ({ school, logo, rows, about }) => printList({
  school, logo, corner: 'Transport', title: 'How day scholars come and go', about, isWide: true, isCounted: true, isLong: rows.length > 40,
  columns: [
    { label: 'Adm. no.', value: (one) => one.adm_no, is: 'code' },
    { label: 'Name', value: (one) => one.name },
    { label: 'Class', value: classOf },
    { label: 'Comes by', value: (one) => WAYS[one.come_by] || '' },
    { label: 'Goes home by', value: (one) => WAYS[one.go_by] || '' },
    { label: 'Bus', value: (one) => one.bus, isSpare: true },
    { label: 'Gets on at', value: (one) => one.on_stop, isSpare: true },
    { label: 'Gets off at', value: (one) => one.off_stop, isSpare: true },
    { label: 'May be collected by', value: (one) => one.collect_by, under: (one) => one.collect_phone, isSpare: true },
    { label: 'Note', value: (one) => one.note, isSpare: true },
  ],
  rows,
});
