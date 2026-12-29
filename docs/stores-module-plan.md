# Plan: Stores (Phase 7, second module)

**Status:** a plan, set aside on 27 December 2026: Sports is built first. Nothing of it is built.
**For:** the owner, who decides, and whoever builds it.
**Belongs to:** [app-redesign-plan.md](app-redesign-plan.md). Its rules for every phase, and "How a module plugs in", hold here too.
**Made from:** how suppliers, orders and bills work in the app today, the Stores pages drawn in the preview, and the public procurement manual for schools. **Not yet from a school's own stores records.** A ledger or a form in use now can change the layout of the papers (question 1).

## In short

- Stores knows **what the school holds, where it came from and who got it**. Stock is worked out from what came in and went out, so nobody types it.
- It joins onto Finance. Order, delivery, bill and payment can be followed as one line. The accounts are still written by the bill, as now.
- It says how many days each thing will last, so that the storekeeper asks to order before it runs out.
- The kitchen is part of it: what to give out for today's meals, and what food costs for each learner a day.
- Built in seven steps. After step 3 the store can run every day.

## The path of a delivery

| | What happens | Who | Where | Paper |
|---|---|---|---|---|
| 1 | Something is running low: ask to order | Storekeeper | Stores | Request to order |
| 2 | Order it | Bursar | Finance | Local purchase order, as now |
| 3 | Check it and take it in | Storekeeper, with the inspection committee | Stores | Goods received note |
| 4 | Enter the bill and pay | Bursar | Finance | Payment voucher, as now |
| 5 | Give it out | Storekeeper. Whoever takes it signs | Stores | Issue voucher |
| 6 | Count what is left | Storekeeper. The head confirms | Stores | Count sheet and report |

## What a school is expected to keep

