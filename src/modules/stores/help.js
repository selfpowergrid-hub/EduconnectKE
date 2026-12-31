export const pages = {
  stores: {
    what: 'How much there is in the store, what is running low, what expires soon, and what is on its way.',
    tips: ['Press a figure to see which items it is about.', 'Press an item to see its ledger.'],
  },
  'stores-stock': {
    what: 'Everything that the school keeps, with how much there is. Nobody types the stock: it follows from what was counted, and from what came in and went out.',
    steps: ['Press “Add an item”, or “From Excel” for a whole list.', 'Say what it is counted in, such as kg, and how it comes, such as a bag of 90 kg.', 'Type how much there is now, or count everything later in one go.'],
    tips: [
      'Give an item a level at which to order. It then shows as running low in time.', 'With full bags and what is loose, you need not reckon in your head: 12 bags and 30 kg.',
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
      'A mistake can be taken back on the same day by whoever typed it. After that it takes someone with full control. Then press “Enter it again”.', 'What is not kept in the store, such as desks for a class, can be on the note too.',
    ],
  },
  'stores-first-count': {
    what: 'Every item that is not counted yet. This is done once, on the day that the store moves into the app.',
    steps: ['Print the sheet, and count with someone beside you.', 'Type what you counted, and the price when you know it.', 'Press Save. You can save a part and go on later.'],
    tips: ['Type 0 when there is none. An empty box means: not counted yet.', 'Choose the day on which you counted, when that was not today.'],
  },
  'stores-reports': {
    what: 'What was in store at the end of any day, what came in, and the stores ledger of one item or of all.',
    tips: ['Choose a kind or a store to see only a part.', 'The value is what was paid, with the oldest used first. It is a report, and is not booked in the accounts.', 'Press an item in the ledger to see every line of it.'],
  },
  'stores-settings': {
    what: 'The names of your stores and shelves and of the kinds of things, and who inspects what comes in.',
    tips: ['With the rule for bills on, Finance cannot put a bill in the books before its goods are accepted.', 'A new name shows on every item at once.', 'A store or a kind can be removed when nothing is in it.'],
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
    id: 'stores-delivery', page: 'stores-deliveries', title: 'From an order to the payment',
    keywords: 'delivery order lpo bill invoice pay goods received note grn inspection committee supplier check three way',
    what: 'The order, the goods, the bill and the payment as one line, so that the school pays only for what came.',
    steps: [
      'In Finance, make the order. Choose the item from the store list, and how it is bought, such as in bags.',
      'When it arrives, the storekeeper takes it in under Deliveries, with the inspection committee.',
      'When the bill comes, open the order in Finance and press “The bill came”. What was accepted stands there already.',
      'Look at what the window says when the bill and the goods differ. Then save, and pay the bill.',
    ],
    tips: ['An order can come in parts, with a bill for each. Tick “This is the last bill” when no more follows.', 'In Stores, Settings, you can make it a rule that a bill waits for its goods.'],
  },
  {
    id: 'stores-ledger', page: 'stores-reports', title: 'Print the stores ledger for the auditor',
    keywords: 'auditor audit ledger consumable print report',
    what: 'Every item with what came in, what went out and what was left.',
    steps: ['In Stores reports, choose “Stores ledger” and the time.', 'Choose one item, one kind or one store, or leave all of them.', 'Press Print. Tick the box below the list for a page for each item.'],
  },
];
