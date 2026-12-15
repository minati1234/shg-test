import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { ShgSnapshot } from '../types';
import { formatINR, getLoanNextDue, round2 } from './calculators';

export function exportFullExcelWorkbook(snapshot: ShgSnapshot): void {
  const wb = XLSX.utils.book_new();
  const memberMap = new Map(snapshot.members.map((m) => [m.id, m]));

  // Sheet 1: Members & KYC
  const membersRows = snapshot.members.map((m) => {
    const compBal = snapshot.savings
      .filter((s) => s.member_id === m.id && s.ledger_type === 'compulsory')
      .reduce((acc, s) => acc + (s.tx_type === 'withdrawal' ? -s.amount : s.amount), 0);
    const volBal = snapshot.savings
      .filter((s) => s.member_id === m.id && s.ledger_type === 'voluntary')
      .reduce((acc, s) => acc + (s.tx_type === 'withdrawal' ? -s.amount : s.amount), 0);

    return {
      'Member Code': m.member_code,
      Name: m.full_name,
      Guardian: m.guardian_name,
      Role: m.role.toUpperCase(),
      Phone: m.phone,
      'Aadhaar (Masked)': m.aadhaar_masked,
      'PAN/Voter ID': m.pan_or_voter_id,
      'Bank Name': m.bank_name,
      'Account No': m.bank_account_no,
      IFSC: m.ifsc_code,
      'KYC Status': m.kyc_status.toUpperCase(),
      'Compulsory Savings (INR)': round2(compBal),
      'Voluntary Savings (INR)': round2(volBal),
      'Total Savings (INR)': round2(compBal + volBal),
    };
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(membersRows), 'Members & KYC');

  // Sheet 2: Savings Ledger
  const savingsRows = snapshot.savings.map((s) => {
    const m = memberMap.get(s.member_id);
    return {
      'Receipt No': s.receipt_no,
      Date: s.tx_date,
      Month: s.month_for,
      'Member Code': m?.member_code || s.member_id,
      'Member Name': m?.full_name || s.member_id,
      Ledger: s.ledger_type.toUpperCase(),
      Type: s.tx_type.toUpperCase(),
      'Amount (INR)': s.amount,
      Mode: s.payment_mode.toUpperCase(),
      'Recorded By': s.recorded_by,
      Notes: s.notes,
    };
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(savingsRows), 'Savings Ledger');

  // Sheet 3: Loans & Overdue
  const loansRows = snapshot.loans.map((l) => {
    const m = memberMap.get(l.member_id);
    const info = getLoanNextDue(l, snapshot.repayments);
    return {
      'Loan No': l.loan_no,
      'Member Name': m?.full_name || l.member_id,
      Purpose: l.purpose,
      Method: l.calc_method === 'reducing' ? 'Reducing Balance' : 'Flat Rate',
      'Principal (INR)': l.principal_amount,
      'Interest %': l.annual_interest_rate,
      'Tenure (Months)': l.tenure_months,
      'EMI (INR)': l.emi_amount,
      'Outstanding Principal (INR)': info.outstandingPrincipal,
      'Next Due Date': info.nextInst?.due_date || 'Completed',
      'Overdue Days': info.penaltyInfo.overdueDays,
      'Accrued Penalty (INR)': info.penaltyInfo.penaltyAmount,
      Status: l.status.toUpperCase(),
    };
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(loansRows), 'Loans Portfolio');

  // Sheet 4: Meetings & Attendance
  const meetingRows = snapshot.meetings.map((mtg) => ({
    'Meeting #': mtg.meeting_no,
    Date: mtg.meeting_date,
    Venue: mtg.venue,
    'Present / Total': `${mtg.present_count} / ${mtg.total_members}`,
    'Quorum Met': mtg.quorum_met ? 'YES' : 'NO',
    'Register Photo': mtg.register_photo_url ? 'Attached' : 'Pending',
    Agenda: mtg.agenda,
    Minutes: mtg.minutes,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(meetingRows), 'Meetings');

  // Sheet 5: Bank Linkage
  const b = snapshot.bankLinkage;
  const bankSummary = [
    { Field: 'Bank Name', Value: b.bank_name },
    { Field: 'Branch', Value: b.branch_name },
    { Field: 'Account Number', Value: b.account_number },
    { Field: 'IFSC', Value: b.ifsc_code },
    { Field: 'Linkage Stage', Value: b.linkage_stage },
    { Field: 'Bank Savings Balance', Value: b.savings_balance },
    { Field: 'CCL Sanctioned Limit', Value: b.ccl_sanctioned_limit },
    { Field: 'CCL Outstanding', Value: b.ccl_outstanding },
    { Field: 'Revolving Fund (RF)', Value: b.rf_received },
    { Field: 'CIF Received', Value: b.cif_received },
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(bankSummary), 'Bank Linkage');

  const safeCode = snapshot.shgProfile.code.replace(/[^a-zA-Z0-9_-]/g, '_');
  XLSX.writeFile(wb, `SHG_Report_${safeCode}_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function exportShgPdfReport(
  snapshot: ShgSnapshot,
  reportKind: 'monthly_statement' | 'loan_portfolio' | 'kyc_directory'
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const memberMap = new Map(snapshot.members.map((m) => [m.id, m]));
  const profile = snapshot.shgProfile;

  // Header Banner
  doc.setFillColor(15, 118, 110);
  doc.rect(0, 0, 210, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.text(profile.name, 14, 12);
  doc.setFontSize(9.5);
  doc.text(
    `Code: ${profile.code} | ${profile.village}, ${profile.block}, ${profile.district} (${profile.state})`,
    14,
    18
  );
  doc.text(`Generated: ${new Date().toISOString().slice(0, 10)}`, 14, 24);

  doc.setTextColor(15, 23, 42);

  if (reportKind === 'monthly_statement') {
    const totalComp = snapshot.savings
      .filter((s) => s.ledger_type === 'compulsory')
      .reduce((sum, s) => sum + (s.tx_type === 'withdrawal' ? -s.amount : s.amount), 0);
    const totalVol = snapshot.savings
      .filter((s) => s.ledger_type === 'voluntary')
      .reduce((sum, s) => sum + (s.tx_type === 'withdrawal' ? -s.amount : s.amount), 0);
    const totalOut = snapshot.loans.reduce(
      (sum, l) => sum + getLoanNextDue(l, snapshot.repayments).outstandingPrincipal,
      0
    );

    doc.setFontSize(12);
    doc.text('SHG Monthly Financial & Bank Linkage Statement', 14, 38);

    autoTable(doc, {
      startY: 42,
      head: [['Key Metric', 'Amount / Value']],
      body: [
        ['Total Members (Active)', `${snapshot.members.length}`],
        ['Compulsory Savings Corpus', `Rs. ${round2(totalComp).toLocaleString('en-IN')}`],
        ['Voluntary Savings Corpus', `Rs. ${round2(totalVol).toLocaleString('en-IN')}`],
        ['Total Member Savings', `Rs. ${round2(totalComp + totalVol).toLocaleString('en-IN')}`],
        ['Active Member Loans Outstanding', `Rs. ${round2(totalOut).toLocaleString('en-IN')}`],
        ['Bank Savings Balance', `Rs. ${round2(snapshot.bankLinkage.savings_balance).toLocaleString('en-IN')}`],
        ['Bank CCL Sanctioned / Outstanding', `Rs. ${snapshot.bankLinkage.ccl_sanctioned_limit.toLocaleString('en-IN')} / Rs. ${snapshot.bankLinkage.ccl_outstanding.toLocaleString('en-IN')}`],
        ['RF + CIF Grants Received', `Rs. ${(snapshot.bankLinkage.rf_received + snapshot.bankLinkage.cif_received).toLocaleString('en-IN')}`],
      ],
      headStyles: { fillColor: [15, 118, 110] },
    });

    const afterSummaryY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
    doc.setFontSize(11);
    doc.text('Member-Wise Savings & Loan Position', 14, afterSummaryY);

    autoTable(doc, {
      startY: afterSummaryY + 4,
      head: [['Code', 'Member', 'Compulsory', 'Voluntary', 'Loan Outst.', 'KYC']],
      body: snapshot.members.map((m) => {
        const comp = snapshot.savings
          .filter((s) => s.member_id === m.id && s.ledger_type === 'compulsory')
          .reduce((a, s) => a + (s.tx_type === 'withdrawal' ? -s.amount : s.amount), 0);
        const vol = snapshot.savings
          .filter((s) => s.member_id === m.id && s.ledger_type === 'voluntary')
          .reduce((a, s) => a + (s.tx_type === 'withdrawal' ? -s.amount : s.amount), 0);
        const loanOut = snapshot.loans
          .filter((l) => l.member_id === m.id)
          .reduce((a, l) => a + getLoanNextDue(l, snapshot.repayments).outstandingPrincipal, 0);
        return [
          m.member_code,
          m.full_name,
          `Rs. ${round2(comp)}`,
          `Rs. ${round2(vol)}`,
          `Rs. ${round2(loanOut)}`,
          m.kyc_status.toUpperCase(),
        ];
      }),
      headStyles: { fillColor: [15, 118, 110] },
      styles: { fontSize: 8.5 },
    });
  } else if (reportKind === 'loan_portfolio') {
    doc.setFontSize(12);
    doc.text('Loan Portfolio, EMI & Overdue Penalty Report', 14, 38);

    autoTable(doc, {
      startY: 43,
      head: [['Loan No', 'Member', 'Method', 'Principal', 'EMI', 'Outst.', 'Overdue / Penalty', 'Status']],
      body: snapshot.loans.map((l) => {
        const m = memberMap.get(l.member_id);
        const info = getLoanNextDue(l, snapshot.repayments);
        return [
          l.loan_no,
          m?.full_name || l.member_id,
          l.calc_method.toUpperCase(),
          `Rs. ${l.principal_amount}`,
          `Rs. ${l.emi_amount}`,
          `Rs. ${info.outstandingPrincipal}`,
          info.penaltyInfo.overdueDays > 0
            ? `${info.penaltyInfo.overdueDays}d / Rs. ${info.penaltyInfo.penaltyAmount}`
            : 'On time',
          l.status.toUpperCase(),
        ];
      }),
      headStyles: { fillColor: [15, 118, 110] },
      styles: { fontSize: 8 },
    });
  } else {
    doc.setFontSize(12);
    doc.text('SHG KYC & Bank Account Directory', 14, 38);

    autoTable(doc, {
      startY: 43,
      head: [['Code', 'Name', 'Phone', 'Aadhaar', 'Bank & IFSC', 'Nominee', 'KYC']],
      body: snapshot.members.map((m) => [
        m.member_code,
        m.full_name,
        m.phone,
        m.aadhaar_masked,
        m.bank_name ? `${m.bank_name} (${m.ifsc_code})` : 'Pending',
        m.nominee_name ? `${m.nominee_name} (${m.nominee_relation})` : '-',
        m.kyc_status.toUpperCase(),
      ]),
      headStyles: { fillColor: [15, 118, 110] },
      styles: { fontSize: 8 },
    });
  }

  doc.save(`SHG_${reportKind}_${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function formatReadableCurrency(val: number): string {
  return formatINR(val);
}
