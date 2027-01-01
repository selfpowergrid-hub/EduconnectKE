export const pages = {
  stores: {
    what: 'How much there is in the store and how long it lasts, what expires soon, what is on its way, and what went out today.',
    tips: ['Press a figure to see which items it is about.', 'Press an item to see its ledger.', 'How long a thing lasts is reckoned from what was used in the last four weeks of school. Holidays do not count. For a new item the app says nothing until it has been given out for two weeks.'],
  },
  'stores-stock': {
    what: 'Everything that the school keeps, with how much there is. Nobody types the stock: it follows from what was counted, and from what came in and went out.',
    steps: ['Press “Add an item”, or “From Excel” for a whole list.', 'Say what it is counted in, such as kg, and how it comes, such as a bag of 90 kg.', 'Type how much there is now, or count everything later in one go.'],
    tips: [
      'Give an item a level at which to order. It then shows as running low in time. Without one, it is low when it lasts for less than a week.', 'With full bags and what is loose, you need not reckon in your head: 12 bags and 30 kg.',
      'In Excel, “12 bags 30 kg” is understood too.', 'A price that nobody knows stays empty. It is then not in the value, and the page says so.',
    ],
  },
  'stores-item': {
    what: 'One item: how much there is, what it is worth, and its ledger.',
    tips: [
      'A mistake in the first count can be corrected on the same day by whoever typed it. After that it takes someone with full control.',
      'An item that was added by mistake can be removed by someone with full control. One that is not bought any more is stopped: its ledger stays.', 'Print the ledger for the auditor. It has the columns of a stores ledger.',
    ],
  },
  'stores-deliveries': {
    what: 'Orders that are on their way, and everything that came in. Each delivery gets a goods received note with its own number.',
    steps: ['Press “Take it in” beside the order, or “Take in a delivery” when there was no order.', 'Count or weigh what came, with the committee beside you, and type it.', 'Tick what is rejected, say how much and why, and send that back with the supplier.', 'Tick who inspected it, save, and print the note to sign.'],
    tips: [
      'Type what you counted, not what the delivery note says. When less came than was ordered, the rest stays on its way.', 'The first time, the app asks what a line of the order is in the store. It keeps that for the next delivery.',
      'When a family brings maize, beans or firewood instead of fees, choose “From a family, instead of fees” and the learner. Finance then says what it is worth. Nobody has to send a paper.',
      'A mistake can be taken back on the same day by whoever typed it. After that it takes someone with full control. Then press “Enter it again”.', 'What is not kept in the store, such as desks for a class, can be on the note too.',
    ],
  },
  'stores-give': {
    what: 'Everything that left the store, and who got it. Each time gets an issue voucher with its own number.',
    steps: ['Press “Give out”, and choose who gets it: the kitchen or another place, a member of staff, a class, a learner, a bus or Sports.', 'Choose the items, and type how much. The app shows what is left after it.', 'Type who takes it, and save.', 'Print the voucher, and let whoever takes the goods sign it.'],
    tips: [
      'For a learner, such as with a uniform, type what the family pays. Finance then puts it on the invoice. Forgotten? Open the voucher and press “What the family pays”.',
      'If you keep a signed book, type the page of the book in place of printing.', 'Yesterday’s can still be written in: choose the day.', 'For food, use Kitchen: it works out how much is needed.', 'For other things that go out often, open the last voucher and press “Give the same again”.',
      'A mistake can be taken back on the same day by whoever typed it. After that it takes someone with full control.', 'For Sports, say what a thing is there. It is then added to the kit of Sports.', 'What goes back to a supplier begins at its delivery: open it under Deliveries and press “Some goes back”.',
    ],
  },
  'stores-kitchen': {
    what: 'The food of a day. The app knows the menu and how many learners are here, and works out how much the kitchen needs.',
    steps: ['Choose the day. Food for breakfast can be given out the evening before: choose the next day.', 'Look at how many eat, and type another number when you know better.', 'Look at what goes out. Type over it when you weigh out more or less.', 'Press “Give it out”, print the voucher, and let the cook sign it.'],
    tips: [
      'Whoever is marked absent in the register of the class is not counted. Until the register is taken, everyone counts as here.', 'When a meal needs more later in the day, press “Give more” beside it.', 'When something is short, the app fills in what there is. Add what the cook uses in its place under “Something else too”.',
      'A mistake is taken back from its voucher. The meal then waits again.', 'The menu and the ration are under “Menu and ration”. Someone with full control, such as the head, writes them.',
    ],
  },
  'stores-orders': {
    what: 'What is running low and was asked for, and what is ordered and on its way.',
    steps: ['Press “Ask to order”.', 'Choose for how long it should be enough, and tick what is to be bought. The app fills in how much is missing.', 'Change the amounts as you like, and press “Ask for them”.', 'Whoever makes the orders finds the request in Finance, under Suppliers and bills. Or print it.'],
    tips: ['What is on its way or was asked for already is taken off what is missing.', 'A request can become several orders, one for each supplier. Open it to see what became of each item.', 'When something was bought another way, open the request and press “Nothing more is needed”.', 'The end of the term comes from the term dates in Settings.'],
  },
  'stores-first-count': {
    what: 'Every item that is not counted yet. This is done once, on the day that the store moves into the app.',
    steps: ['Print the sheet, and count with someone beside you.', 'Type what you counted, and the price when you know it.', 'Press Save. You can save a part and go on later.'],
    tips: ['Type 0 when there is none. An empty box means: not counted yet.', 'Choose the day on which you counted, when that was not today.'],
  },
  'stores-counts': {
    what: 'Every stock count: those that go on, and those that are over with what they found.',
    steps: ['Press “Start a count”, and choose everything, one kind or one store.', 'Print the sheet, and count with someone beside you.', 'Type what you counted, save, and press “The numbers are in”.', 'Someone with full control, such as the head, looks at what differs and finishes it.'],
    tips: ['Count at the end of each term, and a store that matters more often, such as the food store each month.', 'The app shows what it expects only when the numbers are in. So whoever counts types what is there, and not what should be there.', 'An item can be in one count at a time.'],
  },
  'stores-count': {
    what: 'One stock count, from the first number to what it found.',
    tips: [
      'Save what you counted before anything goes in or out. What is given out after that is not missed.', 'Type 0 when there is none. What stays empty is not counted, and keeps its stock.',
      'When a voucher was forgotten, type it in under Give out before the count is finished. The difference is then gone by itself.', 'When the numbers are in, press the pencil to say why something differs or to put a number right. The paper shows what was typed first.',
      'Nothing changes in the stock until the count is finished. After that, what came in and went out before it cannot be changed. Someone with full control can take the count back.', 'What is missing costs what was paid for it. What there is more comes in at the last price. It is a report, and is not booked in the accounts.',
    ],
  },
  'stores-write-offs': {
    what: 'What can no longer be used or is no longer there, why, and who decided it.',
    steps: ['Press “Write something off”, and say why and what happens to it.', 'Choose the items, and type how much.', 'Type who decided it, save, and print the paper to sign.', 'Someone with full control, such as the head, opens it and presses “Agree to it”. Then it leaves the stock.'],
    tips: ['Things on the asset register, such as broken chairs, are written off here too: choose “On the asset register”.', 'For what is sold, type who valued it, what it was sold for, and the receipt. The money itself is received in Finance.', 'Things that went bad soon after they came go back to the supplier: open the delivery and press “Some goes back”.', 'When you do not know why something is gone, count the store: the count finds it.', 'A mistake can be taken back. Its goods are then in the stock again.'],
  },
  'stores-assets': {
    what: 'Everything that stays at the school: where it is, how it is, when it came and what it cost. Each thing has a number of its own. Many of one kind, such as desks, can be one line with how many there are.',
    steps: ['Press “Add”, and say what it is, its kind and its room.', 'For many at once, type how many, and say whether each has its own number or all are on one line.', 'Save, and paint or stick the number on it.', 'For a whole list, press “From Excel”.'],
    tips: [
      'Open a thing to move it to another room, to change it, or to write it off. What happened to it stands there too.', 'When some of many go to another room, they become a line of their own with a new number.', 'Choose a room and press Print: that is the inventory to hang up there.',
      'How many there are, the price and the day can be changed on the same day by whoever typed them. After that it takes someone with full control. So nothing disappears without a paper.', 'Something from a delivery goes on the register from its goods received note: open it, and press “Put it on the asset register”.', 'Textbooks are in the Library and buses in Transport.',
    ],
  },
  'stores-asset-checks': {
    what: 'Every check of the asset register: those that go on, and those that are over with what they found. The Ministry asks for one every year.',
    steps: ['Press “Start a check”, and choose the whole school or one room.', 'Print the sheet, and go from room to room with someone beside you.', 'Type what you found, save, and press “We have been everywhere”.', 'Someone with full control, such as the head, looks at what differs and finishes it.'],
    tips: ['Check one room when its teacher leaves or someone else takes it over.', 'Several people can work in one check at once, each in another room.'],
  },
  'stores-asset-check': {
    what: 'One check of the asset register, room by room.',
    tips: [
      'Press “All here, as on the list” when a room is complete, and change only what is not. Nothing is saved before you press Save.', 'When something stands in another room now, move it in the register. It then shows in that room here too.',
      'What is not on the list at all is added to the register.', 'Nothing changes in the register until the check is finished. What is missing then stands there as missing, until it is found or written off as lost.', 'A finished check stays. What is wrong afterwards is put right in the register.',
    ],
  },
  'stores-reports': {
    what: 'What was in store at the end of any day, what is to be ordered, what came in, what went out and what it cost, what the food cost, what counts found, what was written off, the stores ledger of one item or of all, the asset register, and the paper to hand over the store.',
    tips: ['Choose a kind or a store to see only a part.', '“To order” has everything that is low or does not last until the end of the term, with what is missing and what it cost the last time.', '“Handing over the store” is for the day on which a new head or storekeeper takes over. It has room for what you find together, and for both to sign.', 'Under “Given out”, choose “By who got it” to see what the kitchen or a class used.', 'The value is what was paid, with the oldest used first. It is a report, and is not booked in the accounts.', 'Press an item in the ledger to see every line of it.', '“Asset register” is there by room and by kind. Choose one room for the inventory to hang up there.'],
  },
  'stores-menu': {
    what: 'What is eaten on each day of the week, who eats it, and how much one person gets. It is written once, and changed when the menu changes.',
    steps: ['Press “Add a meal”, and say when it is eaten and what there is.', 'Say who eats it: all learners, boarders, day scholars or only staff, and how many of the staff eat too.', 'Tick the days.', 'Type what one person gets of each thing, such as 150 g of maize.'],
    tips: ['For another day with almost the same food, press the button to copy a meal, and change what differs.', 'For a loaf that four people share, type 1/4.', 'A meal without a day waits in the list. It can be chosen in Kitchen when it is needed, such as for a visiting day.', 'Print the menu, let the head sign it, and hang it up in the kitchen.'],
  },
  'stores-settings': {
    what: 'The names of your stores, shelves and rooms and of the kinds of things, the places that take things, and who inspects what comes in.',
    tips: ['With the rule for bills on, Finance cannot put a bill in the books before its goods are accepted.', 'A new name shows on every item at once.', 'A store or a kind can be removed when nothing is in it, and a place when it got nothing yet.'],
  },
};

