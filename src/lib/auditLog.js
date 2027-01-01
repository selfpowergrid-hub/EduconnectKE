// What the audit log says, in words. The database writes a line for every change to a money
// record, with the whole row before and after (fee_audit_row() in supabase/migrations
// 20261226130000), to the titles, deliveries and lost books of the library (20261226150000 and later), to the
// squads and consents of Sports (20270101100000), its testing and talent list (20270102100000), its training
// (20270103100000), competitions (20270104100000), kit and fees (20270107100000), and to who may do what (20261225130000).

import { DEPARTMENTS } from '../modules';
import { LEVELS, roleNames } from '../modules/roles';
import { className, kes, longDate, money, nameOf, subjectName } from './format';
import { DECISIONS, figureWithUnit, GENDERS, GOAL_OUTCOMES, MEASURED, MEASURES, outcomeInWords, RESULTS_BY, squadName, stageInWords, UNITS } from './sports';
import { ENDS, kitInWords, MOVES } from './sportsKit';
import { JOBS, WAYS } from './transport';
import { KINDS_OF_TAKER } from './issues';
import { daysInWords, EATERS, mealName, perHeadInWords, TIMES } from './kitchen';
import { HOW as STORE_HOW } from './counts';
import { CONDITIONS, FROM } from './assets';
import { MOVES as STORE_MOVES, SOURCES as STORE_SOURCES, WHY as STORE_WHY } from './stores';
import { BOOKING_STATES } from './vehicles';

