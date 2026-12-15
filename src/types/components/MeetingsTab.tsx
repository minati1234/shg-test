import React, { useMemo, useState } from 'react';
import {
  CalendarCheck2,
  Camera,
  CheckCircle2,
  Clock,
  Image as ImageIcon,
  Plus,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AttendanceStatus } from '../types';
import { formatINR } from '../lib/calculators';

function compressRegisterPhoto(file: File, maxDim = 1200): Promise<string> {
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
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = reject;
      img.src = String(reader.result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export const MeetingsTab: React.FC = () => {
  const { snapshot, activeRole, dispatchMutation } = useApp();
  const [showNewModal, setShowNewModal] = useState(false);
  const [previewPhoto, setPreviewPhoto] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const canRecord = activeRole === 'president' || activeRole === 'secretary';

  const [form, setForm] = useState({
    meeting_date: new Date().toISOString().slice(0, 10),
    venue: 'Panchayat Bhawan, Rampur Kala',
    agenda: '',
    minutes: '',
    absence_fine_amount: '20',
    register_photo_data_url: '',
  });
  const [attStatus, setAttStatus] = useState<Record<string, AttendanceStatus>>({});

  const memberMap = useMemo(
    () => new Map((snapshot?.members || []).map((m) => [m.id, m])),
    [snapshot?.members]
  );

  if (!snapshot) return null;

  const openNewMeeting = () => {
    const initial: Record<string, AttendanceStatus> = {};
    for (const m of snapshot.members) {
      initial[m.id] = 'present';
    }
    setAttStatus(initial);
    setForm({
      meeting_date: new Date().toISOString().slice(0, 10),
      venue: 'Panchayat Bhawan, Rampur Kala',
      agenda: 'Monthly savings collection, loan review & bank linkage update',
      minutes: '',
      absence_fine_amount: '20',
      register_photo_data_url: '',
    });
    setShowNewModal(true);
  };

  const handleRegisterPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await compressRegisterPhoto(file);
    setForm((f) => ({ ...f, register_photo_data_url: dataUrl }));
  };

  const presentCount = Object.values(attStatus).filter(
    (s) => s === 'present' || s === 'late'
  ).length;
  const totalMembers = snapshot.members.length;
  const quorumPct = totalMembers > 0 ? Math.round((presentCount / totalMembers) * 100) : 0;
  const quorumThreshold = snapshot.shgProfile.quorum_pct || 70;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const fineAmt = Number(form.absence_fine_amount || 0);
    const attendance = snapshot.members.map((m) => {
      const st = attStatus[m.id] || 'present';
      return {
        member_id: m.id,
        status: st,
        fine_charged: st === 'absent' ? fineAmt : 0,
        notes: '',
      };
    });

    await dispatchMutation(
      'meeting:create',
      {
        meeting_date: form.meeting_date,
        venue: form.venue,
        agenda: form.agenda,
        minutes: form.minutes,
        absence_fine_amount: fineAmt,
        register_photo_data_url: form.register_photo_data_url || undefined,
        attendance,
      },
      `Recorded SHG Meeting on ${form.meeting_date} (${presentCount}/${totalMembers} present)`
    );
    setShowNewModal(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Meetings & Register</h2>
          <p className="text-xs text-slate-500">
            Attendance quorum ({quorumThreshold}% min) + offline-ready register photo upload
          </p>
        </div>
        {canRecord && (
          <button
            onClick={openNewMeeting}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold shadow-xs"
          >
            <Plus className="w-4 h-4" />
            Log Meeting
          </button>
        )}
      </div>

      {/* Meetings List */}
      <div className="space-y-3">
        {snapshot.meetings.map((mtg) => {
          const isExpanded = expandedId === mtg.id;
          return (
            <div
              key={mtg.id}
              className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-lg bg-teal-50 text-teal-800 font-bold text-xs">
                      Meeting #{mtg.meeting_no}
                    </span>
                    <span className="text-xs font-semibold text-slate-500">
                      {mtg.meeting_date}
                    </span>
                    {mtg._pendingSync && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-semibold">
                        <Clock className="w-2.5 h-2.5" /> Offline
                      </span>
                    )}
                  </div>
                  <h3 className="font-bold text-slate-900 text-sm mt-1.5">{mtg.agenda}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">{mtg.venue}</p>
                </div>

                <div className="text-right shrink-0">
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold ${
                      mtg.quorum_met
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-rose-50 text-rose-700 border border-rose-200'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    {mtg.present_count}/{mtg.total_members}
                  </span>
                  <p className="text-[10px] text-slate-400 mt-1">
                    {mtg.quorum_met ? 'Quorum Met' : 'Low Quorum'}
                  </p>
                </div>
              </div>

              {mtg.minutes && (
                <p className="text-xs text-slate-700 bg-slate-50 rounded-xl p-3 border border-slate-100">
                  <strong>Minutes:</strong> {mtg.minutes}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  onClick={() => setExpandedId(isExpanded ? null : mtg.id)}
                  className="text-xs font-semibold text-teal-700 flex items-center gap-1"
                >
                  <CalendarCheck2 className="w-4 h-4" />
                  {isExpanded ? 'Hide Roll Call' : 'View Attendance Roll'}
                </button>

                {mtg.register_photo_url ? (
                  <button
                    onClick={() => setPreviewPhoto(mtg.register_photo_url)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-semibold"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    View Register Photo
                  </button>
                ) : (
                  <span className="text-[11px] text-slate-400 italic">
                    No register photo attached
                  </span>
                )}
              </div>

              {isExpanded && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 border-t border-slate-200 pt-3">
                  {mtg.attendance.map((a) => {
                    const mem = memberMap.get(a.member_id);
                    return (
                      <div
                        key={a.id}
                        className="flex items-center justify-between p-2 rounded-xl bg-slate-50 text-xs"
                      >
                        <span className="font-medium text-slate-800">
                          {mem?.full_name || a.member_id}
                        </span>
                        <div className="flex items-center gap-2">
                          {a.fine_charged > 0 && (
                            <span className="text-rose-600 font-semibold">
                              Fine {formatINR(a.fine_charged)}
                            </span>
                          )}
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              a.status === 'present'
                                ? 'bg-emerald-100 text-emerald-700'
                                : a.status === 'late'
                                ? 'bg-amber-100 text-amber-800'
                                : a.status === 'excused'
                                ? 'bg-slate-200 text-slate-700'
                                : 'bg-rose-100 text-rose-700'
                            }`}
                          >
                            {a.status}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Log Meeting & Attendance Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/60 p-0 sm:p-4">
          <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl max-h-[92vh] overflow-y-auto shadow-2xl">
            <div className="sticky top-0 bg-white border-b border-slate-200 px-5 py-4 flex items-center justify-between">
              <h3 className="font-bold text-slate-900">Record SHG Meeting & Attendance</h3>
              <button
                onClick={() => setShowNewModal(false)}
                className="p-1.5 rounded-full hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-3.5 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Meeting Date
                  </label>
                  <input
                    type="date"
                    required
                    value={form.meeting_date}
                    onChange={(e) => setForm({ ...form, meeting_date: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Absence Fine (₹)
                  </label>
                  <input
                    type="number"
                    value={form.absence_fine_amount}
                    onChange={(e) =>
                      setForm({ ...form, absence_fine_amount: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Venue
                </label>
                <input
                  required
                  value={form.venue}
                  onChange={(e) => setForm({ ...form, venue: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Agenda *
                </label>
                <input
                  required
                  value={form.agenda}
                  onChange={(e) => setForm({ ...form, agenda: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Minutes / Resolutions
                </label>
                <textarea
                  rows={2}
                  value={form.minutes}
                  onChange={(e) => setForm({ ...form, minutes: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                  placeholder="Key decisions, savings collected, loans approved..."
                />
              </div>

              {/* Register Photo Upload (works offline too!) */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Signed Physical Register Photo
                </label>
                <label className="flex flex-col items-center justify-center gap-2 p-3 rounded-xl border-2 border-dashed border-teal-300 bg-teal-50/40 cursor-pointer text-xs font-semibold text-teal-800">
                  {form.register_photo_data_url ? (
                    <>
                      <img
                        src={form.register_photo_data_url}
                        alt="Register preview"
                        className="max-h-36 rounded-lg object-contain"
                      />
                      <span className="flex items-center gap-1 text-emerald-700">
                        <CheckCircle2 className="w-4 h-4" /> Register photo captured (tap to replace)
                      </span>
                    </>
                  ) : (
                    <>
                      <Camera className="w-5 h-5 text-teal-700" />
                      <span>Tap to Capture Camera / Upload Register Page</span>
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleRegisterPhoto}
                    className="hidden"
                  />
                </label>
              </div>

              {/* Attendance Checklist + Live Quorum Gauge */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-800">
                    Member Roll Call ({presentCount}/{totalMembers})
                  </span>
                  <span
                    className={`font-bold ${
                      quorumPct >= quorumThreshold ? 'text-emerald-700' : 'text-rose-600'
                    }`}
                  >
                    Quorum: {quorumPct}% ({quorumPct >= quorumThreshold ? 'Met' : 'Below ' + quorumThreshold + '%'})
                  </span>
                </div>
                <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                  {snapshot.members.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between p-2 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                    >
                      <span className="font-semibold text-slate-800">{m.full_name}</span>
                      <div className="flex gap-1">
                        {(['present', 'late', 'absent', 'excused'] as AttendanceStatus[]).map(
                          (st) => (
                            <button
                              type="button"
                              key={st}
                              onClick={() =>
                                setAttStatus((prev) => ({ ...prev, [m.id]: st }))
                              }
                              className={`px-2 py-1 rounded-lg capitalize font-semibold transition ${
                                attStatus[m.id] === st
                                  ? st === 'present'
                                    ? 'bg-emerald-600 text-white'
                                    : st === 'late'
                                    ? 'bg-amber-500 text-white'
                                    : st === 'absent'
                                    ? 'bg-rose-600 text-white'
                                    : 'bg-slate-600 text-white'
                                  : 'bg-white text-slate-500 border border-slate-200'
                              }`}
                            >
                              {st.slice(0, 3)}
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold"
              >
                Save Meeting & Attendance
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Lightbox for Register Photo */}
      {previewPhoto && (
        <div
          onClick={() => setPreviewPhoto(null)}
          className="fixed inset-0 z-50 bg-slate-950/85 flex items-center justify-center p-4"
        >
          <div className="relative max-w-2xl w-full bg-white rounded-2xl overflow-hidden shadow-2xl">
            <button
              onClick={() => setPreviewPhoto(null)}
              className="absolute top-3 right-3 p-2 rounded-full bg-slate-900/70 text-white"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={previewPhoto}
              alt="SHG Register Page"
              className="w-full max-h-[80vh] object-contain bg-slate-100"
            />
          </div>
        </div>
      )}
    </div>
  );
};
