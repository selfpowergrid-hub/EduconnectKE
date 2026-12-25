# Plan: new look and layout for the whole app (LogiQ-Taaluma)

**Status:** Phases 1 and 2 are done on branch `facelift/phase-1-clean-start` (25 December 2026). The browser-tab freeze, early printing and mark entry were fixed between them. Nothing is pushed. Phases 3 to 7 have not started.
**Goal:** one clear layout, from sign-in onwards, that Library, Stores, Transport and later modules can join without another redesign.
**Audience:** whoever builds the next phase, including someone who has not seen the earlier discussion.
**Preview:** https://claude.ai/artifact/J6RtgMhAeurvu8GRXqLXzd (private, sample data; Library, Stores and Transport are drawings only).

## Decisions already made

1. Staff sign in by typing their email or phone number. They do not pick their name from a list.
2. People stay signed in, with a lock after a period of inactivity. This reverses the May 2026 change that signs everyone out on refresh (`src/main.jsx`).
3. Navy and steel blue from the Taaluma logo replace brown and gold.
4. Library is the first new module.
5. Two libraries are approved, as an exception to the rule in `help-system-plan.md`: `lucide-react` for icons (added in Phase 1) and `react-router` for web addresses (added in Phase 2). Ask before adding any other.

## Decision needed before the Term 1 exams of 2027

Are exams made once and used again every year, or made new every year? The app does not say. Using them again works: marks carry their own year. If a school makes new ones, last year's exams stay beside them as empty columns in every list, because no page looks at the year of an exam (`exams.year`).

## Rules for every phase

- Work on a branch. Test on this computer. Push, deploy and run migrations only when the owner says so.
- Before finishing: `npx vite build` passes, `npm run check:prints` and `npm run check:prints -- --early` both report 68 the same and the typed marks saved, and `npx eslint .` is no worse than 48 errors and 16 warnings.
- Try every page you change at 360 dots wide. The page must not move sideways, and nothing may be cut off.
- Calculations and printouts do not change unless that is the purpose of the work. When it is, look at the difference first and save new copies (see `print-baseline/README.md`).
- Nothing prints, downloads or saves before its figures have arrived. A page asks for them with `useLoad`, or `useReport` when there is a Run button (`src/lib/useLoad.js`; use `answerFor` for a long list of ids), and gives the result to `LoadButton`, `RunButton` and `LoadNotice` (`src/components/common/Loading.jsx`). Do not add separate `isLoading` switches.
- Never wait for a Supabase request inside `onAuthStateChange` (`src/contexts/AuthContext.jsx`). It freezes the whole app.
- Open a page by its id, with `go('fees')` or `PageLink`, never by its address. An address is then written in one place only, `src/modules`.
- Build pages from the shared parts in `src/ui`. To see them all, run `npm run dev` and open http://localhost:5173/tools/ui-gallery/.
- Test with the made-up school, never with real learners.
- After any change to tables or access rules, run the database access checks again.

## The arrangement

In place since Phase 2:

- **Department bar on the left:** only the departments a person works in. Someone with one department does not see the bar.
- **Department menu:** a short list of that department's own pages.
- **Search (Ctrl K):** finds a learner, a receipt or a page from anywhere.
- **Phone and tablet:** the main departments, or a person's main pages, sit along the bottom of the screen.

Still to come:

- **Home:** what needs attention today, different for each role (Phase 4). Until then the admin gets a way into every department, and everyone else gets the front page of their own.
- **Learner page:** fees, marks, attendance, books and transport together. Each department adds its own panel (Phase 4).
- **Our own windows and messages** in place of the browser's pop-ups. 159 lines use them today. Change them with each page that is restyled (Phase 6).

### The pages

| Department | In the menu now | Still to come |
|---|---|---|
| People | Learners, Staff, Streams and dorms | Guardians |
| Academics | Overview, Mark entry, Attendance, Report cards, Marksheets, Analysis, School reports, Exams, Subjects, Grading, Report comments, Teacher allocation | |
| Finance | Overview, Fee balances, Invoices, Payments, Discounts and bursaries, Pocket money, Suppliers and bills, Payroll, Banking and cash, Fee reports, Final accounts, Audit log, Fee structure, Finance settings | |
| Settings | School profile | Terms, Departments, Roles and access, Sign-in, Subscription. Staff sign-ins move here from Teacher allocation in Phase 5 |
| Library, Stores, Transport | | Everything (Phase 7) |

