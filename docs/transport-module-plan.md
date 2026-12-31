# Plan: Transport (Phase 7, third module)

**Status:** approved on 30 December 2026. All seven steps are built and tested, and the office pages, the parent's page and the database are live since that day. The bus app is not given out yet, and has not been on a real bus.
**For:** the owner, who decides, and whoever builds it.
**Belongs to:** [app-redesign-plan.md](app-redesign-plan.md). Its rules for every phase, and "How a module plugs in", hold here too.
**Made from:** the owner's request, and ShuleRide, the bus app the owner had built before (read on 30 December 2026: its code, its database and its 108 written decisions). Built before Stores, at the owner's word.

## In short

A school must know how every day scholar comes and goes, and where each child on its buses is.

- **Ways to school.** Each day scholar has a way of coming and a way of going home: school bus, walking, a parent's car, matatu, boda boda, bicycle. The list shows who has none written down.
- **The bus app.** The bus assistant taps the photo of each child who gets on and off. The phone shares where the bus is. It works without signal.
- **The office.** Every bus on one map, with who is on it. A warning when something is wrong.
- **Parents** see their own child's bus, and are told when the child got on and off.
- **Money and vehicles.** The fare goes on the fee invoice. Fuel, service and documents of each bus are kept.

**What "tracking a learner" means here:** the bus is tracked, and each child is marked on and off it. So the school knows which child is on which bus, and where. Learners carry no device, and nobody is followed after they get off.

## What ShuleRide already has, and what happens to it

It uses the same kind of database as this app, holds made-up data only, and no school depends on it. So nothing has to be moved over from a running system.

| Part of ShuleRide | State there | Here |
|---|---|---|
| Bus app for Android: start a trip, tap photos, undo, headcount, empty-bus check, emergency, works offline | Finished. A test build was made, but no release | **Kept.** It signs in to this app and gets its children from here |
| Trip rules in the database: saving a trip, who is on board, late data | Finished | **Kept,** renamed to fit beside our tables, with our access rules |
| Safety checks every minute: left on bus, off route, no signal, running late | Finished | **Kept** |
| Live map, bus details, alerts, replay, reports | Finished, in another web framework | **Built again** in this app's look. Its calculations are reused |
| Buses, routes, stops, seats | Finished | **Built again** as pages of this module |
| Schools, learners, staff, parents, Excel import | Finished | **Not needed.** People has them, so nothing is typed twice |
| Parent part of the phone app | Finished, with its own sign-in by SMS code | **Becomes a Bus page in our parent portal** (question 1) |
| Messages to parents by push and SMS | Written, never switched on: no accounts with Google or an SMS company | Step 4 (question 3) |
| Plans, payments by schools, sign-ups | Finished | **Left out.** This app has its own |
| Kiswahili | Finished, not checked by a native speaker | Kept in the bus app |

**What ShuleRide says was still open:** a release build and its signing key, the Play Store, Google Maps, push and SMS accounts, a lawyer's look at the privacy text, holidays (it makes trips on those days too), and a try on a real bus. The steps below cover them.

**What it did not have, and is new here:** ways to school of those who do not take the bus, fares, fuel and service, and trips such as an away match.

## A school day

| | What happens | Who | Where |
|---|---|---|---|
| 1 | The list of the morning is ready, without those reported absent | By itself | Bus app |
| 2 | Starts the trip. The phone shares its location | Bus assistant | Bus app |
| 3 | Taps each child who gets on. A child who is missing must be explained before the bus goes on | Bus assistant | Bus app |
| 4 | Sees the bus move, and how many are on it | Transport manager, head | Transport |
| 5 | Is told: on the bus, arrived | Parent | Parent portal |
| 6 | Taps everyone off at school, walks to the back of the bus, ends the trip | Bus assistant | Bus app |
| 7 | The same in the afternoon, the other way round | | |

**A trip cannot end while a child is marked on board, or before someone has walked through the bus.** That rule comes first, before every other.

