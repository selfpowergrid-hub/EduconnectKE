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

  // Open a page from the menus: first its department, for those who have more than one.
  async function open(department, item) {
    const menu = (name) => document.querySelector(`nav[aria-label="${name}"]`);
    const link = (name, label) => [...(menu(name)?.querySelectorAll('a') || [])].find(a => words(a) === label);
    await ready(() => menu('Departments') || menu('Pages'), 'the menus');
    link('Departments', department)?.click();
    await settle();
    (await ready(() => link('Pages', item), `"${item}" in the menu`)).click();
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
      results.push({ name, kind: doc.kind, data: doc.data });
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
  const refuseButton = (name, label) => refuse(name, async () => {
    await ready(() => button('Try again'), 'the "Try again" button');
    button(label)?.click();
  }, 'This did not load');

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

  return { results, until: ready, settle, page, button, click, clickText, field, set, pick, open, print, refuse, refuseButton, change, leaveAndReturn, failing };
}

// Run a report for something else first, then as wanted, and then change the box again:
// what is printed must be what was run last, under its own name and dates.
async function runAmidChanges(ui, root, label, other) {
  const box = () => ui.field(label, root);
  const wanted = (await ui.until(box, `the "${label}" box`)).value;
  await ui.set(box(), other);
  await ui.click('Run', root);
  await ui.set(box(), wanted);
  await ui.click('Run', root);
  await ui.set(box(), other);
}

const FORM_3 = async (ui) => { await ui.pick('Level', 'Senior Secondary'); await ui.pick('Class', 'Form 3'); };

