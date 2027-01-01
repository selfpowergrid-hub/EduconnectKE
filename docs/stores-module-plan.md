# Plan: Stores (Phase 7, fourth module)

**Status:** approved on 31 December 2026. Steps 1 to 7 are live since 1 January 2027, with their seven database updates. Step 8 is built and tested on a branch since 1 January 2027, and is not live yet. The plan replaces the one set aside on 27 December.
**For:** the owner, who decides, and whoever builds it.
**Belongs to:** [app-redesign-plan.md](app-redesign-plan.md). Its rules for every phase, and "How a module plugs in", hold here too.
**Made from:** how suppliers, orders, bills, Sports kit and Transport work in the app today, and what the Ministry asks of a school (below). **Not yet from a school's own store records.** A ledger or a form in use now can change the layout of the papers (question 1).

## In short

- Stores knows **what the school holds, where it came from and who got it**. Stock is worked out from what came in and went out, so nobody types it.
- It joins onto Finance. Order, delivery, bill and payment can be followed as one line. The accounts are still written by the bill, as now.
- It says how long each thing will last, and whether that is to the end of the term.
- The kitchen is part of it: what to give out for today's meals, and what food costs for each learner a day.
- The two ledgers that an auditor asks for, of things used up and of things that stay, are always ready to print.
- Seven steps, and an eighth if it is wanted. After step 3 the store can run every day.

## What changed since the first plan

| Now | So |
|---|---|
| Sports keeps its own kit, and who has it | New kit comes in through Stores and is given to Sports, which then counts it. It is never counted in both |
| Transport keeps fuel, service and repairs of each bus | Fuel stays there. A tyre or oil from the store is given to a bus, and shows among its costs |
| The app knows the first and last day of each term, but only under Transport | The dates move to Settings, for every module. Transport keeps showing them |
| The app is in real use | Stores stays off until a school switches it on. Every update is tried on a copy of the data first |
| The Ministry's manual could be read | The papers follow it, below |

**Found while planning:** an order in Finance can have only one bill. A supplier who brings maize every week on one order, and bills every time, cannot be entered properly today. Step 2 changes that (question 3).

## The path of a delivery

| | What happens | Who | Where | Paper |
|---|---|---|---|---|
| 1 | Something is running low: ask to order | Storekeeper | Stores | Request to order |
| 2 | Order it | Bursar. The head signs | Finance | Local purchase order, as now |
| 3 | Check it and take it in | Storekeeper, with the inspection committee | Stores | Goods received note |
| 4 | Enter the bill and pay | Bursar | Finance | Payment voucher, as now, naming the order and the goods received note |
| 5 | Give it out | Storekeeper. Whoever takes it signs | Stores | Issue voucher |
| 6 | Count what is left | Storekeeper. The head confirms | Stores | Count sheet and report |

## What a school is expected to keep

From the Ministry of Education's [Operation Manual for Utilisation of Learner Capitation Grant and Other School Funds](https://www.education.go.ke/sites/default/files/2026-02/Operation%20Manual%20for%20Utilisation%20of%20Learner%20Capitation%20Grant%20and%20Other%20School%20Funds_June%202020-1_0.pdf), June 2020. It is written for public primary schools, and explains the Public Procurement and Asset Disposal Act, 2015.

| The manual asks for | Page | In the app |
|---|---|---|
| An inspection and acceptance committee, a chairperson and at least two others, checks every delivery right away: how many, how good, as ordered. It accepts or rejects | 25 | Step 2: their names, what was rejected and why |
| Goods checked against the delivery note and the order, and a goods received voucher | 27, 28 | Step 2: the goods received note |
| A payment voucher with the supplier's invoice, the order and the received voucher attached | 28 | Step 2: Finance names all three, and says what is missing |
| **Permanent and consumable store ledgers,** ready for the auditor at all times | 45 | Steps 1 and 7 |
| A disposal committee for what is unusable or not needed. The storekeeper reports it, an expert sets a price, the head approves | 25, 26 | Step 5 records it |
| An asset register: name, day bought or received, price, number. An inventory with quantity and condition, looked through every year | 39, 40 | Step 7 |
| A stock take when a head hands over to another, and a list of all stores handed over | 46, 64 | Step 5: the handover sheet |

