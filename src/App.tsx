import React, { useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Layout, NavTab } from './components/Layout';
import { Dashboard } from './components/Dashboard';
import { MembersTab } from './components/MembersTab';
import { SavingsTab } from './components/SavingsTab';
import { LoansTab } from './components/LoansTab';
import { MeetingsTab } from './components/MeetingsTab';
import { BankReportsTab } from './components/BankReportsTab';
import { ReceiptModal } from './components/ReceiptModal';

const ShgAppContent: React.FC = () => {
  const { loading, error, refreshSnapshot } = useApp();
  const [activeTab, setActiveTab] = useState<NavTab>('home');

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 p-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-teal-700 text-white font-bold text-2xl flex items-center justify-center mx-auto animate-pulse">
            ₹
          </div>
          <p className="text-sm font-semibold text-slate-700">
            Loading SHG Sakhi Offline Ledger...
          </p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 p-6">
        <div className="max-w-sm bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-3">
          <p className="font-bold text-slate-900">Connection Needed for First Load</p>
          <p className="text-xs text-slate-500">{error}</p>
          <button
            onClick={refreshSnapshot}
            className="px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-semibold"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  return (
    <Layout activeTab={activeTab} onTabChange={setActiveTab}>
      {activeTab === 'home' && <Dashboard onNavigate={setActiveTab} />}
      {activeTab === 'members' && <MembersTab />}
      {activeTab === 'savings' && <SavingsTab />}
      {activeTab === 'loans' && <LoansTab />}
      {activeTab === 'meetings' && <MeetingsTab />}
      {activeTab === 'bank' && <BankReportsTab />}
      <ReceiptModal />
    </Layout>
  );
};

export function App() {
  return (
    <AppProvider>
      <ShgAppContent />
    </AppProvider>
  );
}

export default App;
