# Plan: new look and layout for the whole app (LogiQ-Taaluma)

**Status:** Phases 1 to 6 are done on branch `facelift/phase-1-clean-start` (26 December 2026). The browser-tab freeze, early printing and mark entry were fixed after Phase 1, and lists cut off at 1,000 rows after Phase 4. **Released on 27 December 2026:** all migrations, three server functions and the app (see "The release of 27 December 2026"). What Phase 6 changed is under "Phase 6: what is done, and what is left". Of Phase 7, the Library is built (titles, books received and stock; textbooks given to a class and taken back; the textbook report; what is not returned or lost, and clearance; library books that are lent; the stock count): [library-module-plan.md](library-module-plan.md). Stores is next. How the release was done is under "Releasing phases 1 to 5".
**Goal:** one clear layout, from sign-in onwards, that Library, Stores, Transport and later modules can join without another redesign.
**Audience:** whoever builds the next phase, including someone who has not seen the earlier discussion.
**Preview:** https://claude.ai/artifact/J6RtgMhAeurvu8GRXqLXzd (private, sample data; Library, Stores and Transport are drawings only).

**Since then:** the Home page and the bar with all departments were replaced by a page of modules, and "Roles and access" and "Departments" are now "Users and access" and "Modules". See `module-access.md`.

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
- Before finishing: `npx vite build` passes. `npm run check:prints`, and the same with `-- --early` and with `-- --cut`, each report 79 the same and the typed marks saved. `npx eslint .` is no worse than 26 errors and 2 warnings.
- Try every page you change at 360 dots wide. The page must not move sideways, and nothing may be cut off.
- Calculations and printouts do not change unless that is the purpose of the work. When it is, look at the difference first and save new copies (see `print-baseline/README.md`).
- Nothing prints, downloads or saves before its figures have arrived. A page asks for them with `useLoad` (`src/lib/useLoad.js`; use `answerFor` for a long list of ids), shows `Waiting` (`src/ui`) until then or when they did not arrive, and keeps its buttons off. Do not add separate `isLoading` switches.
- Never wait for a Supabase request inside `onAuthStateChange` (`src/contexts/AuthContext.jsx`). It freezes the whole app.
- "Nothing found" and "no answer" are two different things. Never show the first when it may be the second (`findAccount` in `src/signin/account.js`). A figure that is not known is a dash, never a 0.
- Supabase sends at most 1,000 rows for one request and does not say when it leaves some out. `src/lib/everyRow.js` gets the rest, so a page always has the whole list. A request that wants only a part says `limit()` or `range()`. A new table that can get long needs a random `uuid` as its `id`.
- A total over a long list is still better worked out in the database, by a function that checks who asks and sends one answer. A page can ask for all the rows, but in a large school that takes seconds. "What makes a request slow" below tells how to keep both quick.
- A long list has pages (`src/components/common/Pager.jsx`) or a button for the rest (`most` of `Table`). It never ends early without a word.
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

- **Our own windows and messages** in place of the browser's pop-ups. About 115 lines still use them. Change them with each page that is restyled (Phase 6).

### The pages

| Department | In the menu now | Still to come |
|---|---|---|
| People | Learners, Staff, School reports, Streams and dorms | Guardians |
| Academics | Overview, Mark entry, Attendance, Report cards, Marksheets, Analysis, Exams, Subjects, Grading, Report comments, Teacher allocation | |
| Finance | Overview, Fee balances, Invoices, Payments, Discounts and bursaries, Pocket money, Suppliers and bills, Payroll, Banking and cash, Fee reports, Final accounts, Audit log, Fee structure, Finance settings | |
| Settings | Departments, Roles and access, School profile, Term dates (built, not live) | Sign-in, Subscription |
| Transport | Overview, Live map, Today's trips, Trips, Warnings, Ways to school, Bus lists, Parents, Bookings, Fuel and service, Papers, Transport reports, Fares, Buses, Routes and stops, Crew, Settings | The bus app on real buses ([plan](transport-module-plan.md)) |
| Stores | Overview, Stock, First count, Deliveries, Give out, Orders, Stock count, Write off, Stores reports, Kitchen, Menu and ration, Settings (live), Asset register, Yearly check (built, not live) | Families, optional ([plan](stores-module-plan.md)) |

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

For who may do what in it:

- In the migration: rows for `access_levels` (the levels of the department, and the abilities that each gives) and for `role_levels` (the usual level of every role, with `school_id` empty). A new role, such as Librarian, is only rows in `role_levels`. The access rules of its tables ask `school_id IN (SELECT public.my_schools('library.see'))`.
- In the app: the names and explanations of the levels and roles, in `src/modules/roles.js`.
- When a new school should be able to choose it: `PARTS` in `src/signin/SchoolForm.jsx`.

## Phases

| Phase | What changes | Needs from the owner |
|---|---|---|
| 1. Clean start (done) | Made-up figures and the Users & Roles screen removed; new colours, icons and shared parts; today's printouts saved | |
| 2. New layout (done) | Department bar, menus, search and phone layout. A web address for every page. Pages load only when opened. Current pages move in as they are | |
| 3. Sign-in (done) | One staff form, a parent tab, forgot password. Stay signed in, with a lock. The staff list is no longer public | Deploy a server function: see "Releasing phases 1 to 5" |
| 4. Home and learner page (done) | Real figures for each role. Class means worked out in the database. One page per learner | Run two migrations: see "Releasing phases 1 to 5" |
| 5. Roles and departments (done) | A person can hold several roles. Departments switch on or off per school. The database enforces both | Run two migrations and deploy a server function: see "Releasing phases 1 to 5" |
| 6. Restyle (done) | Academics, then People and Finance. Split `Settings.jsx` (done) and `Fees.jsx` | |
| 7. New modules (begun) | Library ([plan](library-module-plan.md), done), Sports ([plan](sports-module-plan.md), done), Transport ([plan](transport-module-plan.md), live), Stores ([plan](stores-module-plan.md), live; assets built, not live) | One migration per module |

### Phase 1: what changed

- **Exams dashboard** (`src/pages/Dashboard.jsx`): random class means, sample activity and six buttons that did nothing are gone. It now shows real counts, links that open pages, and each class's exams for a term. It flags a class whose exam weights do not add up to 100%.
- **Users & Roles:** removed from the menu, Settings, help and plan lists. It never saved anything. Real access is set in Teacher Allocations.
- **Made-up learners, staff, fees and payments:** removed from `src/data/mockData.js`, which is `src/data/schoolDefaults.js` since 31 December 2026. That file now holds only real lists (classes, subjects, default grades) and could be renamed.
- **New:** `src/ui` (shared parts), `tools/ui-gallery` (shows them), `tools/print-check` (sample school and print check), `docs/print-baseline` (68 saved printouts).
- **Now unused, left in place:** `StatCard.jsx` and `ProgressBar.jsx` in `src/components/common` (removed in Phase 6). `src/App.css` and `src/pages/PlanSelection.jsx` were already unused.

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

Since then:

- The new parent portal and the link for parents came with Phase 6, step 7.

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

- An access rule that asks a question for each row. A rule such as `school_id IN (SELECT …)` is worked out once for a request, and since Phase 5 all of them are like that. In a school of 1,500 learners, the marks of a class went from 960 to 47 milliseconds for the admin, and from 2,857 to 258 for a teacher.
- For joined lists, start from the side with few rows. The payment lines of one learner took 7.5 seconds when asked for as lines, and 0.01 when asked for through the learner's invoices.
- Do not let the database sort a long list that has another one joined to it. The payments of a year took 3.1 seconds in order and 0.3 without. `feePayments` sorts them in the browser.
- In a function, do not join lists that the same question has just worked out. Postgres does not know how long they are and may compare everything with everything: `get_fee_lines` then took more than 20 seconds. Add up in one go, or switch off that way of joining, as in `get_class_means`. Try a new function also without statistics (`DELETE FROM pg_statistic`, in a throwaway database only).

### Phase 5: what changed

**What a school sees**