Each page, its address and who may open it is in `src/modules/<department>/index.js`. Student charges, Fee categories and Opening balances have addresses too. They are not in the menu; the tabs on the fee pages open them.

### How a module plugs in

Each department is one folder, `src/modules/<key>/`:

- `index.js`: its name, icon and address, its menu, who may open each page, and its steps in the setup guide. Every page is fetched when it is first opened.
- `help.js`: its help texts.
- `search.js`, if it has one: what search finds in it besides pages.

The comment at the top of `src/modules/index.js` explains every setting. The bar, the menus, Home, search, the setup guide and help are all built from these files.

To add a module, write its folder, add one line to `DEPARTMENTS` in `src/modules/index.js`, choose its colour in `src/ui/ui.css` (Library, Stores and Transport have one), and write one migration for its tables and access rules.

Until Phase 5, some lists still have to be changed by hand:

- the modules a school can choose: `availableModules` in `Registration.jsx`
- the jobs a sign-in can have: `ROLE_NAMES` in `src/modules/index.js`, `APP_ROLES` in `TeacherAllocations.jsx`, `APP_ROLES` in the server function `create-teacher-user`, and the rule `staff_app_role_check` in the database

A module's tiles on Home and its panel on the learner page come in Phase 4.

## Phases

| Phase | What changes | Needs from the owner |
|---|---|---|
| 1. Clean start (done) | Made-up figures and the Users & Roles screen removed; new colours, icons and shared parts; today's printouts saved | |
| 2. New layout (done) | Department bar, menus, search and phone layout. A web address for every page. Pages load only when opened. Current pages move in as they are | |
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

### Phase 2: what changed

- **One frame around every page** (`src/shell/Shell.jsx`): department bar, menu, top bar, search and help. It replaces the old sidebar, the old top bar and the floating setup button.
- **Every page has an address.** Back works, a menu link can open in a new tab, and a link can be passed on. `vercel.json` is new: it makes an address work when it is typed or refreshed. Search opens one learner or receipt with an address such as `/people/learners?learner=5` (`src/lib/useWanted.js`).
- **Menus follow the job.** The admin sees four departments. An accountant, bursar or auditor sees Finance. A teacher sees Academics and the learners in their classes. Teachers no longer see Exams, Subjects, Grading, Report comments, Teacher allocation and School reports.
- **Some pages have shorter or clearer names.** Exam Entries is now Mark entry, Exam Settings is Exams, Exam Marksheets is Marksheets, Students & Admission is Learners, and School Information is School profile. Fees Management is now Fee balances, Invoices, Payments, and Discounts and bursaries. The files kept their names.
- **Pages load when they are opened.** The first visit fetches about 150 KB of code before the first page, where it used to fetch 454 (compressed sizes). A page that does not arrive says so and offers "Try again". The code for PDF files comes when a card is downloaded.
- **Search** (Ctrl K) finds learners by name or admission number, payments by receipt number or M-PESA code, and pages by their new or old name.
- **One setup guide and one help window.** A step of the guide is ticked when the database has the data for it. Help opens at the page a person is on, and its search box takes the place of the old "ask a question" window.
- **The older pages moved in as they were.** Only headings that the frame now shows are gone, and two "Save Changes" buttons that did nothing (streams and dorms, grading). Both print checks still report 68 the same.
- **Phones and tablets.** 56 views were measured at 360 and 390 dots wide. Before, about 40 of them had something cut off or out of reach. Now none has. Filter rows wrap, and wide tables move sideways inside the page. A report card made on a phone is the same as one made on a computer.

### Phase 3: starting points

- The freeze that would have hurt people who stay signed in is fixed (mistake 3 below).
- Fix mistakes 19 and 24 here: a dropped connection at sign-in must not lead to the registration form, and a second tab must not sign the first one out.
- `src/main.jsx` forgets the sign-in at every start, except when the app itself opened the tab. Staying signed in means taking that out and adding the lock.
- After signing in, a person gets the page in the address. So a refresh asks for the sign-in and then goes back to the same page.
- Sign out with `leave` in `src/App.jsx`. It closes the page first, because mark entry then sends what it still has to save, and the next person starts at Home.
- Who is signed in is shown in the account box, `src/shell/Header.jsx`.

