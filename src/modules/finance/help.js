export const pages = {
  finance: {
    what: 'What was charged, what came in and what is still owed this year.',
    tips: ['Press a figure to see what it is made of.', '“Still owed” goes by invoices. Fee balances also has the terms that are still to come.'],
  },
  'finance-learner': {
    what: 'The fees of one learner: what was charged, what was paid and what is still owed.',
    tips: ['To call about the fees, the phone number is under the name.', 'The rest of what the school knows about a learner is in People.'],
  },
  fees: {
    what: 'What each learner was charged, has paid and still owes. Press a learner to see how it is made up.',
    steps: ['Choose a class, or type a name.', 'Press Pay to record a payment.', 'Press the name to see the fees term by term, or to print a statement.'],
    tips: ['“Most owed” puts those who owe the most first.', 'Parents see their receipts in the parent portal.'],
  },
  'fee-invoices': {
    what: 'Every bill of the year. An invoice is made from the fee structure.',
    steps: ['Press Make invoices.', 'Choose the term, and the whole school or a class.', 'Look at how many learners are billed and how much, then make them.', 'Press a name to add a charge, give a discount or cancel the invoice.'],
    tips: ['Nobody is billed twice for the same term.', 'A balance from before goes on the next invoice, once.', 'When you cancel an invoice, the money on it goes to the learner’s other invoices, or waits for the next one.'],
  },
  'fee-payments': {
    what: 'Every fee payment of the year, the latest first.',
    steps: ['Find the payment by name, admission number or reference.', 'Press Receipt to see it or print it again.'],
    tips: ['To record a payment, press Pay beside the learner in Fee balances.', 'To take back a payment that was typed wrong, press Receipt, then Void the payment. It stays in the list.'],
  },
  'fee-discounts': {
    what: 'Discounts, waivers and bursaries, and the sponsors who give them.',
    steps: ['Add a sponsor once.', 'Give a bursary to a learner.', 'It goes on the statement and lowers the balance.'],
    tips: ['A discount is taken off an invoice, so the learner needs one first.'],
  },
  'fee-student-charges': {
    what: 'Learners who pay something else than their class: more, less or nothing for a votehead.',
    steps: ['Press Change the fees of a learner, and find them.', 'Type the amounts for each term. 0 means that they do not pay it.', 'Save.'],
    tips: ['What you leave as it is goes along when the fee structure changes.'],
  },
  'fee-categories': {
    what: 'Who pays the ordinary fees of their class, and who the fees of a special category.',
    steps: ['Find the learner, or show a class.', 'Press the pencil, or Change all for everyone in the list.', 'Choose the category and save.'],
    tips: ['Categories and their prices are made in Fee structure.'],
  },
  'fee-opening-balances': {
    what: 'What learners owed, or had paid ahead, before the school used this app.',
    steps: ['Choose the votehead, and how the balances count.', 'Type the amounts, or bring them in from Excel.', 'Press Save the balances.'],
    tips: ['Type a minus for what was paid ahead, such as -1500.', 'You can go from class to class before you save.'],
  },
  'fee-lost-books': {
    what: 'Lost library books that a family pays for. The Library asks for it here, and you put it on the invoice.',
    steps: ['Look at the amount. It is what a new copy costs, and you can change it.', 'Tick the books, and press “Charge”.', 'Is it not right to charge it? Press the name, and send it back to the Library with the reason.'],
    tips: ['Each book is a line of its own on the invoice of this term. A learner without an invoice for this term gets one first, in Invoices.', 'A book that is found after it was charged comes under “Found again”. Take the charge off there. What was paid for it stays with the learner.', 'Did they pay in cash at the library? Press the name and choose “It is paid already”. The app then only notes it, so record the money itself where it belongs.'],
  },
  'fee-sports': {
    what: 'What a sport costs a learner for a term, and sports kit that a family pays for. You put both on the invoices.',
    steps: ['Under “Sport fees”, choose the term and the sport, type the amount and save it.', 'Press “Tick all”, look down the list, then press Charge.', 'Under “Lost kit”, look at what Sports asks for, tick it, and press Charge.'],
    tips: ['Someone does not pay, such as a scholarship holder? Tick them, press “Does not pay” and say why.', 'A learner without an invoice for the term gets one first, in Invoices.', 'Nobody is charged the same fee twice. When an invoice is cancelled, the fee waits to be charged again.', '“Take it off” takes the line from the invoice. What was paid for it stays with the learner.'],
  },
  'fee-bus': {
    what: 'The fare of everyone who has a seat on a school bus. Transport says who rides and from which stop, and you put it on the invoices.',
    steps: ['Under “Prices”, look at what each stop costs in this term, or type it.', 'Under “Charge”, press “Tick all”, look down the list, then press Charge.', 'Choose “Not paid in full” under “Show” to see who still has to pay.'],
    tips: [
      'Someone who joined in the middle of the term? Tick only them, press “Another amount” and say why. The app does not guess it.', 'Someone does not pay? Tick them, press “Does not pay” and say why.', 'A learner without an invoice for the term gets one first, in Invoices.',
      '“Rides another way now” means that Transport changed their stop, or took them off the bus, after they were charged. Press Change, and give the new amount or leave the old one.',
      '“Pays already” means that their invoice has something for transport from your fee structure. Use one of the two, not both.',
    ],
  },
  'fee-stores': {
    what: 'What families pay for from the store, such as a uniform, and food that they bring instead of fees.',
    steps: ['Under “To put on invoices”, look at the amounts, tick them, and press “Charge”.', 'Under “Brought instead of fees”, press “Decide” beside a family.', 'Type what it is worth, choose what it is booked as, and press “Count it as fees”. The family gets a receipt.'],
    tips: [
      'The storekeeper says what a family pays and writes down what came. Only Finance puts it on an invoice or counts it as fees.', 'Goods are no money. They lower what the learner owes, and stand in the accounts as food or another cost. Cash and bank stay as they are.',
      'Agree with the board on the price of a bag at the start of the term, so that every family gets the same.', 'Does it not count, such as a gift? Say why. The storekeeper sees it. You can still count it later.', 'Was a wrong amount typed? Open the receipt and make the payment void. What came then waits here again.',
    ],
  },
  'pocket-money': {
    what: 'Money kept for learners. It never mixes with school fees.',
    steps: ['Find the learner, and press their name.', 'Press “Put money in” or “Give money out”.', 'Press Print if the parent asks for a statement.'],
    tips: ['Something recorded by mistake? Open the learner and press Void beside it.'],
  },
  suppliers: {
    what: 'What the school buys and owes. A bill counts as spending from its own day, not from the day it is paid.',
    steps: ['Add the supplier.', 'Record the bill when it comes. With an order, open the order and press “The bill came”.', 'Record the payment when it is made, and print its voucher.'],
    tips: ['Something small that is paid at once goes under Petty cash.', 'When the store asks for something, it stands at the top of Orders. Press “Make an order”, and the items and the last prices are filled in.', 'Money that you pay ahead is used for the next bill.', 'Nothing is deleted. Open it and make it void.'],
  },
  payroll: {
    what: 'Salaries, with PAYE, NSSF, SHIF and Housing Levy worked out for you.',
    steps: ['Under Employees, set up what each is paid.', 'Under “Payroll of a month”, press “Work it out” and look at it.', 'Approve it. From then on it cannot change.', 'Pay the salaries at the bank, then press “Record that it is paid”.', 'Under “Tax and funds”, record what you pay to KRA, NSSF and SHA.'],
    tips: ['Only people with full control of Finance can open this page.'],
  },
  banking: {
    what: 'The accounts where the school’s money is, with a cashbook for each.',
    steps: ['Add the accounts of the school, and choose where the fees go.', 'Press “Move money” after money was moved from one to another.', 'Choose an account and dates to see its cashbook.'],
    tips: ['Compare the cashbook with the statement of the bank every month.'],
  },
  'fee-reports': {
    what: 'Collections, arrears, receipts and more for one year.',
    steps: ['Choose a report and the year.', 'Choose a class or a term, if you want less.', 'Press Print, or Excel for a file.'],
    tips: ['Press the name of a learner to see their fees. Back brings you to the same report.', 'Payments of a day has every payment of that day, also those for another year.'],
  },
  'final-accounts': {
    what: 'The books of the whole school. Every fee, bill, salary and voucher is in them.',
    steps: ['Choose a statement and its year, or other days.', 'Press the name of an account to see its entries.', 'When everything of a year is in, close it under End of the year.'],
    tips: ['Only an administrator can close a year or lock the books. A closed year can be opened again for a correction.', 'Entries by hand are for what the app does not record by itself. A wrong one is taken back with a second one.'],
  },
  'fee-audit': {
    what: 'Every change to a money record: who made it, and what was there before.',
    steps: ['Choose what kind of record, who made the change, or the days.', 'Press a line to see what was there before and after.'],
    tips: ['Nothing can be changed or removed here.', 'What is about salaries shows only to those who may open Payroll.'],
  },
  'fees-structure': {
    what: 'What each class pays each term, item by item. Invoices and balances are worked out from it.',
    steps: ['Under Voteheads, add what you charge for: tuition, boarding, lunch and so on.', 'Choose a class, type the amounts of each term, and save.', 'Copy them to the classes that pay the same.'],
    tips: ['Under What is paid by, set another price for some learners, such as staff children. Choose the learners in Fee categories.', 'Make a class a draft while you are not sure yet: nobody is charged by it until you publish it.', 'A votehead for boarders only is charged only to boarders.'],
  },
  'fee-settings': {
    what: 'How a payment is shared out over what a learner owes, the working year and term, receipt numbers, and the list of accounts.',
    tips: ['Each choice is saved at once, and counts from then on.', 'Set the term when a new one begins. A balance from before that is not on an invoice yet goes on the next one of that term.'],
  },
};

