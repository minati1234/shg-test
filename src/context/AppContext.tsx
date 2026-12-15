import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  Member,
  ReceiptData,
  ShgSnapshot,
  SyncMutation,
  UserRole,
} from '../types';
import {
  clearSyncQueue,
  enqueueMutation,
  getSyncQueue,
  loadSnapshotOffline,
  saveSnapshotOffline,
} from '../lib/offlineDb';
import { applyOptimisticMutation, makeLocalId } from '../lib/syncEngine';

interface AppContextValue {
  snapshot: ShgSnapshot | null;
  loading: boolean;
  error: string | null;
  activeUser: Member | null;
  activeRole: UserRole;
  switchUser: (member: Member) => void;
  verifyAndSwitchUser: (memberId: string, pin: string) => Promise<boolean>;
  isOnline: boolean;
  simulateOffline: boolean;
  setSimulateOffline: (val: boolean) => void;
  effectiveOffline: boolean;
  syncQueue: SyncMutation[];
  syncing: boolean;
  lastSyncMsg: string | null;
  syncNow: () => Promise<void>;
  refreshSnapshot: () => Promise<void>;
  dispatchMutation: (
    type: SyncMutation['type'],
    payload: Record<string, unknown>,
    summary: string
  ) => Promise<{ synced: boolean; entityId: string }>;
  activeReceipt: ReceiptData | null;
  setActiveReceipt: (r: ReceiptData | null) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [snapshot, setSnapshot] = useState<ShgSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeUserId, setActiveUserId] = useState<string>(
    () => localStorage.getItem('shg_sakhi_active_user_id') || 'MEM-001'
  );
  const [isOnline, setIsOnline] = useState<boolean>(() => navigator.onLine);
  const [simulateOffline, setSimulateOfflineState] = useState<boolean>(
    () => localStorage.getItem('shg_sakhi_sim_offline') === 'true'
  );
  const [syncQueue, setSyncQueue] = useState<SyncMutation[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncMsg, setLastSyncMsg] = useState<string | null>(null);
  const [activeReceipt, setActiveReceipt] = useState<ReceiptData | null>(null);

  const effectiveOffline = !isOnline || simulateOffline;

  const setSimulateOffline = (val: boolean) => {
    setSimulateOfflineState(val);
    localStorage.setItem('shg_sakhi_sim_offline', String(val));
  };

  const activeUser =
    snapshot?.members.find((m) => m.id === activeUserId) ||
    snapshot?.members[0] ||
    null;
  const activeRole: UserRole = activeUser?.role || 'president';

  const switchUser = (member: Member) => {
    setActiveUserId(member.id);
    localStorage.setItem('shg_sakhi_active_user_id', member.id);
  };

  const verifyAndSwitchUser = async (memberId: string, pin: string): Promise<boolean> => {
    const target = snapshot?.members.find((m) => m.id === memberId);
    if (!target) return false;
    if (effectiveOffline) {
      switchUser(target);
      return true;
    }
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memberId, pin }),
      });
      if (!res.ok) return false;
      switchUser(target);
      return true;
    } catch {
      switchUser(target);
      return true;
    }
  };

  const refreshSnapshot = useCallback(async () => {
    try {
      const queued = await getSyncQueue();
      setSyncQueue(queued);

      if (!navigator.onLine || localStorage.getItem('shg_sakhi_sim_offline') === 'true') {
        const cached = await loadSnapshotOffline();
        if (cached) {
          setSnapshot(cached);
          setLoading(false);
          return;
        }
      }

      const res = await fetch('/api/snapshot');
      if (!res.ok) throw new Error('Server unreachable');
      let data = (await res.json()) as ShgSnapshot;

      // Re-apply any unsynced local mutations on top of server snapshot so offline changes aren't hidden
      for (const q of queued) {
        data = applyOptimisticMutation(data, q);
      }

      setSnapshot(data);
      await saveSnapshotOffline(data);
      setError(null);
    } catch {
      const cached = await loadSnapshotOffline();
      if (cached) {
        setSnapshot(cached);
        setError(null);
      } else {
        setError('Unable to reach server and no offline cache found yet.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const syncNow = useCallback(async () => {
    const queue = await getSyncQueue();
    if (queue.length === 0) {
      await refreshSnapshot();
      return;
    }
    if (effectiveOffline) {
      setLastSyncMsg('Offline: queued items will sync automatically once online.');
      return;
    }
    setSyncing(true);
    try {
      const res = await fetch('/api/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-shg-role': activeRole,
          'x-shg-member-id': activeUser?.id || 'MEM-001',
          'x-shg-actor-name': activeUser?.full_name || 'Sunita Devi',
        },
        body: JSON.stringify({ mutations: queue }),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || 'Sync failed');
      }
      const result = (await res.json()) as {
        syncedCount: number;
        snapshot: ShgSnapshot;
      };
      await clearSyncQueue();
      setSyncQueue([]);
      setSnapshot(result.snapshot);
      await saveSnapshotOffline(result.snapshot);
      setLastSyncMsg(`Synced ${result.syncedCount} offline record(s) to server.`);
    } catch (err) {
      setLastSyncMsg(
        err instanceof Error ? err.message : 'Sync failed; kept safely in offline queue.'
      );
    } finally {
      setSyncing(false);
    }
  }, [activeRole, activeUser, effectiveOffline, refreshSnapshot]);

  useEffect(() => {
    refreshSnapshot();
  }, [refreshSnapshot]);

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
    };
    const onOffline = () => {
      setIsOnline(false);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Auto-sync whenever connectivity comes back and there are pending mutations
  useEffect(() => {
    if (!effectiveOffline && syncQueue.length > 0 && !syncing) {
      syncNow();
    }
  }, [effectiveOffline, syncQueue.length, syncing, syncNow]);

  const dispatchMutation = useCallback(
    async (
      type: SyncMutation['type'],
      payload: Record<string, unknown>,
      summary: string
    ): Promise<{ synced: boolean; entityId: string }> => {
      if (!snapshot) throw new Error('App data not loaded yet');

      const idPrefixMap: Record<SyncMutation['type'], string> = {
        'member:create': 'MEM',
        'member:update': 'MEM',
        'savings:create': 'SAV',
        'loan:create': 'LN',
        'loan:approve': 'LN',
        'loan:repay': 'REP',
        'meeting:create': 'MTG',
        'bank:update': 'BNK',
        'bank:tx': 'BTX',
      };

      const entityId =
        typeof payload.id === 'string' && payload.id
          ? payload.id
          : makeLocalId(idPrefixMap[type]);

      const mutation: SyncMutation = {
        id: makeLocalId('MUT'),
        type,
        payload: { ...payload, id: entityId },
        actor: {
          role: activeRole,
          memberId: activeUser?.id || 'MEM-001',
          name: activeUser?.full_name || 'Sunita Devi',
        },
        createdAt: new Date().toISOString(),
        summary,
      };

      // Optimistic update + persist offline immediately
      const optimisticSnap = applyOptimisticMutation(snapshot, mutation);
      setSnapshot(optimisticSnap);
      await saveSnapshotOffline(optimisticSnap);

      if (effectiveOffline) {
        await enqueueMutation(mutation);
        const updatedQueue = await getSyncQueue();
        setSyncQueue(updatedQueue);
        setLastSyncMsg(`Saved offline: "${summary}" (${updatedQueue.length} pending sync)`);
        return { synced: false, entityId };
      }

      try {
        const res = await fetch('/api/sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-shg-role': activeRole,
            'x-shg-member-id': activeUser?.id || 'MEM-001',
            'x-shg-actor-name': activeUser?.full_name || 'Sunita Devi',
          },
          body: JSON.stringify({ mutations: [mutation] }),
        });

        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error || 'Server rejected write');
        }

        const data = (await res.json()) as { snapshot: ShgSnapshot };
        const remainingQueue = await getSyncQueue();
        let merged = data.snapshot;
        for (const q of remainingQueue) {
          merged = applyOptimisticMutation(merged, q);
        }
        setSnapshot(merged);
        await saveSnapshotOffline(merged);
        setLastSyncMsg(`Saved & synced: ${summary}`);
        return { synced: true, entityId };
      } catch {
        // Network dropped mid-flight: preserve in offline queue so zero data is lost
        await enqueueMutation(mutation);
        const updatedQueue = await getSyncQueue();
        setSyncQueue(updatedQueue);
        setLastSyncMsg(`Network unavailable — queued offline: "${summary}"`);
        return { synced: false, entityId };
      }
    },
    [activeRole, activeUser, effectiveOffline, snapshot]
  );

  return (
    <AppContext.Provider
      value={{
        snapshot,
        loading,
        error,
        activeUser,
        activeRole,
        switchUser,
        verifyAndSwitchUser,
        isOnline,
        simulateOffline,
        setSimulateOffline,
        effectiveOffline,
        syncQueue,
        syncing,
        lastSyncMsg,
        syncNow,
        refreshSnapshot,
        dispatchMutation,
        activeReceipt,
        setActiveReceipt,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