### Phase 6: starting points

- The code for Excel files (139 KB compressed) comes with Learners, the fee pages, Analysis, School reports and every page of `Settings.jsx`, although only importing and exporting need it. Fetch it with `import('xlsx')` at the first import or export.

## Traps

- **Some printouts copy the screen.** Analysis, Attendance, School Reports, Marksheets and Report Cards print whatever the page shows, so restyling those screens changes the paper. Separate the two first.
- **Report card download:** `html2canvas` cannot read `oklch` or `color-mix` colours. Keep colours as plain hex. The picture also takes its width and position from the screen. That is why the menu is 217 dots wide and the lines of a page title are a whole number of dots high. On a screen up to 1100 dots wide the card is laid out as on one of 1366 (`buildCardPdf` in `Reports.jsx`).
- **Older pages stay outside class `ui`.** That class changes fonts and colours, and so the paper. A page gets it when it is restyled. The frame's own parts carry it themselves.
- **Older pop-up windows cover the frame** only because `main` has no `z-index`, `transform` or container size of its own. Do not give it one.
- **Older pages on a narrow screen** are helped by the `narrow-` rules in `src/index.css`. They do nothing on a wide screen, and can go when the last older page is restyled.
- **Colours joined with a transparency code** (`${accent}26`) stop working if the colour becomes a CSS variable. They are in the sign-in page and the plan lock screen.
- **Do not tell browsers to keep the files in `/assets` for a year** in `vercel.json`. Vercel does not say whether that is also sent with a "not found" answer. If it is, a page that was missing once, during an update, stays missing in that browser.
- **Bulk import** puts a learner's full name in `first_name` and leaves `last_name` empty on purpose.
- **The year of an exam is not used.** `exams.year` is the year in which the exam was made. Every page lists exams by class and term only, and loads marks by their own year. See the decision at the top.

## Mistakes found in the app

These were there before the redesign. 2, 3, 5, 12, 17, 18 and 26 are fixed; the rest are open. "Seen" means it shows in the saved printouts or on screen with the sample school.