export const articles = [
  {
    id: 'record-payment', page: 'fees', title: 'Record a payment and print the receipt',
    keywords: 'payment receipt record receive pay mpesa cash bank fees paid print',
    what: 'It lowers what the learner owes, and makes a receipt.',
    steps: ['Open Fee balances, under Finance, and find the learner.', 'Press Pay, and fill in the amount, how it was paid, and the reference.', 'Save, then print the receipt.'],
    tips: ['Faster: search for the learner at the top of the page, and press Record a payment on their page.', 'Parents can print their own receipts in the parent portal.'],
  },
  {
    id: 'find-receipt', page: 'fee-payments', title: 'Print a receipt again',
    keywords: 'receipt print again reprint copy lost find payment mpesa code number',
    what: 'A receipt can be printed as often as you need.',
    steps: ['Press Ctrl K and type the receipt number or the M-PESA code.', 'Press the receipt, then Print.'],
  },
  {
    id: 'invoicing', page: 'fee-invoices', title: 'Send invoices for a term',
    keywords: 'invoice bill generate students term charge fees management invoices',
    what: 'Learners have a balance once they are invoiced.',
    steps: ['Open Invoices, under Finance, and press Make invoices.', 'Choose the term, and the whole school or a class.', 'Look at how many learners are billed and how much, then make them.'],
    tips: ['Publish the fee structure first.'],
  },
  {
    id: 'fee-structure', page: 'fees-structure', title: 'Build the fee structure',
    keywords: 'fee structure votehead amount grade term publish set up fees tuition boarding',
    what: 'What each class pays each term. Invoices and balances come from it.',
    steps: ['Open Fee structure, under Finance.', 'Under Voteheads, add what you charge for: tuition, boarding, lunch and so on.', 'Under What each class pays, choose a class, type the amounts, and save.', 'Copy them to the classes that pay the same.'],
    tips: ['A votehead for boarders only is charged only to boarders.'],
  },
  {
    id: 'bursary', page: 'fee-discounts', title: 'Give a bursary, discount or waiver',
    keywords: 'bursary discount waiver concession sponsor reduce fees scholarship cdf',
    what: 'It lowers what a learner owes and shows on their statement.',
    steps: ['Open Discounts and bursaries, under Finance.', 'Add the sponsor if they are new.', 'Choose the learner and the amount.'],
  },
  {
    id: 'sport-fee', page: 'fee-sports', title: 'Charge a fee for a sport',
    keywords: 'sport sports fee swimming squad team charge athlete levy term scholarship lost kit jersey',
    what: 'It becomes a line on the invoice of each athlete you choose.',
    steps: ['Make the invoices of the term first.', 'Open Sports charges, under Finance, and choose the sport.', 'Type the amount for the term and save the fee.', 'Press “Tick all”, take out whoever should not pay, and press Charge.'],
    tips: ['Someone with a sports scholarship is marked in the list. Tick them and press “Does not pay”.'],
  },
  {
    id: 'payroll', page: 'payroll', title: 'Run payroll',
    keywords: 'payroll salary staff pay paye nssf shif housing levy p9 payslip statutory',
    what: 'PAYE, NSSF, SHIF and Housing Levy are worked out for you.',
    steps: ['Open Payroll, under Finance.', 'Under Employees, set up what each is paid.', 'Under “Payroll of a month”, press “Work it out”. Look at it, then approve it.', 'Pay the salaries at the bank, and press “Record that it is paid”.', 'Press a name to print the payslip.'],
    tips: ['Only people with full control of Finance can open it.'],
  },
];