// The records, by kind: [one of them, all of them]. isPart: a line of something else. There are
// thousands of those, so they are left out unless someone asks for them.
const part = (one, many) => ({ one, many, isPart: true });
const record = (one, many = `${one}s`) => ({ one, many });
export const GROUPS = {
  Fees: {
    fee_payments: record('Payment'), fee_receipts: part('Receipt', 'Receipts'), fee_payment_allocations: part('Part of a payment', 'Parts of payments'),
    fee_invoices: record('Invoice'), fee_invoice_items: part('Line of an invoice', 'Lines of invoices'), fee_adjustments: record('Discount'), fee_bursary_awards: record('Bursary', 'Bursaries'), fee_sponsors: record('Sponsor'),
    fee_structures: record('Price of a class', 'Prices of classes'), voteheads: record('Votehead'), fee_categories: record('Fee category', 'Fee categories'), student_votehead_charges: record('Own fee of a learner', 'Own fees of learners'), pocket_money_txns: record('Pocket money', 'Pocket money'),
  },
  'What the school pays': {
    suppliers: record('Supplier'), supplier_invoices: record('Bill'), supplier_invoice_items: part('Line of a bill', 'Lines of bills'), supplier_payments: record('Payment to a supplier', 'Payments to suppliers'), supplier_payment_allocations: part('Part of a payment to a supplier', 'Parts of payments to suppliers'),
    purchase_orders: record('Order'), purchase_order_items: part('Line of an order', 'Lines of orders'), expense_vouchers: record('Petty cash voucher'),
    staff_payroll_profiles: record('Pay of an employee', 'Pay of employees'), payroll_runs: record('Payroll of a month', 'Payrolls'), payslips: part('Payslip', 'Payslips'), statutory_payments: record('Payment of tax or funds', 'Payments of tax and funds'),
  },
  'The books': { gl_journals: record('Entry in the books', 'Entries in the books'), gl_accounts: record('Account in the books', 'Accounts in the books'), bank_accounts: record('Bank or cash account'), fiscal_locks: record('Lock of the books', 'Locks of the books') },
  'The library': { library_titles: record('Title in the library', 'Titles in the library'), library_receipts: record('Delivery of books', 'Deliveries of books'), library_settings: record('Settings of the library', 'Settings of the library'), library_loans: record('Book with someone', 'Books with someone'), library_losses: record('What is done about a lost book', 'What is done about lost books'), library_years: record('Textbook report of a year', 'Textbook reports of years'), library_remarks: record('Remark in a textbook report', 'Remarks in textbook reports'), library_counts: record('Stock count') },
  Sports: { sports: record('Sport'), sport_squads: record('Squad'), sport_squad_members: record('Member of a squad', 'Members of squads'), sport_squad_coaches: record('Coach of a squad', 'Coaches of squads'), sport_consents: record('Consent of a parent', 'Consents of parents'), sport_tests: record('Fitness test'), sport_test_links: record('Tests that matter to a sport', 'Tests that matter to sports'), sport_testing_days: record('Testing day'), sport_results: record('Figure of a testing day', 'Figures of testing days'), sport_nominations: record('Nomination'), sport_decisions: record('Decision about a learner', 'Decisions about learners'), sport_settings: record('Settings of Sports', 'Settings of Sports'), sport_venues: record('Training venue'), sport_sessions: record('Training session'), sport_attendance: record('Mark of a training register', 'Marks of training registers'), sport_unfit: record('Not fit record'), sport_events: record('Event of a sport', 'Events of sports'), sport_fixtures: record('Fixture'), sport_entries: record('Athlete in a fixture', 'Athletes in fixtures'), sport_records: record('School record'), sport_goals: record('Goal of an athlete', 'Goals of athletes'), sport_reviews: record('Words of a coach', 'Words of coaches'), sport_scholarships: record('Sports scholarship'), sport_portfolios: record('Portfolio of an athlete', 'Portfolios of athletes'), sport_kit: record('Kind of kit', 'Kinds of kit'), sport_kit_loans: record('Kit with someone', 'Kit with people'), sport_kit_moves: record('Change of the kit in the store', 'Changes of the kit in the store'), sport_fees: record('Fee of a sport', 'Fees of sports'), sport_fee_charges: record('Sport fee of a learner', 'Sport fees of learners') },
  Transport: { transport_ways: record('Way to school', 'Ways to school'), transport_buses: record('Bus', 'Buses'), transport_routes: record('Route'), transport_stops: record('Stop'), transport_crew: record('Member of a crew', 'Members of crews'), transport_absences: record('Learner who stays away', 'Learners who stay away'), transport_alerts: record('Warning from a bus', 'Warnings from buses'), transport_notices: record('Message to parents', 'Messages to parents'), transport_parent_codes: record('Bus code', 'Bus codes'), transport_trips: record('Trip of a bus', 'Trips of buses'), transport_fares: record('Price of a stop', 'Prices of stops'), transport_fare_charges: record('Bus fare of a learner', 'Bus fares of learners'), transport_fuel: record('Fuel of a bus', 'Fuel of buses'), transport_work: record('Work on a bus', 'Work on buses'), transport_bookings: record('Booking of a bus', 'Bookings of buses'), transport_settings: record('Settings of Transport', 'Settings of Transport'), school_terms: record('Dates of a term', 'Dates of terms') },
  'The store': { store_items: record('Item in the store', 'Items in the store'), store_moves: record('Change of the stock', 'Changes of the stock'), store_deliveries: record('Delivery', 'Deliveries'), store_delivery_lines: part('Line of a delivery', 'Lines of deliveries'), store_issues: record('Issue voucher'), store_issue_lines: part('Line of an issue voucher', 'Lines of issue vouchers'), store_charges: record('What a family pays for from the store', 'What families pay for from the store'), store_takers: record('Place that takes things', 'Places that take things'), store_requests: record('Request to order', 'Requests to order'), store_request_lines: part('Line of a request', 'Lines of requests'), store_counts: record('Stock count of the store', 'Stock counts of the store'), store_count_lines: part('Item in a stock count', 'Items in stock counts'), store_write_offs: record('Paper to write off', 'Papers to write off'), store_write_off_lines: part('Line of a write-off', 'Lines of write-offs'), store_assets: record('Thing on the asset register', 'Things on the asset register'), store_asset_checks: record('Check of the asset register', 'Checks of the asset register'), store_asset_check_lines: part('Thing in a check', 'Things in checks'), store_rooms: record('Room of the asset register', 'Rooms of the asset register'), store_asset_kinds: record('Kind on the asset register', 'Kinds on the asset register'), store_meals: record('Meal of the menu', 'Meals of the menu'), store_meal_lines: part('Ration of a meal', 'Rations of meals'), store_servings: part('Meal that was given out', 'Meals that were given out'), store_settings: record('Setting of the store', 'Settings of the store'), store_places: record('Store or shelf', 'Stores and shelves'), store_kinds: record('Kind of thing in the store', 'Kinds of things in the store') },
  'Who may do what': { staff_roles: record('Roles of a person', 'Roles of people'), role_levels: record('What a role can open', 'What roles can open'), staff_levels: record('Module of one person', 'Modules of one person'), departments: record('Modules of the school', 'Modules of the school') },
};
const RECORDS = Object.assign({}, ...Object.values(GROUPS));
export const PARTS = Object.keys(RECORDS).filter((key) => RECORDS[key].isPart);