| | What happens | Where | Checked |
|---|---|---|---|
| 1 | Large classes may be missing marks, attendance or fees. Supabase sends at most 1,000 rows per request unless the project setting is higher, and the app never asks for the rest. 45 learners in 11 subjects pass 1,000 marks at the third exam | No page uses `.range()` | Setting not checked: Supabase, Data API settings, "Max rows" |
| 2 | **Fixed after Phase 1.** Nothing stopped a print before the figures had arrived. On a slow connection a whole class's report cards could come out as "AVG: 0%, BELOW EXPECTATION", or show the class chosen before | The print buttons did not wait for loading | Seen: with late answers, 43 of the 68 printouts came out wrong or not at all. Now all 68 are right |
| 3 | **Fixed after Phase 1.** After a person came back from another browser tab, nothing loaded or saved for about 15 seconds, sometimes longer | `AuthContext.jsx`: the sign-in listener waited for a database request, and that request waited for the listener | Seen: after coming back twice, a page took 26.6 seconds to open. Now it takes 0.1 |
| 4 | Anyone with a school code can list teachers' names and emails, and codes are easy to guess | `supabase/functions/list-school-teachers/index.ts:75` | In the code; live version not checked. Phase 3 |
| 5 | **Fixed in Phase 2.** Teachers saw admin pages in their menu, such as Exam Settings and Teacher Allocations. The access rules in the migrations let only admins save there | Who may open a page is now in `src/modules/academics/index.js` | Seen; live rules not checked |
| 6 | 16 printouts are headed "School" instead of the school's name: cashbook, final accounts, payslip, payroll register, P9, vouchers, orders, supplier reports | `schoolConfig.school_name` should be `schoolConfig.schoolName`, 14 places in `Banking`, `FinalAccounts`, `Payroll`, `Suppliers` | Seen |
| 7 | The daily attendance register prints with an empty Status column | `Attendance.jsx:180` hides buttons, and the status is a button | Seen |
| 8 | The enrolment report always shows 0 boarders | `SchoolReports.jsx:348` looks for "boarding"; the database stores "boarder" | Seen |
| 9 | The overpayments report leaves out a learner who has overpaid | `FinanceReports.jsx:300` counts only money tied to an invoice; extra money is kept apart as credit | Seen |
| 10 | The student list prints "undefined" for any single class, shows a blank gender as Female, never shows the logo, and always says "Page 1 of 1" | `Students.jsx:423`, `451`, `480`, `488` | Seen |
| 11 | On the downloaded report card, the grade letters beside the trend chart sit too low and the last one is cut off | `Reports.jsx`, trend chart | Seen |
| 12 | **Fixed in Phase 2.** The finance dashboard showed "f3" and "f4" instead of Form 3 and Form 4 | `FinanceDashboard.jsx` had its own list of classes | Seen |
| 13 | Before 3 am, Attendance opens on yesterday | `Attendance.jsx:21` uses UTC | In the code |
| 14 | Registration offers a Library module that does not exist yet | `Registration.jsx:31` | In the code |
| 15 | Prices disagree: per term in the plan list, per learner in the account box and registration | `planConfig.js`, `src/shell/Header.jsx:41`, `App.jsx:123`, `Registration.jsx:231` | In the code |
| 16 | Two support addresses | `PlanGate.jsx:91`, `LoginPage.jsx:306` | In the code |
| 17 | **Fixed after Phase 1.** Exam Entries saved one subject's marks under another when someone chose a subject and typed before its marks had arrived. Changing subject quickly also left the wrong subject's marks on the screen | `ExamEntries.jsx` kept everything on the screen as one draft, and used late answers | Seen: one typed mark replaced 23 English marks with Mathematics marks. Now it changes one mark |
| 18 | **Fixed after Phase 1.** In Exam Entries, a cleared mark came back although the page said "All Synced". An X (missed) or Y (cheating) was sent as if it were a score, and then none of the class was saved until someone pressed Sync to Cloud | `ExamEntries.jsx`, automatic save | Seen. The score column of the live database takes numbers only, so it refused the whole class |
| 19 | If the connection drops while someone signs in, the app shows them the School Registration form. In the same way, a teacher whose allocations do not load is told that no classes have been given to them | `App.jsx:209` shows it whenever no school is loaded; `AuthContext.jsx` does not tell "none" from "no answer" | The first is seen, for the admin and a teacher; the second is in the code. Phase 3 |
| 20 | Changing the class or term of an exam leaves its marks under the old one. Analysis then leaves them out, and a mark typed again is stored twice | `Exams.jsx`, `handleUpdateExam` should change the marks too | In the code |
| 21 | On a phone, X and Y cannot be typed in Mark entry: the number pad has no letters | `ExamEntries.jsx:306`, `inputMode` | In the code |
| 22 | The parent portal shows results without their year, and counts a missed exam as 0 in the total | `supabase/functions/parent-portal/index.ts:172` | In the code; live version not checked |
| 23 | The year lists on Marksheets, Report Cards and Analysis stop at 2027 | `Marksheets.jsx:440`, `Reports.jsx:1280`, `Analysis.jsx:969` | In the code |
| 24 | Opening the app in a second tab, from a bookmark or a typed address, signs the first tab out. The first tab does not say so, and stops saving | `src/main.jsx` forgets the sign-in, which all tabs share | Seen. Phase 3 |
| 25 | An exams officer can open Exams, Subjects, Grading, Report comments and Teacher allocation, but the database lets only the admin save there. The app does not offer this job to anyone yet | `src/modules/academics/index.js` and the access rules in the migrations | In the code. Phase 5 |
| 26 | **Fixed in Phase 2.** On a phone, Download PDF and Email Parent on Report cards froze the app, and the last columns of about 20 tables could not be reached, among them amounts, "+ Payment" and "Void" | `Reports.jsx`, where the card had no width to be drawn at; `src/index.css` | Seen |
| 27 | A class teacher who teaches no subject in that class does not see its learners | The rule `students_teacher_select` goes by `teacher_assignments` only | In the code; live rules not checked. Phase 5 |
