// What Sports prints: the team for a match, the consent forms for parents to sign, the report of
// an athlete's term, and the portfolio for someone outside the school. Each opens
// in a window of its own, and gives false when the browser did not let that window open.
// No database here: the print check reads this file.

import { className } from './format';
import { day, letterhead, openPaper, printed, printList, shortDay, signs, whole } from './printLibrary';
import { safe } from './printPeople';
import {
  ageOn, averageInWords, CONSENT_QUESTIONS, CONSENT_WORDS, figure, figureWithUnit, goalFigures, goalState, markInWords, ordinal, ownResult, reasonInWords, sportTerm,
  squadName, termAfter, termInWords, trainingInWords,
} from './sports';
import { kitInWords } from './sportsKit';

// members: in the order of the list, each with photo: the address of the picture, or null.
// born: the age rule, or ''. day: on which the ages are counted. match: the day of the match when
// it is not the day of printing, or ''. heading: whose team it is, in place of the squad.
export function printTeam({ school, logo, squad, heading, occasion, born, members, day: today, match }) {
  const who = heading || squadName(squad);
  const rows = members.map((one, i) => `<tr><td class="num dim">${i + 1}</td><td class="code">${safe(one.adm_no)}</td><td>${safe(one.name)}${one.position ? `<small>${safe(one.position)}</small>` : ''}</td><td>${whole(safe(className(one.level_id, one.stream)))}</td><td class="code">${safe(shortDay(one.date_of_birth))}</td><td class="num">${ageOn(one.date_of_birth, today) ?? ''}</td><td class="code">${safe(one.upi_number)}</td><td class="code">${safe(one.birth_cert_no)}</td><td class="face">${one.photo ? `<img src="${safe(one.photo)}" alt="">` : ''}</td></tr>`).join('');
  const about = [occasion && who, match && `On ${day(match)}`, born && `Born on or after ${day(born)}`, `${members.length} ${members.length === 1 ? 'player' : 'players'}`].filter(Boolean).join(' · ');
  return openPaper({
    school, logo, title: `Team list, ${who}`, isWide: true, corner: 'Sports',
    body: `<style>.face { width: 46px; padding: 2px; } .face img { display: block; width: 40px; height: 50px; object-fit: cover; }</style>
    <h2>${safe(occasion || who)}</h2>
    <p class="about">${safe(about)}. ${printed()}.</p>
    <table><thead><tr><th></th><th>Adm. no.</th><th>Name</th><th>Class</th><th>Date of birth</th><th class="num">Age</th><th>UPI</th><th>Birth cert. no.</th><th>Photo</th></tr></thead><tbody>${rows}</tbody></table>
    ${signs(['Coach', 'Head of sports', 'Head of school'])}`,
  });
}

// One form for each learner, to cut apart or take out, with what the school says above the questions.
//   learners  [{ name, adm_no, level_id, stream, date_of_birth, guardian, squads }]
export function printConsentForms({ school, logo, year, words, learners }) {
  const line = '<span class="dots"></span>';
  const form = (one) => `<section class="form">
    ${letterhead({ school, logo, corner: `Sports ${safe(year)}<br>Consent of a parent` })}
    <table class="facts"><tr><td>Learner</td><td><strong>${safe(one.name)}</strong></td><td>Adm. no.</td><td>${safe(one.adm_no)}</td></tr>
      <tr><td>Class</td><td>${whole(safe(className(one.level_id, one.stream)))}</td><td>Date of birth</td><td>${one.date_of_birth ? safe(day(one.date_of_birth)) : line}</td></tr>
      ${one.squads?.length ? `<tr><td>Squads</td><td colspan="3">${safe(one.squads.map(squadName).join('; '))}</td></tr>` : ''}</table>
    <p class="words">${safe(words || CONSENT_WORDS)}</p>
    <table class="ask"><thead><tr><th>Question</th><th>Yes</th><th>No</th></tr></thead><tbody>${CONSENT_QUESTIONS.map((one2) => `<tr><td>${safe(one2.question)}</td><td></td><td></td></tr>`).join('')}</tbody></table>
    <p class="health">Anything about the child’s health that the games teacher should know:</p><p class="write"></p><p class="write"></p>
    <div class="sign"><div>Parent or guardian${one.guardian ? `: ${safe(one.guardian)}` : ''}</div><div>Phone</div><div>Signature</div><div>Date</div></div>
  </section>`;
  return openPaper({
    school, logo, title: `Consent forms ${year}`, isCut: true,
    body: `<style>
      .form { break-inside: avoid; padding: 4px 0 16px; margin-bottom: 14px; border-bottom: 1px dashed #777; }
      .form .words { margin: 10px 0 0; white-space: pre-line; }
      .form .ask { margin-top: 8px; } .form .ask th:not(:first-child), .form .ask td:not(:first-child) { width: 46px; text-align: center; }
      .form .ask td { height: 22px; }
      .form .health { margin: 10px 0 0; color: #444; } .form .write { height: 18px; margin: 0; border-bottom: 1px solid #999; }
      .form .dots { display: inline-block; width: 110px; border-bottom: 1px dotted #555; }
      .form .sign { margin-top: 34px; gap: 18px; }
    </style>${learners.map(form).join('')}`,
  });
}

