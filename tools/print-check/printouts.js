// Every document the app can print, and the clicks that produce it. The teacher's scene
// prints nothing: it types marks and looks at what the database has afterwards.
//
// When a page is redesigned, only the clicks here should need changing. The
// documents themselves must come out the same.

const sleep = (ms) => new Promise(done => setTimeout(done, ms));
const words = (el) => (el?.textContent || '').replace(/\s+/g, ' ').trim();

// early: press every button the moment it works, however much is still loading.
// fail: the tables that give an error; see failing() below.
export function createDriver({ tables, log, captured, early = false, fail = [] }) {
  const results = [];

  async function until(test, what, ms = 12000) {
    const start = performance.now();
    for (;;) {
      const found = test();
      if (found) return found;
      if (performance.now() - start > ms) throw new Error(`Waited too long for ${what}`);
      await sleep(20);
    }
  }

  // Wait until the page has stopped loading data and stopped redrawing: six
  // looks in a row that find nothing going on. Looks are counted, not time,
  // because on a busy computer time passes without the page getting any further.
  // An early press waits only until the page has redrawn.
  async function settle() {
    const looks = early ? 2 : 6;
    let still = 0;
    let seen = log.requests;
    const watch = new MutationObserver(() => { still = 0; });
    watch.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
    const start = performance.now();
    while (still < looks && performance.now() - start < 12000) {
      await sleep(20);
      still++;
      if (!early && (log.busy || log.requests !== seen)) { seen = log.requests; still = 0; }
    }
    watch.disconnect();
  }

  // Find something on the page. If it was not there at the first look, the page
  // was still arriving, so let it finish before anything is clicked.
  async function ready(test, what) {
    if (!test()) { await until(test, what); await settle(); }
    return until(test, what);
  }

  const page = () => document.querySelector('main') || document.body;
  const visible = (el) => el.getClientRects().length > 0;

  function button(label, root = document) {
    const all = [...root.querySelectorAll('button, [role="button"], [role="tab"]')].filter(visible);
    return all.find(b => words(b) === label) || all.find(b => words(b).includes(label));
  }
  async function click(label, root) {
    const working = () => { const found = button(label, root || document); return found && !found.disabled && found; };
    const el = await ready(working, `the "${label}" button`);
    el.click();
    await settle();
  }
  async function clickText(label, root = page()) {
    const el = await ready(() => [...root.querySelectorAll('div, span, td, a')].find(e => e.children.length === 0 && words(e) === label && visible(e)), `"${label}"`);
    el.click();
    await settle();
  }

  // The box next to a label, such as "Class" or "From".
  function field(label, root = page()) {
    const want = label.toLowerCase();
    const tags = [...root.querySelectorAll('label, div, span')].filter(e => e.children.length === 0 && words(e).toLowerCase() === want);
    for (const tag of tags) {
      const box = tag.parentElement.querySelector('select, input');
      if (box) return box;
    }
    return null;
  }
  async function set(el, value) {
    const kind = el instanceof HTMLSelectElement ? HTMLSelectElement : HTMLInputElement;
    Object.getOwnPropertyDescriptor(kind.prototype, 'value').set.call(el, value);
    el.dispatchEvent(new Event(kind === HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
    await settle();
  }
  async function pick(where, optionText) {
    const list = () => (typeof where === 'string' ? field(where) : where());
    const choice = () => {
      const options = [...(list()?.options || [])];
      return options.find(o => o.text.trim() === optionText) || options.find(o => o.text.includes(optionText));
    };
    const { value } = await ready(choice, `"${optionText}" in the ${typeof where === 'string' ? `"${where}" ` : ''}list`);
    await set(list(), value);
  }

  // Open a page: first its module, for those who have more than one, then the page in its menu.
  async function open(module, item) {
    const link = (where, label) => [...document.querySelectorAll(`nav[aria-label="${where}"] a`)].find(a => words(a.querySelector('strong') || a) === label);
    const isOpen = () => words(document.querySelector('.sh-menu-title') || document.createElement('i')) === module;
    await ready(() => isOpen() || link('Pages', 'All modules') || link('Modules', module), `the module "${module}"`);
    if (!isOpen()) {
      link('Pages', 'All modules')?.click();
      (await ready(() => link('Modules', module), `the card "${module}"`)).click();
    }
    await settle();
    (await ready(() => isOpen() && link('Pages', item), `"${item}" in the menu`)).click();
    await settle();
  }

  // Leave the tab and come back. The sign-in library then checks who is signed in,
  // and for a while that froze the whole app for 15 seconds.
  function leaveAndReturn() {
    for (const state of ['hidden', 'visible']) {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
      document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
    }
  }

  // Make these tables, or server functions, give an error from now on; failing()
  // with nothing stops it.
  const failing = (...names) => { fail.splice(0, fail.length, ...names); };

  // Run the clicks that print something and keep the document they produce.
  async function print(name, trigger) {
    captured.length = 0;
    try {
      await trigger();
      const doc = await until(() => captured.find(c => c.done), `${name} to print`);
      if (captured.filter(c => c.done).length > 1) throw new Error('More than one document was printed');
      // A sheet with a link to this app has the address of this computer in it, and its port is not always the same.
      results.push({ name, kind: doc.kind, data: doc.kind === 'png' ? doc.data : doc.data.replaceAll(window.location.origin, 'https://app.example') });
    } catch (err) {
      results.push({ name, error: err.message });
    }
  }

  // Try to print while the figures cannot be had. Nothing may come out, and the page
  // or a message has to say why.
  async function refuse(name, trigger, reason) {
    captured.length = 0;
    try {
      await trigger();
      await until(() => words(document.body).includes(reason) || log.problems.some(p => p.includes(reason)), `"${reason}"`);
      await settle();
      if (captured.length) throw new Error('It was printed although its figures are missing');
      log.problems = log.problems.filter(p => !p.includes(reason));
      results.push({ name, refused: true });
    } catch (err) {
      results.push({ name, error: err.message });
    }
  }
  // The same for a button that has to be off, on a page that offers to try again.
  const refuseButton = (name, label, reason = 'This did not load') => refuse(name, async () => {
    await ready(() => button('Try again'), 'the "Try again" button');
    button(label)?.click();
  }, reason);

  // Every mark in the sample school as a line of text, such as "1002 Mathematics CAT 1 Term 2 2026: 20".
  function marks() {
    const find = (table, id) => tables[table].find(r => r.id === id) || {};
    return tables.marks.map(m => [
      find('students', m.student_id).adm_no, find('subjects', m.subject_id).name, find('exams', m.exam_id).name, m.term, `${m.year}:`, m.status || m.score,
    ].join(' ')).sort();
  }
  // Do something that must change exactly these marks, and see that it did.
  async function change(name, act, wanted) {
    const before = marks();
    try {
      await act();
      const after = marks();
      const changed = [...before.filter(m => !after.includes(m)).map(m => `- ${m.split(':')[0]}`), ...after.filter(m => !before.includes(m)).map(m => `+ ${m}`)];
      const rows = wanted.filter(m => m.startsWith('+')).length - wanted.filter(m => m.startsWith('-')).length;
      if (after.length - before.length !== rows) changed.push(`${before.length} marks became ${after.length}`);
      if (changed.sort().join() !== [...wanted].sort().join()) throw new Error(`the marks changed like this: ${changed.join(', ') || 'not at all'}`);
      results.push({ name, saved: true });
    } catch (err) {
      results.push({ name, error: err.message });
    }
  }

  return { results, tables, until: ready, settle, page, button, click, clickText, field, set, pick, open, print, refuse, refuseButton, change, leaveAndReturn, failing };
}

const dialog = () => document.querySelector('dialog[open]');
// Open what stands in a row of a list, in its window.
const openRow = async (ui, label) => {
  const row = await ui.until(() => [...ui.page().querySelectorAll('tr')].find((one) => one.textContent.includes(label)), label);
  row.querySelector('.ui-link').click();
  await ui.until(dialog, `the window of ${label}`);
  await ui.settle();
};

// Open the page of what stands in a list.
// The same for a link anywhere on the page.
const openAny = async (ui, label) => {
  (await ui.until(() => [...ui.page().querySelectorAll('a')].find((one) => one.textContent === label), label)).click();
  await ui.settle();
};
// A check that goes on: its button says what is to do, and which check it is of.
const openChecked = async (ui, no) => {
  (await ui.until(() => [...ui.page().querySelectorAll('a')].find((one) => one.getAttribute('aria-label')?.endsWith(no)), no)).click();
  await ui.settle();
};
const openLink = async (ui, label) => {
  (await ui.until(() => [...ui.page().querySelectorAll('table a')].find((one) => one.textContent === label), label)).click();
  await ui.settle();
};

// Press a button that opens the print window, and then Print in that window.
const printWith = (ui, label) => async () => { await ui.click(label, ui.page()); await ui.click('Print', document.querySelector('dialog[open]')); };


export const SCENES = {
  admin: [
    // ------------------------------------------------------------- Academics
    async (ui) => {
      await ui.open('Academics', 'Analysis');
      await ui.pick('Class', 'Form 3');
      await ui.pick('Term', 'Term 2');
      const list = () => ui.field('Report');
      const reports = [...(await ui.until(list, 'the report list')).options].map(o => o.value);
      for (const id of reports) {
        await ui.set(list(), id);
        await ui.print(`exams-analysis-${id}`, printWith(ui, 'Print'));
      }
      await ui.set(list(), 'merit');
      await ui.print('exams-analysis-merit-black-and-white', async () => {
        await ui.click('Print', ui.page());
        const win = await ui.until(() => document.querySelector('dialog[open]'), 'the print window');
        win.querySelector('[role="switch"][aria-label="Black and white"]').click();
        await ui.click('Print', win);
      });
    },
    async (ui) => {
      await ui.open('Academics', 'Marksheets');
      await ui.pick('Class', 'Form 3');
      await ui.pick('Term', 'Term 2');
      for (const mode of ['Broadsheet', 'Marks', 'Grades']) {
        await ui.click(mode, ui.page());
        await ui.print(`exams-marksheet-${mode.toLowerCase()}`, printWith(ui, 'Print'));
      }
      await ui.pick('Class', 'Grade 8');
      await ui.click('Broadsheet', ui.page());
      await ui.print('exams-marksheet-broadsheet-grade-8', printWith(ui, 'Print'));
    },
    async (ui) => {
      await ui.open('Academics', 'Report cards');
      ui.failing('marks', 'get_class_marks');
      await ui.pick('Class', 'Form 3');
      await ui.pick('Term', 'Term 2');
      await ui.refuseButton('exams-report-cards-class', 'Print all cards');
      ui.failing();
      await ui.click('Try again');
      await ui.print('exams-report-cards-class', printWith(ui, 'Print all cards'));
      (await ui.until(() => ui.page().querySelector('[role="switch"][aria-label="School fees"]'), 'the switch for fees')).click();
      await ui.settle();
      await ui.clickText('1002', ui.page());
      await ui.print('exams-report-card-one-learner', printWith(ui, 'Print'));
      await document.fonts.ready;
      await ui.print('exams-report-card-download', () => ui.click('Download PDF'));
      await ui.pick('Class', 'Grade 8');
      await ui.print('exams-report-cards-grade-8', printWith(ui, 'Print all cards'));
    },
    async (ui) => {
      const print = printWith(ui, 'Print');
      await ui.open('Academics', 'Attendance');
      await ui.pick('Class', 'Form 3');
      const today = ui.field('Date').value;
      await ui.set(ui.field('Date'), '2026-07-14');
      await ui.set(ui.field('Date'), today);
      await ui.print('exams-attendance-register', print);
      await ui.click('Summary');
      await ui.print('exams-attendance-summary', print);
    },
    async (ui) => {
      await ui.open('People', 'School reports');
      for (const id of ['students', 'guardians', 'emergency', 'kemis', 'enrolment']) {
        await ui.set(await ui.until(() => ui.field('Report'), 'the report list'), id);
        await ui.print(`school-${id}`, printWith(ui, 'Print'));
      }
    },

    // ---------------------------------------------------------------- People
    async (ui) => {
      await ui.open('People', 'Learners');
      await ui.print('people-student-list', () => ui.click('Print'));
    },
    async (ui) => {
      await ui.open('People', 'Staff');
      await ui.print('people-staff-list', () => ui.click('Print'));
      await ui.set(await ui.until(() => ui.field('In order of'), 'the order'), 'subject');
      await ui.print('people-staff-by-department', () => ui.click('Print'));
    },

    // --------------------------------------------------------------- Finance
    async (ui) => {
      await ui.open('Finance', 'Fee structure');
      await ui.pick('Class', 'Grade 10');
      await ui.print('finance-fee-structure', printWith(ui, 'Print'));
    },
    async (ui) => {
      await ui.open('Finance', 'Fee balances');
      await ui.pick('Year', '2025');
      await ui.pick('Year', '2026');
      for (const [adm, name] of [['1002', 'paid-by-instalments'], ['1005', 'overpaid'], ['1007', 'with-bursary']]) {
        await ui.set(await ui.until(() => ui.field('Find'), 'the box to find a learner'), adm);
        (await ui.until(() => ui.page().querySelector('tbody .ui-link'), `learner ${adm}`)).click();
        await ui.settle();
        await ui.print(`finance-fee-statement-${name}`, () => ui.click('Statement'));
        await ui.click('Close');
      }
    },
    async (ui) => {
      await ui.open('Finance', 'Payments');
      const receipts = () => [...ui.page().querySelectorAll('tbody button')].filter((b) => b.textContent.includes('Receipt'));
      await ui.until(() => receipts().length, 'the payments list');
      const row = (test) => receipts().find((b) => test(b.closest('tr').textContent));
      ui.failing('fee_payment_allocations');
      await ui.refuse('finance-receipt', () => receipts()[0].click(), 'The receipt did not load');
      ui.failing();
      await ui.click('Close');
      for (const [name, test] of [['finance-receipt', (t) => t.includes('SMP') && !t.includes('Void')], ['finance-receipt-void', (t) => t.includes('Void')]]) {
        row(test).click();
        await ui.settle();
        await ui.print(name, () => ui.click('Print'));
        await ui.click('Close');
      }
    },
    async (ui) => {
      await ui.open('Finance', 'Fee reports');
      await ui.until(() => ui.field('Year'), 'the reports');
      ui.failing('fee_adjustments');
      await ui.pick('Year', '2025');
      await ui.refuseButton('finance-arrears', 'Print');
      ui.failing();
      await ui.click('Try again', ui.page());
      await ui.pick('Year', '2026');
      for (const [label, name] of [['Billed and received', 'collection-summary'], ['Arrears, term by term', 'aged-balances'], ['Arrears', 'arrears'],
        ['Arrears, with phone numbers', 'defaulters'], ['Paid ahead', 'overpayments'], ['Fully paid', 'fee-clearance'], ['Payments of a day', 'daily-collections'],
        ['Receipts of the year', 'receipts-register'], ['Who recorded the payments', 'cashier-summary'], ['By votehead', 'votehead-collections'], ['Discounts and bursaries', 'concessions']]) {
        await ui.pick('Report', label);
        await ui.print(`finance-${name}`, () => ui.click('Print', ui.page()));
      }
    },
    async (ui) => {
      await ui.open('Finance', 'Pocket money');
      await ui.set(await ui.until(() => ui.field('Find'), 'the Find box'), '1001');
      await openRow(ui, '1001');
      await ui.print('finance-pocket-money-statement', () => ui.click('Print', dialog()));
    },
    async (ui) => {
      await ui.open('Finance', 'Banking and cash');
      await ui.pick('Account', 'M-PESA Paybill');
      await ui.set(ui.field('From'), '2026-01-01');
      await ui.pick('Account', 'Main Bank Account');
      await ui.print('finance-cashbook', () => ui.click('Print'));
    },
    async (ui) => {
      await ui.open('Finance', 'Suppliers and bills');
      await ui.click('Payments', ui.page());
      for (const [no, name] of [['PV-2026-000001', 'payment-voucher'], ['PV-2026-000003', 'payment-voucher-void']]) {
        await openRow(ui, no);
        await ui.print(`finance-${name}`, () => ui.click('Print', dialog()));
        await ui.click('Close', dialog());
      }
      await ui.click('Orders', ui.page());
      for (const [no, name] of [['LPO-2026-000001', 'purchase-order'], ['LPO-2026-000003', 'purchase-order-cancelled']]) {
        ui.failing('purchase_order_items');
        await openRow(ui, no);
        await ui.refuseButton(`finance-${name}`, 'Print');
        ui.failing();
        await ui.click('Try again', dialog());
        await ui.print(`finance-${name}`, () => ui.click('Print', dialog()));
        await ui.click('Close', dialog());
      }
      await ui.click('Petty cash', ui.page());
      await openRow(ui, 'PCV-2026-000003');
      await ui.print('finance-petty-cash-voucher', () => ui.click('Print', dialog()));
      await ui.click('Close', dialog());

      // Each report is asked for something else first: what is printed is what was chosen last.
      await ui.click('Reports', ui.page());
      await ui.pick('Supplier', 'Tumaini Hardware');
      await ui.pick('Supplier', 'Mwangaza Stationers');
      ui.failing('get_supplier_statement');
      await ui.pick('Supplier', 'Kilimo Fresh Supplies');
      await ui.refuseButton('finance-supplier-statement', 'Print');
      ui.failing();
      await ui.pick('Supplier', 'Mwangaza Stationers');
      await ui.print('finance-supplier-statement', () => ui.click('Print'));
      await ui.pick('Report', 'Bills by how late they are');
      const asked = ui.field('On').value;
      await ui.set(ui.field('On'), '2026-03-31');
      await ui.set(ui.field('On'), asked);
      await ui.print('finance-supplier-aging', () => ui.click('Print'));
      await ui.pick('Report', 'What the money was spent on');
      const until = ui.field('To').value;
      await ui.set(ui.field('To'), '2026-03-31');
      await ui.set(ui.field('To'), until);
      await ui.print('finance-expense-summary', () => ui.click('Print'));
    },
    async (ui) => {
      await ui.open('Finance', 'Payroll');
      await ui.click('Payroll of a month', ui.page());
      await ui.pick('Month', 'May');
      ui.failing('payslips');
      await ui.pick('Month', 'April');
      await ui.refuseButton('finance-payroll-register', 'Print the list');
      ui.failing();
      await ui.pick('Month', 'June');
      await ui.print('finance-payroll-register', () => ui.click('Print the list'));
      ui.failing('payslip_lines');
      await openRow(ui, 'Samuel Otieno');
      await ui.refuseButton('finance-payslip', 'Print');
      ui.failing();
      await ui.click('Try again', dialog());
      await ui.print('finance-payslip', () => ui.click('Print', dialog()));
      await ui.click('Close', dialog());
      await ui.click('P9 cards', ui.page());
      await ui.pick('Employee', 'Mary Achieng');
      await ui.pick('Employee', 'Samuel Otieno');
      await ui.print('finance-p9-tax-card', () => ui.click('Print'));
    },
    async (ui) => {
      await ui.open('Finance', 'Final accounts');
      // Each is asked for other days first, and once it does not load.
      const print = async (name, label, last) => {
        await ui.click(label, ui.page());
        ui.failing('get_gl_trial_balance', 'get_gl_account_detail');
        await ui.pick(last, last === 'Time' ? 'Other days' : 'Another day');
        await ui.set(ui.field(last === 'Time' ? 'To' : 'Day'), '2026-03-31');
        await ui.refuseButton(`finance-${name}`, 'Print');
        ui.failing();
        await ui.click('Try again', ui.page());
        await ui.pick(last, last === 'Time' ? '2026' : 'Today');
        await ui.print(`finance-${name}`, () => ui.click('Print', ui.page()));
      };
      await print('trial-balance', 'Trial balance', 'At the end of');
      await print('income-and-expenditure', 'Income and expenditure', 'Time');
      await print('balance-sheet', 'Balance sheet', 'At the end of');
      await ui.click('One account', ui.page());
      await ui.pick('Account', '1010');
      await ui.pick('Account', 'Fees Receivable');
      await print('account-detail', 'One account', 'Time');
    },
  ],

  teacher: [
    async (ui) => {
      const box = (adm) => [...ui.page().querySelectorAll('tbody tr')].find(r => words(r.cells[0]) === adm)?.querySelector('input');
      const type = async (adm, text) => ui.set(await ui.until(() => box(adm), `learner ${adm}`), text);
      await ui.change('marks-typed-by-a-teacher', async () => {
        await ui.open('Academics', 'Mark entry');
        await ui.pick('Class', 'Form 3');
        await ui.pick('Term', 'Term 2');
        await ui.pick('Subject', 'Mathematics');
        const own = [...ui.field('Subject').options].map(o => o.text).join(', ');
        if (own !== 'Mathematics, Chemistry, Business Studies') throw new Error(`this teacher can choose ${own}`);
        await type('1002', '11');
        await type('1002', '999'); // more than the exam is out of: this does not count
        await type('1003', 'x');
        await ui.until(() => box('1004').value, 'the saved mark of 1004');
        await type('1004', '');
        // The connection drops, and the teacher goes on with another subject.
        ui.failing('marks');
        await ui.pick('Subject', 'Chemistry');
        await ui.until(() => words(ui.page()).includes('kept on this device'), 'the message about unsaved marks');
        await type('1002', '12');
        ui.failing();
        window.dispatchEvent(new Event('online'));
        // When the saved mark of Chemistry was not on this device yet, nobody has seen it, and the app asks
        // which of the two is right.
        await ui.until(() => {
          const mine = [...ui.page().querySelectorAll('.cl-two button')].find(b => words(b).startsWith('Yours'));
          if (mine && words(mine.parentElement) !== 'Yours12Saved21') throw new Error(`it asks about ${words(mine.parentElement)}`);
          mine?.click();
          return !Object.keys(localStorage).some(key => key.startsWith('marks_draft_'));
        }, 'the marks to be saved');
      }, [
        '- 1002 Mathematics CAT 1 Term 2 2026', '+ 1002 Mathematics CAT 1 Term 2 2026: 11',
        '- 1003 Mathematics CAT 1 Term 2 2026', '+ 1003 Mathematics CAT 1 Term 2 2026: missed',
        '- 1004 Mathematics CAT 1 Term 2 2026',
        '- 1002 Chemistry CAT 1 Term 2 2026', '+ 1002 Chemistry CAT 1 Term 2 2026: 12',
      ]);
    },
  ],

  // The bursar's sign-in, as the librarian; the Library is switched on for this scene only.
  librarian: [
    async (ui) => {
      await ui.open('Library', 'Titles');
      await ui.pick('Class', 'Form 3');
      await ui.pick('Class', 'All');
      await ui.print('library-titles', () => ui.click('Print', ui.page()));
      ui.failing('get_library_history');
      await openLink(ui, 'Sample Biology, Book 3');
      await ui.refuseButton('library-books-of-a-title', 'Print', 'did not load');
      ui.failing();
      await ui.click('Try again', ui.page());
      await ui.pick('Show', 'Lost, missing or taken out');
      await ui.pick('Show', 'All that ever came');
      await ui.print('library-books-of-a-title', () => ui.click('Print', ui.page()));

      await ui.open('Library', 'Books received');
      for (const [name, number] of [['delivery', 'BR-2026-0002'], ['delivery-void', 'BR-2026-0004']]) {
        await openRow(ui, number);
        await ui.print(`library-${name}`, () => ui.click('Print', dialog()));
        await ui.click('Close', dialog());
      }
    },
    async (ui) => {
      await ui.open('Library', 'Library reports');
      // Each is asked for other days first, and once it does not load.
      for (const [name, label, reads] of [['stock', 'Stock of each title', 'get_library_stock'], ['received', 'Books received'], ['left', 'Books that left', 'library_moves'], ['register', 'Accession register', 'get_library_register'], ['textbooks-by-class', 'Textbooks by class', 'get_library_stock']]) {
        const last = name === 'textbooks-by-class' ? 'At the end of' : 'Time';
        await ui.pick('Report', label);
        if (reads) {
          ui.failing(reads);
          await ui.pick(last, last === 'Time' ? 'Other days' : 'Another day');
          await ui.set(ui.field(last === 'Time' ? 'To' : 'Day'), '2026-02-28');
          await ui.refuseButton(`library-${name}`, 'Print', 'did not load');
          ui.failing();
          await ui.click('Try again', ui.page());
        }
        await ui.pick(last, last === 'Time' ? '2026' : 'Today');
        await ui.print(`library-${name}`, () => ui.click('Print', ui.page()));
      }
      // The books of a class, to sign: another class first, and once it does not load.
      await ui.pick('Report', 'Books of a class, to sign');
      await ui.pick('Class', 'Grade 10');
      ui.failing('get_library_class');
      await ui.pick('Class', 'Form 3');
      await ui.refuseButton('library-issued', 'Print', 'did not load');
      ui.failing();
      await ui.click('Try again', ui.page());
      await ui.print('library-issued', () => ui.click('Print', ui.page()));
      await ui.pick('List', 'Empty, to write in by hand');
      await ui.print('library-issued-empty', () => ui.click('Print', ui.page()));
    },
    async (ui) => {
      // The report of a year: the whole school, one form, and a year that was brought in. Another
      // year is asked for first, and once it does not load.
      await ui.open('Library', 'Textbook report');
      await ui.until(() => [...ui.page().querySelectorAll('option')].some((one) => one.value === '2024'), 'the years');
      ui.failing('get_library_year');
      await ui.pick('Year', '2024');
      await ui.refuseButton('library-year', 'Print', 'did not load');
      ui.failing();
      await ui.click('Try again', ui.page());
      await ui.pick('Year', '2026');
      await ui.print('library-year', () => ui.click('Print', ui.page()));
      await ui.pick('Class', 'Form 3, all streams');
      await ui.print('library-year-form', () => ui.click('Print', ui.page()));
      await ui.pick('Class', 'All classes');
      await ui.pick('Year', '2025');
      await ui.print('library-year-from-excel', () => ui.click('Print', ui.page()));

      await ui.open('Library', 'Library reports');
      for (const [name, label, reads] of [['years', 'Textbooks, year by year', 'get_library_years'], ['needs', 'Books and learners', 'get_library_needs']]) {
        ui.failing(reads);
        await ui.pick('Report', label);
        await ui.refuseButton(`library-${name}`, 'Print', 'did not load');
        ui.failing();
        await ui.click('Try again', ui.page());
        await ui.print(`library-${name}`, () => ui.click('Print', ui.page()));
      }
    },
    async (ui) => {
      // What is not returned: added up, the whole school, and a note for each learner. Another
      // class is asked for first, and once it does not load.
      await ui.open('Library', 'Not returned');
      await ui.print('library-not-returned', () => ui.click('Print', ui.page()));
      await ui.pick('Class', 'Grade 10');
      ui.failing('get_library_standing');
      await ui.pick('Class', 'The whole school');
      await ui.refuseButton('library-not-returned-learners', 'Print', 'did not load');
      ui.failing();
      await ui.click('Try again', ui.page());
      await ui.print('library-not-returned-learners', () => ui.click('Print', ui.page()));
      await ui.print('library-notes-to-parents', async () => { await ui.click('Notes to parents', ui.page()); await ui.click('Print', dialog()); });
      await ui.pick('Show', 'Library books that are late');
      await ui.print('library-late', () => ui.click('Print', ui.page()));

      // The lost books: those to decide about, and those that are settled. Once they do not load.
      ui.failing('get_library_losses');
      await ui.open('Library', 'Lost books');
      await ui.refuseButton('library-lost', 'Print', 'did not load');
      ui.failing();
      await ui.click('Try again', ui.page());
      await ui.print('library-lost', () => ui.click('Print', ui.page()));
      await ui.pick('Show', 'Settled');
      await ui.print('library-lost-settled', () => ui.click('Print', ui.page()));

      // Who is clear, and a slip for each.
      await ui.open('Library', 'Clearance');
      await ui.pick('Class', 'Grade 10');
      ui.failing('get_library_standing');
      await ui.pick('Class', 'Form 3');
      await ui.refuseButton('library-clearance', 'Print', 'did not load');
      ui.failing();
      await ui.click('Try again', ui.page());
      await ui.print('library-clearance', () => ui.click('Print', ui.page()));
      await ui.print('library-clearance-slips', () => ui.click('slips', ui.page()));

      await ui.open('Library', 'Library reports');
      ui.failing('get_library_losses');
      await ui.pick('Report', 'Lost books and what became of them');
      await ui.refuseButton('library-lost-report', 'Print', 'did not load');
      ui.failing();
      await ui.click('Try again', ui.page());
      await ui.print('library-lost-report', () => ui.click('Print', ui.page()));
    },
    async (ui) => {
      // Library books: what is lent and what is late, what was read, and the books with staff. Each
      // of them once does not load.
      await ui.open('Library', 'Library reports');
      const once = async (name, label, reads) => {
        ui.failing(reads);
        await ui.pick('Report', label);
        await ui.refuseButton(`library-${name}`, 'Print', 'did not load');
        ui.failing();
        await ui.click('Try again', ui.page());
        await ui.print(`library-${name}`, () => ui.click('Print', ui.page()));
      };
      await once('lent', 'Library books, lent and late', 'get_library_lent');
      await ui.pick('Books', 'Only late ones');
      await ui.print('library-lent-late', () => ui.click('Print', ui.page()));
      await once('reading', 'What is read', 'get_library_reading');
      await ui.pick('Added up by', 'Class');
      await ui.print('library-reading-by-class', () => ui.click('Print', ui.page()));
      await ui.pick('Added up by', 'Learner');
      await ui.print('library-reading-by-learner', () => ui.click('Print', ui.page()));
      await once('with-staff', 'Books with staff', 'get_library_lent');
    },
    async (ui) => {
      // Stock counts: the sheets to take along, in both orders and with every number, then what
      // differs so far, and the report of one that is finished. Once a count does not load.
      await ui.open('Library', 'Stock count');
      ui.failing('get_library_count');
      await openLink(ui, 'Textbooks for Biology, April 2026');
      await ui.refuseButton('library-count', 'Print', 'did not load');
      ui.failing();
      await ui.click('Try again', ui.page());
      await ui.print('library-count', () => ui.click('Print', ui.page()));
      await ui.open('Library', 'Stock count');
      (await ui.until(() => [...ui.page().querySelectorAll('a')].find((one) => one.textContent === 'All books, July 2026'), 'the count that goes on')).click();
      await ui.settle();
      await ui.click('Sheets to count with', ui.page());
      const inWindow = (label) => () => ui.field(label, dialog());
      await ui.pick(inWindow('Titles'), 'All of this count');
      await ui.pick(inWindow('Order'), 'Shelf');
      await ui.print('library-count-sheet', () => ui.click('Print', dialog()));
      dialog().querySelectorAll('input[type="radio"]')[1].click();
      await ui.pick(inWindow('Titles'), 'Not counted yet');
      await ui.print('library-count-numbers', () => ui.click('Print', dialog()));
      await ui.click('Close', dialog());
      await ui.click('Differences', ui.page());
      await ui.print('library-count-differences', () => ui.click('Print', ui.page()));
    },
  ],

  // The bursar's sign-in, as the transport manager; Transport is switched on for this scene only.
  transport: [
    async (ui) => {
      ui.failing('get_transport_ways');
      await ui.open('Transport', 'Ways to school');
      await ui.refuseButton('transport-ways', 'Print', 'did not load');
      ui.failing();
      await ui.click('Try again', ui.page());
      await ui.print('transport-ways', () => ui.click('Print', ui.page()));
      await ui.pick('Show', 'Waiting for a seat');
      await ui.print('transport-ways-waiting', () => ui.click('Print', ui.page()));

      ui.failing('get_transport_bus');
      await ui.open('Transport', 'Bus lists');
      await ui.refuseButton('transport-bus', 'Print this bus', 'did not load');
      ui.failing();
      await ui.click('Try again', ui.page());
      await ui.print('transport-bus', () => ui.click('Print this bus', ui.page()));
      await ui.print('transport-buses', () => ui.click('Print every bus', ui.page()));

      await ui.open('Transport', 'Parents');
      await ui.print('transport-bus-codes', () => ui.click('Print', ui.page()));

      ui.failing('get_transport_fares');
      await ui.open('Transport', 'Fares');
      await ui.refuse('transport-fares', async () => {}, 'did not load');
      ui.failing();
      await ui.click('Try again', ui.page());
      await ui.click('Who has paid', ui.page());
      await ui.print('transport-fares', () => ui.click('Print', ui.page()));
    },

    // The buses themselves: bookings, what they cost, their papers, and the reports. In the made-up
    // school no bus was ten minutes late, so that report has nothing to print.
    async (ui) => {
      await ui.open('Transport', 'Bookings');
      await ui.print('transport-bookings', () => ui.click('Print', ui.page()));

      ui.failing('get_transport_costs');
      await ui.open('Transport', 'Fuel and service');
      await ui.refuse('transport-fuel', async () => {}, 'did not load');
      ui.failing();
      await ui.click('Try again', ui.page());
      await ui.print('transport-fuel', () => ui.click('Print', ui.page()));
      await ui.click('Service and repairs', ui.page());
      await ui.print('transport-work', () => ui.click('Print', ui.page()));

      await ui.open('Transport', 'Papers');
      await ui.print('transport-papers', () => ui.click('Print', ui.page()));

      await ui.open('Transport', 'Transport reports');
      for (const id of ['ways', 'riders', 'absences', 'punctual', 'costs', 'months', 'bills']) {
        await ui.set(await ui.until(() => ui.field('Report'), 'the report list'), id);
        await ui.print(`transport-report-${id}`, () => ui.click('Print', ui.page()));
      }
    },
  ],

  // The bursar's sign-in, as the storekeeper; Stores is switched on for this scene only.
  stores: [
    async (ui) => {
      ui.failing('get_store_items');
      await ui.open('Stores', 'Stock');
      await ui.refuseButton('stores-stock', 'Print', 'did not load');
      ui.failing();
      await ui.click('Try again', ui.page());
      await ui.print('stores-stock', () => ui.click('Print', ui.page()));
      await openLink(ui, 'Maize');
      await ui.print('stores-ledger-item', () => ui.click('Print', ui.page()));

      await ui.open('Stores', 'Stock');
      (await ui.until(() => [...ui.page().querySelectorAll('a')].find((one) => one.textContent === 'Count them'), 'Count them')).click();
      await ui.settle();
      await ui.print('stores-count-sheet', () => ui.click('Sheet to count with', ui.page()));

      await ui.open('Stores', 'Stores reports');
      await ui.pick('Kind', 'Food');
      await ui.print('stores-report-stock-food', () => ui.click('Print', ui.page()));
      ui.failing('get_store_ledger');
      await ui.pick('Report', 'Stores ledger');
      await ui.refuseButton('stores-ledger', 'Print', 'did not load');
      ui.failing();
      await ui.click('Try again', ui.page());
      await ui.pick('Kind', 'Every kind');
      await ui.print('stores-ledger', () => ui.click('Print', ui.page()));
      await ui.pick('Report', 'Goods received');
      await ui.print('stores-report-received', () => ui.click('Print', ui.page()));
    },
    async (ui) => {
      await ui.open('Stores', 'Deliveries');
      for (const [no, name] of [['GRN-2026-000001', 'received-note'], ['GRN-2026-000002', 'received-note-gift']]) {
        ui.failing('get_store_deliveries');
        await openRow(ui, no);
        await ui.refuseButton(`stores-${name}`, 'Print');
        ui.failing();
        await ui.click('Try again', dialog());
        await ui.print(`stores-${name}`, () => ui.click('Print', dialog()));
        await ui.click('Close', dialog());
      }
      await ui.pick('Show', 'Taken back');
      await openRow(ui, 'GRN-2026-000003');
      await ui.print('stores-received-note-taken-back', () => ui.click('Print', dialog()));
      await ui.click('Close', dialog());
    },
    async (ui) => {
      await ui.open('Stores', 'Give out');
      for (const [no, name] of [['SIV-2026-000001', 'voucher-food'], ['SIV-2026-000006', 'voucher'], ['SIV-2026-000005', 'voucher-back']]) {
        ui.failing('get_store_issues');
        await openRow(ui, no);
        await ui.refuseButton(`stores-${name}`, 'Print');
        ui.failing();
        await ui.click('Try again', dialog());
        await ui.print(`stores-${name}`, () => ui.click('Print', dialog()));
        await ui.click('Close', dialog());
      }
      await ui.pick('Show', 'Taken back');
      await openRow(ui, 'SIV-2026-000003');
      await ui.print('stores-voucher-taken-back', () => ui.click('Print', dialog()));
      await ui.click('Close', dialog());

      await ui.open('Stores', 'Stores reports');
      ui.failing('get_store_issues');
      await ui.pick('Report', 'Given out');
      await ui.refuseButton('stores-report-given', 'Print', 'did not load');
      ui.failing();
      await ui.click('Try again', ui.page());
      await ui.print('stores-report-given', () => ui.click('Print', ui.page()));
      for (const [show, name] of [['By who got it', 'who'], ['By item', 'item'], ['Back to suppliers', 'back']]) {
        await ui.pick('Show', show);
        await ui.print(`stores-report-given-${name}`, () => ui.click('Print', ui.page()));
      }
    },
    async (ui) => {
      ui.failing('get_store_kitchen');
      await ui.open('Stores', 'Menu and ration');
      await ui.refuseButton('stores-menu', 'Print', 'did not load');
      ui.failing();
      await ui.click('Try again', ui.page());
      await ui.print('stores-menu', () => ui.click('Print', ui.page()));

      await ui.open('Stores', 'Stores reports');
      ui.failing('get_store_food');
      await ui.pick('Report', 'Food');
      await ui.refuseButton('stores-report-food', 'Print', 'did not load');
      ui.failing();
      await ui.click('Try again', ui.page());
      await ui.print('stores-report-food', () => ui.click('Print', ui.page()));
      for (const [show, name] of [['Meal by meal', 'meals'], ['Against the ration', 'ration'], ['How many it was for', 'people']]) {
        await ui.pick('Show', show);
        await ui.print(`stores-report-food-${name}`, () => ui.click('Print', ui.page()));
      }
    },
    async (ui) => {
      await ui.open('Stores', 'Orders');
      for (const [no, name] of [['REQ-2026-000001', 'request-ordered'], ['REQ-2026-000002', 'request']]) {
        ui.failing('get_store_requests');
        await openRow(ui, no);
        await ui.refuseButton(`stores-${name}`, 'Print');
        ui.failing();
        await ui.click('Try again', dialog());
        await ui.print(`stores-${name}`, () => ui.click('Print', dialog()));
        await ui.click('Close', dialog());
      }
      await ui.pick('Show', 'Taken back');
      await openRow(ui, 'REQ-2026-000003');
      await ui.print('stores-request-taken-back', () => ui.click('Print', dialog()));
      await ui.click('Close', dialog());

      await ui.open('Stores', 'Stores reports');
      ui.failing('get_store_items');
      await ui.pick('Report', 'To order');
      await ui.refuseButton('stores-report-to-order', 'Print', 'did not load');
      ui.failing();
      await ui.click('Try again', ui.page());
      await ui.print('stores-report-to-order', () => ui.click('Print', ui.page()));
    },
    async (ui) => {
      await ui.open('Stores', 'Stock count');
      for (const [title, name] of [['Count of everything', 'count'], ['Count of Food', 'count-waiting']]) {
        ui.failing('get_store_counts');
        await openAny(ui, title);
        await ui.until(() => ui.page().textContent.includes('This count did not load'), 'the count that did not load');
        ui.failing();
        await ui.click('Try again', ui.page());
        await ui.print(`stores-${name}`, () => ui.click('Print', ui.page()));
        await openAny(ui, 'All stock counts');
      }
      await openAny(ui, 'Count of Stationery');
      await ui.print('stores-count-sheet-again', () => ui.click('Sheet to count with', ui.page()));

      await ui.open('Stores', 'Write off');
      for (const [no, name] of [['WOF-2026-000001', 'write-off'], ['WOF-2026-000002', 'write-off-waiting']]) {
        ui.failing('get_store_write_offs');
        await openRow(ui, no);
        await ui.refuseButton(`stores-${name}`, 'Print');
        ui.failing();
        await ui.click('Try again', dialog());
        await ui.print(`stores-${name}`, () => ui.click('Print', dialog()));
        await ui.click('Close', dialog());
      }
      await ui.pick('Show', 'Taken back');
      await openRow(ui, 'WOF-2026-000003');
      await ui.print('stores-write-off-taken-back', () => ui.click('Print', dialog()));
      await ui.click('Close', dialog());

      await ui.open('Stores', 'Stores reports');
      for (const [report, fn, name] of [['Stock counts', 'get_store_counts', 'counts'], ['Written off', 'get_store_write_offs', 'written-off'], ['Handing over the store', 'get_store_figures', 'handover']]) {
        ui.failing(fn);
        await ui.pick('Report', report);
        await ui.refuseButton(`stores-report-${name}`, 'Print', 'did not load');
        ui.failing();
        await ui.click('Try again', ui.page());
        if (name === 'handover') {
          await ui.print('stores-report-handover-register', () => ui.click('Print', ui.page()));
          [...ui.page().querySelectorAll('label')].find((one) => one.textContent.includes('Put the asset register')).querySelector('input').click();
          await ui.settle();
        }
        await ui.print(`stores-report-${name}`, () => ui.click('Print', ui.page()));
      }
    },
    async (ui) => {
      await ui.open('Stores', 'Write off');
      await openRow(ui, 'WOF-2026-000004');
      await ui.print('stores-write-off-register', () => ui.click('Print', dialog()));
      await ui.click('Close', dialog());

      ui.failing('get_store_assets');
      await ui.open('Stores', 'Asset register');
      await ui.refuseButton('stores-register', 'Print', 'did not load');
      ui.failing();
      await ui.click('Try again', ui.page());
      await ui.print('stores-register', () => ui.click('Print', ui.page()));
      await ui.pick('Room', 'Computer room');
      await ui.print('stores-register-room', () => ui.click('Print', ui.page()));

      await ui.open('Stores', 'Yearly check');
      for (const [title, name] of [['Check of the whole school', 'check-done'], ['Check of Dining hall', 'check-waiting'], ['Check of Staffroom', 'check-taken-back']]) {
        ui.failing('get_store_asset_checks');
        if (name === 'check-waiting') await openChecked(ui, 'CHK-2026-000003');
        else await openAny(ui, title);
        await ui.until(() => ui.page().textContent.includes('This check did not load'), 'the check that did not load');
        ui.failing();
        await ui.click('Try again', ui.page());
        await ui.print(`stores-${name}`, () => ui.click('Print', ui.page()));
        await openAny(ui, 'All checks');
      }
      await openChecked(ui, 'CHK-2026-000004');
      await ui.print('stores-check-sheet', () => ui.click('Sheet to take along', ui.page()));

      await ui.open('Stores', 'Stores reports');
      await ui.pick('Report', 'Asset register');
      await ui.pick('In the order of', 'Kinds');
      await ui.print('stores-report-register', () => ui.click('Print', ui.page()));
    },
    // Last, because the school then has more in its store: a uniform that a family pays for, and maize in
    // place of fees.
    async (ui) => {
      ui.tables.addFamilies();
      await ui.open('Stores', 'Give out');
      await openRow(ui, 'SIV-2026-000051');
      await ui.print('stores-voucher-family-pays', () => ui.click('Print', dialog()));
      await ui.click('Close', dialog());
      await ui.open('Stores', 'Deliveries');
      await openRow(ui, 'GRN-2026-000050');
      await ui.print('stores-received-note-family', () => ui.click('Print', dialog()));
      await ui.click('Close', dialog());
    },
  ],

  // The bursar's sign-in, as the head of sports; Sports is switched on for this scene only.
  sports: [
    async (ui) => {
      // The consent forms: for those who have not signed, then for everyone. Once the list
      // does not load.
      ui.failing('get_sports_athletes');
      await ui.open('Sports', 'Consent');
      await ui.refuseButton('sports-consent-forms', 'Print forms for these', 'did not load');
      ui.failing();
      await ui.click('Try again', ui.page());
      await ui.print('sports-consent-forms', () => ui.click('Print forms for these', ui.page()));
      await ui.pick('Show', 'All athletes');
      await ui.print('sports-consent-forms-all', () => ui.click('Print forms for these', ui.page()));

      await ui.open('Sports', 'Athletes');
      await ui.print('sports-athletes', () => ui.click('Print', ui.page()));

      // The kit: who has it, what there is, and what was lost. Once it does not load.
      ui.failing('get_sports_kit');
      await ui.open('Sports', 'Kit');
      await ui.refuseButton('sports-kit-out', 'Print', 'did not load');
      ui.failing();
      await ui.click('Try again', ui.page());
      await ui.print('sports-kit-out', () => ui.click('Print', ui.page()));
      await ui.click('What we have', ui.page());
      await ui.print('sports-kit-held', () => ui.click('Print', ui.page()));
      await ui.click('Lost and damaged', ui.page());
      await ui.pick('Show', 'All of 2026, and what is open');
      await ui.print('sports-kit-lost', () => ui.click('Print', ui.page()));

      // Who is not fit, and the injuries counted. Once the list does not load.
      ui.failing('get_sports_not_fit');
      await ui.open('Sports', 'Not fit');
      await ui.refuseButton('sports-not-fit', 'Print', 'did not load');
      ui.failing();
      await ui.click('Try again', ui.page());
      await ui.print('sports-not-fit', () => ui.click('Print', ui.page()));
      await ui.click('Counted', ui.page());
      await ui.print('sports-injuries', () => ui.click('Print', ui.page()));

      // The attendance at training of the first squad.
      await ui.open('Sports', 'Training');
      await ui.click('Attendance', ui.page());
      await ui.print('sports-attendance', () => ui.click('Print', ui.page()));

      // The team of a squad, at home and away. Once the squad does not load, and once who is
      // not fit does not, and once the photos do not.
      await ui.open('Sports', 'Squads');
      ui.failing('get_sports_squad');
      await openLink(ui, 'Netball, Under 17 girls');
      await ui.refuseButton('sports-team', 'Team list', 'did not load');
      ui.failing();
      await ui.click('Try again', ui.page());
      ui.failing('get_sports_not_fit', 'photos');
      await ui.click('Team list', ui.page());
      await ui.refuse('sports-team-without-the-unfit', async () => { await ui.until(() => ui.button('Try again', dialog()), 'the "Try again" button'); ui.button('Print the list', dialog())?.click(); }, 'did not load');
      ui.failing('photos');
      await ui.click('Try again', dialog());
      await ui.set(ui.field('For which match or meet', dialog()), 'County games, Term 2');
      // Pressing it asks for the photos again, and now they come.
      await ui.refuse('sports-team-without-photos', () => { ui.failing(); return ui.click('Print the list', dialog()); }, 'photos did not load');
      await ui.settle();
      await ui.print('sports-team', () => ui.click('Print the list', dialog()));
      [...dialog().querySelectorAll('label')].find((one) => one.textContent.includes('goes away')).querySelector('input').click();
      await ui.settle();
      await ui.print('sports-team-away', () => ui.click('Print the list', dialog()));
      await ui.click('Close', dialog());

      // The sheets of a testing day, blank and with the figures. Once the day does not load.
      await ui.open('Sports', 'Testing');
      ui.failing('get_sports_testing_day');
      await openLink(ui, 'Form 3 and Grade 10, Term 1');
      await ui.refuseButton('sports-testing-sheets', 'Blank sheets', 'did not load');
      ui.failing();
      await ui.click('Try again', ui.page());
      await ui.print('sports-testing-sheets', () => ui.click('Blank sheets', ui.page()));
      await ui.click('All figures', ui.page());
      await ui.print('sports-testing-figures', () => ui.click('Print', ui.page()));

      // The talent list: those still to be looked at, then everyone. Once the list does not load.
      ui.failing('get_sports_talent');
      await ui.open('Sports', 'Talent list');
      await ui.refuseButton('sports-talent', 'Print', 'did not load');
      ui.failing();
      await ui.click('Try again', ui.page());
      await ui.print('sports-talent', () => ui.click('Print', ui.page()));
      await ui.pick('Show', 'Everyone on the list');
      await ui.print('sports-talent-all', () => ui.click('Print', ui.page()));

      // The team list of a fixture to come: whoever is not fit that day is left off. Once the
      // fixture does not load.
      await ui.open('Sports', 'Fixtures');
      ui.failing('get_sports_fixture');
      (await ui.until(() => [...ui.page().querySelectorAll('a')].find((one) => one.textContent === 'League match against Example Academy'), 'the league match')).click();
      await ui.settle();
      await ui.refuseButton('sports-fixture-team', 'Print the team list', 'did not load');
      ui.failing();
      await ui.click('Try again', ui.page());
      await ui.print('sports-fixture-team', () => ui.click('Print the team list', ui.page()));

      // The school records, the results of the year and its medals. Once the records do not load.
      ui.failing('get_sports_records');
      await ui.open('Sports', 'Results and records');
      await ui.refuseButton('sports-records', 'Print', 'did not load');
      ui.failing();
      await ui.click('Try again', ui.page());
      await ui.print('sports-records', () => ui.click('Print', ui.page()));
      await ui.click('Season results', ui.page());
      await ui.print('sports-season', () => ui.click('Print', ui.page()));
      await ui.click('Medals', ui.page());
      await ui.print('sports-medals', () => ui.click('Print', ui.page()));

      // How the term goes for everyone, the reports of all, and the report of one. Once the list
      // does not load, and once the reports do not.
      ui.failing('get_sports_progress');
      await ui.open('Sports', 'Goals and reports');
      await ui.refuseButton('sports-progress', 'Print the reports', 'did not load');
      ui.failing();
      await ui.click('Try again', ui.page());
      await ui.print('sports-progress', () => ui.click('Print', ui.page()));
      ui.failing('get_sports_term_reports');
      await ui.click('Print the reports', ui.page());
      await ui.refuse('sports-reports', async () => { await ui.until(() => ui.button('Try again', dialog()), 'the "Try again" button'); [...dialog().querySelectorAll('button')].find((one) => /^Print/.test(one.textContent.trim()))?.click(); }, 'did not load');
      ui.failing();
      await ui.click('Try again', dialog());
      await ui.print('sports-reports', async () => { (await ui.until(() => [...dialog().querySelectorAll('button')].find((one) => /^Print \d/.test(one.textContent.trim())), 'the reports')).click(); });
      await openLink(ui, 'Faith Wanjiku Kamau');
      await ui.print('sports-report', () => ui.click('Print the report', ui.page()));

      // Who holds a scholarship, and a portfolio. Once each does not load.
      ui.failing('get_sports_scholarships');
      await ui.open('Sports', 'Scholarships');
      await ui.refuseButton('sports-scholarships', 'Print', 'did not load');
      ui.failing();
      await ui.click('Try again', ui.page());
      await ui.pick('Show', 'All, with those that ended');
      await ui.print('sports-scholarships', () => ui.click('Print', ui.page()));
      await ui.open('Sports', 'Portfolios');
      ui.failing('get_sports_portfolio');
      await ui.refuse('sports-portfolio', () => ui.click('Print', ui.page()), 'did not load');
      ui.failing();
      await ui.print('sports-portfolio', () => ui.click('Print', ui.page()));
    },
  ],

  // The bursar, in a school that has the Library and Sports too.
  bursar: [
    async (ui) => {
      ui.failing('get_library_charges');
      await ui.open('Finance', 'Lost books');
      await ui.refuseButton('finance-lost-books', 'Print', 'did not load');
      ui.failing();
      await ui.click('Try again', ui.page());
      await ui.print('finance-lost-books', () => ui.click('Print', ui.page()));

      // The fee of a sport for the term, and lost kit that was charged.
      ui.failing('get_sports_fees', 'get_sports_charges');
      await ui.open('Finance', 'Sports charges');
      await ui.refuseButton('finance-sport-fee', 'Print', 'did not load');
      ui.failing('get_sports_charges');
      await ui.click('Try again', ui.page());
      await ui.pick('Sport', 'Netball, KES 800');
      await ui.print('finance-sport-fee', () => ui.click('Print', ui.page()));
      await ui.click('Lost kit', ui.page());
      await ui.refuseButton('finance-lost-kit', 'Print', 'did not load');
      ui.failing();
      await ui.click('Try again', ui.page());
      await ui.print('finance-lost-kit', () => ui.click('Print', ui.page()));
    },
    // Uniforms from the store that were charged, and maize that is counted as fees, with its receipt. Last,
    // because more is paid then.
    async (ui) => {
      ui.tables.addFamilies();
      ui.failing('get_store_charges', 'get_store_fee_goods');
      await ui.open('Finance', 'Goods and fees');
      await ui.refuseButton('finance-goods-charged', 'Print', 'did not load');
      ui.failing('get_store_fee_goods');
      await ui.click('Try again', ui.page());
      await ui.print('finance-goods-charged', () => ui.click('Print', ui.page()));
      await ui.click('Brought instead of fees', ui.page());
      await ui.refuseButton('finance-goods-for-fees', 'Print', 'did not load');
      ui.failing();
      await ui.click('Try again', ui.page());
      await openRow(ui, 'GRN-2026-000050');
      await ui.set(await ui.until(() => ui.field('Worth of Maize (KES)'), 'the worth of the maize'), '9000');
      await ui.set(ui.field('Worth of Beans (KES)'), '1200');
      const account = ui.field('Booked in the accounts as');
      if (!account.value) await ui.pick('Booked in the accounts as', account.options[1].textContent);
      await ui.click('Count it as fees', dialog());
      await ui.until(() => !ui.button('Count it as fees'), 'the goods that count now');
      await ui.click('Close', dialog());
      await ui.print('finance-goods-for-fees', () => ui.click('Print', ui.page()));
      await openRow(ui, 'GRN-2026-000050');
      dialog().querySelector('a[href*="payments"]').click();
      await ui.until(() => dialog()?.textContent.includes('They brought'), 'the receipt');
      await ui.settle();
      await ui.print('finance-receipt-goods', () => ui.click('Print', dialog()));
      await ui.click('Close', dialog());
    },
  ],

  parent: [
    async (ui) => {
      await ui.until(() => ui.button('Fees'), 'the parent portal');
      await ui.click('Fees');
      const receipt = () => [...document.querySelectorAll('button')].find(b => /receipt|print|⬇|🖨/i.test(b.textContent) && !/statement/i.test(b.textContent));
      await ui.until(receipt, 'a receipt button');
      await ui.print('parent-receipt', async () => { receipt().click(); });
      await ui.print('parent-statement', () => ui.click('Statement'));
      await ui.click('Sports');
      await ui.until(() => ui.button('Print the report'), 'the page of Sports');
      await ui.print('parent-sports-report', () => ui.click('Print the report'));
    },
  ],
};
