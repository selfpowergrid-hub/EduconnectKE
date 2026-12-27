# Saved printouts

These are 104 documents printed by the app. 68 of them are from before the redesign: report cards, marksheets, receipts, statements, vouchers, final accounts and the rest. They are here to prove that a new look on screen does not change what comes out on paper. The 35 that begin with `library-`, and `finance-lost-books`, came with the Library.

Everything in them is made up. The school, learners, staff and money come from `tools/print-check/school.js`.

## Check that nothing changed

```
npm run check:prints
```

This opens the app on the sample school in a hidden browser window, presses every print button and compares each document with the copy here. In between it makes some requests fail, and then nothing may be printed. It takes less than a minute and needs Google Chrome or Microsoft Edge. It never reads `.env`, and it refuses to contact a real database.

It also signs in as a teacher and types marks in Mark entry: over a saved mark, an X, a cleared mark, an impossible 999, and some while the database does not answer. Then it compares every mark in the sample school with what it was. Only the typed ones may have changed.

If a document is different, the new version goes into `tools/print-check/out`. Open it beside the copy here to compare.

One document, `exams-report-card-download.png`, is a picture and must match dot for dot. Another computer, a newer version of Chrome or a missing internet connection (the fonts come from Google) can draw it slightly differently. If it is the only one listed and you did not change report cards, look at it and save it again.

## Check that nothing prints too early

```
npm run check:prints -- --early
```

The same check on a slow connection. Every answer comes up to 1.5 seconds late and in a mixed order, and every button is pressed the moment it works. The documents must still be the same. If one is not, its button did not wait for all its figures. The teacher types before the saved marks are on the screen.

## Check that nothing is left out

```
npm run check:prints -- --cut
```

The real database sends at most 1,000 rows for one request, and does not say when it leaves some out. The sample school is too small to notice. So in this mode it sends at most 50, and it does not have the two functions that send the longest lists in one go. The documents must still be the same. `src/lib/everyRow.js` gets the rest.

Run all three after changing a page that prints, or Mark entry. The last two take about a minute each.

## When a printout is meant to change

1. Run the check and look at every document it lists.
2. If they are all right, run `npm run check:prints -- --save` to replace the copies here.
3. Commit the new copies together with the change that caused them.

## When a page is redesigned

The clicks are in `tools/print-check/printouts.js`. If a button moves or gets a new name, change the click there. The saved document should stay the same.

## Look around the sample school

```
npx vite --config tools/print-check/vite.config.js
```

Open http://localhost:5199/ to come in through the sign-in page. The people are in `tools/print-check/school.js`; type the email or phone number of one of them, and the password `sample`. After a refresh you are still signed in.

To skip the sign-in page, open http://localhost:5199/?as=admin, or `teacher`, `bursar`, `auditor`, `librarian`, `newschool` or `parent`. For another role, or several, add them: `?as=bursar&job=accountant`, or `?as=teacher&job=bursar,teacher`. `&off=finance` switches a department off, and `&on=library` switches the Library on, which only the librarian has otherwise. The address of a page goes before the question mark, as in http://localhost:5199/finance/fees?as=bursar. Anything you save is gone after a refresh.

The app's own server functions `staff-sign-in` and `parent-portal` run in the browser there. Emails are not sent. They are kept in `sampleSchool.log.emails`, which you can read in the browser's console. `sampleSchool.line.cut = true` stands for a dead line.

A teacher gets only the learners and marks that the real access rules give, and finance staff get no marks. The figures of Home, the Academics overview and a learner's page come from database functions, and so do the marks of a class and the fees of a year. The made-up school works them out itself, in `tools/print-check/figures.js`. With `&missing=get_registers` it does as if that function is not in the database yet, and with `&max=50` it sends at most 50 rows for one request.

The comment at the top of `tools/print-check/main.jsx` lists more settings, such as a slow or failing table.

## What this does not check

- Page breaks and margins on a real printer.
- Excel and CSV downloads.
- Figures worked out by the real database, such as the trial balance or a class mean. The sample school works out its own.

A few of these documents show mistakes that were already in the app, such as "School" in place of the school's name. They are listed in `docs/app-redesign-plan.md`.