- **Roles and access** (Settings, `src/pages/Access.jsx`): who has a sign-in, with which roles, and when they last used it. Here an administrator gives a sign-in, a new password or another address, and takes a sign-in away or gives it back. All this was in Teacher allocation, where nobody could take a sign-in away.
- **Several roles for one person.** They get what each role gives. The roles are Administrator, Secretary (new), Exams officer, Teacher, Bursar, Accountant and Auditor. Librarian and Storekeeper come with their modules.
- **More than one administrator.** The school's own sign-in always has everything, and other people can be made administrators.
- **What a role may do** is a table on the same page. A school can change each cell for itself.
- **Departments** (Settings, `src/pages/Departments.jsx`): Academics and Finance switch on and off. What is off is in nobody's menu, and the database gives nobody its records. Nothing is deleted. People and Settings are always on.
- **A class teacher sees all the marks of the class,** also of subjects that others teach. They still enter only their own.
- **An exams officer can now save** exams, subjects, grading, comments and who teaches what.
- **School reports moved from Academics to People.** They are lists of learners and guardians, so they go to whoever may see those: administrators, secretaries and exams officers. A school that wants its teachers to have them gives Teacher the level View in People.
- Someone who may look at a page but not change it is told so under the title.
- Who changed a role, a level or a department is in the audit log.

**How it differs from the drawing.** The first column is Administrator, not Principal: a deputy can be one too. The Administrator column and the Settings row cannot be changed, or a school could lock itself out. A cell opens a short list that explains each level, because one wrong press could open salaries to all teachers. On a narrow screen the table shows one role at a time.

**How it works**

- An **ability** is one thing that someone may do, such as `finance.edit`. A **level** is a set of abilities in one department. A **role** gives a level in each department. All of them are listed at the top of `20261225130000_roles_and_departments.sql`.
- `my_abilities()` in the database works out what the person who asks may do. The access rules ask it through `my_schools('finance.see')`, and the older functions through `is_school_admin()` and the like, which now ask it too. So there is one place to change, and one place to get wrong.
- When someone signs in, the app asks `get_my_access()` and shows menus and buttons by it. That is for convenience. The database decides.
- The roles of a person are in `staff.app_roles`. Nobody can change their own, and only the server can connect a person to a sign-in: `supabase/functions/staff-account`. The older column `app_role` is kept in step, because the version that is live today uses it.
- The database now refuses rows that point at a learner or a person of another school, and direct changes to payments, invoices and other money records. The app never made such changes; it uses functions.

**How it was checked**

- On a throwaway Postgres 17 with all migrations, for 15 kinds of people of two schools: what each can read, add, change and delete in every table, before and after.
- The version that is live today, on the old rules and on the new ones: every page in the menu of the admin's first module, two teachers, an exams officer, a bursar, an accountant and an auditor. The pages are the same, except where the exams officer now gets lists that came out empty, and where the old rules were too slow to answer.
- The new version on the same database: every page for 12 kinds of people.
- `tools/print-check/access.js` has the same rules for the made-up school. `?as=teacher&job=bursar,teacher` gives other roles, and `&off=finance` switches a department off.

Still open:

- A change of roles shows when the person next opens the app. Until then their menu is the old one, but the database already refuses what they may no longer do.
- The email address on the Staff page and the one to sign in with are two different things. The Staff page says so. The phone number to sign in with is the one on the Staff page.
- Someone whose sign-in is taken away stays on the staff list. The app has no way to say that a person has left.
- Later, when the new version is out everywhere: remove `staff.app_role`, and the part of the trigger `staff_access` that keeps it in step.

### The release of 27 December 2026

Done, in this order: a copy of the data, all migrations, the functions `staff-sign-in`, `staff-account` and `parent-portal`, and the app. First everything was tried on a copy of the live database.

- The live database was not quite what the migrations expect. `20260708150000_help_requests.sql` had never run, and `school_registrations.activated_modules` and `staff.subjects` are `jsonb`, not `text[]`. Try the next migrations on a copy of the live structure, not only on one made from this folder.
- **Left:** steps 4, 5, 7, 8 and 9 below. `RESEND_API_KEY` is not set, so "Forgot it?" sends nothing yet. The four old server functions are still there.

### Releasing phases 1 to 5

**Do this one now, not at the release.** `20261225120000_close_open_access.sql` closes gaps that let outsiders in, and the version that is live works with it:

- The function `get_fee_ledger_totals` answered anyone, without a sign-in. With a school code, which is easy to guess, a stranger could find a school's id and read its fee totals.
- Someone could register a school under another person's email address. Whoever has the address of a school is its administrator.
- The rules for the photos of learners, as written in July, may let any signed-in person of any school replace or delete them. See "Photos of learners" below.

Make a backup first. At the end it shows a small table. If it says "NOT CLOSED YET", go on with "Photos of learners". Then look at Advisors, Security in the Supabase dashboard. It is an independent check.

**The release,** in this order. The version that is live uses the four old server functions, so they go last.

1. Run the other fourteen migrations, with a backup first: `20261225100000_home_and_learner_figures.sql`, `20261225110000_class_marks_and_fee_lines.sql`, `20261225130000_roles_and_departments.sql`, `20261226100000_class_staff_names.sql`, `20261226110000_fee_amounts.sql`, `20261226120000_money_out.sql`, `20261226130000_close_year.sql`, `20261226140000_parent_tries.sql`, `20261226150000_library.sql`, `20261227100000_library_loans.sql`, `20261228100000_library_years.sql`, `20261229100000_library_follow_up.sql`, `20261230100000_library_lending.sql`, `20261231100000_library_count.sql`. Keep to this order. The third must be run again if one of the first two is run again, and the tenth if the ninth is run again. The version that is live goes on working. At the end the third shows a small table: nothing in it may say "LOOK AT THESE" or "NOT DONE". Check that "Schools without Academics" is what you expect.
   The fifth changes figures, so tell the bursar before it runs:
   - Money on invoices that were cancelled earlier goes to the learner's other invoices, or waits for the next one. Receipts stay as they are.
   - A balance from before goes on the next invoice that is made. In the books it then counts as billed in this year, under its votehead.
   - Parents may see another balance than the day before: the one that the school sees. Look at some learners with a balance from before, a fee category or an added charge.

   The sixth is about money that goes out. Tell the bursar this too:
   - NSSF is worked out on pay up to 108,000 a month for payrolls from February 2026, not 72,000. Payrolls that are approved stay as they are, so the school may owe NSSF for those months (mistake 82). Have the accountant confirm it. Work out every draft again before it is approved.
   - What was paid ahead to a supplier is used for the bills that are open now. Such bills then show as paid or part paid.

   The seventh changes no figure. It makes closing a year and locking the books work: until now the database refused both (mistake 89). After it, an auditor no longer sees salaries in the audit log.
   The new Fee reports take off what was paid before the year, so arrears can be lower than before, and they list learners who have paid ahead. Tell the bursar that as well.

   The eighth limits wrong tries at the parent portal (mistake 100). It changes nothing by itself: the server function of step 3 uses it.

   The last six are the Library. They only add. From then on a learner who still has a book of the Library cannot be taken off the register, and someone of the staff who has one not off the list of staff. In a school with both departments, Finance gets a page Lost books: tell the bursar. The Library is off until an administrator switches it on in Settings, Departments, except for schools that ticked it when they registered.
2. Run the database access checks again. They were written for the old rules: a bursar, for example, may no longer change a payment directly.
3. Deploy three functions: `supabase functions deploy staff-sign-in --no-verify-jwt`, `supabase functions deploy staff-account` and `supabase functions deploy parent-portal --no-verify-jwt`. The version of the app that is live works with the new `parent-portal`. The new app does not work with the old one: it then says "This did not load."
4. In the Supabase project, under Authentication, URL Configuration, check that the Site URL is the address of the app. The links in the emails go there.
5. Check the function secrets `RESEND_API_KEY` and `REPORT_FROM_EMAIL`, the same as for emailing report cards. The domain of the address must be verified in Resend, or emails reach only the owner of the Resend account. Without the key, "Forgot it?" says that it is not switched on.
6. Release the app. Without the third migration it only says "The app is being updated".
7. Try it: sign in with a phone number, then press "Forgot it?" and open the link in the email. In Roles and access, give someone a sign-in, sign in as them, and take it away. On Home, no figure may say "Waits for a database update". Compare a class mean on the Academics overview with "Class Mean Trend" in Analysis, and what a learner owes on their page with Fee balances. In a large school, totals can be higher than before the release. The earlier ones left rows out. Open the link for parents (School profile), sign in as a parent of a learner, and compare the average and the fees with the page of that learner. A receipt must open too.
8. Tell the staff that they need no school code any more: their email or phone number is enough. The first time, everyone has to give their password. Tell the administrators to look through Roles and access, and to take away the sign-ins of people who have left.
9. Delete the four old functions: `supabase functions delete` with `list-school-teachers`, `check-school-code`, `create-teacher-user` and `reset-teacher-password`. Until then anyone with a school code can still list its teachers (mistake 4).

