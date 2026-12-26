export const pages = {
  library: {
    what: 'How many books the school has, who has them, what came in this year and what left.',
    tips: ['Press a figure to see what it is made of.', 'Press a class to give it books.', 'A book that someone has is still in stock. It only leaves the stock when it is lost, worn out or given away.'],
  },
  'library-give': {
    what: 'The textbooks and set books of one class: how many it needs, how many are on the shelf, and which one each learner gets.',
    steps: ['Choose the class, and its stream if you give the books stream by stream.', 'Tick the titles. Press “Who gets which” to change a number, to leave someone out or to let some share.', 'Press “Give”, put the books in the order that is shown, and hand them out.', 'Press “Print the list” and let every learner sign.'],
    tips: ['Whoever has the book already gets no second one.', 'With a scanner, open “Who gets which” and scan one book after the other. The next box is ready each time.', 'Gave them to the wrong class? Press “Undo” right after.', 'Too few for a class? The rest can share until more books come.'],
  },
  'library-return': {
    what: 'The books that the learners of a class have. Say of each one whether it came back, is lost or is worn out.',
    steps: ['Choose what happened to the books: returned, lost or worn out.', 'Press the books of each learner, or scan them.', 'Press “Save”.'],
    tips: ['Has everyone brought everything? Press “Tick all”.', 'A scanned book is found in every class, not only in the one on the screen.', 'Press the name of a learner to see all their books, also those from earlier years, or to give one book.', 'A lost book that is found later goes back in stock on the page of its title.'],
  },
  'library-takers': {
    what: 'Which learners take a subject that not everyone takes. The app gives books to those only.',
    steps: ['Choose the class.', 'Look at what the app read from the marks. If it is right, press “Confirm it all”.', 'Press a subject to change who takes it.'],
    tips: ['It is kept for each year. In the new year the app begins with what they took last year.', 'Which subjects are a choice is set in Academics, Subjects.'],
  },
  'library-titles': {
    what: 'Every book of the school. A title is the book itself, such as “Secondary Biology”; under it are all its copies.',
    steps: ['Press “Add a title”, or bring in a list from Excel.', 'Press the name to see its copies and what happened to them.'],
    tips: ['A scanner works here: scan the ISBN or the number in the book.', 'Give every title a price. It is needed when a learner loses the book.', 'The same book for another class can be one title: choose both classes.'],
  },
  'library-title': {
    what: 'One title: its details, every copy with its number, and all that came in and left.',
    steps: ['Press “Record books” when more of them came.', 'Press “Take books out” when some are lost, worn out or given away.', 'Press a number to see who has the book and who had it before, to change it, or to put a book back that was found.'],
    tips: ['Nothing is deleted. Every change stays in the history with the day, the reason and who did it.'],
  },
  'library-received': {
    what: 'Every delivery of books. Record it on the day it comes: the stock and the reports follow from it.',
    steps: ['Press “Record books”.', 'Choose where they came from, and type the number of the delivery note.', 'Add each title with how many came.', 'Save. The app gives every book a number: write it in the book.'],
    tips: ['Books that were here before the app are recorded in the same way. Choose “They were here before”.', 'Typed something wrong? Open the delivery and press “Take it back”. That works until something happens to one of its books.'],
  },
  'library-year': {
    what: 'For a year and every class: the learners, the books there are, and how many were given out, came back and were lost. It is the report that the school hands in.',
    steps: ['Choose the year. The app counts it from the books that were given out and taken back.', 'Press a class to see its subjects. Press a subject to write a remark.', 'Press Print, or Excel.', 'At the end of the year, press “Close” with the year. The report then stays as it is.'],
    tips: ['“Received” is every book that the form has, the same in each of its streams. In the total it counts once.', 'Books that come back after the year was closed go on the shelf as always. The report says how many they were.', 'Reports from before the app can be brought in from your Excel file: press “Bring in earlier years”.', 'The order of the subjects is in Library settings.'],
  },
  'library-reports': {
    what: 'The years side by side, books and learners, the stock of every title, the textbooks of each class, who has which book, the deliveries, and the register with every single book.',
    steps: ['Choose the report and the time.', 'Press Print, or Excel.'],
    tips: ['“Books and learners” says which books are missing for the learners you have today, and of which there are too many.', '“Books of a class, to sign” can be printed with the numbers, or empty to write them in by hand.', 'Stock at the start, plus what came in, minus what left, is the stock at the end. The app counts it from the books themselves.'],
  },
  'library-settings': {
    what: 'What stands in front of the numbers that the app gives, such as LIB-00125, and the order of the subjects in the textbook report.',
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
    id: 'library-new-year', page: 'library-give', title: 'Give textbooks to a class',
    keywords: 'issue distribute hand out new school year term one textbooks set books share class list sign',
    what: 'At the start of the year every class gets its books in one go, and the app knows which book each learner has.',
    steps: [
      'Take back last year’s books first. Until then the app still counts them with the learners.',
      'Open Library, Who takes what, for a class with subjects to choose, and confirm who takes which.',
      'Open Library, Give to a class. Tick the titles. The app takes the lowest numbers on the shelf, in the order of the class list.',
      'If the order of the books is different, press “Who gets which” and type or scan the first number that differs. The ones below follow from there.',
      'Press “Give”, then “Print the list”. Every learner signs behind their numbers.',
      'A learner comes later? Open the class here again. Only those who have no book yet get one.',
    ],
  },
  {
    id: 'library-end-of-year', page: 'library-return', title: 'Take textbooks back',
    keywords: 'return collect end of year term lost damaged worn missing not returned clearance scan',
    what: 'Every book that comes back is on the shelf again, and what is left on the page is what is still missing.',
    steps: [
      'Open Library, Take back, and choose the class.',
      'Press each book that comes back, or scan it. Press “Save” from time to time.',
      'A learner says that a book is lost? Choose “Lost” first, then press the book. It leaves the stock. The app remembers who lost it.',
      'What is still on the page at the end has not come back. The same list is in Library reports, Books of a class. How many it is for every class is in Textbook report.',
      'Saved something wrong? Press “Undo” right after, or open the learner and press “Undo” beside the book.',
    ],
  },
  {
    id: 'library-close-year', page: 'library-year', title: 'Make the textbook report of the year',
    keywords: 'annual yearly report ministry close end of year issued returned lost not returned remarks print excel head signature',
    what: 'The app has counted all year. At the end you look it through, explain what needs a word, and close the year.',
    steps: [
      'First take back every book that comes, and record the lost ones, on the page Take back.',
      'Open Library, Textbook report. Press each class and compare the figures with what you know.',
      'Is a figure strange? Press the subject and write a remark. It stands behind the line on paper and in Excel.',
      'Press Print for the head of institution to sign, or Excel to send it.',
      'Close the year before the learners move to their new classes. Someone with full rights in the library does it, and can correct how many learners each class had.',
      'A closed year stays as it was. Books that come back later are on the shelf again, and the report of the next year counts them apart.',
      'Closed too early? Press “Open again”. The app then counts the year anew.',
    ],
  },
  {
    id: 'library-earlier-years', page: 'library-year', title: 'Bring in reports of earlier years',
    keywords: 'import excel old reports 2021 2022 2023 2024 2025 history past years compare',
    what: 'Reports that the school wrote in Excel before it had the app can be kept here, so that the years can be compared.',
    steps: [
      'The file needs a sheet for each year, with columns such as Class, Subject, Received, Issued, Returned, Lost and Remarks. The Excel file that this page gives you is a good example.',
      'Open Library, Textbook report, and press “Bring in earlier years”. Choose the file.',
      'The app shows the totals of each year that it read. Compare them with your report, and tick the years you want.',
      'Figures are kept as they were written, also where they do not add up. The app marks those lines.',
      'Library reports, “Textbooks, year by year” now compares them all.',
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
