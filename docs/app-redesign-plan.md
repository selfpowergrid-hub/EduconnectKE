# Plan: new look and layout for the whole app (LogiQ-Taaluma)

**Status:** Phases 1 to 4 are done on branch `facelift/phase-1-clean-start` (25 December 2026). The browser-tab freeze, early printing and mark entry were fixed after Phase 1, and lists cut off at 1,000 rows after Phase 4. Nothing is pushed or deployed. Phases 5 to 7 have not started. What to do at the release is under "Releasing phases 1 to 4".
**Goal:** one clear layout, from sign-in onwards, that Library, Stores, Transport and later modules can join without another redesign.
**Audience:** whoever builds the next phase, including someone who has not seen the earlier discussion.
**Preview:** https://claude.ai/artifact/J6RtgMhAeurvu8GRXqLXzd (private, sample data; Library, Stores and Transport are drawings only).

## Decisions already made

1. Staff sign in by typing their email or phone number. They do not pick their name from a list.
2. People stay signed in, with a lock after a period of inactivity: 15 minutes (`LOCK_AFTER` in `src/signin/device.js`). This reverses the May 2026 change that signed everyone out on refresh.
3. Navy and steel blue from the Taaluma logo replace brown and gold.
4. Library is the first new module.
5. Two libraries are approved, as an exception to the rule in `help-system-plan.md`: `lucide-react` for icons (added in Phase 1) and `react-router` for web addresses (added in Phase 2). Ask before adding any other.

## Decision needed before the Term 1 exams of 2027

Are exams made once and used again every year, or made new every year? The app does not say. Using them again works: marks carry their own year. If a school makes new ones, last year's exams stay beside them as empty columns in every list, because no page looks at the year of an exam (`exams.year`).

## Deadline: the old Supabase keys