**If something is badly wrong after step 1,** `supabase/undo/20261225130000_roles_and_departments.sql` puts back the access rules from before. Its first lines say what is lost. The new version of the app does not work without the migration, so go back to the earlier version too. To go forward again, run the third migration and every one after it, also the Library. No books are lost: it was tried on a throwaway database.

### Photos of learners

The photos are in Storage, in the bucket `student-photos`. The migrations change its rules themselves where Supabase allows that. When the result says that it is not done, do it by hand in the dashboard, under Storage, Policies:

1. Under `student-photos`, delete every rule. If the result named a rule for all buckets, look at what else needs it before you change it.
2. Make one new rule for `student-photos`: all four operations, role `authenticated`. Before `20261225130000` has run, the condition is:
   `bucket_id = 'student-photos' AND split_part(name, '/', 1) IN (SELECT s.id::text FROM public.school_registrations s WHERE public.is_school_admin(s.id))`
3. After it has run, change the condition, so that secretaries can add photos too:
   `bucket_id = 'student-photos' AND split_part(name, '/', 1) IN (SELECT s::text FROM public.my_schools('people.edit') AS s)`

**Private photos: live since 30 December 2026,** the app and both database updates. Before that, whoever had the full address of a photo could open it, without a sign-in. Now the app asks for an address that works for an hour, and the database gives one only to whoever may see that learner:

| Who | Whose photos |
|---|---|
| People, Academics, Finance and Sports | every learner of the school |
| A teacher | the learners in their classes |
| A coach | the athletes in their squads now, and on the team lists of those squads |
| A parent | their own child, through the server function `parent-portal` |
| Everyone else, and visitors | nobody's |

Who may add, change and remove a photo stays the same. The app asks through `src/lib/photos.js`: one request for all the photos on a page. When an address does not come, the page shows the first letters of the name. Report cards, team lists and portfolios are not printed until the photos are there, and say so when they do not load.

For another database, the release goes in this order:

1. Run `20270110100000_who_opens_photos.sql`. The older version goes on working with it.
2. Deploy `parent-portal`: `supabase functions deploy parent-portal --no-verify-jwt`. Then release the app.
3. Look at a photo in the list of learners, on a report card and in the parent portal.
4. Run `20270111100000_photos_private.sql`. Its result has to say "Private". Pages that are still open in the older version show first letters until they are loaded again.
5. Open one of the old addresses without a sign-in: it must be refused. The network that delivers the files can keep a copy for a while: add `?t=1` to the address to ask the server itself.

By hand, if the result of step 1 or 4 says so: under Storage, Policies, add a rule for `student-photos`, only SELECT, role `authenticated`, with the condition `bucket_id = 'student-photos' AND name IN (SELECT public.my_photos())`. Then edit the bucket and switch off "Public bucket".

To take it back: first `supabase/undo/20270111100000_photos_private.sql`, then, if the older rule is wanted too, `supabase/undo/20270110100000_who_opens_photos.sql`. After running `20261225130000` again, run `20270110100000` again.

### The new look (after 30 December 2026)

- **A picture for each module** (`src/ui/ModuleArt.jsx`), drawn in the code, so it is sharp at every size and nothing is downloaded. It stands on the cards, in the menu, at the top of the front page of a module, on the sign-in page, in Settings and in the parent portal. **A new module needs a drawing there**, and its colour in `src/ui/ui.css`.
- **Every page in a menu has its own icon** (`icon` in `src/modules/*/index.js`). The same one shows in the menu, beside the title, in search, and on the tiles and reminders that open that page.
- **White cards on a light ground.** Tables, tiles and lists of lines are cards by themselves. A list inside a window or a panel stays plain. The shades are the `--ui-` values at the top of `ui.css`.
- **The colour of the module** comes from `data-department`, which the frame now sets on the whole page.
- **The page with all modules fits on one screen** (`src/shell/landing.css`), from a small phone to a large monitor. Its sizes follow the height of the window. On a phone the modules are tiles, two beside each other. With six modules between People and Settings they stand three by three (`has-six`). With a seventh it needs another look.
- **How large things are** stands in one place: `--ui-box`, `--ui-press`, `--ui-body` and the others at the top of `ui.css`. There are two sets: one for a finger, and a smaller one for a mouse on a screen at least 901 px wide. Use them for a new page, and not sizes of its own.
- **Forms** put short boxes beside each other: up to four in a wide window, two on a phone.
- Nothing that is printed has changed.

### Phase 6: what is done, and what is left

**Step 1, done: `Settings.jsx` is gone.** It was five pages in one component of 3,260 lines, and opening one loaded the lists of the others. Now each is a file of its own.

| Page | File | What is different, apart from the look |
|---|---|---|
| Streams and dorms | `Streams.jsx` | A name or size can be changed. A stream with learners in it cannot be removed |
| Subjects | `Subjects.jsx`, `SubjectTotal.jsx` | "Add the usual subjects" adds only what is missing. The old button deleted the subjects of the class and made new ones, which cut them off from their marks and teachers. A subject with marks cannot be removed. "Fewest subjects to get a mean" also shows when every subject counts, because it also works then |
| Grading | `Grading.jsx` | A grade can be changed. It has one number, the lowest mark, because that is all report cards look at. A school starts from the grades that come with the app, all at once: one grade alone used to take the place of the whole scale. See mistake 48 |
| School profile | `SchoolProfile.jsx` | Everything on it is saved. See mistake 37 |
| Fee structure | `FeeStructure.jsx` | Only moved. It gets its new look with Finance |

Other parts that the next steps can use: `ClassSelect.jsx`, `src/lib/saving.js` (ask, and say what went wrong), and `ui-form`, `ui-filters`, `ui-savebar` and `ui-row-actions` in `ui.css`.

**Step 2, done: Exams, Report comments and Teacher allocation.**

| Page | File | What is different, apart from the look |
|---|---|---|
| Exams | `Exams.jsx`, `ExamDialogs.jsx` | The exams can be copied to other classes and terms. Weights are set together, with their total, and saved with one press. An exam with marks cannot be removed or given to another class. In another term, its marks go along (mistake 20). The second editor for grades is gone: that is Grading. So is the status (Upcoming, Ongoing, Completed, Published), because nothing in the app looks at it. New exams still get "Upcoming" in the database |
| Report comments | `ReportComments.jsx` | One page for all grades. Each grade can have as many wordings as the school wants. "Fill in ready-made remarks" leaves alone what is there. See mistakes 50 and 51 |
| Teacher allocation | `TeacherAllocations.jsx`, `TeacherLessons.jsx`, `src/lib/allocations.js` | Several subjects at once, and only those of the class that is chosen. The page shows which subjects have no teacher. See mistake 49 |

**Step 3, done: Mark entry and Attendance.**

| Page | File | What is different, apart from the look |
|---|---|---|
| Mark entry | `ExamEntries.jsx`, `MarkTable.jsx` | On a phone, "Missed" and "Cheating" stand above the box (mistake 21). A mark above what the exam is out of still does not count, and now the page says so. The list goes by number or by name. How marks are kept and sent (`markDrafts.js`) is as it was. Gone: the slider for the height of the rows, the search box for one learner (the list of learners has the stream, and two buttons to go on), and the reversed order |
| Attendance | `Attendance.jsx`, `AttendancePaper.jsx`, `src/lib/printAttendance.js` | "Mark the rest present" leaves alone who is marked already. Only what was changed is saved. The page asks before unsaved marks are lost. The paper is made apart from the screen, and has the statuses (mistake 7). A register that nobody has marked prints with empty places, to fill in by hand. Gone: "All Absent". Teachers see only their own classes in the list |

Other parts that the next steps can use:

- `PrintDialog.jsx` with `usePrintSettings.js`: size, text size, black and white, and the number of pages, in a window. It takes the place of the row of small buttons (`PrintSizer.jsx`).
- Class `paper` (`PrintDialog.css`): what goes on paper, made out of sight. Attendance shows how.
- `useUnsaved.js`: asks before something unsaved is lost, on the page itself, in the menus and search, and when the tab is closed. The browser's Back button does not ask. Report comments and School profile use it too.

**Step 4, done: Report cards, Marksheets, Analysis and School reports.**