// The sheets of a testing day, a page for each class: blank, to write on beside the track, or
// with the figures that were typed.
//   testing  { name, day }. tests: [{ id, name, unit }]. results: { learner id: { test id: figure } }
//   groups   [{ title: 'Form 3 East', learners: [{ id, adm_no, name, gender }] }]
export function printTestingDay({ school, logo, testing, tests, groups, results, isBlank }) {
  const unitOf = (test) => (test.unit === 'min' ? 'min:sec' : test.unit === 'count' || test.unit === 'level' ? '' : test.unit);
  const head = `<tr><th></th><th>Adm. no.</th><th>Name</th><th>B/G</th>${tests.map((test) => `<th class="figure">${safe(test.name)}${unitOf(test) ? `<small>${safe(unitOf(test))}</small>` : ''}</th>`).join('')}</tr>`;
  const line = (one, i) => `<tr><td class="num dim">${i + 1}</td><td class="code">${safe(one.adm_no)}</td><td>${safe(one.name)}</td><td>${one.gender === 'M' ? 'B' : one.gender === 'F' ? 'G' : ''}</td>${tests.map((test) => `<td class="figure">${isBlank ? '' : safe(figure(results[one.id]?.[test.id], test.unit))}</td>`).join('')}</tr>`;
  const sheet = ({ title, learners }) => `<section>
    <h2>${safe(testing.name)}: ${whole(safe(title))}</h2>
    <p class="about">${safe(day(testing.day))} · ${learners.length} ${learners.length === 1 ? 'learner' : 'learners'}. ${printed()}.</p>
    <table${isBlank ? ' class="blank"' : ''}><thead>${head}</thead><tbody>${learners.map(line).join('')}</tbody></table>
    ${signs(isBlank ? ['Tested by', 'Signature'] : ['Games teacher', 'Head of sports'])}
  </section>`;
  return openPaper({
    school, logo, title: `${testing.name}, ${isBlank ? 'sheets' : 'figures'}`, isWide: tests.length > 4, corner: 'Sports',
    body: `<style>section + section { break-before: page; } th.figure, td.figure { width: ${Math.min(90, Math.floor(520 / tests.length))}px; text-align: right; font-variant-numeric: tabular-nums; } .blank td { height: 24px; } .sign { margin-top: 36px; }</style>${groups.map(sheet).join('')}`,
  });
}

// A list of Sports with many columns, across the page. The rows are those of the Excel file.
export const printWideList = ({ school, title, headings, rows }) => printList({ school, title, isWide: true, corner: 'Sports', isCounted: true, columns: headings.map((label, i) => ({ label, value: (row) => row[i] })), rows });

// Who has which kit, squad by squad, with room to sign: to carry when it is given out or collected.
//   rows  lines of get_sports_kit().out
export function printKitOut({ school, rows, today }) {
  const groupOf = (one) => (one.is_staff ? 'Staff' : one.squad || 'Without a squad');
  const groups = [...new Set(rows.map(groupOf))].sort((a, b) => a.localeCompare(b)).map((group) => [group, rows.filter((one) => groupOf(one) === group)]);
  const many = (some) => { const n = some.reduce((sum, one) => sum + one.quantity, 0); return `${n} ${n === 1 ? 'piece' : 'pieces'}`; };
  return printList({
    school, corner: 'Sports', title: `Sports kit given out, on ${day(today)}`, about: `${many(rows)} in all.`, isCounted: true, sign: ['Games teacher', 'Head of sports'],
    rows: groups.flatMap(([group, some]) => [{ group, note: many(some) }, ...some]),
    columns: [
      { label: 'Name', value: (one) => one.name, under: (one) => [one.adm_no, one.is_staff ? '' : className(one.level_id, one.stream)].filter(Boolean).join(', ') },
      { label: 'Kit', value: (one) => kitInWords(one), under: (one) => one.note },
      { label: 'Given', is: 'code', value: (one) => shortDay(one.given_on) },
      { label: 'Back by', is: 'code', isSpare: true, value: (one) => shortDay(one.due_on) },
      { label: 'Signature', is: 'space', value: () => '' },
    ],
  });
}

