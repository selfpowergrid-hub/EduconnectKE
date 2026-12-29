// What Sports prints: the team for a match, and the consent forms for parents to sign. Each opens
// in a window of its own, and gives false when the browser did not let that window open.
// No database here: the print check reads this file.

import { className } from './format';
import { day, letterhead, openPaper, printed, shortDay, signs, whole } from './printLibrary';
import { safe } from './printPeople';
import { ageOn, CONSENT_QUESTIONS, CONSENT_WORDS, figure, squadName } from './sports';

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
