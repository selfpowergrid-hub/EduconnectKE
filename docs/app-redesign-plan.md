# Plan: new look and layout for the whole app (LogiQ-Taaluma)

**Status:** Phase 1 is done on branch `facelift/phase-1-clean-start` (24 December 2026). The browser-tab freeze, early printing and mark entry were fixed after it. Nothing is pushed. Phases 2 to 7 have not started.
**Goal:** one clear layout, from sign-in onwards, that Library, Stores, Transport and later modules can join without another redesign.
**Audience:** whoever builds the next phase, including someone who has not seen the earlier discussion.
**Preview:** https://claude.ai/artifact/J6RtgMhAeurvu8GRXqLXzd (private, sample data; Library, Stores and Transport are drawings only).

## Decisions already made

1. Staff sign in by typing their email or phone number. They do not pick their name from a list.
2. People stay signed in, with a lock after a period of inactivity. This reverses the May 2026 change that signs everyone out on refresh (`src/main.jsx`).
3. Navy and steel blue from the Taaluma logo replace brown and gold.
4. Library is the first new module.
5. Two libraries are approved, as an exception to the rule in `help-system-plan.md`: `lucide-react` for icons (added in Phase 1) and `react-router` for web addresses (Phase 2). Ask before adding any other.

## Decision needed before the Term 1 exams of 2027

Are exams made once and used again every year, or made new every year? The app does not say. Using them again works: marks carry their own year. If a school makes new ones, last year's exams stay beside them as empty columns in every list, because no page looks at the year of an exam (`exams.year`).

## Rules for every phase

- Work on a branch. Test on this computer. Push, deploy and run migrations only when the owner says so.
- Before finishing: `npx vite build` passes, `npm run check:prints` and `npm run check:prints -- --early` both report 68 the same and the typed marks saved, and `npx eslint .` is no worse than 56 errors and 17 warnings.
- Calculations and printouts do not change unless that is the purpose of the work. When it is, look at the difference first and save new copies (see `print-baseline/README.md`).
- Nothing prints, downloads or saves before its figures have arrived. A page asks for them with `useLoad`, or `useReport` when there is a Run button (`src/lib/useLoad.js`; use `answerFor` for a long list of ids), and gives the result to `LoadButton`, `RunButton` and `LoadNotice` (`src/components/common/Loading.jsx`). Do not add separate `isLoading` switches.
- Never wait for a Supabase request inside `onAuthStateChange` (`src/contexts/AuthContext.jsx`). It freezes the whole app.
- Build pages from the shared parts in `src/ui`. To see them all, run `npm run dev` and open http://localhost:5173/tools/ui-gallery/.
- Test with the made-up school, never with real learners.
- After any change to tables or access rules, run the database access checks again.

## The arrangement

- **Home:** what needs attention today, different for each role.
- **Department bar on the left:** only the departments a person works in. Someone with one department does not see the bar.
- **Department menu:** a short list of that department's own pages.
- **Learner page:** fees, marks, attendance, books and transport together. Each department adds its own panel.
- **Search (Ctrl K):** finds a learner, a receipt or a page from anywhere.
- **Phone:** the main departments sit along the bottom of the screen.
- **Our own windows and messages** replace the browser's pop-ups (157 lines use them today).

### Where today's pages go

| Department | Page in the new menu | Page id today (`src/lib/modules.js`) |
|---|---|---|
| Home | Home | `dashboard` (both), `getting-started` |
| People | Learners, Guardians | `students` |
| | Staff | `teachers` |
| | Classes, streams and dorms | `streams-dorms` |
| Academics | Exams | `exams` |
| | Mark entry | `exam-entries` |
| | Attendance | `attendance` |
| | Report cards, Marksheets, Analysis | `reports`, `merit-list`, `analysis` |
| | Subjects and grading | `subjects`, `grading`, and the grading half of `exams` |
| | Report comments, Teacher allocation, School reports | `report-comments`, `teacher-allocations`, `school-reports` |
| Finance | Fee balances, Invoices, Payments, Discounts and bursaries | `fees` (split in Phase 6) |
| | Pocket money, Suppliers and bills, Payroll, Banking and cash | `pocket-money`, `suppliers`, `payroll`, `banking` |
| | Fee reports, Final accounts, Audit log | `fee-reports`, `final-accounts`, `fee-audit` |
| | Fee structure, Finance settings | `fees-structure`, `fee-settings` |
| Library, Stores, Transport | New | |
| Settings | School profile | `school-info` |
| | Terms, Departments, Roles and access, Sign-in, Subscription | New. Staff logins move here from Teacher allocations in Phase 5 |

