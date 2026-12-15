import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  MessageCircle,
  Plus,
  Wallet,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { LedgerType, PaymentMode, SavingsTxType } from '../types';
import { formatINR, round2 } from '../lib/calculators';

export const SavingsTab: React.FC = () => {
  const { snapshot, activeUser, activeRole, dispatchMutation, setActiveReceipt } =
    useApp();
  const [ledgerFilter, setLedgerFilter] = useState<'all' | LedgerType>('all');
  const [selectedMonth, setSelectedMonth] = useState(() =>
    new Date().toISOString().slice(0, 7)
  );
  const [showModal, setShowModal] = useState(false);

  const canWrite = activeRole !== 'member';

  const [form, setForm] = useState({
    member_id: '',
    ledger_type: 'compulsory' as LedgerType,
    tx_type: 'deposit' as SavingsTxType,
    amount: '200',
    tx_date: new Date().toISOString().slice(0, 10),
    month_for: new Date().toISOString().slice(0, 7),
    payment_mode: 'cash' as PaymentMode,
    notes: '',
  });
  const [formError, setFormError] = useState<string | null>(null);

  const memberMap = useMemo(
    () => new Map((snapshot?.members || []).map((m) => [m.id, m])),
    [snapshot?.members]
  );

  if (!snapshot || !activeUser) return null;

  const compulsoryTotal = round2(
    snapshot.savings
      .filter((s) => s.ledger_type === 'compulsory')
      .reduce((a, s) => a + (s.tx_type === 'withdrawal' ? -s.amount : s.amount), 0)
  );
  const voluntaryTotal = round2(
    snapshot.savings
      .filter((s) => s.ledger_type === 'voluntary')
      .reduce((a, s) => a + (s.tx_type === 'withdrawal' ? -s.amount : s.amount), 0)
  );

  const visibleTransactions = snapshot.savings.filter((tx) => {
    if (activeRole === 'member' && tx.member_id !== activeUser.id) return false;
    if (ledgerFilter !== 'all' && tx.ledger_type !== ledgerFilter) return false;
    return true;
  });

  const openNewTx = (presetMemberId?: string, presetLedger: LedgerType = 'compulsory') => {
    setForm({
      member_id: presetMemberId || snapshot.members[0]?.id || '',
      ledger_type: presetLedger,
      tx_type: 'deposit',
      amount:
        presetLedger === 'compulsory'
          ? String(snapshot.shgProfile.compulsory_monthly_amount || 200)
          : '500',
      tx_date: new Date().toISOString().slice(0, 10),
      month_for: selectedMonth,
      payment_mode: 'cash',
      notes: '',
    });
    setFormError(null);
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const amt = Number(form.amount);
    if (!form.member_id || Number.isNaN(amt) || amt <= 0) {
      setFormError('Select a member and enter a valid positive amount.');
      return;
    }

    if (form.tx_type === 'withdrawal') {
      const memVolBal = round2(
        snapshot.savings
          .filter(
            (s) => s.member_id === form.member_id && s.ledger_type === form.ledger_type
          )
          .reduce((a, s) => a + (s.tx_type === 'withdrawal' ? -s.amount : s.amount), 0)
      );
      if (amt > memVolBal) {
        setFormError(
          `Insufficient ${form.ledger_type} balance (${formatINR(memVolBal)} available).`
        );
        return;
      }
    }

    const member = memberMap.get(form.member_id);
    const receiptNo = `RCP-${form.ledger_type === 'compulsory' ? 'S' : 'V'}-${Math.floor(
      1000 + Math.random() * 9000
    )}`;

    await dispatchMutation(
      'savings:create',
      {
        ...form,
        amount: amt,
        receipt_no: receiptNo,
      },
      `${form.ledger_type} ${form.tx_type} ₹${amt} for ${member?.full_name || 'Member'}`
    );

    setShowModal(false);

    if (member) {
      setActiveReceipt({
        title: `${
          form.ledger_type === 'compulsory' ? 'Compulsory' : 'Voluntary'
        } Savings ${form.tx_type === 'withdrawal' ? 'Withdrawal' : 'Deposit'}`,
        receiptNo,
        date: form.tx_date,
        memberName: member.full_name,
        memberCode: member.member_code,
        phone: member.phone,
        paymentMode: form.payment_mode,
        items: [
          {
            label: 'Ledger Type',
            value:
              form.ledger_type === 'compulsory'
                ? 'Compulsory Monthly Savings'
                : 'Voluntary Savings',
          },
          { label: 'For Month', value: form.month_for },
          { label: 'Recorded By', value: activeUser.full_name },
        ],
        totalLabel:
          form.tx_type === 'withdrawal' ? 'Amount Withdrawn' : 'Amount Deposited',
        totalAmount: amt,
        footerNote: form.notes || undefined,
      });
    }
  };

  const openReceiptForTx = (tx: (typeof snapshot.savings)[number]) => {
    const member = memberMap.get(tx.member_id);
    if (!member) return;
    setActiveReceipt({
      title: `${
        tx.ledger_type === 'compulsory' ? 'Compulsory' : 'Voluntary'
      } Savings Receipt`,
      receiptNo: tx.receipt_no,
      date: tx.tx_date,
      memberName: member.full_name,
      memberCode: member.member_code,
      phone: member.phone,
      paymentMode: tx.payment_mode,
      items: [
        { label: 'Ledger', value: tx.ledger_type.toUpperCase() },
        { label: 'Transaction', value: tx.tx_type.toUpperCase() },
        { label: 'For Month', value: tx.month_for || '-' },
      ],
      totalLabel: 'Amount',
      totalAmount: tx.amount,
      footerNote: tx.notes || undefined,
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Savings Ledgers</h2>
          <p className="text-xs text-slate-500">
            Compulsory (₹{snapshot.shgProfile.compulsory_monthly_amount}/mo) & Voluntary ({snapshot.shgProfile.voluntary_interest_rate}% p.a.)
          </p>
        </div>
        {canWrite && (
          <button
            onClick={() => openNewTx()}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold shadow-xs"
          >
            <Plus className="w-4 h-4" />
            Record Entry
          </button>
        )}
      </div>

      {/* Ledger Summary Cards */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
            <Wallet className="w-3.5 h-3.5 text-teal-700" />
            Compulsory Ledger
          </p>
          <p className="text-xl font-extrabold text-slate-900 mt-1">
            {formatINR(compulsoryTotal)}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">Fixed monthly thrift</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
            <Wallet className="w-3.5 h-3.5 text-amber-600" />
            Voluntary Ledger
          </p>
          <p className="text-xl font-extrabold text-slate-900 mt-1">
            {formatINR(voluntaryTotal)}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5">Flexible deposits/withdrawals</p>
        </div>
      </div>

      {/* Monthly Compulsory Savings Matrix */}
      {activeRole !== 'member' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900">
              Compulsory Collection Tracker
            </h3>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="px-2.5 py-1 text-xs rounded-lg border border-slate-300 bg-slate-50 font-semibold"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {snapshot.members.map((m) => {
              const paidTx = snapshot.savings.find(
                (s) =>
                  s.member_id === m.id &&
                  s.ledger_type === 'compulsory' &&
                  s.month_for === selectedMonth
              );
              return (
                <div
                  key={m.id}
                  className={`flex items-center justify-between p-2.5 rounded-xl border text-xs ${
                    paidTx
                      ? 'bg-emerald-50/60 border-emerald-200'
                      : 'bg-amber-50/60 border-amber-200'
                  }`}
                >
                  <div>
                    <p className="font-semibold text-slate-900">{m.full_name}</p>
                    <p className="text-[11px] text-slate-500">{m.member_code}</p>
                  </div>
                  {paidTx ? (
                    <button
                      onClick={() => openReceiptForTx(paidTx)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-emerald-200 text-emerald-700 font-semibold"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {formatINR(paidTx.amount)}
                    </button>
                  ) : canWrite ? (
                    <button
                      onClick={() => openNewTx(m.id, 'compulsory')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-700 text-white font-semibold"
                    >
                      Collect ₹{snapshot.shgProfile.compulsory_monthly_amount}
                    </button>
                  ) : (
                    <span className="text-amber-700 font-semibold">Pending</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Filter & Transaction Feed */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="p-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">
            {activeRole === 'member' ? 'My Savings Passbook' : 'Savings Ledger History'}
          </h3>
          <div className="flex gap-1">
            {(['all', 'compulsory', 'voluntary'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setLedgerFilter(tab)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold capitalize ${
                  ledgerFilter === tab
                    ? 'bg-teal-700 text-white'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {visibleTransactions.map((tx) => {
            const mem = memberMap.get(tx.member_id);
            const isWithdrawal = tx.tx_type === 'withdrawal';
            return (
              <div
                key={tx.id}
                className="p-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/70"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      isWithdrawal
                        ? 'bg-rose-50 text-rose-600'
                        : tx.ledger_type === 'compulsory'
                        ? 'bg-teal-50 text-teal-700'
                        : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    {isWithdrawal ? (
                      <ArrowUpRight className="w-4 h-4" />
                    ) : (
                      <ArrowDownLeft className="w-4 h-4" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {mem?.full_name || tx.member_id}
                      </p>
                      {tx._pendingSync && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-semibold">
                          <Clock className="w-2.5 h-2.5" /> Offline
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 truncate">
                      <span className="capitalize font-medium">{tx.ledger_type}</span> •{' '}
                      {tx.tx_date} • {tx.payment_mode.toUpperCase()} • {tx.receipt_no}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`text-sm font-bold ${
                      isWithdrawal ? 'text-rose-600' : 'text-emerald-700'
                    }`}
                  >
                    {isWithdrawal ? '-' : '+'}
                    {formatINR(tx.amount)}
                  </span>
                  <button
                    onClick={() => openReceiptForTx(tx)}
                    title="Send WhatsApp Receipt"
                    className="p-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 transition"
                  >
                    <MessageCircle className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Record Savings Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 p-0 sm:p-4">
          <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-bold text-slate-900">Record Savings Transaction</h3>
              <button
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-full hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-3 text-sm">
              {formError && (
                <div className="p-2.5 rounded-xl bg-rose-50 text-rose-700 text-xs font-medium border border-rose-200">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Member *
                </label>
                <select
                  value={form.member_id}
                  onChange={(e) => setForm({ ...form, member_id: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white"
                >
                  {snapshot.members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.full_name} ({m.member_code})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Ledger Type
                  </label>
                  <select
                    value={form.ledger_type}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        ledger_type: e.target.value as LedgerType,
                        tx_type:
                          e.target.value === 'compulsory' ? 'deposit' : form.tx_type,
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  >
                    <option value="compulsory">Compulsory</option>
                    <option value="voluntary">Voluntary</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Action
                  </label>
                  <select
                    value={form.tx_type}
                    onChange={(e) =>
                      setForm({ ...form, tx_type: e.target.value as SavingsTxType })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  >
                    <option value="deposit">Deposit</option>
                    {form.ledger_type === 'voluntary' && (
                      <option value="withdrawal">Withdrawal</option>
                    )}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Amount (₹) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    required
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Payment Mode
                  </label>
                  <select
                    value={form.payment_mode}
                    onChange={(e) =>
                      setForm({ ...form, payment_mode: e.target.value as PaymentMode })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  >
                    <option value="cash">Cash</option>
                    <option value="upi">UPI</option>
                    <option value="bank">Bank Transfer</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    value={form.tx_date}
                    onChange={(e) => setForm({ ...form, tx_date: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Month For
                  </label>
                  <input
                    type="month"
                    value={form.month_for}
                    onChange={(e) => setForm({ ...form, month_for: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Notes
                </label>
                <input
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  placeholder="Optional remark"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold"
              >
                Save & Generate WhatsApp Receipt
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