From the [procurement manual for schools](https://educationnewshub.co.ke/procurement-tendering-manual-for-schools-and-colleges/), read from a copy on a news site.

| The manual asks for | In the app |
|---|---|
| A goods received note: goods checked against the order and the delivery note, for how many and how good | Step 2 |
| An inspection and acceptance committee of a chairman and at least two others. No payment before its certificate | Step 2: their names and room to sign on the note. Finance says so when a bill is paid before the goods are accepted (question 3) |
| One register for things that are used up, and one for things that stay | Steps 1 and 7 |
| A stores ledger: date, delivery note number, received, unit cost, total, date issued, to whom, issued, balance, comments | Step 1, with these columns |
| A numbered requisition and issue voucher | Step 3 |
| The oldest given out first | Used to work out value and what expires soon |
| Stock taking from time to time, and a look into what is missing | Step 5 |
| A register of assets: tag number, place, condition | Step 7 |
| Unusable things disposed of on a committee's advice | Step 5 records it |

**Not checked:** the manual was written under the law of 2005. The law in force is the Public Procurement and Asset Disposal Act, 2015, with its Regulations of 2020. Their text could not be opened, and neither could the Ministry's manual on school funds. Before a school relies on these papers, someone who audits schools should look at them.

## The reports

All on screen, on paper and in Excel.

1. **What is in store:** how much of each thing, its value, how many days it lasts, what is low and what expires soon.
2. **Stores ledger** of one item, in the columns above.
3. **Deliveries,** by supplier and date, beside the order and the bill.
4. **Given out,** by place, person, class, learner or item, for any days.
5. **To order:** everything that is low, with how much is used and what it last cost.
6. **Stock count:** the differences, and who confirmed them.
7. **Written off and disposed of.**
8. **Food:** what was used against the ration, and the cost for each learner a day.
9. **Asset register,** by room and by kind.

## How it works

### Items

- An item has a name, a kind (food, stationery, cleaning, laboratory, boarding, sport, tools, or one that the school adds), the unit it is given out in (kg, litres, pieces), how it comes (1 bag = 90 kg), the level at which to order, the expense account for its bills, and whether it expires.
- What is in the store on the first day is counted once and typed, or brought in from Excel.
- Quantities can have decimals. A price that is not known is a dash, never 0.

### Taking in a delivery

- From a supplier with an order or without one, bought with petty cash, from the school's farm, or given by parents or others.
- Choose the order and its lines fill in. Type what came. Less is fine: the order shows what is still to come. More is pointed out. What is refused is written down with the reason.
- The delivery note number, the day and, where it matters, the expiry date.
- It does not touch the accounts. The bill does that, as now. The order and the bill show what has arrived.

### Giving out

- To a place (kitchen, boarding, laboratory, office), a member of staff, a class or a learner.
- Several items on one voucher, never more than is there. An earlier day can be chosen, so that yesterday's can be written in.
- A mistake is not rubbed out. It is taken back with a reason, and both stay on record.
- Goods can also go back to the supplier, with the reason.

### Running low

- **Days left** is what is there, divided by what was used a day in the last weeks of use. For a new item the app shows only the level at which to order.
- **Ask to order:** the storekeeper ticks what is low. The bursar finds the request in Finance, chooses the supplier and makes it an order, with the items and the last prices filled in.
- A school that does not use Finance here prints the request and orders as it does now.

### Counting and writing off

- As in the Library: type how many there are, look at the differences, finish. Nothing changes until someone with full control finishes.
- Spoilt, expired and lost things are written off with a reason and who decided.

### The kitchen

- The school types its menu and ration once: for each meal, what goes into it and how much for one learner.
- Each morning the app works out what to give out for the number who eat: the boarders, less those marked absent, or a number typed. The storekeeper changes what is different and gives it out with one press.

### Things that stay

- Furniture, computers, equipment and the like. Each has its own number, place, condition and value, as a Library book has.
- Once a year they are checked room by room. Textbooks stay in the Library.

### What the stock is worth

What is left is valued at what was paid for it, taking the oldest as used first. It is a report. It is not posted in the accounts (question 6).

## Pages

One item in the department bar, teal, as in the preview. Every page works on a phone.

| Menu | Page | What it is for |
|---|---|---|
| | Overview | What is running low, what is on order, what waits for someone |
| Every day | Stock | Every item: how much, how many days, its ledger. Add, change, or bring in from Excel |
| | Deliveries | Take one in, and every goods received note |
| | Give out | Vouchers, and what was given today |
| | Kitchen | Today's food |
| Buying | Orders | Ask to order, what is on order and what has arrived |
| Checking | Stock count | Count the store |
| | Asset register | Things that stay |
| Reports | Stores reports | The list above |
| Set up | Stores settings | Kinds, units, places that take things, menu and ration |

It also adds to pages that exist:

- **Finance, Suppliers and bills:** a line of an order or a bill can be an item of the store, which puts it in the right account. Requests to order wait here.
- **Home:** things running low, deliveries expected, a count that waits to be finished.
- **A learner's page:** what the store gave them, such as a uniform.
- **Search, help, the setup guide and the audit log.**

## Who may do what

| Level | May |
|---|---|
| No access | |
| View | See items, deliveries, what was given out, and the reports |
| Work in it | Also add items, take in deliveries, give out, count, and ask to order |
| Full control | Also finish a count, write off, change what was there at the start, stop using an item, and settings |

- **New role: Storekeeper,** who works in Stores and has no other department. Not full control, so that whoever keeps the store does not sign off their own shortages.
- Bursar and accountant: View, and they turn requests into orders in Finance. Auditor: View. The administrator has everything. Everyone else: No access. A school can change all of this.
- The storekeeper sees the names of suppliers and their orders, but not bills, payments, or suppliers' bank and M-PESA numbers.
- Cooks and teachers need no sign-in: they sign the voucher.

## What the app does not know yet

| Missing | What the plan does |
|---|---|
| What an item is. Lines of orders and bills are plain text | A list of items. A line may pick one. Old lines stay as they are |
| Which places take things | A short list in the settings |
| What the school holds today | Counted once at the start |
| The menu and the ration | Typed once, in step 6 |

Who boards and who is absent, the app knows already.

## Under the hood

For the builder.

- One migration for each step. Department `stores`, off until switched on, and offered to new schools in `PARTS` in `SchoolForm.jsx`. Abilities `stores.see`, `stores.edit`, `stores.setup`, with rows for `access_levels` and `role_levels`.
- Tables, all with `school_id` and access rules: `store_items`, `store_places`, `store_moves` (every change of stock), `store_deliveries`, `store_issues`, `store_requests` and `store_counts`, each with its lines, `store_meals` with their lines, and `store_assets`. Lines of orders and bills get an item, which may be empty.
- The database keeps the rules. Changes go only through functions that check the ability. Stock is the sum of the moves and never below zero on any day. Giving out locks the item, so two people cannot give the last bag twice. Every request carries an id from the browser, so nothing is done twice. What has history is not deleted.
- The work is on a branch of its own. Nothing is pushed without a yes, because `main` puts the app live on all four addresses.
- The live database is not quite what the migrations make. Every migration is rehearsed on a copy of its structure first.

## Steps

Each step is one commit, after the owner has seen it.

| Step | What | Can be used for |
|---|---|---|
| 1. Stock | Department, Storekeeper, items, Excel, first count, ledger | Knowing what is there |
| 2. Deliveries | Take in against an order or without one, goods received note, Finance shows what arrived | Checking before paying |
| 3. Giving out | Vouchers, taking back, reports of what was used, Home | Running the store every day |
| 4. Running low | Days left, requests, orders made from them | Not running out |
| 5. Counting | Stock count, write-off, disposal | The auditor |
| 6. Kitchen | Menu, ration, today's food, cost for each learner | The food bill |
| 7. Assets | Register of things that stay, yearly check | The school's property |

**How each step is checked,** as for the Library:

- On a throwaway database: every role, two people at once, the same sent twice, and that the accounts of Finance do not change.
- Every page by clicking through it, also on a phone.
- The print check. The printouts that are there now stay the same.
- At a release: a copy of the data first, then a rehearsal, then the live database.

**Not in this plan:** tenders and quotations, barcode labels for goods, more than one store with transfers between them, selling to families and charging it to fees, fuel for vehicles (that is Transport), and staff asking for things from their own phones.

## Questions

**Answered for now with what the plan recommends.**

1. Is there a stores ledger, a voucher or a goods received note in use now? *If so, put a copy in the project folder, best an empty one. The papers then follow its layout.*
2. What does the store hold? *All the kinds above. Each school names its own.*
3. May a bill be paid before the goods are accepted? *Yes, but Finance says so.*
4. Must someone approve a request before goods are given out? *Not in the app. Whoever takes them signs the voucher.*
5. Who finishes a stock count? *The head, not the storekeeper.*
6. Should what is left in the store go into the final accounts? *No. A report gives the figure to the accountant.*
7. Are the kitchen (step 6) and the asset register (step 7) wanted? *Both, at the end, so that they can be moved or dropped.*