const HIDDEN = new Set(['id', 'seq', 'school_id', 'created_at', 'updated_at', 'gl_journal_id', 'txn_group', 'source_id', 'invoice_id', 'invoice_item_id', 'payment_id', 'adjustment_id', 'bursary_id', 'run_id', 'po_id', 'purchase_order_id', 'allocated_by', 'created_by', 'set_at', 'sys_key', 'is_system', 'copy_id', 'title_id', 'loan_id', 'receipt_id', 'item_id', 'store_item_id', 'order_item_id', 'request_line_id', 'given_batch', 'given_at', 'ended_batch', 'ended_at', 'batch_id', 'earlier', 'made_at', 'finish_id', 'left_by', 'line_id']);
const FIELDS = {
  department: 'Module',
  t1: 'Term 1', t2: 'Term 2', t3: 'Term 3', level: 'Can', departments: 'Switched on', app_roles: 'Roles', full_name: 'Name', paid_at: 'Paid on', void_reason: 'Why it is void', voided_at: 'Made void at', voided_by: 'Made void by', recorded_by: 'Recorded by',
  posted_by: 'Put in by', approved_by: 'Approved by', method: 'How', applies_to: 'For', fee_level: 'Class', level_id: 'Class', student_id: 'Learner', supplier_id: 'Supplier', staff_id: 'Employee', votehead_id: 'Votehead', category_id: 'Fee category', sponsor_id: 'Sponsor',
  gl_account_id: 'Account in the books', bank_account_id: 'Paid from', supplier_ref: 'Number of the supplier', lpo_no: 'Order', is_active: 'In use', is_default: 'Fees go here', locked_through: 'Locked up to', set_by: 'By', source_type: 'Kind', txn_at: 'On', terms_days: 'Days to pay', level_ids: 'Classes', isbn: 'ISBN', received_on: 'Came on', source: 'Where from', is_opening: 'Here before the app', from_whom: 'By', reference: 'Delivery note', number_prefix: 'Letters before the number', next_number: 'Next number', loan_days: 'Days a learner keeps a book', loan_limit: 'Most books for one learner', staff_days: 'Days for staff', due_on: 'Due back', renewals: 'Times they had more time', is_staff: 'Staff', reader_name: 'Name', reader_no: 'Admission number', given_on: 'Given on', ended_on: 'Taken back on', ended_how: 'What happened to it', found_on: 'Found on', outcome: 'What is done', asked_by: 'Asked for by', text: 'Remark', origin: 'How', file_name: 'File', made_by: 'By', issued: 'Books given out', returned: 'Books returned', lost: 'Books lost', started_at: 'Started at', finished_at: 'Finished at', titles: 'Titles counted', expected: 'Books that should be there', counted: 'Books counted', missing: 'Books missing', found: 'Books here again', back: 'Books taken back', extra: 'Books too many', paye: 'PAYE', shif: 'SHIF', born_from: 'Born on or after', gender: 'For', position: 'Position or event', may_play: 'May play', may_travel: 'May travel', may_photo: 'Photos may be used', given_by: 'Signed by', consent_words: 'Words of the consent form', is_main: 'Main coach', unit: 'Measured in', best: 'Which is better', lowest: 'Smallest figure', highest: 'Largest figure', testing_day: 'Testing day', result: 'Figure', said: 'What was seen', withdrawn_at: 'Taken back at', for_parents: 'Parents see Sports', talent_percent: 'Best in every 100', talent_places: 'Or among the first', talent_least: 'Only where at least this many did it', starts: 'Starts', effort: 'How hard', holds: 'Squads at the same time', from_day: 'Not fit since', until_day: 'Last day out', earliest_back: 'Not back before', cleared_on: 'Fit again from', cleared_name: 'Cleared by', weekly_hours: 'Most hours of training in a week', jump_percent: 'Jump in training that is flagged, in every 100', head_days: 'Fewest days out after a knock to the head',
  stage: 'Kind', opponent: 'Against', location: 'Place', is_away: 'Away from school', team_place: 'The school finished', our_score: 'Our score', their_score: 'Their score', is_reserve: 'Reserve', played: 'Played', scored: 'Scored', place: 'Place', measured: 'Measured by', results_by: 'Results are', holder: 'Held by', sex: 'For',
  quantity: 'How many', holder_name: 'Name', holder_no: 'Admission number', decided_on: 'Decided on', invoice_no: 'Invoice',
};
const WAY_ENDS = { changed: 'It changed', cleared: 'It was cleared', left: 'They left the school', boards: 'They became a boarder' };
const OUTCOMES = { to_charge: 'Finance is asked to charge it', charged: 'Charged', sent_back: 'Sent back by Finance', replaced: 'Replaced', paid: 'Paid', excused: 'Nobody pays' };
const PLAIN = new Set(['seats', 'year', 'published_year', 'next_number', 'month', 'term', 'period_year', 'period_month', 'priority', 'display_order', 'terms_days', 'sort_order', 'loan_days', 'loan_limit', 'staff_days', 'renewals', 'talent_percent', 'talent_places', 'talent_least', 'minutes', 'holds', 'weekly_hours', 'jump_percent', 'head_days', 'our_score', 'their_score', 'team_place', 'place', 'scored', 'quantity', 'change', 'km', 'next_km', 'people']); // numbers that are no amount