### How a module plugs in

Each department is one folder, `src/modules/<key>/`, with one configuration file that lists:

- its name, icon and colour
- its menu, with a lazily loaded page for each entry
- what each role may do
- its tiles on Home and its panel on the learner page
- what search can find in it
- its setup steps and help

A new module is then one folder and one migration. Today, adding one means editing the menu, three copies of the plan list, help, the setup steps, registration, the role list, a server function and a database rule.

## Phases

| Phase | What changes | Needs from the owner |
|---|---|---|
| 1. Clean start (done) | Made-up figures and the Users & Roles screen removed; new colours, icons and shared parts; today's printouts saved | |
| 2. New layout | Department bar, menus, search and phone layout. A web address for every page. Pages load only when opened. Current pages move in as they are | |
| 3. Sign-in | One staff form, a parent tab, forgot password. Stay signed in, with a lock. The staff list is no longer public | Deploy a server function |
| 4. Home and learner page | Real figures for each role. Class means worked out in the database. One page per learner | Perhaps one migration |
| 5. Roles and departments | A person can hold several roles. Departments switch on or off per school. The database enforces both | Migration, then the access checks |
| 6. Restyle | Academics, then Finance. Split `Settings.jsx` and `Fees.jsx` | |
| 7. New modules | Library, then Stores (linked to suppliers and orders), then Transport (fare added to the fee invoice) | One migration per module |

### Phase 1: what changed

- **Exams dashboard** (`src/pages/Dashboard.jsx`): random class means, sample activity and six buttons that did nothing are gone. It now shows real counts, links that open pages, and each class's exams for a term. It flags a class whose exam weights do not add up to 100%.
- **Users & Roles:** removed from the menu, Settings, help and plan lists. It never saved anything. Real access is set in Teacher Allocations.
- **Made-up learners, staff, fees and payments:** removed from `src/data/mockData.js`. That file now holds only real lists (classes, subjects, default grades) and could be renamed.
- **New:** `src/ui` (shared parts), `tools/ui-gallery` (shows them), `tools/print-check` (sample school and print check), `docs/print-baseline` (68 saved printouts).
- **Now unused, left in place:** `StatCard.jsx` and `ProgressBar.jsx` in `src/components/common`. `src/App.css` and `src/pages/PlanSelection.jsx` were already unused.

### After Phase 1: the freeze and early printing

- **The freeze is gone.** Coming back to the browser tab no longer stops the app, and no longer reloads the school, so a half-typed form stays.
- **Signing out works without internet.** Before, the account stayed on the computer and opened again when someone came back to the tab.
- **Printing waits.** The 15 staff pages that print now load through `useLoad`. Their buttons say "Loading…" until everything is there. If a request fails, the page says so, offers "Try again" and prints nothing. A report with a Run button keeps the dates, supplier or account it was run for, even if the boxes are changed afterwards.
- **Saving waits too, on three of these pages.** Attendance: Save Register, pressed just after choosing another date, used to save one day's register under the other date. School Information: saving after a failed load used to replace the logo, motto and other fields with blanks. Fee Structure: copy, add and publish used to work on the year chosen before.
- **Banking:** choosing another account no longer reloads the whole page, and balances that fail to load no longer show as zero.
- **The print check** has a second mode, `--early`, that presses every button too soon (see `print-baseline/README.md`). It also makes requests fail and expects that nothing prints.

### After Phase 1: mark entry

