import { CalcMethod, Loan, LoanRepayment, ScheduleInstallment } from '../types';

export function round2(n: number): number {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  }).format(Number(amount || 0));
}

export function addMonthsIso(isoDate: string, monthsToAdd: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + monthsToAdd, d || 1));
  return dt.toISOString().slice(0, 10);
}

export function calculateLoanSchedule(params: {
  principal: number;
  annualRatePct: number;
  tenureMonths: number;
  calcMethod: CalcMethod;
  firstDueDate: string;
}): {
  emi_amount: number;
  total_interest: number;
  total_payable: number;
  schedule: ScheduleInstallment[];
} {
  const P = Math.max(0, Number(params.principal || 0));
  const n = Math.max(1, Math.round(Number(params.tenureMonths || 1)));
  const annualRate = Math.max(0, Number(params.annualRatePct || 0));
  const r = annualRate / 12 / 100;
  const schedule: ScheduleInstallment[] = [];

  if (params.calcMethod === 'flat') {
    const totalInterest = round2(P * (annualRate / 100) * (n / 12));
    const totalPayable = round2(P + totalInterest);
    const emi = round2(totalPayable / n);
    const monthlyPrincipal = round2(P / n);
    const monthlyInterest = round2(totalInterest / n);
    let balance = P;

    for (let i = 1; i <= n; i++) {
      const isLast = i === n;
      const prin = isLast ? round2(balance) : monthlyPrincipal;
      const intr = isLast
        ? round2(totalInterest - monthlyInterest * (n - 1))
        : monthlyInterest;
      const opening = round2(balance);
      balance = round2(Math.max(0, balance - prin));
      schedule.push({
        installment_no: i,
        due_date: addMonthsIso(params.firstDueDate, i - 1),
        opening_balance: opening,
        emi_amount: round2(prin + intr),
        principal_due: prin,
        interest_due: intr,
        closing_balance: balance,
      });
    }

    return {
      emi_amount: emi,
      total_interest: totalInterest,
      total_payable: totalPayable,
      schedule,
    };
  }

  let emi = 0;
  if (r === 0) {
    emi = round2(P / n);
  } else {
    const factor = Math.pow(1 + r, n);
    emi = round2((P * r * factor) / (factor - 1));
  }

  let balance = P;
  let totalInterest = 0;
  let totalPayable = 0;

  for (let i = 1; i <= n; i++) {
    const opening = round2(balance);
    const intr = round2(opening * r);
    const isLast = i === n;
    const prin = isLast ? opening : round2(Math.min(opening, emi - intr));
    const instTotal = round2(prin + intr);
    balance = round2(Math.max(0, opening - prin));
    totalInterest = round2(totalInterest + intr);
    totalPayable = round2(totalPayable + instTotal);

    schedule.push({
      installment_no: i,
      due_date: addMonthsIso(params.firstDueDate, i - 1),
      opening_balance: opening,
      emi_amount: instTotal,
      principal_due: prin,
      interest_due: intr,
      closing_balance: balance,
    });
  }

  return {
    emi_amount: emi,
    total_interest: totalInterest,
    total_payable: totalPayable,
    schedule,
  };
}

export function calculateOverduePenalty(params: {
  dueDate: string;
  asOfDate: string;
  dueAmount: number;
  penaltyRatePct: number;
  graceDays: number;
  flatLateFee: number;
}): {
  overdueDays: number;
  chargeableDays: number;
  penaltyAmount: number;
} {
  const dueMs = Date.parse(params.dueDate);
  const asOfMs = Date.parse(params.asOfDate);
  if (Number.isNaN(dueMs) || Number.isNaN(asOfMs) || asOfMs <= dueMs) {
    return { overdueDays: 0, chargeableDays: 0, penaltyAmount: 0 };
  }
  const overdueDays = Math.floor((asOfMs - dueMs) / (1000 * 60 * 60 * 24));
  if (overdueDays <= params.graceDays) {
    return { overdueDays, chargeableDays: 0, penaltyAmount: 0 };
  }
  const chargeableDays = overdueDays - params.graceDays;
  const dailyRatePenalty =
    Number(params.dueAmount) *
    (Number(params.penaltyRatePct) / 100) *
    (chargeableDays / 30);
  const penaltyAmount = round2(Number(params.flatLateFee) + dailyRatePenalty);
  return { overdueDays, chargeableDays, penaltyAmount };
}

export function getLoanNextDue(
  loan: Loan,
  repayments: LoanRepayment[],
  asOfDate: string = new Date().toISOString().slice(0, 10)
) {
  const loanReps = repayments.filter((r) => r.loan_id === loan.id);
  const paidSet = new Set(loanReps.map((r) => r.installment_no));
  const calc = calculateLoanSchedule({
    principal: loan.principal_amount,
    annualRatePct: loan.annual_interest_rate,
    tenureMonths: loan.tenure_months,
    calcMethod: loan.calc_method,
    firstDueDate: loan.first_due_date,
  });

  const nextInst = calc.schedule.find((s) => !paidSet.has(s.installment_no)) || null;
  const paidPrincipal = round2(
    loanReps.reduce((sum, r) => sum + Number(r.principal_paid || 0), 0)
  );
  const outstandingPrincipal = round2(Math.max(0, loan.principal_amount - paidPrincipal));
  const penaltyInfo = nextInst
    ? calculateOverduePenalty({
        dueDate: nextInst.due_date,
        asOfDate,
        dueAmount: nextInst.emi_amount,
        penaltyRatePct: loan.penalty_rate_pct,
        graceDays: loan.grace_days,
        flatLateFee: loan.flat_late_fee,
      })
    : { overdueDays: 0, chargeableDays: 0, penaltyAmount: 0 };

  return {
    schedule: calc.schedule,
    paidInstallments: paidSet,
    nextInst,
    paidPrincipal,
    outstandingPrincipal,
    penaltyInfo,
  };
}