## Ways to school

- For each day scholar: how they come, how they go home (it may differ), and a note, such as "With an older sister".
- For those not on the bus: who may collect them, with a phone number.
- Filled in one at a time, a whole class on one page, or from Excel. The form to admit a learner asks for it too.
- Boarders are not on the list. A boarder can still be put on a bus for opening and closing day.
- A learner who becomes a boarder loses their seat, and the office is told.
- The report: how many use each way, by class, with a printed list and Excel.

## Buses, routes and stops

- **Bus:** number plate, name, seats, insurance and inspection dates, crew, route. A bus never takes more children than it has seats. The database refuses it.
- **Route:** its stops in order, with times for morning and afternoon, placed on a map.
- **Seat:** a learner has one bus, a stop to get on and a stop to get off, both ways or one way.
- **Crew** are people in Staff, with the role Driver or Bus assistant. They sign in to the bus app with the phone number and password of their staff sign-in. A driver sees how many children there are, and not who.
- **School days:** no trips are made in holidays or at weekends unless the crew start one. This needs the dates of the terms, which the app does not have yet.

## Safety

| Warning | When |
|---|---|
| Left on the bus | A trip ends with a child marked on board, or the bus is at school for 5 minutes with one |
| Emergency | The crew press the button |
| Got off in the wrong place | More than 300 m from their stop |
| Off the route | More than 1 km away, for 3 minutes |
| No signal | Nothing heard for 15 minutes |
| Still going | An hour after the last stop was due |
| Not marked | A child nobody marked, by the end of the trip |

Red ones stay on the page until someone writes what was done about them.

## Fares

- A price for each stop or zone, for a term, one way or both ways (question 4).
- Finance puts it on the invoice, as it does the fee of a sport: Transport says who, Finance charges. Somebody can be let off, with a reason.
- Someone who joins or leaves in the middle of a term: Finance decides the amount. The app does not guess it.
- **Before the first fare is charged:** a school may already have transport as a votehead in its fee structure. The page warns when a learner would pay twice.

## The buses themselves

Fuel, with litres, amount and the reading of the kilometres. Service and repairs, and when the next is due. Insurance, inspection, the driver's licence and PSV badge, with a warning 30 days before. A supplier's bill is still entered in Finance and linked here, so that no money is counted twice.

## Pages

| Group | Page | What it does |
|---|---|---|
| | Overview | Buses now, needs you today, the day in figures |
| Today | Live map | Every bus, and who is on it |
| | Trips | Every trip, with a replay |
| | Warnings | Open and closed, with what was done |
| Learners | Ways to school | Everyone, and who is missing |
| | Bus lists | Seats, and the list of each bus to print |
| | Parents | Show the bus to parents or not, messages to them, and the bus code of each child |
| Set up | Fares, Buses, Routes and stops, Crew, Transport settings | What each stop costs, and who has paid |
| Vehicles | Fuel and service | |
| Reports | Transport reports | Who rode, late trips, absences, ways to school, cost of each bus |

A learner's page gets a Transport part. The parent portal gets a Bus page.

## Who may do what

Three new roles: **Transport manager**, **Bus assistant** and **Driver**.

| Level | Usually | May |
|---|---|---|
| No access | Everyone else | |
| Own bus | Bus assistant, Driver | Their own bus, in the bus app. A driver sees no names |
| View | | See everything, and print it |
| Work in it | Secretary | Also ways to school, seats, absences, and answer warnings |
| Full control | Transport manager, Administrator | Also buses, routes, crew, fares and settings |

## Privacy

Where a child is, is the most sensitive thing in this app.

- **Parents** see the bus only while their own child is waiting for it or on it. They never see another child, a stop that is not theirs, or the route.
- **A bus code** of six digits for each child opens the Bus page. The school gives it to the family on paper.
- **The bus assistant** sees the children of their bus only. The names, photos and phone numbers leave the phone when they sign out.
- **A lost phone** can be signed out from the office.
- **Detailed positions are deleted after 90 days.** Times and who rode are kept.
- The words that parents agree to need a lawyer's look before the first real trip, under Kenya's Data Protection Act.