From an older [procurement manual for schools](https://educationnewshub.co.ke/procurement-tendering-manual-for-schools-and-colleges/), read from a copy on a news site and written under the law of 2005: the columns of the stores ledger (date, delivery note number, received, unit cost, total, date issued, to whom, issued, balance, comments), a numbered requisition and issue voucher, and giving out the oldest first.

**Not certain:**

- **The government's own buying system (e-GP).** Looked up again on 31 December 2026: schools have a temporary exemption, because their staff are not trained yet ([Education News](https://educationnews.co.ke/government-grants-public-schools-temporary-exemption-from-online-procurement-platform-amid-training-delays/), [Nation](https://nation.africa/kenya/news/education/reprieve-for-schools-as-treasury-delays-online-tenders-system-rollout-5405450)). The Treasury still plans to add them ([Business Daily](https://www.businessdailyafrica.com/bd/corporate/education/treasury-targets-graft-in-schools-with-public-tenders-portal-5650648)). No date was found. An order therefore has a box for its e-GP number, which may stay empty. What happens inside the school's store stays the same.
- The text of the Act and of its Regulations of 2020 could not be opened. Someone who audits schools should look at the papers before a school relies on them.

## The reports

All on screen, on paper and in Excel.

1. **What is in store:** how much of each thing, its value, how long it lasts, what is low and what expires soon.
2. **Stores ledger** of one item or of all, in the columns above.
3. **Deliveries,** by supplier and date, beside the order and the bill.
4. **Given out,** by place, person, class, learner, bus or item, for any days.
5. **To order:** everything that is low, with how much is used and what it last cost.
6. **Stock count:** the differences, and who confirmed them.
7. **Written off and disposed of.**
8. **Food:** what was used against the ration, and the cost for each learner a day.
9. **Asset register,** by room and by kind.
10. **Handover sheet:** everything in the store and on the register on one day, with room for both to sign.

## How it works

### Items

- An item has a name, a kind (food, stationery, cleaning, laboratory, boarding, sport, tools, spares, or one that the school adds), the unit it is given out in (kg, litres, pieces), how it comes (1 bag = 90 kg), the level at which to order, where it is kept, the expense account for its bills, and whether it expires.
- **Where it is kept** is a store or a shelf, such as "Food store". Lists, counts and the ledger can be made for one store. It is still one stock (see "Not in this plan").
- What is in the store on the first day is counted once and typed, or brought in from Excel.
- Quantities can have decimals. A price that is not known is a dash, never 0.

### Taking in a delivery

- From a supplier with an order or without one, bought with petty cash, from the school's farm, or given by parents or others.
- Choose the order and its lines fill in. Type what came. Less is fine: the order shows what is still to come. More is pointed out. What is rejected is written down with the reason, and does not go into the stock.
- The delivery note number, the day, who inspected it and, where it matters, the expiry date.
- It does not touch the accounts. The bill does that, as now. The order and the bill show what has arrived.
- **Several bills for one order:** each bill is filled in from what was accepted and not billed yet. Together they cannot come to more than the order without the bursar saying why.

### Giving out

- To a place (kitchen, boarding, laboratory, office), a member of staff, a class, a learner, a bus or Sports.
- Several items on one voucher, never more than is there. An earlier day can be chosen, so that yesterday's can be written in.
- The voucher is printed and signed. A school that keeps its signed book types the number of the page instead.
- A mistake is not rubbed out. It is taken back with a reason, and both stay on record.
- Goods can also go back to the supplier, with the reason.

### Running low

- **Days left** is what is there, divided by what was used a day in the last weeks of use. Holidays do not count, so the figure is right in the first week of a term too. The page says which things will not last to the end of the term.
- For a new item the app shows only the level at which to order. It does not guess.
- **Ask to order:** the storekeeper ticks what is low. The bursar finds the request in Finance, chooses the supplier and makes it an order, with the items and the last prices filled in.
- A school that does not use Finance here prints the request and orders as it does now.

### Counting and writing off

- As in the Library: type how many there are, look at the differences, finish. Nothing changes until someone with full control finishes. One store or one kind can be counted alone.
- Whoever counts does not see what the app expects until the numbers are in.
- Spoilt, expired and lost things are written off with a reason and who decided.

### The kitchen

- The school types its menu and ration once: for each meal, what goes into it, how much for one learner, and **who eats it**: boarders, everyone, or staff too. Day scholars often have lunch.
- Each morning the app works out what to give out for the number who eat, less those marked absent. When the registers are not taken yet, it says so and uses all of them. Any number can be typed over.
- The storekeeper changes what is different and gives it out with one press.

### Things that stay

- Furniture, computers, equipment and the like. Each has its own number, place, condition, price and day it was bought, as a Library book has. Many of one kind, such as desks, can be one line with a quantity.
- Once a year they are checked room by room. Textbooks stay in the Library, and buses in Transport.

### What the stock is worth

What is left is valued at what was paid for it, taking the oldest as used first. It is a report. It is not posted in the accounts (question 6).

## Pages

Stores gets its own card and picture on the page with all modules, in teal. Every page works on a phone.

| Menu | Page | What it is for |
|---|---|---|
| | Overview | What is running low, what is on order, what waits for someone |
| Every day | Stock | Every item: how much, how long, its ledger. Add, change, or bring in from Excel |
| | Deliveries | Take one in, and every goods received note |
| | Give out | Vouchers, and what was given today |
| | Kitchen | The food of a day: who eats, what that takes, and what goes out |
| Buying | Orders | Ask to order, what is on order and what has arrived |
| Checking | Stock count | Count the store, and every count that was finished |
| | Write off | What is spoilt, lost or not needed, and who decided |
| Things that stay | Asset register | What the school has, where it is, and how it is. Add, move, change, or bring in from Excel |
| | Yearly check | Go from room to room, and every check that was finished |
| Reports | Stores reports | The list above |
| Set up | Menu and ration | What is eaten on each day of the week, how much one person gets, and what it costs |
| | Stores settings | Kinds, units, stores, places that take things, committee |

It also adds to pages that exist:

- **Finance, Suppliers and bills:** a line of an order or a bill can be an item of the store, which puts it in the right account. Requests to order wait here.
- **Home:** things running low, food that expires soon, deliveries expected, a count that waits to be finished.
- **A learner's page:** what the store gave them.
- **Sports, Kit** and **Transport, reports:** what came from the store.
- **Search, help, the setup guide and the audit log.**

## Who may do what

| Level | May |
|---|---|
| No access | |
| View | See items, deliveries, what was given out, and the reports |
| Work in it | Also add items, take in deliveries, give out, also the food of a day, count, ask to order, and write down what is to be written off |
| Full control | Also finish a count, agree to a write-off, change what was there at the start, stop using an item, write the menu and the ration, and settings |

- **New role: Storekeeper,** who works in Stores and has no other department. Not full control, so that whoever keeps the store does not sign off their own shortages.
- Bursar and accountant: View, and they turn requests into orders in Finance. Auditor: View. The administrator has everything. Everyone else: No access. A school can change all of this.
- The storekeeper sees the names of suppliers and their orders, but not bills, payments, or suppliers' bank and M-PESA numbers.
- Cooks and teachers need no sign-in: they sign the voucher.

## What the app does not know yet

| Missing | What the plan does |
|---|---|
| What an item is. Lines of orders and bills are plain text | A list of items. A line may pick one. Old lines stay as they are |
| Which places take things, and who inspects | Two short lists in the settings |
| What the school holds today | Counted once at the start |
| The menu, the ration and who eats | Typed once, in step 6 |

Who boards and who is absent the app knows already, and the days of the terms once they are typed.

**How a school begins:** in a holiday or on the first day of a term, when little is in the store. Count everything, bring it in from Excel, and keep the old ledger beside the app for one month. When both agree at the end of it, the old one can stop.

## Under the hood

For the builder.

- One migration for each step. Department `stores`, off until switched on, and offered to new schools in `PARTS` in `SchoolForm.jsx`. Its colour is in `ui.css`; `ModuleArt.jsx` needs a drawing. Abilities `stores.see`, `stores.edit`, `stores.setup`, with rows for `access_levels` and `role_levels`.
- Tables, all with `school_id` and access rules: `store_items`, `store_places`, `store_moves` (every change of stock), `store_deliveries`, `store_issues`, `store_requests` and `store_counts`, each with its lines, `store_meals` with their lines, and `store_assets`. `purchase_order_items` and `supplier_invoice_items` get an item, which may be empty.
- **Several bills for one order:** the trigger `supplier_invoices_one_per_order` and the status `billed` change, and `billOf` in `useSuppliers.js` becomes a list. Orders with one bill have to look and print as they do now.
- **Term dates:** `school_terms` is written by `save_transport_settings` today. It gets a function and a page in Settings of its own. Everyone at the school can already read it.
- **To Sports:** a line for a kind of kit makes a `sport_kit_moves` row of kind `bought`, in the same transaction. **To a bus:** the cost is read from the issue, never copied into `transport_work`, so a bill linked there is not counted twice.
- The database keeps the rules. Changes go only through functions that check the ability. Stock is the sum of the moves and never below zero on any day. Giving out locks the item, so two people cannot give the last bag twice. Every request carries an id from the browser, so nothing is done twice. What has history is not deleted.
- The work is on a branch of its own. Nothing is pushed without a yes, because `main` puts the app live on all four addresses.

## Steps

Each step is one commit, after the owner has seen it.

| Step | What | Can be used for |
|---|---|---|
| 1. Stock (done) | The module, Storekeeper, items, Excel, first count, ledger | Knowing what is there |
| 2. Deliveries (done) | Take in against an order or without one, goods received note, several bills for one order, Finance shows what arrived | Checking before paying |
| 3. Giving out (done) | Vouchers, taking back, to Sports and to a bus, reports of what was used, Home | Running the store every day |
| 4. Running low (done) | Term dates in Settings, days left, requests, orders made from them | Not running out |
| 5. Counting (done) | Stock count, write-off, disposal, handover sheet | The auditor, and a new head |
| 6. Kitchen (done) | Menu, ration, who eats, today's food, cost for each learner | The food bill |
| 7. Assets (done) | Register of things that stay, yearly check | The school's property |
| 8. Families (built, not live) | A uniform or another item charged to a learner's fees. Maize, beans or firewood brought instead of fees | Uniforms on the invoice, and food that counts as fees |

**How each step is checked,** as for Transport:

- On a throwaway database: every role, two people at once, the same sent twice, and that the accounts of Finance do not change except where the step says so.
- Every page by clicking through it, also on a phone.
- The print check. The 148 printouts that are there now stay the same.
- At a release: a copy of the data first, then a rehearsal, then the live database.

**Not in this plan:** tenders and quotations, barcode labels for goods, separate stocks of the same item in two stores with transfers between them, fuel for vehicles (that is Transport), working without a connection, and staff asking for things from their own phones.

## Step 1: what is done

- **Items:** added one by one, or many from Excel. The app gives a list to fill in, and it reads a school's own list too. A quantity can be typed as people write it: "12 bags 30 kg". What the app does not understand is shown beside its row and not saved.
- **First count:** one page with every item that is not counted yet, and a sheet to print and count with. The price and the day on which it expires are typed there too.
- **Each item** has a page with what there is, what it is worth and its ledger, in the columns that auditors ask for. That of giving out stays empty until step 3.
- **Overview and Home** say what is running low, what expires within 30 days and what is not counted yet.
- **Reports:** what is in store on any day, and the stores ledger, on screen, on paper and in Excel.
- **Settings:** the names of the stores and shelves, and of the kinds.
- **Who:** a Storekeeper works in Stores and nowhere else. Bursar, accountant and auditor look. Everyone else sees nothing of it, unless an administrator says so.

**Not as in the plan:**

- The expense account of an item comes in step 2, where bills use it.
- Whoever typed a first count can correct it on the same day. After that it needs full control. The audit log keeps what stood there before.
- With Stores, the page with all modules has six between People and Settings, so it has a layout for six. With five or fewer it looks as before.

**Checked:** 284 checks of the database rules: every role, another school, two people at once, the same sent twice, and nothing written in the accounts. 105 checks by clicking through every page, also on a phone, and 73 of reading quantities, days and lists. A store with 2,000 items and 60,000 lines opens in 0.2 seconds, and its whole ledger in 2. Five new printouts; the 148 others are the same. The page with all modules fits on seventeen sizes of screen.

## Step 2: what is done

- **On its way:** the open orders of Finance, with what is still to come of each line, on the Overview and under Deliveries.
- **Take in a delivery:** against an order, or without one: from a supplier, bought with petty cash, from the school farm, or given. How much came, how much was rejected and why, the delivery note, and who inspected it. The first time, the storekeeper says what a line of an order is in the store; after that the app knows. A new item can be added on the way.
- **Goods received note:** numbered, on screen and on paper, with room to sign. A delivery is never changed. It is taken back with a reason, and typed again with everything filled in.
- **Finance:** an order shows what was accepted and rejected. A bill starts with what was accepted, and says where it charges for more. One order can have several bills; more than was ordered needs a reason. Paying before the goods are here gives a warning. The payment voucher names the order and the received note.
- **Settings:** the inspection committee, and a rule that a bill waits as a draft until its goods are accepted. The rule is off at the start.
- **Report:** goods received, by time, supplier and kind, on screen, on paper and in Excel.

**Not as in the plan:**

- Nobody types an expense account for an item. The app takes the one that the item was booked on last, or else one of its kind, and it can be changed on every bill.
- Requests to order come in step 4, with running low.
- Deliveries expected stand on the Overview of Stores, not among the things that need someone today.
- A school without Stores sees nothing new in Finance, except several bills for one order and the e-GP number.

**Checked:** 123 checks of the database rules for deliveries, and the 284 of step 1 and 43 of money that goes out again. 101 checks by clicking through it as storekeeper, bursar, administrator, auditor and teacher, also on a phone. With 3,000 deliveries that no bill charges for, the list opens in about 1 to 2 seconds. Four new printouts and four of Stores that changed on purpose; the 149 others are the same.

**To go live:** run `supabase/migrations/20270119100000_stores_stock.sql` and then `supabase/migrations/20270120100000_stores_deliveries.sql` on the live database, after a rehearsal on a copy, then release the app. The app needs both before it is released: Finance reads the new columns. After that an administrator switches Stores on under Settings, Modules.

## Step 3: what is done

- **Give out:** to a place such as the kitchen, a member of staff, a class or one stream, a learner, a bus, or Sports. Several items on one voucher, in full bags and what is loose. The window shows what is left after it, and says when it is time to order. An earlier day can be chosen. Never more than there is, on any day.
- **Issue voucher:** numbered (`SIV-2026-000001`), on screen and on paper, with room for both to sign. A school that keeps a signed book types its page. The last voucher can be given again with one button, for what goes out every day.
- **A mistake** is taken back with a reason, and typed again with everything filled in. Whoever typed it can do so on the same day; after that it takes full control.
- **Back to the supplier:** from the delivery that it came with. Its order waits for the goods again, and Finance sees what stayed.
- **To Sports:** a thing can be a kind of kit there, which then has that many more. **To a bus:** what it cost stands in Transport, under Fuel and service and in the two reports of costs, and is not written down there again.
- **What it cost** is what was paid, with the oldest used first. What was given out and what is left always come to what was paid. Nothing is booked in the accounts.
- **Reports:** given out, line by line, by who got it, by item, and what went back to suppliers. The ledger now says to whom.
- Also: today's vouchers on the Overview, a learner's page, search, help, the audit log, and a list of the places in Settings.

**Not as in the plan:**

- Nothing about giving out stands among the things that need someone on the start page: nobody has to do anything about it.
- Food that was given out but comes back unused is written by taking the voucher back and typing it again with less.

**Checked:** 135 checks of the database rules for giving out, among them 40 items with random deliveries, vouchers and returns against a slow reckoning by hand. The 123 of deliveries, 284 of stock and 43 of money that goes out again. 97 checks by clicking through it as storekeeper, head, secretary, administrator, auditor and teacher, also on a phone, and all those of the earlier steps and of Transport. With 4,000 vouchers and 20,000 lines, a month opens in about half a second and a year in a little over one. Seven new printouts, and four of Stores that changed on purpose, because goods now go out in the made-up school; the 153 others are the same.

**To go live:** after the two updates of steps 1 and 2, also run `supabase/migrations/20270121100000_stores_issues.sql`, before the app is released. If one of the first two is run again later, run this one again after it.

## Step 4: what is done

- **How long it lasts:** what is there, divided by what was used on a school day in the last weeks. Holidays do not count, nor what went back to a supplier. The Overview, the stock and the page of an item say until which day it lasts, and what will be used up before the term ends.
- **No guess:** a new item says nothing until two weeks of school have passed and it was given out on two days. Until then only its order level counts. An item without a level counts as low when it lasts for less than a week.
- **Ask to order:** the storekeeper ticks what is low. The app fills in what is missing until the end of the term, for two or four weeks, or for a whole term, in full bags. What is on its way or was asked for already is taken off. The storekeeper can type another amount and add anything else.
- **Request to order:** numbered (`REQ-2026-000001`), on screen and on paper, with room to sign. A school without Finance orders from the paper.
- **In Finance:** whoever makes the orders finds the request on the Overview and under Orders, and makes an order from it with the items, amounts and last prices filled in. One request can become several orders, one for each supplier. What is left out waits for the next one. When an order is cancelled, its lines wait again.
- **Nothing is ordered twice:** a line that has an order cannot get a second one, also when two people try at the same moment.
- **An end to it:** a request can be taken back with a reason, or closed when nothing more is needed. The storekeeper sees what became of each line, until the goods are in the store.
- **Term dates** are now typed in Settings, on a page of their own, for every module. Transport shows them.
- **Report** "To order": everything low or too little for the time chosen, with the last price and what it would cost, on screen, on paper and in Excel.
- Also: search, help and the audit log.

**Not as in the plan:**

- The head of Transport can no longer change the term dates, only see them. An administrator types them, because the store now reckons with them too.
- The report "To order" shows what is low now. It has no choice of an earlier day.

**Checked:** 114 checks of the database rules for requests and term dates, among them 40 items with random use against a slow reckoning by hand, every role, and two people at the same moment. The 135 of giving out, 123 of deliveries, 284 of stock and 43 of money that goes out again. 100 checks by clicking through it as storekeeper, bursar, administrator, auditor, head of Transport and teacher, also on a phone, and all those of the earlier steps and of Transport. Every page was opened in every role. With 500 items the database answers every page of the store in under half a second. Four new printouts, and two of the stock that changed on purpose, because they now say until when it lasts; the 162 others are the same.

**To go live:** after the three updates of steps 1 to 3, also run `supabase/migrations/20270122100000_stores_requests.sql`, before the app is released. If one of the first three is run again later, run this one again after it.

## Step 5: what is done

- **Stock count:** of everything, of one kind or of one store, several at the same time if they share no item. There is a sheet to count with on paper. Whoever counts types full bags and what is loose, and does not see what the app expects until the numbers are handed in.
- **The store stays open meanwhile.** What is given out or comes in after an item was counted does not make a difference. A voucher that was forgotten can still be written until the count is finished, and the difference is gone.
- **The differences:** how much, what it is worth, and room for the reason. A number can be put right after it was handed in, and the first number stays on record. The reason may be left empty.
- **Finishing:** only someone with full control. The stock then is what was counted, and the ledger says so. What lies before the count cannot be changed any more. A count can be taken back with a reason, as long as the same items were not counted again.
- **Writing off:** spoilt, expired, broken, lost, stolen or not needed, with what happened, what becomes of it, and the disposal committee from the settings. The storekeeper writes it down. It leaves the stock when someone with full control agrees.
- **Papers:** the count (`SCT-2026-000001`), the sheet to count with, and the disposal certificate (`WOF-2026-000001`), each with room to sign.
- **Reports:** "Stock counts", "Written off" and "Handing over the store", on screen, on paper and in Excel. The handover sheet lists everything in the store with its value and the day it was last counted, then what is not finished: orders still to come, requests, open counts and write-offs that wait.
- **Home** says which count or write-off waits for someone. The page of an item says when it was last counted.
- Also: search, help and the audit log.

**Not as in the plan:**

- The storekeeper may write something off, but it only counts after the head agrees. The plan left all of it to the head, who would then have to type it.
- A write-off agreed by the person who wrote it is allowed, because in a small school the head may do both. The paper shows both names.
- The handover sheet shows the store as it is now, not on an earlier day.
- A count or a write-off changes nothing in the accounts (question 6).
- The count page hides what the app expects, but the storekeeper can still look it up under Stock. So a second person should count along, and the count has room for that name.

**Checked:** 176 checks of the database rules for counting and writing off, among them random use against a slow reckoning by hand, every role, two people at the same moment, and a whole school that is removed. The 114 of requests, 135 of giving out, 123 of deliveries, 284 of stock and 43 of money that goes out again. 92 checks by clicking through it as storekeeper, head of the store, administrator, auditor and teacher, also on a phone, and all those of the earlier steps, of Sports and of Transport. Every page was opened in every role. With 500 items and 20,000 lines of things given out, the whole ledger takes about one second, and so does finishing a count. Nine new printouts, and three that changed because the sample school now has a finished count and a write-off. The 165 others are the same.

**To go live:** after the four updates of steps 1 to 4, also run `supabase/migrations/20270123100000_stores_counts.sql`, before the app is released. If one of the first four is run again later, run this one again after it.

## Step 6: what is done

- **Menu and ration:** each meal with its time, its days, who eats it (all learners, boarders, day scholars or only staff), how many of the staff eat too, and what one person gets. What is counted in kg is typed in grams, litres in millilitres, and a loaf for four people as 1/4. The page shows the week with what each day costs for one, and prints it to hang up. A meal can be copied for another day. One without a day waits until it is chosen, such as for a visiting day.
- **Kitchen:** the meals of the day stand there ticked, with how many learners are here, less those marked absent, and the staff. The app says how many are in no register yet. Every number can be typed over. Below it stands what goes out, in full bags and what is loose, with what is left after it and about what a plate costs. When something is short, it fills in what there is and says so. Other things can be added.
- **One press gives it out** on one issue voucher, which names the meals and for how many. Food can be given out up to seven days ahead, such as for breakfast, or written in for an earlier day. A meal is given out once. When it needs more, "Give more" says so. In a holiday nothing is ticked.
- **The report "Food":** day by day, meal by meal, what was used against the ration, and for how many the food was given out beside how many the app counted. With the cost of a plate, and of a learner who eats every meal of a day. On screen, on paper and in Excel.
- **Overview and Home** show the food of today that is not given out yet.
- Also: help, search and the audit log.

**Not as in the plan:**

- The menu and the ration have a page of their own, in place of a part of Settings. Everyone who sees Stores can read it, and only someone with full control can change it, so that whoever gives out the food does not set the ration.
- The cost of a learner for a day is the cost of one plate of every meal, added up. Boarders and day scholars eat different meals, so dividing the whole by all learners would say nothing.
- What the kitchen gets on an ordinary voucher is in no meal. The report says how much that was, and does not mix it in.
- A ration is a plain amount for each person. There is no other ration for younger learners: make a meal for each, with who eats it typed over.

**Checked:** 113 checks of the database rules for the kitchen, among them every role, the same sent twice, two people at the same moment, the cost shared out to the cent for random vouchers, and a whole school that is removed. The 176 of counting, 114 of requests, 135 of giving out, 123 of deliveries, 284 of stock and 43 of money that goes out again. 108 checks by clicking through it as storekeeper, head of the store, administrator, auditor and teacher, also on a phone and a tablet, and all those of the earlier steps, of Sports and of Transport. Every page was opened in every role. 146 checks of the reckoning alone. Six new printouts. The voucher in the saved printouts is now another one, because the first voucher of the sample school became food for two meals. The 176 others are the same.

**To go live:** after the five updates of steps 1 to 5, also run `supabase/migrations/20270124100000_stores_kitchen.sql`, before the app is released. If one of the first five is run again later, run this one again after it.

## Step 7: what is done

- **Asset register:** furniture, computers, machines and the like, with number, kind, room, condition, price, the day it came, from whom, the receipt, the serial number and who answers for it. Several can be written down at once, each with its own number, or as one line with how many there are. The app gives the next number where nobody types one.
- **From Excel:** a list of the app, or one that the school has. It shows what it makes of every row before anything is saved. A number that is known changes that thing.
- **From a delivery:** what is not kept in the store, such as chairs, goes on the register from its goods received note with everything filled in.
- **Moving:** to another room or another person. When only some of many go, they become a line of their own with a new number. Everything that happened to a thing stands in its window.
- **Yearly check:** of the whole school or of one room, with a sheet to take along. "All here, as on the list" fills in a room, and only what differs is changed. Several people can work in it at once. Then it is handed in, and someone with full control finishes it. Only then does the register change: what is missing stands there as missing, until it is found or written off as lost.
- **Writing off** works for the register as for the stock, on the same paper, with the same yes of someone with full control.
- **Reports:** the register by room and by kind, what is broken, missing or not checked for a year, and the inventory of one room to hang up there. The paper to hand over the store has the register too, and a tick takes it away. On screen, on paper and in Excel.
- **Overview and Home** show a check that goes on or waits to be finished, things that are missing, and a register that nobody checked for a year.
- Also: rooms and kinds in Settings, help, search and the audit log.

**Not as in the plan:**

- How many there are, a known price and a known day can be changed only on the same day by whoever typed them, and after that by someone with full control. Otherwise a thing could disappear without a paper.
- The register says what was paid. It does not work out what things lose in value each year, and posts nothing in the accounts.
- Buses stay in Transport, and textbooks in the Library. Neither is copied to the register.

**Checked:** 209 checks of the database rules for the register, among them every role, the same sent twice, two people at the same moment, things that move during a check, random use against a reckoning by hand, and a whole school that is removed. The 113 of the kitchen, 176 of counting, 114 of requests, 135 of giving out, 123 of deliveries, 284 of stock and 43 of money that goes out again. 131 checks by clicking through it as storekeeper, head of the store, administrator, auditor and teacher, also on a phone and a tablet, and all those of the earlier steps, of Sports and of Transport. Every page was opened in every role. With 4,000 lines, the register opens in about a second and a whole check is saved in eight. Nine new printouts. The sample of written-off goods has one more paper, and the 182 other printouts are the same.

**To go live:** after the six updates of steps 1 to 6, also run `supabase/migrations/20270125100000_stores_assets.sql`, before the app is released. If one of the first six is run again later, run this one again after it.

## Step 8: what is done

**A uniform that the family pays for.** An item can have a price for families. When it is given to a learner, what the family pays stands on the line, and the storekeeper can change or clear it. It can be added to a voucher later too. Nothing is charged by that: Finance has a new page, Goods and fees, where the bursar puts it on the invoice, sends it back with the reason, or notes that it is paid already. When the voucher is taken back after the charge, Finance is asked to take the charge off.

**Food instead of fees.** A delivery can come from the family of a learner. The storekeeper writes down what came, with a goods received note for the family to sign, and never what it is worth. Under Goods and fees, Finance says what it is worth and counts it as fees, with a receipt that says what was brought. Or Finance says why it does not count, and the store sees that.

**How it is booked.** Such a payment lowers what the learner owes, and is charged to an account that Finance chooses, at first Food & Boarding. Cash, M-PESA and bank do not change. What Finance counted is also what the goods are worth in the store. When the receipt is made void, all of it is undone and the delivery waits again. This rule was proposed here and not yet agreed by a bursar: see question 8.

**Also:** the page of a learner shows both. The start page of Finance says what waits. Payments, statements and receipts say "Goods". Two fee reports now have a column "Received" where they had "Cash Collected", because goods are in it too. The list for Excel has a column "A family pays".

**To go live:** run `supabase/migrations/20270126100000_stores_families.sql` on the live database, then release the app.

**Checked:** 145 checks of the database, with every role, two people at once, the same sent twice and the accounts even. 101 by clicking through the new pages, also on phones. The older tests of Stores, and the printouts: 190 the same, 2 with the new heading, 5 new.

## Questions

**Until they are answered, the plan does what stands in italics.**

1. Is there a stores ledger, a voucher or a goods received note in use now? *If so, put a copy in the project folder, best an empty one. The papers then follow its layout.*
2. What does the store hold, and is it one store or several? *All the kinds above. Each school names its own stores.*
3. May one order have several bills? *Yes, one for each delivery.*
4. May a bill be paid before the goods are accepted? *Yes, but Finance says so. The Ministry's manual expects the received note first, so a school can make it a rule in the settings.*
5. Who finishes a stock count? *The head, not the storekeeper.*
6. Should what is left in the store go into the final accounts? *No. A report gives the figure to the accountant.*
7. Must someone approve before goods are given out? *Not in the app. Whoever takes them signs the voucher.*
8. Is step 8 wanted: uniforms charged to fees, and food brought instead of fees? *Decide after step 3. Food instead of fees is money without cash, so the bursar must agree on how it is booked.*
9. Are the kitchen (step 6) and the asset register (step 7) wanted? *Both, at the end, so that they can be moved or dropped.*
