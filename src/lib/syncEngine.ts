import {
  Loan,
  LoanRepayment,
  Meeting,
  Member,
  SavingsTransaction,
  ShgSnapshot,
  SyncMutation,
} from '../types';
import { calculateLoanSchedule, round2 } from './calculators';

function maskAadhaarLocal(raw: string): { last4: string; masked: string } {
  const digits = String(raw || '').replace(/\D/g, '');
  const last4 = digits.slice(-4).padStart(4, '0');
  return { last4, masked: `XXXX-XXXX-${last4}` };
}

export function makeLocalId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `${prefix}-${rand}`;
}

/**
 * Optimistically applies a SyncMutation to the local ShgSnapshot so offline edits
 * reflect immediately in the UI and persist in IndexedDB.
 */
export function applyOptimisticMutation(
  snapshot: ShgSnapshot,
  mut: SyncMutation
): ShgSnapshot {
  const next: ShgSnapshot = {
    ...snapshot,
    members: [...snapshot.members],
    savings: [...snapshot.savings],
    loans: [...snapshot.loans],
    repayments: [...snapshot.repayments],
    meetings: [...snapshot.meetings],
    bankLinkage: { ...snapshot.bankLinkage },
    bankTransactions: [...snapshot.bankTransactions],
  };

  const p = mut.payload as Record<string, any>;
  const now = mut.createdAt;

  switch (mut.type) {
    case 'member:create': {
      const { last4, masked } = maskAadhaarLocal(p.aadhaar_number || '0000');
      const newMember: Member = {
        id: p.id,
        member_code:
          p.member_code || `SHG-${String(next.members.length + 1).padStart(2, '0')}`,
        full_name: p.full_name,
        guardian_name: p.guardian_name || '',
        phone: p.phone,
        role: p.role || 'member',
        aadhaar_last4: last4,
        aadhaar_masked: masked,
        pan_or_voter_id: p.pan_or_voter_id || '',
        bank_name: p.bank_name || '',
        bank_account_no: p.bank_account_no || '',
        ifsc_code: String(p.ifsc_code || '').toUpperCase(),
        nominee_name: p.nominee_name || '',
        nominee_relation: p.nominee_relation || '',
        address: p.address || '',
        joined_date: p.joined_date || now.slice(0, 10),
        kyc_status: p.kyc_status || 'pending',
        kyc_notes: p.kyc_notes || '',
        photo_url: p.photo_data_url || p.photo_url || '',
        is_active: true,
        updated_at: now,
      };
      next.members.push(newMember);
      break;
    }

    case 'member:update': {
      next.members = next.members.map((m) => {
        if (m.id !== p.id) return m;
        const aadhaar = p.aadhaar_number
          ? maskAadhaarLocal(p.aadhaar_number)
          : { last4: m.aadhaar_last4, masked: m.aadhaar_masked };
        return {
          ...m,
          full_name: p.full_name ?? m.full_name,
          guardian_name: p.guardian_name ?? m.guardian_name,
          phone: p.phone ?? m.phone,
          role: p.role ?? m.role,
          aadhaar_last4: aadhaar.last4,
          aadhaar_masked: aadhaar.masked,
          pan_or_voter_id: p.pan_or_voter_id ?? m.pan_or_voter_id,
          bank_name: p.bank_name ?? m.bank_name,
          bank_account_no: p.bank_account_no ?? m.bank_account_no,
          ifsc_code: String(p.ifsc_code ?? m.ifsc_code).toUpperCase(),
          nominee_name: p.nominee_name ?? m.nominee_name,
          nominee_relation: p.nominee_relation ?? m.nominee_relation,
          address: p.address ?? m.address,
          kyc_status: p.kyc_status ?? m.kyc_status,
          kyc_notes: p.kyc_notes ?? m.kyc_notes,
          photo_url: p.photo_data_url || p.photo_url || m.photo_url,
          updated_at: now,
        };
      });
      break;
    }

    case 'savings:create': {
      const tx: SavingsTransaction = {
        id: p.id,
        member_id: p.member_id,
        ledger_type: p.ledger_type,
        tx_type: p.tx_type || 'deposit',
        amount: round2(p.amount),
        tx_date: p.tx_date || now.slice(0, 10),
        month_for: p.month_for || (p.tx_date || now).slice(0, 7),
        payment_mode: p.payment_mode || 'cash',
        receipt_no: p.receipt_no,
        notes: p.notes || '',
        recorded_by: mut.actor.name,
        created_at: now,
        _pendingSync: true,
      };
      next.savings.unshift(tx);
      break;
    }

    case 'loan:create': {
      const calc = calculateLoanSchedule({
        principal: p.principal_amount,
        annualRatePct: p.annual_interest_rate,
        tenureMonths: p.tenure_months,
        calcMethod: p.calc_method,
        firstDueDate: p.first_due_date,
      });
      const initialStatus = mut.actor.role === 'president' ? 'active' : 'pending';
      const newLoan: Loan = {
        id: p.id,
        loan_no:
          p.loan_no ||
          `SHG-LN-${now.slice(0, 4)}-${String(next.loans.length + 1).padStart(2, '0')}`,
        member_id: p.member_id,
        purpose: p.purpose,
        principal_amount: round2(p.principal_amount),
        annual_interest_rate: Number(p.annual_interest_rate),
        tenure_months: Number(p.tenure_months),
        calc_method: p.calc_method,
        emi_amount: calc.emi_amount,
        total_interest: calc.total_interest,
        total_payable: calc.total_payable,
        penalty_rate_pct: Number(p.penalty_rate_pct ?? 2),
        grace_days: Number(p.grace_days ?? 5),
        flat_late_fee: Number(p.flat_late_fee ?? 25),
        disbursed_date: p.disbursed_date || now.slice(0, 10),
        first_due_date: p.first_due_date,
        status: initialStatus,
        approved_by: initialStatus === 'active' ? mut.actor.name : '',
        notes: p.notes || '',
        created_at: now,
        _pendingSync: true,
      };
      next.loans.unshift(newLoan);
      break;
    }

    case 'loan:approve': {
      next.loans = next.loans.map((l) =>
        l.id === p.id
          ? {
              ...l,
              status: p.status || 'active',
              approved_by: mut.actor.name,
              _pendingSync: true,
            }
          : l
      );
      break;
    }

    case 'loan:repay': {
      const totalPaid = round2(
        Number(p.principal_paid || 0) +
          Number(p.interest_paid || 0) +
          Number(p.penalty_paid || 0)
      );
      const rep: LoanRepayment = {
        id: p.id,
        loan_id: p.loan_id,
        member_id: p.member_id,
        installment_no: Number(p.installment_no),
        payment_date: p.payment_date || now.slice(0, 10),
        due_date: p.due_date,
        principal_paid: round2(p.principal_paid || 0),
        interest_paid: round2(p.interest_paid || 0),
        penalty_paid: round2(p.penalty_paid || 0),
        penalty_waived: round2(p.penalty_waived || 0),
        waiver_reason: p.waiver_reason || '',
        total_paid: totalPaid,
        payment_mode: p.payment_mode || 'cash',
        receipt_no: p.receipt_no,
        recorded_by: mut.actor.name,
        created_at: now,
        _pendingSync: true,
      };
      next.repayments.unshift(rep);
      const loan = next.loans.find((l) => l.id === p.loan_id);
      if (loan) {
        const paidPrin = next.repayments
          .filter((r) => r.loan_id === loan.id)
          .reduce((a, r) => a + r.principal_paid, 0);
        if (paidPrin >= loan.principal_amount - 1) {
          next.loans = next.loans.map((l) =>
            l.id === loan.id ? { ...l, status: 'closed' } : l
          );
        }
      }
      break;
    }

    case 'meeting:create': {
      const attList = (p.attendance || []) as Meeting['attendance'];
      const presentCount = attList.filter(
        (a) => a.status === 'present' || a.status === 'late'
      ).length;
      const totalMembers = attList.length;
      const quorumPct = next.shgProfile.quorum_pct || 70;
      const maxNo = next.meetings.reduce((m, x) => Math.max(m, x.meeting_no), 0);
      const mtg: Meeting = {
        id: p.id,
        meeting_no: p.meeting_no || maxNo + 1,
        meeting_date: p.meeting_date || now.slice(0, 10),
        venue: p.venue,
        agenda: p.agenda,
        minutes: p.minutes || '',
        total_members: totalMembers,
        present_count: presentCount,
        quorum_met: totalMembers > 0 && (presentCount / totalMembers) * 100 >= quorumPct,
        absence_fine_amount: Number(p.absence_fine_amount ?? 20),
        register_photo_url: p.register_photo_data_url || p.register_photo_url || '',
        recorded_by: mut.actor.name,
        created_at: now,
        attendance: attList,
        _pendingSync: true,
      };
      next.meetings.unshift(mtg);
      break;
    }

    case 'bank:update': {
      next.bankLinkage = {
        ...next.bankLinkage,
        ...p,
        updated_at: now,
      };
      break;
    }

    case 'bank:tx': {
      const amt = round2(p.amount);
      next.bankTransactions.unshift({
        id: p.id,
        tx_date: p.tx_date || now.slice(0, 10),
        category: p.category,
        amount: amt,
        reference_no: p.reference_no || '',
        description: p.description || '',
        recorded_by: mut.actor.name,
        created_at: now,
        _pendingSync: true,
      });
      if (p.category === 'savings_deposit' || p.category === 'bank_interest') {
        next.bankLinkage.savings_balance = round2(next.bankLinkage.savings_balance + amt);
      } else if (p.category === 'bank_charges') {
        next.bankLinkage.savings_balance = round2(
          Math.max(0, next.bankLinkage.savings_balance - amt)
        );
      } else if (p.category === 'ccl_drawal') {
        next.bankLinkage.ccl_drawn_amount = round2(
          next.bankLinkage.ccl_drawn_amount + amt
        );
        next.bankLinkage.ccl_outstanding = round2(next.bankLinkage.ccl_outstanding + amt);
      } else if (p.category === 'ccl_repayment') {
        next.bankLinkage.ccl_outstanding = round2(
          Math.max(0, next.bankLinkage.ccl_outstanding - amt)
        );
      } else if (p.category === 'rf_grant') {
        next.bankLinkage.rf_received = round2(next.bankLinkage.rf_received + amt);
        next.bankLinkage.savings_balance = round2(next.bankLinkage.savings_balance + amt);
      } else if (p.category === 'cif_grant') {
        next.bankLinkage.cif_received = round2(next.bankLinkage.cif_received + amt);
        next.bankLinkage.savings_balance = round2(next.bankLinkage.savings_balance + amt);
      }
      break;
    }
  }

  return next;
}