## Under the hood

- A new department, `transport`, switched on for each school. Its tables begin with `transport_`: ShuleRide's own names (`trips`, `routes`, `alerts`) are too general here.
- The bus app moves to `apps/bus` in this repository, without its parent part and without any key. The repository is public, so the signing key, Google's files and passwords stay out of git.
- **Why an app for the bus, and not a page of this website:** a phone's browser stops giving the location when the screen is locked or another app is open. The bus app goes on, and shows a notice for as long as it does.
- Two parts of Supabase must be switched on in the live database: `pg_cron`, for the checks every minute, and later `pg_net`, for messages. Both are on offer there and off today.
- The bus app sends a position every 10 seconds, so a bus makes some 1,000 requests on a day with two trips of an hour and a half. Step 3 measures it with ten buses.
- One new library for the map on the website, chosen with question 2.

## Steps

| Step | What | Can be used for |
|---|---|---|
| 1. Ways to school | Department, roles, how each day scholar comes and goes, buses, routes, stops, seats, crew, bus lists | Knowing who travels how. Paper lists for each bus |
| 2. The bus app | The app joined to this one, trips, absences, term dates, today's trips in the office | Marking children on and off |
| 3. Live map and warnings | Map, bus details, all the safety checks, trips with a replay | Watching the buses |
| 4. Parents | Bus page in the parent portal, reporting an absence, messages | Families |
| 5. Fares | Prices, charging through Finance, who has not paid | The bursar |
| 6. Vehicles and reports | Fuel, service, documents, reports, booking a bus for a match or an outing | The transport office |
| 7. Release of the bus app | Signing key, a try on a real bus, Play Store or a direct download, privacy text | Every bus |

A try on one real bus comes after step 3, before parents are told anything.

**How each step is checked,** as for Sports: database tests on a throwaway copy with made-up learners, every page clicked through at computer and phone sizes, the printouts looked at, and the build. ShuleRide's own tests of trips come along, and so does its simulator, which drives made-up buses. One commit after the owner has seen it. Nothing goes live without the owner's word.

**Not in this plan:** a tracking device wired into the bus, cards or fingerprints for children, cameras, planning the best route by computer, an iPhone version of the bus app, and tickets for the public.

## Step 1: what is done

- **Ways to school:** one learner at a time, a whole class on one page, or a list from Excel. The app gives that list with every day scholar in it. The form to admit a learner asks for it too, for who may work in Transport.
- **Buses, routes and stops, crew.** The place of a stop can be copied from Google Maps, or taken from a phone while standing there. It is only needed from step 3 on.
- **Bus lists:** who gets on and off at each stop. Printed, they have boxes for the five days of a week, one page for the morning and one for the afternoon.
- **Driver and bus assistant** sign in on their phone and see their own bus. The driver gets numbers and no names.
- **By themselves:** a seat is free when its learner leaves or becomes a boarder, and the Overview says so. Papers of buses and crew are warned about 30 days before.
- **The past is kept.** A change of bus or stop makes a new line with its own dates, so that step 5 can work out the fares.

**Not as in the plan:**

- Insurance, inspection, licence and PSV badge came here already, from step 6.
- A learner has one bus. Another bus in the afternoon than in the morning is not possible, as in ShuleRide.
- "Transport settings" came in step 2, with the dates of the terms.

**Checked:** 221 checks of the database rules, among them who may see and change what, and two people giving away the last seat at the same moment. Every page opened as each kind of person, and every form filled in and saved on a throwaway database (39 checks). The lists of a school with 2,500 learners come in under a third of a second. Four new printouts; the 131 others are the same.

**To go live:** run `supabase/migrations/20270112100000_transport_ways.sql` on the live database, then release the app. Until then the new app would show Transport to nobody, because the database does not know it. After that an administrator switches it on under Settings, Modules.

