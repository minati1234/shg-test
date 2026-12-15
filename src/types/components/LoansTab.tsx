import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  IndianRupee,
  MessageCircle,
  Plus,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CalcMethod, Loan, PaymentMode } from '../types';
import {
  calculateLoanSchedule,
  calculateOverduePenalty,
  formatINR,
  getLoanNextDue,
  round2,
} from '../lib/calculators';

export const LoansTab: React.FC = () => {
  const { snapshot, activeUser, activeRole, dispatchMutation, setActiveReceipt } =
    useApp();

  const [showCalculator, setShowCalculator] = useState(true);
  const [showNewLoanModal, setShowNewLoanModal] = useState(false);
  const [repayLoan, setRepayLoan] = useState<Loan | null>(null);
  const [expandedScheduleId, setExpandedScheduleId] = useState<string | null>(null);

  // Calculator state (supports Reducing vs Flat side-by-side comparison)
  const [calcInput, setCalcInput] = useState({
    principal: '20000',
    annualRate: '12',
    tenureMonths: '12',
    calcMethod: 'reducing' as CalcMethod,
    firstDueDate: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
  });

  // New Loan form
  const [loanForm, setLoanForm] = useState({
    member_id: '',
    purpose: '',
    principal_amount: '20000',
    annual_interest_rate: '12',
    tenure_months: '12',
    calc_method: 'reducing' as CalcMethod,
    penalty_rate_pct: '2',
    grace_days: '5',
    flat_late_fee: '25',
    disbursed_date: new Date().toISOString().slice(0, 10),
    first_due_date: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    notes: '',
  });

  // Repayment modal state
  const [repayForm, setRepayForm] = useState({
    payment_date: new Date().toISOString().slice(0, 10),
    payment_mode: 'cash' as PaymentMode,
    waive_penalty: false,
    waiver_reason: '',
  });

  const memberMap = useMemo(
    () => new Map((snapshot?.members || []).map((m) => [m.id, m])),
    [snapshot?.members]
  );

  const reducingPreview = useMemo(
    () =>
      calculateLoanSchedule({
        principal: Number(calcInput.principal || 0),
        annualRatePct: Number(calcInput.annualRate || 0),
        tenureMonths: Number(calcInput.tenureMonths || 1),
        calcMethod: 'reducing',
        firstDueDate: calcInput.firstDueDate,
      }),
    [calcInput]
  );

  const flatPreview = useMemo(
    () =>
      calculateLoanSchedule({
        principal: Number(calcInput.principal || 0),
        annualRatePct: Number(calcInput.annualRate || 0),
        tenureMonths: Number(calcInput.tenureMonths || 1),
        calcMethod: 'flat',
        firstDueDate: calcInput.firstDueDate,
      }),
    [calcInput]
  );

  if (!snapshot || !activeUser) return null;

  const canCreateLoan = activeRole !== 'member';
  const canCollectRepayment = activeRole === 'president' || activeRole === 'treasurer';

  const visibleLoans = snapshot.loans.filter((l) =>
    activeRole === 'member' ? l.member_id === activeUser.id : true
  );

  const openDisburseFromCalc = () => {
    setLoanForm({
      member_id: snapshot.members[0]?.id || '',
      purpose: '',
      principal_amount: calcInput.principal,
      annual_interest_rate: calcInput.annualRate,
      tenure_months: calcInput.tenureMonths,
      calc_method: calcInput.calcMethod,
      penalty_rate_pct: String(snapshot.shgProfile.default_penalty_rate_pct || 2),
      grace_days: String(snapshot.shgProfile.grace_period_days || 5),
      flat_late_fee: String(snapshot.shgProfile.flat_penalty_fee || 25),
      disbursed_date: new Date().toISOString().slice(0, 10),
      first_due_date: calcInput.firstDueDate,
      notes: '',
    });
    setShowNewLoanModal(true);
  };

  const handleCreateLoan = async (e: React.FormEvent) => {
    e.preventDefault();
    const mem = memberMap.get(loanForm.member_id);
    await dispatchMutation(
      'loan:create',
      {
        ...loanForm,
        principal_amount: Number(loanForm.principal_amount),
        annual_interest_rate: Number(loanForm.annual_interest_rate),
        tenure_months: Number(loanForm.tenure_months),
        penalty_rate_pct: Number(loanForm.penalty_rate_pct),
        grace_days: Number(loanForm.grace_days),
        flat_late_fee: Number(loanForm.flat_late_fee),
      },
      `Created ₹${loanForm.principal_amount} loan for ${mem?.full_name || 'Member'}`
    );
    setShowNewLoanModal(false);
  };

  const openRepayModal = (loan: Loan) => {
    setRepayLoan(loan);
    setRepayForm({
      payment_date: new Date().toISOString().slice(0, 10),
      payment_mode: 'cash',
      waive_penalty: false,
      waiver_reason: '',
    });
  };

  const repayDetails = repayLoan
    ? getLoanNextDue(repayLoan, snapshot.repayments, repayForm.payment_date)
    : null;

  const livePenalty =
    repayLoan && repayDetails?.nextInst
      ? calculateOverduePenalty({
          dueDate: repayDetails.nextInst.due_date,
          asOfDate: repayForm.payment_date,
          dueAmount: repayDetails.nextInst.emi_amount,
          penaltyRatePct: repayLoan.penalty_rate_pct,
          graceDays: repayLoan.grace_days,
          flatLateFee: repayLoan.flat_late_fee,
        })
      : { overdueDays: 0, chargeableDays: 0, penaltyAmount: 0 };

  const handleConfirmRepay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repayLoan || !repayDetails?.nextInst) return;
    const inst = repayDetails.nextInst;
    const mem = memberMap.get(repayLoan.member_id);
    const penaltyPaid = repayForm.waive_penalty ? 0 : livePenalty.penaltyAmount;
    const penaltyWaived = repayForm.waive_penalty ? livePenalty.penaltyAmount : 0;
    const totalPaid = round2(inst.principal_due + inst.interest_due + penaltyPaid);
    const receiptNo = `RCP-L-${Math.floor(1000 + Math.random() * 9000)}`;

    await dispatchMutation(
      'loan:repay',
      {
        loan_id: repayLoan.id,
        member_id: repayLoan.member_id,
        installment_no: inst.installment_no,
        payment_date: repayForm.payment_date,
        due_date: inst.due_date,
        principal_paid: inst.principal_due,
        interest_paid: inst.interest_due,
        penalty_paid: penaltyPaid,
        penalty_waived: penaltyWaived,
        waiver_reason: repayForm.waive_penalty ? repayForm.waiver_reason : '',
        payment_mode: repayForm.payment_mode,
        receipt_no: receiptNo,
      },
      `Collected EMI #${inst.installment_no} (${formatINR(totalPaid)}) from ${
        mem?.full_name || 'Member'
      }`
    );

    setRepayLoan(null);

    if (mem) {
      setActiveReceipt({
        title: `Loan EMI Receipt (${repayLoan.loan_no})`,
        receiptNo,
        date: repayForm.payment_date,
        memberName: mem.full_name,
        memberCode: mem.member_code,
        phone: mem.phone,
        paymentMode: repayForm.payment_mode,
        items: [
          {
            label: 'Installment #',
            value: `${inst.installment_no} of ${repayLoan.tenure_months} (Due ${inst.due_date})`,
          },
          { label: 'Principal Paid', value: formatINR(inst.principal_due) },
          { label: 'Interest Paid', value: formatINR(inst.interest_due) },
          {
            label: 'Overdue Penalty',
            value:
              penaltyWaived > 0
                ? `Waived (${formatINR(penaltyWaived)})`
                : formatINR(penaltyPaid),
          },
          {
            label: 'Remaining Principal',
            value: formatINR(
              Math.max(0, round2(repayDetails.outstandingPrincipal - inst.principal_due))
            ),
          },
        ],
        totalLabel: 'Total EMI Paid',
        totalAmount: totalPaid,
      });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Loans, EMI & Penalties</h2>
          <p className="text-xs text-slate-500">
            Reducing-Balance & Flat-Rate schedules with grace period & overdue penalty engine
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowCalculator(!showCalculator)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-semibold"
          >
            <Calculator className="w-4 h-4 text-teal-700" />
            {showCalculator ? 'Hide Calc' : 'EMI Calc'}
          </button>
          {canCreateLoan && (
            <button
              onClick={openDisburseFromCalc}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold shadow-xs"
            >
              <Plus className="w-4 h-4" />
              New Loan
            </button>
          )}
        </div>
      </div>

      {/* Interactive Reducing vs Flat EMI Calculator */}
      {showCalculator && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Calculator className="w-4 h-4 text-teal-700" />
              Reducing-Balance vs Flat-Rate EMI Calculator
            </h3>
            <div className="flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
              <button
                onClick={() => setCalcInput({ ...calcInput, calcMethod: 'reducing' })}
                className={`px-3 py-1 rounded-lg transition ${
                  calcInput.calcMethod === 'reducing'
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                Reducing Balance
              </button>
              <button
                onClick={() => setCalcInput({ ...calcInput, calcMethod: 'flat' })}
                className={`px-3 py-1 rounded-lg transition ${
                  calcInput.calcMethod === 'flat'
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'text-slate-600'
                }`}
              >
                Flat Rate
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-xs">
            <div>
              <label className="block font-semibold text-slate-600 mb-1">
                Principal (₹)
              </label>
              <input
                type="number"
                value={calcInput.principal}
                onChange={(e) => setCalcInput({ ...calcInput, principal: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold text-sm"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">
                Rate (% p.a.)
              </label>
              <input
                type="number"
                step="0.5"
                value={calcInput.annualRate}
                onChange={(e) =>
                  setCalcInput({ ...calcInput, annualRate: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold text-sm"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">
                Months
              </label>
              <input
                type="number"
                min="1"
                max="60"
                value={calcInput.tenureMonths}
                onChange={(e) =>
                  setCalcInput({ ...calcInput, tenureMonths: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold text-sm"
              />
            </div>
          </div>

          {/* Side-by-side comparison cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div
              className={`rounded-xl p-3.5 border ${
                calcInput.calcMethod === 'reducing'
                  ? 'bg-teal-50/70 border-teal-300'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="flex justify-between items-center mb-1.5">
                <span className="font-bold text-teal-900">Reducing Balance (NRLM Std)</span>
                {calcInput.calcMethod === 'reducing' && (
                  <span className="px-2 py-0.5 rounded bg-teal-700 text-white text-[10px] font-semibold">
                    Selected
                  </span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <span className="text-slate-500 block">EMI / mo</span>
                  <strong className="text-sm text-slate-900">
                    {formatINR(reducingPreview.emi_amount)}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Total Int.</span>
                  <strong className="text-sm text-emerald-700">
                    {formatINR(reducingPreview.total_interest)}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Payable</span>
                  <strong className="text-sm text-slate-900">
                    {formatINR(reducingPreview.total_payable)}
                  </strong>
                </div>
              </div>
            </div>

            <div
              className={`rounded-xl p-3.5 border ${
                calcInput.calcMethod === 'flat'
                  ? 'bg-amber-50/70 border-amber-300'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="flex justify-between items-center mb-1.5">
                <span className="font-bold text-amber-900">Flat Rate Method</span>
                {calcInput.calcMethod === 'flat' && (
                  <span className="px-2 py-0.5 rounded bg-amber-600 text-white text-[10px] font-semibold">
                    Selected
                  </span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <span className="text-slate-500 block">EMI / mo</span>
                  <strong className="text-sm text-slate-900">
                    {formatINR(flatPreview.emi_amount)}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Total Int.</span>
                  <strong className="text-sm text-amber-700">
                    {formatINR(flatPreview.total_interest)}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Payable</span>
                  <strong className="text-sm text-slate-900">
                    {formatINR(flatPreview.total_payable)}
                  </strong>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs pt-1">
            <span className="text-slate-500">
              Reducing saves{' '}
              <strong className="text-emerald-700">
                {formatINR(
                  Math.max(0, flatPreview.total_interest - reducingPreview.total_interest)
                )}
              </strong>{' '}
              in interest vs Flat rate.
            </span>
            {canCreateLoan && (
              <button
                onClick={openDisburseFromCalc}
                className="px-3 py-1.5 rounded-lg bg-teal-700 text-white font-semibold"
              >
                Disburse With These Terms →
              </button>
            )}
          </div>
        </div>
      )}

      {/* Loan Portfolio List */}
      <div className="space-y-3">
        {visibleLoans.map((loan) => {
          const mem = memberMap.get(loan.member_id);
          const details = getLoanNextDue(loan, snapshot.repayments);
          const isExpanded = expandedScheduleId === loan.id;
          const isOverdue =
            loan.status !== 'pending' &&
            loan.status !== 'closed' &&
            details.penaltyInfo.overdueDays > 0;

          return (
            <div
              key={loan.id}
              className={`bg-white rounded-2xl border p-4 space-y-3 ${
                isOverdue ? 'border-rose-300' : 'border-slate-200'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-slate-900 text-sm">
                      {mem?.full_name || loan.member_id}
                    </h3>
                    <span className="text-xs text-slate-400">• {loan.loan_no}</span>
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {loan.purpose} •{' '}
                    <span className="font-semibold capitalize">{loan.calc_method}</span> @{' '}
                    {loan.annual_interest_rate}% for {loan.tenure_months}m
                  </p>
                </div>

                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                    loan.status === 'closed'
                      ? 'bg-emerald-100 text-emerald-700'
                      : loan.status === 'pending'
                      ? 'bg-amber-100 text-amber-800'
                      : isOverdue
                      ? 'bg-rose-100 text-rose-700'
                      : 'bg-teal-100 text-teal-800'
                  }`}
                >
                  {isOverdue
                    ? `Overdue (${details.penaltyInfo.overdueDays}d)`
                    : loan.status}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-50 rounded-xl p-3 text-xs">
                <div>
                  <span className="text-slate-400 block">Principal</span>
                  <strong className="text-slate-900">{formatINR(loan.principal_amount)}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block">Monthly EMI</span>
                  <strong className="text-slate-900">{formatINR(loan.emi_amount)}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block">Outstanding</span>
                  <strong className="text-teal-700">
                    {formatINR(details.outstandingPrincipal)}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400 block">Next Due / Penalty</span>
                  {details.nextInst ? (
                    <strong className={isOverdue ? 'text-rose-600' : 'text-slate-800'}>
                      {details.nextInst.due_date}
                      {details.penaltyInfo.penaltyAmount > 0
                        ? ` (+${formatINR(details.penaltyInfo.penaltyAmount)})`
                        : ''}
                    </strong>
                  ) : (
                    <strong className="text-emerald-700">Paid in Full</strong>
                  )}
                </div>
              </div>

              {isOverdue && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>
                    Installment #{details.nextInst?.installment_no} overdue by{' '}
                    <strong>{details.penaltyInfo.overdueDays} days</strong> (Grace:{' '}
                    {loan.grace_days}d). Penalty = ₹{loan.flat_late_fee} flat +{' '}
                    {loan.penalty_rate_pct}%/mo pro-rata ={' '}
                    <strong>{formatINR(details.penaltyInfo.penaltyAmount)}</strong>.
                  </span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  onClick={() =>
                    setExpandedScheduleId(isExpanded ? null : loan.id)
                  }
                  className="flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900"
                >
                  {isExpanded ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                  {isExpanded ? 'Hide Amortization' : 'View EMI Schedule'}
                </button>

                <div className="flex items-center gap-2">
                  {loan.status === 'pending' && activeRole === 'president' && (
                    <button
                      onClick={() =>
                        dispatchMutation(
                          'loan:approve',
                          { id: loan.id, status: 'active' },
                          `Sanctioned loan ${loan.loan_no}`
                        )
                      }
                      className="px-3 py-1.5 rounded-xl bg-teal-700 text-white text-xs font-semibold"
                    >
                      Sanction Loan
                    </button>
                  )}

                  {loan.status !== 'pending' &&
                    loan.status !== 'closed' &&
                    details.nextInst &&
                    canCollectRepayment && (
                      <button
                        onClick={() => openRepayModal(loan)}
                        className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold"
                      >
                        <IndianRupee className="w-3.5 h-3.5" />
                        Collect EMI #{details.nextInst.installment_no}
                      </button>
                    )}

                  {snapshot.repayments.some((r) => r.loan_id === loan.id) && (
                    <button
                      onClick={() => {
                        const lastRep = snapshot.repayments.find(
                          (r) => r.loan_id === loan.id
                        );
                        if (!lastRep || !mem) return;
                        setActiveReceipt({
                          title: `Loan EMI Receipt (${loan.loan_no})`,
                          receiptNo: lastRep.receipt_no,
                          date: lastRep.payment_date,
                          memberName: mem.full_name,
                          memberCode: mem.member_code,
                          phone: mem.phone,
                          paymentMode: lastRep.payment_mode,
                          items: [
                            {
                              label: 'Installment #',
                              value: `${lastRep.installment_no} of ${loan.tenure_months}`,
                            },
                            {
                              label: 'Principal Paid',
                              value: formatINR(lastRep.principal_paid),
                            },
                            {
                              label: 'Interest Paid',
                              value: formatINR(lastRep.interest_paid),
                            },
                            {
                              label: 'Penalty Paid',
                              value: formatINR(lastRep.penalty_paid),
                            },
                          ],
                          totalLabel: 'Total Paid',
                          totalAmount: lastRep.total_paid,
                        });
                      }}
                      className="p-2 rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                      title="Latest EMI WhatsApp Receipt"
                    >
                      <MessageCircle className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Expandable Amortization Table */}
              {isExpanded && (
                <div className="overflow-x-auto border-t border-slate-200 pt-3">
                  <table className="w-full text-left text-[11px]">
                    <thead>
                      <tr className="text-slate-500 border-b border-slate-200">
                        <th className="py-1.5 pr-2">#</th>
                        <th className="py-1.5 pr-2">Due Date</th>
                        <th className="py-1.5 pr-2">EMI</th>
                        <th className="py-1.5 pr-2">Principal</th>
                        <th className="py-1.5 pr-2">Interest</th>
                        <th className="py-1.5 pr-2">Closing</th>
                        <th className="py-1.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {details.schedule.map((row) => {
                        const isPaid = details.paidInstallments.has(row.installment_no);
                        return (
                          <tr key={row.installment_no} className={isPaid ? 'bg-emerald-50/40' : ''}>
                            <td className="py-1.5 pr-2 font-semibold">{row.installment_no}</td>
                            <td className="py-1.5 pr-2">{row.due_date}</td>
                            <td className="py-1.5 pr-2 font-semibold">
                              {formatINR(row.emi_amount)}
                            </td>
                            <td className="py-1.5 pr-2">{formatINR(row.principal_due)}</td>
                            <td className="py-1.5 pr-2">{formatINR(row.interest_due)}</td>
                            <td className="py-1.5 pr-2">{formatINR(row.closing_balance)}</td>
                            <td className="py-1.5">
                              {isPaid ? (
                                <span className="inline-flex items-center gap-0.5 text-emerald-700 font-semibold">
                                  <CheckCircle2 className="w-3 h-3" /> Paid
                                </span>
                              ) : (
                                <span className="text-slate-500">Scheduled</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* New Loan Modal */}
      {showNewLoanModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 p-0 sm:p-4">
          <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-bold text-slate-900">Disburse / Request Member Loan</h3>
              <button
                onClick={() => setShowNewLoanModal(false)}
                className="p-1.5 rounded-full hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateLoan} className="p-5 space-y-3 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Borrower Member *
                </label>
                <select
                  value={loanForm.member_id}
                  onChange={(e) => setLoanForm({ ...loanForm, member_id: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                >
                  {snapshot.members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.full_name} ({m.member_code}) — KYC: {m.kyc_status.toUpperCase()}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Livelihood / Purpose *
                </label>
                <input
                  required
                  value={loanForm.purpose}
                  onChange={(e) => setLoanForm({ ...loanForm, purpose: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  placeholder="e.g. Goat Rearing / Kirana Shop"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Principal (₹)
                  </label>
                  <input
                    type="number"
                    required
                    value={loanForm.principal_amount}
                    onChange={(e) =>
                      setLoanForm({ ...loanForm, principal_amount: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Interest Method
                  </label>
                  <select
                    value={loanForm.calc_method}
                    onChange={(e) =>
                      setLoanForm({ ...loanForm, calc_method: e.target.value as CalcMethod })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  >
                    <option value="reducing">Reducing Balance</option>
                    <option value="flat">Flat Rate</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Interest (% p.a.)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    value={loanForm.annual_interest_rate}
                    onChange={(e) =>
                      setLoanForm({ ...loanForm, annual_interest_rate: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Tenure (Months)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={loanForm.tenure_months}
                    onChange={(e) =>
                      setLoanForm({ ...loanForm, tenure_months: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Penalty (%/mo)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    value={loanForm.penalty_rate_pct}
                    onChange={(e) =>
                      setLoanForm({ ...loanForm, penalty_rate_pct: e.target.value })
                    }
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Grace Days
                  </label>
                  <input
                    type="number"
                    value={loanForm.grace_days}
                    onChange={(e) =>
                      setLoanForm({ ...loanForm, grace_days: e.target.value })
                    }
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Flat Late Fee (₹)
                  </label>
                  <input
                    type="number"
                    value={loanForm.flat_late_fee}
                    onChange={(e) =>
                      setLoanForm({ ...loanForm, flat_late_fee: e.target.value })
                    }
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Disbursed Date
                  </label>
                  <input
                    type="date"
                    value={loanForm.disbursed_date}
                    onChange={(e) =>
                      setLoanForm({ ...loanForm, disbursed_date: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    First EMI Due Date
                  </label>
                  <input
                    type="date"
                    value={loanForm.first_due_date}
                    onChange={(e) =>
                      setLoanForm({ ...loanForm, first_due_date: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold"
              >
                {activeRole === 'president'
                  ? 'Sanction & Disburse Loan'
                  : 'Submit Loan for President Approval'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Collect EMI + Penalty Modal */}
      {repayLoan && repayDetails?.nextInst && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 p-0 sm:p-4">
          <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-900">
                  Collect EMI #{repayDetails.nextInst.installment_no}
                </h3>
                <p className="text-xs text-slate-500">
                  {memberMap.get(repayLoan.member_id)?.full_name} • {repayLoan.loan_no}
                </p>
              </div>
              <button
                onClick={() => setRepayLoan(null)}
                className="p-1.5 rounded-full hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmRepay} className="p-5 space-y-3 text-sm">
              <div className="bg-slate-50 rounded-xl border border-slate-200 p-3.5 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Due Date</span>
                  <strong>{repayDetails.nextInst.due_date}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Principal Component</span>
                  <strong>{formatINR(repayDetails.nextInst.principal_due)}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Interest Component</span>
                  <strong>{formatINR(repayDetails.nextInst.interest_due)}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">
                    Overdue Penalty ({livePenalty.overdueDays}d late, {repayLoan.grace_days}d grace)
                  </span>
                  <strong
                    className={
                      livePenalty.penaltyAmount > 0 ? 'text-rose-600' : 'text-emerald-700'
                    }
                  >
                    {repayForm.waive_penalty
                      ? `Waived (₹0)`
                      : formatINR(livePenalty.penaltyAmount)}
                  </strong>
                </div>
                <div className="border-t border-slate-200 pt-2 flex justify-between text-sm font-bold">
                  <span>Total Payable</span>
                  <span className="text-teal-700">
                    {formatINR(
                      repayDetails.nextInst.principal_due +
                        repayDetails.nextInst.interest_due +
                        (repayForm.waive_penalty ? 0 : livePenalty.penaltyAmount)
                    )}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Payment Date
                  </label>
                  <input
                    type="date"
                    value={repayForm.payment_date}
                    onChange={(e) =>
                      setRepayForm({ ...repayForm, payment_date: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Mode
                  </label>
                  <select
                    value={repayForm.payment_mode}
                    onChange={(e) =>
                      setRepayForm({
                        ...repayForm,
                        payment_mode: e.target.value as PaymentMode,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  >
                    <option value="cash">Cash</option>
                    <option value="upi">UPI</option>
                    <option value="bank">Bank</option>
                  </select>
                </div>
              </div>

              {livePenalty.penaltyAmount > 0 && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-2 text-xs">
                  <label className="flex items-center gap-2 font-semibold text-amber-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={repayForm.waive_penalty}
                      onChange={(e) =>
                        setRepayForm({ ...repayForm, waive_penalty: e.target.checked })
                      }
                      className="rounded"
                    />
                    Waive Late Penalty ({formatINR(livePenalty.penaltyAmount)})
                  </label>
                  {repayForm.waive_penalty && (
                    <input
                      required
                      value={repayForm.waiver_reason}
                      onChange={(e) =>
                        setRepayForm({ ...repayForm, waiver_reason: e.target.value })
                      }
                      placeholder="Reason for penalty waiver (e.g. crop delay / medical)"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white"
                    />
                  )}
                </div>
              )}

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold"
              >
                Confirm EMI & Send WhatsApp Receipt
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
