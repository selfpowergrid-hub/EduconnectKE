# Plan: the Library (Phase 7, first module)

**Status:** all six steps are built (27 December 2026): see "Step 1: what is done" and the five below it. Nothing is pushed, and the six migrations have not run on the live database.
**For:** the owner, who decides, and whoever builds it.
**Belongs to:** [app-redesign-plan.md](app-redesign-plan.md). Its rules for every phase, and "How a module plugs in", hold here too.
**Made from:** the school's own textbook report for 2021 to 2026, an Excel file with one sheet for each year. It is a real school's record, so this plan has its figures but not its name.

## In short

- The Library knows **which learner has which book**. Every report is counted from that, so a report never has to be typed and always adds up.
- Two kinds of work, on two pages: **class textbooks**, given to a whole class in one go, and **library books**, lent one at a time with a day to bring them back.
- The yearly textbook report comes out in the layout the school uses now, on screen, on paper and in Excel. The years 2021 to 2026 can be brought in, so the report starts with six years of history.
- A lost book is on the learner's name until it is found, replaced, charged or excused. The bursar gets it on a list to charge.
- Built in six steps. The textbook report is ready after step 3.

**Three answers are still open.** Steps 1 to 3 went on with the recommended ones. They are under "Questions", with what changes if an answer is different.

## What the school's report shows

Each sheet has a block for every class and stream: the class roll, 12 subjects, a total and a remark. The columns are students, received from the Ministry (MoE), issued, returned, lost, and a check: issued − returned − lost. Below them is a summary by class with the share of issued books that came back.

| Year | Classes | Learners | Issued | Returned | Lost | Came back | Received, as written | Received, each form once |
|---|---|---|---|---|---|---|---|---|
| 2021 | 11 | 521 | 5,315 | 4,843 | 472 | 91.1% | 20,220 | 7,241 |
| 2022 | 12 | 535 | 5,009 | 4,883 | 127 | 97.5% | 21,510 | 7,170 |
| 2023 | 13 | 696 | 7,227 | 6,552 | 675 | 90.7% | 22,269 | 7,012 |
| 2024 | 15 | 832 | 9,323 | 8,382 | 946 | 89.9% | 31,238 | 8,388 |
| 2025 (no Form 1) | 14 | 826 | 8,084 | 7,280 | 784 | 90.1% | 30,213 | 6,342 |
| 2026 (Forms 3 and 4) | 9 | 528 | 4,134 | 3,837 | 296 | 92.8% | 13,761 | 3,058 |

What the module has to do about it:

| In the report | In the app |
|---|---|
| "Received" is the same number in every stream of a form, and the total adds them all. The last column above counts each form once, with the highest number where streams differ | The books of a form are shown in each stream but counted once in the total |
| Also counted once, more books were given out than the form had, in 13 to 32 subject lines every year (a year has 24 to 48 when each form is counted once). In Form 1 of 2021, 142 learners were given Business Studies from 87 books | Not possible in the app: it gives out only what is there. When there are too few, learners can **share** a book, and the report says so. What it means in the old report is question 1 |
| Some lines do not add up: 11 returned of 10 issued, or 59 issued, 56 returned and 9 lost | Not possible: a book is returned or lost only once, by the learner who has it |
| Where returned or lost was not filled in, the check only shows a gap | "Not yet returned" is a column of its own, with the names behind it |
| Between 127 and 946 books were lost in a year, and nothing says by whom or what was done | Every lost book has a name and an outcome |
| In Forms 3 and 4, each optional subject has the number of learners who take it | The app does not know this yet. It gets a list of who takes what (see "What the app does not know yet") |
| The number of books of a form changes from year to year, without a reason | Every change of stock has a date, a kind and a person: received, lost, worn out, found, corrected after a count |

## The reports

All of them on screen, on paper and in Excel. Those of a class can also be made for a whole form or the whole school.

**The yearly textbook report**

1. **Textbook report by class.** Same order and columns as now: Class, Subject, No. of students, Textbooks received, Issued, Returned, Lost, Remarks. The check becomes **Not yet returned**. First the class roll, then the subjects in the school's order, then the total and the remarks, which can be typed on the page. When all books came from the Ministry the heading says so. Otherwise a line below says how many came from elsewhere.
2. **Summary by class.** Roll, received, issued, returned, lost, not yet returned and the share that came back. In the total, each form's books count once.
3. **Year by year.** The totals of every year next to each other, for the school, a form or a subject. Example from the report: the subject with the largest share lost was English in 2021, Biology in 2023 and 2024, and Business Studies in 2025 and 2026.

**For the Ministry, the board and the auditor**