## Step 2: what is done

- **The bus app** is in [apps/bus](../apps/bus/README.md). It is ShuleRide's crew app, joined to this one: people sign in with the email or phone number, and password, that they have for the school. Its parent part, SMS codes, Google Maps and Firebase are taken out.
- **It works before the map is filled in.** Where a stop or the school has no place yet, the crew press "Next stop" themselves, and a learner who gets off is compared with the stop on the screen.
- **What the assistant sees of a learner:** photo, class, special needs, the note from the office, who may collect them, and the parents' phone numbers. The driver sees numbers and no names.
- **Today's trips,** for the office: each bus with its morning and afternoon, who is on it, and when and where each learner got on and off. It looks again every half a minute.
- **Warnings:** a call for help, a learner still marked on the bus after the trip, someone who got off in the wrong place, and someone nobody marked. A red one is only closed with a word about what was done.
- **Absences:** the office says who does not come, for one day or up to a month. The crew sees it.
- **Settings:** the place of the school, when the buses arrive and leave, and the dates of the terms. The dates are the school's own, so other modules can use them later.

**Not as in the plan:**

- No job makes the trips of the day beforehand. A trip is there once the crew starts it, so nothing has to run at night.
- The checks that need a clock (running late, no signal, off the route) come in step 3, with the map.

**Checked:** 102 checks of the database rules, and the 221 of step 1 again. The bus app: 108 tests, and whole trips in a browser against the real rules. That found one fault, now mended: a learner who got off at a stop without a place was reported 20,000 km away. The office pages: 29 checks on a throwaway database, every page as each kind of person, and all 135 printed documents. The Android version builds.

**Not checked yet:** the app on a real phone, in a moving bus. Sharing the location with the screen locked, and sending after a stretch without signal, need that. Do it before the first real trip.

**To go live:** after the update of step 1, run `supabase/migrations/20270113100000_transport_trips.sql` on the live database, then release the app. The bus app is given out as a file until step 7.

## Step 3: what is done

- **Live map:** the school, the stops and every bus where it really is, drawn without roads. It looks again every ten seconds. Blue is as it should be, orange wants a look, red wants someone now. A bus opens to its next stop, how late it is, who is on it, who is still to come, and a button to call its crew. A link shows the place in Google Maps, which needs no key.
- **Trips:** every trip with its times, who rode, how far it drove and how late it was. "Play" shows it again on the map, with everything that happened beside it. Where the phone had no signal, the line is broken.
- **Warnings:** the open ones, and how the others ended.
- **The checks that need a clock:** a learner still marked five minutes after the bus reached school, away from the route, no signal, and still going an hour late. Each closes by itself when it is over, and one that someone closed does not come again for the same reason.
- **End this trip:** for the office, when the phone on a bus broke or was lost. Only once that phone was silent for ten minutes.
- **Deleted after 90 days:** where a bus was. The times at each stop, and who rode, are kept.

**Not as in the plan:**

- No new library: the map is drawn by the app itself. Google Maps can still take its place once there is a key.
- The checks also work without `pg_cron`, but only while someone looks at the live map or the warnings. With it they run every minute, day and night.
- Running late is a colour on the map and a figure for each trip, and no warning.
- A route is only watched when the school and every stop of it are on the map. The live map says which are not. The way from the depot to the first stop does not count as away from the route.
- The list of changes no longer records that a warning came or closed by itself, only what a person did about it.

**Checked:** 145 checks of the new database rules, and those of steps 1 and 2 again. Ten buses that sent at the same moment, with half a year of trips behind them: one sending took about 20 thousandths of a second, and looking at all ten about 50. A trip sends some 6 times a minute, so ten buses are far below what the database can do. The new pages: 45 checks on a throwaway database, with a made-up bus from `tools/bus-trip/drive.js` that drives its route. The pages of steps 1 and 2 again, every page as each kind of person, all 135 printed documents, and the bus app itself against the new rules.