export const SCENES = {
  admin: [
    // ------------------------------------------------------------- Academics
    async (ui) => {
      await ui.open('Academics', 'Analysis');
      await FORM_3(ui);
      await ui.pick('Term', 'Term 2');
      const list = () => [...ui.page().querySelectorAll('select')].find(s => [...s.options].some(o => o.value === 'topbottom'));
      const reports = [...(await ui.until(list, 'the report list')).options].map(o => o.value);
      for (const id of reports) {
        await ui.set(list(), id);
        await ui.print(`exams-analysis-${id}`, () => ui.click('🖨️ Print'));
      }
      await ui.set(list(), 'merit');
      await ui.click('B&W');
      await ui.print('exams-analysis-merit-black-and-white', () => ui.click('🖨️ Print'));
    },
    async (ui) => {
      await ui.open('Academics', 'Marksheets');
      await ui.pick('Level', 'All Levels');
      await ui.pick('Class', 'Form 3');
      await ui.pick('Term', 'Term 2');
      for (const mode of ['Broadsheet', 'Marks', 'Grades']) {
        await ui.click(mode, ui.page());
        await ui.print(`exams-marksheet-${mode.toLowerCase()}`, () => ui.click('Print Marksheet'));
      }
      await ui.pick('Class', 'Grade 8');
      await ui.click('Broadsheet', ui.page());
      await ui.print('exams-marksheet-broadsheet-grade-8', () => ui.click('Print Marksheet'));
    },
    async (ui) => {
      await ui.open('Academics', 'Report cards');
      ui.failing('marks', 'get_class_marks');
      await FORM_3(ui);
      await ui.pick('Term', 'Term 2');
      await ui.refuseButton('exams-report-cards-class', 'Generate Bulk PDF');
      ui.failing();
      await ui.click('Try again');
      await ui.print('exams-report-cards-class', () => ui.click('Generate Bulk PDF'));
      const fees = [...ui.page().querySelectorAll('input[type="checkbox"]')].find(b => b.parentElement.textContent.includes('fees box'));
      fees.click();
      await ui.settle();
      await ui.clickText('1002', ui.page());
      await ui.print('exams-report-card-one-learner', () => ui.click('Print Report'));
      await document.fonts.ready;
      await ui.print('exams-report-card-download', () => ui.click('Download PDF'));
      await ui.pick('Level', 'Junior Secondary');
      await ui.pick('Class', 'Grade 8');
      await ui.print('exams-report-cards-grade-8', () => ui.click('Generate Bulk PDF'));
    },
    async (ui) => {
      await ui.open('Academics', 'Attendance');
      await ui.pick('Level', 'Senior Secondary');
      await ui.pick(() => ui.field('Class') || ui.field('Grade / Form'), 'Form 3');
      const today = ui.field('Date').value;
      await ui.set(ui.field('Date'), '2026-07-14');
      await ui.set(ui.field('Date'), today);
      await ui.print('exams-attendance-register', () => ui.click('🖨️ Print'));
      await ui.click('Attendance Summary');
      await ui.print('exams-attendance-summary', () => ui.click('🖨️ Print'));
    },
    async (ui) => {
      await ui.open('Academics', 'School reports');
      for (const id of ['students', 'guardians', 'emergency', 'kemis', 'enrolment']) {
        await ui.set(await ui.until(() => ui.field('Report'), 'the report list'), id);
        await ui.print(`school-${id}`, () => ui.click('🖨️ Print'));
      }
    },

    // ---------------------------------------------------------------- People
    async (ui) => {
      await ui.open('People', 'Learners');
      await ui.print('people-student-list', () => ui.click('Print'));
    },
    async (ui) => {
      await ui.open('People', 'Staff');
      await ui.click('View Report');
      await ui.print('people-staff-list', () => ui.click('Staff Report (PDF)'));
      await ui.click('View Report');
      await ui.print('people-staff-by-department', () => ui.click('Per Department Report'));
    },

    // --------------------------------------------------------------- Finance
    async (ui) => {
      await ui.open('Finance', 'Fee structure');
      await ui.click('Level Pricing');
      await ui.pick('Level', 'Senior');
      await ui.print('finance-fee-structure', () => ui.click('🖨 Print / PDF'));
    },
    async (ui) => {
      await ui.open('Finance', 'Fee balances');
      const listWith = (text) => () => [...ui.page().querySelectorAll('select')].find(s => [...s.options].some(o => o.text.includes(text)));
      await ui.pick(listWith('Senior Secondary'), 'Senior Secondary');
      await ui.pick(listWith('Form 3'), 'Form 3');
      await ui.pick(listWith('2025'), '2025');
      await ui.pick(listWith('2025'), '2026');
      for (const [adm, name] of [['1002', 'paid-by-instalments'], ['1005', 'overpaid'], ['1007', 'with-bursary']]) {
        await ui.clickText(adm);
        await ui.print(`finance-fee-statement-${name}`, () => ui.click('Statement (PDF)'));
        await ui.click('Close');
      }
      await ui.clickText('Payments', ui.page());
      const receipts = () => [...ui.page().querySelectorAll('button')].filter(b => b.textContent.includes('Receipt') && b.closest('tr'));
      await ui.until(() => receipts().length, 'the payments list');
      const row = (test) => receipts().find(b => test(b.closest('tr').textContent));
      ui.failing('fee_payment_allocations');
      await ui.refuse('finance-receipt', () => receipts()[0].click(), 'The receipt did not load');
      ui.failing();
      for (const [name, test] of [['finance-receipt', t => t.includes('SMP') && !t.includes('VOID')], ['finance-receipt-void', t => t.includes('VOID')]]) {
        row(test).click();
        await ui.settle();
        await ui.print(name, () => ui.click('🖨 Print'));
        await ui.click('Close');
      }
    },
    async (ui) => {
      await ui.open('Finance', 'Fee reports');
      const years = () => [...ui.page().querySelectorAll('select')].find(s => [...s.options].some(o => o.text === '2025'));
      await ui.pick(years, '2025');
      await ui.pick(years, '2026');
      for (const [label, name] of [['Collection Summary', 'collection-summary'], ['Aged Balances', 'aged-balances'], ['Arrears', 'arrears'], ['Defaulters & Reminders', 'defaulters'],
        ['Overpayments', 'overpayments'], ['Fee Clearance', 'fee-clearance'], ['Daily Collections', 'daily-collections'], ['Receipts Register', 'receipts-register'],
        ['Cashier Summary', 'cashier-summary'], ['Votehead Collections', 'votehead-collections'], ['Concessions Register', 'concessions']]) {
        await ui.click(label);
        await ui.print(`finance-${name}`, () => ui.click('🖨 Print'));
      }
    },
    async (ui) => {
      await ui.open('Finance', 'Pocket money');
      const list = await ui.until(() => [...ui.page().querySelectorAll('select')].find(s => [...s.options].some(o => o.text === 'Senior Secondary')), 'the level list');
      await ui.set(list, 'Senior Secondary');
      const row = await ui.until(() => [...ui.page().querySelectorAll('tr')].find(r => r.textContent.includes('1001')), 'learner 1001');
      await ui.print('finance-pocket-money-statement', () => ui.click('🧾 Statement', row));
    },
    async (ui) => {
      await ui.open('Finance', 'Banking and cash');
      const accounts = () => [...ui.page().querySelectorAll('select')].find(s => [...s.options].some(o => o.text === 'Main Bank Account') && s.closest('div').parentElement.textContent.includes('CSV'));
      await ui.pick(accounts, 'M-PESA Paybill');
      await ui.set(ui.field('From'), '2026-01-01');
      await ui.pick(accounts, 'Main Bank Account');
      await ui.print('finance-cashbook', () => ui.click('🖨 Print'));
    },
    async (ui) => {
      await ui.open('Finance', 'Suppliers and bills');
      const inRow = (label) => ui.until(() => [...ui.page().querySelectorAll('tr')].find(r => r.textContent.includes(label)), label);
      await ui.click('Payments', ui.page());
      for (const [no, name] of [['PV-2026-000001', 'payment-voucher'], ['PV-2026-000003', 'payment-voucher-void']]) {
        const row = await inRow(no);
        ui.failing('supplier_payment_allocations');
        await ui.refuse(`finance-${name}`, () => ui.click('🖨', row), `${no} was not printed`);
        ui.failing();
        await ui.print(`finance-${name}`, () => ui.click('🖨', row));
      }
      await ui.click('LPOs', ui.page());
      for (const [no, name] of [['LPO-2026-000001', 'purchase-order'], ['LPO-2026-000003', 'purchase-order-cancelled']]) {
        const row = await inRow(no);
        ui.failing('purchase_order_items');
        await ui.refuse(`finance-${name}`, () => ui.click('🖨', row), `The items of ${no} did not load`);
        ui.failing();
        await ui.print(`finance-${name}`, () => ui.click('🖨', row));
      }
      await ui.click('Petty Cash', ui.page());
      const voucher = await inRow('PCV-2026-000003');
      await ui.print('finance-petty-cash-voucher', () => ui.click('🖨', voucher));

      await ui.click('Reports', ui.page());
      const card = (title) => ui.until(() => [...ui.page().querySelectorAll('div')].filter(d => d.style.border && words(d).startsWith(title)).pop(), title);
      const statement = await card('Supplier statement');
      await ui.pick(() => statement.querySelector('select'), 'Mwangaza Stationers');
      const another = [...statement.querySelector('select').options].find(o => o.text === 'Tumaini Hardware').value;
      await runAmidChanges(ui, statement, 'Supplier', another);
      await ui.print('finance-supplier-statement', () => ui.click('🖨 Print', statement));
      const aging = await card('AP aging');
      await runAmidChanges(ui, aging, 'As of', '2026-03-31');
      await ui.print('finance-supplier-aging', () => ui.click('🖨 Print', aging));
      const expenses = await card('Expense summary by account');
      await ui.set(ui.field('From', expenses), '2026-01-01');
      await runAmidChanges(ui, expenses, 'To', '2026-03-31');
      await ui.print('finance-expense-summary', () => ui.click('🖨 Print', expenses));
    },
    async (ui) => {
      await ui.open('Finance', 'Payroll');
      await ui.click('Run Payroll', ui.page());
      await ui.pick('Open a run', 'May 2026');
      ui.failing('payslips');
      await ui.pick('Open a run', 'April 2026');
      await ui.refuseButton('finance-payroll-register', 'Muster roll');
      ui.failing();
      await ui.pick('Open a run', 'June 2026');
      await ui.print('finance-payroll-register', () => ui.click('Muster roll'));
      const row = await ui.until(() => [...ui.page().querySelectorAll('tr')].find(r => r.textContent.includes('Samuel Otieno') && r.querySelector('button')), 'Samuel Otieno');
      ui.failing('payslip_lines');
      await ui.refuse('finance-payslip', () => ui.click('🖨', row), 'The payslip for Samuel Otieno was not printed');
      ui.failing();
      await ui.print('finance-payslip', () => ui.click('🖨', row));
      await ui.click('P9', ui.page());
      await ui.pick('Employee', 'Mary Achieng');
      await ui.click('View', ui.page());
      await ui.pick('Employee', 'Samuel Otieno');
      await ui.click('View', ui.page());
      await ui.pick('Employee', 'Mary Achieng');
      await ui.print('finance-p9-tax-card', () => ui.click('Print P9'));
    },
    async (ui) => {
      await ui.open('Finance', 'Final accounts');
      const print = (name) => ui.print(`finance-${name}`, () => ui.click('🖨 Print', ui.page()));
      await ui.click('Trial Balance', ui.page());
      await runAmidChanges(ui, ui.page(), 'As at', '2026-03-31');
      await print('trial-balance');
      await ui.click('Income & Expenditure', ui.page());
      await runAmidChanges(ui, ui.page(), 'To', '2026-03-31');
      await print('income-and-expenditure');
      await ui.click('Balance Sheet', ui.page());
      await runAmidChanges(ui, ui.page(), 'As at', '2026-03-31');
      await print('balance-sheet');
      await ui.click('Account Detail', ui.page());
      await ui.pick('Account', 'Fees Receivable');
      const another = [...ui.field('Account').options].find(o => o.text.startsWith('1010')).value;
      await runAmidChanges(ui, ui.page(), 'Account', another);
      await print('account-detail');
    },
  ],

  teacher: [
    async (ui) => {
      const box = (adm) => [...ui.page().querySelectorAll('tbody tr')].find(r => words(r.cells[0]) === adm)?.querySelector('input');
      const type = async (adm, text) => ui.set(await ui.until(() => box(adm), `learner ${adm}`), text);
      await ui.change('marks-typed-by-a-teacher', async () => {
        await ui.open('Academics', 'Mark entry');
        await ui.pick('Level', 'Senior Secondary');
        await ui.pick('Grade', 'Form 3');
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
        await ui.until(() => words(ui.page()).includes('unsaved'), 'the message about unsaved marks');
        await type('1002', '12');
        ui.failing();
        window.dispatchEvent(new Event('online'));
        await ui.until(() => !Object.keys(localStorage).some(key => key.startsWith('marks_draft_')), 'the marks to be saved');
      }, [
        '- 1002 Mathematics CAT 1 Term 2 2026', '+ 1002 Mathematics CAT 1 Term 2 2026: 11',
        '- 1003 Mathematics CAT 1 Term 2 2026', '+ 1003 Mathematics CAT 1 Term 2 2026: missed',
        '- 1004 Mathematics CAT 1 Term 2 2026',
        '- 1002 Chemistry CAT 1 Term 2 2026', '+ 1002 Chemistry CAT 1 Term 2 2026: 12',
      ]);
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
    },
  ],
};