`src/pages/ExamEntries.jsx` is rewritten. What happens to a mark between the key press and the database is in `src/lib/markDrafts.js`.

- **Only what is typed is saved,** under the class, term, subject and year it was typed in. The page used to save everything on the screen. That put one subject's marks under another, and wrote over marks a colleague had just changed.
- **Typing over a mark works.** Click it and type. Before, 50 typed over a saved mark became 100, because anything above the exam's total turned into full marks, and it saved itself.
- **Nothing typed is lost.** A mark stays on the device until the database has it. It is sent 4 seconds after the last key press, when another class is opened, when the page is left or hidden, and when the internet comes back.
- **X, Y and cleared marks** are saved the same way in both views. Before, one X or Y stopped the automatic save of its whole class.
- **There is a Year box.** Marks are shown and saved for that year, this year to begin with. They used to go under the year in which the exam was made, so from January they would have been missing from the marksheets.
- **A line above the marks** says when something is loading, waiting or could not be saved, and what to do. If the database refuses one learner's mark, the others are still saved.
- **Teachers see only the streams where they have the subject.** The database refuses their marks for the others.
- **Grades use the school's own scale.** The page asked for a column that does not exist, so it always used the built-in scale.
- **Marks that the earlier version left on a device are not sent,** because they may be out of date or belong to another subject. The page shows them in pink and offers Save and Remove. Drafts from before 16 July 2026 (`sv_draft_`) are ignored.

### Phase 2: starting points

- `src/App.jsx` keeps the open page in state, so refresh always returns to the dashboard. There is no `vercel.json` yet; one with a rewrite is needed so that addresses work after a refresh.
- `ROLE_MODULE` in `modules.js` gives each role exactly one module. The Administration pages are repeated in both.
- On a new browser the admin always lands in Accounts, because the module is chosen before the school has loaded.
- The main file is 1.7 MB (450 KB compressed). Loading each page only when it is opened should cut most of that.
- The old menu cannot be used from the keyboard, and on a phone it covers the page after sign-in.

### Phase 3: starting points

- The freeze that would have hurt people who stay signed in is fixed (mistake 3 below).
- Fix mistake 19 here: a dropped connection at sign-in must not lead to the registration form.

## Traps

- **Some printouts copy the screen.** Analysis, Attendance, School Reports, Marksheets and Report Cards print whatever the page shows, so restyling those screens changes the paper. Separate the two first.
- **Report card download:** `html2canvas` cannot read `oklch` or `color-mix` colours. Keep colours as plain hex.
- **Colours joined with a transparency code** (`${accent}26`) stop working if the colour becomes a CSS variable. They are in the sidebar, sign-in page and plan lock screen.
- **Bulk import** puts a learner's full name in `first_name` and leaves `last_name` empty on purpose.
- **The year of an exam is not used.** `exams.year` is the year in which the exam was made. Every page lists exams by class and term only, and loads marks by their own year. See the decision at the top.

## Mistakes found in the app

These were there before the redesign. 2, 3, 17 and 18 are fixed; the rest are open. "Seen" means it shows in the saved printouts or on screen with the sample school.