| Page | File | What is different, apart from the look |
|---|---|---|
| Report cards | `Reports.jsx`, `ReportCardPaper.jsx`, `src/lib/reportCards.js`, `src/lib/printCards.js` | A list of the learners with their mean and grade, and the card beside it. Learners without marks are left out of the class set, unless someone switches them on: Form 3 of the made-up school is 13 pages in place of 14. The file is the same from every screen, and an ordinary card fits one page. A longer one ends its pages between two blocks. The page asks before it emails a parent. See mistakes 11, 31, 34 and 55 |
| Marksheets | `Marksheets.jsx`, `MarksheetPaper.jsx`, `src/lib/marksheet.js`, `src/lib/printMarksheet.js` | The names and the headings stay in sight. A name opens the learner's page. A subject teacher gets only their own subjects, and the paper says so. What is printed for the office is as it was, to the letter |
| Analysis | `Analysis.jsx`, `AnalysisReport.jsx`, `AnalysisPaper.jsx`, `src/lib/analysis.js` | The 13 reports are in four groups, and each says what it shows. The screen and the paper are apart, and both take their figures from `analysis.js`. A learner's name opens their page. See mistakes 23 and 56 to 59. Gone: the box for the level (the list of classes has it), the reversed order, the bars of a single stream in the term by term report, and a title of one's own in the name of the Excel file. Subject teachers no longer get "Subjects above and below the mean" and the KCSE projection: both need the marks of every subject |
| School reports | `SchoolReports.jsx`, `SchoolListPaper.jsx`, `src/lib/schoolLists.js` | The lists go by number or by name, for the whole school, a level or a class. The page says what is missing: learners without a guardian, a phone number or a gender. Phone numbers can be tapped. See mistakes 8, 57 and 59 |

Other parts that the next steps can use: `useClassResults.js` (learners, subjects, exams, marks and grades of one class and term), `ResultNotes.jsx` (weights that are not 100%, exams without marks), `classStaff.js` (who teaches a class, by name), `years.js`, `useRoom.js` (how wide a box is), `Bars.jsx` (bars with their numbers), `printReport.js` (prints what is in a `paper` box, with the page settings), `excel.js` (makes an Excel file, and fetches the code for it only then), and `ui-filter-long` in `ui.css` (a box with long choices).

The new migration `20261226100000_class_staff_names.sql` gives a class teacher the names of their colleagues for the cards. Until it has run, the column with initials is empty on cards that a class teacher makes. It was tried on a throwaway database with 14 kinds of people.

**Step 5, done: Learners and Staff.**

| Page | File | What is different, apart from the look |
|---|---|---|
| Learners | `Students.jsx`, `LearnerForm.jsx`, `PhotoBox.jsx`, `Face.jsx`, `src/lib/learners.js` | One list of classes, with "Every class" and each level in it. When a name is not found in the chosen class, one press looks in the whole school. 50 learners on a page in place of 15. The window says beside the box what is wrong, and refuses an admission number that is in use. It asks before unsaved changes are lost. The guardian to call first can be chosen, and their number is the one that goes with the learner. A learner with marks, fees or payments cannot be taken off, and the page says why. Gone: the box for the level, the reversed order, and the Status column unless someone is not active. See mistakes 10 and 61 to 63 |
| Import from Excel | `ImportLearners.jsx`, `src/lib/studentImport.js` | Reads a list as the school has it, with its own headings and a title above them. The class, stream and gender can be chosen for a file that does not say them. Everything is shown before it is saved, with what is wrong in each row. Gone: the separate steps, and the template filled in beforehand. See mistake 60 |
| Staff | `Staff.jsx` | Several subjects for one person. The list says who can sign in. The page points out a phone number that two people have, because people sign in with it. The list by department is really in departments. See mistakes 64 and 65 |

What is printed for both pages is made in `src/lib/printPeople.js`. The three papers have new saved copies.

Other parts that the next steps can use: `ui-dialog-wide` in `ui.css` (a wide window, and the whole screen on a phone), and `src/lib/learners.js` (order by number or name, and find by name or number). A new row gets its id in the browser (`crypto.randomUUID()`) and is sent with `upsert`. When the answer gets lost and someone presses Save again, there is still only one row. Do the same with payments and bills.

Not there yet, and worth a decision: a way to say that a learner or a staff member has left, and a way to move whole classes up at the end of the year. A staff member cannot be removed, because the database has no rule for it. Until then, take away their sign-in in Roles and access.

**Step 6, part 1, done: the fee pages.** `Fees.jsx` had 3,093 lines. It is now the frame around seven pages in `src/components/fees`, which share one set of figures and the windows of a learner, a payment and a receipt.

| Page | File | What is different, apart from the look |
|---|---|---|
| Fee balances | `Balances.jsx`, `LearnerFees.jsx`, `YearTable.jsx` | Every class at once, or a level, a class, a stream. The page says how many owe and how much. "Pay" beside each name. "Most owed" puts those first who owe the most |
| A payment | `PaymentWindow.jsx`, `Receipt.jsx` | The day it was paid. A warning when the M-PESA code is recorded already. When the answer gets lost, the app looks before it sends again. The receipt opens by itself, and a payment is made void there |
| Fees for one learner | `OwnFees.jsx`, `OwnCharges.jsx` | One window in place of two ("Edit fees" and "Student charges"). Only what is different from the class is kept. What is on an invoice cannot be changed here. See mistakes 68 and 69 |
| Invoices | `Invoices.jsx`, `MakeInvoices.jsx`, `InvoiceWindow.jsx` | Says how many learners are billed and how much before it does. Paid, part paid or not paid is worked out from what is settled. An invoice with money on it cannot be cancelled from the page |
| Payments | `Payments.jsx` | Finds by name, receipt number, code or who paid |
| Discounts and bursaries | `Discounts.jsx`, `DiscountWindow.jsx`, `BursaryWindow.jsx` | A discount can be given here too, not only from the invoice. Not more than is still open |
| Fee categories | `Categories.jsx` | Shows who is in which category. Changes one learner, or everyone in the list |
| Opening balances | `OpeningBalances.jsx`, `ImportBalances.jsx` | What is typed stays while someone goes from class to class. Only what was changed is saved. A file may have the whole school. See mistakes 70 and 71 |

The row of tabs at the top is gone. The three pages that could only be opened there are in the menu, under "Special cases".

Other parts that the next steps can use: `sendOnce` in `feeWork.js` (money is never saved twice), `useFees` with `refresh(learner)` (asks again for one learner, not the whole school), `Pager` (a list a page at a time), `LearnerPick` (choose one learner in a window), and `safe` in `printPeople.js`. A window now goes to the first box that something is wrong with. The made-up school does what the database does with fees: `tools/print-check/money.js`.

The new way of saving was tried on a throwaway database: a bursar and an accountant can save, an auditor and a teacher are refused.

**Step 6, part 2, done: the amounts in the database, the overview, Fee structure and Finance settings.**

The app and the database now work out the same amounts. The migration is `20261226110000_fee_amounts.sql`, and `src/lib/feeSums.js` is the same calculation in the app. When one changes, the other must change with it. They were compared on a throwaway database with made-up schools of up to 300 learners: every learner, term and votehead, before and after invoices, payments, bursaries, discounts and cancelling.

| Page or function | File | What is different, apart from the look |
|---|---|---|
| Making invoices | `generate_invoices`, `MakeInvoices.jsx` | The amounts are those of Fee balances. A balance from before is a line of its own on the first invoice, and only once. The database stops after 4 seconds and says that there are more, and the page goes on. See mistakes 30 and 74 |
| Cancelling an invoice | `cancel_fee_invoice`, `InvoiceWindow.jsx` | Money on it goes to the learner's other invoices, or waits for the next one. With a discount on it, it is refused until the discount is void. See mistakes 33 and 39 |
| A charge added by hand | `add_invoice_item`, `feeSums.js` | It counts in what the learner owes, everywhere. See mistake 67 |
| Parent portal, fees | `get_student_fee_summary`, `ParentFees.jsx` | The same balance as the school sees, with charges added by hand and what was paid ahead before. The server function itself changed with step 7 |
| Overview | `FinanceDashboard.jsx` | The database adds it up (`get_fee_overview`), so the page no longer loads every invoice and payment. New: how far each term is settled, and what is owed by class |
| Fee structure | `FeeStructure.jsx`, `src/components/finance`, `src/lib/feeSheets.js`, `src/lib/printFeeStructure.js` | All voteheads of a class on one sheet, to type in and save together. A class can be a draft. A votehead that is used anywhere is kept, and can be charged again. See mistakes 76 to 78 |
| Finance settings | `FinanceSettings.jsx`, `ChartOfAccounts.jsx` | Two tabs. Each choice is saved by itself, and goes back when it was not saved. See mistake 75 |

One saved print is new on purpose: `finance-fee-structure` (mistake 78). The other 67 are the same.

**Step 6, part 3, done: Suppliers, Payroll, Banking and Pocket money.**