4. **Books and learners.** For each form and subject: the learners who take it, the books, and how many are missing or too many. In April 2026 KICD asked principals for just this for Grade 10: learners by subject, and textbooks received per subject ([report](https://allafrica.com/stories/202604070392.html)). In November a committee of Parliament said that principals must account for the books delivered, and that surplus books go to the sub-county director ([report](https://www.standardmedia.co.ke/education/article/2001563050/pic-flags-faulty-school-data-now-affecting-textbook-capitation-allocations)).
5. **Books received.** By date and source (Ministry, bought, given), with the delivery note number.
6. **Stock of each title.** In stock at the start, received, lost, worn out, corrected, in stock now: how many on the shelf and how many given out.
7. **Stock count.** A sheet to count with, and afterwards the differences and who confirmed them.

**For daily work**

8. **Not returned.** By class and learner, with the guardian's phone number. For library books: how many days late.
9. **Lost books.** By learner, class or subject, with the outcome: open, replaced, charged or excused.
10. **Clearance.** For one learner, a slip that says "has no books of the school", or which ones are missing. For a class that leaves, a list of who is clear and who is not.
11. **Class issue list.** The learners of a class with the number of each book and room for a signature. Also empty, for use when the power is off.
12. **Library books.** Out now, late, most borrowed, and how much each class reads.
13. **Books with staff,** such as teachers' guides.

## How it works

### Titles and copies

- A **title** is a book: name, kind (textbook, set book, teacher's guide, library book, reference book), subject, classes, author, publisher, ISBN, price and shelf.
- **Every copy is a record of its own, with its own number** (accession number). The app gives the numbers, or the school types the ones that are in the books. The plan first had copies that were only counted. This is better: stock is a count of real books and cannot be typed wrong, and a book that turns up can be traced to the learner who had it.
- A school does not have to write the numbers in at once. The app knows of each copy whether its number is in it yet, and shows how many are still to do.
- For numbers, a barcode scanner that plugs in works from the start, because it types like a keyboard. Scanning with the camera of a phone would need a new library. It is not in this plan.

### Giving textbooks to a class

1. Choose the class, stream and subject. The title is filled in, and the page says "47 learners, 52 books on the shelf".
2. Everyone who takes the subject is ticked. Take off the tick of who is absent. Type numbers if the books have them: after the first one, the app fills in the next ones, and they can be changed.
3. Press "Give 47 books".

Several subjects can be given at once. A learner who already has the book is not ticked, so doing it twice does no harm. When there are too few books, the page asks who shares with whom. One learner answers for the book, and the other is noted beside them.

### Taking them back

Choose the class. The page shows the learners as rows and their books as boxes to tick, or type or scan a number. Each book is **returned**, **lost** or **worn out**. What is not ticked stays with the learner. Returned and then found to be a mistake: it can be undone, and both stay in the history.

### Library books

One box for everything. A name says who gets books. The number in a book says whether it goes out or comes back, because the app knows whether someone has it. The day to return it comes from the settings (usually 14 days), and can be changed for each book. Late books stand below, the latest ones first. There are no fines for late books in this plan (question 6).

A textbook or set book has no day: a learner keeps it for the year. Staff keep a book until they bring it, unless a day is chosen, and can have several copies of one title. The textbook report counts only what learners have.

### A lost book

1. The librarian marks it lost. It leaves the stock and appears under Lost books, with the price of the title.
2. The outcome is chosen later: **replaced** (a new copy goes into stock), **charged**, **excused** with a reason, or **found**.
3. Charging is money, so only someone who may work in Finance can do it. They see "3 lost books to charge" on Home. One press adds the amount to the learner's invoice of this term, as a line of its own. *Built as a page of its own, Finance, Lost books: many can be charged in one go.* From then on it counts in what the learner owes, also for the parent. Without an invoice for the term, the page says so and the book stays on the list.
4. A charged book that is found stays charged until the bursar takes it back. They get a note for that.

### The year

- A book belongs to the year and class **in which it was given out**. A learner who moves to another stream or class does not change last year's report.
- At the end of a year the librarian presses **Close** with the year. The report is then kept as it is, with the class rolls of that day. This is needed because the app knows only today's class of a learner. When it is done late, the rolls come from who had a book or marks in that year, and can be corrected. Books that are still out stay on the learner's name, and the new year shows them as "from last year".
- Closed years and years brought in from Excel are kept in the same way, so "Year by year" has them all. Figures from Excel stay as they were written. Lines that do not add up are marked, not corrected.

## Pages

One item in the department bar, purple, as in the preview. Every page works on a phone, because books are given out in classrooms.

| Menu | Page | What it is for |
|---|---|---|
| | Overview (done) | Books, on the shelf, with learners, late, lost this year. What needs someone now. |
| Textbooks | Give to a class (done) | Every title of a class: how many take it, have it and still need it, and how many are on the shelf |
| | Take back (done) | The books of a class, to tick or scan. Also one learner with all their books |
| | Who takes what (done) | The learners of each optional subject |
| Library books | Lend and return (done) | Lend to a learner or to staff, take back, more time. What is late, and what happened today, with Undo |
| Books | Titles (done) | Every title with its stock, history and who has it. Add, change, or bring in from Excel |
| | Books received (done) | A delivery with several titles |
| | Stock count (done) | Count the shelves with a scanner or by typing, several people at once. The stock changes when the count is finished |
| Follow up | Not returned (done) | Who still has books, by class or for the whole school. Notes to parents |
| | Lost books (done) | What is done about each one: found, replaced, paid for, or nobody pays |
| | Clearance (done) | Who has returned everything, with a slip to sign |
| Reports | Textbook report (done) | Reports 1 and 2 for any year, with remarks. Close a year, bring in earlier ones |
| | Library reports (done) | The others on one page, as in Finance: 3, 4, 5, 6, 9, 11, 12, 13, and three that were not in the plan. *Report 7 is on the page of each stock count, 8 and 10 on their own pages* |
| Set up | Library settings (done) | How copies are numbered, days for a loan, most books for one learner, days for staff, and the order of the subjects |

It also adds to pages that exist:

- **Home:** late books and books to charge. For someone who works only in the Library: given out and returned today. *Done.*
- **Finance:** a page Lost books, in a school that has both departments. *Done in step 4.*
- **A learner's page:** a tile and a panel "Library": what they have, what they lost, and whether they are clear. *Done. The slip is one press further, in the window of the learner in the Library.*
- **Search:** titles, authors and copy numbers. *Done.*
- **Help and the setup guide:** titles, first stock, who takes what. *Done.*

## Who may do what

| Level | May |
|---|---|
| No access | |
| View | See titles, who has which book, and the reports |
| Work in it | Also add titles, receive, write in numbers, give out, take back, mark a learner's book as lost or worn out, say that it was found or replaced, ask Finance to charge it, lend library books, give more time, and count the stock |
| Full control | Also take books out of the stock, take back a delivery that was typed wrong, close a year or open it again, bring in earlier years, settings, say that nobody pays for a lost book, lend a learner more books than the settings allow, and finish a stock count or open it again |

- **New role: Librarian,** usually with full control of the Library and no access to other departments. *Decided in step 2:* the Library does not open the register of learners. It gets only the name, admission number, class and stream. The guardian's name and phone number are there for who works in it, only for learners who still have a book or lost one *(step 4)*. Of staff it gets only the name and the role *(step 5)*.
- Bursar and accountant see only the lost books that are to be charged. Auditor: View. Secretary, exams officer and teacher: no access. A school can change all of this in Roles and access.
- Every stock change, loss, excuse and closing is in the audit log.

## What the app does not know yet

| Missing | What the plan does |
|---|---|
| Which learner takes which optional subject. Only marks show it, afterwards | *Done:* a new list, "Who takes what", for each year. The app proposes it from the marks and from last year, and the librarian corrects it. Later it can also shorten mark entry |
| That a learner has left the school | Clearance works by class and by learner without it. A "left" status belongs in People. Recommended as a task of its own |
| Moving whole classes up at the end of a year | Books keep the class they were given to, so nothing breaks. Moving up is still work by hand. Also recommended as a task of its own |
| Forms 1 and 2 | They no longer exist in the class list. Past years keep them as text in the report |

## Under the hood

For the builder. One migration, `<date>_library.sql`, for all tables, rules and functions of step 1. Later steps may add one each. They run in order at the release, after the eight that wait. Step 1 is `20261226150000_library.sql`, step 2 `20261227100000_library_loans.sql`, step 3 `20261228100000_library_years.sql`, step 4 `20261229100000_library_follow_up.sql`, step 5 `20261230100000_library_lending.sql`, step 6 `20261231100000_library_count.sql`. **Step 5 also changed the files of steps 2, 3 and 4, and step 6 those of steps 1 and 2,** because none of them had run on the live database. A database where they did run gets the new version when all six run again, in order. Whoever runs the first one again runs the second one again after it: it replaces five of its functions. The others need not be run again.

**Tables,** all with `school_id`, a random `uuid` as `id`, and access rules:

| Table | Holds |
|---|---|
| `library_titles` (done) | name, kind, `subject`, `level_ids`, author, publisher, edition, year, ISBN, call number, shelf, price, in use or not |
| `library_receipts`, `library_receipt_lines` (done) | a delivery: number, day, source, from whom, delivery note; and its titles, how many, price, first and last number |
| `library_copies` (done) | every copy: number (once in a school), which delivery it came with, how it is, where it is, whether the number is written in it |
| `library_moves` (done) | every time a copy came in or went out for good: day, kind, plus or minus, reason, who. The stock of any day is the sum of these |
| `library_loans` (done) | title, copy, learner, **their name, number, class and stream at that time**, given, the day it is due, how often they got more time, ended, how it ended, who. Or, in place of the learner, someone of the staff |
| `library_sharers` (done) | who else uses the book of a loan, from when until when |
| `library_losses` (done) | what was decided about a lost or spoilt book: outcome, day, amount, reason, the delivery of the new copy, the invoice and its line. Without a row nobody has decided yet |
| `library_counts`, `library_count_lines`, `library_count_copies` (done) | a stock count: name, who began it and when, who finished it and when; its titles, with the amount typed, a remark and what the count found; and every book seen by its number |
| `library_years`, `library_year_lines` (done) | a year that is kept: closed here or brought in, when and by whom; and its figures, one row for each class and each of its subjects |
| `library_remarks` (done) | what someone wrote beside a subject, below a class or below a year |
| `library_settings` (done) | one row for each school: letters before the number, next number, order of the subjects, days for a loan, most books for one learner, days for staff |
| `learner_subjects` (done) | learner, subject, year, takes it or not. Without the prefix, because Academics will use it too |

The subject of a title is text, not a link. The table `subjects` has a row for each class, so a book for Forms 3 and 4 would need two, and a book for Form 1 has none. The text is the same as `subjects.name`, and the page offers only those. Step 2 joins on it.

**Rules that the database keeps,** not only the page:

- The tables cannot be changed directly. Everything goes through functions that check the ability, as in Finance.
- Stock is the sum of the moves and never below zero. Giving out locks the title first, so two people cannot give the last book twice.
- A learner has a title once at a time. Every library book that a learner has, has a day to come back, also when it was given on another page. A copy is with one person at a time. A loan ends once.
- `issued = returned + lost + worn out + not yet returned`, always. In the yearly report worn-out books count as returned, and the remark says how many.
- Every request carries an id made in the browser. When the answer gets lost and someone presses again, nothing is done twice.
- A title, copy or learner with history cannot be deleted without a warning. Titles are archived.
- The reports are counted by functions that send one answer. A school of 1,500 learners with 12 books each has 18,000 loans a year, too many to send to a phone.

**Access:** abilities `library.see`, `library.edit` and `library.setup`. `students_read` stays as it is: the functions of the Library give the few details of a learner that it needs. `library_losses` can also be read with `finance.see`. Rows for `access_levels` and `role_levels`, names in `src/modules/roles.js`, and in `PARTS` in `SchoolForm.jsx` the Library becomes a real choice. A school that exists switches it on in Settings, Departments. Until then nobody sees it. Schools that ticked Library when they registered have it at once: the form promised them that.

**Excel:** files are written with the library that is there, `xlsx`. It writes no colours or borders. Columns, order, headings and widths will be the same as in the school's file, but it will look plainer. The printed report has the full look. The import reads the layout of the school's file, which is also the layout the app writes.

## Steps

Each step is one commit on the branch, after the owner has seen it. Nothing is pushed.

| Step | What | Can be used for |
|---|---|---|
| 1. Books (done) | Migration, department, Librarian role. Titles, books received, stock of each title. Titles and first stock from Excel | Reports 5 and 6 |
| 2. Class textbooks (done) | Who takes what. Give to a class, take back, lost, share. Class issue list | A new school year |
| 3. The textbook report (done) | Reports 1 to 4, remarks, closing a year, bringing in 2021 to 2026 | The report of the school |
| 4. Follow up (done) | Not returned, lost books with charging, clearance. Learner's page, Home, search | End of term, leavers |
| 5. Library books (done) | Lend and return, staff, late books, reports 12 and 13 | A library with a desk |
| 6. Stock count and finish (done) | Counting, overview, help, setup guide, a check of everything together | Report 7. Knowing what is really on the shelves |

**How each step is checked**

- On a throwaway database: who may do what for every role, and every rule above, also when two people press at once and when an answer gets lost.
- **Step 3 against the school's own file:** on this computer only, bring in the six years. The summaries must show the same issued, returned and lost as the Excel file. The file and its figures by class do not go into the project. A made-up file in the same layout is used for the saved checks.
- A second calculation in the test, apart from the app's, for a made-up school with 1,500 learners. The reports must agree with it.
- Export and import again: the same figures.
- The new prints join the print check. Those that exist stay the same: 68 before step 1, 77 after it, 79 after step 2, 84 after step 3, 93 after step 4, 100 after step 5, 104 after step 6. In step 4 some learners of the made-up school lost a book, so the figures of eleven Library papers changed with it.
- Every page at 360 wide. Build passes, lint no worse.
- After the release: the access checks on the live database.

**Not in this plan:** fines, reserving a book, camera scanning, printing barcode labels, digital books, books in the parent portal, and orders to suppliers from the Library. That last one fits better with Stores.

## Step 1: what is done

**For the school**

- **The Library is a department** with the role Librarian. It is off until someone switches it on.
- **Titles:** one by one, or from Excel. The import reads the school's own lists too: it finds the columns by their headings, knows short names such as CRE, leaves out rows with totals, and shows what it understood before anything is saved. Doing it twice adds nothing twice.
- **Books received:** a delivery with several titles, from the Ministry, bought or donated. Also for counting what is there already ("They were here before"), which does not count as received this year. A paper to sign comes out of it.
- **One title:** every copy with its number, where it came from, how it is and where it is, and everything that came in or left. A box for a number, where a barcode scanner works too.
- **Books leave** as worn out, lost or given away, each with a reason, and can be put back. A delivery that was typed wrong can be taken back.
- **Reports:** stock of each title (6), books received (5), and three that were not in the plan: textbooks by class and subject with where they came from, books that left with what they are worth, and the **accession register**, which has a line for every single book. All on screen, on paper with the school's letterhead and room to sign, and in Excel.
- Titles and numbers are in search. The audit log has the Library, with titles, deliveries and settings.

**For the builder**

- Pages in `src/pages/library`, windows and reports in `src/components/library`, words and rules in `src/lib/library.js`, the import in `src/lib/bookImport.js`, the papers in `src/lib/printLibrary.js`. `printList` there is meant for the reports of the next steps too.
- `src/lib/listFile.js` is new and reads any Excel or CSV list. The import of learners uses it as well.
- `library_copies.state` already has "out", so step 2 does not have to change the tables of step 1.
- Books that are "missing" after a stock count have a column of their own in the stock report since step 6.

**How it was checked**

- The migration on a throwaway database: 600 checks. Every role, two people at once, lost answers, running it twice, 3,000 books in one go. Also the way back (`supabase/undo`) and forward again: the books survive it.
- Every page and window by clicking through it on that database: 207 checks. As librarian, auditor, administrator and teacher, with a dead line, and at 360 wide.
- The import with 54 checks, the print check in its three modes, and the older suites for menus, sign-ins, roles, learners, fees and reports.

**Not checked:** the live database, a real scanner, a real printer.

## Step 2: what is done

**For the school**

- **Who takes what:** for each class and year, who takes a subject that not everyone takes. The app reads it from the marks and from last year. One press confirms it, and every subject can be corrected.
- **Give to a class:** all titles of the class on one page, with how many learners take each one, have it and still need it. Tick the titles, and every learner gets a number from the shelf. Type or scan another number and the ones below follow. Whoever has the book gets no second one. Too few books: the rest can share, each with a learner you can choose. Right after, the list to sign can be printed, or all of it undone.
- **Take back:** the books of a class, by learner. Press them, scan them, or tick all. Returned, lost or worn out. A scanned book of another class is found too. It can be undone.
- **One learner:** the books they have, share and had before, on one window. Give one book, take one back, or say that it was never given. Search finds learners by name or admission number.
- **Books of a class, to sign** (report 11): with the numbers, or empty for a day without power.
- The page of a title says who has each copy and who had it before. The stock report has "With learners". Overview has the books of each class and warns about books from earlier years.
- A learner who still has a book cannot be taken off the register. The message says what to do first.

**For the builder**

- The database says what there is, in one answer for a class (`get_library_class`). Who gets which book is worked out in `src/lib/textbooks.js` before anything is saved, and the database checks all of it again.
- A loan keeps the name, class and stream of that day, so the reports of step 3 do not change when a learner moves or leaves.
- Lost and worn out are moves of the stock with the same `batch_id` as the end of the loan. Undoing removes the move, so the book can be given on an earlier day too. The audit log keeps that it happened.
- Giving a book of an optional subject also notes that the learner takes it. When the giving is undone, that goes too, unless someone confirmed it.
- An error with the hint `changed` means that someone else was faster. The page then loads the class again and says what happened.

**How it was checked**

- The migration on a throwaway database: 361 checks. Every role and visitors, two people at once, the same sent twice, running it again, and the way back and forward. The 600 of step 1 still pass.
- Speed with 1,500 learners, 15,000 books and 33,000 loans over three years: every question under 0.2 seconds in the database.
- Every page and window by clicking through it on that database: 225 checks. With a dead line, a lost answer, someone else taking the same book, and at 360 wide. Step 1 again, and the older suites for learners, analysis, the audit log, search and help.
- The print check in its three modes. Two papers changed on purpose: the stock report and the books of a title. Two are new.

**Not checked:** the live database, a real scanner, a real printer.

## Step 3: what is done

**For the school**

- **Textbook report** (reports 1 and 2) is a page of its own. Choose the year, and it is there: every class with its roll, books received, given out, returned, lost and not back, then each subject. On paper and in Excel it has the layout of the school's own report, with "Not yet returned" in place of the check, the summary by class, the notes, and room to sign.
- **Remarks:** press a subject, a class or the year and write. The app adds what it knows itself, such as how many learners shared a book or how many of the returned books are worn out.
- **Closing a year** keeps the report as it is. The learners of each class can be corrected at that moment. After that no textbook can be given on a day in that year. Books that are still out can come back at any time, and the next report shows them apart, as books from earlier years. A year can be opened again. Home and Overview remind of a year that is over and not closed.
- **Bringing in earlier years** from the Excel file: the app shows the totals of each sheet that it read, and what does not add up, before anything is saved. The figures are kept as they were written. A year can be brought in again in place of the earlier one, or taken out.
- **Textbooks, year by year** (report 3): for the school, a form or a subject, with a chart of what was lost, and which subject lost most in each year. One press makes an Excel file with every yearly report.
- **Books and learners** (report 4): for each subject the learners, the books, and how many are missing or too many. Also which subjects have no textbook, and of which learners nobody has said what they take.
- The order of the subjects is in Library settings.

**For the builder**

- An open year is counted each time (`library_count_year`), a kept year is read (`library_year_lines`). Both give the same rows, so the pages do not know the difference. `src/lib/textbookReport.js` puts them in order, adds them up and writes the remarks, for the screen, the paper and Excel.
- `src/lib/yearImport.js` reads the layout that `reportRows` writes. What the app exports can be brought in again.
- Who takes an optional subject is what was said, or else their marks (`library_takers`), the same as on the page Give to a class.
- A book for two forms counts in the report of both, and once in the total (`once`). Reports from Excel have no such column. There the highest number of a form's streams counts.
- A trigger on `library_loans` keeps a closed year as it was. Closing waits for whoever is giving books at that moment, and they wait for it.
- `.sh-main` in the shell is now `position: relative`. Without it, a hidden word for screen readers far down a page could shift the whole app.

**How it was checked**

- **Against the school's own file,** on this computer only: brought in through the window into a throwaway database. All six years have exactly the classes, learners, issued, returned, lost and received (each form once) of the table above.
- The migration on a throwaway database: 345 checks. Every role, two people at once, lost answers, running it again, and the way back and forward. The 600 of step 1 and the 361 of step 2 still pass.
- A second calculation, apart from the app's, for made-up schools of 300 and 1,500 learners with 29,000 loans and 58,000 marks: 1,081 figures each time, all the same. A report takes about half a second there.
- Adding up, remarks, the import and there and back again: 80 checks.
- Every page and window by clicking through it on that database, and the audit log: 133 checks. With a dead line, a lost answer, someone else closing the year first, and at 360 wide. Steps 1 and 2 again, and the older suites for Fee reports, invoices, suppliers, payroll, the audit log and help.
- The print check in its three modes. Five papers are new, the other 79 are the same.

**Not checked:** the live database, a real printer.

## Step 4: what is done

**For the school**

- **Not returned** (report 8): how many books each class still has, then who has which, with the guardian's phone number. Books from an earlier year can be shown alone. **Notes to parents** prints a note for each learner, a few on a page to cut apart: which books, their numbers, by which day, what a new copy costs, and room to sign.
- **Lost books** (report 9): every lost book waits here until someone decides. *It was found:* it goes back on the shelf. *They brought a new copy:* it comes into the stock with a number of its own, and Books received shows it. *The family pays:* it goes to Finance. *Nobody pays:* with the reason, and only with full control. Many can be sent to Finance in one go. A decision can be undone.
- **Finance, Lost books:** what the Library asks for, with the amount to correct. One press puts each on the invoice of the term. Finance can also send a book back with a reason, or say that it was paid in another way. When a charged book is found, the page says so, and "Take it off" removes the charge again.
- A school that does not use Finance here writes down in the Library what was paid.
- **Clearance** (report 10): who is clear and who is not, class by class, as a list and as slips to sign. A learner is clear when no book is out and every lost one is settled. A book that is on the invoice does not count against them: it is a matter of the fees from then on. The app holds nothing back from anyone.
- Books that came back so spoilt that nobody can use them can be charged or replaced too.
- **Home, Overview and a learner's page** say what is waiting, and Take back leads to the lost books after one was marked.
- **Lost books and what became of them** is a new report for a year, by class, subject or title.

**For the builder**

- How a lost book stands is worked out in one place, `library_loss_state()`, and named in one place, `LOSSES` in `src/lib/followUp.js`.
- A charge is a line of its own on the invoice (`is_custom`), booked by the same functions as every other charge. Taking it off reverses the entry with the day of today. Triggers keep both sides together: cancel the invoice and the book waits to be charged again; take the new copy out of the stock and the book is undecided again.
- A page or a part of Home can ask for a second department: `with: 'library'` (`src/modules/index.js`).
- `Listing` takes `first`, boxes in front of its own, and `instead`, what stands there while the list is loading.

**How it was checked**

- The migration on a throwaway database: 433 checks. Every role and visitors, every decision and its undoing, charges in the invoice and in the books, two people at once, the same sent twice, a school without Finance, a closed year, running it again. The 600, 361 and 345 of the earlier steps still pass.
- A made-up school of 1,500 learners with 29,000 loans and 2,700 lost books: every page gets its answer in one and a half seconds or less, and the figures agree with a second calculation.
- Every page and window by clicking through it on that database, also at 360 wide and for each role, with the audit log and the search: 161 checks. Steps 1 to 3 again, and the older suites that use the same parts.
- The print check in its three modes. Nine papers are new.

**Not checked:** the live database, a real printer.

## Step 5: what is done

**For the school**

- **Lend and return,** a page of its own, and the third button at the bottom on a phone. Type a name, scan the books, press Lend. A book that comes back needs no name: scan it. Both can be done in one go, as when a learner brings one book and takes the next. A scanner works like typing.
- The page says at once when something is not right: the book is lost, the learner has this title already, their other books are late, or they would have more books than the school allows.
- **Late books** stand on the same page, with how many days and whom to call. "Notes to parents" leads to Not returned, which can now show late library books alone. The notes say on which day each book was due.
- **More time** for a book gives it a new day. The window says how often they had more time before.
- **Undo** takes back everything that was saved in one go, or one book from the list of today.
- **Staff:** teachers' guides, and any other book. They have a window with their books, as a learner has. A book that a teacher lost can be found, replaced or let go. It cannot be charged to fees.
- **Library settings:** for how many days a book is lent, how many library books a learner may have at once, and for how many days staff have a book. Until someone changes it: 14 days, no limit, and staff keep a book until they bring it.
- **Three new reports:** Library books, lent and late · What is read (by title, also those that nobody borrowed; by class; by learner) · Books with staff, with room to sign.
- **Take back** shows library books too, with their day. "Tick all" leaves them out, because a class brings its textbooks together but not its novels.
- Overview, Home, a learner's page, the search, the page of a title and the change log know about days and staff. "With learners" is now "Given out", because staff have books too.

**For the builder**

- A loan with a day, or of staff, is a loan of the desk. The rules for days and words are in one place, `src/lib/lending.js`. The database gives a day to every library book of a learner by itself, `library_loan_due()`.
- More books than allowed is refused with the hint `limit`. The page then asks whoever has full control, and sends it again with `p_is_over`.
- `get_library_desk`, `get_library_lent` and `library_desk_rows` give lines of one shape. `ReaderWindow` takes `isStaff`.
- Someone of the staff who still has a book cannot be taken off the list of staff, as with learners.

**How it was checked**

- The migration on a throwaway database: 291 checks. Every role and visitors, the limit, two people at once, the same sent twice, undoing, more time, staff who leave, a closed year, running all five again in any order. The 600, 361, 345 and 433 of the earlier steps still pass.
- A made-up school of 1,500 learners with 50,000 loans: the desk answers in a tenth of a second and a year of reading in a third, and the figures agree with a second calculation.
- Every page and window by clicking through it on that database, also at 360 wide and for each role: 154 checks, with a lost connection and with a book that someone else lent in the meantime. Steps 1 to 4 again, and the older suites for roles, lists, help and a learner's page.
- The print check in its three modes. Seven papers are new, and eight of the Library have a new column or heading.

**Not checked:** the live database, a real scanner, a real printer.

## Step 6: what is done

**For the school**

- **Stock count,** a new page. Choose what to count: everything, or only a kind of book, a class, a subject or a shelf. Several people can count at once, each with their own phone, and it can take days. Giving out and taking back go on in the meantime.
- **Two ways to count,** also mixed. *Scan or type the numbers:* the app then knows which books are missing. *Type how many there are:* quicker, and enough for a whole shelf of the same book. A lost connection does no harm: the numbers wait on the page and go when it is back.
- **It says at once what is odd:** a book that was lost and stands on the shelf, one that is still given out to someone, a book of a title that is not in this count, or a number that nobody knows.
- **Nothing in the stock changes while people count.** The page shows the differences: missing, found again, given out but on the shelf. Whoever has full control looks at them and finishes the count. Then it changes in one go: the missing books leave the stock, the found ones come back, and what was given out but stands on the shelf counts as returned. Titles that nobody counted stay as they are, and a title can be left out to look again.
- **Open again** takes a finished count back, as long as nothing has happened to those books since.
- **Papers** (report 7): a sheet for counting by hand, one with every number to tick, the differences so far to check before finishing, and the report of the finished count with what the missing books are worth and room for three signatures. The last two also go to Excel.
- A book that turns up later can be put back on the page of its title. That page also says when the title was last counted, and what came out.
- **The stock report** has a column Missing. The accession register, the change log, the search and Overview know about counts too.
- **Help** has an article about counting. The setup guide has two new steps: first stock, and who takes what.

**For the builder**

- The tables hold what people saw. What is missing or found is worked out from that each time, in `library_count_rows()`, and only kept when the count is finished.
- The page works its figures out in the same way, in `src/lib/stockCount.js`, so that a scan shows at once. It takes the answer of the server as soon as that comes.
- A book that was received or came back after the counting began is never missing. An amount that someone typed stops counting when more books than that are seen by number.
- A scan that waited for the connection says how old it is. If the book was given out after that, the scan does not make it "on the shelf".
- Finishing sends the figures that the person saw. If someone counted on in the meantime, it is refused with the hint `changed`, and the page shows the new ones.
- `src/lib/stockCount.js`, `library.js` and the other files that `tools/print-check` uses must not load `supabase.js`, not through another file either. The check hangs without a message.

**How it was checked**

- The migration on a throwaway database: 380 checks. Every role and visitors, two people at once, the same sent twice, opening again, a closed year, running all six again, and the way back and forward. The 600, 361, 345, 433 and 291 of the earlier steps still pass.
- **Everything together:** a made-up school goes through a whole year, by chance: books received, given, shared, lent, lost, charged, counted and returned, the year closed, the classes moved up, the next year begun. A second set of books, kept by the test alone, is compared with every report on the way: 11 such years with about 900 comparisons each, no difference. With one rule broken on purpose the test finds more than 100.
- A count of 24,000 books: opens in 0.7 seconds, one scan takes 0.03 and finishing 1.2.
- Every page and window by clicking through it on that database, also at 360 wide and for each role: 191 checks, with a lost connection in the middle of scanning and with someone else counting or finishing at the same time. Steps 1 to 5 again, and the older suites for Home, menus, help, roles, exams, people and fees.
- The print check in its three modes. Four papers are new, and the other 100 are the same.

**Not checked:** the live database, a real scanner, a real printer.

## Questions

**Answered for now with what the plan recommends**

1. **What does "Textbooks received from MoE" mean in the report: the books of the whole form, or of that stream?** The plan takes it as the whole form, because the number is the same in every stream. But then more books were given out than there were, in every year. Did learners share, or did the school have more books than it wrote down? *If nobody knows: count the books once before starting, and begin with that number.* *If it is the books of the stream:* the total of a year has to add the streams, a small change in `together()`.
2. **Do the books have a number written in them?** *Now: the app gives every book a number, or takes the one that is in it. The numbers can be written in later, and best before a book is given out.* News reports say that the law asks for a stamp and a serial number in every copy. That could not be checked at the source, so ask the sub-county office.
3. **Who receives the report, and must the layout stay exactly the same?** *Recommended: the same columns in the same order, with "Not yet returned" in place of the check, and each form's books counted once in the total.* The total for "received" will then be much lower than in earlier reports. Whoever receives it should be told why. A note below the report says it too.

**Later, each with what happens without an answer**

4. A lost book: charge, or bring a new copy? *Both are possible. The librarian chooses for each book.* (Step 4)
5. May class teachers give out and take back the books of their own class? *Not now. A school can give a teacher the Librarian role.*
6. Fines for late library books? *No.* (Step 5)
7. Should parents see in the portal which books their child has? *Later. It needs a change to a server function.*
8. Should learners who are not clear be held back from anything, such as a report card? *No. The app only says who is not clear, and the school decides.* (Step 4)