**Not checked yet:** a real bus. How well a phone keeps its signal and place on these roads is only known after a trip or two, and the limits (1 km, 3 minutes, 15 minutes) may then need a change.

**To go live:** after the updates of steps 1 and 2, switch on the extension `pg_cron` in Supabase, run `supabase/migrations/20270114100000_transport_live.sql`, then release the app. If `pg_cron` is switched on later, run that file once more.

## Step 4: what is done

- **School bus, in the parent portal:** a parent sees how many minutes the bus still needs, and where it is on the map. Then: on the bus, at school or at home, each with its time. There is a button to call the bus assistant while they wait, and the school at other times. The page looks again by itself.
- **Only for as long as it concerns them:** the bus is on the map while their own child waits for it or is on it. The database itself leaves out every other child, stop and time.
- **Not taking the bus:** a parent says so for one day or up to a month, all day or one half, and can take it back. Weekends and holidays are left out. The bus app gets it with its next list, and the office sees that it came from the portal and from whom. If the office changes that absence, its own entry counts.
- **Messages:** the office writes to the parents of one bus or of every bus, such as "Bus 1 comes 20 minutes late". A message goes away by itself after its last day.
- **Parents, a page of the office:** a switch for the whole school (off at first), the messages, and the codes with slips to print, eight on a page.

**Not as in the plan:**

- **The bus code is new.** Until now a parent signs in with a phone number and an admission number, and both are easy to find out. That is too little for where a child is, and for telling a bus not to wait. Ten wrong codes in an hour close the page for an hour. A new code stops the old one at once.
- **No SMS yet.** It needs an account that somebody pays for. Parents read everything in the portal, and a locked phone does not ring.
- A parent sees no names of the bus's other stops, and no line of the road.

**Checked:** 153 checks of the new database rules, and those of steps 1 to 3 again. 46 checks of the new pages on a throwaway database, with the real server function: the code right, wrong and replaced, a whole morning, an absence and its taking back, a message, no connection, and a database without this update. The pages of steps 1 to 3 again, every kind of account, all printed sheets, and pictures at computer and phone sizes.

**Not checked yet:** a real family on a real bus. Parents should be told only after the try on one bus. That try can include a few families: give codes to one bus only, because without a code nobody sees anything.

**To go live:** after the updates of steps 1 to 3, run `supabase/migrations/20270115100000_transport_parents.sql`, then release the app and the server function `parent-portal`. Nothing shows to parents until the school switches it on. The words that parents agree to need a lawyer's look before that.

## Step 5: what is done

- **Prices:** each stop has a price for a term, one way and both ways. Transport or Finance types them, and the prices of the term before can be filled in with one press.
- **Bus fares, a page of Finance:** everyone with a seat on a bus, what their fare is, and how it stands. The bursar ticks all of them and charges. Each gets a line "Bus fare: Kapsoya stage, both ways" on the invoice of the term, and so it also counts in the balance, the statement, the books and the parent portal.
- **Another amount:** for someone who joined or left in the middle of a term. The bursar types it, with the reason. The app does not guess it.
- **Does not pay:** with a reason. It can be undone, and a charge can be taken off again.
- **Rides another way now:** when Transport changes a stop or takes someone off a bus after they were charged, Finance is told, and gives the new amount or leaves the old one.
- **Who has paid:** in full, in part or not at all, for each bus, to print or for Excel. The transport office sees this too, without the reasons. The crew sees nothing of it.
- **Nobody pays twice:** when an invoice already has something for transport from the fee structure, that learner is marked "Pays already" and left out of "Tick all". The database refuses it unless the bursar charges it knowingly.

**How a fare is set (question 4):** taken as suggested, for each stop. Who gets on at one stop and off at another pays the dearer of the two.

**Good to know:**