export const articles = [
  {
    id: 'stores-start', page: 'stores-stock', title: 'Begin with the store',
    keywords: 'start begin first new store stock opening balance excel import count storekeeper',
    what: 'From an empty list to a store that the app knows.',
    steps: [
      'Choose a day when little is in the store, such as in a holiday.',
      'In Stock, press “From Excel” and get the list to fill in, or add the items one by one.',
      'Print the sheet to count with under “Count them”, and count with someone beside you.',
      'Type what you counted, and save.',
      'Keep the old ledger beside the app for a month. When both agree, the old one can stop.',
    ],
  },
  {
    id: 'stores-keeper', page: 'stores', title: 'Give the storekeeper a sign-in',
    keywords: 'role access storekeeper user permission full control sign in store clerk',
    what: 'So that whoever keeps the store works in the app, and in nothing else.',
    steps: ['In Settings, Users and access, give the person a sign-in with the role “Storekeeper”.', 'They sign in, and Stores opens.'],
    tips: ['A storekeeper adds items and counts them. Changing a count of an earlier day takes someone with full control, such as the head. So nobody signs off their own mistakes.', 'The bursar, the accountant and the auditor can look at everything in Stores.'],
  },
  {
    id: 'stores-ask', page: 'stores-orders', title: 'Ask to order what is running low',
    keywords: 'request requisition order low running out ask bursar buy lpo purchase reorder term',
    what: 'So that things are bought in time, and nobody has to carry a list to the office.',
    steps: ['In Stores, open Orders and press “Ask to order”.', 'Tick what is to be bought, and look at the amounts.', 'Press “Ask for them”.', 'In Finance, under Suppliers and bills, the bursar presses “Make an order”, chooses the supplier and saves it.', 'When it arrives, take it in under Deliveries.'],
    tips: ['If the school does not use Finance here, print the request and order from it. When you have ordered, open it and press “Nothing more is needed”.', 'When an order is cancelled, what was on it waits again.'],
  },
  {
    id: 'stores-delivery', page: 'stores-deliveries', title: 'From an order to the payment',
    keywords: 'delivery order lpo bill invoice pay goods received note grn inspection committee supplier check three way',
    what: 'The order, the goods, the bill and the payment as one line, so that the school pays only for what came.',
    steps: [
      'In Finance, make the order, or make it from what the store asks for. Choose the item from the store list, and how it is bought, such as in bags.',
      'When it arrives, the storekeeper takes it in under Deliveries, with the inspection committee.',
      'When the bill comes, open the order in Finance and press “The bill came”. What was accepted stands there already.',
      'Look at what the window says when the bill and the goods differ. Then save, and pay the bill.',
    ],
    tips: ['An order can come in parts, with a bill for each. Tick “This is the last bill” when no more follows.', 'In Stores, Settings, you can make it a rule that a bill waits for its goods.'],
  },
  {
    id: 'stores-give-out', page: 'stores-give', title: 'Give something out',
    keywords: 'issue voucher siv s11 requisition kitchen give out class staff bus sports sign book',
    what: 'So that the stock is right, and everyone can see who got what.',
    steps: ['In Stores, open Give out and press “Give out”.', 'Choose who gets it, the items, and how much.', 'Type who takes it, and save.', 'Print the voucher and let them sign it, or type the page of your signed book.'],
    tips: ['Nobody has to approve it in the app. Whoever takes the goods signs for them.', 'The app never gives out more than there is, on any day.'],
  },
  {
    id: 'stores-uniform', page: 'stores-give', title: 'Give a uniform that the family pays for',
    keywords: 'uniform sweater shirt tie games kit sell charge fees invoice family pays parent learner price',
    what: 'So that what a learner gets from the store stands on their invoice, and nobody takes money at the store.',
    steps: [
      'Once: open the uniform under Stock, press Change, and type what a family pays for one.',
      'In Give out, choose the learner and the item. What the family pays stands there already. Change it or clear it when they pay something else.',
      'Save, and let them sign the voucher.',
      'In Finance, the bursar opens “Goods and fees”, ticks it and presses “Charge”. It is then on the invoice, and parents see it.',
    ],
    tips: ['Did they pay in cash at the office? The bursar presses the name and chooses “It is paid already”.', 'When it is brought back, take the voucher back. Finance is then asked to take the charge off again.'],
  },
  {
    id: 'stores-in-place-of-fees', page: 'stores-deliveries', title: 'Take in food instead of fees',
    keywords: 'maize beans firewood milk in kind goods instead place of fees family parent brings pay barter bag',
    what: 'For a family that brings maize, beans or firewood in place of money, with a receipt for them.',
    steps: [
      'In Stores, open Deliveries and press “Take in a delivery”. Choose “From a family, instead of fees”, and the learner.',
      'Weigh or count what came, save, and print the goods received note for the family to sign.',
      'In Finance, the bursar opens “Goods and fees”, and then “Brought instead of fees”.',
      'They type what it is worth and press “Count it as fees”. The family gets a receipt, and owes that much less.',
    ],
    tips: ['Whoever takes the goods in never decides what they are worth.', 'It is no money: cash and bank in the accounts stay as they are. The food is booked as food of the school.'],
  },
  {
    id: 'stores-food', page: 'stores-kitchen', title: 'Give out the food of a day',
    keywords: 'kitchen food meal ration menu lunch supper breakfast cook feeding cost per learner plate',
    what: 'So that the kitchen gets what the ration says for those who are here, and the school knows what a plate costs.',
    steps: [
      'Once: in Stores, open “Menu and ration” and add the meals of the week, with what one learner gets.',
      'Every day: open Kitchen. The meals of the day are ticked, with how many learners are here.',
      'Put right what differs, and press “Give it out”.',
      'Print the voucher, and let the cook sign it.',
      'In Stores reports, choose “Food” to see what it cost, and where more was used than the ration.',
    ],
    tips: ['The report keeps how many learners the app counted beside the number that was typed. So the head and the auditor see both.'],
  },
  {
    id: 'stores-send-back', page: 'stores-deliveries', title: 'Send goods back to the supplier',
    keywords: 'return supplier bad spoilt weevils reject back credit replace',
    what: 'For what was accepted and turned out bad later.',
    steps: ['Under Deliveries, open the delivery that it came with.', 'Press “Some goes back”, and type how much and why.', 'Print the voucher, and let the driver of the supplier sign it.', 'When they bring new goods, take them in on the same order.'],
    tips: ['When the delivery is on a bill already, tell the bursar.'],
  },
  {
    id: 'stores-stock-take', page: 'stores-counts', title: 'Count the store again',
    keywords: 'stock take stocktaking count check audit missing difference surplus inventory physical end of term',
    what: 'So that the app and the shelves agree, and everyone knows what is missing.',
    steps: [
      'In Stores, open Stock count and press “Start a count”. Choose everything, one kind or one store.',
      'Print the sheet to count with. Count with someone who does not keep the store.',
      'Type the numbers and save. Then press “The numbers are in”, and say who counted with you.',
      'Look at what differs. Type in a voucher that was forgotten, and write why something is missing.',
      'The head opens the count and presses “Finish the count”. Print it and sign it.',
    ],
    tips: ['You can count on several days. Save each day what you counted on that day.', 'The storekeeper cannot finish a count. So nobody signs off what is missing from their own store.'],
  },
  {
    id: 'stores-dispose', page: 'stores-write-offs', title: 'Write off what is spoilt or not needed',
    keywords: 'spoilt spoiled expired broken lost stolen damaged dispose disposal committee sell obsolete write off',
    what: 'So that only what can be used counts as stock.',
    steps: ['In Stores, open Write off and press “Write something off”.', 'Say why, and whether it is destroyed, sold or given away.', 'Type the names of the committee that decided it, and save.', 'Print the paper and let them sign it.', 'The head opens it and presses “Agree to it”.'],
    tips: ['For something that is worth selling, let someone who knows it set the price first, and type who that was.'],
  },
  {
    id: 'stores-register', page: 'stores-assets', title: 'Make the asset register',
    keywords: 'asset register inventory furniture desks computers equipment start begin excel import number tag property',
    what: 'From an old book or an empty list to a register that the auditor can read.',
    steps: [
      'Begin with one room. In Stores, open Asset register and press “Add”.',
      'Give computers and machines a number each. Put desks, chairs and beds on one line for each room, with how many there are.',
      'Type when it came and what it cost, as far as you know it. Leave empty what nobody knows.',
      'Write the number on the thing itself.',
      'Choose the room, press Print, and let whoever answers for the room sign the list.',
    ],
    tips: ['If you have a list in Excel already, press “From Excel”. It shows what it makes of every row before anything is saved.'],
  },
  {
    id: 'stores-yearly', page: 'stores-asset-checks', title: 'Check the asset register once a year',
    keywords: 'yearly annual check verify inventory asset furniture room missing broken board of survey audit',
    what: 'So that the register says what is really there, and everyone knows what is missing.',
    steps: [
      'In Stores, open Yearly check and press “Start a check”.',
      'Print the sheet to take along, and go through each room with whoever answers for it.',
      'Choose the room, press “All here, as on the list”, and change what is missing or broken. Save, and go to the next room.',
      'Press “We have been everywhere”, and say who went with you.',
      'The head opens it, looks at what differs, and presses “Finish the check”.',
      'Look for what is missing. What does not turn up is written off as lost, with who decided it.',
    ],
    tips: ['Whoever keeps the store cannot finish a check. So nobody signs off what is missing from their own list.'],
  },
  {
    id: 'stores-handover', page: 'stores-reports', title: 'Hand the store over to someone else',
    keywords: 'handover hand over takeover new head principal storekeeper leaving transfer keys inventory certificate',
    what: 'For the day on which a new head or a new storekeeper takes over, so that nobody answers for what was gone before.',
    steps: ['Count the whole store together, and finish the count.', 'In Stores reports, choose “Handing over the store”.', 'Type who hands over, who takes over and who is the witness.', 'Keep the asset register on the paper when a new head comes. For a new storekeeper, take the tick away when they do not answer for it.', 'Press Print. Both of you sign it, and each keeps one.'],
    tips: ['The paper also lists what is not finished: orders to come, requests, counts and papers that wait for a yes.'],
  },
  {
    id: 'stores-ledger', page: 'stores-reports', title: 'Print the stores ledger for the auditor',
    keywords: 'auditor audit ledger consumable print report',
    what: 'Every item with what came in, what went out and what was left.',
    steps: ['In Stores reports, choose “Stores ledger” and the time.', 'Choose one item, one kind or one store, or leave all of them.', 'Press Print. Tick the box below the list for a page for each item.'],
  },
];