| | What happens | Where | Checked |
|---|---|---|---|
| 1 | Large classes may be missing marks, attendance or fees. Supabase sends at most 1,000 rows per request unless the project setting is higher, and the app never asks for the rest. 45 learners in 11 subjects pass 1,000 marks at the third exam | No page uses `.range()` | Setting not checked: Supabase, Data API settings, "Max rows" |
| 2 | **Fixed after Phase 1.** Nothing stopped a print before the figures had arrived. On a slow connection a whole class's report cards could come out as "AVG: 0%, BELOW EXPECTATION", or show the class chosen before | The print buttons did not wait for loading | Seen: with late answers, 43 of the 68 printouts came out wrong or not at all. Now all 68 are right |
| 3 | **Fixed after Phase 1.** After a person came back from another browser tab, nothing loaded or saved for about 15 seconds, sometimes longer | `AuthContext.jsx`: the sign-in listener waited for a database request, and that request waited for the listener | Seen: after coming back twice, a page took 26.6 seconds to open. Now it takes 0.1 |
| 4 | Anyone with a school code can list teachers' names and emails, and codes are easy to guess | `supabase/functions/list-school-teachers/index.ts:75` | In the code; live version not checked. Phase 3 |
| 5 | Teachers see admin pages in their menu, such as Exam Settings and Teacher Allocations | `navForModule` in `modules.js`: entries without `roles` show to everyone in the module | Seen. The access rules in the migrations let only admins save there; live rules not checked |
| 6 | 16 printouts are headed "School" instead of the school's name: cashbook, final accounts, payslip, payroll register, P9, vouchers, orders, supplier reports | `schoolConfig.school_name` should be `schoolConfig.schoolName`, 14 places in `Banking`, `FinalAccounts`, `Payroll`, `Suppliers` | Seen |
| 7 | The daily attendance register prints with an empty Status column | `Attendance.jsx:184` hides buttons, and the status is a button | Seen |
| 8 | The enrolment report always shows 0 boarders | `SchoolReports.jsx:356` looks for "boarding"; the database stores "boarder" | Seen |
| 9 | The overpayments report leaves out a learner who has overpaid | `FinanceReports.jsx:310` counts only money tied to an invoice; extra money is kept apart as credit | Seen |
| 10 | The student list prints "undefined" for any single class, shows a blank gender as Female, never shows the logo, and always says "Page 1 of 1" | `Students.jsx:410`, `438`, `467`, `475` | Seen |
| 11 | On the downloaded report card, the grade letters beside the trend chart sit too low and the last one is cut off | `Reports.jsx`, trend chart | Seen |
| 12 | The finance dashboard shows "f3" and "f4" instead of Form 3 and Form 4 | `FinanceDashboard.jsx:4` | Seen |
| 13 | Before 3 am, Attendance opens on yesterday | `Attendance.jsx:19` uses UTC | In the code |
| 14 | Registration offers a Library module that does not exist yet | `Registration.jsx:31` | In the code |
| 15 | Prices disagree: per term in the plan list, per learner in the account menu and registration | `planConfig.js`, `Header.jsx`, `App.jsx` | In the code |
| 16 | Two support addresses | `PlanGate.jsx:91`, `LoginPage.jsx:306` | In the code |
| 17 | **Fixed after Phase 1.** Exam Entries saved one subject's marks under another when someone chose a subject and typed before its marks had arrived. Changing subject quickly also left the wrong subject's marks on the screen | `ExamEntries.jsx` kept everything on the screen as one draft, and used late answers | Seen: one typed mark replaced 23 English marks with Mathematics marks. Now it changes one mark |
| 18 | **Fixed after Phase 1.** In Exam Entries, a cleared mark came back although the page said "All Synced". An X (missed) or Y (cheating) was sent as if it were a score, and then none of the class was saved until someone pressed Sync to Cloud | `ExamEntries.jsx`, automatic save | Seen. The score column of the live database takes numbers only, so it refused the whole class |
| 19 | If the connection drops while someone signs in, the app shows them the School Registration form. In the same way, a teacher whose allocations do not load is told that no classes have been given to them | `App.jsx:284` shows it whenever no school is loaded; `AuthContext.jsx` does not tell "none" from "no answer" | The first is seen, for the admin and a teacher; the second is in the code. Phase 3 |
| 20 | Changing the class or term of an exam leaves its marks under the old one. Analysis then leaves them out, and a mark typed again is stored twice | `Exams.jsx`, `handleUpdateExam` should change the marks too | In the code |
| 21 | On a phone, X and Y cannot be typed in Exam Entries: the number pad has no letters | `ExamEntries.jsx`, `inputMode` | In the code |
| 22 | The parent portal shows results without their year, and counts a missed exam as 0 in the total | `supabase/functions/parent-portal/index.ts:172` | In the code; live version not checked |
| 23 | The year lists on Marksheets, Report Cards and Analysis stop at 2027 | `Marksheets.jsx:440`, `Reports.jsx:1278`, `Analysis.jsx:969` | In the code |
