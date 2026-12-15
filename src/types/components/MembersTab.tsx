import React, { useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Edit3,
  Phone,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { KycStatus, Member, UserRole } from '../types';
import { formatINR, round2 } from '../lib/calculators';

function compressImageFile(file: File, maxDim = 900): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.onerror = reject;
      img.src = String(reader.result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;

export const MembersTab: React.FC = () => {
  const { snapshot, activeRole, dispatchMutation } = useApp();
  const [search, setSearch] = useState('');
  const [kycFilter, setKycFilter] = useState<'all' | KycStatus>('all');
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [isAddOpen, setIsAddOpen] = useState(false);

  const canManage = activeRole !== 'member';

  // Form state
  const [form, setForm] = useState({
    full_name: '',
    guardian_name: '',
    phone: '',
    role: 'member' as UserRole,
    aadhaar_number: '',
    pan_or_voter_id: '',
    bank_name: '',
    bank_account_no: '',
    ifsc_code: '',
    nominee_name: '',
    nominee_relation: 'Husband',
    address: '',
    kyc_status: 'pending' as KycStatus,
    kyc_notes: '',
    photo_data_url: '',
  });
  const [formError, setFormError] = useState<string | null>(null);

  const openAdd = () => {
    setEditingMember(null);
    setForm({
      full_name: '',
      guardian_name: '',
      phone: '',
      role: 'member',
      aadhaar_number: '',
      pan_or_voter_id: '',
      bank_name: '',
      bank_account_no: '',
      ifsc_code: '',
      nominee_name: '',
      nominee_relation: 'Husband',
      address: '',
      kyc_status: 'pending',
      kyc_notes: '',
      photo_data_url: '',
    });
    setFormError(null);
    setIsAddOpen(true);
  };

  const openEdit = (m: Member) => {
    setEditingMember(m);
    setForm({
      full_name: m.full_name,
      guardian_name: m.guardian_name,
      phone: m.phone,
      role: m.role,
      aadhaar_number: '',
      pan_or_voter_id: m.pan_or_voter_id,
      bank_name: m.bank_name,
      bank_account_no: m.bank_account_no,
      ifsc_code: m.ifsc_code,
      nominee_name: m.nominee_name,
      nominee_relation: m.nominee_relation || 'Husband',
      address: m.address,
      kyc_status: m.kyc_status,
      kyc_notes: m.kyc_notes,
      photo_data_url: '',
    });
    setFormError(null);
    setIsAddOpen(true);
  };

  const filteredMembers = useMemo(() => {
    if (!snapshot) return [];
    const q = search.trim().toLowerCase();
    return snapshot.members.filter((m) => {
      if (kycFilter !== 'all' && m.kyc_status !== kycFilter) return false;
      if (!q) return true;
      return (
        m.full_name.toLowerCase().includes(q) ||
        m.member_code.toLowerCase().includes(q) ||
        m.phone.includes(q) ||
        m.aadhaar_last4.includes(q)
      );
    });
  }, [snapshot, search, kycFilter]);

  if (!snapshot) return null;

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await compressImageFile(file);
    setForm((f) => ({ ...f, photo_data_url: dataUrl }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!form.full_name.trim() || !/^\d{10}$/.test(form.phone.replace(/\D/g, ''))) {
      setFormError('Enter member full name and a valid 10-digit mobile number.');
      return;
    }
    if (!editingMember && !/^\d{12}$/.test(form.aadhaar_number.replace(/\D/g, ''))) {
      setFormError('Enter a valid 12-digit Aadhaar number (stored masked for privacy).');
      return;
    }
    if (form.ifsc_code && !IFSC_REGEX.test(form.ifsc_code.trim().toUpperCase())) {
      setFormError('IFSC code must match format e.g. BARB0BKTLCK (11 chars).');
      return;
    }

    if (editingMember) {
      await dispatchMutation(
        'member:update',
        {
          id: editingMember.id,
          ...form,
          aadhaar_number: form.aadhaar_number || undefined,
          photo_data_url: form.photo_data_url || undefined,
        },
        `Updated KYC profile for ${form.full_name}`
      );
    } else {
      await dispatchMutation(
        'member:create',
        { ...form },
        `Added new SHG member ${form.full_name}`
      );
    }
    setIsAddOpen(false);
  };

  const handleQuickVerify = async (m: Member, status: KycStatus) => {
    await dispatchMutation(
      'member:update',
      {
        id: m.id,
        kyc_status: status,
        kyc_notes:
          status === 'verified'
            ? 'KYC documents & bank passbook verified'
            : 'Flagged for missing KYC document',
      },
      `Marked ${m.full_name} KYC as ${status}`
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Members & KYC Profiles</h2>
          <p className="text-xs text-slate-500">
            Aadhaar masked • Bank IFSC validated • Offline-ready onboarding
          </p>
        </div>
        {canManage && (
          <button
            onClick={openAdd}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold shadow-xs"
          >
            <UserPlus className="w-4 h-4" />
            Add Member
          </button>
        )}
      </div>

      {/* Search & Filter */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3 flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, SHG code, phone, or last 4 Aadhaar..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-200 bg-slate-50 focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
        </div>
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
          {(['all', 'verified', 'pending', 'flagged'] as const).map((st) => (
            <button
              key={st}
              onClick={() => setKycFilter(st)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize shrink-0 border transition ${
                kycFilter === st
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'bg-slate-50 text-slate-600 border-slate-200'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Member Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {filteredMembers.map((m) => {
          const totalSav = round2(
            snapshot.savings
              .filter((s) => s.member_id === m.id)
              .reduce((a, s) => a + (s.tx_type === 'withdrawal' ? -s.amount : s.amount), 0)
          );
          return (
            <div
              key={m.id}
              className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 flex flex-col justify-between"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    {m.photo_url ? (
                      <img
                        src={m.photo_url}
                        alt={m.full_name}
                        className="w-11 h-11 rounded-full object-cover border border-slate-200"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-full bg-teal-50 text-teal-800 font-bold flex items-center justify-center border border-teal-200 text-sm">
                        {m.full_name
                          .split(' ')
                          .map((w) => w[0])
                          .slice(0, 2)
                          .join('')}
                      </div>
                    )}
                    <div>
                      <div className="flex items-center gap-1.5">
                        <h3 className="font-bold text-slate-900 text-sm">{m.full_name}</h3>
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold uppercase">
                          {m.role}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">
                        {m.member_code} • W/o {m.guardian_name || '-'}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                      m.kyc_status === 'verified'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : m.kyc_status === 'flagged'
                        ? 'bg-rose-50 text-rose-700 border border-rose-200'
                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                    }`}
                  >
                    {m.kyc_status === 'verified' ? (
                      <ShieldCheck className="w-3 h-3" />
                    ) : (
                      <ShieldAlert className="w-3 h-3" />
                    )}
                    {m.kyc_status}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 rounded-xl p-2.5">
                  <div>
                    <span className="text-slate-400 block">Aadhaar</span>
                    <strong className="text-slate-800 font-mono">{m.aadhaar_masked}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Phone</span>
                    <a
                      href={`tel:${m.phone}`}
                      className="text-teal-700 font-semibold flex items-center gap-1"
                    >
                      <Phone className="w-3 h-3" />
                      {m.phone}
                    </a>
                  </div>
                  <div className="col-span-2">
                    <span className="text-slate-400 block">Bank Account & IFSC</span>
                    <strong className="text-slate-800">
                      {m.bank_name
                        ? `${m.bank_name} • ${m.bank_account_no} (${m.ifsc_code})`
                        : 'Bank passbook pending'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Nominee</span>
                    <span className="text-slate-700 font-medium">
                      {m.nominee_name ? `${m.nominee_name} (${m.nominee_relation})` : '-'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Savings Corpus</span>
                    <strong className="text-teal-700">{formatINR(totalSav)}</strong>
                  </div>
                </div>

                {m.kyc_notes && (
                  <p className="text-[11px] text-slate-500 italic">{m.kyc_notes}</p>
                )}
              </div>

              {canManage && (
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <button
                    onClick={() => openEdit(m)}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit KYC
                  </button>
                  {m.kyc_status !== 'verified' && (
                    <button
                      onClick={() => handleQuickVerify(m, 'verified')}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Verify KYC
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Add / Edit KYC Modal */}
      {isAddOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 p-0 sm:p-4">
          <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="sticky top-0 bg-white border-b border-slate-200 px-5 py-4 flex items-center justify-between">
              <h3 className="font-bold text-slate-900">
                {editingMember ? `Edit KYC: ${editingMember.full_name}` : 'New Member KYC'}
              </h3>
              <button
                onClick={() => setIsAddOpen(false)}
                className="p-1.5 rounded-full hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-3 text-sm">
              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Full Name *
                  </label>
                  <input
                    required
                    value={form.full_name}
                    onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    placeholder="e.g. Savita Devi"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Husband / Father Name
                  </label>
                  <input
                    value={form.guardian_name}
                    onChange={(e) => setForm({ ...form, guardian_name: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Mobile (WhatsApp) *
                  </label>
                  <input
                    required
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    placeholder="10-digit mobile"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    SHG Role
                  </label>
                  <select
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="member">Member</option>
                    <option value="president">President</option>
                    <option value="secretary">Secretary</option>
                    <option value="treasurer">Treasurer</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Aadhaar Number {editingMember ? '(leave blank to keep)' : '*'}
                  </label>
                  <input
                    value={form.aadhaar_number}
                    onChange={(e) => setForm({ ...form, aadhaar_number: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    placeholder="12 digits (stored masked)"
                    maxLength={14}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    PAN / Voter ID
                  </label>
                  <input
                    value={form.pan_or_voter_id}
                    onChange={(e) => setForm({ ...form, pan_or_voter_id: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Bank Name
                  </label>
                  <input
                    value={form.bank_name}
                    onChange={(e) => setForm({ ...form, bank_name: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                    placeholder="e.g. Bank of Baroda"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Bank Account Number
                  </label>
                  <input
                    value={form.bank_account_no}
                    onChange={(e) => setForm({ ...form, bank_account_no: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    IFSC Code
                  </label>
                  <input
                    value={form.ifsc_code}
                    onChange={(e) =>
                      setForm({ ...form, ifsc_code: e.target.value.toUpperCase() })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm uppercase"
                    placeholder="BARB0BKTLCK"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    KYC Status
                  </label>
                  <select
                    value={form.kyc_status}
                    onChange={(e) =>
                      setForm({ ...form, kyc_status: e.target.value as KycStatus })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="pending">Pending</option>
                    <option value="verified">Verified</option>
                    <option value="flagged">Flagged</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Nominee Name
                  </label>
                  <input
                    value={form.nominee_name}
                    onChange={(e) => setForm({ ...form, nominee_name: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Nominee Relation
                  </label>
                  <input
                    value={form.nominee_relation}
                    onChange={(e) => setForm({ ...form, nominee_relation: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  KYC Verification Notes
                </label>
                <input
                  value={form.kyc_notes}
                  onChange={(e) => setForm({ ...form, kyc_notes: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                  placeholder="Passbook / Aadhaar verification remark"
                />
              </div>

              <div>
                <label className="flex items-center gap-2 px-3 py-2.5 rounded-xl border border-dashed border-slate-300 bg-slate-50 cursor-pointer text-xs font-semibold text-slate-700">
                  <Camera className="w-4 h-4 text-teal-700" />
                  <span>
                    {form.photo_data_url
                      ? 'KYC Photo Ready (saved offline-first)'
                      : 'Upload Member / KYC Photo (Camera or Gallery)'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </label>
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold shadow-sm flex items-center justify-center gap-2"
              >
                <Plus className="w-4 h-4" />
                {editingMember ? 'Save KYC Changes' : 'Save Member Profile'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
