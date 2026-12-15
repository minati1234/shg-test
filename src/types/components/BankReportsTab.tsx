import React, { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  Landmark,
  Plus,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BankTransaction, LinkageStage } from '../types';
import { formatINR } from '../lib/calculators';
import { exportFullExcelWorkbook, exportShgPdfReport } from '../lib/exports';

const STAGE_LABELS: Record<LinkageStage, string> = {
  savings_linked: 'Savings A/C Linked',
  first_dose_ccl: '1st Dose CCL Linked',
  second_dose_term: '2nd Dose Term Loan',
  cif_rf_linked: 'RF & CIF Linked',
};

export const BankReportsTab: React.FC = () => {
  const { snapshot, activeRole, dispatchMutation } = useApp();
  const [showTxModal, setShowTxModal] = useState(false);
  const [showEditBank, setShowEditBank] = useState(false);

  const canManage = activeRole === 'president' || activeRole === 'treasurer';

  const [txForm, setTxForm] = useState({
    tx_date: new Date().toISOString().slice(0, 10),
    category: 'savings_deposit' as BankTransaction['category'],
    amount: '',
    reference_no: '',
    description: '',
  });

  const [bankForm, setBankForm] = useState({
    bank_name: snapshot?.bankLinkage.bank_name || '',
    branch_name: snapshot?.bankLinkage.branch_name || '',
    account_number: snapshot?.bankLinkage.account_number || '',
    ifsc_code: snapshot?.bankLinkage.ifsc_code || '',
    linkage_stage: (snapshot?.bankLinkage.linkage_stage || 'first_dose_ccl') as LinkageStage,
    ccl_sanctioned_limit: String(snapshot?.bankLinkage.ccl_sanctioned_limit || 0),
    next_bank_due_date: snapshot?.bankLinkage.next_bank_due_date || '',
    next_bank_emi: String(snapshot?.bankLinkage.next_bank_emi || 0),
    bank_sakhi_name: snapshot?.bankLinkage.bank_sakhi_name || '',
    bank_sakhi_phone: snapshot?.bankLinkage.bank_sakhi_phone || '',
  });

  if (!snapshot) return null;

  const b = snapshot.bankLinkage;
  const availableCcl = Math.max(0, b.ccl_sanctioned_limit - b.ccl_outstanding);

  const openEditBank = () => {
    setBankForm({
      bank_name: b.bank_name,
      branch_name: b.branch_name,
      account_number: b.account_number,
      ifsc_code: b.ifsc_code,
      linkage_stage: b.linkage_stage,
      ccl_sanctioned_limit: String(b.ccl_sanctioned_limit),
      next_bank_due_date: b.next_bank_due_date,
      next_bank_emi: String(b.next_bank_emi),
      bank_sakhi_name: b.bank_sakhi_name,
      bank_sakhi_phone: b.bank_sakhi_phone,
    });
    setShowEditBank(true);
  };

  const handleBankUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    await dispatchMutation(
      'bank:update',
      {
        id: b.id,
        ...bankForm,
        ccl_sanctioned_limit: Number(bankForm.ccl_sanctioned_limit || 0),
        next_bank_emi: Number(bankForm.next_bank_emi || 0),
      },
      'Updated SHG bank linkage profile'
    );
    setShowEditBank(false);
  };

  const handleAddBankTx = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(txForm.amount);
    if (!amt || amt <= 0) return;
    await dispatchMutation(
      'bank:tx',
      {
        ...txForm,
        amount: amt,
      },
      `Logged bank ${txForm.category.replace(/_/g, ' ')} (${formatINR(amt)})`
    );
    setShowTxModal(false);
    setTxForm({
      tx_date: new Date().toISOString().slice(0, 10),
      category: 'savings_deposit',
      amount: '',
      reference_no: '',
      description: '',
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Bank Linkage & Reports</h2>
          <p className="text-xs text-slate-500">
            CCL credit tracking, RF/CIF grants & one-click PDF / Excel exports
          </p>
        </div>
        {canManage && (
          <button
            onClick={() => setShowTxModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold shadow-xs"
          >
            <Plus className="w-4 h-4" />
            Bank Entry
          </button>
        )}
      </div>

      {/* PDF & Excel Export Center */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <Download className="w-4 h-4 text-teal-700" />
          Export Audit & NRLM Reports (Offline-Capable)
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            onClick={() => exportFullExcelWorkbook(snapshot)}
            className="flex items-center justify-between p-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-left transition"
          >
            <div className="flex items-center gap-2.5">
              <FileSpreadsheet className="w-5 h-5 text-emerald-700 shrink-0" />
              <div>
                <p className="text-xs font-bold text-emerald-950">
                  Full SHG Workbook (.xlsx)
                </p>
                <p className="text-[11px] text-emerald-700">
                  5 sheets: KYC, Savings, Loans, Meetings, Bank
                </p>
              </div>
            </div>
            <Download className="w-4 h-4 text-emerald-700" />
          </button>

          <button
            onClick={() => exportShgPdfReport(snapshot, 'monthly_statement')}
            className="flex items-center justify-between p-3 rounded-xl bg-teal-50 hover:bg-teal-100 border border-teal-200 text-left transition"
          >
            <div className="flex items-center gap-2.5">
              <FileText className="w-5 h-5 text-teal-700 shrink-0" />
              <div>
                <p className="text-xs font-bold text-teal-950">
                  Monthly Statement (PDF)
                </p>
                <p className="text-[11px] text-teal-700">
                  Corpus summary + member savings & loans
                </p>
              </div>
            </div>
            <Download className="w-4 h-4 text-teal-700" />
          </button>

          <button
            onClick={() => exportShgPdfReport(snapshot, 'loan_portfolio')}
            className="flex items-center justify-between p-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-left transition"
          >
            <div className="flex items-center gap-2.5">
              <FileText className="w-5 h-5 text-slate-700 shrink-0" />
              <div>
                <p className="text-xs font-bold text-slate-900">
                  Loan & Overdue Report (PDF)
                </p>
                <p className="text-[11px] text-slate-500">
                  EMI schedule, reducing/flat & penalty status
                </p>
              </div>
            </div>
            <Download className="w-4 h-4 text-slate-600" />
          </button>

          <button
            onClick={() => exportShgPdfReport(snapshot, 'kyc_directory')}
            className="flex items-center justify-between p-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-left transition"
          >
            <div className="flex items-center gap-2.5">
              <FileText className="w-5 h-5 text-slate-700 shrink-0" />
              <div>
                <p className="text-xs font-bold text-slate-900">
                  KYC & Bank Directory (PDF)
                </p>
                <p className="text-[11px] text-slate-500">
                  Masked Aadhaar, IFSC & nominee register
                </p>
              </div>
            </div>
            <Download className="w-4 h-4 text-slate-600" />
          </button>
        </div>
      </div>

      {/* Bank Linkage Profile Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
              <Landmark className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm">
                {b.bank_name} — {b.branch_name}
              </h3>
              <p className="text-xs text-slate-500">
                A/C: <span className="font-mono">{b.account_number}</span> • IFSC:{' '}
                <span className="font-mono">{b.ifsc_code}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-full bg-teal-50 text-teal-800 border border-teal-200 text-[11px] font-bold">
              {STAGE_LABELS[b.linkage_stage]}
            </span>
            {canManage && (
              <button
                onClick={openEditBank}
                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
              >
                <Edit3 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
            <span className="text-slate-400 block">Bank Savings Bal.</span>
            <strong className="text-base text-slate-900">
              {formatINR(b.savings_balance)}
            </strong>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
            <span className="text-slate-400 block">CCL Outstanding</span>
            <strong className="text-base text-amber-700">
              {formatINR(b.ccl_outstanding)}
            </strong>
            <span className="text-[10px] text-slate-500 block">
              Avail: {formatINR(availableCcl)}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
            <span className="text-slate-400 block">Revolving Fund (RF)</span>
            <strong className="text-base text-emerald-700">
              {formatINR(b.rf_received)}
            </strong>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
            <span className="text-slate-400 block">CIF Grant Received</span>
            <strong className="text-base text-teal-700">
              {formatINR(b.cif_received)}
            </strong>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 bg-slate-50 rounded-xl px-3.5 py-2.5">
          <span>
            Bank Sakhi: <strong>{b.bank_sakhi_name}</strong> ({b.bank_sakhi_phone})
          </span>
          {b.next_bank_due_date && (
            <span>
              Next Bank EMI: <strong>{formatINR(b.next_bank_emi)}</strong> due{' '}
              <strong>{b.next_bank_due_date}</strong>
            </span>
          )}
        </div>
      </div>

      {/* Bank Transactions Ledger */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200">
          <h3 className="text-sm font-bold text-slate-900">
            Bank Passbook & Grant Transactions
          </h3>
        </div>
        <div className="divide-y divide-slate-100">
          {snapshot.bankTransactions.map((tx) => {
            const isOutflow =
              tx.category === 'ccl_repayment' || tx.category === 'bank_charges';
            return (
              <div
                key={tx.id}
                className="p-3.5 flex items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                      isOutflow
                        ? 'bg-rose-50 text-rose-600'
                        : 'bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    {isOutflow ? (
                      <ArrowUpRight className="w-4 h-4" />
                    ) : (
                      <ArrowDownLeft className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 capitalize truncate">
                      {tx.category.replace(/_/g, ' ')}
                    </p>
                    <p className="text-slate-500 truncate">
                      {tx.tx_date} • Ref: {tx.reference_no || '-'} • {tx.description}
                    </p>
                  </div>
                </div>
                <strong
                  className={`text-sm shrink-0 ${
                    isOutflow ? 'text-rose-600' : 'text-emerald-700'
                  }`}
                >
                  {isOutflow ? '-' : '+'}
                  {formatINR(tx.amount)}
                </strong>
              </div>
            );
          })}
        </div>
      </div>

      {/* Record Bank Transaction Modal */}
      {showTxModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 p-0 sm:p-4">
          <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-bold text-slate-900">Record Bank Transaction</h3>
              <button
                onClick={() => setShowTxModal(false)}
                className="p-1.5 rounded-full hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddBankTx} className="p-5 space-y-3 text-sm">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Category
                </label>
                <select
                  value={txForm.category}
                  onChange={(e) =>
                    setTxForm({
                      ...txForm,
                      category: e.target.value as BankTransaction['category'],
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                >
                  <option value="savings_deposit">Cash Deposit to Bank A/C</option>
                  <option value="ccl_drawal">CCL Loan Drawal</option>
                  <option value="ccl_repayment">CCL Loan Repayment</option>
                  <option value="rf_grant">Revolving Fund (RF) Grant</option>
                  <option value="cif_grant">Community Investment Fund (CIF)</option>
                  <option value="bank_interest">Bank Interest Credit</option>
                  <option value="bank_charges">Bank Charges</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Amount (₹) *
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={txForm.amount}
                    onChange={(e) => setTxForm({ ...txForm, amount: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    value={txForm.tx_date}
                    onChange={(e) => setTxForm({ ...txForm, tx_date: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  UTR / Voucher Ref No
                </label>
                <input
                  value={txForm.reference_no}
                  onChange={(e) => setTxForm({ ...txForm, reference_no: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Description
                </label>
                <input
                  value={txForm.description}
                  onChange={(e) => setTxForm({ ...txForm, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold"
              >
                Save Bank Transaction
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Edit Bank Linkage Profile Modal */}
      {showEditBank && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 p-0 sm:p-4">
          <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-bold text-slate-900">Edit SHG Bank Linkage</h3>
              <button
                onClick={() => setShowEditBank(false)}
                className="p-1.5 rounded-full hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleBankUpdate} className="p-5 space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Bank Name
                  </label>
                  <input
                    value={bankForm.bank_name}
                    onChange={(e) =>
                      setBankForm({ ...bankForm, bank_name: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Branch
                  </label>
                  <input
                    value={bankForm.branch_name}
                    onChange={(e) =>
                      setBankForm({ ...bankForm, branch_name: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Account No
                  </label>
                  <input
                    value={bankForm.account_number}
                    onChange={(e) =>
                      setBankForm({ ...bankForm, account_number: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    IFSC Code
                  </label>
                  <input
                    value={bankForm.ifsc_code}
                    onChange={(e) =>
                      setBankForm({
                        ...bankForm,
                        ifsc_code: e.target.value.toUpperCase(),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Linkage Stage
                  </label>
                  <select
                    value={bankForm.linkage_stage}
                    onChange={(e) =>
                      setBankForm({
                        ...bankForm,
                        linkage_stage: e.target.value as LinkageStage,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  >
                    {Object.entries(STAGE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    CCL Sanctioned Limit (₹)
                  </label>
                  <input
                    type="number"
                    value={bankForm.ccl_sanctioned_limit}
                    onChange={(e) =>
                      setBankForm({ ...bankForm, ccl_sanctioned_limit: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold"
              >
                Save Bank Linkage Settings
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