// What the department holds, with a column to count it again.
export const printKitHeld = ({ school, rows, today }) => printList({
  school, corner: 'Sports', title: `Sports kit, on ${day(today)}`, isCounted: true, sign: ['Counted by (name, sign, date)', 'Head of sports'],
  columns: [
    { label: 'Kit', value: (one) => one.name, under: (one) => one.sport || 'Every sport' }, { label: 'Kept in', isSpare: true, value: (one) => one.place },
    { label: 'In the store', is: 'share', value: (one) => String(one.held - one.out) }, { label: 'Out', is: 'share', value: (one) => String(one.out) }, { label: 'Together', is: 'share', value: (one) => String(one.held) },
    { label: 'Counted', is: 'space', value: () => '' },
  ],
  rows,
});

const REPORT_STYLE = `
  .paper + .paper { break-before: page; } .paper h2 { margin-top: 0; padding-top: 12px; } .paper h3 { margin: 16px 0 0; font-size: 12px; break-after: avoid; } .paper table { margin-top: 6px; } .paper .facts { margin-top: 10px; }
  .said { margin: 6px 0 0; padding: 8px 10px; border: 1px solid #b5b5b5; white-space: pre-line; break-inside: avoid; } .said strong { display: block; } .said small { margin-top: 4px; }
  .paper ul { margin: 6px 0 0; padding-left: 18px; } .paper .sign { margin-top: 44px; }`;
const part = (title, html) => (html ? `<h3>${safe(title)}</h3>${html}` : '');
const table = (heads, rows) => (rows.length ? `<table><thead><tr>${heads.map(([name, is]) => `<th${is ? ` class="${is}"` : ''}>${safe(name)}</th>`).join('')}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((value, i) => `<td${heads[i][1] ? ` class="${heads[i][1]}"` : ''}>${safe(value)}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '');
const facts = (rows) => `<table class="facts">${rows.filter(([, value]) => value).map(([name, value]) => `<tr><td>${name}</td><td>${value}</td></tr>`).join('')}</table>`;

// The reports of a term, one page for each athlete, to go home with the report card. They say what
// this child did and what comes next. Nothing compares them with others, and nothing is about health.
//   reports  from get_sports_term_reports. isForParent: printed by a parent, so nobody signs it
export function printReports({ school, logo, reports, isForParent }) {
  const report = (one) => {
    const squads = one.squads.map((squad) => `${squadName(squad)}${squad.position ? ` (${squad.position})` : ''}`).join('; ');
    const several = new Set(one.goals.map((goal) => goal.sport_id)).size > 1;
    const goals = one.goals.map((goal) => { const { before, now } = goalFigures(goal); return [`${several ? `${goal.sport}: ` : ''}${goal.title}`, before, now, goalState(goal, sportTerm()).label]; });
    // Matches of a team and results in events have the same three columns.
    const results = one.results.map((each) => [shortDay(each.day), `${each.title}${each.event ? `, ${each.event}` : ''}`, ownResult(each)]);
    return `<section class="paper">
      ${letterhead({ school, logo, corner: `Sports report<br>${safe(termInWords(one))}` })}
      <h2>${safe(one.name)}</h2>
      ${facts([['Adm. no.', safe(one.adm_no)], ['Class', whole(safe(className(one.level_id, one.stream)))], ['Squads', safe(squads)], ['Training attended', `${safe(trainingInWords(one.attendance))}${one.attendance.present + one.attendance.late + one.attendance.absent ? ' sessions' : ''}`]])}
      ${part('Goals of this term', table([['Goal'], ['Best before', 'num'], ['Best this term', 'num'], ['How it went']], goals))}
      ${part('Matches and meets', table([['Day', 'code'], ['Match or meet'], ['Result']], results))}
      ${part('Best of the term', table([['Event'], ['This term', 'num'], ['Best before', 'num'], ['']], one.bests.map((best) => [`${best.event}, ${best.sport}`, markInWords(best.value, best.measured), markInWords(best.before, best.measured), best.is_best ? 'Personal best' : ''])))}
      ${part('Medals', one.medals.length ? `<ul>${one.medals.map((medal) => `<li>${safe(reasonInWords({ ...medal, kind: 'medal', competition: medal.title }))}</li>`).join('')}</ul>` : '')}
      ${part('Fitness tests', table([['Test'], ['Result', 'num'], ['On', 'code']], one.tests.map((test) => [test.test, figureWithUnit(test.value, test.unit), shortDay(test.day)])))}
      ${part('From the coach', one.reviews.map((review) => `<div class="said"><strong>${safe(review.sport)}</strong>${safe(review.words)}${review.by ? `<small>${safe(review.by)}</small>` : ''}</div>`).join(''))}
      ${part(`Goals for ${termInWords(termAfter(one))}`, one.next_goals.length ? `<ul>${one.next_goals.map((goal) => `<li>${safe(goal.title)}</li>`).join('')}</ul>` : '')}
      ${isForParent ? `<p class="about" style="margin-top:16px">From the parent portal. ${printed()}.</p>` : signs(['Coach', 'Head of sports', 'Parent or guardian'])}
    </section>`;
  };
  return openPaper({
    school, logo, isCut: true, title: reports.length === 1 ? `Sports report, ${reports[0].name}` : `Sports reports, ${reports.length ? termInWords(reports[0]) : ''}`,
    body: `<style>${REPORT_STYLE}</style>${reports.map(report).join('')}`,
  });
}

