import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { calculateLoanSchedule } from './calculators.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(__dirname, 'data');
const uploadsDir = path.join(__dirname, 'uploads');
const registersDir = path.join(uploadsDir, 'registers');
const kycDir = path.join(uploadsDir, 'kyc');

for (const dir of [dataDir, uploadsDir, registersDir, kycDir]) {
  fs.mkdirSync(dir, { recursive: true });
}

export const dbPath = process.env.SHG_DB_PATH || path.join(dataDir, 'shg_sakhi.sqlite');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS shg_profile (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      code TEXT NOT NULL,
      village TEXT NOT NULL,
      block TEXT NOT NULL,
      district TEXT NOT NULL,
      state TEXT NOT NULL,
      formed_date TEXT NOT NULL,
      meeting_frequency TEXT NOT NULL DEFAULT 'monthly',
      compulsory_monthly_amount REAL NOT NULL DEFAULT 200,
      voluntary_interest_rate REAL NOT NULL DEFAULT 4,
      default_penalty_rate_pct REAL NOT NULL DEFAULT 2,
      grace_period_days INTEGER NOT NULL DEFAULT 5,
      flat_penalty_fee REAL NOT NULL DEFAULT 25,
      quorum_pct INTEGER NOT NULL DEFAULT 70
    );

    CREATE TABLE IF NOT EXISTS members (
      id TEXT PRIMARY KEY,
      member_code TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      guardian_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('president','secretary','treasurer','member')),
      pin TEXT NOT NULL DEFAULT '1234',
      aadhaar_last4 TEXT NOT NULL,
      aadhaar_masked TEXT NOT NULL,
      pan_or_voter_id TEXT DEFAULT '',
      bank_name TEXT DEFAULT '',
      bank_account_no TEXT DEFAULT '',
      ifsc_code TEXT DEFAULT '',
      nominee_name TEXT DEFAULT '',
      nominee_relation TEXT DEFAULT '',
      address TEXT DEFAULT '',
      joined_date TEXT NOT NULL,
      kyc_status TEXT NOT NULL DEFAULT 'pending' CHECK(kyc_status IN ('verified','pending','flagged')),
      kyc_notes TEXT DEFAULT '',
      photo_url TEXT DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS savings_transactions (
      id TEXT PRIMARY KEY,
      member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
      ledger_type TEXT NOT NULL CHECK(ledger_type IN ('compulsory','voluntary')),
      tx_type TEXT NOT NULL CHECK(tx_type IN ('deposit','withdrawal','interest')),
      amount REAL NOT NULL CHECK(amount > 0),
      tx_date TEXT NOT NULL,
      month_for TEXT DEFAULT '',
      payment_mode TEXT NOT NULL DEFAULT 'cash' CHECK(payment_mode IN ('cash','upi','bank')),
      receipt_no TEXT NOT NULL,
      notes TEXT DEFAULT '',
      recorded_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS loans (
      id TEXT PRIMARY KEY,
      loan_no TEXT UNIQUE NOT NULL,
      member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
      purpose TEXT NOT NULL,
      principal_amount REAL NOT NULL CHECK(principal_amount > 0),
      annual_interest_rate REAL NOT NULL,
      tenure_months INTEGER NOT NULL CHECK(tenure_months > 0),
      calc_method TEXT NOT NULL CHECK(calc_method IN ('reducing','flat')),
      emi_amount REAL NOT NULL,
      total_interest REAL NOT NULL,
      total_payable REAL NOT NULL,
      penalty_rate_pct REAL NOT NULL DEFAULT 2,
      grace_days INTEGER NOT NULL DEFAULT 5,
      flat_late_fee REAL NOT NULL DEFAULT 25,
      disbursed_date TEXT NOT NULL,
      first_due_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('pending','active','closed','overdue')),
      approved_by TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS loan_repayments (
      id TEXT PRIMARY KEY,
      loan_id TEXT NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
      member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
      installment_no INTEGER NOT NULL,
      payment_date TEXT NOT NULL,
      due_date TEXT NOT NULL,
      principal_paid REAL NOT NULL DEFAULT 0,
      interest_paid REAL NOT NULL DEFAULT 0,
      penalty_paid REAL NOT NULL DEFAULT 0,
      penalty_waived REAL NOT NULL DEFAULT 0,
      waiver_reason TEXT DEFAULT '',
      total_paid REAL NOT NULL,
      payment_mode TEXT NOT NULL DEFAULT 'cash' CHECK(payment_mode IN ('cash','upi','bank')),
      receipt_no TEXT NOT NULL,
      recorded_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS meetings (
      id TEXT PRIMARY KEY,
      meeting_no INTEGER NOT NULL,
      meeting_date TEXT NOT NULL,
      venue TEXT NOT NULL,
      agenda TEXT NOT NULL,
      minutes TEXT DEFAULT '',
      total_members INTEGER NOT NULL DEFAULT 0,
      present_count INTEGER NOT NULL DEFAULT 0,
      quorum_met INTEGER NOT NULL DEFAULT 1,
      absence_fine_amount REAL NOT NULL DEFAULT 20,
      register_photo_url TEXT DEFAULT '',
      recorded_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS meeting_attendance (
      id TEXT PRIMARY KEY,
      meeting_id TEXT NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
      member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
      status TEXT NOT NULL CHECK(status IN ('present','late','absent','excused')),
      fine_charged REAL NOT NULL DEFAULT 0,
      notes TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS bank_linkage (
      id TEXT PRIMARY KEY,
      bank_name TEXT NOT NULL,
      branch_name TEXT NOT NULL,
      account_number TEXT NOT NULL,
      ifsc_code TEXT NOT NULL,
      linkage_stage TEXT NOT NULL CHECK(linkage_stage IN ('savings_linked','first_dose_ccl','second_dose_term','cif_rf_linked')),
      savings_balance REAL NOT NULL DEFAULT 0,
      ccl_sanctioned_limit REAL NOT NULL DEFAULT 0,
      ccl_drawn_amount REAL NOT NULL DEFAULT 0,
      ccl_outstanding REAL NOT NULL DEFAULT 0,
      term_loan_sanctioned REAL NOT NULL DEFAULT 0,
      term_loan_outstanding REAL NOT NULL DEFAULT 0,
      rf_received REAL NOT NULL DEFAULT 0,
      cif_received REAL NOT NULL DEFAULT 0,
      next_bank_due_date TEXT DEFAULT '',
      next_bank_emi REAL NOT NULL DEFAULT 0,
      bank_sakhi_name TEXT DEFAULT '',
      bank_sakhi_phone TEXT DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS bank_transactions (
      id TEXT PRIMARY KEY,
      tx_date TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('savings_deposit','ccl_drawal','ccl_repayment','rf_grant','cif_grant','bank_interest','bank_charges')),
      amount REAL NOT NULL,
      reference_no TEXT DEFAULT '',
      description TEXT DEFAULT '',
      recorded_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sync_log (
      id TEXT PRIMARY KEY,
      client_mutation_id TEXT UNIQUE NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      synced_at TEXT NOT NULL
    );
  `);
}

export function seedIfEmpty() {
  const existing = db.prepare('SELECT COUNT(*) AS cnt FROM shg_profile').get();
  if (existing.cnt > 0) return;

  const now = '2026-12-14T10:00:00.000Z';

  db.prepare(`
    INSERT INTO shg_profile (
      id, name, code, village, block, district, state, formed_date,
      meeting_frequency, compulsory_monthly_amount, voluntary_interest_rate,
      default_penalty_rate_pct, grace_period_days, flat_penalty_fee, quorum_pct
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'SHG-001',
    'Ujala Mahila Mandal SHG',
    'UP-LKO-SIT-042',
    'Rampur Kala',
    'Bakshi Ka Talab',
    'Lucknow',
    'Uttar Pradesh',
    '2024-04-10',
    'monthly',
    200,
    4.5,
    2,
    5,
    25,
    70
  );

  const members = [
    ['MEM-001', 'SHG-01', 'Sunita Devi', 'Ramesh Kumar', '9876543210', 'president', '1111', '4821', 'XXXX-XXXX-4821', 'ABCDE1234F', 'Bank of Baroda', '33410100019281', 'BARB0BKTLCK', 'Ramesh Kumar', 'Husband', 'Ward 2, Rampur Kala', '2024-04-10', 'verified', 'Aadhaar & Bank Passbook verified by Block Mission Manager'],
    ['MEM-002', 'SHG-02', 'Kavita Yadav', 'Suresh Yadav', '9876543211', 'secretary', '2222', '7390', 'XXXX-XXXX-7390', 'UVXYZ5678K', 'Bank of Baroda', '33410100019304', 'BARB0BKTLCK', 'Suresh Yadav', 'Husband', 'Ward 1, Rampur Kala', '2024-04-10', 'verified', 'Register signature & Voter ID verified'],
    ['MEM-003', 'SHG-03', 'Meena Kumari', 'Mahesh Pal', '9876543212', 'treasurer', '3333', '1945', 'XXXX-XXXX-1945', 'LMNOP9012R', 'Aryavart Bank', '45120001882910', 'ARYB0000412', 'Anjali Pal', 'Daughter', 'Ward 3, Rampur Kala', '2024-04-10', 'verified', 'Bank Sakhi verified KYC'],
    ['MEM-004', 'SHG-04', 'Rekha Verma', 'Dinesh Verma', '9876543213', 'member', '4444', '6502', 'XXXX-XXXX-6502', 'VOT8829103', 'Bank of Baroda', '33410100020112', 'BARB0BKTLCK', 'Dinesh Verma', 'Husband', 'Ward 2, Rampur Kala', '2024-04-15', 'verified', 'Verified during annual audit'],
    ['MEM-005', 'SHG-05', 'Pooja Sharma', 'Rajesh Sharma', '9876543214', 'member', '4444', '3318', 'XXXX-XXXX-3318', 'VOT9182734', 'State Bank of India', '201988271104', 'SBIN0004192', 'Rajesh Sharma', 'Husband', 'Ward 4, Rampur Kala', '2024-05-01', 'verified', 'All KYC documents uploaded'],
    ['MEM-006', 'SHG-06', 'Geeta Rawat', 'Mohan Rawat', '9876543215', 'member', '4444', '9047', 'XXXX-XXXX-9047', '', 'Aryavart Bank', '45120001993812', 'ARYB0000412', 'Mohan Rawat', 'Husband', 'Ward 3, Rampur Kala', '2024-06-12', 'pending', 'Awaiting updated bank passbook page'],
    ['MEM-007', 'SHG-07', 'Lakshmi Nishad', 'Kailash Nishad', '9876543216', 'member', '4444', '5129', 'XXXX-XXXX-5129', 'PQRS3344T', 'Bank of Baroda', '33410100022911', 'BARB0BKTLCK', 'Suman Nishad', 'Sister', 'Ward 5, Rampur Kala', '2024-08-20', 'verified', 'Verified'],
    ['MEM-008', 'SHG-08', 'Anita Chauhan', 'Vikram Chauhan', '9876543217', 'member', '4444', '8274', 'XXXX-XXXX-8274', '', '', '', '', 'Vikram Chauhan', 'Husband', 'Ward 4, Rampur Kala', '2025-11-05', 'flagged', 'Bank account & IFSC missing; needs update before loan eligibility'],
  ];

  const insertMember = db.prepare(`
    INSERT INTO members (
      id, member_code, full_name, guardian_name, phone, role, pin,
      aadhaar_last4, aadhaar_masked, pan_or_voter_id, bank_name, bank_account_no,
      ifsc_code, nominee_name, nominee_relation, address, joined_date,
      kyc_status, kyc_notes, photo_url, is_active, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', 1, ?)
  `);

  for (const m of members) {
    insertMember.run(...m, now);
  }

  // Savings transactions (compulsory ₹200/month across Sep, Oct, Nov, Dec 2026 + voluntary deposits)
  const insertSav = db.prepare(`
    INSERT INTO savings_transactions (
      id, member_id, ledger_type, tx_type, amount, tx_date, month_for,
      payment_mode, receipt_no, notes, recorded_by, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  let savIdx = 1;
  const months = [
    { m: '2026-09', d: '2026-09-10' },
    { m: '2026-10', d: '2026-10-10' },
    { m: '2026-11', d: '2026-11-10' },
    { m: '2026-12', d: '2026-12-10' },
  ];

  for (const m of members) {
    for (const mo of months) {
      // Leave MEM-006 & MEM-008 unpaid for Dec 2026 so arrears/collections show realistically
      if (mo.m === '2026-12' && (m[0] === 'MEM-006' || m[0] === 'MEM-008')) continue;
      insertSav.run(
        `SAV-${String(savIdx).padStart(3, '0')}`,
        m[0],
        'compulsory',
        'deposit',
        200,
        mo.d,
        mo.m,
        savIdx % 3 === 0 ? 'upi' : 'cash',
        `RCP-S-${1000 + savIdx}`,
        `Monthly compulsory savings for ${mo.m}`,
        'Meena Kumari',
        `${mo.d}T11:00:00.000Z`
      );
      savIdx++;
    }
  }

  // Voluntary savings deposits & one withdrawal
  const voluntaryRows = [
    ['MEM-001', 'deposit', 1500, '2026-09-15', '2026-09', 'upi', 'Festival harvest surplus'],
    ['MEM-002', 'deposit', 1000, '2026-10-12', '2026-10', 'cash', 'Dairy income savings'],
    ['MEM-003', 'deposit', 2000, '2026-10-20', '2026-10', 'bank', 'Tailoring unit profit'],
    ['MEM-004', 'deposit', 800, '2026-11-14', '2026-11', 'cash', 'Vegetable sales surplus'],
    ['MEM-004', 'withdrawal', 300, '2026-12-02', '2026-12', 'cash', 'School books emergency'],
    ['MEM-005', 'deposit', 1200, '2026-11-18', '2026-11', 'upi', 'Poultry earnings'],
    ['MEM-007', 'deposit', 600, '2026-12-05', '2026-12', 'cash', 'Voluntary top-up'],
  ];

  for (const v of voluntaryRows) {
    insertSav.run(
      `SAV-${String(savIdx).padStart(3, '0')}`,
      v[0],
      'voluntary',
      v[1],
      v[2],
      v[3],
      v[4],
      v[5],
      `RCP-V-${1000 + savIdx}`,
      v[6],
      'Meena Kumari',
      `${v[3]}T12:00:00.000Z`
    );
    savIdx++;
  }

  // Loans: 1 Reducing-Balance active (with 1 overdue installment so penalty logic shines!), 1 Flat-Rate active, 1 Pending approval
  const loanSpecs = [
    {
      id: 'LN-001',
      loan_no: 'SHG-LN-2026-01',
      member_id: 'MEM-004',
      purpose: 'Buffalo Dairy Unit Expansion',
      principal_amount: 24000,
      annual_interest_rate: 12,
      tenure_months: 12,
      calc_method: 'reducing',
      penalty_rate_pct: 2,
      grace_days: 5,
      flat_late_fee: 25,
      disbursed_date: '2026-09-12',
      first_due_date: '2026-10-10',
      status: 'overdue',
      approved_by: 'Sunita Devi',
      notes: 'Sanctioned from CCL 1st Dose linkage fund',
    },
    {
      id: 'LN-002',
      loan_no: 'SHG-LN-2026-02',
      member_id: 'MEM-005',
      purpose: 'Solar Sewing Machine & Boutique',
      principal_amount: 15000,
      annual_interest_rate: 10,
      tenure_months: 10,
      calc_method: 'flat',
      penalty_rate_pct: 2,
      grace_days: 5,
      flat_late_fee: 25,
      disbursed_date: '2026-10-12',
      first_due_date: '2026-11-10',
      status: 'active',
      approved_by: 'Sunita Devi',
      notes: 'Flat-rate micro-enterprise loan',
    },
    {
      id: 'LN-003',
      loan_no: 'SHG-LN-2026-03',
      member_id: 'MEM-007',
      purpose: 'Kharif/Rabi Seed & Drip Irrigation',
      principal_amount: 10000,
      annual_interest_rate: 12,
      tenure_months: 6,
      calc_method: 'reducing',
      penalty_rate_pct: 2,
      grace_days: 5,
      flat_late_fee: 25,
      disbursed_date: '2026-12-12',
      first_due_date: '2027-01-10',
      status: 'pending',
      approved_by: '',
      notes: 'Awaiting President sanction in Dec meeting',
    },
  ];

  const insertLoan = db.prepare(`
    INSERT INTO loans (
      id, loan_no, member_id, purpose, principal_amount, annual_interest_rate,
      tenure_months, calc_method, emi_amount, total_interest, total_payable,
      penalty_rate_pct, grace_days, flat_late_fee, disbursed_date, first_due_date,
      status, approved_by, notes, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const loanSchedules = {};
  for (const spec of loanSpecs) {
    const calc = calculateLoanSchedule({
      principal: spec.principal_amount,
      annualRatePct: spec.annual_interest_rate,
      tenureMonths: spec.tenure_months,
      calcMethod: spec.calc_method,
      firstDueDate: spec.first_due_date,
    });
    loanSchedules[spec.id] = calc.schedule;
    insertLoan.run(
      spec.id,
      spec.loan_no,
      spec.member_id,
      spec.purpose,
      spec.principal_amount,
      spec.annual_interest_rate,
      spec.tenure_months,
      spec.calc_method,
      calc.emi_amount,
      calc.total_interest,
      calc.total_payable,
      spec.penalty_rate_pct,
      spec.grace_days,
      spec.flat_late_fee,
      spec.disbursed_date,
      spec.first_due_date,
      spec.status,
      spec.approved_by,
      spec.notes,
      `${spec.disbursed_date}T10:30:00.000Z`
    );
  }

  // Repayments: LN-001 paid Oct installment on time; Nov & Dec are overdue as of 2026-12-14!
  // LN-002 paid Nov & Dec on time.
  const insertRep = db.prepare(`
    INSERT INTO loan_repayments (
      id, loan_id, member_id, installment_no, payment_date, due_date,
      principal_paid, interest_paid, penalty_paid, penalty_waived, waiver_reason,
      total_paid, payment_mode, receipt_no, recorded_by, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const ln1Inst1 = loanSchedules['LN-001'][0];
  insertRep.run(
    'REP-001',
    'LN-001',
    'MEM-004',
    1,
    '2026-10-10',
    ln1Inst1.due_date,
    ln1Inst1.principal_due,
    ln1Inst1.interest_due,
    0,
    0,
    '',
    ln1Inst1.emi_amount,
    'cash',
    'RCP-L-2001',
    'Meena Kumari',
    '2026-10-10T11:20:00.000Z'
  );

  const ln2Inst1 = loanSchedules['LN-002'][0];
  insertRep.run(
    'REP-002',
    'LN-002',
    'MEM-005',
    1,
    '2026-11-10',
    ln2Inst1.due_date,
    ln2Inst1.principal_due,
    ln2Inst1.interest_due,
    0,
    0,
    '',
    ln2Inst1.emi_amount,
    'upi',
    'RCP-L-2002',
    'Meena Kumari',
    '2026-11-10T11:30:00.000Z'
  );

  const ln2Inst2 = loanSchedules['LN-002'][1];
  insertRep.run(
    'REP-003',
    'LN-002',
    'MEM-005',
    2,
    '2026-12-10',
    ln2Inst2.due_date,
    ln2Inst2.principal_due,
    ln2Inst2.interest_due,
    0,
    0,
    '',
    ln2Inst2.emi_amount,
    'upi',
    'RCP-L-2003',
    'Meena Kumari',
    '2026-12-10T11:35:00.000Z'
  );

  // Meetings & Attendance
  db.prepare(`
    INSERT INTO meetings (
      id, meeting_no, meeting_date, venue, agenda, minutes,
      total_members, present_count, quorum_met, absence_fine_amount,
      register_photo_url, recorded_by, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'MTG-001',
    31,
    '2026-11-10',
    'Panchayat Bhawan, Rampur Kala',
    'Monthly savings collection, loan recovery review, bank CCL drawal plan',
    'All 7 present members deposited ₹200 compulsory savings. Approved ₹15,000 tailoring loan disbursement.',
    8,
    7,
    1,
    20,
    '',
    'Kavita Yadav',
    '2026-11-10T12:30:00.000Z'
  );

  db.prepare(`
    INSERT INTO meetings (
      id, meeting_no, meeting_date, venue, agenda, minutes,
      total_members, present_count, quorum_met, absence_fine_amount,
      register_photo_url, recorded_by, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'MTG-002',
    32,
    '2026-12-10',
    'Sunita Devi Courtyard, Rampur Kala',
    'December savings, overdue EMI follow-up for Rekha Verma, KYC completion for Anita & Geeta',
    'Quorum achieved (6/8). Discussed Rabi crop loan request from Lakshmi Nishad.',
    8,
    6,
    1,
    20,
    '',
    'Kavita Yadav',
    '2026-12-10T13:00:00.000Z'
  );

  const insertAtt = db.prepare(`
    INSERT INTO meeting_attendance (id, meeting_id, member_id, status, fine_charged, notes)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  let attIdx = 1;
  for (const m of members) {
    const st1 = m[0] === 'MEM-008' ? 'absent' : 'present';
    insertAtt.run(`ATT-${attIdx++}`, 'MTG-001', m[0], st1, st1 === 'absent' ? 20 : 0, st1 === 'absent' ? 'Out of station' : '');
    const st2 = m[0] === 'MEM-006' ? 'absent' : m[0] === 'MEM-008' ? 'excused' : m[0] === 'MEM-004' ? 'late' : 'present';
    insertAtt.run(`ATT-${attIdx++}`, 'MTG-002', m[0], st2, st2 === 'absent' ? 20 : 0, st2 === 'excused' ? 'Medical leave informed' : '');
  }

  // Bank Linkage
  db.prepare(`
    INSERT INTO bank_linkage (
      id, bank_name, branch_name, account_number, ifsc_code, linkage_stage,
      savings_balance, ccl_sanctioned_limit, ccl_drawn_amount, ccl_outstanding,
      term_loan_sanctioned, term_loan_outstanding, rf_received, cif_received,
      next_bank_due_date, next_bank_emi, bank_sakhi_name, bank_sakhi_phone, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'BNK-001',
    'Bank of Baroda',
    'Bakshi Ka Talab (BKT)',
    '33410100088421',
    'BARB0BKTLCK',
    'first_dose_ccl',
    38450,
    150000,
    60000,
    42000,
    0,
    0,
    15000,
    50000,
    '2026-12-25',
    4500,
    'Meena Kumari',
    '9876543212',
    now
  );

  const insertBankTx = db.prepare(`
    INSERT INTO bank_transactions (id, tx_date, category, amount, reference_no, description, recorded_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const bankTxs = [
    ['BTX-001', '2026-06-15', 'rf_grant', 15000, 'NRLM-RF-8821', 'Revolving Fund (RF) grant credited from UPSRLM', 'Meena Kumari'],
    ['BTX-002', '2026-08-20', 'cif_grant', 50000, 'CLF-CIF-1920', 'Community Investment Fund (CIF) via Prerna CLF', 'Meena Kumari'],
    ['BTX-003', '2026-09-05', 'ccl_drawal', 60000, 'BOB-CCL-4410', '1st Dose CCL withdrawal for member dairy & boutique loans', 'Sunita Devi'],
    ['BTX-004', '2026-11-24', 'ccl_repayment', 18000, 'BOB-UTR-9102', 'Quarterly CCL principal + interest repayment to Bank of Baroda', 'Meena Kumari'],
    ['BTX-005', '2026-12-11', 'savings_deposit', 4800, 'BOB-DEP-7721', 'Monthly SHG cash box surplus deposited into bank savings A/C', 'Meena Kumari'],
  ];

  for (const b of bankTxs) {
    insertBankTx.run(...b, `${b[1]}T14:00:00.000Z`);
  }
}