| Page | File | What is different, apart from the look |
|---|---|---|
| Suppliers and bills | `Suppliers.jsx`, `src/components/suppliers`, `src/lib/useSuppliers.js`, `src/lib/purchases.js`, `src/lib/printBooks.js` | The lists are whole, with a search. Every bill, payment, order and voucher opens in a window, where it is printed, paid or made void. "The bill came" makes the bill from an order. Money paid ahead shows beside what is owed, and the next bill uses it. The reports are chosen from one list, with Excel. See mistakes 79 to 81, 83, 84 and 86 |
| Payroll | `Payroll.jsx`, `src/components/payroll`, `src/lib/usePayroll.js`, `src/lib/printPayroll.js` | The list of months says how far each payroll is, and opens at the oldest that is not paid. When someone's pay was changed after a draft was made, it has to be worked out again before it can be approved. A payslip can be looked at before it is printed. A month that is still to come cannot be chosen. See mistakes 82 and 85 |
| Banking and cash | `Banking.jsx`, `src/components/banking` | New: accounts can be added, renamed and stopped. The school chooses which one the fees go to. The cashbook says in words where each entry comes from. See mistake 88 |
| Pocket money | `PocketMoney.jsx`, `src/components/pocket`, `src/lib/usePocket.js`, `src/lib/printPocket.js` | Every class at once. The window of a learner has the whole statement with what there was after each entry. A warning when an M-PESA code is recorded already |

The migration is `20261226120000_money_out.sql`. It was tried on a throwaway database: 43 checks, among them who may do what, and that the books stay the same when it is run twice.

Thirteen saved prints are new on purpose: the name of the school at the top (mistake 6), SHIF and Housing Levy on the P9 card, the sources in words in the cashbook, a total and an order by name in the list of unpaid bills, and the dates on a supplier statement. The one of pocket money differs only in its spaces. The other 55 are the same.

Left as it was, and worth knowing: salaries are always booked as paid on the day that someone records it. A draft bill cannot be changed: make it void and record it again.

Other parts that the next steps can use: `Listing.jsx` (a long list with a search, a choice and pages), `Paper.jsx` (a window with one record and its Print button), `SheetButtons.jsx` (Print and Excel for a report that is one table), `useVoid.js` (asks why, and makes it void) and `useWindow.js` (a window with boxes that is saved once). The made-up school does what the database does with this money: `tools/print-check/moneyOut.js`.

**Step 6, part 4, done: Fee reports, Final accounts and Audit log.** With it, Finance is done.

| Page | File | What is different, apart from the look |
|---|---|---|
| Fee reports | `FinanceReports.jsx`, `src/components/reports`, `src/lib/useFeeReports.js` | One list of reports, with names that say what is in them. Every list has totals, and a real Excel file in place of CSV. A credit from before the year is taken off the arrears, so Home, the overview and the reports agree. The name of a learner opens their fees, and Back returns to the same report. See mistakes 9 and 95 to 97 |
| Final accounts | `FinalAccounts.jsx`, `src/components/books`, `src/lib/books.js` | No Run button: a statement follows the year or the days that are chosen. The name of an account opens its entries. New: a list of the entries by hand, and one can be taken back. New: closing a year shows first what goes to the fund and what is still a draft, and the books can be locked up to a day. See mistakes 89 to 93 and 99 |
| Audit log | `FeeAuditLog.jsx`, `src/lib/auditLog.js` | Every change in words, with what was there before and after. The database searches the whole log and sends 50 lines at a time. See mistakes 40, 94 and 98 |

The migration is `20261226130000_close_year.sql`. It was tried on a throwaway database: 59 checks, among them that closing always failed before it.

Fifteen saved prints are new on purpose: the name of the school on the four statements (mistake 6), the sources in words, total rows, the credit from before taken off, learners who paid ahead, and the names of guardians in place of "Kamau Family" in the list with phone numbers. The other 53 are the same.

Removed because nothing used them any more: `MoreRows.jsx`, `StatCard.jsx`, `ProgressBar.jsx`, `Loading.jsx`, `useReport`, the old controls in `PrintSizer.jsx`, and the `narrow-` rules and other leftovers in `src/index.css`.

**Step 7, done: the parent portal.** With it, Phase 6 is done.

| Part | File | What is different, apart from the look |
|---|---|---|
| What parents see | `src/pages/parent` | The average of the latest term, and what is owed by now. Results show the latest term first, with grades, the average and the year. Fees are one sum: billed, paid, taken off, still to pay. The phone number of the school is at the foot. See mistakes 22 and 101 to 104 |
| Same figures as the school | `src/lib/termResults.js`, `feeTile` in `src/modules/finance/amounts.js` | The page of a learner and the portal now make their figures in one place. Parents do not get the class mean |
| More than one child | `src/signin/useParent.js`, `AddChild.jsx` | "Another child" asks for its admission number, and the server checks it like the first. Children are still never looked up by phone number alone |
| A link for parents | `/parents?school=SCH-014`, School profile | It opens the right form with the code filled in. School profile has it, with a button that copies it |
| The server function | `supabase/functions/parent-portal/index.ts` | It sends the marks, exams, grades and counting rules, and the page works out the results. When anything does not load it says so. It keeps what the version that is live needs (`listOfExams`): take that out some weeks after the release |
| Limit on tries | `20261226140000_parent_tries.sql` | See mistake 100. Tried on a throwaway database: 95 checks |
| Receipt and statement | `src/lib/printParent.js` | See mistake 105 |

Two saved prints are new on purpose: the receipt and the statement for parents. The other 66 are the same. The made-up parent now goes through the real server function.

Questions for the schools, not built:

- Parents see a mark as soon as a teacher has typed it. Should the school release the results of an exam first?
- The portal does not say how to pay. There is no box for a paybill or a bank account in the app yet.

**Left:** nothing of Phase 6.

Release the parts of Finance together, after the last three migrations have run. What to know about it is under "Releasing phases 1 to 5".

### Phase 6: starting points

- The fee pages load all invoices, payments and lines of the year: 9 to 12 MB, before compression, in a school of 1,500 learners. Fetch long lists page by page. The overview no longer does this.

## Traps

- **The paper is not the screen.** What is printed is made in the files that end in `Paper.jsx`. A change on a restyled page does not reach the paper, so change both when both should show it.
- **Report card download:** `html2canvas` cannot read `oklch` or `color-mix` colours. Keep the colours in `ReportCardPaper.jsx` as plain hex. The card is drawn on an empty page of its own (`cardPdf` in `printCards.js`), so the screen does not matter any more. The card exists twice: that file for the screen and the PDF, and as text in `printCards.js` for the class set. Change both.
- **Older pages stay outside class `ui`.** That class changes fonts and colours, and so the paper. A page gets it when it is restyled. The frame's own parts carry it themselves.
- **Older pop-up windows cover the frame** only because `main` has no `z-index`, `transform` or container size of its own. Do not give it one.
- **Colours joined with a transparency code** (`${accent}26`) stop working if the colour becomes a CSS variable. They are in the plan lock screen (`PlanGate.jsx`).
- **Do not tell browsers to keep the files in `/assets` for a year** in `vercel.json`. Vercel does not say whether that is also sent with a "not found" answer. If it is, a page that was missing once, during an update, stays missing in that browser.
- **Bulk import** puts a learner's full name in `first_name` and leaves `last_name` empty on purpose.
- **The year of an exam is not used.** `exams.year` is the year in which the exam was made. Every page lists exams by class and term only, and loads marks by their own year. See the decision at the top.

## Mistakes found in the app

These were there before the redesign. Those that are fixed say so. Open: 15, 22, 35 and 36. Mistake 4 is fixed once the old functions are deleted, and 42 once its migration has run. "Seen" means it shows in the saved printouts or on screen with the sample school.

