// Shared server-side EMI & penalty calculation helpers (matches client/src/lib/calculators.ts)

export function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

export function addMonthsIso(isoDate, monthsToAdd) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + monthsToAdd, d || 1));
  return dt.toISOString().slice(0, 10);
}

export function calculateLoanSchedule({
  principal,
  annualRatePct,
  tenureMonths,
  calcMethod,
  firstDueDate,
}) {
  const P = Number(principal);
  const n = Math.max(1, Math.round(Number(tenureMonths)));
  const r = Number(annualRatePct) / 12 / 100;
  const schedule = [];

  if (calcMethod === 'flat') {
    const totalInterest = round2(P * (Number(annualRatePct) / 100) * (n / 12));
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
        due_date: addMonthsIso(firstDueDate, i - 1),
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

  // Reducing-balance (PMT)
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
      due_date: addMonthsIso(firstDueDate, i - 1),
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

export function calculateOverduePenalty({
  dueDate,
  asOfDate,
  dueAmount,
  penaltyRatePct = 2,
  graceDays = 5,
  flatLateFee = 25,
}) {
  const dueMs = Date.parse(dueDate);
  const asOfMs = Date.parse(asOfDate);
  if (Number.isNaN(dueMs) || Number.isNaN(asOfMs) || asOfMs <= dueMs) {
    return { overdueDays: 0, chargeableDays: 0, penaltyAmount: 0 };
  }
  const overdueDays = Math.floor((asOfMs - dueMs) / (1000 * 60 * 60 * 24));
  if (overdueDays <= graceDays) {
    return { overdueDays, chargeableDays: 0, penaltyAmount: 0 };
  }
  const chargeableDays = overdueDays - graceDays;
  const dailyRatePenalty =
    Number(dueAmount) * (Number(penaltyRatePct) / 100) * (chargeableDays / 30);
  const penaltyAmount = round2(Number(flatLateFee) + dailyRatePenalty);
  return { overdueDays, chargeableDays, penaltyAmount };
}
