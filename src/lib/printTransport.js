// What Transport prints: the lists of a bus for the week, with boxes to tick, and how every day
// scholar comes and goes. No database here: the print check reads this file.

import { count } from './format';
import { openPaper, printed, printList, whole } from './printLibrary';
import { safe } from './printPeople';
import { byStop, classOf, clock, phoneOf, WAYS } from './transport';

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