| | What happens | Where | Checked |
|---|---|---|---|
| 1 | **Fixed after Phase 4.** Pages left out marks, attendance or fees in large classes and schools. Supabase sends at most 1,000 rows for one request, unless the project setting is higher, and the app never asked for the rest | Every request now goes through `src/lib/everyRow.js` | Seen: with short answers, 33 of the 68 printouts came out wrong or not at all. Now all 68 are right. The live setting was not checked (Supabase, Data API settings, "Max rows"). Keep it a round number, such as 1,000 |
| 2 | **Fixed after Phase 1.** Nothing stopped a print before the figures had arrived. On a slow connection a whole class's report cards could come out as "AVG: 0%, BELOW EXPECTATION", or show the class chosen before | The print buttons did not wait for loading | Seen: with late answers, 43 of the 68 printouts came out wrong or not at all. Now all 68 are right |
| 3 | **Fixed after Phase 1.** After a person came back from another browser tab, nothing loaded or saved for about 15 seconds, sometimes longer | `AuthContext.jsx`: the sign-in listener waited for a database request, and that request waited for the listener | Seen: after coming back twice, a page took 26.6 seconds to open. Now it takes 0.1 |
| 4 | **Fixed in Phase 3, once the old function is deleted from the server.** Anyone with a school code can list teachers' names and emails, and codes are easy to guess | The server function `list-school-teachers`. The new sign-in does not use it | In the code; live version not checked |
| 5 | **Fixed in Phase 2.** Teachers saw admin pages in their menu, such as Exam Settings and Teacher Allocations. The access rules in the migrations let only admins save there | Who may open a page is now in `src/modules/academics/index.js` | Seen; live rules not checked |
| 6 | **Fixed in Phase 6.** 16 printouts are headed "School" instead of the school's name: cashbook, final accounts, payslip, payroll register, P9, vouchers, orders, supplier reports | `schoolConfig.school_name` should be `schoolConfig.schoolName`, 14 places in `Banking`, `FinalAccounts`, `Payroll`, `Suppliers` | Seen |
| 7 | **Fixed in Phase 6.** The daily attendance register printed with an empty Status column | `Attendance.jsx` copied the screen and hid the buttons, and the status was a button. Now `AttendancePaper.jsx` | Seen. `exams-attendance-register.html` in `print-baseline` is the new version |
| 8 | **Fixed in Phase 6.** The enrolment report always showed 0 boarders | `SchoolReports.jsx` looked for "boarding"; the database stores "boarder" | Seen |
| 9 | **Fixed in Phase 6.** The overpayments report left out a learner who has overpaid | `perStudent` in `FinanceReports.jsx` counted only money tied to an invoice; extra money is kept apart as credit. Now `reportFacts` in `useFeeReports.js` | Seen |
| 10 | **Fixed in Phase 6.** The student list printed "undefined" for any single class, showed a blank gender as Female, never showed the logo, and always said "Page 1 of 1" | `Students.jsx`. Now `printPeople.js` | Seen |
| 11 | **Fixed in Phase 6.** Beside the trend chart on report cards, the grade letters stood a grade or more too low, on paper as well as in the file. A bar that reached B+ read as an A | `ReportCardPaper.jsx`, `printCards.js` | Seen |
| 12 | **Fixed in Phase 2.** The finance dashboard showed "f3" and "f4" instead of Form 3 and Form 4 | `FinanceDashboard.jsx` had its own list of classes | Seen |
| 13 | **Fixed in Phase 6.** Before 3 am, a new bill, order, supplier payment, voucher, transfer, journal entry or salary payment gets yesterday's date, and reports end on yesterday. Fixed in Attendance in Phase 4, and in School reports and Learners in Phase 6 | `toISOString()` gives the date in London, in `Banking`, `FinalAccounts`, `FinanceReports`, `Payroll` and `Suppliers`. Use `dayOf()` in `src/lib/format.js` | In the code |
| 14 | **Fixed in Phase 3.** Registration offered a Library module without saying that it does not exist yet | `src/signin/SchoolForm.jsx` now says so | Seen |
| 15 | Prices disagree: per term in the plan list, per learner in the account box and registration | `planConfig.js`. The price per learner is worked out in one place since Phase 3, `yearlyCost`. The plan list is on a page that nobody can open (`PlanSelection.jsx`) | In the code |
| 16 | **Fixed in Phase 3.** Two support addresses | Now one, `SUPPORT` in `src/signin/requests.js` | In the code |
| 17 | **Fixed after Phase 1.** Exam Entries saved one subject's marks under another when someone chose a subject and typed before its marks had arrived. Changing subject quickly also left the wrong subject's marks on the screen | `ExamEntries.jsx` kept everything on the screen as one draft, and used late answers | Seen: one typed mark replaced 23 English marks with Mathematics marks. Now it changes one mark |
| 18 | **Fixed after Phase 1.** In Exam Entries, a cleared mark came back although the page said "All Synced". An X (missed) or Y (cheating) was sent as if it were a score, and then none of the class was saved until someone pressed Sync to Cloud | `ExamEntries.jsx`, automatic save | Seen. The score column of the live database takes numbers only, so it refused the whole class |
| 19 | **Fixed in Phase 3.** If the connection dropped while someone signed in, the app showed them the School Registration form. In the same way, a teacher whose allocations did not load was told that no classes had been given to them | `AuthContext.jsx` did not tell "none" from "no answer" | Seen, for the admin and a teacher. Now both get "We cannot reach your school's records" |
| 20 | **Fixed in Phase 6 for changes from now on.** Changing the class or term of an exam left its marks under the old one, and a mark typed again was stored beside it. Marks that were left behind before are still there. Since Phase 4, Analysis, Marksheets and Report cards use the one typed again. Mark entry can still show the old one when it is open for a single learner | `Exams.jsx`. Now the marks get the new term too, and the class of an exam with marks cannot be changed | Seen |
| 21 | **Fixed in Phase 6.** On a phone, X and Y could not be typed in Mark entry: the number pad has no letters | Two buttons above the box, in `MarkTable.jsx` | Seen in a browser that acts as a phone |
| 22 | **Fixed in Phase 6.** The parent portal showed results without their year, mixed the marks of two years in one exam, and counted a missed exam as 0 in the total | `supabase/functions/parent-portal/index.ts` | In the code |
| 23 | **Fixed in Phase 6.** The year lists on Marksheets, Report cards and Analysis stopped at 2027 | Now `src/lib/years.js` | In the code |
| 24 | **Fixed in Phase 3.** Opening the app in a second tab, from a bookmark or a typed address, signed the first tab out. The first tab did not say so, and stopped saving | `src/main.jsx` forgot the sign-in, which all tabs share | Seen. Now both tabs are signed in |
| 25 | **Fixed in Phase 5.** An exams officer could open Exams, Subjects, Grading, Report comments and Teacher allocation, but the database let only the admin save there | The access rules, now in `20261225130000` | Seen on a throwaway database |
| 26 | **Fixed in Phase 2.** On a phone, Download PDF and Email Parent on Report cards froze the app, and the last columns of about 20 tables could not be reached, among them amounts, "+ Payment" and "Void" | `Reports.jsx`, where the card had no width to be drawn at; `src/index.css` | Seen |
| 27 | **Fixed in Phase 5.** A class teacher who teaches no subject in that class did not see its learners. Home did ask them for its register | The rule went by `teacher_assignments` only. Now `my_classes()` | Seen on a throwaway database |
| 28 | **Fixed in Phase 4.** On a slow connection, a learner's guardians were deleted when someone changed the learner's details. The window saved the guardians it showed, and they had not arrived yet | `Students.jsx`, `handleSaveStudent` | Seen: two guardians before, none after. Now both stay |
| 29 | **Fixed in Phase 4.** Teachers' pages opened at a level where they have nobody. Mark entry, Marksheets, Exams and Report cards opened on Term 1, and Analysis on Term 2, at any time of the year | Now `firstClassFor` in `schoolLevels.js` and `termNow` in `format.js` | Seen |
| 30 | **Fixed in Phase 6.** Parents may see another balance than the school does, and an invoice may be made for another amount. The database works these out by itself. It does not know a fee category given for one term, a balance or a credit from before | The functions `get_student_fee_summary` and `generate_invoices`, last changed in `20260706000000_student_specific_charges.sql`. The app's own calculation is `src/lib/feeBalance.js`. Now `20261226110000_fee_amounts.sql` and `src/lib/feeSums.js` | In the code; live version not checked |
| 31 | **Fixed in Phase 6.** The fees on a report card left out what is charged to one learner only, and a balance or a credit from before. Who had paid ahead got "Outstanding arrears KES -5,000" | `reportCards.js`. Now the figures come from `feeBalance.js` | Seen |
| 32 | **Fixed in Phase 6.** The list of transactions on a printed fee statement left out a credit from before, so its last balance was not the balance at the top | `Fees.jsx`. Now `printFees.js` | In the code |
| 33 | **Fixed in Phase 6.** On the finance overview, Outstanding is too low after an invoice with payments is cancelled. The payments still count, and the invoice does not. Home leaves both out | `settled` in `FinanceDashboard.jsx:60`. Now `get_fee_overview` | In the code |
| 34 | **Fixed in Phase 6.** A subject with the mark 0 was left out of the average on a report card. Analysis and a learner's page count it | `reportCards.js` | Seen |
| 35 | In the account box, the number of learners and the cost for a year stay as they were when the person signed in or refreshed the page | `fetchMetrics` in `App.jsx` | In the code |
| 36 | The built-in CBC grades are written unevenly: "EE 1", but "EE2" | `mockData.js:117` | Seen |
| 37 | **Fixed in Phase 6.** On School profile, many boxes could be typed in, and the page then said "saved successfully", but they were never saved, and some showed made-up text. Name, registration number, phone, postal address, county, sub-county and website are saved now. The boxes for the paybill, the bank account, the location, the term and the year are gone, because nothing in the app reads them | `SchoolProfile.jsx` | Seen with the sample school |
| 38 | **Fixed in Phase 6.** Suppliers shows only the latest 300 bills, payments, orders and vouchers, and Payroll the latest 36 months and 100 payments to the tax office and funds. Neither says so, and an older one cannot be found | The requests with `limit()` in `Suppliers.jsx:257` and `Payroll.jsx:185`. Totals do not use these lists | In the code |
| 39 | **Fixed in Phase 6.** An invoice can be cancelled although money was paid on it. The money stays tied to it: the next invoice for that term looks unpaid, and the votehead report counts the money as "Custom charges". See also 33 | The database function `cancel_fee_invoice`. It should refuse, or move the money to the learner's other invoices. It moves the money now | In the code |
| 40 | **Fixed in Phase 6.** When an answer does not arrive, some pages show an empty list: "0 of 0 entries" in the audit log, "No voteheads yet" on Fee structure. Suppliers and Payroll show the error, but also "No suppliers yet" and "No staff records yet" | `FeeAuditLog.jsx`, `FeeStructure.jsx`, `Suppliers.jsx`, `Payroll.jsx`. They use `Waiting` now | Seen, with requests made to fail |
| 41 | **Fixed in Phase 6.** "Apply to all shown" on Fee categories put the ids of all learners into one address. For several hundred learners it may be too long | `Fees.jsx`. Now `saveCategory` in `feeWork.js` sends them in parts of 100 | In the code |
| 42 | **Closed by `20261225120000`.** Outsiders could read a school's fee totals, and register a school under someone else's address. The rules for photos may be open to every signed-in person | See "Releasing phases 1 to 5" | Seen on a throwaway database; live rules not checked |
| 43 | **Fixed in Phase 5.** Everyone with a sign-in could read and change the registers of the whole school, and finance staff could change payments and invoices directly, past the app | The older access rules | Seen on a throwaway database |
| 44 | **Fixed in Phase 5.** The database took rows that point at a learner or a person of another school. A false guardian would have opened the parent portal for that learner | The older access rules looked only at the school in the row | Seen on a throwaway database |
| 45 | **Fixed in Phase 5.** Nobody could stop someone from signing in, for example after they had left | There was no page for it. Now Roles and access | In the code |
| 46 | **Fixed in Phase 5.** For a bursar, "Back to the normal fees" left the learner's old category in place without a word | `Fees.jsx`. Now `clear_old_fee_category` | Seen on a throwaway database |
| 47 | **Fixed in Phase 5.** In Teacher allocation, the list of streams was always empty, so a teacher could be given only whole grades. Problems while adding a subject were not shown | `TeacherAllocations.jsx` asked streams for a grade they do not have | In the code |
| 48 | **Fixed in Phase 6 for what is saved from now on.** Grades that were set on the Grading page for one class were saved under its code (`f3`), but report cards look for its name (`Form 3`). They were ignored when the level had grades, and used for every class of the level when it had none. Exams saved them the right way | `Settings.jsx`. For grades saved before, Grading says what is wrong and offers to put it right. Nothing changes by itself, because it can change the grades on report cards | Seen with the sample school |
| 49 | **Fixed in Phase 6 for what is given from now on.** A teacher could be given the subject of another class, such as the Mathematics of Grade 4 for Form 3. The list showed the subjects of all classes together, without saying whose they were. It looked right, but the teacher could not enter marks for it | `TeacherAllocations.jsx`. For subjects given before, the page now says whose they are, and that they must be given again | Seen |
| 50 | **Fixed in Phase 6.** Report comments could be lost. Saving first deleted the old ones and then stored the new ones, so a dropped connection in between left none. A page that had not loaded looked empty, and could be saved like that | `ReportComments.jsx` | In the code. With failed saves, the new page keeps everything |
| 51 | **Fixed in Phase 6 for what is filled in from now on.** In a school with more than one set of grades, the ready-made remarks went to the wrong grades: a good grade of one set could get the remark of a weak one | `ReportComments.jsx` put all sets in one row before it dealt out the remarks | In the code |
| 52 | **Fixed in Phase 6.** Each key pressed in the weight of an exam was sent on its own, and nobody was told when that failed | `Exams.jsx` | In the code |
| 53 | **Fixed in Phase 6.** In Attendance, choosing another class, stream or day threw away what was marked and not saved, without a word | `Attendance.jsx`. Now `useUnsaved.js` | Seen |
| 54 | **Fixed in Phase 6.** Saving a register sent the marks of all learners again. A change that a colleague had made in the meantime was undone, and every mark got the name of the last person who saved | `saveRegister` in `Attendance.jsx`. Now only the changed ones are sent | In the code |
| 55 | **Fixed in Phase 6.** Since Phase 5 a subject teacher gets only the marks of their own subjects, but Report cards still made whole cards from them, with a wrong mean, grade and position | `Reports.jsx`. Teachers now make the cards of the class they are the class teacher of. The position in the class is left out when they lead one stream of several, because they do not get the marks of the others | Seen |
| 56 | **Fixed in Phase 6.** The KCSE projection gave a place to learners who sat too few subjects. One with 5 subjects came 3rd. Learners with the same points got different places | `Analysis.jsx`. Now they come last, without a place, and equal points share one | Seen |
| 57 | **Fixed in Phase 6.** A learner without a gender on record was counted as a boy in the gender report | `Analysis.jsx`. Now left out, and the report says how many | Seen |
| 58 | **Fixed in Phase 6.** "Most Dropped" listed learners who had gone up, and changes like "74 to 74, down 0". A term without marks showed as 0 in a learner's progress | `Analysis.jsx`. Now each list has only its own kind, the change is the difference of the two numbers shown, and a term without marks is a dash | Seen |
| 59 | **Fixed in Phase 6.** Buttons, tick boxes, sort arrows, a list of learners and a tip for the user were printed with the reports | The paper was a copy of the screen. Now `AnalysisPaper.jsx` and `SchoolListPaper.jsx` | Seen |
| 60 | **Fixed in Phase 6 for lists brought in from now on.** Bulk import took a column with running numbers ("No") as the admission numbers. It read 4 March as 3 April, and refused 15 March. A learner without a gender became a boy. It took only the classes of the level that was chosen | `studentImport.js`. In a list brought in before, look at the dates of birth and the genders | Seen, with six sample files |
| 61 | **Fixed in Phase 6.** A new learner was a boy unless someone changed it, and saving a learner without a gender made them a boy | `Students.jsx`. Now it must be chosen, and stays empty when it was empty | Seen |
| 62 | **Fixed in Phase 6.** After a new photo, the old one could show for up to an hour. On a phone a photo could only be taken, not chosen | `imageProcessing.js`, `PhotoUpload.jsx`. Now each photo has its own file name | In the code |
| 63 | **Fixed in Phase 6.** When admitting a learner was cut off halfway, pressing the button again could make a second one | `Students.jsx`. Now the same row is sent again | Seen with answers that got lost, on the new page |
| 64 | **Fixed in Phase 6.** Saving a staff member kept only the first of their subjects, and set their status back to Active | `Staff.jsx` | In the code |
| 65 | **Fixed in Phase 6.** The staff list by department was the same list with another title. An empty phone or email was printed as "null" | `Staff.jsx`. Now `printPeople.js` | Seen |
| 66 | **Fixed in Phase 6.** When the answer to a payment, a bursary, a discount or a charge got lost, saving again recorded it twice | `Fees.jsx`. Now `sendOnce` in `feeWork.js` | Seen on the new page with answers that got lost |
| 67 | **Fixed in Phase 6.** A charge added to an invoice by hand, such as a lost book, is on the invoice, but not in what the learner owes: not in Fee balances, not on the statement, not in the parent portal | `feeBalance.js` and `get_student_fee_summary` leave out lines without a votehead. Now both have them | In the code |
| 68 | **Fixed in Phase 6.** "Edit fees" put a balance from before into the learner's own fees, so that it counted twice. Saving without any change was enough: 12,500 became 16,700. **Learners who were saved like that before the update still have it.** Look at them in Fees for one learner | `Fees.jsx`. Now `OwnFees.jsx` | Seen |
| 69 | **Fixed in Phase 6.** Taking a votehead of the class off for one learner did nothing, and the window did not say so | The same | Seen |
| 70 | **Fixed in Phase 6.** An opening balance typed for one class was lost when another class was saved. Saving one learner changed how the balances of all others in the class count: on top of the fees, or in place of them | `Fees.jsx`. Now `OpeningBalances.jsx` | Seen |
| 71 | **Fixed in Phase 6.** The import of opening balances read "(1,500)" and "1,500 CR" as money owed, although it was paid ahead. It took only the class on the page | `Fees.jsx`. Now `balanceImport.js` | In the code |
| 72 | **Fixed in Phase 6.** Changing a fee category took the old one away before the new one was in. When that was cut off, the learner had none | `Fees.jsx`. Now `saveCategory` | In the code |
| 73 | **Fixed in Phase 6.** When the lines of an invoice did not load, the window said "Loading" for ever | `Fees.jsx`. Now `InvoiceWindow.jsx` | In the code |
| 74 | **Fixed in Phase 6.** Invoices for a whole large school could not be made at once. The database gives a request 8 seconds, and 1,500 learners took about 40, so none were made | `generate_invoices`. Now it stops after 4 seconds, and the page goes on. 1,500 invoices took 28 seconds in all | Seen on a throwaway database |
| 75 | **Fixed in Phase 6.** When Finance settings did not load, the page showed the usual settings as if they were the school's. The next Save put those in place of the real ones | `FinanceSettings.jsx` | In the code |
| 76 | **Fixed in Phase 6.** Copying a fee structure emptied the other class first. When the line dropped then, that class had no fees | `FeeStructure.jsx`. Now `copyOf` and `savePrices` in `feeSheets.js` | In the code |
| 77 | **Fixed in Phase 6.** Deleting a votehead that only some learners had, as an own charge or a balance from before, took those amounts along without a word | `FeeStructure.jsx`. Now `VoteheadWindow.jsx` looks first | In the code |
| 78 | **Fixed in Phase 6.** The total on the printed fee structure and in its Excel file added boarding and day lunch together, although nobody pays both. In the made-up school the paper told a boarder in Form 3 87,600 for the year, and the invoices came to 77,100. It also added voteheads that were no longer charged | `FeeStructure.jsx`. Now a total for day scholars and one for boarders, from `totalsOf` in `feeSheets.js` | Seen |
| 79 | **Fixed in Phase 6.** An order could be billed twice, while its first bill was still a draft. The school would then pay twice | `Suppliers.jsx`. Now the database refuses the second one, and the window of the order names the first | Seen on a throwaway database |
| 80 | **Fixed in Phase 6.** Money paid ahead to a supplier was never used for a later bill. The bill stayed open, and the page did not say that there was money left | `record_supplier_payment` and `post_supplier_bill`. Now a trigger, `supplier_invoices_use_credit` | Seen on a throwaway database |
| 81 | **Fixed in Phase 6.** A line of a bill or an order without an amount, or without an account, was left out without a word when it was saved | `Suppliers.jsx`. Now `readLines` in `purchases.js` says what is missing | In the code |
| 82 | **Fixed in Phase 6.** NSSF was worked out on pay up to 72,000 a month. Since February 2026 the limit is 108,000: at most 6,480 from the employee and 6,480 from the school, not 4,320. Everyone who earns more than 72,000 has had too little taken off. Payrolls that are approved do not change | `payroll_rates`, new row from 2026-02-01 | From the notices of 2026. The accountant has to confirm it |
| 83 | **Fixed in Phase 6.** The list of overdue bills for an earlier day took off what was paid after that day, so it showed less than was owed | `get_ap_aging`. Now `overdueOn` in `useSuppliers.js` | In the code |
| 84 | **Fixed in Phase 6.** The lines of a bill and the open bills of a payment were shown as none when they did not load | `Suppliers.jsx` | In the code |
| 85 | **Fixed in Phase 6.** The P9 card had no SHIF and no Housing Levy, although both are taken off before the tax. The figures on it did not add up | `Payroll.jsx`. Now `printPayroll.js` | Seen |
| 86 | **Fixed in Phase 6.** When only the amount of a line was typed, its price was printed as 0 | `Suppliers.jsx`. Now `purchases.js` | In the code |
| 87 | **Fixed in Phase 6.** Names and notes that someone typed went into the printouts as HTML. Pressing Save again after the line dropped could record a bill, a payment, a transfer or pocket money twice | `Suppliers.jsx`, `Payroll.jsx`, `Banking.jsx`, `PocketMoney.jsx`. Now `safe` and `sendOnce` | In the code |
| 88 | **Fixed in Phase 6.** A bank account could not be added or renamed anywhere, although Help told people to. Petty cash and bills could be booked on a bank account, as if moving money were a cost | `Banking.jsx`. Now `save_bank_account` | Seen |
| 89 | **Fixed in Phase 6.** No school could ever close a year or lock its books. The database refused both, with `record "new" has no field "id"` | The trigger function `fee_audit_row` expected a column that `fiscal_locks` does not have | Seen on a throwaway database |
| 90 | **Fixed in Phase 6.** A year that was opened again could not have been closed again | `close_fiscal_year` looked at any earlier closing, also at one that was taken back | Seen on a throwaway database |
| 91 | **Fixed in Phase 6.** The income and expenditure of a closed year would have come out empty, because the closing entry counted in it | `get_gl_trial_balance`. Now `withoutClosings` in `books.js`, also for the overview and "What the money was spent on" | In the code |
| 92 | **Fixed in Phase 6.** A year that was not over, or still to come, could have been closed, and the books locked up to a day in the future. Then nothing could be recorded until that day | `close_fiscal_year`, `set_fiscal_lock` | In the code |
| 93 | **Fixed in Phase 6.** Nowhere was there a list of what was put in the books by hand. Pressing Post again after the line dropped could record an entry twice | `FinalAccounts.jsx`. Now `ByHand.jsx` and `EntryWindow.jsx` | In the code |
| 94 | **Fixed in Phase 6.** An auditor, who may not open Payroll, could read everyone's salary in the audit log | The access rule `fee_audit_logs_read` | Seen on a throwaway database |
| 95 | **Fixed in Phase 6.** The arrears reports did not take off a credit from before the year, so they showed more than the learner owes | `perStudent` in `FinanceReports.jsx` | Seen |
| 96 | **Fixed in Phase 6.** Daily Collections left out what was paid that day for another year, so it did not agree with the cash in the drawer | `FinanceReports.jsx` looked at the payments of the chosen year only. Now `paidBetween` | In the code |
| 97 | **Fixed in Phase 6.** The list of discounts said "All" for the term of every discount and waiver | `FinanceReports.jsx` | Seen |
| 98 | **Fixed in Phase 6.** The audit log had only the latest 400 changes, and its search looked only through those | `FeeAuditLog.jsx` | In the code |
| 99 | **Fixed in Phase 6.** What was done to the books themselves was not in the audit log: entries by hand, money moved between accounts, and closings | New trigger `gl_journals_audit` | Seen on a throwaway database |
| 100 | **Fixed in Phase 6.** Anyone could try as many phone and admission numbers at the parent portal as they liked. Now a phone number has 10 wrong tries in 15 minutes and 40 in a day, and an admission number 20 in 15 minutes | `parent-portal/index.ts` only said that there should be a limit | Seen on a throwaway database |
| 101 | **Fixed in Phase 6.** When the marks or the fees did not load, parents read "No results have been published yet" or "No fee record" | `parent-portal/index.ts` | In the code |
| 102 | **Fixed in Phase 6.** When another year did not load, its number stood above the fees of the year before | `ParentPortal.jsx` | In the code |
| 103 | **Fixed in Phase 6.** The portal opened at the year of the calendar, not at the one in Finance settings, and showed only the balance of the whole year, not what was due by now | `parent-portal/index.ts` | In the code |
| 104 | **Fixed in Phase 6.** A parent could not sign in when the school had typed two phone numbers in one box, or typed the admission number in small letters | `parent-portal/index.ts` | Seen with the new function |
| 105 | **Fixed in Phase 6.** The receipt in the portal said "Received from" with the name of whoever was looking at it, not of who had paid. Dates could be read as another day (03/08/2026), and names went in as HTML | `ParentFees.jsx`. Now `printParent.js` | Seen |
