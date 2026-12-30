# Modules: the page after signing in, and who can open what

**Status:** live since 30 December 2026: both database updates and the app (`main` at `ff6d96b`). The steps below are how it was done, and how to go back.
**Audience:** whoever releases this, or adds the next module.

## What it does

- **All modules** (`src/shell/Landing.jsx`) is the page after signing in: a card for each module that the person can open. Settings and the setup progress are for administrators only.
- **Someone with one module goes straight into it,** and has no "All modules" button.
- **Inside a module** the menu, search and help have that module and nothing of the others. "Needs you today" and its figures stand on the Overview of each module.
- **People holds the whole record.** Academics and Finance have a page of a learner of their own (`/academics/learners/…`, `/finance/learners/…`) with only their own information. The Library has Borrowers: name, admission number, class and books.
- **Users and access** (Settings) shows the modules of each person. Their roles say what they start with. An administrator can choose any module for one person, more or less than their roles give.

On the screen the word is "module". In the code and the database it is still `department`.

## Who decides

The database does. `my_abilities()` works out what someone may do, and every access rule and function asks it. In this order:

1. The school's own sign-in and anyone with the role Administrator: everything, always. What was chosen for them before does not count, so nobody can lock an administrator out.
2. A module that the school switched off: nobody.
3. What was chosen for this person (`staff_levels`).
4. What the school chose for their role (`role_levels` with a school), or else what is usual for it.

`src/modules/index.js` uses the answer to build the menus. It protects nothing by itself.

**Other modules read names from two views,** never from `students` or `staff`: `learner_cards` and `staff_cards`. Each column that is not for everyone is empty for who may not see it: gender and KCPE marks are for Academics, the guardian and the fee category for Finance. A new module that needs a name gets it from its own database function, as the Library and Sports do, or from these views.

## The release

The order matters. Each step works with what is live at that moment.

1. Make a copy of the live database, and try both updates on it first. The live database differs from the files in `supabase/migrations`.
2. Run `20270108100000_modules_per_person.sql`. It only adds. The version that is live goes on working, and nobody can see more or less than before.
3. Release the app. Without step 2 it does not work.
4. If `send-report-card` is in use, deploy it again: it now reads `learner_cards` and asks for the module Academics.
5. Check with four people: an administrator, a librarian, someone in Finance, and a teacher.
6. Give people who still have the old version open some time to load the new one, then run `20270109100000_registers_closed.sql`. **From then on the old version no longer works** for anyone without People: it reads `students` and `staff` itself.
7. Run the outside checks of access again.

**Until step 6 the gaps were open:** Finance could read the whole learner record through the server, and everyone with a role could read the staff list.

**To go back:** run `supabase/undo/20270109100000_registers_closed.sql` first, then release the earlier app, then `supabase/undo/20270108100000_modules_per_person.sql`. The last one deletes what was chosen for single people.

## What changes for the people of a school

- Teachers name a learner for Sports in Academics, under "Name for Sports".
- An exams officer has People and Academics, so they start at All modules.
- Addresses of pages stay as they were. A bookmark of a page that someone may not open says so.

## Left as it is

- The Library shows the phone number of a guardian where it did before: when it is chasing late or lost books. Borrowers does not have it.
- The photos of learners follow the same rule from `20270110100000` and `20270111100000` on: whoever may see a learner may open their photo, and a coach those of their squads. See "Photos of learners" in [app-redesign-plan.md](app-redesign-plan.md).