const inOrder = (key) => key.replace(/_/g, ' ').replace(/\b(kra|nssf|shif|mpesa|id)\b/g, (word) => word.toUpperCase());
const capital = (text) => text && text[0].toUpperCase() + text.slice(1);
// Where a word means something else for one kind of record.
const OWN_FIELDS = {
  sport_sessions: { cancelled_at: 'Called off at' }, sport_fixtures: { cancelled_at: 'Called off at', name: 'Name of the competition' },
  sport_entries: { value: 'Result', outcome: 'Instead of a result', position: 'Position' }, sport_records: { value: 'Record' },
  sport_goals: { outcome: 'How it went' }, sport_scholarships: { given_by: 'Given by', from_day: 'From', until_day: 'Last day', note: 'It depends on' },
  sport_portfolios: { for_whom: 'For', agreed_by: 'Parent who agreed', agreed_on: 'Agreed on', words: 'What the school says', with_average: 'With the average in class' },
  transport_ways: { come_by: 'Comes by', go_by: 'Goes home by', on_stop: 'Gets on at', off_stop: 'Gets off at', collect_by: 'May be collected by', collect_phone: 'Their phone', from_day: 'From', to_day: 'Until', ended_why: 'Why it ended' },
  transport_stops: { place: 'Place in the order', latitude: 'North or south', longitude: 'East or west' }, transport_buses: { plate: 'Number plate', insurance_until: 'Insurance until', inspection_until: 'Inspection until' },
  transport_crew: { job: 'What they do', licence_no: 'Licence number', licence_until: 'Licence until', badge_no: 'PSV badge number', badge_until: 'Badge until' },
  transport_absences: { day: 'Day', morning: 'Not in the morning', afternoon: 'Not in the afternoon', told_by: 'Said in the parent portal by' }, transport_notices: { words: 'What it says', until_day: 'Shown until' }, transport_trips: { closed_at: 'Ended by the office at' }, transport_alerts: { message: 'What it says', kind: 'Kind', is_urgent: 'Red', closed_at: 'Closed at', closed_by: 'Closed by', note: 'What was done' },
  transport_fares: { one_way: 'One way', both_ways: 'Both ways' }, transport_fare_charges: { outcome: 'What was decided', what: 'How they ride', fare: 'The fare for that', reason: 'Why' },
  transport_fuel: { km: 'Kilometres', place: 'Station', paid_with: 'Bill in Finance', is_new_meter: 'A new meter' },
  transport_work: { what: 'What was done', km: 'Kilometres', place: 'Garage', next_day: 'Next one by, or good until', next_km: 'Next one at kilometres', paid_with: 'Bill in Finance', is_new_meter: 'A new meter' },
  transport_bookings: { what: 'What for', starts: 'Leaves', ends: 'Is back', people: 'How many travel', contact: 'Who goes along', reason: 'Why not', asked_by: 'Asked by' },
  transport_settings: { latitude: 'North or south', longitude: 'East or west', arrive_at: 'At school by', leave_at: 'Leaves school at', for_parents: 'Parents see the bus' }, school_terms: { starts_on: 'First day', ends_on: 'Last day' },
  store_items: { store_kind: 'Kind', store_place: 'Kept in', unit: 'Counted in', pack: 'Comes in', pack_size: 'How much in one', low_at: 'Order more at', family_price: 'A family pays (KES)', expires: 'It expires', is_active: 'Is used' },
  store_moves: { kind: 'What happened', quantity: 'How much', unit: 'Counted in', cost: 'What it cost, all together', expires_on: 'Expires on', delivery: 'Delivery', voucher: 'Issue voucher', stock_count: 'Stock count', write_off: 'Written off on' },
  store_counts: { count_no: 'Stock count', day: 'Began on', kind: 'Of the kind', place: 'Of what is kept in', note: 'Note', counted_with: 'Counted with', handed_at: 'The numbers were in', handed_by: 'Handed in by', finished_at: 'Finished at', finished_by: 'Finished by', void_reason: 'Why it was taken back', voided_at: 'Taken back at', voided_by: 'Taken back by' },
  store_count_lines: { stock_count: 'Stock count', unit: 'Counted in', pack: 'Comes in', pack_size: 'How much in one', counted: 'There was', day: 'Counted on', counted_at: 'Typed at', counted_until: 'What is in it until', counted_by: 'Counted by', first_counted: 'First typed', expected: 'There should have been', reason: 'Why it differs' },
  store_write_offs: { off_no: 'Paper', day: 'Day', why: 'Why', how: 'What happens to it', to_whom: 'To whom', valued_at: 'Valued at', valued_by: 'Valued by', got: 'Sold for', receipt_no: 'Receipt', decided_by: 'Decided by', note: 'What happened', approved_at: 'Agreed at', approved_by: 'Agreed by', void_reason: 'Why it was taken back', voided_at: 'Taken back at', voided_by: 'Taken back by' },
  store_write_off_lines: { write_off: 'Paper', asset: 'On the asset register', price: 'Price of one', was_missing: 'Of them missing before', was_broken: 'Of them broken before', place: 'Line', unit: 'Counted in', pack: 'Comes in', pack_size: 'How much in one', quantity: 'How much' },
  store_assets: { asset_no: 'Number', name: 'What it is', store_kind: 'Kind', store_room: 'Room', quantity: 'How many', condition: 'Condition', broken: 'Of them broken', missing: 'Of them missing', price: 'Price of one', got_on: 'Came on', source: 'How it came', from_whom: 'From whom', paper_no: 'Receipt or delivery note', serial: 'Serial number', holder: 'Who answers for it', checked_on: 'Last checked' },
  store_asset_checks: { check_no: 'Check', day: 'Day', room: 'Of the room', checked_with: 'Together with', handed_at: 'Handed in at', handed_by: 'Handed in by', finished_at: 'Finished at', finished_by: 'Finished by', void_reason: 'Why it was taken back', voided_at: 'Taken back at', voided_by: 'Taken back by' },
  store_asset_check_lines: { asset_check: 'Check', asset: 'What it is', day: 'Looked at on', seen: 'Found', condition: 'Condition', broken: 'Of them broken', checked_by: 'Looked at by', room: 'Room', holder: 'Who answers for it', quantity: 'On the register', was_condition: 'Condition before', was_broken: 'Broken before' },
  store_issues: { siv_no: 'Issue voucher', day: 'Went out on', to_kind: 'What sort of taker', to_name: 'Given to', level_id: 'Class', taken_by: 'Taken by', what_for: 'What for', book_no: 'Page in the signed book', void_reason: 'Why it was taken back', voided_at: 'Taken back at', voided_by: 'Taken back by', delivery: 'It came with' },
  store_issue_lines: { voucher: 'Issue voucher', place: 'Line', unit: 'Counted in', pack: 'Comes in', pack_size: 'How much in one', quantity: 'How much', to_kit: 'In Sports', delivery: 'It came with' },
  store_requests: { req_no: 'Request to order', day: 'Asked on', note: 'Note', closed_at: 'No longer waits since', close_reason: 'Why the rest is not ordered', closed_by: 'Closed by', void_reason: 'Why it was taken back', voided_at: 'Taken back at', voided_by: 'Taken back by' },
  store_request_lines: { request: 'Request to order', place: 'Line', unit: 'Counted in', pack: 'Comes in', pack_size: 'How much in one', quantity: 'How much', left_then: 'Left on that day', a_day: 'Used in a day' },
  store_deliveries: { grn_no: 'Goods received note', day: 'Came on', source: 'Where from', from_name: 'From', note_no: 'Delivery note or receipt', inspected_by: 'Inspected by', void_reason: 'Why it was taken back', voided_at: 'Taken back at', voided_by: 'Taken back by', for_order: 'Order', for_bill: 'Bill', for_receipt: 'Counted as fees on receipt', fee_reason: 'Why it does not count as fees', fee_decided_on: 'Decided on', fee_decided_by: 'Decided by' },
  store_charges: { voucher: 'Issue voucher', to_name: 'Given to', amount: 'The family pays', reason: 'Why, or how it was paid', decided_by: 'Decided by', unit: 'Counted in' }, fee_payments: { goods_account_id: 'Goods, booked as', narration: 'What it was' },
  store_delivery_lines: { delivery: 'Goods received note', place: 'Line', unit: 'Counted in', pack: 'Came in', pack_size: 'How much in one', delivered: 'Came', rejected: 'Rejected', reason: 'Why it was rejected', cost: 'What it cost, all together', expires_on: 'Expires on' },
  store_meals: { time: 'Time', name: 'What there is', days: 'On which days', eaters: 'Who eats it', staff: 'And how many of the staff' }, store_meal_lines: { meal: 'Meal', place: 'Line', unit: 'Counted in', per_head: 'What one person gets' },
  store_servings: { voucher: 'Issue voucher', day: 'Eaten on', time: 'Time', name: 'What there was', people: 'Given out for', expected: 'By the app', is_more: 'More of it' },
  store_settings: { chair: 'Chairperson of the committee', members: 'Members of the committee', needs_goods: 'A bill waits for its goods' },
  purchase_orders: { egp_no: 'Number in e-GP' }, purchase_order_items: { store_size: 'How much of the item in one', store_word: 'Comes in' }, supplier_invoice_items: { store_size: 'How much of the item in one', store_word: 'Comes in' },
  supplier_invoices: { closes_order: 'Last bill for its order', over_reason: 'Why it is more than the order' },
  sport_kit: { price: 'Price of a new one', place: 'Kept in' }, sport_kit_moves: { kind: 'What happened', change: 'More or less' }, sport_fee_charges: { outcome: 'What was decided', reason: 'Why they do not pay' },
};
const fieldName = (key, entity) => OWN_FIELDS[entity]?.[key] || FIELDS[key] || capital(inOrder(key.replace(/_no$/, ' number').replace(/_id$/, '')));
const departmentName = (key) => DEPARTMENTS.find((one) => one.key === key)?.label || key;
export const timeOf = (at) => `${longDate(at)}, ${new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;

// names: (key, id) => the name of what stands behind an id, or nothing.
function valueOf(key, value, row, names) {
  if (value === null || value === undefined || value === '') return '–';
  if (key === 'app_roles') return roleNames(value) || 'None: the sign-in is switched off';
  if (key === 'departments') return value.map(departmentName).join(', ') || 'None';
  if (key === 'department') return departmentName(value);
  if (key === 'role' && row.department) return roleNames([value]);
  if (key === 'level' && row.department) return LEVELS[row.department]?.find((one) => one.id === value)?.name || value;
  if (key === 'fee_level' || key === 'level_id') return className(value);
  if (key === 'kind' && row.item) return STORE_MOVES[value] || value;
  if (key === 'inspected_by' || key === 'members') return value.join(', ') || 'Nobody';
  if (key === 'to_kind') return value === 'place' ? 'A place' : value === 'supplier' ? 'Back to the supplier' : KINDS_OF_TAKER[value] || value;
  if (row.off_no) { if (key === 'why') return STORE_WHY[value] || value; if (key === 'how') return STORE_HOW[value] || value; if (key === 'valued_by') return value; if (key === 'decided_by') return value.join(', ') || 'Nobody'; if (key === 'got' || key === 'valued_at') return kes(value); }
  if (key === 'kind' && row.count_no) return value;
  if (key === 'counted_until') return value === 'infinity' ? 'The end of that day' : timeOf(value);
  if (key === 'taken_by') return value; // someone who signs, not someone of the app
  if (key === 'source' && row.grn_no) return STORE_SOURCES[value] || value;
  if (['delivered', 'rejected', 'store_size', 'left_then', 'a_day', 'counted', 'first_counted', 'expected'].includes(key)) return Number(value).toLocaleString('en-KE', { maximumFractionDigits: 3 });
  if (row.eaters || row.meal) { if (key === 'time') return TIMES[value] || value; if (key === 'eaters') return EATERS[value] || value; if (key === 'days') return daysInWords(value); if (key === 'staff') return String(value); if (key === 'per_head') return perHeadInWords(row); }
  if (row.store_kind !== undefined || row.item) { if (key === 'unit') return value; if (['pack_size', 'low_at', 'quantity'].includes(key)) return Number(value).toLocaleString('en-KE', { maximumFractionDigits: 3 }); }
  if (row.asset_no || row.asset) {
    if (key === 'condition' || key === 'was_condition') return CONDITIONS[value] || value;
    if (key === 'source') return FROM[value] || value;
    if (['quantity', 'broken', 'missing', 'seen', 'was_broken', 'was_missing'].includes(key)) return String(Number(value));
    if (key === 'price') return kes(value);
  }
  if (key === 'given_by' || key === 'agreed_by') return value; // the name of a parent, not someone of the app
  if (key === 'kind' && row.kit) return MOVES[value] || value;
  if (key === 'ended_how' && row.kit) return ENDS.find((one) => one.id === value)?.label || value;
  if (key === 'come_by' || key === 'go_by') return WAYS[value] || value;
  if (key === 'collect_by') return value;
  if (key === 'ended_why') return WAY_ENDS[value] || value;
  if (key === 'job') return JOBS[value] || value;
  if (key === 'state' && BOOKING_STATES[value]) return BOOKING_STATES[value].label;
  if (key === 'latitude' || key === 'longitude') return String(value);
  if (key === 'gender') return GENDERS[value] || value;
  if (key === 'measures') return MEASURES[value] || value;
  if (key === 'unit') return UNITS[value] || value;
  if (key === 'best') return value === 'less' ? 'Less is better' : 'More is better';
  if (key === 'lowest' || key === 'highest') return figureWithUnit(value, row.unit);
  if (key === 'decision') return DECISIONS.find((one) => one.id === value)?.label || 'Taken back';
  if (key === 'stage') return stageInWords(value);
  if (key === 'sex') return value === 'F' ? 'Girls' : 'Boys';
  if (key === 'results_by') return RESULTS_BY[value] || value;
  if (key === 'measured') return MEASURED[value] || value;
  // Only an entry of a fixture: a lost book has an outcome of its own.
  if (key === 'outcome' && row.fixture) return outcomeInWords(value) || value;
  if (key === 'outcome' && row.goal) return GOAL_OUTCOMES.find((one) => one.id === value)?.label || value;
  if (/_(id|by)$/.test(key)) return names(key, value) || 'Not known';
  if (key === 'outcome') return OUTCOMES[value] || value;
  if (key === 'origin') return value === 'file' ? 'Brought in from Excel' : 'Closed in the app';
  if (key === 'level_ids') return value.map((code) => className(code)).join(', ') || 'Everyone';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number') return PLAIN.has(key) ? String(value) : money(value);
  if (Array.isArray(value) && value.every((one) => typeof one !== 'object')) return value.join(', ') || 'None';
  if (typeof value === 'object') return JSON.stringify(value);
  if (/^\d{4}-\d\d-\d\dT\d\d:/.test(value)) return timeOf(value);
  if (/^\d{4}-\d\d-\d\d$/.test(value)) return longDate(value);
  return ['status', 'kind', 'method', 'source', 'source_type', 'applies_to', 'mode', 'calc', 'ended_how', 'effort'].includes(key) ? capital(value === 'mpesa' ? 'M-PESA' : inOrder(value)) : value;
}

// The title of a fixture, as the database gives it.
const sportFixtureTitle = (fixture) => `${fixture.name || stageInWords(fixture.stage)}${fixture.opponent ? ` against ${fixture.opponent}` : ''}`;

const WORDS = { voided: 'made void', void: 'made void', cancelled: 'cancelled', approved: 'approved', posted: 'put in the books' };
const DONE = { insert: 'added', update: 'changed', delete: 'removed' };
export const ACTIONS = { insert: 'Added', update: 'Changed', delete: 'Removed' };

// One line of the log: { title, about, isChange, changes: [{ key, name, from, to }] }. changes: what
// is not the same any more; for something new or removed, all that it had.
export function readEntry(entry, names) {
  const { action, entity, before, after } = entry;
  const row = after || before || {};
  const isChange = action === 'update' && before && after;
  const keys = [...new Set([...Object.keys(before || {}), ...Object.keys(after || {})])].filter((key) => !HIDDEN.has(key));
  const isSame = (key) => JSON.stringify(before[key]) === JSON.stringify(after[key]);
  const changes = keys.filter((key) => (isChange ? !isSame(key) : row[key] !== null && row[key] !== '')).map((key) => ({
    key, name: fieldName(key, entity), from: valueOf(key, before?.[key], before || row, names), to: valueOf(key, after?.[key], after || row, names),
  }));
  const status = isChange && before.status !== after.status && WORDS[after.status];
  const isVoid = isChange && !before.is_void && after.is_void;
  const ofCount = isChange && entity === 'library_counts' && (after.finished_at ? 'finished' : 'opened again');
  const of = (key) => row[key] && names(key, row[key]);
  // What the database writes into a line of Sports: the sport, the squad, the coach and the test by name.
  const ofSports = entity.startsWith('sport') && [
    entity === 'sport_squads' ? squadName(row) : ['sports', 'sport_tests', 'sport_testing_days', 'sport_venues', 'sport_kit'].includes(entity) && row.name,
    row.kit && kitInWords(row), row.holder_name, of('student_id'), row.squad, row.coach, ['sport_test_links', 'sport_nominations', 'sport_decisions', 'sport_goals', 'sport_reviews', 'sport_scholarships', 'sport_kit', 'sport_fees', 'sport_fee_charges'].includes(entity) && row.sport,
    row.test, row.testing_day, entity === 'sport_consents' && String(row.year),
    ['sport_sessions', 'sport_attendance'].includes(entity) && row.day && longDate(row.day),
    entity === 'sport_events' && `${row.name}, ${row.sport}`,
    entity === 'sport_fixtures' && sportFixtureTitle(row), entity === 'sport_fixtures' && (row.squad || row.sport), entity === 'sport_fixtures' && row.day && longDate(row.day),
    entity === 'sport_entries' && row.fixture, entity === 'sport_entries' && row.event,
    ['sport_goals', 'sport_reviews', 'sport_fees', 'sport_fee_charges'].includes(entity) && `Term ${row.term} ${row.year}`, row.goal, entity === 'sport_scholarships' && row.given_by, row.for_whom && `for ${row.for_whom}`,
    entity === 'sport_records' && `${row.event}, ${row.sport}`, entity === 'sport_records' && row.holder,
    entity === 'sport_kit_moves' && MOVES[row.kind]?.toLowerCase(), ['sport_kit_loans', 'sport_fees', 'sport_fee_charges'].includes(entity) && row.amount, row.invoice_no,
  ];
  const ofTransport = (entity.startsWith('transport_') || entity === 'school_terms') && [entity !== 'transport_ways' && row.name, of('student_id'), row.person, row.bus, entity === 'transport_stops' && row.route, entity === 'transport_absences' && row.day && longDate(row.day), entity === 'transport_alerts' && row.message, entity === 'transport_notices' && row.words, entity === 'transport_fares' && row.stop, entity === 'transport_fares' && row.route, entity === 'transport_fare_charges' && row.what, ['transport_fares', 'transport_fare_charges'].includes(entity) && `Term ${row.term} ${row.year}`, ['transport_fuel', 'transport_work'].includes(entity) && row.day && longDate(row.day), ['transport_work', 'transport_bookings'].includes(entity) && row.what, entity === 'transport_bookings' && row.starts && longDate(row.starts), ['transport_fare_charges', 'transport_fuel', 'transport_work'].includes(entity) && row.amount, row.invoice_no, entity === 'school_terms' && `Term ${row.term} ${row.year}`];
  const ofStores = entity.startsWith('store_') && [row.eaters ? mealName(row) : row.meal, row.grn_no, row.siv_no, row.req_no, row.count_no, row.off_no, row.asset_no, row.check_no, row.asset, row.asset_check, row.store_room, entity === 'store_asset_checks' && row.room, entity === 'store_counts' && (row.kind || row.place), entity === 'store_issues' && (row.level_id ? className(row.level_id, row.to_name) : row.to_name), row.item || (!row.eaters && !row.meal && row.name) || (entity === 'store_delivery_lines' && row.description), row.store_kind, entity === 'store_deliveries' && (of('supplier_id') || row.from_name), row.delivery, row.voucher, row.request, row.stock_count, row.write_off, entity === 'store_moves' && row.day && longDate(row.day)];
  const about = (ofSports || ofTransport || ofStores || [
    row.invoice_no || row.receipt_no || row.voucher_no || row.bill_no || row.lpo_no || row.journal_no,
    row.role && row.department ? `${roleNames([row.role])}, ${departmentName(row.department)}` : row.full_name && row.department ? `${row.full_name}, ${departmentName(row.department)}` : row.full_name || row.name || row.reader_name || row.staff_name || row.payee || row.description || row.memo || row.code,
    !row.reader_name && (of('student_id') || of('supplier_id') || of('staff_id')), row.reader_name && `${row.title}, ${row.number}`, (row.fee_level || row.level_id) && className(row.fee_level || row.level_id), entity === 'fee_structures' && of('votehead_id'),
    row.locked_through && longDate(row.locked_through), ...(entity.startsWith('library_') && row.year && !row.reader_name ? [String(row.year), row.class, row.subject && subjectName(row.subject)] : []), ['amount', 'total'].map((key) => row[key]).find((value) => typeof value === 'number' && value !== 0),
  ]).filter(Boolean).map((one) => (typeof one === 'number' ? kes(one) : one));
  return {
    title: `${RECORDS[entity]?.one || capital(inOrder(entity))} ${status || ofCount || (isVoid ? 'made void' : DONE[action] || action)}`, about: [...new Set(about)].join(', '),
    isChange, changes,
  };
}

// (key, id) => name, from the lists that this person may see.
export function namesFrom({ staff, students, ...lists }) {
  const of = (rows, name, id = 'id') => new Map((rows || []).map((one) => [one[id], typeof name === 'function' ? name(one) : one[name]]));
  const [people, accounts] = [of(staff, 'full_name', 'auth_user_id'), of(lists.accounts, 'name')];
  const byKey = {
    staff_id: of(staff, 'full_name'), student_id: of(students, nameOf), supplier_id: of(lists.suppliers, 'name'), votehead_id: of(lists.voteheads, 'description'), sponsor_id: of(lists.sponsors, 'name'),
    category_id: of(lists.categories, 'name'), bank_account_id: of(lists.banks, 'name'), gl_account_id: accounts, goods_account_id: accounts, account_id: accounts,
  };
  return (key, id) => (key.endsWith('_by') ? people : byKey[key])?.get(id);
}