- What a family pays goes to their oldest invoice first, and on an invoice to the school fees before the bus. So a fare can show as not paid although the family paid something.
- A learner without an invoice for the term gets one first. When an invoice is cancelled, its fare waits to be charged again.
- A school that does not use Finance in the app can still write down its prices.

**Checked:** 120 checks of the new database rules, and those of steps 1 to 4 again. 39 checks of the new pages on a throwaway database. In a school with 900 learners on buses, charging 300 at once took less than two seconds. The pages of steps 1 to 4 again, every kind of account, all printed sheets, and pictures at computer and phone sizes.

**Before the first fare is charged:** a school that has transport in its fee structure now has to choose one of the two ways. The page says so, but does not change the fee structure.

**To go live:** after the updates of steps 1 to 4, run `supabase/migrations/20270116100000_transport_fares.sql`, then release the app.

## Step 6: what is done

- **Fuel and service:** every fill and every job on a bus, with the kilometres, the amount and the place. The page shows how far a litre takes each bus, and when its next service is.
- **A wrong reading is caught:** kilometres that cannot follow the last ones are refused. When the meter was replaced, one tick says so.
- **Told in time:** two weeks or 500 km before a service, and 30 days before insurance, inspection, a licence or a PSV badge runs out. All of these stand on one page, Papers, and are renewed there. A new insurance or inspection goes to the bus by itself.
- **The money is counted once:** a cost can be tied to its bill or petty cash voucher in Finance. Transport only keeps what it was for. Who does not see Finance finds a bill only by its whole number.
- **Bookings:** a bus for a match or an outing. The app shows which buses are free and have enough seats, never gives one bus or one driver to two trips, and asks first when a school run falls in the same time or a paper runs out before it.
- **A coach asks for a bus** on the page of an away match in Sports. The transport office gives one, or says why not, and the coach reads the answer there, with the number plate and the driver. When the match moves or is called off, both see it.
- **Reports,** to print or for Excel: ways to school by class, who rode, absences, buses on time, late trips, what each bus costs, costs by month, and costs beside the bills of Finance.

**Good to know:**

- What a bus costs is what was written down here. The pay of the crew is not in it.
- The transport manager renews licences and badges. A secretary renews the papers of a bus, not those of a person.
- The crew does not write down fuel in the bus app.
- The bus of a match shows in Sports only when the school uses Transport in the app.

**Checked:** 232 checks of the new database rules, and those of steps 1 to 5 again. 69 checks of the new pages on a throwaway database. With 900 learners on 20 buses and a year of trips, the slowest report took half a second. The pages of steps 1 to 5 again, every kind of account, all printed sheets (11 are new), and pictures at computer and phone sizes.

**To go live:** after the updates of steps 1 to 5, run `supabase/migrations/20270117100000_transport_vehicles.sql`, then release the app.

## Step 7: what is done

- **A release build,** signed with a key of its own. One script makes the key and every version, as a file to download and as one for Google Play. It refuses to build with a secret database key. How: [apps/bus](../apps/bus/README.md), "A release".
- **A page to install the app from,** in English and Kiswahili, `/bus-app/index.html` on the website. In Transport, Crew, the button "The bus app" copies the address or sends it by WhatsApp. Until the first version is out, both say so.
- **The app says when there is a newer version,** but never during a trip.
- **What the app does with data,** `/bus-app/privacy.html`, in both languages. It is a draft until a lawyer has read it, and says so.
- **Matches and outings in the bus app:** the crew sees where their bus goes in the coming two weeks, with the times, who goes along and who drives.
- **The first week on a real bus:** a list for the school of what to prepare, to try on purpose and to write down, in [bus-trial.md](bus-trial.md).
- **Google Play:** the answers to its forms, in [PLAY_STORE.md](../apps/bus/PLAY_STORE.md). It can wait, as a direct download works without it.

**Good to know:**

