import { ShgSnapshot, SyncMutation } from '../types';

const DB_NAME = 'shg_sakhi_offline_db';
const DB_VERSION = 1;
const STORE_KV = 'kv_store';
const STORE_QUEUE = 'sync_queue';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_KV)) {
        db.createObjectStore(STORE_KV);
      }
      if (!db.objectStoreNames.contains(STORE_QUEUE)) {
        db.createObjectStore(STORE_QUEUE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveSnapshotOffline(snapshot: ShgSnapshot): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readwrite');
      tx.objectStore(STORE_KV).put(snapshot, 'snapshot');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    localStorage.setItem('shg_sakhi_snapshot_fallback', JSON.stringify(snapshot));
  }
}

export async function loadSnapshotOffline(): Promise<ShgSnapshot | null> {
  try {
    const db = await openDb();
    const res = await new Promise<ShgSnapshot | null>((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readonly');
      const req = tx.objectStore(STORE_KV).get('snapshot');
      req.onsuccess = () => resolve((req.result as ShgSnapshot) || null);
      req.onerror = () => reject(req.error);
    });
    if (res) return res;
  } catch {
    // Fallback below
  }
  const raw = localStorage.getItem('shg_sakhi_snapshot_fallback');
  return raw ? (JSON.parse(raw) as ShgSnapshot) : null;
}

export async function getSyncQueue(): Promise<SyncMutation[]> {
  try {
    const db = await openDb();
    return await new Promise<SyncMutation[]>((resolve, reject) => {
      const tx = db.transaction(STORE_QUEUE, 'readonly');
      const req = tx.objectStore(STORE_QUEUE).getAll();
      req.onsuccess = () => {
        const list = (req.result as SyncMutation[]) || [];
        list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    const raw = localStorage.getItem('shg_sakhi_sync_queue');
    return raw ? (JSON.parse(raw) as SyncMutation[]) : [];
  }
}

export async function enqueueMutation(mutation: SyncMutation): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_QUEUE, 'readwrite');
      tx.objectStore(STORE_QUEUE).put(mutation);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    const cur = await getSyncQueue();
    cur.push(mutation);
    localStorage.setItem('shg_sakhi_sync_queue', JSON.stringify(cur));
  }
}

export async function clearSyncQueue(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_QUEUE, 'readwrite');
      tx.objectStore(STORE_QUEUE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    localStorage.removeItem('shg_sakhi_sync_queue');
  }
}