The app (`VITE_SUPABASE_ANON_KEY`) and every server function use the old `anon` and `service_role` keys. Supabase "is deprecating" them "in early 2027" ([guide](https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys)), and they "stay valid until you disable them" ([API keys](https://supabase.com/docs/guides/getting-started/api-keys)). An [older timetable](https://github.com/orgs/supabase/discussions/29260) has them deleted in "Late 2026, TBC" and warns: "You have to migrate to use the new API keys by this point or your app will break." So the last day is not certain (all read on 25 December 2026). Move the app and all functions together, soon, as a task of its own.

With the new secret key, `staff-sign-in` can also pass on the address of the person's computer ([how](https://supabase.com/docs/guides/auth/rate-limits/ip-forwarding)). Until then Supabase counts everyone who signs in with a phone number as one computer, and allows [150 tries in 5 minutes](https://supabase.com/docs/guides/auth/rate-limits). Above that they are asked to use their email address.

## Rules for every phase

- Work on a branch. Test on this computer. Push, deploy and run migrations only when the owner says so.
- Before finishing: `npx vite build` passes. `npm run check:prints`, and the same with `-- --early` and with `-- --cut`, each report 68 the same and the typed marks saved. `npx eslint .` is no worse than 45 errors and 14 warnings.
- Try every page you change at 360 dots wide. The page must not move sideways, and nothing may be cut off.
- Calculations and printouts do not change unless that is the purpose of the work. When it is, look at the difference first and save new copies (see `print-baseline/README.md`).
- Nothing prints, downloads or saves before its figures have arrived. A page asks for them with `useLoad`, or `useReport` when there is a Run button (`src/lib/useLoad.js`; use `answerFor` for a long list of ids), and gives the result to `LoadButton`, `RunButton` and `LoadNotice` (`src/components/common/Loading.jsx`). Do not add separate `isLoading` switches.
- Never wait for a Supabase request inside `onAuthStateChange` (`src/contexts/AuthContext.jsx`). It freezes the whole app.
- "Nothing found" and "no answer" are two different things. Never show the first when it may be the second (`findAccount` in `src/signin/account.js`). A figure that is not known is a dash, never a 0.
- Supabase sends at most 1,000 rows for one request and does not say when it leaves some out. `src/lib/everyRow.js` gets the rest, so a page always has the whole list. A request that wants only a part says `limit()` or `range()`. A new table that can get long needs a random `uuid` as its `id`.
- A total over a long list is still better worked out in the database, by a function that checks who asks and sends one answer. A page can ask for all the rows, but in a large school that takes seconds. "What makes a request slow" below tells how to keep both quick.
- A list that shows only its first rows says so, with `MoreRows` (`src/components/common/MoreRows.jsx`).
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

In place since Phase 4:

- **Home:** how things stand, what needs this person today, and what has happened. Each department adds its own parts, and everyone gets those of their own work.
- **Learner page:** fees, marks and attendance of one learner together. Each department adds its own panel. Books and transport join in Phase 7.

Still to come:

- **Our own windows and messages** in place of the browser's pop-ups. 156 lines use them today. Change them with each page that is restyled (Phase 6).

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
- `home.js`, if it has one: what it adds to Home. A tile, things that need someone today, and news.
- `learner.js`, if it has one: what it adds to the page of a learner. A tile and a panel.
- `search.js`, if it has one: what search finds in it besides pages.

The comment at the top of `src/modules/index.js` explains every setting, and the one in `src/pages/Learner.jsx` explains a part of the learner page. The bar, the menus, Home, search, the setup guide and help are all built from these files.

A part of Home or of the learner page asks for its own figures and throws if they do not arrive (`answers` in `src/lib/useLoad.js` does that). `src/lib/useParts.js` does the rest: a part that is slow or fails holds up no other, and "Try again" asks only for what failed.

To add a module, write its folder, add one line to `DEPARTMENTS` in `src/modules/index.js`, choose its colour in `src/ui/ui.css` (Library, Stores and Transport have one), and write one migration for its tables and access rules.

Until Phase 5, some lists still have to be changed by hand:

- the modules a school can choose: `PARTS` in `src/signin/SchoolForm.jsx`
- the jobs a sign-in can have: `ROLE_NAMES` in `src/modules/index.js`, `APP_ROLES` in `TeacherAllocations.jsx`, `APP_ROLES` in the server function `create-teacher-user`, and the rule `staff_app_role_check` in the database

## Phases

| Phase | What changes | Needs from the owner |
|---|---|---|
| 1. Clean start (done) | Made-up figures and the Users & Roles screen removed; new colours, icons and shared parts; today's printouts saved | |
| 2. New layout (done) | Department bar, menus, search and phone layout. A web address for every page. Pages load only when opened. Current pages move in as they are | |
| 3. Sign-in (done) | One staff form, a parent tab, forgot password. Stay signed in, with a lock. The staff list is no longer public | Deploy a server function: see "Releasing phases 1 to 4" |
| 4. Home and learner page (done) | Real figures for each role. Class means worked out in the database. One page per learner | Run two migrations: see "Releasing phases 1 to 4" |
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

### Phase 3: what changed

Everything about signing in is in `src/signin`. Who is signed in, their school and the lock are in `src/contexts/AuthContext.jsx`. Which screen shows is decided in `src/App.jsx`.

- **One form for all staff:** email or phone number, and a password. No school code and no list of names. Only the server may know whose phone number it is, so `supabase/functions/staff-sign-in` signs them in. It never says whether a number or an address is known.
- **Parents have a tab beside it.** They type the school code the first time. After that the device knows the school.
- **Forgot it?** sends a link by email to the person's own address, at most one in five minutes. The link opens `/new-password` and works once. It is used only when the form is sent, because some mail programs open every link.
- **People stay signed in** after a refresh, in a second tab and after closing the browser. Without the tick at "Keep me signed in" it ends when the browser is closed.
- **The lock** covers the screen after 15 minutes without use, in all tabs, and opens in all of them with one password. The page under it stays as it was. Half-typed text is kept, marks are still sent and a download goes on. At the start of the app nothing is loaded before the lock is open. "Lock" in the account box locks at once.
- **Signing out** is for this device only, and takes 4 seconds at most, also on a dead line. Supabase tries for half a minute to renew a sign-in and then saves it, even if the person has signed out meanwhile. `AuthContext.jsx` refuses that one.
- **No answer is said as such.** The app shows "We cannot reach your school's records" and goes on by itself when there is an answer. It tries again every 10 seconds, because a computer on Wi-Fi without internet is never told that the line is back.
- **A new school** makes the admin's sign-in first and gives the school's details next (`SchoolForm.jsx`). What is stored is the same as before. If the school is already there, it is left alone.
- **Staff who are on no staff list any more** are told so. They used to get the form for a new school.
- **Gone:** `LoginPage.jsx`, `Registration.jsx`, and the server functions `list-school-teachers` and `check-school-code`.
- **The made-up school signs in for real.** It has accounts with passwords and runs the server functions (see `print-baseline/README.md`).

Still open:

- The email address someone signs in with is the one given in Teacher allocation. Changing it on the Staff page does not change the sign-in. The phone number does follow the Staff page. Settle this when staff sign-ins move to Settings (Phase 5).
- The parent portal keeps its old look until Phase 6. A link such as `/parents?school=SCH-014`, with the code filled in, would spare parents the typing.

### Phase 4: what changed

- **Home** (`src/shell/Home.jsx`) shows real figures. The admin gets one tile for each department, registers that are not in, mark lists without marks, exam weights that do not add up to 100%, learners who still owe for an earlier term, supplier bills and the payroll, and the latest payments, marks, registers and admissions. A teacher gets their own classes and lists. Finance staff get the money. The figures are asked for again whenever Home is opened, and every 5 minutes while it stays open. Those of yesterday go when a new day begins.
- **The page of a learner** (`src/pages/Learner.jsx`) shows who it is, and from each department a tile and a panel. The admin sees everything. A teacher sees the marks of their own subjects and the attendance, but no phone number, as on the Learners list. Finance staff see the fees. It opens from search, from a name in Learners, from Fee balances and from Home. "Back to the list" and the browser's Back show the list as it was: the same class, search words, order and page.
- **The Academics overview** (`src/pages/Dashboard.jsx`) shows today's registers class by class, how many mark lists of each class have marks, which ones have none and who teaches them, and the mean of each class in each term. The "Go to" buttons are gone, because the menu has the same pages.
- **Four functions in the database** work these figures out: registers, mark lists, class means and fees. Each checks who asks. Until the migration has run, the app works, and these figures say "Waits for a database update".
- **Links open the right thing.** Mark entry, Attendance, Exams, Report cards, Analysis, Fee balances, Suppliers, Payroll and Fee reports open at the class, the list or the report that a link asks for.
- **Pages begin where the work is.** A teacher's pages open at their own class. They used to open at the first level of the school, where most teachers have nobody. Mark entry, Marksheets, Exams, Report cards and Analysis open on the present term. They used to open on Term 1, and Analysis on Term 2, so marks could end up under the wrong term.
- **Guardians are safe** when a learner is edited. The window used to replace them all with what it showed, also when they had not arrived. On a slow connection they were lost. Saving now waits for them, and the old ones go last.
- **One calculation of balances** (`src/lib/feeBalance.js`), moved out of `Fees.jsx`, for Fee balances and the learner page. **One calculation of scores, means and grades** (`src/lib/results.js`), moved out of `Analysis.jsx`, for Analysis, the learner page and the overview.

Which mean is shown: the mean of the whole term once the exams with marks add up to 100%. Before that it is the mean of the last exam alone, with its name, because a term score counts an exam without a mark as nothing.

Still open:

- Marksheets, Report cards and Mark entry have copies of the calculation of scores. Let them use `results.js` when they are restyled (Phase 6), and compare the printouts.
- The class mean of an earlier year is known only while the learners are in the same class. The database keeps the class of each mark, but the functions count the learners who are in the class now.
- Home does not know about messages to guardians, payments nobody has claimed, or closing dates for exams. The app has none of these.

### After Phase 4: complete lists

Supabase sends at most 1,000 rows for one request and does not say when it leaves some out. A class of 45 learners with 11 subjects passes that at the third exam, and the invoices of 130 learners with 8 voteheads in the first term. No older page asked for the rest.

- **Every list is whole.** `src/lib/everyRow.js` stands between the app and Supabase. When an answer may have been cut, it asks for the list again in slices. The page gets all of it or an error, never a part. The server functions in `supabase/functions` do not go through it. None of them reads a long list today.
- **Two more functions in the database** send the two longest lists in one answer: the marks of a class, and what was billed and paid on the invoices of a year. Without them the app still works, but results and fees take much longer to open.
- **Class means and mark lists are quicker,** with the same results. The class means of 1,500 learners took 3.3 seconds and take 1.6. The mark lists on a teacher's Home took 1.0 and take 0.1. When 60 teachers opened Home in the same second, half of these requests failed. Now none does.
- **Marks are looked up, not searched for** (`markFinder` in `results.js`). A class set of 100 report cards took 101 seconds to prepare and takes 1.
- **A list that shows only its first rows says so** under the last one: fee balances, invoices, payments, pocket money and five of the fee reports. The paper and the CSV files have everything.
- **No false zeros** on the finance overview and Pocket money when their figures do not arrive.

This was tried on a throwaway Postgres 17 with PostgREST 16, all migrations and access rules, and 12 made-up schools. In a school of 400 learners, the old and the new version make the same reports, statements, marksheets and report cards, once the old one is given complete lists. Only learners who owe exactly the same can be in another order. In a school of 1,500, the totals on the screen are those that the database adds up itself. The slowest pages there, the Academics overview and Payments, are ready in about 5 seconds.

What makes a request slow (one may last 8 seconds):

- The access rules are worked out again for every row. See the first starting point of Phase 5.
- For joined lists, start from the side with few rows. The payment lines of one learner took 7.5 seconds when asked for as lines, and 0.01 when asked for through the learner's invoices.
- Do not let the database sort a long list that has another one joined to it. The payments of a year took 3.1 seconds in order and 0.3 without. `feePayments` sorts them in the browser.
- In a function, do not join lists that the same question has just worked out. Postgres does not know how long they are and may compare everything with everything: `get_fee_lines` then took more than 20 seconds. Add up in one go, or switch off that way of joining, as in `get_class_means`. Try a new function also without statistics (`DELETE FROM pg_statistic`, in a throwaway database only).

### Releasing phases 1 to 4

In this order. The released version uses the two old functions, so they go last.

1. Run two migrations, with a backup first, as for every migration: `20261225100000_home_and_learner_figures.sql`, then `20261225110000_class_marks_and_fee_lines.sql`. They add six functions and one index, and change no table and no access rule. The version that is live now does not use them, so they can run any time before the release. Both can be run again. If the first one has been run already, do run it again, because two of its functions are quicker now. Then run the database access checks again.
2. Deploy the new function: `supabase functions deploy staff-sign-in --no-verify-jwt`.
3. In the Supabase project, under Authentication, URL Configuration, check that the Site URL is the address of the app. The links in the emails go there.
4. Check the function secrets `RESEND_API_KEY` and `REPORT_FROM_EMAIL`, the same as for emailing report cards. The domain of the address must be verified in Resend, or emails reach only the owner of the Resend account. Without the key, "Forgot it?" says that it is not switched on.
5. Release the app.
6. Try it: sign in with a phone number, then press "Forgot it?" and open the link in the email. On Home, no figure may say "Waits for a database update". Compare a class mean on the Academics overview with "Class Mean Trend" in Analysis, and what a learner owes on their page with Fee balances. In a large school, totals can be higher than before the release. The earlier ones left rows out.
7. Tell the staff that they need no school code any more: their email or phone number is enough. The first time, everyone has to give their password.
8. Delete the two old functions: `supabase functions delete list-school-teachers` and `supabase functions delete check-school-code`. Until then anyone with a school code can still list its teachers (mistake 4).

### Phase 5: starting points

- **Work out the access rules once for a request.** Now the database asks "is this person the admin of this school?" again for every row, and for marks it looks at every learner of every school. A rule such as `school_id IN (SELECT …)` is worked out once. In the test school, 9,270 payments took 7 milliseconds that way instead of 800, and 36,000 invoice lines 25 instead of 3,139. It makes every long list quicker, and Home in the morning: with 60 teachers at once, the last one waits 10 seconds on the test computer, mostly for these rules. A mistake here shows people what they may not see, so change the rules together with the roles, and run the access checks before and after.
- `fetchMetrics` in `App.jsx` counts all learners and staff each time someone opens the app. Only the admin is shown these numbers. For a teacher in a large school it is the slowest question on Home. Ask it for the admin only, or when it is needed.
- The six new functions in the database check a person's job themselves, with `is_school_admin`, `current_teacher_staff_id` and `is_finance_reader`. When a person can hold several roles, change these and the access rules together.
- In the app, `accessFor(role, features)` in `src/modules/index.js` decides what a person can open. It takes one role. The parts of Home and of the learner page get `isAdmin` or `role` from `src/shell/Shell.jsx` and `src/pages/Learner.jsx`.
- The made-up school keeps to the access rules for learners and marks (`maySee` in `tools/print-check/backend.js`). Change it with them.

### Phase 6: starting points

- The finance overview and the fee pages load all invoices, payments and lines of the year: 9 to 12 MB, before compression, in a school of 1,500 learners. Let the database work out the overview, and fetch long lists page by page.
- The code for Excel files (139 KB compressed) comes with Learners, the fee pages, Analysis, School reports and every page of `Settings.jsx`, although only importing and exporting need it. Fetch it with `import('xlsx')` at the first import or export.

## Traps

- **Some printouts copy the screen.** Analysis, Attendance, School Reports, Marksheets and Report Cards print whatever the page shows, so restyling those screens changes the paper. Separate the two first.
- **Report card download:** `html2canvas` cannot read `oklch` or `color-mix` colours. Keep colours as plain hex. The picture also takes its width and position from the screen. That is why the menu is 217 dots wide and the lines of a page title are a whole number of dots high. On a screen up to 1100 dots wide the card is laid out as on one of 1366 (`buildCardPdf` in `Reports.jsx`).
- **Older pages stay outside class `ui`.** That class changes fonts and colours, and so the paper. A page gets it when it is restyled. The frame's own parts carry it themselves.
- **Older pop-up windows cover the frame** only because `main` has no `z-index`, `transform` or container size of its own. Do not give it one.
- **Older pages on a narrow screen** are helped by the `narrow-` rules in `src/index.css`. They do nothing on a wide screen, and can go when the last older page is restyled.
- **Colours joined with a transparency code** (`${accent}26`) stop working if the colour becomes a CSS variable. They are in the plan lock screen (`PlanGate.jsx`).
- **Do not tell browsers to keep the files in `/assets` for a year** in `vercel.json`. Vercel does not say whether that is also sent with a "not found" answer. If it is, a page that was missing once, during an update, stays missing in that browser.
- **Bulk import** puts a learner's full name in `first_name` and leaves `last_name` empty on purpose.
- **The year of an exam is not used.** `exams.year` is the year in which the exam was made. Every page lists exams by class and term only, and loads marks by their own year. See the decision at the top.

## Mistakes found in the app

These were there before the redesign. 1, 2, 3, 5, 12, 14, 16, 17, 18, 19, 24, 26, 28 and 29 are fixed, and 4 is once the old functions are deleted. The rest are open. Start with 30, 31, 37 and 39: wrong money, and "saved" where nothing is saved. "Seen" means it shows in the saved printouts or on screen with the sample school.

| | What happens | Where | Checked |
|---|---|---|---|
| 1 | **Fixed after Phase 4.** Pages left out marks, attendance or fees in large classes and schools. Supabase sends at most 1,000 rows for one request, unless the project setting is higher, and the app never asked for the rest | Every request now goes through `src/lib/everyRow.js` | Seen: with short answers, 33 of the 68 printouts came out wrong or not at all. Now all 68 are right. The live setting was not checked (Supabase, Data API settings, "Max rows"). Keep it a round number, such as 1,000 |
| 2 | **Fixed after Phase 1.** Nothing stopped a print before the figures had arrived. On a slow connection a whole class's report cards could come out as "AVG: 0%, BELOW EXPECTATION", or show the class chosen before | The print buttons did not wait for loading | Seen: with late answers, 43 of the 68 printouts came out wrong or not at all. Now all 68 are right |
| 3 | **Fixed after Phase 1.** After a person came back from another browser tab, nothing loaded or saved for about 15 seconds, sometimes longer | `AuthContext.jsx`: the sign-in listener waited for a database request, and that request waited for the listener | Seen: after coming back twice, a page took 26.6 seconds to open. Now it takes 0.1 |
| 4 | **Fixed in Phase 3, once the old function is deleted from the server.** Anyone with a school code can list teachers' names and emails, and codes are easy to guess | The server function `list-school-teachers`. The new sign-in does not use it | In the code; live version not checked |
| 5 | **Fixed in Phase 2.** Teachers saw admin pages in their menu, such as Exam Settings and Teacher Allocations. The access rules in the migrations let only admins save there | Who may open a page is now in `src/modules/academics/index.js` | Seen; live rules not checked |
| 6 | 16 printouts are headed "School" instead of the school's name: cashbook, final accounts, payslip, payroll register, P9, vouchers, orders, supplier reports | `schoolConfig.school_name` should be `schoolConfig.schoolName`, 14 places in `Banking`, `FinalAccounts`, `Payroll`, `Suppliers` | Seen |
| 7 | The daily attendance register prints with an empty Status column | `Attendance.jsx:191` hides buttons, and the status is a button | Seen |
| 8 | The enrolment report always shows 0 boarders | `SchoolReports.jsx:348` looks for "boarding"; the database stores "boarder" | Seen |
| 9 | The overpayments report leaves out a learner who has overpaid | `perStudent` in `FinanceReports.jsx` counts only money tied to an invoice; extra money is kept apart as credit | Seen |
| 10 | The student list prints "undefined" for any single class, shows a blank gender as Female, never shows the logo, and always says "Page 1 of 1" | `Students.jsx:454`, `482`, `511`, `519` | Seen |
| 11 | On the downloaded report card, the grade letters beside the trend chart sit too low and the last one is cut off | `Reports.jsx`, trend chart | Seen |
| 12 | **Fixed in Phase 2.** The finance dashboard showed "f3" and "f4" instead of Form 3 and Form 4 | `FinanceDashboard.jsx` had its own list of classes | Seen |
| 13 | Before 3 am, a new bill, order, supplier payment, voucher, transfer, journal entry or salary payment gets yesterday's date, and reports end on yesterday. Fixed in Attendance in Phase 4 | `toISOString()` gives the date in London, in `Banking`, `FinalAccounts`, `FinanceReports`, `Payroll`, `SchoolReports`, `Students` and `Suppliers`. Use `dayOf()` in `src/lib/format.js` | In the code |
| 14 | **Fixed in Phase 3.** Registration offered a Library module without saying that it does not exist yet | `src/signin/SchoolForm.jsx` now says so | Seen |
| 15 | Prices disagree: per term in the plan list, per learner in the account box and registration | `planConfig.js`. The price per learner is worked out in one place since Phase 3, `yearlyCost`. The plan list is on a page that nobody can open (`PlanSelection.jsx`) | In the code |
| 16 | **Fixed in Phase 3.** Two support addresses | Now one, `SUPPORT` in `src/signin/requests.js` | In the code |
| 17 | **Fixed after Phase 1.** Exam Entries saved one subject's marks under another when someone chose a subject and typed before its marks had arrived. Changing subject quickly also left the wrong subject's marks on the screen | `ExamEntries.jsx` kept everything on the screen as one draft, and used late answers | Seen: one typed mark replaced 23 English marks with Mathematics marks. Now it changes one mark |
| 18 | **Fixed after Phase 1.** In Exam Entries, a cleared mark came back although the page said "All Synced". An X (missed) or Y (cheating) was sent as if it were a score, and then none of the class was saved until someone pressed Sync to Cloud | `ExamEntries.jsx`, automatic save | Seen. The score column of the live database takes numbers only, so it refused the whole class |
| 19 | **Fixed in Phase 3.** If the connection dropped while someone signed in, the app showed them the School Registration form. In the same way, a teacher whose allocations did not load was told that no classes had been given to them | `AuthContext.jsx` did not tell "none" from "no answer" | Seen, for the admin and a teacher. Now both get "We cannot reach your school's records" |
| 20 | Changing the class or term of an exam leaves its marks under the old one, and a mark typed again is stored beside it. Since Phase 4, Analysis, Marksheets and Report cards use the one typed again. Mark entry can still show the old one when it is open for a single learner | `handleUpdateExam` in `Exams.jsx` should change the marks too | In the code |
| 21 | On a phone, X and Y cannot be typed in Mark entry: the number pad has no letters | `ExamEntries.jsx:318`, `inputMode` | In the code |
| 22 | The parent portal shows results without their year, and counts a missed exam as 0 in the total | `supabase/functions/parent-portal/index.ts:172` | In the code; live version not checked |
| 23 | The year lists on Marksheets, Report Cards and Analysis stop at 2027 | `Marksheets.jsx:435`, `Reports.jsx:1297`, `Analysis.jsx:950` | In the code |
| 24 | **Fixed in Phase 3.** Opening the app in a second tab, from a bookmark or a typed address, signed the first tab out. The first tab did not say so, and stopped saving | `src/main.jsx` forgot the sign-in, which all tabs share | Seen. Now both tabs are signed in |
| 25 | An exams officer can open Exams, Subjects, Grading, Report comments and Teacher allocation, but the database lets only the admin save there. The app does not offer this job to anyone yet | `src/modules/academics/index.js` and the access rules in the migrations | In the code. Phase 5 |
| 26 | **Fixed in Phase 2.** On a phone, Download PDF and Email Parent on Report cards froze the app, and the last columns of about 20 tables could not be reached, among them amounts, "+ Payment" and "Void" | `Reports.jsx`, where the card had no width to be drawn at; `src/index.css` | Seen |
| 27 | A class teacher who teaches no subject in that class does not see its learners. Home does ask them for its register | The rule `students_teacher_select` goes by `teacher_assignments` only | In the code; live rules not checked. Phase 5 |
| 28 | **Fixed in Phase 4.** On a slow connection, a learner's guardians were deleted when someone changed the learner's details. The window saved the guardians it showed, and they had not arrived yet | `Students.jsx`, `handleSaveStudent` | Seen: two guardians before, none after. Now both stay |
| 29 | **Fixed in Phase 4.** Teachers' pages opened at a level where they have nobody. Mark entry, Marksheets, Exams and Report cards opened on Term 1, and Analysis on Term 2, at any time of the year | Now `firstClassFor` in `schoolLevels.js` and `termNow` in `format.js` | Seen |
| 30 | Parents may see another balance than the school does, and an invoice may be made for another amount. The database works these out by itself. It does not know a fee category given for one term, a balance or a credit from before | The functions `get_student_fee_summary` and `generate_invoices`, last changed in `20260706000000_student_specific_charges.sql`. The app's own calculation is `src/lib/feeBalance.js` | In the code; live version not checked |
| 31 | The fees on a report card leave out what is charged to one learner only, and a balance or a credit from before | `feesFor` in `Reports.jsx`. Use `feeBalance.js` | In the code |
| 32 | The list of transactions on a printed fee statement leaves out a credit from before, so its last balance is not the balance at the top | `printStudentStatement` in `Fees.jsx` | In the code |
| 33 | On the finance overview, Outstanding is too low after an invoice with payments is cancelled. The payments still count, and the invoice does not. Home leaves both out | `settled` in `FinanceDashboard.jsx:60` | In the code |
| 34 | A subject with the mark 0 is left out of the average on a report card. Analysis and a learner's page count it | `Reports.jsx:486` | In the code |
| 35 | In the account box, the number of learners and the cost for a year stay as they were when the person signed in or refreshed the page | `fetchMetrics` in `App.jsx` | In the code |
| 36 | The built-in CBC grades are written unevenly: "EE 1", but "EE2" | `mockData.js:117` | Seen |
| 37 | On School profile, many boxes can be typed in, and the page then says "saved successfully", but they are never saved: phone, email, postal address, location, county, sub-county, website, M-PESA paybill, bank details, current term and academic year. Some show made-up text, such as "School Road, Main City" | `Settings.jsx:1615`, `1652`, `1679`. Save what has a place in `school_registrations` or `school_information`, and take the rest off the page. The year and the term are chosen in Finance settings | Seen: of 8 boxes changed, only the motto arrived |
| 38 | Suppliers shows only the latest 300 bills, payments, orders and vouchers, and Payroll the latest 36 months and 100 payments to the tax office and funds. Neither says so, and an older one cannot be found | The requests with `limit()` in `Suppliers.jsx:257` and `Payroll.jsx:185`. Totals do not use these lists | In the code |
| 39 | An invoice can be cancelled although money was paid on it. The money stays tied to it: the next invoice for that term looks unpaid, and the votehead report counts the money as "Custom charges". See also 33 | The database function `cancel_fee_invoice`. It should refuse, or move the money to the learner's other invoices | In the code |
| 40 | When an answer does not arrive, some pages show an empty list: "0 of 0 entries" in the audit log, "No voteheads yet" on Fee structure. Suppliers and Payroll show the error, but also "No suppliers yet" and "No staff records yet" | `FeeAuditLog.jsx`, `Settings.jsx:699`, `Suppliers.jsx`, `Payroll.jsx`. Use `LoadNotice` | Seen, with requests made to fail |
| 41 | "Apply to all shown" on Fee categories puts the ids of all learners into one address. For several hundred learners it may be too long, and then nothing is changed | `writeCategoryAssignment` in `Fees.jsx`. Send them in parts, as `answerFor` does | In the code; not tried |
