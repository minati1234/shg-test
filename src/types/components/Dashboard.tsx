import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarCheck2,
  CheckCircle2,
  FileSpreadsheet,
  IndianRupee,
  Landmark,
  MessageCircle,
  ShieldAlert,
  UserCheck,
  Wallet,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatINR, getLoanNextDue, round2 } from '../lib/calculators';
import { NavTab } from './Layout';

export const Dashboard: React.FC<{ onNavigate: (tab: NavTab) => void }> = ({
  onNavigate,
}) => {
  const { snapshot, activeUser, activeRole, dispatchMutation, setActiveReceipt } =
    useApp();

  if (!snapshot || !activeUser) return null;

  const currentMonth = new Date().toISOString().slice(0, 7);
  const memberMap = new Map(snapshot.members.map((m) => [m.id, m]));

  // Aggregate SHG metrics
  const totalCompulsory = round2(
    snapshot.savings
      .filter((s) => s.ledger_type === 'compulsory')
      .reduce((acc, s) => acc + (s.tx_type === 'withdrawal' ? -s.amount : s.amount), 0)
  );
  const totalVoluntary = round2(
    snapshot.savings
      .filter((s) => s.ledger_type === 'voluntary')
      .reduce((acc, s) => acc + (s.tx_type === 'withdrawal' ? -s.amount : s.amount), 0)
  );

  const activeLoans = snapshot.loans.filter((l) => l.status !== 'closed');
  const pendingLoans = snapshot.loans.filter((l) => l.status === 'pending');

  const loanDetails = activeLoans.map((l) => ({
    loan: l,
    member: memberMap.get(l.member_id),
    info: getLoanNextDue(l, snapshot.repayments),
  }));

  const overdueLoans = loanDetails.filter(
    (d) => d.loan.status !== 'pending' && d.info.penaltyInfo.overdueDays > 0
  );
  const totalLoanOutstanding = round2(
    loanDetails.reduce((s, d) => s + d.info.outstandingPrincipal, 0)
  );

  const kycIssues = snapshot.members.filter((m) => m.kyc_status !== 'verified');
  const unpaidCompulsoryThisMonth = snapshot.members.filter(
    (m) =>
      !snapshot.savings.some(
        (s) =>
          s.member_id === m.id &&
          s.ledger_type === 'compulsory' &&
          s.month_for === currentMonth
      )
  );

  const latestMeeting = snapshot.meetings[0];

  // Member Personal Passbook Metrics (used when role === 'member')
  const myComp = round2(
    snapshot.savings
      .filter((s) => s.member_id === activeUser.id && s.ledger_type === 'compulsory')
      .reduce((a, s) => a + (s.tx_type === 'withdrawal' ? -s.amount : s.amount), 0)
  );
  const myVol = round2(
    snapshot.savings
      .filter((s) => s.member_id === activeUser.id && s.ledger_type === 'voluntary')
      .reduce((a, s) => a + (s.tx_type === 'withdrawal' ? -s.amount : s.amount), 0)
  );
  const myLoans = snapshot.loans.filter((l) => l.member_id === activeUser.id);
  const myAttendanceTotal = snapshot.meetings.length;
  const myAttendancePresent = snapshot.meetings.filter((mtg) =>
    mtg.attendance.some(
      (a) =>
        a.member_id === activeUser.id &&
        (a.status === 'present' || a.status === 'late')
    )
  ).length;

  const handleQuickCollectCompulsory = async (memberId: string, name: string, phone: string, code: string) => {
    const amt = snapshot.shgProfile.compulsory_monthly_amount || 200;
    const receiptNo = `RCP-S-${Math.floor(1000 + Math.random() * 9000)}`;
    const today = new Date().toISOString().slice(0, 10);
    await dispatchMutation(
      'savings:create',
      {
        member_id: memberId,
        ledger_type: 'compulsory',
        tx_type: 'deposit',
        amount: amt,
        tx_date: today,
        month_for: currentMonth,
        payment_mode: 'cash',
        receipt_no: receiptNo,
        notes: `Monthly compulsory savings (${currentMonth})`,
      },
      `Collected ₹${amt} compulsory savings from ${name}`
    );
    setActiveReceipt({
      title: 'Compulsory Savings Receipt',
      receiptNo,
      date: today,
      memberName: name,
      memberCode: code,
      phone,
      paymentMode: 'cash',
      items: [
        { label: 'Ledger', value: 'Compulsory Monthly Savings' },
        { label: 'For Month', value: currentMonth },
        { label: 'Collected By', value: activeUser.full_name },
      ],
      totalLabel: 'Amount Received',
      totalAmount: amt,
    });
  };

  const handleApproveLoan = async (loanId: string, memberName: string) => {
    await dispatchMutation(
      'loan:approve',
      { id: loanId, status: 'active' },
      `Sanctioned loan for ${memberName}`
    );
  };

  const openMyPassbookReceipt = () => {
    const myOut = myLoans.reduce(
      (s, l) => s + getLoanNextDue(l, snapshot.repayments).outstandingPrincipal,
      0
    );
    setActiveReceipt({
      title: 'Member Digital Passbook Summary',
      receiptNo: `PB-${activeUser.member_code}`,
      date: new Date().toISOString().slice(0, 10),
      memberName: activeUser.full_name,
      memberCode: activeUser.member_code,
      phone: activeUser.phone,
      paymentMode: 'passbook',
      items: [
        { label: 'Compulsory Savings', value: formatINR(myComp) },
        { label: 'Voluntary Savings', value: formatINR(myVol) },
        { label: 'Total Savings Balance', value: formatINR(myComp + myVol) },
        { label: 'Active Loan Outstanding', value: formatINR(myOut) },
        {
          label: 'Meeting Attendance',
          value: `${myAttendancePresent}/${myAttendanceTotal} meetings`,
        },
      ],
      totalLabel: 'Net Savings Corpus',
      totalAmount: myComp + myVol,
      footerNote: `KYC Status: ${activeUser.kyc_status.toUpperCase()}`,
    });
  };

  return (
    <div className="space-y-5">
      {/* Welcome / Role Banner */}
      <div className="rounded-2xl bg-gradient-to-br from-teal-700 via-teal-700 to-emerald-800 text-white p-5 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 text-[11px] font-semibold uppercase tracking-wider">
              {activeRole} Dashboard
            </span>
            <h2 className="text-xl font-bold mt-2">Namaste, {activeUser.full_name}</h2>
            <p className="text-xs text-teal-100 mt-0.5">
              {activeUser.member_code} • {snapshot.shgProfile.name}
            </p>
          </div>
          {activeRole === 'member' ? (
            <button
              onClick={openMyPassbookReceipt}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white text-xs font-semibold shadow-xs transition shrink-0"
            >
              <MessageCircle className="w-4 h-4" />
              WhatsApp Passbook
            </button>
          ) : (
            <button
              onClick={() => onNavigate('bank')}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition shrink-0"
            >
              <FileSpreadsheet className="w-4 h-4" />
              PDF / Excel
            </button>
          )}
        </div>

        {/* Role-tailored Hero KPIs */}
        {activeRole === 'member' ? (
          <div className="grid grid-cols-3 gap-2.5 mt-4">
            <div className="bg-white/10 rounded-xl p-3">
              <p className="text-[11px] text-teal-100">Compulsory</p>
              <p className="text-base sm:text-lg font-bold mt-0.5">{formatINR(myComp)}</p>
            </div>
            <div className="bg-white/10 rounded-xl p-3">
              <p className="text-[11px] text-teal-100">Voluntary</p>
              <p className="text-base sm:text-lg font-bold mt-0.5">{formatINR(myVol)}</p>
            </div>
            <div className="bg-white/10 rounded-xl p-3">
              <p className="text-[11px] text-teal-100">Attendance</p>
              <p className="text-base sm:text-lg font-bold mt-0.5">
                {myAttendancePresent}/{myAttendanceTotal}
              </p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-4">
            <div className="bg-white/10 rounded-xl p-3">
              <p className="text-[11px] text-teal-100">Total Savings</p>
              <p className="text-base sm:text-lg font-bold mt-0.5">
                {formatINR(totalCompulsory + totalVoluntary)}
              </p>
            </div>
            <div className="bg-white/10 rounded-xl p-3">
              <p className="text-[11px] text-teal-100">Loans Outstanding</p>
              <p className="text-base sm:text-lg font-bold mt-0.5">
                {formatINR(totalLoanOutstanding)}
              </p>
            </div>
            <div className="bg-white/10 rounded-xl p-3">
              <p className="text-[11px] text-teal-100">Bank A/C Balance</p>
              <p className="text-base sm:text-lg font-bold mt-0.5">
                {formatINR(snapshot.bankLinkage.savings_balance)}
              </p>
            </div>
            <div className="bg-white/10 rounded-xl p-3">
              <p className="text-[11px] text-teal-100">Overdue / Alerts</p>
              <p className="text-base sm:text-lg font-bold mt-0.5 text-amber-200">
                {overdueLoans.length} Loans • {kycIssues.length} KYC
              </p>
            </div>
          </div>
        )}
      </div>

      {/* MEMBER ROLE PERSONAL PASSBOOK VIEW */}
      {activeRole === 'member' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-sm">My Active Loans & EMIs</h3>
              <button
                onClick={() => onNavigate('loans')}
                className="text-xs font-semibold text-teal-700 flex items-center gap-1"
              >
                EMI Schedule <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            {myLoans.length === 0 ? (
              <p className="text-sm text-slate-500 py-3">No active loans under your profile.</p>
            ) : (
              myLoans.map((l) => {
                const info = getLoanNextDue(l, snapshot.repayments);
                return (
                  <div
                    key={l.id}
                    className="rounded-xl border border-slate-200 p-3.5 bg-slate-50 space-y-2"
                  >
                    <div className="flex justify-between items-start">
                      <div>
                        <p className="font-semibold text-slate-900 text-sm">{l.purpose}</p>
                        <p className="text-xs text-slate-500">
                          {l.loan_no} • {l.calc_method === 'reducing' ? 'Reducing' : 'Flat'} @{' '}
                          {l.annual_interest_rate}%
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold uppercase ${
                          info.penaltyInfo.overdueDays > 0
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-teal-100 text-teal-800'
                        }`}
                      >
                        {info.penaltyInfo.overdueDays > 0
                          ? `Overdue ${info.penaltyInfo.overdueDays}d`
                          : l.status}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-xs pt-1">
                      <div>
                        <span className="text-slate-500 block">Monthly EMI</span>
                        <strong className="text-slate-900">{formatINR(l.emi_amount)}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Outstanding</span>
                        <strong className="text-slate-900">
                          {formatINR(info.outstandingPrincipal)}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Penalty Due</span>
                        <strong
                          className={
                            info.penaltyInfo.penaltyAmount > 0
                              ? 'text-rose-600'
                              : 'text-slate-700'
                          }
                        >
                          {formatINR(info.penaltyInfo.penaltyAmount)}
                        </strong>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
            <h3 className="font-bold text-slate-900 text-sm">My KYC & Bank Details</h3>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-2.5 rounded-xl bg-slate-50">
                <span className="text-slate-500 block">Aadhaar</span>
                <strong className="text-slate-900">{activeUser.aadhaar_masked}</strong>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50">
                <span className="text-slate-500 block">KYC Status</span>
                <strong className="uppercase text-teal-700">{activeUser.kyc_status}</strong>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 col-span-2">
                <span className="text-slate-500 block">Linked Bank</span>
                <strong className="text-slate-900">
                  {activeUser.bank_name || 'Not added'} • {activeUser.bank_account_no} (
                  {activeUser.ifsc_code})
                </strong>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PRESIDENT DASHBOARD: Sanctions, Bank CCL & Group Governance */}
      {activeRole === 'president' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <IndianRupee className="w-4 h-4 text-teal-700" />
                Pending Loan Sanctions ({pendingLoans.length})
              </h3>
              <button
                onClick={() => onNavigate('loans')}
                className="text-xs font-semibold text-teal-700"
              >
                View All
              </button>
            </div>
            {pendingLoans.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                All submitted member loan requests are processed.
              </p>
            ) : (
              pendingLoans.map((l) => {
                const mem = memberMap.get(l.member_id);
                return (
                  <div
                    key={l.id}
                    className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        {mem?.full_name} • {formatINR(l.principal_amount)}
                      </p>
                      <p className="text-xs text-slate-600">
                        {l.purpose} ({l.tenure_months}m {l.calc_method})
                      </p>
                    </div>
                    <button
                      onClick={() => handleApproveLoan(l.id, mem?.full_name || 'Member')}
                      className="px-3 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold shrink-0"
                    >
                      Approve
                    </button>
                  </div>
                );
              })
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <Landmark className="w-4 h-4 text-teal-700" />
                Bank Linkage & CCL Credit
              </h3>
              <button
                onClick={() => onNavigate('bank')}
                className="text-xs font-semibold text-teal-700"
              >
                Manage
              </button>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">
                  {snapshot.bankLinkage.bank_name} ({snapshot.bankLinkage.ifsc_code})
                </span>
                <span className="font-semibold text-teal-700 uppercase">
                  {snapshot.bankLinkage.linkage_stage.replace(/_/g, ' ')}
                </span>
              </div>
              <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-teal-600 rounded-full"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round(
                        (snapshot.bankLinkage.ccl_outstanding /
                          Math.max(1, snapshot.bankLinkage.ccl_sanctioned_limit)) *
                          100
                      )
                    )}%`,
                  }}
                />
              </div>
              <div className="flex justify-between text-slate-600">
                <span>
                  CCL Outstanding: <strong>{formatINR(snapshot.bankLinkage.ccl_outstanding)}</strong>
                </span>
                <span>
                  Limit: <strong>{formatINR(snapshot.bankLinkage.ccl_sanctioned_limit)}</strong>
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TREASURER DASHBOARD: Monthly Collection & Overdue Recovery */}
      {(activeRole === 'treasurer' || activeRole === 'president') && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <Wallet className="w-4 h-4 text-teal-700" />
                {currentMonth} Savings Pending ({unpaidCompulsoryThisMonth.length})
              </h3>
              <button
                onClick={() => onNavigate('savings')}
                className="text-xs font-semibold text-teal-700"
              >
                Full Ledger
              </button>
            </div>
            {unpaidCompulsoryThisMonth.length === 0 ? (
              <div className="flex items-center gap-2 text-xs text-emerald-700 bg-emerald-50 p-3 rounded-xl">
                <CheckCircle2 className="w-4 h-4" />
                All {snapshot.members.length} members paid {currentMonth} compulsory savings!
              </div>
            ) : (
              <div className="space-y-2">
                {unpaidCompulsoryThisMonth.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{m.full_name}</p>
                      <p className="text-xs text-slate-500">
                        {m.member_code} • Due ₹{snapshot.shgProfile.compulsory_monthly_amount}
                      </p>
                    </div>
                    <button
                      onClick={() =>
                        handleQuickCollectCompulsory(
                          m.id,
                          m.full_name,
                          m.phone,
                          m.member_code
                        )
                      }
                      className="px-3 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold"
                    >
                      Collect ₹{snapshot.shgProfile.compulsory_monthly_amount}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600" />
                Overdue EMI & Penalty Watch ({overdueLoans.length})
              </h3>
              <button
                onClick={() => onNavigate('loans')}
                className="text-xs font-semibold text-teal-700"
              >
                Collect EMI
              </button>
            </div>
            {overdueLoans.length === 0 ? (
              <p className="text-xs text-emerald-700 bg-emerald-50 p-3 rounded-xl">
                Zero overdue EMIs across all active SHG loans.
              </p>
            ) : (
              overdueLoans.map(({ loan, member, info }) => (
                <div
                  key={loan.id}
                  className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-2"
                >
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      {member?.full_name} • {loan.loan_no}
                    </p>
                    <p className="text-xs text-rose-700">
                      Inst #{info.nextInst?.installment_no} due {info.nextInst?.due_date} (
                      {info.penaltyInfo.overdueDays}d late) • Penalty:{' '}
                      <strong>{formatINR(info.penaltyInfo.penaltyAmount)}</strong>
                    </p>
                  </div>
                  <button
                    onClick={() => onNavigate('loans')}
                    className="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-semibold shrink-0"
                  >
                    Recover
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* SECRETARY DASHBOARD: Meetings, Register Photo & KYC */}
      {(activeRole === 'secretary' || activeRole === 'president') && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <CalendarCheck2 className="w-4 h-4 text-indigo-600" />
                Latest Meeting & Register Status
              </h3>
              <button
                onClick={() => onNavigate('meetings')}
                className="text-xs font-semibold text-teal-700"
              >
                Record Meeting
              </button>
            </div>
            {latestMeeting ? (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="font-bold text-slate-900">
                    Meeting #{latestMeeting.meeting_no} ({latestMeeting.meeting_date})
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full font-semibold ${
                      latestMeeting.quorum_met
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-rose-100 text-rose-700'
                    }`}
                  >
                    {latestMeeting.present_count}/{latestMeeting.total_members} Present
                  </span>
                </div>
                <p className="text-slate-600">{latestMeeting.agenda}</p>
                <p className="text-amber-700 font-medium">
                  Register Photo:{' '}
                  {latestMeeting.register_photo_url
                    ? 'Uploaded ✓'
                    : 'Not uploaded yet — attach photo in Meetings tab'}
                </p>
              </div>
            ) : (
              <p className="text-xs text-slate-500">No meetings recorded yet.</p>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-teal-700" />
                KYC Compliance Alerts ({kycIssues.length})
              </h3>
              <button
                onClick={() => onNavigate('members')}
                className="text-xs font-semibold text-teal-700"
              >
                Open KYC
              </button>
            </div>
            {kycIssues.length === 0 ? (
              <p className="text-xs text-emerald-700 bg-emerald-50 p-3 rounded-xl">
                100% member KYC verified.
              </p>
            ) : (
              <div className="space-y-2">
                {kycIssues.map((m) => (
                  <div
                    key={m.id}
                    onClick={() => onNavigate('members')}
                    className="cursor-pointer p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between"
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{m.full_name}</p>
                      <p className="text-xs text-slate-500">{m.kyc_notes || 'Needs verification'}</p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold uppercase ${
                        m.kyc_status === 'flagged'
                          ? 'bg-rose-100 text-rose-700'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      <ShieldAlert className="w-3 h-3" />
                      {m.kyc_status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