// What an athlete has done, for a scout, a club or a university, once a parent agreed. No health,
// no name or phone of a parent. photo: its address, or null. today: the day of printing
export function printPortfolio({ school, logo, portfolio: one, photo, today }) {
  const { done } = one;
  const average = averageInWords(one.average, Number(today.slice(0, 4)));
  const squads = one.squads.map((squad) => [`${squad.sport}, ${squad.name}`, squad.position || '', `${day(squad.joined_on, 'short')} to ${squad.left_on ? day(squad.left_on, 'short') : 'now'}`]);
  return openPaper({
    school, logo, title: `Sports portfolio, ${one.name}`, foot: `Sports portfolio of ${one.name}, for ${one.for_whom} only`, corner: 'Sports portfolio',
    body: `<style>${REPORT_STYLE} .who { display: flex; justify-content: space-between; gap: 20px; } .who img { width: 90px; height: 112px; object-fit: cover; margin-top: 12px; }</style>
    <section class="paper">
      <div class="who"><div><h2>${safe(one.name)}</h2>
        ${facts([['Date of birth', one.date_of_birth ? `${safe(day(one.date_of_birth))}, ${ageOn(one.date_of_birth, today)} years` : ''], ['Class', whole(safe(className(one.level_id, one.stream)))], ['Training attended', `${safe(trainingInWords(one.attendance))} sessions in ${safe(one.year)}`], ['Average in class', average ? `${safe(average.value)} <small style="display:inline">${safe(average.of)}</small>` : '']])}
      </div>${photo ? `<img src="${safe(photo)}" alt="">` : ''}</div>
      ${one.words ? `<div class="said"><strong>From the school</strong>${safe(one.words)}</div>` : ''}
      ${part('Squads', table([['Squad'], ['Position or event'], ['When']], squads))}
      ${part('Personal bests', table([['Event'], ['Best', 'num'], ['On', 'code'], [`In ${done.year}`, 'num']], done.bests.map((best) => [`${best.event}, ${best.sport}`, markInWords(best.best, best.measured), shortDay(best.day), markInWords(best.season, best.measured)])))}
      ${part('Medals', table([['Day', 'code'], ['Competition'], ['For'], ['Place', 'num']], done.medals.map((medal) => [shortDay(medal.day), medal.title, medal.event || `${medal.sport} team`, ordinal(medal.place)])))}
      ${part('Latest results', table([['Day', 'code'], ['Match or meet'], ['Result']], done.results.slice(0, 15).map((each) => [shortDay(each.day), `${each.title}${each.event ? `, ${each.event}` : ''}`, ownResult(each)])))}
      ${part('Fitness tests', table([['Test'], ['Latest', 'num'], ['On', 'code']], one.tests.map((test) => [test.test, figureWithUnit(test.value, test.unit), shortDay(test.day)])))}
      <p class="about" style="margin-top:16px">For ${safe(one.for_whom)} only. A parent or guardian agreed to this on ${safe(day(one.agreed_on))}. Please do not pass it on. ${printed()}.</p>
      ${signs(['Head of sports', 'Head of school (sign, stamp)'])}
    </section>`,
  });
}