- The address of the website is built into the app. If the school app moves to another address, older versions no longer hear of a newer one.
- The key is in `EduConnect-keys` in the owner's user folder, and nowhere else. It needs a second copy in a safe place.
- The Kiswahili has not been read by a native speaker yet.
- Fuel is still written down in the office, not in the bus app.

**Checked:** the bus app has 113 tests. Whole trips were made in a browser against the real rules, by the assistant of a bus with places on the map and of one without. The new database rule: 9 checks. The pages of all steps again, every kind of account, and all 148 printed sheets. The release was built and its signature checked.

**Not tried yet:** the released app on a phone. A virtual phone was not possible on the owner's computer. So the trial week starts with what only a phone can show: installing, the screen lock, and the location while the phone is locked.

**To go live:** after the updates of steps 1 to 6, run `supabase/migrations/20270118100000_transport_crew_bookings.sql`, then release the website, then the app.

## Release: 30 December 2026

1. A copy of the live data was made first. The seven updates ran twice on it, and Transport was used in earnest there, in every school.
2. On the live database: `pg_cron` was switched on, then the updates `20270112100000` to `20270118100000` ran, one after the other. No record of a school changed.
3. The server function `parent-portal` was deployed again.
4. `main` was pushed, and the websites built.
5. Checked afterwards: the live structure is that of the copy, a stranger reads nothing, the clock runs every minute, and the sign-in page opens.

**The bus app,** 31 December 2026: version 1.0.0 is a release on GitHub (`bus-v1.0.0`), and `public/bus-app/app.json` points to it.

**Still to do:** the trial on one bus.

A school sees Transport once its administrator switches it on under Settings, Departments.

## After the release: roads on the map

Asked for on 31 December 2026, so that parents and the office see the bus move on the road.

- **Roads** from OpenFreeMap (free, no key or card, no promise that it is always there), drawn by MapLibre under the same stops and buses. Loaded only when a map is opened. Without it, the drawing without roads shows.
- **The bus glides** to each new place over ten seconds, so it is shown that much later. **Follow the bus** keeps it in the middle.
- The line from stop to stop is dashed: it is their order, not a road. Trips played back show where the phone really was.
- The parents' page looks again every ten seconds instead of twenty, while a bus is under way. That doubles the calls of the server function then.
- **Places are chosen on the map:** the school under Settings, and each stop in the window of its route. The map moves under a pin. A place can be looked up by name with the search of OpenStreetMap (Nominatim), which is free for moderate use, one question a second for all schools together, only when someone presses Search. [Its rules](https://operations.osmfoundation.org/policies/nominatim/). With many schools it needs a paid search or one of our own: only `src/lib/findPlace.js` changes then.
- **Not checked yet:** a real bus, and a slow phone.

## What the owner has to arrange

| What | Needed from | Cost |
|---|---|---|
| An Android phone for each bus, with data | Step 2 | The school's |
| A Google Maps key, or another map | Step 3. Until then a simple drawn map without roads works | Google asks for a payment card |
| An SMS account | Only if messages also go by SMS, which waits for it | For each message |
| A Play Store account | Only if the app goes to Google Play. Until then it is installed from the website | Google charges once |
| A place for the file of the app, such as a release on GitHub | Before the trial | |
| A second copy of the signing key | Now | |
| A lawyer's look at the privacy text | Before the first real trip | |

## Questions

1. **Where do parents follow the bus?** Suggested: in the parent portal they already use, with no app to install and no SMS code. The other way is an app of their own, which can also show a message on a locked phone.
2. **Which map?** Suggested: Google Maps. ShuleRide already works with it, and it knows Kenyan towns well.
3. **How are parents told?** Suggested: in the portal first, and SMS as a switch for schools that want to pay for it.
4. **How is a fare set?** Suggested: for each stop, both ways or one way, for a term.
5. **What is the bus app called on the phone?** ShuleRide, or the name of this app.
6. **Is transport in the fee structure of any school today?** If so, step 5 starts with that.

Only questions 1 and 5 touch step 2. Step 1 needs none of them.
