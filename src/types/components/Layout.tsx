import React, { useState } from 'react';
import {
  Building2,
  CalendarCheck2,
  CloudOff,
  Home,
  IndianRupee,
  Landmark,
  RefreshCw,
  ShieldCheck,
  Users,
  Wallet,
  Wifi,
  WifiOff,
  ChevronDown,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Member, UserRole } from '../types';

export type NavTab = 'home' | 'members' | 'savings' | 'loans' | 'meetings' | 'bank';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'members', label: 'KYC', icon: Users },
  { id: 'savings', label: 'Savings', icon: Wallet },
  { id: 'loans', label: 'Loans', icon: IndianRupee },
  { id: 'meetings', label: 'Meetings', icon: CalendarCheck2 },
  { id: 'bank', label: 'Bank/PDF', icon: Landmark },
];

const ROLE_COLORS: Record<UserRole, string> = {
  president: 'bg-teal-50 text-teal-800 border-teal-200',
  secretary: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  treasurer: 'bg-amber-50 text-amber-800 border-amber-200',
  member: 'bg-slate-100 text-slate-700 border-slate-200',
};

export const Layout: React.FC<{
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  children: React.ReactNode;
}> = ({ activeTab, onTabChange, children }) => {
  const {
    snapshot,
    activeUser,
    activeRole,
    switchUser,
    effectiveOffline,
    simulateOffline,
    setSimulateOffline,
    syncQueue,
    syncing,
    syncNow,
    lastSyncMsg,
  } = useApp();

  const [showRoleMenu, setShowRoleMenu] = useState(false);
  const [showSyncDrawer, setShowSyncDrawer] = useState(false);

  const roleSamples: Member[] = [];
  if (snapshot) {
    for (const r of ['president', 'secretary', 'treasurer', 'member'] as UserRole[]) {
      const m = snapshot.members.find((mem) => mem.role === r);
      if (m) roleSamples.push(m);
    }
  }

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="px-5 py-5 bg-teal-700 text-white">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center font-bold text-lg">
              ₹
            </div>
            <div>
              <h1 className="font-bold text-base leading-tight">SHG Sakhi</h1>
              <p className="text-[11px] text-teal-100 truncate max-w-[165px]">
                {snapshot?.shgProfile.name || 'Self-Help Group'}
              </p>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onTabChange(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                  active
                    ? 'bg-teal-50 text-teal-800 border border-teal-200'
                    : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Icon className={`w-5 h-5 ${active ? 'text-teal-700' : 'text-slate-400'}`} />
                {item.label === 'KYC' ? 'Members & KYC' : item.label === 'Bank/PDF' ? 'Bank & Reports' : item.label}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 space-y-2 text-xs">
          <div className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-slate-50">
            <span className="text-slate-600 font-medium">Offline Simulation</span>
            <button
              onClick={() => setSimulateOffline(!simulateOffline)}
              className={`w-10 h-5 rounded-full transition relative ${
                simulateOffline ? 'bg-amber-500' : 'bg-slate-300'
              }`}
              aria-label="Toggle offline mode"
            >
              <span
                className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${
                  simulateOffline ? 'left-5' : 'left-0.5'
                }`}
              />
            </button>
          </div>
          <p className="px-2 text-[11px] text-slate-400">
            {snapshot?.shgProfile.village}, {snapshot?.shgProfile.block}
          </p>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 md:pl-64 flex flex-col min-h-screen pb-20 md:pb-6">
        {/* Top Mobile-First Header */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-md border-b border-slate-200 px-3.5 py-2.5">
          <div className="max-w-4xl mx-auto flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="md:hidden w-8 h-8 rounded-xl bg-teal-700 text-white flex items-center justify-center font-bold shrink-0">
                ₹
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 truncate">
                  {snapshot?.shgProfile.name || 'SHG Sakhi'}
                </p>
                <p className="text-[11px] text-slate-500 truncate flex items-center gap-1">
                  <Building2 className="w-3 h-3 shrink-0" />
                  {snapshot?.shgProfile.code} • {snapshot?.shgProfile.village}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {/* Online / Offline + Sync Queue Pill */}
              <button
                onClick={() => setShowSyncDrawer(!showSyncDrawer)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-semibold border transition ${
                  effectiveOffline
                    ? 'bg-amber-50 text-amber-800 border-amber-300'
                    : syncQueue.length > 0
                    ? 'bg-blue-50 text-blue-800 border-blue-200'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                }`}
              >
                {effectiveOffline ? (
                  <WifiOff className="w-3.5 h-3.5" />
                ) : (
                  <Wifi className="w-3.5 h-3.5" />
                )}
                <span className="hidden sm:inline">
                  {effectiveOffline ? 'Offline' : 'Online'}
                </span>
                {syncQueue.length > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-amber-600 text-white text-[10px]">
                    {syncQueue.length}
                  </span>
                )}
              </button>

              {/* Role Switcher Pill */}
              <div className="relative">
                <button
                  onClick={() => setShowRoleMenu(!showRoleMenu)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-semibold border ${ROLE_COLORS[activeRole]}`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span className="capitalize">{activeRole}</span>
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>

                {showRoleMenu && (
                  <>
                    <div
                      className="fixed inset-0 z-30"
                      onClick={() => setShowRoleMenu(false)}
                    />
                    <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-xl border border-slate-200 p-2 z-40">
                      <p className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Switch Role / Demo Login
                      </p>
                      {roleSamples.map((m) => (
                        <button
                          key={m.id}
                          onClick={() => {
                            switchUser(m);
                            setShowRoleMenu(false);
                          }}
                          className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-center justify-between transition ${
                            activeUser?.id === m.id
                              ? 'bg-teal-50 text-teal-800 font-semibold'
                              : 'hover:bg-slate-50 text-slate-700'
                          }`}
                        >
                          <div>
                            <p className="font-semibold">{m.full_name}</p>
                            <p className="text-[11px] text-slate-500 capitalize">
                              {m.role} • {m.member_code}
                            </p>
                          </div>
                          {activeUser?.id === m.id && (
                            <span className="w-2 h-2 rounded-full bg-teal-600" />
                          )}
                        </button>
                      ))}
                      {snapshot && (
                        <div className="border-t border-slate-100 mt-1 pt-1.5 px-2">
                          <label className="block text-[11px] text-slate-400 mb-1">
                            Any Member View:
                          </label>
                          <select
                            value={activeUser?.id || ''}
                            onChange={(e) => {
                              const found = snapshot.members.find(
                                (mem) => mem.id === e.target.value
                              );
                              if (found) switchUser(found);
                              setShowRoleMenu(false);
                            }}
                            className="w-full text-xs border border-slate-200 rounded-lg px-2 py-1.5 bg-slate-50"
                          >
                            {snapshot.members.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.full_name} ({m.role})
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Expandable Offline & Sync Control Panel */}
          {showSyncDrawer && (
            <div className="max-w-4xl mx-auto mt-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {effectiveOffline ? (
                    <CloudOff className="w-4 h-4 text-amber-600" />
                  ) : (
                    <Wifi className="w-4 h-4 text-emerald-600" />
                  )}
                  <span className="font-semibold text-slate-800">
                    {effectiveOffline
                      ? 'Offline-First Mode Active (IndexedDB Local Storage)'
                      : 'Connected to SHG Server (SQLite)'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setSimulateOffline(!simulateOffline)}
                    className={`px-2.5 py-1 rounded-lg font-medium border transition ${
                      simulateOffline
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    {simulateOffline ? 'Go Back Online' : 'Simulate Rural Offline'}
                  </button>
                  <button
                    onClick={syncNow}
                    disabled={syncing || effectiveOffline}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-700 text-white font-medium disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                    Sync Now ({syncQueue.length})
                  </button>
                </div>
              </div>
              {syncQueue.length > 0 && (
                <div className="bg-white rounded-lg border border-slate-200 p-2 space-y-1 max-h-32 overflow-y-auto">
                  <p className="font-semibold text-slate-700">Queued Offline Entries:</p>
                  {syncQueue.map((q) => (
                    <div key={q.id} className="flex justify-between text-[11px] text-slate-600">
                      <span>• {q.summary}</span>
                      <span className="text-amber-700 font-medium">Pending</span>
                    </div>
                  ))}
                </div>
              )}
              {lastSyncMsg && <p className="text-[11px] text-slate-500">{lastSyncMsg}</p>}
            </div>
          )}
        </header>

        {/* Banner when offline or unsynced items exist */}
        {(effectiveOffline || syncQueue.length > 0) && !showSyncDrawer && (
          <div
            onClick={() => setShowSyncDrawer(true)}
            className={`cursor-pointer px-4 py-1.5 text-xs font-medium flex items-center justify-center gap-2 ${
              effectiveOffline
                ? 'bg-amber-100 text-amber-900 border-b border-amber-200'
                : 'bg-blue-50 text-blue-800 border-b border-blue-200'
            }`}
          >
            {effectiveOffline ? (
              <>
                <CloudOff className="w-3.5 h-3.5" />
                Offline mode: Entries are saved locally on device ({syncQueue.length} pending sync)
              </>
            ) : (
              <>
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                {syncQueue.length} offline entry waiting — tap to sync now
              </>
            )}
          </div>
        )}

        <main className="flex-1 w-full max-w-4xl mx-auto p-3.5 sm:p-5">{children}</main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 px-1 py-1.5 flex items-center justify-around shadow-[0_-4px_12px_rgba(0,0,0,0.05)]">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onTabChange(item.id)}
              className={`flex flex-col items-center justify-center py-1 px-2 rounded-xl min-w-[52px] transition ${
                active ? 'text-teal-700 bg-teal-50/80' : 'text-slate-500'
              }`}
            >
              <Icon className={`w-5 h-5 ${active ? 'stroke-[2.3]' : ''}`} />
              <span className="text-[10px] font-semibold mt-0.5">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
