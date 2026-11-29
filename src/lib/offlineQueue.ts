import { OfflineQueueItem } from '@/types/faithfood';

const QUEUE_KEY = 'ffi_offline_queue_v1';
const DB_NAME = 'FaithFoodOfflineDB';
const STORE_NAME = 'syncQueue';

function openDB(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

export async function getOfflineQueue(): Promise<OfflineQueueItem[]> {
  if (typeof window === 'undefined') return [];
  try {
    const db = await openDB();
    if (db) {
      return await new Promise((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => resolve((req.result as OfflineQueueItem[]) || []);
        req.onerror = () => resolve([]);
      });
    }
  } catch {
    // Fallback to localStorage
  }
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    return raw ? (JSON.parse(raw) as OfflineQueueItem[]) : [];
  } catch {
    return [];
  }
}

export async function enqueueOfflineItem(item: Omit<OfflineQueueItem, 'id' | 'createdAt' | 'retries'>): Promise<OfflineQueueItem> {
  const fullItem: OfflineQueueItem = {
    ...item,
    id: `Q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: new Date().toISOString(),
    retries: 0,
  };

  if (typeof window === 'undefined') return fullItem;

  try {
    const db = await openDB();
    if (db) {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(fullItem);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
      return fullItem;
    }
  } catch {
    // Fallback to localStorage
  }

  const existing = await getOfflineQueue();
  existing.push(fullItem);
  localStorage.setItem(QUEUE_KEY, JSON.stringify(existing));
  return fullItem;
}

export async function clearOfflineQueue(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    const db = await openDB();
    if (db) {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    }
  } catch {
    // ignore
  }
  localStorage.removeItem(QUEUE_KEY);
}
