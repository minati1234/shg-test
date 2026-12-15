export type UserRole = 'president' | 'secretary' | 'treasurer' | 'member';
export type KycStatus = 'verified' | 'pending' | 'flagged';
export type LedgerType = 'compulsory' | 'voluntary';
export type SavingsTxType = 'deposit' | 'withdrawal' | 'interest';
export type PaymentMode = 'cash' | 'upi' | 'bank';
export type CalcMethod = 'reducing' | 'flat';
export type LoanStatus = 'pending' | 'active' | 'closed' | 'overdue';
export type AttendanceStatus = 'present' | 'late' | 'absent' | 'excused';
export type LinkageStage =
  | 'savings_linked'
  | 'first_dose_ccl'
  | 'second_dose_term'
  | 'cif_rf_linked';

export interface ShgProfile {
  id: string;
  name: string;
  code: string;
  village: string;
  block: string;
  district: string;
  state: string;
  formed_date: string;
  meeting_frequency: string;
  compulsory_monthly_amount: number;
  voluntary_interest_rate: number;
  default_penalty_rate_pct: number;
  grace_period_days: number;
  flat_penalty_fee: number;
  quorum_pct: number;
}

export interface Member {
  id: string;
  member_code: string;
  full_name: string;
  guardian_name: string;
  phone: string;
  role: UserRole;
  aadhaar_last4: string;
  aadhaar_masked: string;
  pan_or_voter_id: string;
  bank_name: string;
  bank_account_no: string;
  ifsc_code: string;
  nominee_name: string;
  nominee_relation: string;
  address: string;
  joined_date: string;
  kyc_status: KycStatus;
  kyc_notes: string;
  photo_url: string;
  is_active: boolean;
  updated_at: string;
}

export interface SavingsTransaction {
  id: string;
  member_id: string;
  ledger_type: LedgerType;
  tx_type: SavingsTxType;
  amount: number;
  tx_date: string;
  month_for: string;
  payment_mode: PaymentMode;
  receipt_no: string;
  notes: string;
  recorded_by: string;
  created_at: string;
  _pendingSync?: boolean;
}

export interface Loan {
  id: string;
  loan_no: string;
  member_id: string;
  purpose: string;
  principal_amount: number;
  annual_interest_rate: number;
  tenure_months: number;
  calc_method: CalcMethod;
  emi_amount: number;
  total_interest: number;
  total_payable: number;
  penalty_rate_pct: number;
  grace_days: number;
  flat_late_fee: number;
  disbursed_date: string;
  first_due_date: string;
  status: LoanStatus;
  approved_by: string;
  notes: string;
  created_at: string;
  _pendingSync?: boolean;
}

export interface LoanRepayment {
  id: string;
  loan_id: string;
  member_id: string;
  installment_no: number;
  payment_date: string;
  due_date: string;
  principal_paid: number;
  interest_paid: number;
  penalty_paid: number;
  penalty_waived: number;
  waiver_reason: string;
  total_paid: number;
  payment_mode: PaymentMode;
  receipt_no: string;
  recorded_by: string;
  created_at: string;
  _pendingSync?: boolean;
}

export interface MeetingAttendance {
  id: string;
  meeting_id: string;
  member_id: string;
  status: AttendanceStatus;
  fine_charged: number;
  notes: string;
}

export interface Meeting {
  id: string;
  meeting_no: number;
  meeting_date: string;
  venue: string;
  agenda: string;
  minutes: string;
  total_members: number;
  present_count: number;
  quorum_met: boolean;
  absence_fine_amount: number;
  register_photo_url: string;
  recorded_by: string;
  created_at: string;
  attendance: MeetingAttendance[];
  _pendingSync?: boolean;
}

export interface BankLinkage {
  id: string;
  bank_name: string;
  branch_name: string;
  account_number: string;
  ifsc_code: string;
  linkage_stage: LinkageStage;
  savings_balance: number;
  ccl_sanctioned_limit: number;
  ccl_drawn_amount: number;
  ccl_outstanding: number;
  term_loan_sanctioned: number;
  term_loan_outstanding: number;
  rf_received: number;
  cif_received: number;
  next_bank_due_date: string;
  next_bank_emi: number;
  bank_sakhi_name: string;
  bank_sakhi_phone: string;
  updated_at: string;
}

export interface BankTransaction {
  id: string;
  tx_date: string;
  category:
    | 'savings_deposit'
    | 'ccl_drawal'
    | 'ccl_repayment'
    | 'rf_grant'
    | 'cif_grant'
    | 'bank_interest'
    | 'bank_charges';
  amount: number;
  reference_no: string;
  description: string;
  recorded_by: string;
  created_at: string;
  _pendingSync?: boolean;
}

export interface ShgSnapshot {
  shgProfile: ShgProfile;
  members: Member[];
  savings: SavingsTransaction[];
  loans: Loan[];
  repayments: LoanRepayment[];
  meetings: Meeting[];
  bankLinkage: BankLinkage;
  bankTransactions: BankTransaction[];
  serverTime: string;
}

export interface SyncMutation {
  id: string;
  type:
    | 'member:create'
    | 'member:update'
    | 'savings:create'
    | 'loan:create'
    | 'loan:approve'
    | 'loan:repay'
    | 'meeting:create'
    | 'bank:update'
    | 'bank:tx';
  payload: Record<string, unknown>;
  actor: {
    role: UserRole;
    memberId: string;
    name: string;
  };
  createdAt: string;
  summary: string;
}

export interface ScheduleInstallment {
  installment_no: number;
  due_date: string;
  opening_balance: number;
  emi_amount: number;
  principal_due: number;
  interest_due: number;
  closing_balance: number;
}

export interface ReceiptData {
  title: string;
  receiptNo: string;
  date: string;
  memberName: string;
  memberCode: string;
  phone: string;
  paymentMode: string;
  items: Array<{ label: string; value: string }>;
  totalLabel: string;
  totalAmount: number;
  footerNote?: string;
}
