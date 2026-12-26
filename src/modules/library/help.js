export const pages = {
  library: {
    what: 'How many books the school has, what came in this year and what left.',
    tips: ['Press a figure to see what it is made of.', 'A book that someone has is still in stock. It only leaves the stock when it is lost, worn out or given away.'],
  },
  'library-titles': {
    what: 'Every book of the school. A title is the book itself, such as “Secondary Biology”; under it are all its copies.',
    steps: ['Press “Add a title”, or bring in a list from Excel.', 'Press the name to see its copies and what happened to them.'],
    tips: ['A scanner works here: scan the ISBN or the number in the book.', 'Give every title a price. It is needed when a learner loses the book.', 'The same book for another class can be one title: choose both classes.'],
  },
  'library-title': {
    what: 'One title: its details, every copy with its number, and all that came in and left.',
    steps: ['Press “Record books” when more of them came.', 'Press “Take books out” when some are lost, worn out or given away.', 'Press a number to change it, or to put a book back that was found.'],
    tips: ['Nothing is deleted. Every change stays in the history with the day, the reason and who did it.'],
  },
  'library-received': {
    what: 'Every delivery of books. Record it on the day it comes: the stock and the reports follow from it.',
    steps: ['Press “Record books”.', 'Choose where they came from, and type the number of the delivery note.', 'Add each title with how many came.', 'Save. The app gives every book a number: write it in the book.'],
    tips: ['Books that were here before the app are recorded in the same way. Choose “They were here before”.', 'Typed something wrong? Open the delivery and press “Take it back”. That works until something happens to one of its books.'],
  },
  'library-reports': {
    what: 'The stock of every title, the textbooks of each class, the deliveries, and the register with every single book.',
    steps: ['Choose the report and the time.', 'Press Print, or Excel.'],
    tips: ['Stock at the start, plus what came in, minus what left, is the stock at the end. The app counts it from the books themselves.'],
  },
  'library-settings': {
    what: 'What stands in front of the numbers that the app gives, such as LIB-00125.',
  },
};

export const articles = [
  {
    id: 'library-start', page: 'library-titles', title: 'Start with the library',
    keywords: 'library begin first books count stock excel import textbooks opening',
    what: 'The app has to know once what is there. From then on it keeps count by itself.',
    steps: [
      'Count the books you have, title by title. A list in Excel with the title, the subject, the class and how many there are is enough.',
      'Open Library, Titles, and press Import from Excel. The app shows what it understood before it saves anything.',
      'Say where the books came from. Books from the Ministry of Education are counted apart in the reports.',
      'Write the number that each book got inside its cover. You can do that later, class by class.',
    ],
  },
  {
    id: 'library-numbers', page: 'library-received', title: 'Give every book a number',
    keywords: 'accession number copy write stamp label barcode scan',
    what: 'Every single book has its own number, so that you can tell which one a learner has.',
    steps: [
      'When books come in, the app gives them the next free numbers. If they have numbers already, choose “They have numbers already” and type the first one of each title: the app counts on from it.',
      'No two books of the school can have the same number, also not of different titles. If every subject begins at 1, put something in front, such as BIO-1 and MAT-1.',
      'After you have written the numbers in the books, open the title and press “The numbers are in the books”.',
    ],
  },
];
